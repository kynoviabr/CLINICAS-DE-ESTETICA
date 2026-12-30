-- Nota fiscal: acesso, dados vindos do banco, sem duplicar, cancelamento e o que a paciente vê.
\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.ok(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;
CREATE FUNCTION pg_temp.fails(sql text, code text, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE sql; EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> code THEN RAISE EXCEPTION 'ASSERT: % (got % %)', msg, SQLSTATE, SQLERRM; END IF;
    RAISE NOTICE 'PASS: %', msg; RETURN; END;
  RAISE EXCEPTION 'ASSERT: % (no error)', msg;
END $$;
CREATE FUNCTION pg_temp.login(u text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', u, true), set_config('request.jwt.claims', '{"role":"authenticated"}', true); $$;

INSERT INTO auth.users(id,email) VALUES
  ('10000000-0000-0000-0000-00000000f001','adm@nf.test'),('10000000-0000-0000-0000-00000000f002','outra@nf.test'),
  ('10000000-0000-0000-0000-00000000f003','pac@nf.test'),('10000000-0000-0000-0000-00000000f004','prof@nf.test');
INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-00000000f001','NF','nf-clinica'),('20000000-0000-0000-0000-00000000f002','Outra','nf-outra');
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
  ('10000000-0000-0000-0000-00000000f001','20000000-0000-0000-0000-00000000f001','admin',true),
  ('10000000-0000-0000-0000-00000000f002','20000000-0000-0000-0000-00000000f002','admin',true),
  ('10000000-0000-0000-0000-00000000f004','20000000-0000-0000-0000-00000000f001','professional',true);
INSERT INTO public.payers(id,clinic_id,name,cpf) VALUES ('60000000-0000-0000-0000-00000000f001','20000000-0000-0000-0000-00000000f001','Mãe da Lia','529.982.247-25');
INSERT INTO public.patients(id,clinic_id,full_name,cpf,user_id) VALUES
  ('70000000-0000-0000-0000-00000000f001','20000000-0000-0000-0000-00000000f001','Lia','111.444.777-35','10000000-0000-0000-0000-00000000f003'),
  ('70000000-0000-0000-0000-00000000f002','20000000-0000-0000-0000-00000000f001','Sem Cpf',NULL,NULL);
INSERT INTO public.treatments(id,clinic_id,name,price,num_sessions,duration_minutes,fiscal_service_code) VALUES
  ('e0000000-0000-0000-0000-00000000f001','20000000-0000-0000-0000-00000000f001','Limpeza',100,1,30,NULL),
  ('e0000000-0000-0000-0000-00000000f002','20000000-0000-0000-0000-00000000f001','Toxina',100,1,30,'040100');
INSERT INTO public.proposals(id,clinic_id,patient_id,proposal_number,total_amount,final_amount,status) VALUES
  ('90000000-0000-0000-0000-00000000f001','20000000-0000-0000-0000-00000000f001','70000000-0000-0000-0000-00000000f001','P-F1',300,300,'accepted'),
  ('90000000-0000-0000-0000-00000000f002','20000000-0000-0000-0000-00000000f001','70000000-0000-0000-0000-00000000f001','P-F2',200,200,'accepted');
INSERT INTO public.proposal_items(proposal_id,treatment_id,quantity,unit_price,subtotal) VALUES
  ('90000000-0000-0000-0000-00000000f001','e0000000-0000-0000-0000-00000000f001',1,300,300),
  ('90000000-0000-0000-0000-00000000f002','e0000000-0000-0000-0000-00000000f001',1,100,100),
  ('90000000-0000-0000-0000-00000000f002','e0000000-0000-0000-0000-00000000f002',1,100,100);
INSERT INTO public.contracts(id,clinic_id,patient_id,proposal_id,contract_number,process_status,status,payer_id) VALUES
  ('c0000000-0000-0000-0000-00000000f001','20000000-0000-0000-0000-00000000f001','70000000-0000-0000-0000-00000000f001','90000000-0000-0000-0000-00000000f001','C-F1','confirmed','active',NULL),
  ('c0000000-0000-0000-0000-00000000f002','20000000-0000-0000-0000-00000000f001','70000000-0000-0000-0000-00000000f001','90000000-0000-0000-0000-00000000f002','C-F2','confirmed','active','60000000-0000-0000-0000-00000000f001'),
  ('c0000000-0000-0000-0000-00000000f003','20000000-0000-0000-0000-00000000f001','70000000-0000-0000-0000-00000000f002',NULL,'C-F3','confirmed','active',NULL);
INSERT INTO public.contract_payment_plans(id,clinic_id,contract_id,patient_id,total_contract_value,total_predicted_value)
  SELECT ('a0000000-0000-0000-0000-00000000f00'||n)::uuid,'20000000-0000-0000-0000-00000000f001',('c0000000-0000-0000-0000-00000000f00'||n)::uuid,
    CASE WHEN n=3 THEN '70000000-0000-0000-0000-00000000f002' ELSE '70000000-0000-0000-0000-00000000f001' END::uuid,300,300 FROM generate_series(1,3) n;
INSERT INTO public.contract_installments(id,clinic_id,contract_id,payment_plan_id,payment_method,installment_number,installments_count,due_date,amount,status,paid_at,paid_amount,paid_method) VALUES
  ('d0000000-0000-0000-0000-00000000f001','20000000-0000-0000-0000-00000000f001','c0000000-0000-0000-0000-00000000f001','a0000000-0000-0000-0000-00000000f001','pix',1,2,current_date,150,'pago',current_date,149.90,'pix'),
  ('d0000000-0000-0000-0000-00000000f002','20000000-0000-0000-0000-00000000f001','c0000000-0000-0000-0000-00000000f001','a0000000-0000-0000-0000-00000000f001','pix',2,2,current_date+30,150,'previsto',NULL,NULL,NULL),
  ('d0000000-0000-0000-0000-00000000f003','20000000-0000-0000-0000-00000000f001','c0000000-0000-0000-0000-00000000f002','a0000000-0000-0000-0000-00000000f002','pix',1,1,current_date,200,'pago',current_date,200,'pix'),
  ('d0000000-0000-0000-0000-00000000f004','20000000-0000-0000-0000-00000000f001','c0000000-0000-0000-0000-00000000f003','a0000000-0000-0000-0000-00000000f003','pix',1,1,current_date,80,'pago',current_date,80,'pix');

SET LOCAL ROLE authenticated;
SELECT pg_temp.login('10000000-0000-0000-0000-00000000f001');
SELECT pg_temp.fails($$SELECT public.fiscal_invoice_prepare('d0000000-0000-0000-0000-00000000f001','Serviços de estética')$$,'22023','not enabled: refused');
SELECT pg_temp.fails($$INSERT INTO public.clinic_fiscal_settings(clinic_id,enabled) VALUES ('20000000-0000-0000-0000-00000000f001',true)$$,'23514','cannot enable without code and ISS');
INSERT INTO public.clinic_fiscal_settings(clinic_id,enabled,environment,service_code,iss_rate) VALUES ('20000000-0000-0000-0000-00000000f001',true,'homologacao','060200',2);
SELECT pg_temp.ok((SELECT count(*) = 3 FROM public.fiscal_pending_payments('20000000-0000-0000-0000-00000000f001',current_date,current_date)), 'three paid installments without invoice');
SELECT pg_temp.ok((SELECT service_code = '060200' AND amount = 149.90 AND taker_name = 'Lia' FROM public.fiscal_pending_payments('20000000-0000-0000-0000-00000000f001',current_date,current_date) WHERE installment_id='d0000000-0000-0000-0000-00000000f001'), 'default code, paid amount and patient as taker');
SELECT pg_temp.ok((SELECT service_code IS NULL AND taker_cpf = '52998224725' FROM public.fiscal_pending_payments('20000000-0000-0000-0000-00000000f001',current_date,current_date) WHERE installment_id='d0000000-0000-0000-0000-00000000f003'), 'mixed codes ask, payer is the taker');

SELECT pg_temp.fails($$SELECT public.fiscal_invoice_prepare('d0000000-0000-0000-0000-00000000f002','Serviços de estética')$$,'22023','unpaid refused');
SELECT pg_temp.fails($$SELECT public.fiscal_invoice_prepare('d0000000-0000-0000-0000-00000000f004','Serviços de estética')$$,'22023','missing CPF refused');
SELECT pg_temp.fails($$SELECT public.fiscal_invoice_prepare('d0000000-0000-0000-0000-00000000f003','Serviços de estética')$$,'22023','mixed codes refused without choice');
CREATE TEMP TABLE nf AS SELECT public.fiscal_invoice_prepare('d0000000-0000-0000-0000-00000000f001','Serviços de estética') AS id;
SELECT pg_temp.ok((SELECT amount = 149.90 AND taker_cpf = '11144477735' AND status = 'sending' AND environment = 'homologacao' AND created_by = '10000000-0000-0000-0000-00000000f001' FROM public.fiscal_invoices WHERE id=(SELECT id FROM nf)), 'invoice reserved with database values');
SELECT pg_temp.fails($$SELECT public.fiscal_invoice_prepare('d0000000-0000-0000-0000-00000000f001','Serviços de estética')$$,'23505','second invoice for the same payment refused');
SELECT pg_temp.ok((SELECT count(*) = 2 FROM public.fiscal_pending_payments('20000000-0000-0000-0000-00000000f001',current_date,current_date)), 'invoiced payment leaves the list');
UPDATE public.fiscal_invoices SET status='issued';
SELECT pg_temp.ok((SELECT count(*) = 0 FROM public.fiscal_invoices WHERE status='issued'), 'screen cannot write invoices');
SELECT pg_temp.fails($$SELECT public.fiscal_invoice_request_cancel((SELECT id FROM nf),'Emitida com valor errado')$$,'22023','only issued invoices can be cancelled');

SELECT pg_temp.login('10000000-0000-0000-0000-00000000f002');
SELECT pg_temp.ok((SELECT count(*) = 0 FROM public.fiscal_invoices), 'other clinic sees nothing');
SELECT pg_temp.ok((SELECT count(*) = 0 FROM public.clinic_fiscal_settings), 'other clinic does not see settings');
SELECT pg_temp.fails($$SELECT * FROM public.fiscal_pending_payments('20000000-0000-0000-0000-00000000f001',current_date,current_date)$$,'42501','other clinic cannot list payments');
SELECT pg_temp.fails($$SELECT public.fiscal_invoice_prepare('d0000000-0000-0000-0000-00000000f003','Serviços de estética','060200')$$,'42501','other clinic cannot issue');
SELECT pg_temp.login('10000000-0000-0000-0000-00000000f004');
SELECT pg_temp.fails($$INSERT INTO public.clinic_fiscal_settings(clinic_id) VALUES ('20000000-0000-0000-0000-00000000f001')$$,'42501','only admin configures');

RESET ROLE;
UPDATE public.fiscal_invoices SET status='issued', number='12', issued_at=now();
SET LOCAL ROLE authenticated;
SELECT pg_temp.login('10000000-0000-0000-0000-00000000f003');
SELECT pg_temp.ok((SELECT count(*) = 0 FROM public.fiscal_invoices), 'patient does not see test invoices');
SELECT pg_temp.login('10000000-0000-0000-0000-00000000f001');
SELECT public.correct_installment_payment('d0000000-0000-0000-0000-00000000f001','Teste não prende a baixa');
UPDATE public.contract_installments SET status='pago', paid_at=current_date, paid_amount=149.90, paid_method='pix' WHERE id='d0000000-0000-0000-0000-00000000f001';
UPDATE public.clinic_fiscal_settings SET environment='producao' WHERE clinic_id='20000000-0000-0000-0000-00000000f001';
CREATE TEMP TABLE nf2 AS SELECT public.fiscal_invoice_prepare('d0000000-0000-0000-0000-00000000f001','Serviços de estética') AS id;
SELECT pg_temp.ok(true, 'test invoice does not block the real one');
RESET ROLE;
UPDATE public.fiscal_invoices SET status='issued', number='13' WHERE id=(SELECT id FROM nf2);
GRANT SELECT ON nf2 TO authenticated;
SET LOCAL ROLE authenticated;
SELECT pg_temp.fails($$SELECT public.correct_installment_payment('d0000000-0000-0000-0000-00000000f001','Baixa na parcela errada')$$,'22023','payment with real invoice cannot be undone');
SELECT pg_temp.login('10000000-0000-0000-0000-00000000f003');
SELECT pg_temp.ok((SELECT count(*) = 1 AND min(number) = '13' FROM public.fiscal_invoices), 'patient sees own real invoice');
SELECT pg_temp.fails($$SELECT public.fiscal_invoice_request_cancel((SELECT id FROM nf2),'Emitida com valor errado')$$,'42501','patient cannot cancel');
SELECT pg_temp.login('10000000-0000-0000-0000-00000000f001');
SELECT pg_temp.fails($$SELECT public.fiscal_invoice_request_cancel((SELECT id FROM nf2),'curto')$$,'22023','short reason refused');
SELECT public.fiscal_invoice_request_cancel((SELECT id FROM nf2),'Emitida com valor errado');
SELECT pg_temp.ok((SELECT status = 'cancelling' FROM public.fiscal_invoices WHERE id=(SELECT id FROM nf2)), 'cancel requested');
RESET ROLE;
UPDATE public.fiscal_invoices SET status='cancelled' WHERE id=(SELECT id FROM nf2);
SET LOCAL ROLE authenticated;
SELECT pg_temp.ok((SELECT count(*) = 1 FROM public.fiscal_pending_payments('20000000-0000-0000-0000-00000000f001',current_date,current_date) WHERE installment_id='d0000000-0000-0000-0000-00000000f001'), 'cancelled invoice returns payment to the list');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.ok((SELECT count(*) = 0 FROM public.fiscal_invoices), 'anon sees nothing');
ROLLBACK;
