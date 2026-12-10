-- UX Fase 2, parte 1: lista de pacientes paginada no banco e "feito" do Meu dia no banco.
-- Spec: docs/ux/spec-ux-fase2.md (§1, §4; decisões G1, G2, G5).

-- Pacientes: filtros, contagem por anamnese, ordenação e página (50 por padrão).
-- Resolve o limite antigo de 100 pacientes na tela.
CREATE OR REPLACE FUNCTION public.patient_list(
  p_search text DEFAULT NULL, p_status text DEFAULT NULL, p_anamnese text DEFAULT NULL,
  p_treatment_id uuid DEFAULT NULL, p_contract_from date DEFAULT NULL, p_contract_to date DEFAULT NULL,
  p_order text DEFAULT 'created_at', p_dir text DEFAULT 'desc', p_limit int DEFAULT 50, p_offset int DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_clinic uuid; v_validity int;
  v_q text := lower(btrim(coalesce(p_search, '')));
  v_digits text := regexp_replace(coalesce(p_search, ''), '\D', '', 'g');
  v_like text;
  v_lim int := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_order text := CASE WHEN p_order IN ('name', 'last_visit', 'created_at') THEN p_order ELSE 'created_at' END;
  v_desc boolean := lower(coalesce(p_dir, 'desc')) <> 'asc';
  v_result jsonb;
BEGIN
  SELECT s.clinic_id INTO v_clinic FROM private.staff_context() s;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501'; END IF;
  SELECT coalesce(nullif(value, '')::int, 45) INTO v_validity FROM public.clinic_settings
   WHERE clinic_id = v_clinic AND key = 'anamnese_validity_days';
  v_validity := coalesce(v_validity, 45);
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  WITH base AS (
    SELECT p.*,
           (SELECT max(a.uploaded_at) FROM public.patient_anamneses a WHERE a.patient_id = p.id) AS anamnese_at,
           (SELECT max(ap.start_time) FROM public.appointments ap
             WHERE ap.patient_id = p.id AND ap.status::text = 'completed') AS last_visit
      FROM public.patients p
     WHERE p.clinic_id = v_clinic AND p.anonymized_at IS NULL
       AND (p_status IS NULL OR p_status = 'all' OR p.status::text = p_status)
       AND (v_q = '' OR lower(p.full_name) LIKE v_like OR lower(coalesce(p.email, '')) LIKE v_like
            OR (length(v_digits) >= 4 AND regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') LIKE '%' || v_digits || '%')
            OR (length(v_digits) = 11 AND regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g') = v_digits))
       AND (p_treatment_id IS NULL OR EXISTS (
             SELECT 1 FROM public.contracts c
               JOIN public.proposal_items pi ON pi.proposal_id = c.proposal_id
              WHERE c.patient_id = p.id AND pi.treatment_id = p_treatment_id))
       AND (p_contract_from IS NULL AND p_contract_to IS NULL OR EXISTS (
             SELECT 1 FROM public.contracts c
              WHERE c.patient_id = p.id
                AND (p_contract_from IS NULL OR (c.created_at AT TIME ZONE 'America/Sao_Paulo')::date >= p_contract_from)
                AND (p_contract_to IS NULL OR (c.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= p_contract_to)))
  ), st AS (
    SELECT b.*, CASE
        WHEN b.anamnese_at IS NULL THEN 'none'
        WHEN b.anamnese_at + make_interval(days => v_validity) < now() THEN 'expired'
        WHEN b.anamnese_at + make_interval(days => v_validity) <= now() + interval '7 days' THEN 'expiring'
        ELSE 'valid' END AS anamnese_status
      FROM base b
  ), filtered AS (
    SELECT * FROM st WHERE p_anamnese IS NULL OR p_anamnese = 'all' OR anamnese_status = p_anamnese
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'counts', jsonb_build_object(
      'all', (SELECT count(*) FROM st),
      'none', (SELECT count(*) FROM st WHERE anamnese_status = 'none'),
      'valid', (SELECT count(*) FROM st WHERE anamnese_status = 'valid'),
      'expiring', (SELECT count(*) FROM st WHERE anamnese_status = 'expiring'),
      'expired', (SELECT count(*) FROM st WHERE anamnese_status = 'expired')),
    'rows', coalesce((
      SELECT jsonb_agg(to_jsonb(r) - 'notes' ORDER BY r.rn) FROM (
        SELECT f.*, row_number() OVER (ORDER BY
          CASE WHEN v_order = 'name' AND NOT v_desc THEN lower(f.full_name) END ASC,
          CASE WHEN v_order = 'name' AND v_desc THEN lower(f.full_name) END DESC,
          CASE WHEN v_order = 'last_visit' AND NOT v_desc THEN f.last_visit END ASC NULLS FIRST,
          CASE WHEN v_order = 'last_visit' AND v_desc THEN f.last_visit END DESC NULLS LAST,
          CASE WHEN v_order = 'created_at' AND NOT v_desc THEN f.created_at END ASC,
          CASE WHEN v_order = 'created_at' AND v_desc THEN f.created_at END DESC,
          f.id) AS rn
          FROM filtered f
         ORDER BY rn
         LIMIT v_lim OFFSET v_off) r), '[]'::jsonb))
  INTO v_result;
  RETURN v_result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.patient_list(text, text, text, uuid, date, date, text, text, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.patient_list(text, text, text, uuid, date, date, text, text, int, int) TO authenticated;

-- Meu dia: tarefas marcadas como feitas (antes ficavam no navegador, com ids de paciente).
CREATE TABLE IF NOT EXISTS public.day_task_done (
  user_id uuid NOT NULL,
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  task_key text NOT NULL CHECK (length(task_key) <= 120),
  done_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, clinic_id, done_on, task_key)
);
ALTER TABLE public.day_task_done ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own day tasks" ON public.day_task_done;
CREATE POLICY "Own day tasks" ON public.day_task_done FOR SELECT TO authenticated
  USING (user_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.day_task_done FROM anon, authenticated;
REVOKE ALL ON public.day_task_done FROM anon;

-- Marca ou desmarca (devolve true se ficou marcada).
CREATE OR REPLACE FUNCTION public.day_task_toggle(p_task_key text, p_day date)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid;
BEGIN
  SELECT s.clinic_id INTO v_clinic FROM private.staff_context() s;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501'; END IF;
  IF length(btrim(coalesce(p_task_key, ''))) = 0 OR length(p_task_key) > 120 OR p_day IS NULL THEN
    RAISE EXCEPTION 'Tarefa inválida.' USING ERRCODE = '22023';
  END IF;
  DELETE FROM public.day_task_done WHERE user_id = auth.uid() AND clinic_id = v_clinic AND done_on = p_day AND task_key = p_task_key;
  IF FOUND THEN RETURN false; END IF;
  INSERT INTO public.day_task_done (user_id, clinic_id, task_key, done_on) VALUES (auth.uid(), v_clinic, p_task_key, p_day);
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.day_task_toggle(text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.day_task_toggle(text, date) TO authenticated;

-- Envia de uma vez o que estava no navegador (usado só na primeira abertura depois da mudança).
CREATE OR REPLACE FUNCTION public.day_tasks_import(p_task_keys text[], p_day date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid;
BEGIN
  SELECT s.clinic_id INTO v_clinic FROM private.staff_context() s;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501'; END IF;
  IF p_day IS NULL OR p_day < current_date - 1 THEN RETURN; END IF;
  INSERT INTO public.day_task_done (user_id, clinic_id, task_key, done_on)
  SELECT auth.uid(), v_clinic, k, p_day FROM unnest(coalesce(p_task_keys, '{}')) k
   WHERE length(btrim(coalesce(k, ''))) BETWEEN 1 AND 120
   LIMIT 200
  ON CONFLICT DO NOTHING;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.day_tasks_import(text[], date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.day_tasks_import(text[], date) TO authenticated;

-- Limpeza diária: marcas com mais de 30 dias.
CREATE OR REPLACE FUNCTION private.day_task_cleanup()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.day_task_done WHERE done_on < current_date - 30;
$$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'klinova-meudia-limpeza';
    PERFORM cron.schedule('klinova-meudia-limpeza', '17 4 * * *', 'SELECT private.day_task_cleanup()');
  END IF;
END $$;
