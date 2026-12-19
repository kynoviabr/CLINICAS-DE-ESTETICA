\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;
CREATE FUNCTION pg_temp.expect_error(sql text, code text, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE sql; RAISE EXCEPTION 'ASSERT: % (no error)', msg;
  EXCEPTION WHEN OTHERS THEN IF SQLSTATE <> code THEN RAISE EXCEPTION 'ASSERT: % (got % %)', msg, SQLSTATE, SQLERRM; END IF; END;
  RAISE NOTICE 'PASS: %', msg;
END $$;

-- Clínica A (usuário recepção) e clínica B (outro tenant)
INSERT INTO auth.users(id,email) VALUES ('10000000-0000-0000-0000-0000000000a9','r@saldo.test'),('10000000-0000-0000-0000-0000000000b9','o@saldo.test');
INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000a9','Saldo A','saldo-a'),('20000000-0000-0000-0000-0000000000b9','Saldo B','saldo-b');
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
  ('10000000-0000-0000-0000-0000000000a9','20000000-0000-0000-0000-0000000000a9','receptionist',true),
  ('10000000-0000-0000-0000-0000000000b9','20000000-0000-0000-0000-0000000000b9','receptionist',true);
INSERT INTO public.patients(id,clinic_id,full_name,date_of_birth) VALUES
  ('70000000-0000-0000-0000-0000000000a9','20000000-0000-0000-0000-0000000000a9','Paula Saldo','1990-01-01'),
  ('70000000-0000-0000-0000-0000000000a8','20000000-0000-0000-0000-0000000000a9','Outra Paciente','1991-01-01');
INSERT INTO public.treatments(id,clinic_id,name,price,num_sessions,duration_minutes) VALUES
  ('e0000000-0000-0000-0000-0000000000a9','20000000-0000-0000-0000-0000000000a9','Laser',1000,4,30);
INSERT INTO public.proposals(id,clinic_id,patient_id,proposal_number,total_amount,final_amount,status) VALUES
  ('90000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-0000000000a9','70000000-0000-0000-0000-0000000000a9','P-S1',1000,1000,'accepted'),
  ('90000000-0000-0000-0000-0000000000a2','20000000-0000-0000-0000-0000000000a9','70000000-0000-0000-0000-0000000000a9','P-S2',1000,1000,'accepted');
INSERT INTO public.proposal_items(proposal_id,treatment_id,quantity,unit_price,subtotal) VALUES
  ('90000000-0000-0000-0000-0000000000a1','e0000000-0000-0000-0000-0000000000a9',1,1000,1000),
  ('90000000-0000-0000-0000-0000000000a2','e0000000-0000-0000-0000-0000000000a9',1,1000,1000);

SELECT pg_temp.assert_true((SELECT sessions_per_unit = 4 FROM public.proposal_items WHERE proposal_id='90000000-0000-0000-0000-0000000000a1'), 'sessions frozen at sale time (4)');
UPDATE public.treatments SET num_sessions = 10 WHERE id='e0000000-0000-0000-0000-0000000000a9';
SELECT pg_temp.assert_true((SELECT sessions_per_unit = 4 FROM public.proposal_items WHERE proposal_id='90000000-0000-0000-0000-0000000000a1'), 'frozen sessions unchanged after treatment edit');

INSERT INTO public.contracts(id,clinic_id,patient_id,proposal_id,contract_number,template_snapshot_html,process_status,status,created_at) VALUES
  ('c0000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-0000000000a9','70000000-0000-0000-0000-0000000000a9','90000000-0000-0000-0000-0000000000a1','C-S1','<p>x</p>','confirmed','active',now()-interval '20 day'),
  ('c0000000-0000-0000-0000-0000000000a2','20000000-0000-0000-0000-0000000000a9','70000000-0000-0000-0000-0000000000a9','90000000-0000-0000-0000-0000000000a2','C-S2','<p>x</p>','confirmed','active',now()-interval '10 day');

-- 5 sessões: as 4 primeiras fecham o contrato mais antigo; a 5ª vai para o segundo.
INSERT INTO public.session_records(clinic_id,patient_id,treatment_id,performed_at,session_number,total_sessions)
SELECT '20000000-0000-0000-0000-0000000000a9','70000000-0000-0000-0000-0000000000a9','e0000000-0000-0000-0000-0000000000a9', now()-interval '1 day'*(6-g), g, 4 FROM generate_series(1,5) g;
SELECT pg_temp.assert_true((SELECT count(*) = 4 FROM public.session_records WHERE contract_id='c0000000-0000-0000-0000-0000000000a1'), 'first 4 sessions go to the oldest contract');
SELECT pg_temp.assert_true((SELECT count(*) = 1 FROM public.session_records WHERE contract_id='c0000000-0000-0000-0000-0000000000a2'), '5th session goes to the second contract');

-- Contrato de outra paciente não aceita
SELECT pg_temp.expect_error($$INSERT INTO public.session_records(clinic_id,patient_id,treatment_id,contract_id,performed_at,session_number,total_sessions)
  VALUES ('20000000-0000-0000-0000-0000000000a9','70000000-0000-0000-0000-0000000000a8','e0000000-0000-0000-0000-0000000000a9','c0000000-0000-0000-0000-0000000000a1',now(),1,4)$$,'22023','contract of another patient refused');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-0000000000a9',true);
SELECT pg_temp.assert_true((SELECT (b->>'contracted')::int = 4 AND (b->>'used')::int = 4 AND (b->>'balance')::int = 0 FROM (SELECT public.contract_balances('c0000000-0000-0000-0000-0000000000a1') b) x), 'contract 1 balance 0');
SELECT pg_temp.assert_true((SELECT (b->>'contracted')::int = 4 AND (b->>'used')::int = 1 AND (b->>'balance')::int = 3 FROM (SELECT public.contract_balances('c0000000-0000-0000-0000-0000000000a2') b) x), 'contract 2 balance 3');
SELECT pg_temp.assert_true((SELECT contracted = 8 AND performed = 5 AND balance = 3 FROM public.session_balances('20000000-0000-0000-0000-0000000000a9') WHERE patient_id='70000000-0000-0000-0000-0000000000a9'), 'clinic balance: 8 contracted, 5 done, 3 left');
-- outro tenant
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-0000000000b9',true);
SELECT pg_temp.expect_error($$SELECT public.contract_balances('c0000000-0000-0000-0000-0000000000a1')$$,'42501','other tenant refused (contract)');
SELECT pg_temp.expect_error($$SELECT * FROM public.session_balances('20000000-0000-0000-0000-0000000000a9')$$,'42501','other tenant refused (clinic)');
-- anônimo
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.expect_error($$SELECT public.contract_balances('c0000000-0000-0000-0000-0000000000a1')$$,'42501','anon has no execute (contract)');
SELECT pg_temp.expect_error($$SELECT * FROM public.session_balances('20000000-0000-0000-0000-0000000000a9')$$,'42501','anon has no execute (clinic)');
RESET ROLE;
ROLLBACK;
