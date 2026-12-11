-- UX Fase 2, parte 2: novidades desde a última olhada (Agenda e CRM) e
-- registro de acessos com filtros, paginação e exportação.

-- 1. Última olhada por pessoa, clínica e área. Ninguém grava direto: só por função.
CREATE TABLE IF NOT EXISTS public.user_seen (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  area text NOT NULL CHECK (area IN ('agenda', 'crm')),
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, clinic_id, area)
);
ALTER TABLE public.user_seen ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Cada pessoa lê a própria última olhada" ON public.user_seen;
CREATE POLICY "Cada pessoa lê a própria última olhada" ON public.user_seen FOR SELECT TO authenticated
  USING (user_id = auth.uid());
REVOKE ALL ON public.user_seen FROM anon, authenticated;
GRANT SELECT ON public.user_seen TO authenticated;

-- Quem vê cada área: Agenda para admin, recepção e profissional; CRM para admin, recepção e vendas.
CREATE OR REPLACE FUNCTION private.can_see_area(p_roles text[], p_area text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE p_area
    WHEN 'agenda' THEN p_roles && ARRAY['admin', 'receptionist', 'professional']
    WHEN 'crm' THEN p_roles && ARRAY['admin', 'receptionist', 'sales']
    ELSE false END
$$;
REVOKE EXECUTE ON FUNCTION private.can_see_area(text[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_see_area(text[], text) TO authenticated;

-- Marca que a pessoa abriu a tela agora.
CREATE OR REPLACE FUNCTION public.mark_seen(p_area text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid; v_roles text[];
BEGIN
  SELECT s.clinic_id, s.roles INTO v_clinic, v_roles FROM private.staff_context() s;
  IF v_clinic IS NULL OR NOT private.can_see_area(v_roles, p_area) THEN
    RAISE EXCEPTION 'Sem acesso a esta área.' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.user_seen (user_id, clinic_id, area, seen_at)
  VALUES (auth.uid(), v_clinic, p_area, now())
  ON CONFLICT (user_id, clinic_id, area) DO UPDATE SET seen_at = excluded.seen_at;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.mark_seen(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_seen(text) TO authenticated;

-- Contagem do que entrou desde a última olhada. Na primeira vez, começa a contar
-- agora (não mostra tudo como novo). Área sem acesso volta como null.
-- Agenda: agendamentos não cancelados criados por outra pessoa, pelo link ou pela Aura
-- (created_by vazio); o profissional vê só os dele. CRM: leads novos não apagados.
CREATE OR REPLACE FUNCTION public.whats_new()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_clinic uuid; v_roles text[]; v_area text; v_since timestamptz; v_n int;
  v_only_mine boolean; v_out jsonb := '{}'::jsonb;
BEGIN
  SELECT s.clinic_id, s.roles INTO v_clinic, v_roles FROM private.staff_context() s;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;

  FOREACH v_area IN ARRAY ARRAY['agenda', 'crm'] LOOP
    IF NOT private.can_see_area(v_roles, v_area) THEN
      v_out := v_out || jsonb_build_object(v_area, NULL);
      CONTINUE;
    END IF;
    SELECT us.seen_at INTO v_since FROM public.user_seen us
     WHERE us.user_id = auth.uid() AND us.clinic_id = v_clinic AND us.area = v_area;
    IF v_since IS NULL THEN
      v_since := now();
      INSERT INTO public.user_seen (user_id, clinic_id, area, seen_at)
      VALUES (auth.uid(), v_clinic, v_area, v_since) ON CONFLICT DO NOTHING;
    END IF;

    IF v_area = 'agenda' THEN
      v_only_mine := NOT (v_roles && ARRAY['admin', 'receptionist']);
      SELECT count(*) INTO v_n FROM public.appointments a
       WHERE a.clinic_id = v_clinic AND a.created_at > v_since
         AND a.created_by IS DISTINCT FROM auth.uid()
         AND a.status IS DISTINCT FROM 'cancelled'
         AND (NOT v_only_mine OR a.professional_id = ANY (private.my_professional_ids(v_clinic)));
    ELSE
      SELECT count(*) INTO v_n FROM public.leads l
       WHERE l.clinic_id = v_clinic AND l.created_at > v_since AND l.deleted_at IS NULL
         AND l.created_by IS DISTINCT FROM auth.uid();
    END IF;
    v_out := v_out || jsonb_build_object(v_area, jsonb_build_object('total', v_n, 'since', v_since));
  END LOOP;
  RETURN v_out;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.whats_new() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.whats_new() TO authenticated;

-- 2. Registro de acessos com filtros e paginação (só admin, só a própria clínica).
-- p_kind: ficha, anamnese, fotos, contratos, arquivos ou lgpd. Limite de 5.000 (H4).
CREATE OR REPLACE FUNCTION public.access_log_page(
  p_kind text DEFAULT NULL, p_user_id uuid DEFAULT NULL, p_patient_id uuid DEFAULT NULL,
  p_from date DEFAULT NULL, p_to date DEFAULT NULL, p_limit int DEFAULT 50, p_offset int DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_clinic uuid; v_roles text[]; v_actions text[]; v_total int; v_rows jsonb;
  v_lim int := least(greatest(coalesce(p_limit, 50), 1), 5000);
  v_off int := greatest(coalesce(p_offset, 0), 0);
BEGIN
  SELECT s.clinic_id, s.roles INTO v_clinic, v_roles FROM private.staff_context() s;
  IF v_clinic IS NULL OR NOT ('admin' = ANY (v_roles)) THEN
    RAISE EXCEPTION 'Só administradores.' USING ERRCODE = '42501';
  END IF;
  v_actions := CASE p_kind
    WHEN 'ficha' THEN ARRAY['record_view']
    WHEN 'anamnese' THEN ARRAY['anamnese_view', 'anamnese_document']
    WHEN 'fotos' THEN ARRAY['photos_view']
    WHEN 'contratos' THEN ARRAY['contract_view']
    WHEN 'arquivos' THEN ARRAY['file_view']
    WHEN 'lgpd' THEN ARRAY['data_export', 'data_anonymize']
    ELSE NULL END;

  SELECT count(*) INTO v_total FROM public.access_logs l
   WHERE l.clinic_id = v_clinic
     AND (v_actions IS NULL OR l.action = ANY (v_actions))
     AND (p_user_id IS NULL OR l.user_id = p_user_id)
     AND (p_patient_id IS NULL OR l.patient_id = p_patient_id)
     AND (p_from IS NULL OR l.created_at >= (p_from::timestamp AT TIME ZONE 'America/Sao_Paulo'))
     AND (p_to IS NULL OR l.created_at < ((p_to + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo'));

  SELECT coalesce(jsonb_agg(r ORDER BY r.created_at DESC, r.id DESC), '[]'::jsonb) INTO v_rows FROM (
    SELECT l.id, l.created_at, l.user_id,
      (SELECT coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), u.email::text) FROM auth.users u WHERE u.id = l.user_id) AS user_name,
      l.patient_id, p.full_name AS patient_name, l.action, l.detail
    FROM public.access_logs l LEFT JOIN public.patients p ON p.id = l.patient_id
    WHERE l.clinic_id = v_clinic
      AND (v_actions IS NULL OR l.action = ANY (v_actions))
      AND (p_user_id IS NULL OR l.user_id = p_user_id)
      AND (p_patient_id IS NULL OR l.patient_id = p_patient_id)
      AND (p_from IS NULL OR l.created_at >= (p_from::timestamp AT TIME ZONE 'America/Sao_Paulo'))
      AND (p_to IS NULL OR l.created_at < ((p_to + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo'))
    ORDER BY l.created_at DESC, l.id DESC
    LIMIT v_lim OFFSET v_off
  ) r;
  RETURN jsonb_build_object('total', v_total, 'rows', v_rows);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.access_log_page(text, uuid, uuid, date, date, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.access_log_page(text, uuid, uuid, date, date, int, int) TO authenticated;
