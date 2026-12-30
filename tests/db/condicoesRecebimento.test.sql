-- Condições de recebimento: Pix, parcela a parcela, bandeira, vigência e acesso.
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
CREATE FUNCTION pg_temp.inst(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('d0000000-0000-0000-0000-0000000cb00'||n)::uuid $$;

INSERT INTO auth.users(id,email) VALUES ('10000000-0000-0000-0000-0000000cb001','adm@cr.test'),('10000000-0000-0000-0000-0000000cb002','outra@cr.test');
INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000cb001','CR','cr-clinica'),('20000000-0000-0000-0000-0000000cb002','Outra','cr-outra');
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
  ('10000000-0000-0000-0000-0000000cb001','20000000-0000-0000-0000-0000000cb001','admin',true),
  ('10000000-0000-0000-0000-0000000cb002','20000000-0000-0000-0000-0000000cb002','admin',true);
INSERT INTO public.patients(id,clinic_id,full_name,cpf) VALUES ('70000000-0000-0000-0000-0000000cb001','20000000-0000-0000-0000-0000000cb001','Ana','111.444.777-35');
INSERT INTO public.contracts(id,clinic_id,patient_id,contract_number,process_status,status) VALUES
  ('c0000000-0000-0000-0000-0000000cb001','20000000-0000-0000-0000-0000000cb001','70000000-0000-0000-0000-0000000cb001','C-CR','confirmed','active');
INSERT INTO public.contract_payment_plans(id,clinic_id,contract_id,patient_id,total_contract_value,total_predicted_value) VALUES
  ('a0000000-0000-0000-0000-0000000cb001','20000000-0000-0000-0000-0000000cb001','c0000000-0000-0000-0000-0000000cb001','70000000-0000-0000-0000-0000000cb001',800,800);
INSERT INTO public.contract_installments(id,clinic_id,contract_id,payment_plan_id,payment_method,installment_number,installments_count,due_date,amount,status)
SELECT pg_temp.inst(n),'20000000-0000-0000-0000-0000000cb001','c0000000-0000-0000-0000-0000000cb001','a0000000-0000-0000-0000-0000000cb001','pix',1,1,current_date,100,'previsto' FROM generate_series(1,8) n;

SET LOCAL ROLE authenticated;
SELECT pg_temp.login('10000000-0000-0000-0000-0000000cb001');
CREATE TEMP TABLE acc AS SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb001',NULL,'{"kind":"account","name":"Banco da clínica"}','[{"brand":"all","pix_fee":1,"debit_fee":9,"credit_fees":[9]}]') AS id;
SELECT pg_temp.ok((SELECT debit_fee IS NULL AND credit_fees IS NULL AND pix_fee = 1 FROM public.payment_terminal_rates WHERE terminal_id=(SELECT id FROM acc)), 'account only takes Pix');
CREATE TEMP TABLE maq AS SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb001',NULL,
  jsonb_build_object('name','Maq','pix_days',1,'deposit_account_id',(SELECT id FROM acc)),
  '[{"brand":"all","pix_fee":0.5,"debit_fee":1.5,"credit_fees":[3,4,5]},{"brand":"elo","debit_fee":2,"credit_fees":[6,7,8]}]', current_date - 10) AS id;
SELECT pg_temp.fails($$SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb001',NULL,'{"name":"Vazia"}','[{"brand":"all"}]')$$,'22023','no fee at all refused');
SELECT pg_temp.fails($$SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb001',NULL,'{"name":"Sem taxa"}')$$,'22023','new terminal needs fees');
SELECT pg_temp.fails($$SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb001',NULL,'{"name":"Taxa alta"}','[{"brand":"all","debit_fee":101}]')$$,'23514','fee above 100 refused');

-- Pix direto na conta: cai na hora, com taxa.
SELECT public.register_pix_payment(pg_temp.inst(1),(SELECT id FROM acc),90,current_date);
SELECT pg_temp.ok((SELECT gross = 90 AND fee_amount = 0.90 AND net = 89.10 AND status = 'received' AND auto_received AND deposit_account_id = (SELECT id FROM acc) FROM public.card_receivables), 'direct Pix received at once with fee');
SELECT pg_temp.ok((SELECT status = 'pago' AND paid_amount = 90 AND paid_method = 'pix' FROM public.contract_installments WHERE id=pg_temp.inst(1)), 'installment paid with the real amount');
-- Pix na maquininha: cai em D+1 na conta ligada.
SELECT public.register_pix_payment(pg_temp.inst(2),(SELECT id FROM maq),100,current_date);
SELECT pg_temp.ok((SELECT fee_amount = 0.50 AND status = 'expected' AND expected_date = current_date + 1 AND deposit_account_id = (SELECT id FROM acc) FROM public.card_receivables WHERE terminal_id=(SELECT id FROM maq)), 'terminal Pix expected next day');
SELECT pg_temp.fails($$SELECT public.register_pix_payment(pg_temp.inst(2),(SELECT id FROM maq),100,current_date)$$,'22023','already paid refused');
SELECT pg_temp.fails($$SELECT public.register_pix_payment(pg_temp.inst(3),(SELECT id FROM maq),0,current_date)$$,'22023','zero refused');
SELECT public.correct_installment_payment(pg_temp.inst(1),'Pix lançado errado');
SELECT pg_temp.ok((SELECT status = 'cancelled' AND fee_amount = 0 AND received_at IS NULL FROM public.card_receivables WHERE terminal_id=(SELECT id FROM acc)), 'mistaken direct Pix can be undone');

-- Bandeira e parcelas.
SELECT pg_temp.fails($$SELECT public.register_card_sale(pg_temp.inst(3),(SELECT id FROM maq),'credit',2,current_date)$$,'22023','brand required when it changes the fee');
SELECT pg_temp.fails($$SELECT public.register_card_sale(pg_temp.inst(3),(SELECT id FROM maq),'credit',4,current_date,'visa')$$,'22023','more installments than the table refused');
SELECT pg_temp.fails($$SELECT public.register_card_sale(pg_temp.inst(3),(SELECT id FROM acc),'debit',1,current_date)$$,'22023','account does not take cards');
SELECT public.register_card_sale(pg_temp.inst(3),(SELECT id FROM maq),'credit',2,current_date,'visa');
SELECT public.register_card_sale(pg_temp.inst(4),(SELECT id FROM maq),'credit',2,current_date,'elo');
SELECT pg_temp.ok((SELECT array_agg(fee_percent ORDER BY fee_percent) = ARRAY[4,7]::numeric[] FROM public.card_receivables WHERE card_type='credit'), 'visa uses the general fee, elo its own');

-- Taxa nova vale da data em diante; venda antiga e já registrada não mudam.
SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb001',(SELECT id FROM maq),'{"name":"Maq"}','[{"brand":"all","pix_fee":0,"debit_fee":1,"credit_fees":[2,2,2]}]',current_date);
SELECT public.register_card_sale(pg_temp.inst(5),(SELECT id FROM maq),'debit',1,current_date);
SELECT public.register_card_sale(pg_temp.inst(6),(SELECT id FROM maq),'debit',1,current_date - 1,'visa');
SELECT public.register_card_sale(pg_temp.inst(7),(SELECT id FROM maq),'debit',1,current_date - 40,'visa');
SELECT pg_temp.ok((SELECT array_agg(fee_percent ORDER BY sale_date) = ARRAY[1.5,1.5,1]::numeric[] FROM public.card_receivables WHERE card_type='debit'), 'fee of the sale date; before the first table uses the first');
SELECT pg_temp.ok((SELECT count(*) = 2 FROM public.card_receivables WHERE card_type='credit' AND fee_percent IN (4,7)), 'registered sales keep their fee');
SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb001',(SELECT id FROM maq),'{"name":"Maq nova"}');
SELECT pg_temp.ok((SELECT count(DISTINCT valid_from) = 2 FROM public.payment_terminal_rates WHERE terminal_id=(SELECT id FROM maq)), 'renaming keeps the fee history');

-- Pix não aparece como venda no cartão na lista de notas.
INSERT INTO public.clinic_fiscal_settings(clinic_id,enabled,environment,service_code,iss_rate) VALUES ('20000000-0000-0000-0000-0000000cb001',true,'homologacao','060201',2.01);
SELECT pg_temp.ok((SELECT card_installments IS NULL AND amount = 100 FROM public.fiscal_pending_payments('20000000-0000-0000-0000-0000000cb001',current_date-60,current_date) WHERE installment_id=pg_temp.inst(2)), 'Pix is a plain payment for the invoice');

-- Acesso.
UPDATE public.payment_terminal_rates SET debit_fee = 0;
SELECT pg_temp.ok((SELECT count(*) = 0 FROM public.payment_terminal_rates WHERE debit_fee = 0), 'screen cannot rewrite fees');
SELECT pg_temp.login('10000000-0000-0000-0000-0000000cb002');
SELECT pg_temp.ok((SELECT count(*) = 0 FROM public.payment_terminal_rates), 'other clinic sees no fees');
SELECT pg_temp.fails($$SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb001',NULL,'{"name":"Invasora"}','[{"brand":"all","debit_fee":1}]')$$,'42501','other clinic cannot create');
SELECT pg_temp.fails($$SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb002',(SELECT id FROM maq),'{"name":"Roubada"}')$$,'42501','other clinic cannot take over');
SELECT pg_temp.fails($$SELECT public.save_payment_terminal('20000000-0000-0000-0000-0000000cb002',NULL,jsonb_build_object('name','X1','deposit_account_id',(SELECT id FROM acc)),'[{"brand":"all","debit_fee":1}]')$$,'22023','account from another clinic refused');
SELECT pg_temp.fails($$SELECT public.register_pix_payment(pg_temp.inst(8),(SELECT id FROM maq),100,current_date)$$,'42501','other clinic cannot register');
ROLLBACK;
