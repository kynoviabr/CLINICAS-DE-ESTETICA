\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;

INSERT INTO public.clinics(id,name,slug,survey_enabled,google_review_url) VALUES
('20000000-0000-0000-0000-0000000000d1','PS Clinica','ps-clinica',true,'https://g.page/r/teste'),
('20000000-0000-0000-0000-0000000000d2','PS Outra','ps-outra',true,NULL);
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
('10000000-0000-0000-0000-0000000000d1','ps-admin@test',now()),('10000000-0000-0000-0000-0000000000d2','ps-vendas@test',now()),
('10000000-0000-0000-0000-0000000000d3','ps-recep@test',now()),('10000000-0000-0000-0000-0000000000d4','ps-prof@test',now()),
('10000000-0000-0000-0000-0000000000d5','ps-outra@test',now()),('10000000-0000-0000-0000-0000000000d6','ps-prof2@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','admin',true),
('10000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','sales',true),
('10000000-0000-0000-0000-0000000000d3','20000000-0000-0000-0000-0000000000d1','receptionist',true),
('10000000-0000-0000-0000-0000000000d4','20000000-0000-0000-0000-0000000000d1','professional',true),
('10000000-0000-0000-0000-0000000000d5','20000000-0000-0000-0000-0000000000d2','admin',true),
('10000000-0000-0000-0000-0000000000d6','20000000-0000-0000-0000-0000000000d1','professional',true);
INSERT INTO public.professionals(id,clinic_id,full_name,user_id) VALUES
('50000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','Dra Ana','10000000-0000-0000-0000-0000000000d4'),
('50000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','Dra Bia','10000000-0000-0000-0000-0000000000d6');
INSERT INTO public.patients(id,clinic_id,full_name,phone) VALUES
('70000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','Karine Souza','13999990001'),
('70000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','Lara Nota Alta','13999990002');
INSERT INTO public.treatments(id,clinic_id,name,price,survey_days) VALUES
('40000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','Toxina',1200,15),
('40000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','Limpeza',200,NULL);
INSERT INTO public.appointments(id,clinic_id,patient_id,treatment_id,professional_id,start_time,end_time,appointment_type,duration_minutes,status) VALUES
('80000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','70000000-0000-0000-0000-0000000000d1','40000000-0000-0000-0000-0000000000d1','50000000-0000-0000-0000-0000000000d1',now()-interval '1 hour',now(),'procedure',60,'in_progress'),
('80000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','70000000-0000-0000-0000-0000000000d1',NULL,'50000000-0000-0000-0000-0000000000d1',now()-interval '1 hour',now(),'evaluation',30,'in_progress'),
('80000000-0000-0000-0000-0000000000d3','20000000-0000-0000-0000-0000000000d1','70000000-0000-0000-0000-0000000000d2','40000000-0000-0000-0000-0000000000d2','50000000-0000-0000-0000-0000000000d2',now()-interval '1 hour',now(),'procedure',60,'in_progress');

-- Gatilho: concluído cria; avaliação não; prazo por tratamento e padrão
UPDATE public.appointments SET status='completed', completed_at=now() WHERE id IN ('80000000-0000-0000-0000-0000000000d1','80000000-0000-0000-0000-0000000000d2','80000000-0000-0000-0000-0000000000d3');
SELECT pg_temp.assert_true((SELECT count(*) FROM public.satisfaction_surveys WHERE clinic_id='20000000-0000-0000-0000-0000000000d1') = 2, 'completed procedures create surveys, evaluation does not');
SELECT pg_temp.assert_true((SELECT (due_at AT TIME ZONE 'America/Sao_Paulo')::date - (now() AT TIME ZONE 'America/Sao_Paulo')::date FROM public.satisfaction_surveys WHERE appointment_id='80000000-0000-0000-0000-0000000000d1') = 15, 'treatment days (15)');
SELECT pg_temp.assert_true((SELECT (due_at AT TIME ZONE 'America/Sao_Paulo')::date - (now() AT TIME ZONE 'America/Sao_Paulo')::date FROM public.satisfaction_surveys WHERE appointment_id='80000000-0000-0000-0000-0000000000d3') = 7, 'clinic default (7)');
-- Reabrir cancela
UPDATE public.appointments SET status='in_progress' WHERE id='80000000-0000-0000-0000-0000000000d3';
SELECT pg_temp.assert_true((SELECT cancelled_at IS NOT NULL FROM public.satisfaction_surveys WHERE appointment_id='80000000-0000-0000-0000-0000000000d3'), 'reopen cancels');
UPDATE public.appointments SET status='completed' WHERE id='80000000-0000-0000-0000-0000000000d3';
SELECT pg_temp.assert_true((SELECT cancelled_at IS NULL FROM public.satisfaction_surveys WHERE appointment_id='80000000-0000-0000-0000-0000000000d3'), 'completing again reopens');
-- Clínica desligada não cria
UPDATE public.clinics SET survey_enabled=false WHERE id='20000000-0000-0000-0000-0000000000d2';
INSERT INTO public.patients(id,clinic_id,full_name) VALUES ('70000000-0000-0000-0000-0000000000d9','20000000-0000-0000-0000-0000000000d2','Outra');
INSERT INTO public.appointments(clinic_id,patient_id,start_time,end_time,appointment_type,duration_minutes,status) VALUES
('20000000-0000-0000-0000-0000000000d2','70000000-0000-0000-0000-0000000000d9',now()-interval '1 hour',now(),'procedure',60,'completed');
SELECT pg_temp.assert_true((SELECT count(*) FROM public.satisfaction_surveys WHERE clinic_id='20000000-0000-0000-0000-0000000000d2') = 0, 'disabled clinic creates none');

CREATE TEMP TABLE r(k text, v text);
GRANT ALL ON r TO authenticated, anon;
SET LOCAL ROLE authenticated;
-- Visibilidade (Q4)
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d3';
INSERT INTO r SELECT 'recep', count(*)::text FROM public.satisfaction_surveys;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d4';
INSERT INTO r SELECT 'prof', count(*)::text FROM public.satisfaction_surveys;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d2';
INSERT INTO r SELECT 'sales', count(*)::text FROM public.satisfaction_surveys;
DO $$ BEGIN PERFORM public.survey_prepare((SELECT id FROM public.satisfaction_surveys LIMIT 1), 'whatsapp_link'); RAISE EXCEPTION 'ASSERT: sales prepared';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: sales cannot prepare'; END $$;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d5';
INSERT INTO r SELECT 'outra', count(*)::text FROM public.satisfaction_surveys;
-- Profissional de outro atendimento não envia
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d6';
DO $$ BEGIN PERFORM public.survey_prepare('00000000-0000-0000-0000-000000000000'::uuid, 'whatsapp_link'); RAISE EXCEPTION 'ASSERT: unknown prepared';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: unknown survey denied'; END $$;
-- Envio pela recepção
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d3';
INSERT INTO r SELECT 'tok1', public.survey_prepare(s.id, 'whatsapp_link')->>'token' FROM (SELECT id FROM public.satisfaction_surveys WHERE appointment_id='80000000-0000-0000-0000-0000000000d1') s;
INSERT INTO r SELECT 'tok2', public.survey_prepare(s.id, 'aura')->>'token' FROM (SELECT id FROM public.satisfaction_surveys WHERE appointment_id='80000000-0000-0000-0000-0000000000d3') s;
RESET ROLE;
SELECT pg_temp.assert_true((SELECT v FROM r WHERE k='recep') = '2', 'reception sees all');
SELECT pg_temp.assert_true((SELECT v FROM r WHERE k='prof') = '1', 'professional sees only own');
SELECT pg_temp.assert_true((SELECT v FROM r WHERE k='sales') = '0', 'sales sees none');
SELECT pg_temp.assert_true((SELECT v FROM r WHERE k='outra') = '0', 'other clinic sees none');
SELECT pg_temp.assert_true((SELECT sent_at IS NOT NULL AND sent_via='whatsapp_link' AND token_hash IS NOT NULL FROM public.satisfaction_surveys WHERE appointment_id='80000000-0000-0000-0000-0000000000d1'), 'prepare records send');

-- Página pública (anon)
SET LOCAL ROLE anon;
SELECT pg_temp.assert_true((public.survey_public_get((SELECT v FROM r WHERE k='tok1'))->>'state') = 'open', 'public get open');
SELECT pg_temp.assert_true((public.survey_public_get((SELECT v FROM r WHERE k='tok1'))->>'first_name') = 'Karine', 'only first name');
SELECT pg_temp.assert_true((public.survey_public_get('token-errado')->>'state') = 'invalid', 'wrong token invalid');
SELECT pg_temp.assert_true((public.survey_public_answer((SELECT v FROM r WHERE k='tok1'), 4, 2, 5, 8, 'Ficou desigual', false, NULL)->>'low')::boolean, 'result 2 is low');
DO $$ BEGIN PERFORM public.survey_public_answer((SELECT v FROM r WHERE k='tok1'), 5, 5, 5, 10); RAISE EXCEPTION 'ASSERT: answered twice';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: only one answer'; END $$;
SELECT pg_temp.assert_true((public.survey_public_get((SELECT v FROM r WHERE k='tok1'))->>'state') = 'answered', 'state answered');
INSERT INTO r SELECT 'high', public.survey_public_answer((SELECT v FROM r WHERE k='tok2'), 5, 5, 5, 10)::text;
DO $$ BEGIN PERFORM public.survey_prepare((SELECT id FROM public.satisfaction_surveys LIMIT 1), 'aura'); RAISE EXCEPTION 'ASSERT: anon prepared';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: anon cannot prepare'; END $$;
RESET ROLE;
SELECT pg_temp.assert_true((SELECT v::jsonb->>'google_review_url' FROM r WHERE k='high') = 'https://g.page/r/teste', 'promoter gets google link');
SELECT pg_temp.assert_true((SELECT dissatisfaction_flag FROM public.patients WHERE id='70000000-0000-0000-0000-0000000000d1'), 'low score flags patient');
SELECT pg_temp.assert_true(NOT (SELECT dissatisfaction_flag FROM public.patients WHERE id='70000000-0000-0000-0000-0000000000d2'), 'high score does not flag');
-- Link vencido
UPDATE public.satisfaction_surveys SET sent_at = now() - interval '31 days', answered_at = NULL WHERE appointment_id='80000000-0000-0000-0000-0000000000d3';
SET LOCAL ROLE anon;
SELECT pg_temp.assert_true((public.survey_public_get((SELECT v FROM r WHERE k='tok2'))->>'state') = 'expired', 'expired after 30 days');
RESET ROLE;
UPDATE public.satisfaction_surveys SET sent_at = now(), answered_at = now() WHERE appointment_id='80000000-0000-0000-0000-0000000000d3';

-- Sino e prontuário
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d3';
SELECT pg_temp.assert_true((SELECT total FROM public.clinic_alerts() WHERE code='survey_low') = 1, 'reception sees low alert');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d6';
SELECT pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.clinic_alerts() WHERE code='survey_low'), 'other professional no alert');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d2';
SELECT pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.clinic_alerts() WHERE code='survey_low'), 'sales no alert');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d4';
SELECT pg_temp.assert_true((SELECT total FROM public.clinic_alerts() WHERE code='survey_low') = 1, 'own professional sees alert');
SELECT pg_temp.assert_true(EXISTS (SELECT 1 FROM jsonb_array_elements(public.patient_chart('70000000-0000-0000-0000-0000000000d1')->'items') i WHERE i->>'kind'='survey'), 'chart shows survey');
SELECT pg_temp.assert_true((public.survey_report(current_date - 30, current_date)->>'answered')::int = 1, 'professional report only own');
SELECT public.survey_handled((SELECT id FROM public.satisfaction_surveys WHERE appointment_id='80000000-0000-0000-0000-0000000000d1'), 'Liguei, retorno marcado');
SELECT pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.clinic_alerts() WHERE code='survey_low'), 'handled clears alert');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d1';
SELECT pg_temp.assert_true((public.survey_report(current_date - 30, current_date)->>'answered')::int = 2, 'admin report all');
SELECT pg_temp.assert_true((public.survey_report(current_date - 30, current_date)->>'nps')::int = 50, 'nps 50 (one 10, one 8)');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d2';
DO $$ BEGIN PERFORM public.survey_report(current_date - 30, current_date); RAISE EXCEPTION 'ASSERT: sales report';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: sales cannot read report'; END $$;
RESET ROLE;

-- Intervalo de 30 dias (Q6): novo atendimento da Karine não cria outra pesquisa
INSERT INTO public.appointments(id,clinic_id,patient_id,treatment_id,start_time,end_time,appointment_type,duration_minutes,status) VALUES
('80000000-0000-0000-0000-0000000000d4','20000000-0000-0000-0000-0000000000d1','70000000-0000-0000-0000-0000000000d1','40000000-0000-0000-0000-0000000000d2',now(),now()+interval '1 hour','procedure',60,'completed');
SELECT pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.satisfaction_surveys WHERE appointment_id='80000000-0000-0000-0000-0000000000d4'), '30-day gap respected');

-- anon
SELECT pg_temp.assert_true(NOT has_function_privilege('anon', 'public.survey_report(date,date)', 'EXECUTE'), 'anon cannot report');
SELECT pg_temp.assert_true(NOT has_function_privilege('anon', 'public.survey_handled(uuid,text)', 'EXECUTE'), 'anon cannot handle');
ROLLBACK;
