\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000f1','UX Clinica','ux-clinica'),('20000000-0000-0000-0000-0000000000f2','UX Outra','ux-outra');
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
('10000000-0000-0000-0000-0000000000f1','ux-admin@test',now()),('10000000-0000-0000-0000-0000000000f2','ux-vendas@test',now()),
('10000000-0000-0000-0000-0000000000f3','ux-recep@test',now()),('10000000-0000-0000-0000-0000000000f4','ux-prof@test',now()),
('10000000-0000-0000-0000-0000000000f5','ux-outra@test',now()),('10000000-0000-0000-0000-0000000000f6','ux-paciente@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000f1','20000000-0000-0000-0000-0000000000f1','admin',true),
('10000000-0000-0000-0000-0000000000f2','20000000-0000-0000-0000-0000000000f1','sales',true),
('10000000-0000-0000-0000-0000000000f3','20000000-0000-0000-0000-0000000000f1','receptionist',true),
('10000000-0000-0000-0000-0000000000f4','20000000-0000-0000-0000-0000000000f1','professional',true),
('10000000-0000-0000-0000-0000000000f5','20000000-0000-0000-0000-0000000000f2','admin',true),
('10000000-0000-0000-0000-0000000000f6','20000000-0000-0000-0000-0000000000f1','patient',true);
INSERT INTO public.patients(id,clinic_id,full_name,phone,cpf) VALUES
('70000000-0000-0000-0000-0000000000f1','20000000-0000-0000-0000-0000000000f1','Mariana Busca','(13) 99777-1234','123.456.789-09'),
('70000000-0000-0000-0000-0000000000f2','20000000-0000-0000-0000-0000000000f2','Mariana Outra','13997771234',NULL);
INSERT INTO public.leads(id,clinic_id,full_name,phone) VALUES
('30000000-0000-0000-0000-0000000000f1','20000000-0000-0000-0000-0000000000f1','Mariana Lead','13988880000');
INSERT INTO public.appointments(clinic_id,patient_id,start_time,end_time,appointment_type,duration_minutes,status) VALUES
('20000000-0000-0000-0000-0000000000f1','70000000-0000-0000-0000-0000000000f1',
 ((now() AT TIME ZONE 'America/Sao_Paulo')::date + 1 + time '10:00') AT TIME ZONE 'America/Sao_Paulo',
 ((now() AT TIME ZONE 'America/Sao_Paulo')::date + 1 + time '11:00') AT TIME ZONE 'America/Sao_Paulo','procedure',60,'scheduled'),
('20000000-0000-0000-0000-0000000000f1','70000000-0000-0000-0000-0000000000f1',now() - interval '2 days',now() - interval '2 days' + interval '1 hour','procedure',60,'no_show');
INSERT INTO public.cost_items(id,clinic_id,name,type,unit,unit_cost,stock_min) VALUES
('60000000-0000-0000-0000-0000000000f1','20000000-0000-0000-0000-0000000000f1','Luva UX','supply','par',1,10);
-- Parcela vencida (dados de teste; FKs desligadas só para este insert)
SET LOCAL session_replication_role = replica;
INSERT INTO public.contract_installments(clinic_id,contract_id,payment_plan_id,installment_number,installments_count,amount,due_date,payment_method,status) VALUES
('20000000-0000-0000-0000-0000000000f1',gen_random_uuid(),gen_random_uuid(),1,1,100,current_date - 5,'pix','previsto');
SET LOCAL session_replication_role = origin;

CREATE TEMP TABLE r_search(who text, kind text, title text);
CREATE TEMP TABLE r_alerts(who text, code text, total bigint);
GRANT ALL ON r_search, r_alerts TO authenticated, anon;

SET LOCAL ROLE authenticated;
-- Admin
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000f1';
INSERT INTO r_search SELECT 'admin', kind, title FROM public.global_search('mariana');
INSERT INTO r_search SELECT 'admin-cpf', kind, title FROM public.global_search('123.456.789-09');
INSERT INTO r_search SELECT 'admin-cpf-part', kind, title FROM public.global_search('456789');
INSERT INTO r_search SELECT 'admin-fone', kind, title FROM public.global_search('97771234');
INSERT INTO r_search SELECT 'admin-curta', kind, title FROM public.global_search('m');
INSERT INTO r_alerts SELECT 'admin', code, total FROM public.clinic_alerts();
-- Vendas
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000f2';
INSERT INTO r_search SELECT 'sales', kind, title FROM public.global_search('mariana');
INSERT INTO r_alerts SELECT 'sales', code, total FROM public.clinic_alerts();
-- Recepção
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000f3';
INSERT INTO r_alerts SELECT 'recep', code, total FROM public.clinic_alerts();
-- Profissional
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000f4';
INSERT INTO r_search SELECT 'prof', kind, title FROM public.global_search('mariana');
INSERT INTO r_alerts SELECT 'prof', code, total FROM public.clinic_alerts();
-- Outra clínica
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000f5';
INSERT INTO r_search SELECT 'outra', kind, title FROM public.global_search('mariana');
INSERT INTO r_alerts SELECT 'outra', code, total FROM public.clinic_alerts();
-- Paciente
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000f6';
DO $$ BEGIN PERFORM public.global_search('mariana'); RAISE EXCEPTION 'ASSERT: patient searched';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: patient cannot search'; END $$;
INSERT INTO r_alerts SELECT 'paciente', code, total FROM public.clinic_alerts();
RESET ROLE;

SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='admin' AND kind='patient' AND title='Mariana Busca') = 1, 'admin finds own patient');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='admin' AND kind='lead') = 1, 'admin finds lead');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='admin' AND kind='appointment') = 1, 'admin finds tomorrow appointment');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='admin' AND title='Mariana Outra') = 0, 'no other clinic patient');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='admin-cpf' AND kind='patient') = 1, 'full CPF finds patient');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='admin-cpf-part') = 0, 'partial CPF finds nothing');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='admin-fone' AND kind='patient') = 1, 'phone digits find patient');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='admin-curta') = 0, 'one letter returns nothing');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='sales' AND kind='lead') = 1, 'sales finds lead');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='sales' AND kind='appointment') = 0, 'sales sees no appointments');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='prof' AND kind='lead') = 0, 'professional sees no leads');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='prof' AND kind='patient') = 1, 'professional finds patient');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_search WHERE who='outra' AND title <> 'Mariana Outra') = 0, 'other clinic sees only its data');

SELECT pg_temp.assert_true((SELECT array_agg(code ORDER BY code) FROM r_alerts WHERE who='admin') = ARRAY['confirm_tomorrow','low_stock','new_leads','no_show','overdue'], 'admin sees all alerts');
SELECT pg_temp.assert_true((SELECT array_agg(code ORDER BY code) FROM r_alerts WHERE who='recep') = ARRAY['confirm_tomorrow','new_leads','no_show'], 'reception alerts');
SELECT pg_temp.assert_true((SELECT array_agg(code ORDER BY code) FROM r_alerts WHERE who='sales') = ARRAY['new_leads'], 'sales alerts');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_alerts WHERE who='prof') = 0, 'professional has no alerts');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_alerts WHERE who='outra') = 0, 'other clinic has no alerts');
SELECT pg_temp.assert_true((SELECT count(*) FROM r_alerts WHERE who='paciente') = 0, 'patient has no alerts');

-- Pendência resolvida → aviso some
UPDATE public.appointments SET confirmed_at = now(), status = 'confirmed' WHERE clinic_id = '20000000-0000-0000-0000-0000000000f1' AND status = 'scheduled';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000f3';
SELECT pg_temp.assert_true((SELECT count(*) FROM public.clinic_alerts() WHERE code = 'confirm_tomorrow') = 0, 'confirmed appointment clears alert');
RESET ROLE;

-- anon
SELECT pg_temp.assert_true(NOT has_function_privilege('anon', 'public.global_search(text,int)', 'EXECUTE'), 'anon cannot search');
SELECT pg_temp.assert_true(NOT has_function_privilege('anon', 'public.clinic_alerts()', 'EXECUTE'), 'anon cannot read alerts');
ROLLBACK;
