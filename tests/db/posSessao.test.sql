\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000d1','PS Clinica','ps-clinica'),('20000000-0000-0000-0000-0000000000d2','PS Outra','ps-outra');
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('10000000-0000-0000-0000-0000000000d1','ps-admin@test',now(),'{"full_name":"Dra. Paula"}'),
('10000000-0000-0000-0000-0000000000d2','ps-prof@test',now(),NULL),
('10000000-0000-0000-0000-0000000000d3','ps-recep@test',now(),NULL),
('10000000-0000-0000-0000-0000000000d4','ps-vendas@test',now(),NULL),
('10000000-0000-0000-0000-0000000000d5','ps-outra@test',now(),NULL);
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','admin',true),
('10000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','professional',true),
('10000000-0000-0000-0000-0000000000d3','20000000-0000-0000-0000-0000000000d1','receptionist',true),
('10000000-0000-0000-0000-0000000000d4','20000000-0000-0000-0000-0000000000d1','sales',true),
('10000000-0000-0000-0000-0000000000d5','20000000-0000-0000-0000-0000000000d2','admin',true);
INSERT INTO public.patients(id,clinic_id,full_name,phone) VALUES ('70000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','Karine Lima','(13) 99658-8258');
INSERT INTO public.treatments(id,clinic_id,name,price,duration_minutes,num_sessions) VALUES ('60000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','Toxina',1000,30,1);
INSERT INTO public.appointments(id,clinic_id,patient_id,treatment_id,start_time,end_time,appointment_type,duration_minutes,status) VALUES
('80000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','70000000-0000-0000-0000-0000000000d1','60000000-0000-0000-0000-0000000000d1',now()-interval '1 hour',now(),'procedure',60,'completed'),
('80000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','70000000-0000-0000-0000-0000000000d1','60000000-0000-0000-0000-0000000000d1',now()+interval '14 days',now()+interval '14 days 1 hour','procedure',60,'scheduled'),
('80000000-0000-0000-0000-0000000000d3','20000000-0000-0000-0000-0000000000d1','70000000-0000-0000-0000-0000000000d1','60000000-0000-0000-0000-0000000000d1',now()-interval '3 hours',now()-interval '2 hours','procedure',60,'completed');

-- Horário do lembrete
SELECT pg_temp.assert_true(private.aftercare_followup_time('2026-12-09 14:00-03') = '2026-12-11 14:00-03', 'followup 48h in business hours');
SELECT pg_temp.assert_true(private.aftercare_followup_time('2026-12-09 21:30-03') = '2026-12-12 09:00-03', 'followup at night moves to 9h next day');
SELECT pg_temp.assert_true(private.aftercare_followup_time('2026-12-09 06:00-03') = '2026-12-11 09:00-03', 'followup early morning moves to 9h');

SET LOCAL ROLE authenticated;
-- Admin cadastra cuidados; profissional não
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d1';
UPDATE public.treatments SET aftercare_text = 'Não deite por 4 horas.' WHERE id = '60000000-0000-0000-0000-0000000000d1';
SELECT pg_temp.assert_true((SELECT aftercare_text = 'Não deite por 4 horas.' FROM public.treatments WHERE id = '60000000-0000-0000-0000-0000000000d1'), 'admin edits aftercare');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d2';
DO $$ BEGIN
  UPDATE public.treatments SET aftercare_text = 'x' WHERE id = '60000000-0000-0000-0000-0000000000d1';
  IF FOUND THEN RAISE EXCEPTION 'ASSERT: prof edit'; END IF;
  RAISE NOTICE 'PASS: professional cannot edit aftercare (no row)';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: professional cannot edit aftercare';
END $$;

-- Profissional prepara e envia; next session aparece
SELECT pg_temp.assert_true((SELECT (j->>'aftercare_text') = 'Não deite por 4 horas.' AND (j->>'next_session_at') IS NOT NULL AND (j->>'phone') = '(13) 99658-8258' AND NOT (j->>'can_edit_aftercare')::boolean
  FROM public.aftercare_prepare('80000000-0000-0000-0000-0000000000d1') j), 'professional prepares message');
SELECT public.aftercare_record('80000000-0000-0000-0000-0000000000d1', 'Obrigada pela visita!', 'whatsapp_link');
SELECT public.aftercare_record('80000000-0000-0000-0000-0000000000d1', 'Obrigada pela visita!', 'whatsapp_link');
SELECT pg_temp.assert_true((SELECT count(*) = 1 AND bool_and(followup_at IS NULL) FROM public.aftercare_sends), 'recorded once, no followup when off');
DO $$ BEGIN
  PERFORM public.aftercare_record('80000000-0000-0000-0000-0000000000d1', 'x', 'sms');
  RAISE EXCEPTION 'ASSERT: channel';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: invalid channel refused';
END $$;
SELECT pg_temp.assert_true((SELECT (it->>'kind') = 'aftercare' FROM jsonb_array_elements(public.patient_chart('70000000-0000-0000-0000-0000000000d1') -> 'items') it LIMIT 1), 'chart shows aftercare sent');

-- Recepção envia; lembrete ligado agenda e reabrir cancela
RESET ROLE;
UPDATE public.clinics SET aftercare_followup_enabled = true WHERE id = '20000000-0000-0000-0000-0000000000d1';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d3';
SELECT public.aftercare_record('80000000-0000-0000-0000-0000000000d3', 'Obrigada!', 'copied');
SELECT pg_temp.assert_true((SELECT followup_at IS NOT NULL FROM public.aftercare_sends WHERE appointment_id = '80000000-0000-0000-0000-0000000000d3'), 'reception sends; followup scheduled when on');
SELECT pg_temp.assert_true((SELECT count(*) = 2 FROM public.aftercare_sends), 'reception reads sends');
RESET ROLE;
UPDATE public.appointments SET status = 'in_progress' WHERE id = '80000000-0000-0000-0000-0000000000d3';
SELECT pg_temp.assert_true((SELECT followup_cancelled_at IS NOT NULL FROM public.aftercare_sends WHERE appointment_id = '80000000-0000-0000-0000-0000000000d3'), 'reopening cancels followup');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d1';
SELECT public.aftercare_followup_done((SELECT id FROM public.aftercare_sends WHERE appointment_id = '80000000-0000-0000-0000-0000000000d3'));
SELECT pg_temp.assert_true((SELECT followup_sent_at IS NULL FROM public.aftercare_sends WHERE appointment_id = '80000000-0000-0000-0000-0000000000d3'), 'cancelled followup is not marked done');

-- Vendas, outra clínica, anônimo
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d4';
DO $$ BEGIN
  PERFORM public.aftercare_prepare('80000000-0000-0000-0000-0000000000d1');
  RAISE EXCEPTION 'ASSERT: sales';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: sales cannot prepare';
END $$;
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.aftercare_sends), 'sales reads no sends');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d5';
DO $$ BEGIN
  PERFORM public.aftercare_record('80000000-0000-0000-0000-0000000000d1', 'x', 'copied');
  RAISE EXCEPTION 'ASSERT: other';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: other clinic cannot record';
END $$;
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.aftercare_sends), 'other clinic reads no sends');
SET LOCAL ROLE anon;
RESET request.jwt.claim.sub;
DO $$ BEGIN
  PERFORM public.aftercare_prepare('80000000-0000-0000-0000-0000000000d1');
  RAISE EXCEPTION 'ASSERT: anon';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: anon cannot prepare';
END $$;
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.aftercare_sends), 'anon reads no sends');
ROLLBACK;
