-- Pesquisa de satisfação após o tratamento (docs/ux/spec-pesquisa-satisfacao.md, decisões Q1–Q7).

-- Prazo por tratamento (nulo = padrão da clínica) e ajustes da clínica.
ALTER TABLE public.treatments ADD COLUMN IF NOT EXISTS survey_days int
  CHECK (survey_days IS NULL OR survey_days BETWEEN 1 AND 180);
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS survey_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS survey_default_days int NOT NULL DEFAULT 7
  CHECK (survey_default_days BETWEEN 1 AND 180);
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS survey_text text
  CHECK (survey_text IS NULL OR length(survey_text) <= 1000);
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS google_review_url text
  CHECK (google_review_url IS NULL OR (google_review_url ~ '^https://[^\s]+$' AND length(google_review_url) <= 500));

CREATE TABLE IF NOT EXISTS public.satisfaction_surveys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL UNIQUE REFERENCES public.appointments(id) ON DELETE CASCADE,
  treatment_id uuid REFERENCES public.treatments(id) ON DELETE SET NULL,
  professional_id uuid REFERENCES public.professionals(id) ON DELETE SET NULL,
  token_hash text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL,
  sent_at timestamptz,
  sent_by uuid,
  sent_via text CHECK (sent_via IN ('whatsapp_link', 'aura', 'copied')),
  skipped_at timestamptz,
  cancelled_at timestamptz,
  answered_at timestamptz,
  q_feeling smallint CHECK (q_feeling BETWEEN 1 AND 5),
  q_result smallint CHECK (q_result BETWEEN 1 AND 5),
  q_service smallint CHECK (q_service BETWEEN 1 AND 5),
  q_nps smallint CHECK (q_nps BETWEEN 0 AND 10),
  comment text CHECK (comment IS NULL OR length(comment) <= 1000),
  had_reaction boolean NOT NULL DEFAULT false,
  reaction_text text CHECK (reaction_text IS NULL OR length(reaction_text) <= 1000),
  is_low boolean NOT NULL DEFAULT false,
  handled_at timestamptz,
  handled_by uuid,
  handled_by_name text,
  handled_note text CHECK (handled_note IS NULL OR length(handled_note) <= 1000)
);
CREATE INDEX IF NOT EXISTS satisfaction_surveys_due_idx ON public.satisfaction_surveys (clinic_id, due_at)
  WHERE sent_at IS NULL AND skipped_at IS NULL AND cancelled_at IS NULL;
CREATE INDEX IF NOT EXISTS satisfaction_surveys_patient_idx ON public.satisfaction_surveys (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS satisfaction_surveys_low_idx ON public.satisfaction_surveys (clinic_id)
  WHERE is_low AND handled_at IS NULL;

-- Profissional ligado à pessoa logada (para ver só os próprios atendimentos, Q4).
CREATE OR REPLACE FUNCTION private.my_professional_ids(p_clinic uuid)
RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(array_agg(id), '{}') FROM public.professionals WHERE clinic_id = p_clinic AND user_id = auth.uid()
$$;

-- Quem vê a pesquisa: admin e recepção (todas); profissional (só as dele). Vendas não.
CREATE OR REPLACE FUNCTION private.can_see_survey(p_clinic uuid, p_professional uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.has_clinic_role(auth.uid(), p_clinic, 'admin') OR public.has_clinic_role(auth.uid(), p_clinic, 'receptionist')
      OR (public.has_clinic_role(auth.uid(), p_clinic, 'professional') AND p_professional = ANY (private.my_professional_ids(p_clinic)))
$$;

ALTER TABLE public.satisfaction_surveys ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Care staff reads surveys" ON public.satisfaction_surveys;
CREATE POLICY "Care staff reads surveys" ON public.satisfaction_surveys FOR SELECT TO authenticated
  USING (private.can_see_survey(clinic_id, professional_id));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.satisfaction_surveys FROM anon, authenticated;
REVOKE ALL ON public.satisfaction_surveys FROM anon;

-- Dia de envio às 10h (horário comercial de Brasília).
CREATE OR REPLACE FUNCTION private.survey_due(p_from timestamptz, p_days int)
RETURNS timestamptz LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT ((p_from AT TIME ZONE 'America/Sao_Paulo')::date + p_days + time '10:00') AT TIME ZONE 'America/Sao_Paulo'
$$;

-- Atendimento concluído → cria a pesquisa; reaberto → cancela a que não foi enviada.
CREATE OR REPLACE FUNCTION private.appointments_survey()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_enabled boolean; v_days int; v_due timestamptz;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status::text = 'completed' AND NEW.status::text <> 'completed' THEN
    UPDATE public.satisfaction_surveys SET cancelled_at = now()
     WHERE appointment_id = NEW.id AND sent_at IS NULL AND cancelled_at IS NULL;
    RETURN NEW;
  END IF;
  IF NEW.status::text <> 'completed' OR (TG_OP = 'UPDATE' AND OLD.status::text = 'completed')
     OR NEW.patient_id IS NULL OR NEW.appointment_type = 'evaluation' THEN
    RETURN NEW;
  END IF;
  SELECT c.survey_enabled, coalesce(t.survey_days, c.survey_default_days, 7) INTO v_enabled, v_days
    FROM public.clinics c LEFT JOIN public.treatments t ON t.id = NEW.treatment_id
   WHERE c.id = NEW.clinic_id;
  IF NOT coalesce(v_enabled, false) THEN RETURN NEW; END IF;
  v_due := private.survey_due(coalesce(NEW.completed_at, now()), v_days);
  -- No máximo uma pesquisa a cada 30 dias por paciente (Q6).
  IF EXISTS (SELECT 1 FROM public.satisfaction_surveys s WHERE s.patient_id = NEW.patient_id
              AND s.sent_at IS NOT NULL AND s.sent_at > v_due - interval '30 days') THEN
    RETURN NEW;
  END IF;
  -- Uma por vez: a do atendimento mais recente substitui a que ainda não saiu.
  UPDATE public.satisfaction_surveys SET cancelled_at = now()
   WHERE patient_id = NEW.patient_id AND sent_at IS NULL AND skipped_at IS NULL AND cancelled_at IS NULL;
  INSERT INTO public.satisfaction_surveys (clinic_id, patient_id, appointment_id, treatment_id, professional_id, due_at)
  VALUES (NEW.clinic_id, NEW.patient_id, NEW.id, NEW.treatment_id, NEW.professional_id, v_due)
  ON CONFLICT (appointment_id) DO UPDATE SET cancelled_at = NULL, due_at = EXCLUDED.due_at
    WHERE public.satisfaction_surveys.sent_at IS NULL;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS appointments_survey ON public.appointments;
CREATE TRIGGER appointments_survey AFTER INSERT OR UPDATE OF status ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION private.appointments_survey();

-- Envio: gera o link (só o hash fica guardado) e registra quem enviou e por onde.
CREATE OR REPLACE FUNCTION public.survey_prepare(p_survey_id uuid, p_channel text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record; v_token text;
BEGIN
  SELECT s.*, p.full_name, p.phone, t.name AS treatment_name, c.name AS clinic_name, c.survey_text
    INTO v
    FROM public.satisfaction_surveys s
    JOIN public.patients p ON p.id = s.patient_id
    JOIN public.clinics c ON c.id = s.clinic_id
    LEFT JOIN public.treatments t ON t.id = s.treatment_id
   WHERE s.id = p_survey_id;
  IF v.id IS NULL OR NOT private.can_see_survey(v.clinic_id, v.professional_id) THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  IF p_channel NOT IN ('whatsapp_link', 'aura', 'copied') THEN
    RAISE EXCEPTION 'Canal inválido.' USING ERRCODE = '22023';
  END IF;
  IF v.cancelled_at IS NOT NULL OR v.answered_at IS NOT NULL THEN
    RAISE EXCEPTION 'Esta pesquisa não está mais aberta.' USING ERRCODE = '22023';
  END IF;
  -- Reenviar gera link novo (o anterior deixa de valer).
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  UPDATE public.satisfaction_surveys
     SET token_hash = encode(sha256(convert_to(v_token, 'UTF8')), 'hex'),
         sent_at = now(), sent_by = auth.uid(), sent_via = p_channel, skipped_at = NULL
   WHERE id = v.id;
  RETURN jsonb_build_object('token', v_token, 'patient_id', v.patient_id, 'patient_name', v.full_name, 'phone', v.phone,
    'treatment_name', v.treatment_name, 'clinic_name', v.clinic_name, 'survey_text', v.survey_text,
    'days', greatest(1, ((v.due_at AT TIME ZONE 'America/Sao_Paulo')::date
                         - (v.created_at AT TIME ZONE 'America/Sao_Paulo')::date)));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.survey_prepare(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.survey_prepare(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.survey_skip(p_survey_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record;
BEGIN
  SELECT clinic_id, professional_id INTO v FROM public.satisfaction_surveys WHERE id = p_survey_id;
  IF v.clinic_id IS NULL OR NOT private.can_see_survey(v.clinic_id, v.professional_id) THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.satisfaction_surveys SET skipped_at = now() WHERE id = p_survey_id AND sent_at IS NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.survey_skip(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.survey_skip(uuid) TO authenticated;

-- "Falei com a paciente": tira o aviso do sino e fica no prontuário.
CREATE OR REPLACE FUNCTION public.survey_handled(p_survey_id uuid, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record; v_name text;
BEGIN
  SELECT clinic_id, professional_id INTO v FROM public.satisfaction_surveys WHERE id = p_survey_id;
  IF v.clinic_id IS NULL OR NOT private.can_see_survey(v.clinic_id, v.professional_id) THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(coalesce(p_note, ''))) = 0 OR length(p_note) > 1000 THEN
    RAISE EXCEPTION 'Escreva uma nota curta (até 1.000 caracteres).' USING ERRCODE = '22023';
  END IF;
  SELECT coalesce(nullif(raw_user_meta_data->>'full_name', ''), nullif(raw_user_meta_data->>'name', ''), split_part(email, '@', 1))
    INTO v_name FROM auth.users WHERE id = auth.uid();
  UPDATE public.satisfaction_surveys
     SET handled_at = now(), handled_by = auth.uid(), handled_by_name = v_name, handled_note = btrim(p_note)
   WHERE id = p_survey_id AND answered_at IS NOT NULL AND handled_at IS NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.survey_handled(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.survey_handled(uuid, text) TO authenticated;

-- Página pública: só o primeiro nome, o tratamento e a marca da clínica (Q2: sem confirmação).
CREATE OR REPLACE FUNCTION public.survey_public_get(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record;
BEGIN
  SELECT s.*, split_part(btrim(p.full_name), ' ', 1) AS first_name, t.name AS treatment_name,
         c.name AS clinic_name, c.logo_url
    INTO v
    FROM public.satisfaction_surveys s
    JOIN public.patients p ON p.id = s.patient_id
    JOIN public.clinics c ON c.id = s.clinic_id
    LEFT JOIN public.treatments t ON t.id = s.treatment_id
   WHERE s.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  IF v.id IS NULL OR v.cancelled_at IS NOT NULL THEN RETURN jsonb_build_object('state', 'invalid'); END IF;
  RETURN jsonb_build_object(
    'state', CASE WHEN v.answered_at IS NOT NULL THEN 'answered'
                  WHEN v.sent_at < now() - interval '30 days' THEN 'expired' ELSE 'open' END,
    'first_name', v.first_name, 'treatment_name', v.treatment_name,
    'clinic_name', v.clinic_name, 'logo_url', v.logo_url);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.survey_public_get(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.survey_public_get(text) TO anon, authenticated;

-- Resposta pública (uma vez). Nota baixa (Q7) marca a paciente e avisa a clínica.
CREATE OR REPLACE FUNCTION public.survey_public_answer(
  p_token text, p_feeling int, p_result int, p_service int, p_nps int,
  p_comment text DEFAULT NULL, p_had_reaction boolean DEFAULT false, p_reaction_text text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record; v_low boolean; v_code text; v_referral boolean;
BEGIN
  SELECT s.*, c.google_review_url INTO v
    FROM public.satisfaction_surveys s JOIN public.clinics c ON c.id = s.clinic_id
   WHERE s.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
   FOR UPDATE OF s;
  IF v.id IS NULL OR v.cancelled_at IS NOT NULL OR v.sent_at < now() - interval '30 days' THEN
    RAISE EXCEPTION 'Este link não está mais disponível.' USING ERRCODE = '22023';
  END IF;
  IF v.answered_at IS NOT NULL THEN
    RAISE EXCEPTION 'Esta pesquisa já foi respondida.' USING ERRCODE = '22023';
  END IF;
  IF p_feeling NOT BETWEEN 1 AND 5 OR p_result NOT BETWEEN 1 AND 5 OR p_service NOT BETWEEN 1 AND 5 OR p_nps NOT BETWEEN 0 AND 10 THEN
    RAISE EXCEPTION 'Responda todas as notas.' USING ERRCODE = '22023';
  END IF;
  v_low := p_feeling <= 2 OR p_result <= 2 OR p_service <= 2 OR p_nps <= 6 OR coalesce(p_had_reaction, false);
  UPDATE public.satisfaction_surveys
     SET answered_at = now(), q_feeling = p_feeling, q_result = p_result, q_service = p_service, q_nps = p_nps,
         comment = nullif(btrim(left(coalesce(p_comment, ''), 1000)), ''),
         had_reaction = coalesce(p_had_reaction, false),
         reaction_text = CASE WHEN p_had_reaction THEN nullif(btrim(left(coalesce(p_reaction_text, ''), 1000)), '') END,
         is_low = v_low
   WHERE id = v.id;
  IF v_low THEN
    UPDATE public.patients
       SET dissatisfaction_flag = true,
           dissatisfaction_level = CASE WHEN p_had_reaction OR least(p_feeling, p_result, p_service) <= 1 THEN 'high' ELSE 'medium' END,
           dissatisfaction_reason = 'Pesquisa: ' || CASE WHEN p_had_reaction THEN 'relatou reação; ' ELSE '' END
             || 'como está ' || p_feeling || '/5, resultado ' || p_result || '/5, atendimento ' || p_service || '/5, indicação ' || p_nps || '/10'
     WHERE id = v.patient_id;
    RETURN jsonb_build_object('low', true);
  END IF;
  IF p_nps >= 9 THEN
    SELECT coalesce(referral_enabled, false) INTO v_referral FROM public.clinic_service_settings WHERE clinic_id = v.clinic_id;
    IF coalesce(v_referral, false) THEN
      SELECT referral_code INTO v_code FROM public.patients WHERE id = v.patient_id;
      IF v_code IS NULL THEN
        LOOP
          v_code := lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
          BEGIN
            UPDATE public.patients SET referral_code = v_code WHERE id = v.patient_id;
            EXIT;
          EXCEPTION WHEN unique_violation THEN END;
        END LOOP;
      END IF;
    END IF;
  END IF;
  RETURN jsonb_build_object('low', false, 'promoter', p_nps >= 9,
    'google_review_url', CASE WHEN p_nps >= 9 THEN v.google_review_url END,
    'referral_code', v_code);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.survey_public_answer(text, int, int, int, int, text, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.survey_public_answer(text, int, int, int, int, text, boolean, text) TO anon, authenticated;

-- Painel de Avaliações: médias por tratamento e por profissional, indicação e taxa de resposta.
CREATE OR REPLACE FUNCTION public.survey_report(p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid; v_roles text[]; v_mine uuid[]; v_all boolean;
BEGIN
  SELECT s.clinic_id, s.roles INTO v_clinic, v_roles FROM private.staff_context() s;
  IF v_clinic IS NULL OR NOT (v_roles && ARRAY['admin', 'receptionist', 'professional']) THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  v_all := v_roles && ARRAY['admin', 'receptionist'];
  v_mine := private.my_professional_ids(v_clinic);
  RETURN (
    WITH s AS (
      SELECT x.* FROM public.satisfaction_surveys x
       WHERE x.clinic_id = v_clinic AND x.sent_at IS NOT NULL
         AND (x.sent_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN p_from AND p_to
         AND (v_all OR x.professional_id = ANY (v_mine))
    ), a AS (SELECT * FROM s WHERE answered_at IS NOT NULL),
    portal AS (
      SELECT f.* FROM public.session_feedback f
       WHERE f.clinic_id = v_clinic AND (f.created_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN p_from AND p_to
         AND (v_all OR f.professional_id = ANY (v_mine))
    )
    SELECT jsonb_build_object(
      'sent', (SELECT count(*) FROM s),
      'answered', (SELECT count(*) FROM a),
      'low', (SELECT count(*) FROM a WHERE is_low),
      'nps', (SELECT CASE WHEN count(*) = 0 THEN NULL ELSE round(100.0 * (count(*) FILTER (WHERE q_nps >= 9) - count(*) FILTER (WHERE q_nps <= 6)) / count(*)) END FROM a),
      'avg_feeling', (SELECT round(avg(q_feeling), 1) FROM a),
      'avg_result', (SELECT round(avg(q_result), 1) FROM a),
      'avg_service', (SELECT round(avg(q_service), 1) FROM a),
      'portal_count', (SELECT count(*) FROM portal),
      'portal_avg', (SELECT round(avg(rating), 1) FROM portal),
      'by_treatment', coalesce((SELECT jsonb_agg(r ORDER BY r->>'name') FROM (
          SELECT jsonb_build_object('name', coalesce(t.name, 'Sem tratamento'), 'answered', count(*),
                   'avg_result', round(avg(a.q_result), 1), 'avg_feeling', round(avg(a.q_feeling), 1),
                   'nps', round(100.0 * (count(*) FILTER (WHERE a.q_nps >= 9) - count(*) FILTER (WHERE a.q_nps <= 6)) / count(*))) AS r
            FROM a LEFT JOIN public.treatments t ON t.id = a.treatment_id GROUP BY t.name) z), '[]'::jsonb),
      'by_professional', coalesce((SELECT jsonb_agg(r ORDER BY r->>'name') FROM (
          SELECT jsonb_build_object('name', coalesce(pr.full_name, 'Sem profissional'), 'answered', count(*),
                   'avg_service', round(avg(a.q_service), 1), 'avg_result', round(avg(a.q_result), 1)) AS r
            FROM a LEFT JOIN public.professionals pr ON pr.id = a.professional_id GROUP BY pr.full_name) z), '[]'::jsonb)
    ));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.survey_report(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.survey_report(date, date) TO authenticated;

-- Sino: pacientes com nota baixa sem retorno (admin e recepção; profissional, as dele).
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

  IF v_roles && ARRAY['admin', 'receptionist', 'professional'] THEN
    SELECT count(*) INTO v_n FROM public.satisfaction_surveys x
     WHERE x.clinic_id = v_clinic AND x.is_low AND x.handled_at IS NULL
       AND (v_roles && ARRAY['admin', 'receptionist'] OR x.professional_id = ANY (private.my_professional_ids(v_clinic)));
    IF v_n > 0 THEN
      code := 'survey_low'; total := v_n; url := '/clinic/feedback?aba=retorno'; RETURN NEXT;
    END IF;
  END IF;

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

-- Prontuário: inclui "Pesquisa respondida" na linha do tempo (Q4: profissional só vê a dos próprios atendimentos).
CREATE OR REPLACE FUNCTION public.patient_chart(
  p_patient_id uuid, p_before timestamptz DEFAULT NULL, p_kind text DEFAULT 'all', p_search text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid; v_items jsonb; v_full boolean; v_before timestamptz := coalesce(p_before, 'infinity'::timestamptz);
  v_kind text := coalesce(nullif(p_kind, ''), 'all'); v_search text := nullif(btrim(coalesce(p_search, '')), '');
BEGIN
  SELECT clinic_id INTO v_clinic FROM public.patients WHERE id = p_patient_id;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501'; END IF;
  v_full := private.is_clinical_staff(v_clinic);
  IF NOT v_full AND NOT public.has_clinic_role(auth.uid(), v_clinic, 'receptionist') THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  IF NOT v_full THEN
    RETURN jsonb_build_object('alert', private.chart_alert(p_patient_id), 'full', false, 'items', '[]'::jsonb, 'has_more', false);
  END IF;

  -- Registro de acesso (uma vez a cada 30 minutos por pessoa e paciente).
  IF p_before IS NULL AND NOT EXISTS (SELECT 1 FROM public.access_logs WHERE user_id = auth.uid() AND patient_id = p_patient_id
       AND action = 'record_view' AND detail = 'Prontuário' AND created_at > now() - interval '30 minutes') THEN
    INSERT INTO public.access_logs (clinic_id, user_id, patient_id, action, detail)
    VALUES (v_clinic, auth.uid(), p_patient_id, 'record_view', 'Prontuário');
  END IF;

  WITH t AS (
    SELECT n.created_at AS at, 'note' AS kind, jsonb_build_object(
      'id', n.id, 'author', coalesce(n.author_name, 'Equipe'), 'imported', n.imported,
      'body', CASE WHEN n.hidden_at IS NULL THEN n.body END,
      'procedures', CASE WHEN n.hidden_at IS NULL THEN n.procedures ELSE '[]'::jsonb END,
      'appointment_id', n.appointment_id, 'corrects_id', n.corrects_id,
      'corrects_at', (SELECT c.created_at FROM public.clinical_notes c WHERE c.id = n.corrects_id),
      'corrected_at', (SELECT min(c.created_at) FROM public.clinical_notes c WHERE c.corrects_id = n.id AND c.hidden_at IS NULL),
      'hidden_at', n.hidden_at, 'hidden_reason', n.hidden_reason) AS data
      FROM public.clinical_notes n
     WHERE n.patient_id = p_patient_id AND v_kind IN ('all', 'notes')
       AND (v_search IS NULL OR n.body ILIKE '%' || v_search || '%' OR n.procedures::text ILIKE '%' || v_search || '%')
    UNION ALL
    SELECT s.performed_at, 'session', jsonb_build_object('id', s.id, 'session_number', s.session_number, 'total_sessions', s.total_sessions,
      'treatment', tr.name, 'notes', s.notes, 'products_used', s.products_used, 'observations', s.observations,
      'appointment_id', s.appointment_id)
      FROM public.session_records s LEFT JOIN public.treatments tr ON tr.id = s.treatment_id
     WHERE s.patient_id = p_patient_id AND v_kind IN ('all', 'sessions') AND v_search IS NULL
    UNION ALL
    SELECT m.recorded_at, 'metric', jsonb_build_object('id', m.id, 'metric_type', m.metric_type, 'value', m.value, 'unit', m.unit, 'notes', m.notes)
      FROM public.patient_metrics m
     WHERE m.patient_id = p_patient_id AND v_kind = 'all' AND v_search IS NULL
    UNION ALL
    SELECT a.filled_at, 'anamnese', jsonb_build_object('id', a.id, 'name', coalesce(a.template_name, a.title, 'Anamnese'))
      FROM public.patient_anamneses a
     WHERE a.patient_id = p_patient_id AND a.filled_at IS NOT NULL AND a.cancelled_at IS NULL
       AND v_kind IN ('all', 'anamneses') AND v_search IS NULL
    UNION ALL
    SELECT max(p.taken_at), 'photos', jsonb_build_object('day', (p.taken_at AT TIME ZONE 'America/Sao_Paulo')::date, 'count', count(*),
      'photos', (array_agg(jsonb_build_object('id', p.id, 'path', coalesce(p.thumbnail_url, p.photo_url), 'type', p.photo_type) ORDER BY p.taken_at))[1:4])
      FROM public.patient_photos p
     WHERE p.patient_id = p_patient_id AND v_kind IN ('all', 'photos') AND v_search IS NULL
     GROUP BY (p.taken_at AT TIME ZONE 'America/Sao_Paulo')::date
    UNION ALL
    SELECT c.sent_at, 'aftercare', jsonb_build_object('id', c.id, 'channel', c.channel, 'body', c.body,
      'author', coalesce(c.sent_by_name, 'Equipe'), 'appointment_id', c.appointment_id)
      FROM public.aftercare_sends c
     WHERE c.patient_id = p_patient_id AND v_kind IN ('all', 'notes') AND v_search IS NULL
    UNION ALL
    SELECT sv.answered_at, 'survey', jsonb_build_object('id', sv.id, 'feeling', sv.q_feeling, 'result', sv.q_result,
      'service', sv.q_service, 'nps', sv.q_nps, 'comment', sv.comment, 'had_reaction', sv.had_reaction,
      'reaction_text', sv.reaction_text, 'is_low', sv.is_low, 'treatment', tr2.name,
      'handled_at', sv.handled_at, 'handled_by', sv.handled_by_name, 'handled_note', sv.handled_note)
      FROM public.satisfaction_surveys sv LEFT JOIN public.treatments tr2 ON tr2.id = sv.treatment_id
     WHERE sv.patient_id = p_patient_id AND sv.answered_at IS NOT NULL AND v_kind IN ('all', 'notes') AND v_search IS NULL
       AND private.can_see_survey(sv.clinic_id, sv.professional_id)
  ), page AS (
    SELECT * FROM t WHERE at < v_before ORDER BY at DESC LIMIT 31
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('at', at, 'kind', kind) || data ORDER BY at DESC), '[]'::jsonb) INTO v_items FROM page;

  RETURN jsonb_build_object('alert', private.chart_alert(p_patient_id), 'full', true,
    'items', CASE WHEN jsonb_array_length(v_items) > 30 THEN v_items - 30 ELSE v_items END,
    'has_more', jsonb_array_length(v_items) > 30);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.patient_chart(uuid, timestamptz, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.patient_chart(uuid, timestamptz, text, text) TO authenticated;

