-- UX Fase 1: busca global (⌘K) e avisos do sino calculados na hora.
-- Spec: docs/ux/spec-ux-fase1.md (§3, §4; decisões F1–F3).

-- Perfis ativos da pessoa logada na clínica dela (equipe; paciente não entra).
CREATE OR REPLACE FUNCTION private.staff_context()
RETURNS TABLE (clinic_id uuid, roles text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH c AS (
    SELECT ur.clinic_id FROM public.user_roles ur
     WHERE ur.user_id = auth.uid() AND ur.is_active
       AND ur.role IN ('admin', 'receptionist', 'professional', 'sales')
     ORDER BY ur.clinic_id LIMIT 1
  )
  SELECT c.clinic_id,
         array(SELECT ur.role::text FROM public.user_roles ur
                WHERE ur.user_id = auth.uid() AND ur.is_active AND ur.clinic_id = c.clinic_id)
    FROM c;
$$;
REVOKE EXECUTE ON FUNCTION private.staff_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.staff_context() TO authenticated;

-- Busca global. Pacientes por nome, telefone ou CPF completo (F2); leads só para
-- admin, recepção e vendas (F3); agendamentos de hoje e amanhã.
CREATE OR REPLACE FUNCTION public.global_search(p_query text, p_limit int DEFAULT 8)
RETURNS TABLE (kind text, id uuid, title text, subtitle text, url text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_clinic uuid; v_roles text[];
  v_q text := btrim(coalesce(p_query, ''));
  v_digits text := regexp_replace(coalesce(p_query, ''), '\D', '', 'g');
  v_like text;
  v_lim int := least(greatest(coalesce(p_limit, 8), 1), 20);
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  SELECT s.clinic_id, s.roles INTO v_clinic, v_roles FROM private.staff_context() s;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501'; END IF;
  IF length(v_q) < 2 THEN RETURN; END IF;
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  RETURN QUERY
    SELECT 'patient'::text, p.id, p.full_name,
           coalesce(p.phone, ''), '/clinic/patients/' || p.id
      FROM public.patients p
     WHERE p.clinic_id = v_clinic AND p.anonymized_at IS NULL
       AND (p.full_name ILIKE v_like
            OR (length(v_digits) >= 4 AND regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') LIKE '%' || v_digits || '%')
            OR (length(v_digits) = 11 AND regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g') = v_digits))
     ORDER BY p.full_name
     LIMIT v_lim;

  IF v_roles && ARRAY['admin', 'receptionist', 'sales'] THEN
    RETURN QUERY
      SELECT 'lead'::text, l.id, l.full_name,
             coalesce(l.phone, ''), '/clinic/crm?leadId=' || l.id
        FROM public.leads l
       WHERE l.clinic_id = v_clinic AND l.deleted_at IS NULL
         AND (l.full_name ILIKE v_like
              OR (length(v_digits) >= 4 AND regexp_replace(coalesce(l.phone, ''), '\D', '', 'g') LIKE '%' || v_digits || '%'))
       ORDER BY l.created_at DESC
       LIMIT v_lim;
  END IF;

  IF v_roles && ARRAY['admin', 'receptionist', 'professional'] THEN
    RETURN QUERY
      SELECT 'appointment'::text, a.id, coalesce(p.full_name, l.full_name, 'Agendamento'),
             to_char(a.start_time AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
             '/clinic/appointments?visao=day&data=' || to_char(a.start_time AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')
        FROM public.appointments a
        LEFT JOIN public.patients p ON p.id = a.patient_id
        LEFT JOIN public.leads l ON l.id = a.lead_id
       WHERE a.clinic_id = v_clinic
         AND (a.start_time AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN v_today AND v_today + 1
         AND a.status NOT IN ('cancelled', 'rescheduled')
         AND coalesce(p.full_name, l.full_name, '') ILIKE v_like
       ORDER BY a.start_time
       LIMIT v_lim;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.global_search(text, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.global_search(text, int) TO authenticated;

-- Avisos do sino (D7, F1): calculados na hora, somem quando a pendência é resolvida.
CREATE OR REPLACE FUNCTION public.clinic_alerts()
RETURNS TABLE (code text, total bigint, url text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_clinic uuid; v_roles text[];
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_n bigint;
BEGIN
  SELECT s.clinic_id, s.roles INTO v_clinic, v_roles FROM private.staff_context() s;
  IF v_clinic IS NULL THEN RETURN; END IF;

  IF v_roles && ARRAY['admin', 'receptionist'] THEN
    SELECT count(*) INTO v_n FROM public.appointments a
     WHERE a.clinic_id = v_clinic AND a.status = 'scheduled' AND a.confirmed_at IS NULL
       AND (a.start_time AT TIME ZONE 'America/Sao_Paulo')::date = v_today + 1;
    IF v_n > 0 THEN
      code := 'confirm_tomorrow'; total := v_n;
      url := '/clinic/appointments?visao=day&data=' || to_char(v_today + 1, 'YYYY-MM-DD'); RETURN NEXT;
    END IF;

    SELECT count(*) INTO v_n FROM public.appointments a
     WHERE a.clinic_id = v_clinic AND a.status = 'no_show' AND a.rescheduled_to IS NULL
       AND (a.start_time AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN v_today - 7 AND v_today;
    IF v_n > 0 THEN
      code := 'no_show'; total := v_n; url := '/clinic/meu-dia'; RETURN NEXT;
    END IF;
  END IF;

  IF 'admin' = ANY (v_roles) THEN
    SELECT count(*) INTO v_n FROM public.contract_installments i
     WHERE i.clinic_id = v_clinic AND i.status = 'previsto' AND i.due_date < v_today;
    IF v_n > 0 THEN
      code := 'overdue'; total := v_n; url := '/clinic/financeiro'; RETURN NEXT;
    END IF;
  END IF;

  IF 'admin' = ANY (v_roles) OR public.can_manage_stock(auth.uid(), v_clinic) THEN
    SELECT count(*) INTO v_n FROM public.cost_items ci
     WHERE ci.clinic_id = v_clinic AND ci.stock_min > 0 AND coalesce(ci.status, 'active') NOT IN ('inactive', 'archived')
       AND coalesce((SELECT sum(sm.quantity) FROM public.stock_movements sm WHERE sm.cost_item_id = ci.id), 0) <= ci.stock_min;
    IF v_n > 0 THEN
      code := 'low_stock'; total := v_n; url := '/clinic/estoque'; RETURN NEXT;
    END IF;
  END IF;

  IF v_roles && ARRAY['admin', 'receptionist', 'sales'] THEN
    SELECT count(*) INTO v_n FROM public.leads l
     WHERE l.clinic_id = v_clinic AND l.deleted_at IS NULL AND l.kanban_stage = 'new_lead';
    IF v_n > 0 THEN
      code := 'new_leads'; total := v_n; url := '/clinic/crm'; RETURN NEXT;
    END IF;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.clinic_alerts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinic_alerts() TO authenticated;
