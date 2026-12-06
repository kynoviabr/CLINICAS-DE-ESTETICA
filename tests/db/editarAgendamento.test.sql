\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;
CREATE FUNCTION pg_temp.expect_error(sql text, code text, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE sql; RAISE EXCEPTION 'ASSERT: % (sem erro)', msg;
EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE <> code THEN RAISE EXCEPTION 'ASSERT: % (veio % %)', msg, SQLSTATE, SQLERRM; END IF;
  RAISE NOTICE 'PASS: %', msg;
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.assert_true(boolean, text), pg_temp.expect_error(text, text, text) TO PUBLIC;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000e1','EA Clinica','ea-clinica'),('20000000-0000-0000-0000-0000000000e2','EA Outra','ea-outra');
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('10000000-0000-0000-0000-0000000000e1','ea-recep@test',now(),'{"full_name":"Ana Recepção"}'),
('10000000-0000-0000-0000-0000000000e2','ea-prof@test',now(),NULL),
('10000000-0000-0000-0000-0000000000e3','ea-outra@test',now(),NULL),
('10000000-0000-0000-0000-0000000000e4','ea-vendas@test',now(),NULL),
('10000000-0000-0000-0000-0000000000e5','ea-prof2@test',now(),NULL);
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','receptionist',true),
('10000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','professional',true),
('10000000-0000-0000-0000-0000000000e3','20000000-0000-0000-0000-0000000000e2','admin',true),
('10000000-0000-0000-0000-0000000000e4','20000000-0000-0000-0000-0000000000e1','sales',true),
('10000000-0000-0000-0000-0000000000e5','20000000-0000-0000-0000-0000000000e1','professional',true);
INSERT INTO public.professionals(id,clinic_id,user_id,full_name,status) VALUES
('30000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-0000000000e2','Dra. Paula','active'),
('30000000-0000-0000-0000-0000000000e5','20000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-0000000000e5','Dra. Outra','active');
INSERT INTO public.treatments(id,clinic_id,name,duration_minutes,is_active) VALUES
('60000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','Preenchimento',60,true),
('60000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','Toxina',30,true),
('60000000-0000-0000-0000-0000000000e3','20000000-0000-0000-0000-0000000000e2','Da outra',30,true);

-- Autor: criado pela recepção logada => equipe + created_by.
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e1';
SET LOCAL request.jwt.claim.role = 'authenticated';
RESET ROLE;
INSERT INTO public.appointments(id,clinic_id,professional_id,treatment_id,start_time,end_time,status,appointment_type,duration_minutes) VALUES
('40000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','30000000-0000-0000-0000-0000000000e2','60000000-0000-0000-0000-0000000000e1','2027-01-10 13:00+00','2027-01-10 13:30+00','scheduled','evaluation',30);
SELECT pg_temp.assert_true((SELECT created_by='10000000-0000-0000-0000-0000000000e1' AND created_via='equipe' FROM public.appointments WHERE id='40000000-0000-0000-0000-0000000000e1'), 'author recorded for staff');
-- Paciente pela página pública (anon).
RESET request.jwt.claim.sub;
SET LOCAL request.jwt.claim.role = 'anon';
INSERT INTO public.appointments(id,clinic_id,professional_id,start_time,end_time,status,appointment_type) VALUES
('40000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','30000000-0000-0000-0000-0000000000e2','2027-01-10 14:00+00','2027-01-10 15:00+00','scheduled','session');
SELECT pg_temp.assert_true((SELECT created_by IS NULL AND created_via='paciente' FROM public.appointments WHERE id='40000000-0000-0000-0000-0000000000e2'), 'patient origin recorded');
SET LOCAL request.jwt.claim.role = 'service_role';
INSERT INTO public.appointments(id,clinic_id,start_time,end_time,status,appointment_type) VALUES
('40000000-0000-0000-0000-0000000000e3','20000000-0000-0000-0000-0000000000e1','2027-01-11 14:00+00','2027-01-11 15:00+00','completed','session');
SELECT pg_temp.assert_true((SELECT created_via='integracao' FROM public.appointments WHERE id='40000000-0000-0000-0000-0000000000e3'), 'integration origin recorded');
SET LOCAL request.jwt.claim.role = 'authenticated';

-- Anônimo não executa.
SET LOCAL ROLE anon;
SELECT pg_temp.expect_error($$SELECT public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e1','evaluation',30,'x')$$, '42501', 'anon cannot edit');
RESET ROLE;

SET LOCAL ROLE authenticated;
-- Outra clínica.
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e3';
SELECT pg_temp.expect_error($$SELECT public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e1','evaluation',30,'x')$$, '42501', 'other clinic cannot edit');
SELECT pg_temp.expect_error($$SELECT public.appointment_audit('40000000-0000-0000-0000-0000000000e1')$$, '42501', 'other clinic cannot read audit');
-- Vendas (papel errado).
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e4';
SELECT pg_temp.expect_error($$SELECT public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e1','evaluation',30,'x')$$, '42501', 'sales cannot edit');
-- Profissional dona: só observação.
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e2';
SELECT pg_temp.assert_true((SELECT (public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e1','evaluation',30,'Têmpora e malar') ->> 'changed')::boolean), 'own professional edits notes');
SELECT pg_temp.expect_error($$SELECT public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e1','session',30,'Têmpora e malar')$$, '42501', 'professional cannot change type');
-- Outra profissional: nada.
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e5';
SELECT pg_temp.expect_error($$SELECT public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e1','evaluation',30,'x')$$, '42501', 'other professional cannot edit');
-- Recepção: tudo.
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e1';
SELECT pg_temp.expect_error($$SELECT public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e1','session',90,'x')$$, '23P01', 'clash with next appointment refused');
SELECT pg_temp.expect_error($$SELECT public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e3','session',30,'x')$$, '22023', 'treatment of other clinic refused');
SELECT pg_temp.expect_error($$SELECT public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e1','session',33,'x')$$, '22023', 'duration must be multiple of 5');
SELECT pg_temp.expect_error($$SELECT public.update_appointment_details('40000000-0000-0000-0000-0000000000e3',NULL,'session',60,'x')$$, '22023', 'closed appointment refused');
SELECT pg_temp.assert_true((SELECT (public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e2','session',60,'Têmpora e malar') ->> 'changed')::boolean), 'reception edits treatment, type, duration');
SELECT pg_temp.assert_true((SELECT (public.update_appointment_details('40000000-0000-0000-0000-0000000000e1','60000000-0000-0000-0000-0000000000e2','session',60,'Têmpora e malar') ->> 'changed')::boolean = false), 'no change => nothing recorded');
SELECT pg_temp.assert_true((SELECT end_time = '2027-01-10 14:00+00' AND duration_minutes = 60 AND treatment_id='60000000-0000-0000-0000-0000000000e2' FROM public.appointments WHERE id='40000000-0000-0000-0000-0000000000e1'), 'end recalculated');
SELECT pg_temp.assert_true((SELECT jsonb_array_length(a->'changes') = 2 AND a->>'created_by_name' = 'Ana Recepção' AND a->>'created_via' = 'equipe'
  AND a->'changes'->0->>'by' = 'Ana Recepção' AND a->'changes'->1->>'by' = 'Dra. Paula'
  FROM (SELECT public.appointment_audit('40000000-0000-0000-0000-0000000000e1') AS a) x), 'audit lists author and changes (newest first) with names');
-- Ninguém grava direto no histórico.
SELECT pg_temp.expect_error($$INSERT INTO public.appointment_changes(clinic_id,appointment_id,changes) VALUES ('20000000-0000-0000-0000-0000000000e1','40000000-0000-0000-0000-0000000000e1','{}')$$, '42501', 'direct insert into history refused');
RESET ROLE;
ROLLBACK;
