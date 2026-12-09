\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;
CREATE TEMP TABLE t_tok(kind text, token text);
GRANT ALL ON t_tok TO PUBLIC;

INSERT INTO public.clinics(id,name,slug,phone) VALUES ('20000000-0000-0000-0000-0000000000b1','ST Clinica','st-clinica','(13) 3333-0000'),('20000000-0000-0000-0000-0000000000b2','ST Outra','st-outra',NULL);
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES ('10000000-0000-0000-0000-0000000000b1','st-recep@test',now()),('10000000-0000-0000-0000-0000000000b2','st-outra@test',now()),('10000000-0000-0000-0000-0000000000b3','st-vendas@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000b1','20000000-0000-0000-0000-0000000000b1','receptionist',true),
('10000000-0000-0000-0000-0000000000b2','20000000-0000-0000-0000-0000000000b2','admin',true);
INSERT INTO public.patients(id,clinic_id,full_name,phone) VALUES
('70000000-0000-0000-0000-0000000000b1','20000000-0000-0000-0000-0000000000b1','Karine Lima','(13) 99658-8258'),
('70000000-0000-0000-0000-0000000000b2','20000000-0000-0000-0000-0000000000b1','Sem Telefone',NULL);
INSERT INTO public.leads(id,clinic_id,full_name,phone) VALUES ('30000000-0000-0000-0000-0000000000b1','20000000-0000-0000-0000-0000000000b1','Lead Karine','13996588258');

-- Comparação do número
SELECT pg_temp.assert_true(private.phone_matches('(13) 99658-8258', '+55 13 99658-8258'), 'phone with +55 matches');
SELECT pg_temp.assert_true(private.phone_matches('(13) 99658-8258', '13 9658-8258'), 'phone without the 9 matches');
SELECT pg_temp.assert_true(NOT private.phone_matches('(13) 99658-8258', '(13) 99658-8259'), 'different number does not match');
SELECT pg_temp.assert_true(NOT private.phone_matches('(13) 99658-8258', '8258'), 'only the end is not enough');
SELECT pg_temp.assert_true(NOT private.phone_matches(NULL, '13996588258'), 'no phone on file does not match');
SELECT pg_temp.assert_true(private.identity_check_kind('70000000-0000-0000-0000-0000000000b1') = 'whatsapp', 'with phone: asks whatsapp');
SELECT pg_temp.assert_true(private.identity_check_kind('70000000-0000-0000-0000-0000000000b2') = 'none', 'without phone: no confirmation');

-- Equipe: anamnese sem data de nascimento e para paciente sem telefone (sem travas)
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000b1';
INSERT INTO t_tok SELECT 'a1', public.create_anamnese_link('70000000-0000-0000-0000-0000000000b1') ->> 'token';
INSERT INTO t_tok SELECT 'a2', public.create_anamnese_link('70000000-0000-0000-0000-0000000000b2') ->> 'token';
SELECT pg_temp.assert_true((SELECT count(*) = 2 FROM t_tok WHERE length(token) = 64), 'anamnese links without birth date');
-- Link de cadastro: dois links gerados, os dois valem
INSERT INTO t_tok SELECT 's1', public.create_lead_signup_link('30000000-0000-0000-0000-0000000000b1') ->> 'token';
INSERT INTO t_tok SELECT 's2', public.create_lead_signup_link('30000000-0000-0000-0000-0000000000b1') ->> 'token';
-- Outra clínica não gera link
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000b2';
DO $$ BEGIN
  PERFORM public.create_anamnese_link('70000000-0000-0000-0000-0000000000b1');
  RAISE EXCEPTION 'ASSERT: other clinic';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: other clinic cannot create anamnese link';
END $$;
-- Usuário sem papel na clínica (vendas de lugar nenhum) não gera
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000b3';
DO $$ BEGIN
  PERFORM public.lead_ensure_patient('30000000-0000-0000-0000-0000000000b1');
  RAISE EXCEPTION 'ASSERT: no role';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: user without role refused';
END $$;

-- Paciente (sem login)
SET LOCAL ROLE anon;
RESET request.jwt.claim.sub;
SELECT pg_temp.assert_true((SELECT public.anamnese_link_info((SELECT token FROM t_tok WHERE kind='a1')) ->> 'identity_check' = 'whatsapp'), 'info: asks whatsapp');
SELECT pg_temp.assert_true((SELECT public.anamnese_link_info((SELECT token FROM t_tok WHERE kind='a1')) ->> 'clinic_phone' = '(13) 3333-0000'), 'info: clinic phone for help');
SELECT pg_temp.assert_true((SELECT NOT (public.anamnese_link_info((SELECT token FROM t_tok WHERE kind='a1')) ? 'phone')), 'info does not reveal patient phone');
SELECT pg_temp.assert_true((SELECT public.anamnese_link_info('nao-existe') ->> 'status' = 'invalid'), 'info: unknown token invalid');
SELECT pg_temp.assert_true((SELECT (public.anamnese_link_open((SELECT token FROM t_tok WHERE kind='a1'), '(13) 99999-0000'::text) ->> 'ok')::boolean = false), 'wrong whatsapp refused');
SELECT pg_temp.assert_true((SELECT (public.anamnese_link_open((SELECT token FROM t_tok WHERE kind='a1'), '+55 (13) 99658-8258'::text) ->> 'ok')::boolean), 'right whatsapp opens');
SELECT pg_temp.assert_true((SELECT public.anamnese_link_info((SELECT token FROM t_tok WHERE kind='a2')) ->> 'identity_check' = 'none'), 'no phone: no confirmation asked');
SELECT pg_temp.assert_true((SELECT (public.anamnese_link_open((SELECT token FROM t_tok WHERE kind='a2'), ''::text) ->> 'ok')::boolean), 'no phone: opens without number');
-- 5 erros bloqueiam
DO $$ BEGIN FOR i IN 1..4 LOOP PERFORM public.anamnese_link_open((SELECT token FROM t_tok WHERE kind='a1'), '11000000000'::text); END LOOP; END $$;
SELECT pg_temp.assert_true((SELECT public.anamnese_link_info((SELECT token FROM t_tok WHERE kind='a1')) ->> 'status' = 'locked'), 'locked after 5 errors');
DO $$ BEGIN
  PERFORM public.anamnese_link_open((SELECT token FROM t_tok WHERE kind='a1'), '13996588258'::text);
  RAISE EXCEPTION 'ASSERT: locked link opened';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: locked link refuses even the right number';
END $$;

-- Links de cadastro: os dois valem; o primeiro envio encerra o outro ("já usado", não "venceu")
SELECT pg_temp.assert_true((SELECT public.lead_signup_status((SELECT token FROM t_tok WHERE kind='s1')) ->> 'status' = 'ok'), 'first signup link still valid after second was generated');
SELECT pg_temp.assert_true((SELECT public.lead_signup_status((SELECT token FROM t_tok WHERE kind='s2')) ->> 'status' = 'ok'), 'second signup link valid');
SELECT public.lead_signup_submit((SELECT token FROM t_tok WHERE kind='s1'), 'Karine França de Lima', '1990-02-03', '529.982.247-25', '(13) 99658-8258', true);
SELECT pg_temp.assert_true((SELECT public.lead_signup_status((SELECT token FROM t_tok WHERE kind='s2')) ->> 'status' = 'used'), 'other link shows used, not expired');
SELECT pg_temp.assert_true((SELECT public.lead_signup_status((SELECT token FROM t_tok WHERE kind='s1')) ->> 'status' = 'used'), 'sent link shows used');
DO $$ BEGIN
  PERFORM public.lead_signup_submit((SELECT token FROM t_tok WHERE kind='s2'), 'Outra', '1990-02-03', '529.982.247-25', '(13) 99658-8258', true);
  RAISE EXCEPTION 'ASSERT: closed link accepted';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: closed link refuses a second signup';
END $$;

-- Ninguém de fora lê os links
DO $$ BEGIN
  PERFORM 1 FROM public.lead_signup_links;
  IF FOUND THEN RAISE EXCEPTION 'ASSERT: anon reads links'; END IF;
  RAISE NOTICE 'PASS: anon reads no links';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: anon reads no links';
END $$;
ROLLBACK;
