\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000a1','LA Clinica','la-clinica'),('20000000-0000-0000-0000-0000000000a2','LA Outra','la-outra');
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES ('10000000-0000-0000-0000-0000000000a1','la-recep@test',now()),('10000000-0000-0000-0000-0000000000a2','la-outra@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-0000000000a1','receptionist',true),
('10000000-0000-0000-0000-0000000000a2','20000000-0000-0000-0000-0000000000a2','admin',true);
-- Lead com cadastro preenchido + agendamento; lead sem cadastro; lead com CPF de paciente existente.
INSERT INTO public.leads(id,clinic_id,full_name,phone,cpf,birth_date,signup_completed_at) VALUES
('30000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-0000000000a1','Cintia Teste','13991112222','52998224725','1977-08-03',now()),
('30000000-0000-0000-0000-0000000000a2','20000000-0000-0000-0000-0000000000a1','Sem Cadastro','13991113333',NULL,NULL,NULL),
('30000000-0000-0000-0000-0000000000a3','20000000-0000-0000-0000-0000000000a1','Jessica Teste','13974088041','38743993893','2026-11-27',now());
INSERT INTO public.appointments(id,clinic_id,lead_id,start_time,end_time,status)
SELECT '40000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-0000000000a1','30000000-0000-0000-0000-0000000000a1',now(),now()+interval '1 hour','scheduled';

-- Paciente cadastrada à mão com o mesmo CPF da Jessica: liga sozinha.
INSERT INTO public.patients(id,clinic_id,full_name,cpf,phone,date_of_birth) VALUES
('70000000-0000-0000-0000-0000000000a3','20000000-0000-0000-0000-0000000000a1','Jéssica Teste','387.439.938-93','(13) 97408-8041','1990-10-14');
SELECT pg_temp.assert_true((SELECT patient_id = '70000000-0000-0000-0000-0000000000a3' FROM public.leads WHERE id='30000000-0000-0000-0000-0000000000a3'), 'patient with same CPF links lead');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000a2';
DO $$ BEGIN
  PERFORM public.lead_ensure_patient('30000000-0000-0000-0000-0000000000a1');
  RAISE EXCEPTION 'ASSERT: other clinic';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: other clinic refused';
END $$;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000a1';
SELECT pg_temp.assert_true((SELECT (public.lead_ensure_patient('30000000-0000-0000-0000-0000000000a2') ->> 'created')::boolean), 'lead without signup becomes patient (name + phone)');
SELECT pg_temp.assert_true((SELECT p.full_name = 'Sem Cadastro' AND p.phone = '13991113333' AND p.cpf IS NULL FROM public.leads l JOIN public.patients p ON p.id = l.patient_id WHERE l.id='30000000-0000-0000-0000-0000000000a2'), 'patient has name and phone, no cpf');
SELECT pg_temp.assert_true((SELECT (public.lead_ensure_patient('30000000-0000-0000-0000-0000000000a1') ->> 'created')::boolean), 'creates patient');
SELECT pg_temp.assert_true((SELECT (public.lead_ensure_patient('30000000-0000-0000-0000-0000000000a1') ->> 'created')::boolean = false), 'second call reuses');
RESET ROLE;
SELECT pg_temp.assert_true((SELECT a.patient_id = l.patient_id AND p.date_of_birth = '1977-08-03' FROM public.appointments a JOIN public.leads l ON l.id=a.lead_id JOIN public.patients p ON p.id=l.patient_id WHERE a.id='40000000-0000-0000-0000-0000000000a1'), 'appointment linked, data copied');
SELECT pg_temp.assert_true((SELECT count(*) = 3 FROM public.patients WHERE clinic_id='20000000-0000-0000-0000-0000000000a1'), 'no duplicates');
ROLLBACK;
