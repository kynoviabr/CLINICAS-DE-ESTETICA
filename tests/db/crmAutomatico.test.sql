\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;
CREATE FUNCTION pg_temp.stage(p uuid) RETURNS text LANGUAGE sql AS $$ SELECT kanban_stage FROM public.leads WHERE id = p $$;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000e1','CR Clinica','cr-clinica'),('20000000-0000-0000-0000-0000000000e2','CR Outra','cr-outra');
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
('10000000-0000-0000-0000-0000000000e1','cr-admin@test',now()),('10000000-0000-0000-0000-0000000000e2','cr-vendas@test',now()),
('10000000-0000-0000-0000-0000000000e3','cr-recep@test',now()),('10000000-0000-0000-0000-0000000000e4','cr-prof@test',now()),
('10000000-0000-0000-0000-0000000000e5','cr-outra@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','admin',true),
('10000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','sales',true),
('10000000-0000-0000-0000-0000000000e3','20000000-0000-0000-0000-0000000000e1','receptionist',true),
('10000000-0000-0000-0000-0000000000e4','20000000-0000-0000-0000-0000000000e1','professional',true),
('10000000-0000-0000-0000-0000000000e5','20000000-0000-0000-0000-0000000000e2','admin',true);
INSERT INTO public.patients(id,clinic_id,full_name) VALUES ('70000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','Paciente Lead');
INSERT INTO public.leads(id,clinic_id,full_name,phone,source) VALUES
('30000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','Lead WhatsApp','13999990001','Instagram'),
('30000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','Lead Agenda','13999990002','Google'),
('30000000-0000-0000-0000-0000000000e3','20000000-0000-0000-0000-0000000000e1','Lead Parado','13999990003','Instagram'),
('30000000-0000-0000-0000-0000000000e4','20000000-0000-0000-0000-0000000000e1','Lead Proposta','13999990004',NULL);
UPDATE public.leads SET patient_id = '70000000-0000-0000-0000-0000000000e1' WHERE id = '30000000-0000-0000-0000-0000000000e4';

-- Ordem e personalizadas
SELECT pg_temp.assert_true(private.lead_stage_rank('20000000-0000-0000-0000-0000000000e1','scheduling') = 3, 'scheduling rank');
INSERT INTO public.clinic_settings(clinic_id,key,value) VALUES ('20000000-0000-0000-0000-0000000000e1','crm_kanban_stages',
 '[{"code":"new_lead"},{"code":"contacted"},{"code":"proposal_sent"},{"code":"retorno"},{"code":"scheduled"},{"code":"closed_won"},{"code":"closed_lost"}]');
SELECT pg_temp.assert_true(private.lead_stage_rank('20000000-0000-0000-0000-0000000000e1','retorno') = 2.5, 'custom stage after previous system stage');

-- WhatsApp: mensagem recebida → Conversa Inicial
INSERT INTO public.whatsapp_conversations(id,clinic_id,external_id,lead_id) VALUES ('40000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','ext-e1','30000000-0000-0000-0000-0000000000e1');
INSERT INTO public.whatsapp_messages(clinic_id,conversation_id,direction,body,status) VALUES ('20000000-0000-0000-0000-0000000000e1','40000000-0000-0000-0000-0000000000e1','outgoing','Oi','sent');
SELECT pg_temp.assert_true(pg_temp.stage('30000000-0000-0000-0000-0000000000e1') = 'new_lead', 'outgoing message does not move');
INSERT INTO public.whatsapp_messages(clinic_id,conversation_id,direction,body,status) VALUES ('20000000-0000-0000-0000-0000000000e1','40000000-0000-0000-0000-0000000000e1','incoming','Quero saber','received');
SELECT pg_temp.assert_true(pg_temp.stage('30000000-0000-0000-0000-0000000000e1') = 'contacted', 'incoming message moves to contacted');
SELECT pg_temp.assert_true((SELECT by_system AND notes LIKE 'Sistema:%' AND changed_by IS NULL FROM public.lead_stage_history WHERE lead_id = '30000000-0000-0000-0000-0000000000e1' ORDER BY changed_at DESC LIMIT 1), 'history marks system move');
-- Link de cadastro → Agendamento
INSERT INTO public.lead_signup_links(clinic_id,lead_id,token_hash,expires_at) VALUES ('20000000-0000-0000-0000-0000000000e1','30000000-0000-0000-0000-0000000000e1','h-e1',now()+interval '7 days');
SELECT pg_temp.assert_true(pg_temp.stage('30000000-0000-0000-0000-0000000000e1') = 'scheduling', 'signup link moves to scheduling');
-- Mensagem depois não volta
INSERT INTO public.whatsapp_messages(clinic_id,conversation_id,direction,body,status) VALUES ('20000000-0000-0000-0000-0000000000e1','40000000-0000-0000-0000-0000000000e1','incoming','Ok','received');
SELECT pg_temp.assert_true(pg_temp.stage('30000000-0000-0000-0000-0000000000e1') = 'scheduling', 'never moves back');

-- Agendamento direto (Novo Contato → Agendado) e falta
INSERT INTO public.appointments(id,clinic_id,lead_id,start_time,end_time,appointment_type,duration_minutes,status) VALUES
('80000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','30000000-0000-0000-0000-0000000000e2',now()+interval '1 day',now()+interval '1 day 1 hour','evaluation',60,'scheduled');
SELECT pg_temp.assert_true(pg_temp.stage('30000000-0000-0000-0000-0000000000e2') = 'scheduled', 'appointment moves new lead to scheduled');
UPDATE public.appointments SET status = 'completed' WHERE id = '80000000-0000-0000-0000-0000000000e1';
SELECT pg_temp.assert_true((SELECT attended_at IS NOT NULL FROM public.leads WHERE id = '30000000-0000-0000-0000-0000000000e2'), 'evaluation completed sets attended');

-- Proposta para paciente do lead → selo; recusada → Perdido
INSERT INTO public.proposals(id,clinic_id,patient_id,proposal_number,status,total_amount,final_amount) VALUES
('90000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','70000000-0000-0000-0000-0000000000e1','P-E1','sent',1000,1000);
SELECT pg_temp.assert_true((SELECT kanban_stage = 'scheduled' AND proposal_sent_at IS NOT NULL FROM public.leads WHERE id = '30000000-0000-0000-0000-0000000000e4'), 'proposal moves to scheduled with badge');
UPDATE public.proposals SET status = 'rejected' WHERE id = '90000000-0000-0000-0000-0000000000e1';
SELECT pg_temp.assert_true((SELECT kanban_stage = 'closed_lost' AND lost_reason = 'Recusou a proposta' FROM public.leads WHERE id = '30000000-0000-0000-0000-0000000000e4'), 'rejected proposal moves to lost');
-- Perdido que agenda vai para Agendado (C7)
INSERT INTO public.appointments(clinic_id,patient_id,start_time,end_time,appointment_type,duration_minutes,status) VALUES
('20000000-0000-0000-0000-0000000000e1','70000000-0000-0000-0000-0000000000e1',now()+interval '2 days',now()+interval '2 days 1 hour','procedure',60,'scheduled');
SELECT pg_temp.assert_true((SELECT kanban_stage = 'scheduled' AND lost_reason IS NULL FROM public.leads WHERE id = '30000000-0000-0000-0000-0000000000e4'), 'lost lead that books goes to scheduled');
-- Proposta aceita → Contrato Fechado; fechado não muda mais
INSERT INTO public.proposals(id,clinic_id,patient_id,proposal_number,status,total_amount,final_amount) VALUES
('90000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','70000000-0000-0000-0000-0000000000e1','P-E2','sent',2400,2400);
UPDATE public.proposals SET status = 'accepted' WHERE id = '90000000-0000-0000-0000-0000000000e2';
UPDATE public.leads SET proposal_id = '90000000-0000-0000-0000-0000000000e2' WHERE id = '30000000-0000-0000-0000-0000000000e4';
SELECT pg_temp.assert_true(pg_temp.stage('30000000-0000-0000-0000-0000000000e4') = 'closed_won', 'accepted proposal closes');
SELECT pg_temp.assert_true(NOT private.lead_mark_lost('30000000-0000-0000-0000-0000000000e4', 'x', 'x'), 'won is never marked lost');

-- Perdido automático
UPDATE public.leads SET kanban_stage = 'contacted' WHERE id = '30000000-0000-0000-0000-0000000000e3';
UPDATE public.leads SET created_at = now() - interval '10 days', stage_changed_at = now() - interval '8 days', last_incoming_at = now() - interval '8 days' WHERE id = '30000000-0000-0000-0000-0000000000e3';
SELECT private.crm_auto_lost();
SELECT pg_temp.assert_true((SELECT kanban_stage = 'closed_lost' AND lost_reason = 'Não respondeu' FROM public.leads WHERE id = '30000000-0000-0000-0000-0000000000e3'), '7 days without reply goes to lost');
SELECT pg_temp.assert_true(pg_temp.stage('30000000-0000-0000-0000-0000000000e1') = 'scheduling', 'recent lead stays');
-- Prazo desligado não move
INSERT INTO public.clinic_crm_settings(clinic_id,lost_no_reply_enabled) VALUES ('20000000-0000-0000-0000-0000000000e1',false);
UPDATE public.leads SET stage_changed_at = now() - interval '20 days', last_incoming_at = now() - interval '20 days', created_at = now() - interval '20 days' WHERE id = '30000000-0000-0000-0000-0000000000e1';
SELECT private.crm_auto_lost();
SELECT pg_temp.assert_true(pg_temp.stage('30000000-0000-0000-0000-0000000000e1') = 'scheduling', 'disabled rule does not move');
-- Perdido que volta a escrever → Conversa Inicial
UPDATE public.whatsapp_conversations SET lead_id = '30000000-0000-0000-0000-0000000000e3' WHERE id = '40000000-0000-0000-0000-0000000000e1';
INSERT INTO public.whatsapp_messages(clinic_id,conversation_id,direction,body,status) VALUES ('20000000-0000-0000-0000-0000000000e1','40000000-0000-0000-0000-0000000000e1','incoming','Voltei','received');
SELECT pg_temp.assert_true((SELECT kanban_stage = 'contacted' AND lost_reason IS NULL FROM public.leads WHERE id = '30000000-0000-0000-0000-0000000000e3'), 'lost who writes back goes to contacted');

-- Papéis
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e1';
SELECT pg_temp.assert_true((SELECT sum(new_count) = 4 FROM public.crm_origin_report(current_date - 30, current_date)), 'admin sees origin report');
UPDATE public.clinic_crm_settings SET lost_no_reply_days = 10, lost_no_reply_enabled = true WHERE clinic_id = '20000000-0000-0000-0000-0000000000e1';
SELECT pg_temp.assert_true((SELECT lost_no_reply_days = 10 FROM public.clinic_crm_settings WHERE clinic_id = '20000000-0000-0000-0000-0000000000e1'), 'admin edits crm settings');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e2';
SELECT pg_temp.assert_true((SELECT count(*) >= 1 FROM public.crm_origin_report(current_date - 30, current_date)), 'sales sees origin report');
SELECT pg_temp.assert_true((SELECT count(*) >= 1 FROM public.crm_lost_forecast()), 'sales sees lost forecast');
UPDATE public.clinic_crm_settings SET lost_no_reply_days = 3 WHERE clinic_id = '20000000-0000-0000-0000-0000000000e1';
SELECT pg_temp.assert_true((SELECT lost_no_reply_days = 10 FROM public.clinic_crm_settings WHERE clinic_id = '20000000-0000-0000-0000-0000000000e1'), 'sales cannot edit crm settings');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e3';
DO $$ BEGIN
  PERFORM * FROM public.crm_origin_report(current_date - 30, current_date);
  RAISE EXCEPTION 'ASSERT: recep report';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: reception cannot see origin report';
END $$;
SELECT pg_temp.assert_true((SELECT count(*) >= 0 FROM public.crm_lost_forecast()), 'reception sees lost forecast');
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e4';
DO $$ BEGIN
  PERFORM * FROM public.crm_lost_forecast();
  RAISE EXCEPTION 'ASSERT: prof forecast';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: professional cannot see crm forecast';
END $$;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e5';
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.crm_origin_report(current_date - 30, current_date)), 'other clinic sees nothing');
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.clinic_crm_settings), 'other clinic reads no settings');
SET LOCAL ROLE anon;
RESET request.jwt.claim.sub;
DO $$ BEGIN
  PERFORM * FROM public.crm_origin_report(current_date - 30, current_date);
  RAISE EXCEPTION 'ASSERT: anon';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: anon cannot see report';
END $$;
ROLLBACK;
