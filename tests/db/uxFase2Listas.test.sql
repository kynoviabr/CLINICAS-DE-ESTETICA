\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000c1','L Clinica','l-clinica'),('20000000-0000-0000-0000-0000000000c2','L Outra','l-outra');
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
('10000000-0000-0000-0000-0000000000c1','l-recep@test',now()),('10000000-0000-0000-0000-0000000000c2','l-outra@test',now()),
('10000000-0000-0000-0000-0000000000c3','l-paciente@test',now()),('10000000-0000-0000-0000-0000000000c4','l-prof@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','receptionist',true),
('10000000-0000-0000-0000-0000000000c2','20000000-0000-0000-0000-0000000000c2','admin',true),
('10000000-0000-0000-0000-0000000000c3','20000000-0000-0000-0000-0000000000c1','patient',true),
('10000000-0000-0000-0000-0000000000c4','20000000-0000-0000-0000-0000000000c1','professional',true);
-- 130 pacientes (passa do limite antigo de 100)
INSERT INTO public.patients(clinic_id,full_name,phone,status)
SELECT '20000000-0000-0000-0000-0000000000c1', 'Paciente ' || lpad(i::text, 3, '0'), '1399990' || lpad(i::text, 4, '0'), CASE WHEN i % 10 = 0 THEN 'inactive' ELSE 'active' END::public.patient_status
  FROM generate_series(1, 130) i;
INSERT INTO public.patients(id,clinic_id,full_name,cpf) VALUES
('70000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','Zélia Anamnese','123.456.789-09'),
('70000000-0000-0000-0000-0000000000c2','20000000-0000-0000-0000-0000000000c2','Outra Clinica',NULL);
INSERT INTO public.patient_anamneses(clinic_id,patient_id,uploaded_at) VALUES
('20000000-0000-0000-0000-0000000000c1','70000000-0000-0000-0000-0000000000c1',now() - interval '10 days');

CREATE TEMP TABLE r(k text, v jsonb);
GRANT ALL ON r TO authenticated, anon;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c1';
INSERT INTO r VALUES ('p1', public.patient_list());
INSERT INTO r VALUES ('p3', public.patient_list(p_limit => 50, p_offset => 100));
INSERT INTO r VALUES ('name', public.patient_list(p_order => 'name', p_dir => 'asc', p_limit => 1));
INSERT INTO r VALUES ('busca', public.patient_list(p_search => 'paciente 12'));
INSERT INTO r VALUES ('fone', public.patient_list(p_search => '999900012'));
INSERT INTO r VALUES ('cpf', public.patient_list(p_search => '12345678909'));
INSERT INTO r VALUES ('cpfparte', public.patient_list(p_search => '456789'));
INSERT INTO r VALUES ('inativo', public.patient_list(p_status => 'inactive'));
INSERT INTO r VALUES ('valida', public.patient_list(p_anamnese => 'valid'));
-- Meu dia
INSERT INTO r VALUES ('t1', to_jsonb(public.day_task_toggle('lead:abc', current_date)));
SELECT public.day_tasks_import(ARRAY['lead:x','patient:y'], current_date);
INSERT INTO r SELECT 'mine', to_jsonb(count(*)) FROM public.day_task_done;
INSERT INTO r VALUES ('t2', to_jsonb(public.day_task_toggle('lead:abc', current_date)));
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c4';
INSERT INTO r SELECT 'prof-sees', to_jsonb(count(*)) FROM public.day_task_done;
INSERT INTO r VALUES ('prof', public.patient_list());
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c2';
INSERT INTO r VALUES ('outra', public.patient_list());
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c3';
DO $$ BEGIN PERFORM public.patient_list(); RAISE EXCEPTION 'ASSERT: patient listed';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: patient role cannot list'; END $$;
DO $$ BEGIN PERFORM public.day_task_toggle('x', current_date); RAISE EXCEPTION 'ASSERT: patient toggled';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: patient role cannot toggle'; END $$;
RESET ROLE;

SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='p1') = 131, 'total counts all 131 (no 100 limit)');
SELECT pg_temp.assert_true((SELECT jsonb_array_length(v->'rows') FROM r WHERE k='p1') = 50, 'page of 50');
SELECT pg_temp.assert_true((SELECT jsonb_array_length(v->'rows') FROM r WHERE k='p3') = 31, 'third page has 31');
SELECT pg_temp.assert_true((SELECT v->'rows'->0->>'full_name' FROM r WHERE k='name') = 'Paciente 001', 'order by name asc');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='busca') = 10, 'search by name (120..129)');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='fone') = 1, 'search by phone digits');
SELECT pg_temp.assert_true((SELECT v->'rows'->0->>'full_name' FROM r WHERE k='cpf') = 'Zélia Anamnese', 'full CPF finds');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='cpfparte') = 0, 'partial CPF does not');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='inativo') = 13, 'status filter');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='valida') = 1 AND (SELECT (v->'counts'->>'none')::int FROM r WHERE k='valida') = 130, 'anamnese filter and counts');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='prof') = 131, 'professional lists patients');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='outra') = 1, 'other clinic sees only its own');
SELECT pg_temp.assert_true((SELECT v FROM r WHERE k='t1') = 'true'::jsonb AND (SELECT v FROM r WHERE k='t2') = 'false'::jsonb, 'toggle marks and unmarks');
SELECT pg_temp.assert_true((SELECT v FROM r WHERE k='mine') = '3'::jsonb, 'import adds browser marks');
SELECT pg_temp.assert_true((SELECT v FROM r WHERE k='prof-sees') = '0'::jsonb, 'other user does not see my marks');
SELECT pg_temp.assert_true((SELECT count(*) FROM public.day_task_done) = 2, 'state after unmark');
SELECT pg_temp.assert_true(NOT has_function_privilege('anon', 'public.patient_list(text,text,text,uuid,date,date,text,text,int,int)', 'EXECUTE'), 'anon cannot list');
SELECT pg_temp.assert_true(NOT has_function_privilege('anon', 'public.day_task_toggle(text,date)', 'EXECUTE'), 'anon cannot toggle');
ROLLBACK;
