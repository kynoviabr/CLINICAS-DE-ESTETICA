-- Etapa 1 — sem travas, confirmação por WhatsApp e links que não morrem.
-- Spec: docs/ux/spec-etapa1-sem-travas.md

-- ---------- 1) Confirmação por WhatsApp ----------
-- Compara os últimos 8 dígitos (resolve +55 e o 9 da frente).
CREATE OR REPLACE FUNCTION private.phone_matches(p_stored text, p_typed text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT length(regexp_replace(coalesce(p_stored, ''), '\D', '', 'g')) >= 8
     AND length(regexp_replace(coalesce(p_typed, ''), '\D', '', 'g')) >= 8
     AND right(regexp_replace(p_stored, '\D', '', 'g'), 8) = right(regexp_replace(p_typed, '\D', '', 'g'), 8)
$$;
REVOKE EXECUTE ON FUNCTION private.phone_matches(text, text) FROM PUBLIC, anon, authenticated;

-- O que a paciente confirma: WhatsApp do cadastro; sem telefone, nada (a equipe é avisada).
CREATE OR REPLACE FUNCTION private.identity_check_kind(p_patient uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN length(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g')) >= 8 THEN 'whatsapp'
    ELSE 'none' END
  FROM public.patients p WHERE p.id = p_patient;
$$;

-- Confere o WhatsApp. Até 08/01/2027 (30 dias, decisão E1) ainda aceita o dado antigo
-- (data de nascimento ou 3 primeiros dígitos do CPF), para páginas abertas antes da mudança.
CREATE OR REPLACE FUNCTION private.identity_matches(p_patient uuid, p_value text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE p public.patients%ROWTYPE; v text := btrim(coalesce(p_value, ''));
BEGIN
  SELECT * INTO p FROM public.patients WHERE id = p_patient;
  IF NOT FOUND THEN RETURN false; END IF;
  IF length(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g')) < 8 THEN RETURN true; END IF;
  IF private.phone_matches(p.phone, v) THEN RETURN true; END IF;
  IF now() < timestamptz '2027-01-09 00:00:00-03' THEN
    IF v ~ '^\d{4}-\d{2}-\d{2}$' AND p.date_of_birth IS NOT NULL THEN
      BEGIN RETURN v::date = p.date_of_birth; EXCEPTION WHEN others THEN RETURN false; END;
    END IF;
    IF v ~ '^\d{3}$' AND length(regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g')) = 11 THEN
      RETURN left(regexp_replace(p.cpf, '\D', '', 'g'), 3) = v;
    END IF;
  END IF;
  RETURN false;
END;
$$;

-- Registro do aceite: "whatsapp" vira "whatsapp:8258" (final do número conferido, decisão E3).
CREATE OR REPLACE FUNCTION private.identity_with_hint(p_kind text, p_patient uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_kind IN ('whatsapp', 'whatsapp_cpf') THEN
      p_kind || coalesce(':' || nullif(right(regexp_replace(coalesce(
        (SELECT phone FROM public.patients WHERE id = p_patient), ''), '\D', '', 'g'), 4), ''), '')
    ELSE p_kind END
$$;
REVOKE EXECUTE ON FUNCTION private.identity_with_hint(text, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.proposal_acceptance_hint()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.verified_by IN ('whatsapp', 'whatsapp_cpf') THEN
    NEW.verified_by := private.identity_with_hint(NEW.verified_by, (SELECT patient_id FROM public.proposals WHERE id = NEW.proposal_id));
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.proposal_acceptance_hint() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS proposal_acceptances_hint ON public.proposal_acceptances;
CREATE TRIGGER proposal_acceptances_hint BEFORE INSERT ON public.proposal_acceptances
  FOR EACH ROW EXECUTE FUNCTION private.proposal_acceptance_hint();

CREATE OR REPLACE FUNCTION private.contract_signature_hint()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.verified_by IN ('whatsapp', 'whatsapp_cpf') THEN
    NEW.verified_by := private.identity_with_hint(NEW.verified_by, (SELECT patient_id FROM public.contracts WHERE id = NEW.contract_id));
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.contract_signature_hint() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS contract_signatures_hint ON public.contract_signatures;
CREATE TRIGGER contract_signatures_hint BEFORE INSERT ON public.contract_signatures
  FOR EACH ROW EXECUTE FUNCTION private.contract_signature_hint();

CREATE OR REPLACE FUNCTION private.amendment_acceptance_hint()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.accepted_verified_by IN ('whatsapp', 'whatsapp_cpf') AND NEW.accepted_verified_by IS DISTINCT FROM OLD.accepted_verified_by THEN
    NEW.accepted_verified_by := private.identity_with_hint(NEW.accepted_verified_by, (SELECT patient_id FROM public.contracts WHERE id = NEW.contract_id));
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.amendment_acceptance_hint() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS contract_amendments_hint ON public.contract_amendments;
CREATE TRIGGER contract_amendments_hint BEFORE UPDATE OF accepted_verified_by ON public.contract_amendments
  FOR EACH ROW EXECUTE FUNCTION private.amendment_acceptance_hint();

-- ---------- 2) Contrato: WhatsApp + CPF; o nome vem do cadastro ----------
CREATE OR REPLACE FUNCTION public.sign_public_contract(p_token text, p_full_name text, p_identity text, p_cpf text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link public.contract_links%ROWTYPE;
  v_c public.contracts%ROWTYPE;
  v_name text;
  v_patient_cpf text;
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_hash text;
  v_ev jsonb := private.request_evidence();
BEGIN
  v_link := private.contract_link_by_token(p_token);
  IF v_link.id IS NULL OR v_link.revoked_at IS NOT NULL OR v_link.expires_at < now() THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;
  IF v_link.failed_attempts >= 5 THEN RETURN jsonb_build_object('ok', false, 'reason', 'locked'); END IF;
  SELECT * INTO v_c FROM public.contracts WHERE id = v_link.contract_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.contract_signatures WHERE contract_id = v_c.id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_signed');
  END IF;
  IF v_c.process_status = 'cancelled' OR v_c.status = 'cancelled' THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_signable'); END IF;
  IF NOT private.cpf_is_valid(v_cpf) THEN RETURN jsonb_build_object('ok', false, 'reason', 'cpf_invalid'); END IF;

  SELECT full_name, nullif(regexp_replace(coalesce(cpf, ''), '\D', '', 'g'), '') INTO v_name, v_patient_cpf
  FROM public.patients WHERE id = v_c.patient_id FOR UPDATE;
  IF NOT private.names_match(p_full_name, v_name) OR NOT private.identity_matches(v_c.patient_id, p_identity)
     OR (v_patient_cpf IS NOT NULL AND v_patient_cpf <> v_cpf) THEN
    UPDATE public.contract_links SET failed_attempts = failed_attempts + 1 WHERE id = v_link.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'identity', 'attempts_left', greatest(0, 4 - v_link.failed_attempts));
  END IF;
  -- Sem CPF no cadastro: o digitado passa a valer, se não for de outra paciente da clínica.
  IF v_patient_cpf IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.patients o WHERE o.clinic_id = v_c.clinic_id AND o.id <> v_c.patient_id
               AND regexp_replace(coalesce(o.cpf, ''), '\D', '', 'g') = v_cpf) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'cpf_taken');
    END IF;
    UPDATE public.patients SET cpf = v_cpf WHERE id = v_c.patient_id;
  END IF;

  v_hash := encode(sha256(convert_to(coalesce(v_c.template_snapshot_html, v_c.template_html, ''), 'UTF8')), 'hex');
  INSERT INTO public.contract_signatures (clinic_id, contract_id, link_id, signer_name, verified_by, ip, user_agent, document_hash)
  VALUES (v_c.clinic_id, v_c.id, v_link.id, v_name,
          CASE WHEN private.identity_check_kind(v_c.patient_id) = 'whatsapp' THEN 'whatsapp_cpf' ELSE 'cpf_full' END,
          v_ev ->> 'ip', v_ev ->> 'user_agent', v_hash);
  UPDATE public.contracts
  SET signed_at = now(), document_hash = coalesce(document_hash, v_hash),
      process_status = CASE WHEN process_status IN ('confirmed') THEN process_status ELSE 'pending_confirmation' END,
      updated_at = now()
  WHERE id = v_c.id;
  PERFORM private.notify_clinic_staff(v_c.clinic_id, v_c.patient_id, 'Contrato assinado pelo cliente',
    format('%s assinou o contrato %s pelo link. Confira e ative o contrato.', v_name, v_c.contract_number), v_c.created_by);
  RETURN jsonb_build_object('ok', true, 'document_hash', v_hash);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.sign_public_contract(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sign_public_contract(text, text, text, text) TO anon, authenticated;
-- A assinatura sem CPF deixa de existir (contrato sempre pede CPF).
DROP FUNCTION IF EXISTS public.sign_public_contract(text, text, text);

-- ---------- 3) Anamnese: WhatsApp no lugar da data de nascimento ----------
CREATE OR REPLACE FUNCTION private.anamnese_link_check_identity(p_token text, p_identity text)
RETURNS public.anamnese_links
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_link public.anamnese_links%ROWTYPE;
BEGIN
  SELECT * INTO v_link FROM public.anamnese_links WHERE token_hash = private.anamnese_token_hash(p_token) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Link inválido.' USING ERRCODE = '22023'; END IF;
  IF v_link.used_at IS NOT NULL THEN RAISE EXCEPTION 'Este link já foi usado. Obrigada!' USING ERRCODE = '22023'; END IF;
  IF v_link.expires_at < now() THEN RAISE EXCEPTION 'Este link venceu. Peça um novo à clínica pelo WhatsApp.' USING ERRCODE = '22023'; END IF;
  IF v_link.failed_attempts >= 5 THEN RAISE EXCEPTION 'Link bloqueado por tentativas erradas. Peça um novo à clínica.' USING ERRCODE = '22023'; END IF;
  IF NOT private.identity_matches(v_link.patient_id, p_identity) THEN
    UPDATE public.anamnese_links SET failed_attempts = failed_attempts + 1 WHERE id = v_link.id;
    RETURN NULL;
  END IF;
  RETURN v_link;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.anamnese_link_check_identity(text, text) FROM PUBLIC, anon, authenticated;

-- O que a página pede antes de abrir (sem dar nenhum dado da paciente).
CREATE OR REPLACE FUNCTION public.anamnese_link_info(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_link public.anamnese_links%ROWTYPE;
BEGIN
  SELECT * INTO v_link FROM public.anamnese_links WHERE token_hash = private.anamnese_token_hash(p_token);
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'invalid'); END IF;
  RETURN jsonb_build_object(
    'status', CASE WHEN v_link.used_at IS NOT NULL THEN 'used' WHEN v_link.expires_at < now() THEN 'expired'
                   WHEN v_link.failed_attempts >= 5 THEN 'locked' ELSE 'ok' END,
    'identity_check', coalesce(private.identity_check_kind(v_link.patient_id), 'none'),
    'clinic_phone', (SELECT phone FROM public.clinics WHERE id = v_link.clinic_id));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.anamnese_link_info(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.anamnese_link_info(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.anamnese_link_open(p_token text, p_whatsapp text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link public.anamnese_links%ROWTYPE;
  v_name text;
  v_templates jsonb;
  v_attempts integer;
BEGIN
  v_link := private.anamnese_link_check_identity(p_token, p_whatsapp);
  IF v_link.id IS NULL THEN
    SELECT failed_attempts INTO v_attempts FROM public.anamnese_links WHERE token_hash = private.anamnese_token_hash(p_token);
    RETURN jsonb_build_object('ok', false, 'message', 'Esse número não confere com o cadastro na clínica.',
      'attempts_left', greatest(0, 5 - coalesce(v_attempts, 5)));
  END IF;
  SELECT full_name INTO v_name FROM public.patients WHERE id = v_link.patient_id;
  SELECT coalesce(jsonb_agg(t), '[]'::jsonb) INTO v_templates
  FROM private.anamnese_active_templates(v_link.clinic_id) t
  WHERE cardinality(v_link.template_ids) = 0 OR t ->> 'id' = ANY (v_link.template_ids);
  RETURN jsonb_build_object(
    'ok', true,
    'first_name', split_part(v_name, ' ', 1),
    'full_name', v_name,
    'include_general', v_link.include_general,
    'selected', cardinality(v_link.template_ids) > 0,
    'templates', v_templates::text
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.anamnese_link_open(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.anamnese_link_open(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.anamnese_link_submit(p_token text, p_whatsapp text, p_form_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link public.anamnese_links%ROWTYPE;
  v_validity integer;
  v_headers json;
  v_submission jsonb;
  v_treatments jsonb := coalesce(p_form_data -> 'treatment_anamneses', '[]'::jsonb);
  v_general jsonb := p_form_data - 'treatment_anamneses';
  v_entry jsonb;
  v_template jsonb;
  v_id uuid;
  v_first_id uuid;
BEGIN
  v_link := private.anamnese_link_check_identity(p_token, p_whatsapp);
  IF v_link.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Esse número não confere com o cadastro na clínica.');
  END IF;
  IF jsonb_typeof(p_form_data) IS DISTINCT FROM 'object' OR jsonb_typeof(v_treatments) IS DISTINCT FROM 'array'
     OR pg_column_size(p_form_data) > 300000 THEN
    RAISE EXCEPTION 'Formulário inválido.' USING ERRCODE = '22023';
  END IF;
  IF coalesce((p_form_data #>> '{consent,agrees_terms}')::boolean, false) IS NOT TRUE
     OR length(trim(coalesce(p_form_data #>> '{consent,signature_name}', ''))) < 3 THEN
    RAISE EXCEPTION 'Aceite os termos e digite seu nome completo para assinar.' USING ERRCODE = '22023';
  END IF;

  -- Toda anamnese escolhida pela Dra precisa vir respondida, com a ciência de riscos marcada.
  IF cardinality(v_link.template_ids) > 0 THEN
    IF (SELECT count(DISTINCT e ->> 'template_id') FROM jsonb_array_elements(v_treatments) e
        WHERE e ->> 'template_id' = ANY (v_link.template_ids)) <> cardinality(v_link.template_ids)
       OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_treatments) e WHERE NOT (e ->> 'template_id' = ANY (v_link.template_ids))) THEN
      RAISE EXCEPTION 'Responda todas as anamneses de tratamento.' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_treatments) e WHERE coalesce((e ->> 'risk_ack')::boolean, false) IS NOT TRUE) THEN
      RAISE EXCEPTION 'Confirme a ciência dos riscos de cada tratamento.' USING ERRCODE = '22023';
    END IF;
  ELSIF jsonb_array_length(v_treatments) > 0 THEN
    RAISE EXCEPTION 'Formulário inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(nullif(regexp_replace(value, '\D', '', 'g'), '')::integer, 180) INTO v_validity
  FROM public.clinic_settings WHERE clinic_id = v_link.clinic_id AND key = 'anamnese_validity_days';
  v_headers := nullif(current_setting('request.headers', true), '')::json;
  v_submission := jsonb_build_object('submission', jsonb_build_object(
    'filled_by', 'patient', 'via', 'link', 'at', now(), 'verified_by', private.identity_check_kind(v_link.patient_id),
    'ip', split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1),
    'user_agent', left(coalesce(v_headers ->> 'user-agent', ''), 300)
  ));

  IF v_link.include_general THEN
    INSERT INTO public.patient_anamneses (
      anamnese_number, clinic_id, patient_id, form_data, filled_at, source_type, status,
      validity_days, is_current, created_by, kind
    ) VALUES (
      '', v_link.clinic_id, v_link.patient_id, v_general || v_submission,
      now(), 'patient_link', 'filled', coalesce(v_validity, 180), true, v_link.created_by, 'general'
    ) RETURNING id INTO v_first_id;
  END IF;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(v_treatments) LOOP
    SELECT t INTO v_template
    FROM private.anamnese_active_templates(v_link.clinic_id) t
    WHERE t ->> 'id' = v_entry ->> 'template_id'
    LIMIT 1;
    IF v_template IS NULL THEN
      RAISE EXCEPTION 'Um dos modelos de anamnese foi desativado pela clínica. Peça um novo link.' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.patient_anamneses (
      anamnese_number, clinic_id, patient_id, form_data, filled_at, source_type, status,
      validity_days, is_current, created_by, kind, category_id, template_id, template_name, title
    ) VALUES (
      '', v_link.clinic_id, v_link.patient_id,
      jsonb_build_object(
        'template', jsonb_build_object('name', v_template ->> 'name', 'category', v_template ->> 'category_name'),
        'treatment_answers', coalesce(v_entry -> 'answers', '{}'::jsonb),
        'risk', jsonb_build_object('terms', v_template ->> 'risk_terms', 'acknowledged', true),
        'consent', jsonb_build_object(
          'signature_name', p_form_data #>> '{consent,signature_name}',
          'signature_date', p_form_data #>> '{consent,signature_date}'
        )
      ) || v_submission,
      now(), 'patient_link', 'filled', coalesce(v_validity, 180), true, v_link.created_by,
      'treatment',
      (SELECT c.id FROM public.treatment_categories c
        WHERE c.clinic_id = v_link.clinic_id AND c.id::text = v_template ->> 'category_id'),
      v_template ->> 'id', v_template ->> 'name', v_template ->> 'name'
    ) RETURNING id INTO v_id;
    v_first_id := coalesce(v_first_id, v_id);
  END LOOP;

  UPDATE public.anamnese_links SET used_at = now(), anamnese_id = v_first_id WHERE id = v_link.id;
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.anamnese_link_submit(text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.anamnese_link_submit(text, text, jsonb) TO anon, authenticated;
-- As versões com data de nascimento ficam até 08/01/2027 para páginas já abertas (decisão E1).

-- Registro do aceite da anamnese: grava como a identidade foi conferida.
CREATE OR REPLACE FUNCTION private.record_anamnese_acceptance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sub jsonb := NEW.form_data -> 'submission';
  v_name text := trim(coalesce(NEW.form_data #>> '{consent,signature_name}', ''));
BEGIN
  IF NEW.source_type <> 'patient_link' OR v_sub IS NULL OR v_name = '' THEN RETURN NEW; END IF;
  INSERT INTO public.document_acceptances (clinic_id, patient_id, document_kind, document_id, method, signer_name, verified_by,
    ip, user_agent, phone, document_hash, verification_code, source_id, accepted_at)
  SELECT NEW.clinic_id, NEW.patient_id, 'anamnese', NEW.id, 'link', v_name,
    private.identity_with_hint(coalesce(v_sub ->> 'verified_by', 'birth_date'), NEW.patient_id),
    nullif(v_sub ->> 'ip', ''), nullif(v_sub ->> 'user_agent', ''), nullif(p.phone, ''),
    private.sha256_text((NEW.form_data - 'submission')::text), private.new_verification_code(), NEW.id,
    coalesce((v_sub ->> 'at')::timestamptz, now())
  FROM (SELECT NULL) x LEFT JOIN public.patients p ON p.id = NEW.patient_id
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.record_anamnese_acceptance() FROM PUBLIC, anon, authenticated;

-- ---------- 4) Sem travas para a equipe ----------
-- Anamnese sem data de nascimento cadastrada: pode enviar (a confirmação é o WhatsApp).
CREATE OR REPLACE FUNCTION public.create_anamnese_link(
  p_patient_id uuid,
  p_include_general boolean DEFAULT true,
  p_template_ids text[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_patient public.patients%ROWTYPE;
  v_token text;
  v_expires timestamptz := now() + interval '7 days';
  v_ids text[] := ARRAY(SELECT DISTINCT unnest(coalesce(p_template_ids, '{}')));
  v_found integer;
BEGIN
  SELECT * INTO v_patient FROM public.patients WHERE id = p_patient_id;
  IF NOT FOUND OR NOT public.is_clinic_staff(auth.uid(), v_patient.clinic_id) THEN
    RAISE EXCEPTION 'Paciente não encontrada.' USING ERRCODE = '42501';
  END IF;
  IF NOT coalesce(p_include_general, true) AND cardinality(v_ids) = 0 THEN
    RAISE EXCEPTION 'Escolha pelo menos uma anamnese para enviar.' USING ERRCODE = '22023';
  END IF;
  IF cardinality(v_ids) > 0 THEN
    SELECT count(*) INTO v_found
    FROM private.anamnese_active_templates(v_patient.clinic_id) t
    WHERE t ->> 'id' = ANY (v_ids);
    IF v_found <> cardinality(v_ids) THEN
      RAISE EXCEPTION 'Algum modelo de anamnese escolhido não existe ou está inativo.' USING ERRCODE = '22023';
    END IF;
  END IF;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO public.anamnese_links (clinic_id, patient_id, token_hash, expires_at, created_by, include_general, template_ids)
  VALUES (v_patient.clinic_id, v_patient.id, private.anamnese_token_hash(v_token), v_expires, auth.uid(),
          coalesce(p_include_general, true), v_ids);
  RETURN jsonb_build_object('token', v_token, 'expires_at', v_expires);
END;
$$;
CREATE OR REPLACE FUNCTION public.lead_ensure_patient(p_lead_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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

  -- Sem cadastro preenchido também pode: cria a paciente com nome e telefone (decisão E2);
  -- o que faltar ela informa nos links (CPF no contrato).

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

-- ---------- 5) Link de cadastro do lead: gerar outro não desativa o anterior ----------
ALTER TABLE public.lead_signup_links ADD COLUMN IF NOT EXISTS superseded_at timestamptz;

CREATE OR REPLACE FUNCTION private.lead_signup_create(p_lead_id uuid, p_via text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_token text;
  v_expires timestamptz := now() + interval '7 days';
BEGIN
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead não encontrado.' USING ERRCODE = '42501'; END IF;
  IF v_lead.patient_id IS NOT NULL THEN
    RAISE EXCEPTION 'Este contato já é paciente: atualize o cadastro na ficha da paciente.' USING ERRCODE = '22023';
  END IF;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO public.lead_signup_links (clinic_id, lead_id, token_hash, expires_at, created_via)
  VALUES (v_lead.clinic_id, v_lead.id, private.anamnese_token_hash(v_token), v_expires, p_via);
  RETURN jsonb_build_object('token', v_token, 'expires_at', v_expires);
END;
$$;
REVOKE EXECUTE ON FUNCTION private.lead_signup_create(uuid, text) FROM PUBLIC, anon, authenticated;

-- O primeiro cadastro enviado encerra os outros links abertos que já existiam.
CREATE OR REPLACE FUNCTION private.lead_signup_close_siblings()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.used_at IS NOT NULL AND OLD.used_at IS NULL THEN
    UPDATE public.lead_signup_links SET superseded_at = NEW.used_at, expires_at = least(expires_at, NEW.used_at)
    WHERE lead_id = NEW.lead_id AND id <> NEW.id AND used_at IS NULL AND superseded_at IS NULL AND created_at <= NEW.used_at;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.lead_signup_close_siblings() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lead_signup_links_close_siblings ON public.lead_signup_links;
CREATE TRIGGER lead_signup_links_close_siblings AFTER UPDATE OF used_at ON public.lead_signup_links
  FOR EACH ROW EXECUTE FUNCTION private.lead_signup_close_siblings();

-- Situação do link: "usado" quando este ou outro link já levou o cadastro, ou quando já é paciente.
CREATE OR REPLACE FUNCTION public.lead_signup_status(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link public.lead_signup_links%ROWTYPE;
  v_lead public.leads%ROWTYPE;
  v_clinic public.clinics%ROWTYPE;
BEGIN
  SELECT * INTO v_link FROM public.lead_signup_links WHERE token_hash = private.anamnese_token_hash(p_token);
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'invalid'); END IF;
  SELECT * INTO v_clinic FROM public.clinics WHERE id = v_link.clinic_id;
  SELECT * INTO v_lead FROM public.leads WHERE id = v_link.lead_id;
  RETURN jsonb_build_object(
    'status', CASE
      WHEN v_link.used_at IS NOT NULL OR v_link.superseded_at IS NOT NULL OR v_lead.patient_id IS NOT NULL THEN 'used'
      WHEN v_link.expires_at <= now() OR v_lead.deleted_at IS NOT NULL THEN 'expired'
      ELSE 'ok' END,
    'clinic_name', v_clinic.name,
    'logo_url', v_clinic.logo_url,
    'first_name', CASE WHEN v_lead.full_name = 'Contato do WhatsApp' THEN NULL ELSE split_part(btrim(v_lead.full_name), ' ', 1) END,
    'phone', v_lead.phone
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.lead_signup_status(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lead_signup_status(text) TO anon, authenticated;

-- Link de alteração de contrato: sem trava de data de nascimento (sem telefone, vai sem confirmação; decisão E4).
CREATE OR REPLACE FUNCTION public.create_amendment_link(p_amendment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_a public.contract_amendments%ROWTYPE; v_c public.contracts%ROWTYPE;
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_expires timestamptz := now() + interval '15 days';
BEGIN
  SELECT * INTO v_a FROM public.contract_amendments WHERE id = p_amendment_id;
  IF v_a.id IS NULL OR NOT public.is_clinic_staff(auth.uid(), v_a.clinic_id) THEN RAISE EXCEPTION 'Revisão não encontrada.' USING ERRCODE = '42501'; END IF;
  IF v_a.status <> 'pending_acceptance' THEN RAISE EXCEPTION 'Esta revisão não está aguardando aceite.' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_c FROM public.contracts WHERE id = v_a.contract_id;
  UPDATE public.contract_links SET revoked_at = now() WHERE amendment_id = v_a.id AND revoked_at IS NULL;
  INSERT INTO public.contract_links (clinic_id, contract_id, token_hash, expires_at, created_by, purpose, amendment_id)
  VALUES (v_a.clinic_id, v_a.contract_id, private.anamnese_token_hash(v_token), v_expires, auth.uid(), 'amendment', v_a.id);
  RETURN jsonb_build_object('token', v_token, 'expires_at', v_expires);
END;
$$;

-- Portal: anamnese sem exigir data de nascimento.
CREATE OR REPLACE FUNCTION public.create_my_anamnese_link()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_pid uuid;
  v_p public.patients%ROWTYPE;
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
BEGIN
  SELECT patient_id INTO v_pid FROM public.patient_users WHERE auth_user_id = auth.uid() AND status = 'active' LIMIT 1;
  IF v_pid IS NULL THEN RAISE EXCEPTION 'Acesso ao portal não encontrado.' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_p FROM public.patients WHERE id = v_pid;
  INSERT INTO public.anamnese_links (clinic_id, patient_id, token_hash, expires_at, created_by)
  VALUES (v_p.clinic_id, v_p.id, private.anamnese_token_hash(v_token), now() + interval '7 days', auth.uid());
  RETURN jsonb_build_object('token', v_token);
END;
$$;
