-- Pós-sessão: agradecimento e cuidados (docs/ux/spec-pos-sessao.md, decisões S1–S6).

-- Cuidados pós-procedimento no cadastro do tratamento (só o admin altera).
ALTER TABLE public.treatments ADD COLUMN IF NOT EXISTS aftercare_text text
  CHECK (aftercare_text IS NULL OR length(aftercare_text) <= 2000);

CREATE OR REPLACE FUNCTION private.treatments_aftercare_admin_only()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.aftercare_text IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.aftercare_text END)
     AND auth.uid() IS NOT NULL AND NOT public.has_clinic_role(auth.uid(), NEW.clinic_id, 'admin') THEN
    RAISE EXCEPTION 'Só o administrador altera os cuidados do tratamento.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS treatments_aftercare_admin_only ON public.treatments;
CREATE TRIGGER treatments_aftercare_admin_only BEFORE INSERT OR UPDATE OF aftercare_text ON public.treatments
  FOR EACH ROW EXECUTE FUNCTION private.treatments_aftercare_admin_only();

-- Lembrete "Como você está?" 48 h depois (desligado por padrão).
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS aftercare_followup_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS aftercare_followup_text text
  CHECK (aftercare_followup_text IS NULL OR length(aftercare_followup_text) <= 1000);

-- Envios de cuidados (um por atendimento).
CREATE TABLE IF NOT EXISTS public.aftercare_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL UNIQUE REFERENCES public.appointments(id) ON DELETE CASCADE,
  treatment_id uuid REFERENCES public.treatments(id) ON DELETE SET NULL,
  sent_by uuid,
  sent_by_name text,
  sent_at timestamptz NOT NULL DEFAULT now(),
  channel text NOT NULL CHECK (channel IN ('whatsapp_link', 'aura', 'copied')),
  body text NOT NULL CHECK (length(body) <= 4000),
  followup_at timestamptz,
  followup_sent_at timestamptz,
  followup_cancelled_at timestamptz
);
CREATE INDEX IF NOT EXISTS aftercare_sends_patient_idx ON public.aftercare_sends (patient_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS aftercare_sends_followup_idx ON public.aftercare_sends (clinic_id, followup_at)
  WHERE followup_at IS NOT NULL AND followup_sent_at IS NULL AND followup_cancelled_at IS NULL;
ALTER TABLE public.aftercare_sends ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Care staff reads aftercare sends" ON public.aftercare_sends;
CREATE POLICY "Care staff reads aftercare sends" ON public.aftercare_sends FOR SELECT TO authenticated
  USING (public.has_clinic_role(auth.uid(), clinic_id, 'admin') OR public.has_clinic_role(auth.uid(), clinic_id, 'professional')
         OR public.has_clinic_role(auth.uid(), clinic_id, 'receptionist'));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.aftercare_sends FROM anon, authenticated;
REVOKE ALL ON public.aftercare_sends FROM anon;

CREATE OR REPLACE FUNCTION private.is_care_staff(p_clinic uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.has_clinic_role(auth.uid(), p_clinic, 'admin') OR public.has_clinic_role(auth.uid(), p_clinic, 'professional')
      OR public.has_clinic_role(auth.uid(), p_clinic, 'receptionist')
$$;

-- 48 h depois, em horário comercial (8h–20h de Brasília); fora disso, 9h do dia seguinte.
CREATE OR REPLACE FUNCTION private.aftercare_followup_time(p_from timestamptz)
RETURNS timestamptz LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN extract(hour FROM (p_from + interval '48 hours') AT TIME ZONE 'America/Sao_Paulo') BETWEEN 8 AND 19
      THEN p_from + interval '48 hours'
    WHEN extract(hour FROM (p_from + interval '48 hours') AT TIME ZONE 'America/Sao_Paulo') < 8
      THEN (date_trunc('day', (p_from + interval '48 hours') AT TIME ZONE 'America/Sao_Paulo') + interval '9 hours') AT TIME ZONE 'America/Sao_Paulo'
    ELSE (date_trunc('day', (p_from + interval '48 hours') AT TIME ZONE 'America/Sao_Paulo') + interval '1 day 9 hours') AT TIME ZONE 'America/Sao_Paulo'
  END
$$;

-- Dados para montar a mensagem (o texto final é montado e conferido na tela).
CREATE OR REPLACE FUNCTION public.aftercare_prepare(p_appointment_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_a record; v_next timestamptz; v_sent record;
BEGIN
  SELECT a.id, a.clinic_id, a.patient_id, a.appointment_type, a.status::text AS status, a.treatment_id,
         p.full_name, p.phone, t.name AS treatment_name, t.aftercare_text
    INTO v_a
    FROM public.appointments a
    JOIN public.patients p ON p.id = a.patient_id
    LEFT JOIN public.treatments t ON t.id = a.treatment_id
   WHERE a.id = p_appointment_id;
  IF v_a.id IS NULL OR NOT private.is_care_staff(v_a.clinic_id) THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  SELECT min(start_time) INTO v_next FROM public.appointments
   WHERE patient_id = v_a.patient_id AND start_time > now() AND id <> v_a.id
     AND status::text NOT IN ('cancelled', 'no_show', 'completed', 'rescheduled');
  SELECT channel, sent_at INTO v_sent FROM public.aftercare_sends WHERE appointment_id = v_a.id;
  RETURN jsonb_build_object(
    'appointment_id', v_a.id, 'patient_id', v_a.patient_id, 'patient_name', v_a.full_name, 'phone', v_a.phone,
    'evaluation', v_a.appointment_type = 'evaluation', 'status', v_a.status,
    'treatment_id', v_a.treatment_id, 'treatment_name', v_a.treatment_name, 'aftercare_text', v_a.aftercare_text,
    'next_session_at', v_next,
    'sent_at', v_sent.sent_at, 'sent_channel', v_sent.channel,
    'can_edit_aftercare', public.has_clinic_role(auth.uid(), v_a.clinic_id, 'admin'));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.aftercare_prepare(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aftercare_prepare(uuid) TO authenticated;

-- Grava o envio (uma vez por atendimento) e agenda o lembrete se a clínica ligou.
CREATE OR REPLACE FUNCTION public.aftercare_record(p_appointment_id uuid, p_body text, p_channel text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_a record; v_id uuid; v_name text; v_follow boolean;
BEGIN
  SELECT id, clinic_id, patient_id, treatment_id INTO v_a FROM public.appointments WHERE id = p_appointment_id;
  IF v_a.id IS NULL OR v_a.patient_id IS NULL OR NOT private.is_care_staff(v_a.clinic_id) THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  IF p_channel NOT IN ('whatsapp_link', 'aura', 'copied') THEN
    RAISE EXCEPTION 'Canal inválido.' USING ERRCODE = '22023';
  END IF;
  IF length(btrim(coalesce(p_body, ''))) = 0 OR length(p_body) > 4000 THEN
    RAISE EXCEPTION 'Mensagem vazia ou muito longa.' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_id FROM public.aftercare_sends WHERE appointment_id = v_a.id;
  IF v_id IS NOT NULL THEN
    -- Repetir não duplica; só registra se passou a ir pela Aura.
    IF p_channel = 'aura' THEN UPDATE public.aftercare_sends SET channel = 'aura' WHERE id = v_id; END IF;
    RETURN v_id;
  END IF;
  SELECT coalesce(nullif(raw_user_meta_data->>'full_name', ''), nullif(raw_user_meta_data->>'name', ''), split_part(email, '@', 1))
    INTO v_name FROM auth.users WHERE id = auth.uid();
  SELECT aftercare_followup_enabled INTO v_follow FROM public.clinics WHERE id = v_a.clinic_id;
  INSERT INTO public.aftercare_sends (clinic_id, patient_id, appointment_id, treatment_id, sent_by, sent_by_name, channel, body, followup_at)
  VALUES (v_a.clinic_id, v_a.patient_id, v_a.id, v_a.treatment_id, auth.uid(), v_name, p_channel, btrim(p_body),
          CASE WHEN v_follow THEN private.aftercare_followup_time(now()) END)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.aftercare_record(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aftercare_record(uuid, text, text) TO authenticated;

-- Lembrete feito (Meu dia).
CREATE OR REPLACE FUNCTION public.aftercare_followup_done(p_send_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid;
BEGIN
  SELECT clinic_id INTO v_clinic FROM public.aftercare_sends WHERE id = p_send_id;
  IF v_clinic IS NULL OR NOT private.is_care_staff(v_clinic) THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.aftercare_sends SET followup_sent_at = now()
   WHERE id = p_send_id AND followup_sent_at IS NULL AND followup_cancelled_at IS NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.aftercare_followup_done(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aftercare_followup_done(uuid) TO authenticated;

-- Atendimento reaberto: cancela o lembrete.
CREATE OR REPLACE FUNCTION private.appointments_cancel_aftercare_followup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.status::text = 'completed' AND NEW.status::text <> 'completed' THEN
    UPDATE public.aftercare_sends SET followup_cancelled_at = now()
     WHERE appointment_id = NEW.id AND followup_at IS NOT NULL AND followup_sent_at IS NULL AND followup_cancelled_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS appointments_cancel_aftercare_followup ON public.appointments;
CREATE TRIGGER appointments_cancel_aftercare_followup AFTER UPDATE OF status ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION private.appointments_cancel_aftercare_followup();

-- Prontuário: inclui "Cuidados enviados" na linha do tempo.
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

