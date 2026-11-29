-- Anamnese para quem fez o cadastro online (lead).
-- 1) lead_ensure_patient: transforma o lead com cadastro preenchido em paciente (ou reaproveita a paciente
--    de mesmo CPF/telefone), liga o lead e os agendamentos dele. Usado pelo botão "Enviar Anamnese".
-- 2) Paciente cadastrada à mão com o mesmo CPF de um lead: liga o lead e os agendamentos automaticamente.
-- 3) Cadastro online: data de nascimento precisa indicar pelo menos 10 anos de idade.
-- 4) Acerta os casos que já existem (lead e paciente de mesmo CPF sem ligação).

CREATE OR REPLACE FUNCTION private.link_lead_to_patient(p_lead_id uuid, p_patient_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.leads SET patient_id = p_patient_id,
    signup_flags = array_remove(coalesce(signup_flags, '{}'), 'cpf_duplicate'),
    last_interaction_at = now()
  WHERE id = p_lead_id AND patient_id IS NULL;
  UPDATE public.appointments SET patient_id = p_patient_id
  WHERE lead_id = p_lead_id AND patient_id IS NULL;
$$;
REVOKE EXECUTE ON FUNCTION private.link_lead_to_patient(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.lead_ensure_patient(p_lead_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_cpf text; v_phone text; v_patient_id uuid;
BEGIN
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT public.is_clinic_staff(auth.uid(), v_lead.clinic_id) THEN
    RAISE EXCEPTION 'Lead não encontrado.' USING ERRCODE = '42501';
  END IF;

  IF v_lead.patient_id IS NOT NULL THEN
    PERFORM private.link_lead_to_patient(v_lead.id, v_lead.patient_id);
    RETURN jsonb_build_object('patient_id', v_lead.patient_id, 'created', false);
  END IF;

  IF v_lead.signup_completed_at IS NULL THEN
    RAISE EXCEPTION 'A cliente ainda não preencheu o cadastro. Envie o link de cadastro primeiro.' USING ERRCODE = '22023';
  END IF;

  v_cpf := nullif(regexp_replace(coalesce(v_lead.cpf, ''), '\D', '', 'g'), '');
  v_phone := nullif(regexp_replace(coalesce(v_lead.phone, ''), '\D', '', 'g'), '');

  SELECT p.id INTO v_patient_id FROM public.patients p
  WHERE p.clinic_id = v_lead.clinic_id AND p.anonymized_at IS NULL
    AND v_cpf IS NOT NULL AND regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g') = v_cpf
  ORDER BY p.created_at LIMIT 1;

  IF v_patient_id IS NULL AND v_phone IS NOT NULL THEN
    SELECT p.id INTO v_patient_id FROM public.patients p
    WHERE p.clinic_id = v_lead.clinic_id AND p.anonymized_at IS NULL
      AND regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') = v_phone
      AND (v_cpf IS NULL OR coalesce(regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g'), '') IN ('', v_cpf))
    ORDER BY p.created_at LIMIT 1;
  END IF;

  IF v_patient_id IS NOT NULL THEN
    PERFORM private.link_lead_to_patient(v_lead.id, v_patient_id);
    RETURN jsonb_build_object('patient_id', v_patient_id, 'created', false);
  END IF;

  INSERT INTO public.patients (clinic_id, full_name, phone, cpf, email, date_of_birth, zip_code, address, city, state, status)
  VALUES (v_lead.clinic_id, v_lead.full_name, v_lead.phone, v_cpf, v_lead.email, v_lead.birth_date,
          v_lead.zip_code, v_lead.address, v_lead.city, v_lead.state, 'active')
  RETURNING id INTO v_patient_id;

  PERFORM private.link_lead_to_patient(v_lead.id, v_patient_id);
  RETURN jsonb_build_object('patient_id', v_patient_id, 'created', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.lead_ensure_patient(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lead_ensure_patient(uuid) TO authenticated;

-- Paciente nova (ou CPF preenchido depois): liga leads sem paciente com o mesmo CPF na mesma clínica.
CREATE OR REPLACE FUNCTION private.patients_link_leads_by_cpf()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_cpf text; r record;
BEGIN
  v_cpf := nullif(regexp_replace(coalesce(NEW.cpf, ''), '\D', '', 'g'), '');
  IF v_cpf IS NULL OR length(v_cpf) <> 11 THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND v_cpf IS NOT DISTINCT FROM nullif(regexp_replace(coalesce(OLD.cpf, ''), '\D', '', 'g'), '') THEN
    RETURN NEW;
  END IF;
  FOR r IN SELECT id FROM public.leads
           WHERE clinic_id = NEW.clinic_id AND patient_id IS NULL AND deleted_at IS NULL
             AND regexp_replace(coalesce(cpf, ''), '\D', '', 'g') = v_cpf
  LOOP
    PERFORM private.link_lead_to_patient(r.id, NEW.id);
  END LOOP;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS patients_link_leads_by_cpf ON public.patients;
CREATE TRIGGER patients_link_leads_by_cpf AFTER INSERT OR UPDATE OF cpf ON public.patients
  FOR EACH ROW EXECUTE FUNCTION private.patients_link_leads_by_cpf();

-- Casos que já existem: lead sem paciente com CPF igual ao de uma paciente da clínica.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT DISTINCT ON (l.id) l.id AS lead_id, p.id AS patient_id
    FROM public.leads l
    JOIN public.patients p ON p.clinic_id = l.clinic_id AND p.anonymized_at IS NULL
      AND regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g') = regexp_replace(coalesce(l.cpf, ''), '\D', '', 'g')
    WHERE l.patient_id IS NULL AND l.deleted_at IS NULL
      AND length(regexp_replace(coalesce(l.cpf, ''), '\D', '', 'g')) = 11
    ORDER BY l.id, p.created_at
  LOOP
    PERFORM private.link_lead_to_patient(r.lead_id, r.patient_id);
  END LOOP;
END $$;

-- Cadastro online: pelo menos 10 anos de idade (evita escolher a data de hoje/ontem no calendário).
CREATE OR REPLACE FUNCTION public.lead_signup_submit(
  p_token text,
  p_full_name text,
  p_birth_date date,
  p_cpf text,
  p_phone text,
  p_consent boolean,
  p_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_link public.lead_signup_links%ROWTYPE;
  v_lead public.leads%ROWTYPE;
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_email text := lower(nullif(trim(coalesce(p_email, '')), ''));
  v_old_phone text;
  v_flags text[] := '{}';
  v_headers json;
BEGIN
  SELECT * INTO v_link FROM public.lead_signup_links WHERE token_hash = private.anamnese_token_hash(p_token) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Link inválido.' USING ERRCODE = '22023'; END IF;
  IF v_link.used_at IS NOT NULL THEN RAISE EXCEPTION 'Este cadastro já foi enviado. Obrigada!' USING ERRCODE = '22023'; END IF;
  IF v_link.expires_at <= now() THEN RAISE EXCEPTION 'Este link venceu. Peça um novo à clínica.' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_lead FROM public.leads WHERE id = v_link.lead_id FOR UPDATE;
  IF v_lead.deleted_at IS NOT NULL OR v_lead.patient_id IS NOT NULL THEN
    RAISE EXCEPTION 'Este link venceu. Peça um novo à clínica.' USING ERRCODE = '22023';
  END IF;

  IF coalesce(p_consent, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Para continuar, autorize o uso dos seus dados.' USING ERRCODE = '22023';
  END IF;
  IF length(v_name) < 5 OR position(' ' IN v_name) = 0 THEN
    RAISE EXCEPTION 'Digite seu nome completo.' USING ERRCODE = '22023';
  END IF;
  IF p_birth_date IS NULL OR p_birth_date < DATE '1900-01-01' OR p_birth_date > (current_date - interval '10 years')::date THEN
    RAISE EXCEPTION 'Confira a data de nascimento.' USING ERRCODE = '22023';
  END IF;
  IF NOT private.cpf_is_valid(v_cpf) THEN
    RAISE EXCEPTION 'CPF inválido. Confira os números.' USING ERRCODE = '22023';
  END IF;
  IF v_phone LIKE '55%' AND length(v_phone) > 11 THEN v_phone := substr(v_phone, 3); END IF;
  IF length(v_phone) NOT IN (10, 11) THEN
    RAISE EXCEPTION 'Confira o WhatsApp com DDD.' USING ERRCODE = '22023';
  END IF;

  IF v_email IS NOT NULL AND (length(v_email) > 254 OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN
    RAISE EXCEPTION 'Confira o e-mail (ou deixe em branco).' USING ERRCODE = '22023';
  END IF;

  -- CPF de outro cadastro: a equipe decide (o lead não fica sabendo).
  IF EXISTS (SELECT 1 FROM public.patients p WHERE p.clinic_id = v_lead.clinic_id
               AND regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g') = v_cpf)
     OR EXISTS (SELECT 1 FROM public.leads l WHERE l.clinic_id = v_lead.clinic_id AND l.id <> v_lead.id AND l.deleted_at IS NULL
               AND regexp_replace(coalesce(l.cpf, ''), '\D', '', 'g') = v_cpf) THEN
    v_flags := array_append(v_flags, 'cpf_duplicate');
  END IF;

  -- WhatsApp diferente do da conversa: guarda à parte, sem trocar o original.
  v_old_phone := regexp_replace(coalesce(v_lead.phone, ''), '\D', '', 'g');
  IF v_old_phone LIKE '55%' AND length(v_old_phone) > 11 THEN v_old_phone := substr(v_old_phone, 3); END IF;
  IF v_old_phone <> '' AND v_old_phone <> v_phone THEN
    v_flags := array_append(v_flags, 'phone_changed');
  END IF;

  v_headers := nullif(current_setting('request.headers', true), '')::json;
  UPDATE public.leads SET
    full_name = v_name,
    birth_date = p_birth_date,
    cpf = v_cpf,
    phone = CASE WHEN v_old_phone = '' THEN v_phone ELSE phone END,
    email = coalesce(v_email, email),
    signup_phone = v_phone,
    signup_flags = v_flags,
    signup_completed_at = now(),
    signup_consent = jsonb_build_object(
      'accepted', true,
      'at', now(),
      'text', 'Autorizo a clínica a usar meus dados (nome, data de nascimento, CPF, WhatsApp e e-mail) para cadastro, agendamento e atendimento.',
      'ip', split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1),
      'user_agent', left(coalesce(v_headers ->> 'user-agent', ''), 300)
    ),
    last_interaction_at = now()
  WHERE id = v_lead.id;

  UPDATE public.lead_signup_links SET used_at = now() WHERE id = v_link.id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.lead_signup_submit(text, text, date, text, text, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lead_signup_submit(text, text, date, text, text, boolean, text) TO anon, authenticated;
