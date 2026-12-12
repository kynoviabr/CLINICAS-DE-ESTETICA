\set ON_ERROR_STOP on
BEGIN;

CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;
CREATE TEMP TABLE t_link(token text);
GRANT ALL ON t_link TO PUBLIC;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000f1','AL Clinica','al-clinica'),('20000000-0000-0000-0000-0000000000f2','AL Outra','al-outra');
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES ('10000000-0000-0000-0000-0000000000f1','al-recep@test',now()),('10000000-0000-0000-0000-0000000000f2','al-outra@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000f1','20000000-0000-0000-0000-0000000000f1','receptionist',true),
('10000000-0000-0000-0000-0000000000f2','20000000-0000-0000-0000-0000000000f2','admin',true);
INSERT INTO public.patients(id,clinic_id,full_name,date_of_birth,phone) VALUES
('70000000-0000-0000-0000-0000000000f1','20000000-0000-0000-0000-0000000000f1','Maria Souza','1990-05-20','(11) 98888-7777'),
('70000000-0000-0000-0000-0000000000f2','20000000-0000-0000-0000-0000000000f1','Sem Nascimento',NULL,'(11) 97777-6666');
INSERT INTO public.clinic_settings(clinic_id,key,value) VALUES ('20000000-0000-0000-0000-0000000000f1','anamnese_templates','[{"id":"t1","active":true}]');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000f2';
DO $$ BEGIN
  PERFORM public.create_anamnese_link('70000000-0000-0000-0000-0000000000f1');
  RAISE EXCEPTION 'ASSERT: other clinic should not create link';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: other clinic cannot create link';
END $$;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000f1';
SELECT pg_temp.assert_true((SELECT length(public.create_anamnese_link('70000000-0000-0000-0000-0000000000f2') ->> 'token') = 64), 'link without birth date allowed (confirmation is whatsapp)');
INSERT INTO t_link SELECT public.create_anamnese_link('70000000-0000-0000-0000-0000000000f1') ->> 'token';
SELECT pg_temp.assert_true((SELECT length(token) = 64 FROM t_link), 'link token created');
SELECT pg_temp.assert_true((SELECT count(*) = 2 AND bool_and(token_hash <> (SELECT token FROM t_link)) FROM public.anamnese_links), 'only hash stored');

-- Paciente (sem login)
SET LOCAL ROLE anon;
RESET request.jwt.claim.sub;
SELECT pg_temp.assert_true((SELECT public.anamnese_link_status((SELECT token FROM t_link)) ->> 'status' = 'ok'), 'status ok');
SELECT pg_temp.assert_true((SELECT public.anamnese_link_status('errado') ->> 'status' = 'invalid'), 'wrong token invalid');
SELECT pg_temp.assert_true((SELECT (public.anamnese_link_open((SELECT token FROM t_link), '(11) 90000-0000'::text) ->> 'ok')::boolean = false), 'wrong whatsapp refused');
SELECT pg_temp.assert_true((SELECT (public.anamnese_link_open((SELECT token FROM t_link), '(11) 90000-0000'::text) ->> 'attempts_left')::int = 3), 'attempts left shown');
SELECT pg_temp.assert_true((SELECT public.anamnese_link_open((SELECT token FROM t_link), '+55 11 98888-7777'::text) ->> 'full_name' = 'Maria Souza'), 'right whatsapp opens form with full name');
DO $$ BEGIN
  PERFORM public.anamnese_link_submit((SELECT token FROM t_link), '11988887777'::text, '{"consent":{"agrees_terms":true}}'::jsonb);
  RAISE EXCEPTION 'ASSERT: needs signature';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: signature required';
END $$;
SELECT pg_temp.assert_true((SELECT (public.anamnese_link_submit((SELECT token FROM t_link), '11988887777'::text,
  '{"consent":{"agrees_terms":true,"signature_name":"Maria Souza"},"health_history":{"is_pregnant":false}}'::jsonb) ->> 'ok')::boolean), 'patient submits');
DO $$ BEGIN
  PERFORM public.anamnese_link_open((SELECT token FROM t_link), '11988887777'::text);
  RAISE EXCEPTION 'ASSERT: single use';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: link is single use';
END $$;
RESET ROLE;

SELECT pg_temp.assert_true((SELECT status = 'filled' AND is_current AND source_type = 'patient_link' AND form_data #>> '{submission,filled_by}' = 'patient'
  FROM public.patient_anamneses WHERE patient_id='70000000-0000-0000-0000-0000000000f1'), 'anamnese saved on patient record');
SELECT pg_temp.assert_true((SELECT failed_attempts = 2 FROM public.anamnese_links WHERE patient_id='70000000-0000-0000-0000-0000000000f1'), 'failed attempts counted');
SELECT pg_temp.assert_true((SELECT verified_by = 'whatsapp:7777' FROM public.document_acceptances WHERE document_kind='anamnese' LIMIT 1), 'acceptance records whatsapp final');

-- 5 erros bloqueiam
UPDATE public.anamnese_links SET used_at = NULL, failed_attempts = 5 WHERE patient_id='70000000-0000-0000-0000-0000000000f1';
SELECT pg_temp.assert_true((SELECT public.anamnese_link_status((SELECT token FROM t_link)) ->> 'status' = 'locked'), 'locked after 5 errors');

ROLLBACK;
