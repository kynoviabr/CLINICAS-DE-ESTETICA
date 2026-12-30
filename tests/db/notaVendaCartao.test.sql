-- Venda no cartão parcelada: uma nota com o total; Pix parcelado: uma por pagamento.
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
CREATE FUNCTION pg_temp.inst(m int, n int) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.contract_installments WHERE payment_method_id = ('b0000000-0000-0000-0000-0000000ca00'||m)::uuid AND installment_number = n $$;
CREATE FUNCTION pg_temp.pend() RETURNS TABLE (id uuid, amount numeric, card int) LANGUAGE sql AS $$
  SELECT installment_id, amount, card_installments FROM public.fiscal_pending_payments('20000000-0000-0000-0000-0000000ca001', current_date - 5, current_date) $$;

INSERT INTO auth.users(id,email) VALUES ('10000000-0000-0000-0000-0000000ca001','adm@vc.test');
INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000ca001','VC','vc-clinica');
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES ('10000000-0000-0000-0000-0000000ca001','20000000-0000-0000-0000-0000000ca001','admin',true);
INSERT INTO public.patients(id,clinic_id,full_name,cpf) VALUES ('70000000-0000-0000-0000-0000000ca001','20000000-0000-0000-0000-0000000ca001','Nina','111.444.777-35');
INSERT INTO public.contracts(id,clinic_id,patient_id,contract_number,process_status,status) VALUES
  ('c0000000-0000-0000-0000-0000000ca001','20000000-0000-0000-0000-0000000ca001','70000000-0000-0000-0000-0000000ca001','C-VC','confirmed','active');
INSERT INTO public.contract_payment_plans(id,clinic_id,contract_id,patient_id,total_contract_value,total_predicted_value) VALUES
  ('a0000000-0000-0000-0000-0000000ca001','20000000-0000-0000-0000-0000000ca001','c0000000-0000-0000-0000-0000000ca001','70000000-0000-0000-0000-0000000ca001',600,600);
INSERT INTO public.contract_payment_methods(id,clinic_id,contract_id,payment_plan_id,payment_method,amount,installments_count,installment_value)
SELECT ('b0000000-0000-0000-0000-0000000ca00'||m)::uuid,'20000000-0000-0000-0000-0000000ca001','c0000000-0000-0000-0000-0000000ca001','a0000000-0000-0000-0000-0000000ca001',
  CASE WHEN m=3 THEN 'boleto' ELSE 'credit' END,300,3,100 FROM generate_series(1,3) m;
INSERT INTO public.contract_installments(clinic_id,contract_id,payment_plan_id,payment_method_id,payment_method,installment_number,installments_count,due_date,amount,status)
SELECT '20000000-0000-0000-0000-0000000ca001','c0000000-0000-0000-0000-0000000ca001','a0000000-0000-0000-0000-0000000ca001',('b0000000-0000-0000-0000-0000000ca00'||m)::uuid,
  CASE WHEN m=3 THEN 'boleto' ELSE 'credit' END,n,3,current_date+30*(n-1),100,'previsto' FROM generate_series(1,3) m, generate_series(1,3) n;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"role":"authenticated"}',true), set_config('request.jwt.claim.sub','10000000-0000-0000-0000-0000000ca001',true);
INSERT INTO public.clinic_fiscal_settings(clinic_id,enabled,environment,service_code,iss_rate) VALUES ('20000000-0000-0000-0000-0000000ca001',true,'homologacao','060201',2.01);

-- Sem maquininha cadastrada: quita as 3, sem recebível, e o caixa enxerga (texto não começa com "Cartão (").
SELECT public.register_card_sale(pg_temp.inst(1,1), NULL, 'credit', 3, current_date - 1);
SELECT pg_temp.ok((SELECT count(*) = 3 AND count(DISTINCT card_sale_id) = 1 AND bool_and(notes NOT LIKE 'Cartão (%') FROM public.contract_installments WHERE status='pago'), 'no terminal: whole sale paid and linked');
SELECT pg_temp.ok((SELECT count(*) = 0 FROM public.card_receivables), 'no terminal: no receivable');
SELECT pg_temp.ok((SELECT count(*) = 1 AND sum(amount) = 300 AND min(card) = 3 AND bool_and(id = pg_temp.inst(1,1)) FROM pg_temp.pend()), 'one pending payment with the total');

-- Com maquininha: outra venda no mesmo contrato e no mesmo dia não se mistura.
INSERT INTO public.payment_terminals(id,clinic_id,name,credit_mode,advance_days,credit_2_6_fee) VALUES ('f0000000-0000-0000-0000-0000000ca001','20000000-0000-0000-0000-0000000ca001','Stone','advance',1,5);
SELECT pg_temp.fails($$SELECT public.register_card_sale(pg_temp.inst(2,1), NULL, 'credit', 3, current_date - 1)$$,'22023','with terminals, one must be chosen');
SELECT public.register_card_sale(pg_temp.inst(2,1), 'f0000000-0000-0000-0000-0000000ca001', 'credit', 3, current_date - 1);
SELECT pg_temp.ok((SELECT count(*) = 2 AND sum(amount) = 600 FROM pg_temp.pend()), 'two sales, two payments');

-- Boleto: cada pagamento é uma nota.
UPDATE public.contract_installments SET status='pago', paid_at=current_date, paid_amount=100, paid_method='boleto' WHERE id IN (pg_temp.inst(3,1), pg_temp.inst(3,2));
SELECT pg_temp.ok((SELECT count(*) = 2 AND bool_and(amount = 100) FROM pg_temp.pend() WHERE card IS NULL), 'boleto: one per payment');

-- Pedir pela 3ª parcela emite a venda inteira, uma vez só, sem descontar a taxa.
CREATE TEMP TABLE nf AS SELECT public.fiscal_invoice_prepare(pg_temp.inst(2,3),'Serviços de estética') AS id;
SELECT pg_temp.ok((SELECT amount = 300 AND installment_id = pg_temp.inst(2,1) AND competence = current_date - 1 FROM public.fiscal_invoices WHERE id=(SELECT id FROM nf)), 'invoice for the gross total, on the first installment');
SELECT pg_temp.fails(format('SELECT public.fiscal_invoice_prepare(%L,%L)', pg_temp.inst(2,n),'Serviços de estética'),'23505','no second invoice through installment '||n) FROM generate_series(1,3) n;
SELECT pg_temp.ok((SELECT count(*) = 3 FROM pg_temp.pend()), 'whole sale leaves the list');

-- Nota de verdade prende todas as parcelas da venda; cancelada, a venda volta inteira para a lista.
RESET ROLE;
UPDATE public.fiscal_invoices SET status='issued', provider_environment='producao';
SET LOCAL ROLE authenticated;
SELECT pg_temp.fails($$SELECT public.correct_installment_payment(pg_temp.inst(2,2),'Baixa errada')$$,'22023','sale with real invoice cannot be undone');
RESET ROLE;
UPDATE public.fiscal_invoices SET status='cancelled', provider_environment='homologacao';
SET LOCAL ROLE authenticated;
SELECT pg_temp.ok((SELECT count(*) = 1 AND sum(amount) = 300 FROM pg_temp.pend() WHERE id = pg_temp.inst(2,1)), 'cancelled: the whole sale is back');

-- Corrigir uma parcela desfaz a venda e o recebível; a outra venda fica intacta.
SELECT public.correct_installment_payment(pg_temp.inst(2,2),'Baixa errada');
SELECT pg_temp.ok((SELECT count(*) = 3 AND bool_and(card_sale_id IS NULL AND notes IS NULL) FROM public.contract_installments WHERE payment_method_id='b0000000-0000-0000-0000-0000000ca002' AND status='previsto'), 'whole sale reopened');
SELECT pg_temp.ok((SELECT count(*) = 1 AND bool_and(status = 'cancelled' AND fee_amount = 0) FROM public.card_receivables), 'mistaken receivable cancelled without fee');
SELECT pg_temp.ok((SELECT count(*) = 3 FROM public.installment_payment_log WHERE action='corrected'), 'correction logged for each installment');
SELECT pg_temp.ok((SELECT count(*) = 3 FROM public.contract_installments WHERE payment_method_id='b0000000-0000-0000-0000-0000000ca001' AND status='pago'), 'other sale untouched');

-- Dinheiro que já caiu só sai por estorno.
SELECT public.register_card_sale(pg_temp.inst(2,1), 'f0000000-0000-0000-0000-0000000ca001', 'credit', 3, current_date - 1);
SELECT public.mark_card_receivable_received((SELECT id FROM public.card_receivables WHERE status='expected'), current_date);
SELECT pg_temp.fails($$SELECT public.correct_installment_payment(pg_temp.inst(2,1),'Baixa errada')$$,'22023','received sale needs a reversal');
ROLLBACK;
