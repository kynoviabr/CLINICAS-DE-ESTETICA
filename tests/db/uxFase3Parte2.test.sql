\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;

-- Clínica 1: equipe (admin, recepção, vendas). Clínica 2: uma pessoa só.
INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000e1','P Equipe','p-equipe'),('20000000-0000-0000-0000-0000000000e2','P Solo','p-solo');
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
('10000000-0000-0000-0000-0000000000e1','p-admin@test',now()),('10000000-0000-0000-0000-0000000000e2','p-recep@test',now()),
('10000000-0000-0000-0000-0000000000e3','p-vendas@test',now()),('10000000-0000-0000-0000-0000000000e4','p-solo@test',now()),
('10000000-0000-0000-0000-0000000000e5','p-paciente@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','admin',true),
('10000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','receptionist',true),
('10000000-0000-0000-0000-0000000000e3','20000000-0000-0000-0000-0000000000e1','sales',true),
('10000000-0000-0000-0000-0000000000e4','20000000-0000-0000-0000-0000000000e2','admin',true),
('10000000-0000-0000-0000-0000000000e5','20000000-0000-0000-0000-0000000000e1','patient',true);
-- Equipe já tem um tratamento com preço e um agendamento.
INSERT INTO public.treatments(clinic_id,name,price,is_active) VALUES ('20000000-0000-0000-0000-0000000000e1','Limpeza',150,true);
INSERT INTO public.appointments(clinic_id,start_time,end_time,status) VALUES ('20000000-0000-0000-0000-0000000000e1',now(),now()+interval '1 hour','scheduled');

CREATE TEMP TABLE r(k text, v jsonb);
GRANT ALL ON r TO authenticated, anon;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e1';
INSERT INTO r VALUES ('admin', public.onboarding_steps());
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e2';
INSERT INTO r VALUES ('recep', public.onboarding_steps());
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e3';
INSERT INTO r VALUES ('vendas', public.onboarding_steps());
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e4';
INSERT INTO r VALUES ('solo', public.onboarding_steps());
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e5';
INSERT INTO r VALUES ('paciente', public.onboarding_steps());
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN PERFORM public.onboarding_steps(); RAISE EXCEPTION 'ASSERT: anon ran onboarding_steps';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: anon cannot run onboarding_steps'; END $$;
RESET ROLE;

SELECT pg_temp.assert_true((SELECT jsonb_array_length(v->'steps') FROM r WHERE k='admin') = 7, 'admin with team sees all 7 steps');
SELECT pg_temp.assert_true((SELECT (v->>'solo')::boolean FROM r WHERE k='admin') = false, 'team clinic is not solo');
SELECT pg_temp.assert_true((SELECT bool_and(s->>'role' IS NOT NULL) FROM r, jsonb_array_elements(v->'steps') s WHERE k='admin'), 'team steps name a role');
SELECT pg_temp.assert_true((SELECT (s->>'done')::boolean FROM r, jsonb_array_elements(v->'steps') s WHERE k='admin' AND s->>'key'='tratamentos'), 'treatment with price counts as done');
SELECT pg_temp.assert_true((SELECT (s->>'done')::boolean FROM r, jsonb_array_elements(v->'steps') s WHERE k='admin' AND s->>'key'='agendamento'), 'first appointment done');
SELECT pg_temp.assert_true((SELECT NOT (s->>'done')::boolean FROM r, jsonb_array_elements(v->'steps') s WHERE k='admin' AND s->>'key'='proposta'), 'no proposal yet');
SELECT pg_temp.assert_true((SELECT array_agg(s->>'key') FROM r, jsonb_array_elements(v->'steps') s WHERE k='recep') = ARRAY['agendamento'], 'receptionist sees only own step');
SELECT pg_temp.assert_true((SELECT array_agg(s->>'key') FROM r, jsonb_array_elements(v->'steps') s WHERE k='vendas') = ARRAY['proposta'], 'sales sees only own step');
SELECT pg_temp.assert_true((SELECT (v->>'solo')::boolean FROM r WHERE k='solo'), 'one-person clinic is solo');
SELECT pg_temp.assert_true((SELECT jsonb_array_length(v->'steps') FROM r WHERE k='solo') = 7, 'solo sees all 7 steps');
SELECT pg_temp.assert_true((SELECT bool_and(s->>'role' IS NULL) FROM r, jsonb_array_elements(v->'steps') s WHERE k='solo'), 'solo steps have no role');
SELECT pg_temp.assert_true((SELECT NOT (s->>'done')::boolean FROM r, jsonb_array_elements(v->'steps') s WHERE k='solo' AND s->>'key'='tratamentos'), 'other clinic data does not leak into solo');
SELECT pg_temp.assert_true((SELECT v IS NULL FROM r WHERE k='paciente'), 'patient gets nothing');
ROLLBACK;
