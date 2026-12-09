\set ON_ERROR_STOP on
BEGIN;

CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;
CREATE TEMP TABLE t_tok(kind text, token text);
GRANT ALL ON t_tok TO PUBLIC;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000e1','AD Clinica','ad-clinica');
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES ('10000000-0000-0000-0000-0000000000e1','ad-admin@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES ('10000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','admin',true);
INSERT INTO public.patients(id,clinic_id,full_name,date_of_birth,cpf,phone) VALUES
('70000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','Elisa  Moura','1988-03-10',NULL,'(13) 99658-8258'),
('70000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','Fabio Lins',NULL,'123.456.789-09',NULL);
INSERT INTO public.treatments(id,clinic_id,name,price) VALUES ('80000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','Peeling',300);
INSERT INTO public.proposals(id,clinic_id,patient_id,proposal_number,total_amount,final_amount,status,valid_until) VALUES
('90000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','70000000-0000-0000-0000-0000000000e1','P-E1',300,300,'sent',current_date+5),
('90000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','70000000-0000-0000-0000-0000000000e2','P-E2',300,300,'sent',current_date-3);
INSERT INTO public.proposal_items(proposal_id,treatment_id,quantity,unit_price,subtotal) VALUES ('90000000-0000-0000-0000-0000000000e1','80000000-0000-0000-0000-0000000000e1',1,300,300);
INSERT INTO public.leads(id,clinic_id,full_name,proposal_id,kanban_stage) VALUES ('b0000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','Elisa','90000000-0000-0000-0000-0000000000e1','proposal_sent');
INSERT INTO public.contracts(id,clinic_id,patient_id,contract_number,template_snapshot_html,process_status) VALUES
('c0000000-0000-0000-0000-0000000000e1','20000000-0000-0000-0000-0000000000e1','70000000-0000-0000-0000-0000000000e1','C-E1','<p>Contrato da Elisa</p>','pending_upload'),
('c0000000-0000-0000-0000-0000000000e2','20000000-0000-0000-0000-0000000000e1','70000000-0000-0000-0000-0000000000e2','C-E2',NULL,'pending_upload');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000e1';
INSERT INTO t_tok SELECT 'p1', public.create_proposal_link('90000000-0000-0000-0000-0000000000e1') ->> 'token';
INSERT INTO t_tok SELECT 'p2', public.create_proposal_link('90000000-0000-0000-0000-0000000000e2') ->> 'token';
INSERT INTO t_tok SELECT 'c1', public.create_contract_link('c0000000-0000-0000-0000-0000000000e1') ->> 'token';
DO $$ BEGIN
  PERFORM public.create_contract_link('c0000000-0000-0000-0000-0000000000e2');
  RAISE EXCEPTION 'ASSERT: contract without document';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: contract needs document';
END $$;

SET LOCAL ROLE anon;
RESET request.jwt.claim.sub;
SELECT pg_temp.assert_true((SELECT public.get_public_proposal((SELECT token FROM t_tok WHERE kind='p1')) ->> 'identity_check' = 'whatsapp'), 'asks whatsapp');
SELECT pg_temp.assert_true((SELECT (public.get_public_proposal((SELECT token FROM t_tok WHERE kind='p1')) ->> 'can_accept')::boolean), 'can accept');
SELECT pg_temp.assert_true((SELECT public.get_public_proposal((SELECT token FROM t_tok WHERE kind='p2')) ->> 'identity_check' = 'none'), 'no phone: no confirmation');
SELECT pg_temp.assert_true((SELECT NOT (public.get_public_proposal((SELECT token FROM t_tok WHERE kind='p2')) ->> 'can_accept')::boolean), 'expired proposal cannot be accepted');
SELECT pg_temp.assert_true((SELECT public.accept_public_proposal((SELECT token FROM t_tok WHERE kind='p1'), 'Elisa Moura', '(11) 99999-0000') ->> 'reason' = 'identity'), 'wrong whatsapp refused');
SELECT pg_temp.assert_true((SELECT public.accept_public_proposal((SELECT token FROM t_tok WHERE kind='p1'), 'Outra Pessoa', '13996588258') ->> 'reason' = 'identity'), 'wrong name refused');
SELECT pg_temp.assert_true((SELECT (public.accept_public_proposal((SELECT token FROM t_tok WHERE kind='p1'), ' elisa moura ', '+55 13 9658-8258') ->> 'ok')::boolean), 'accepted with whatsapp (+55, without the 9, spaces ignored)');
SELECT pg_temp.assert_true((SELECT public.accept_public_proposal((SELECT token FROM t_tok WHERE kind='p1'), 'Elisa Moura', '13996588258') ->> 'reason' = 'already_accepted'), 'accept only once');
SELECT pg_temp.assert_true((SELECT public.get_public_proposal((SELECT token FROM t_tok WHERE kind='p1')) -> 'acceptance' ->> 'signer_name' = 'elisa moura'), 'page shows acceptance');
SELECT pg_temp.assert_true((SELECT public.accept_public_proposal((SELECT token FROM t_tok WHERE kind='p2'), 'Fabio Lins', '123') ->> 'reason' = 'not_acceptable'), 'expired proposal refused');

SELECT pg_temp.assert_true((SELECT public.get_public_contract((SELECT token FROM t_tok WHERE kind='c1')) ->> 'html' = '<p>Contrato da Elisa</p>'), 'contract html');
SELECT pg_temp.assert_true((SELECT public.sign_public_contract((SELECT token FROM t_tok WHERE kind='c1'), 'Elisa Moura', '13996588258', '111.111.111-11') ->> 'reason' = 'cpf_invalid'), 'invalid cpf refused');
SELECT pg_temp.assert_true((SELECT public.sign_public_contract((SELECT token FROM t_tok WHERE kind='c1'), 'Elisa Moura', '13996588258', '123.456.789-09') ->> 'reason' = 'cpf_taken'), 'cpf of another patient refused');
SELECT pg_temp.assert_true((SELECT public.sign_public_contract((SELECT token FROM t_tok WHERE kind='c1'), 'Elisa Moura', '13900000000', '529.982.247-25') ->> 'reason' = 'identity'), 'contract: wrong whatsapp refused');
SELECT pg_temp.assert_true((SELECT (public.sign_public_contract((SELECT token FROM t_tok WHERE kind='c1'), 'Elisa Moura', '(13) 99658-8258', '529.982.247-25') ->> 'ok')::boolean), 'contract signed with whatsapp + cpf');
SELECT pg_temp.assert_true((SELECT public.sign_public_contract((SELECT token FROM t_tok WHERE kind='c1'), 'Elisa Moura', '13996588258', '529.982.247-25') ->> 'reason' = 'already_signed'), 'sign only once');
DO $$ BEGIN
  PERFORM 1 FROM public.contract_signatures;
  IF FOUND THEN RAISE EXCEPTION 'ASSERT: anon reads signatures'; END IF;
  RAISE NOTICE 'PASS: anon reads no signatures';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: anon reads no signatures';
END $$;

RESET ROLE;
SELECT pg_temp.assert_true((SELECT cpf = '52998224725' FROM public.patients WHERE id='70000000-0000-0000-0000-0000000000e1'), 'cpf typed on contract saved to patient');
SELECT pg_temp.assert_true((SELECT verified_by = 'whatsapp_cpf:8258' FROM public.contract_signatures WHERE contract_id='c0000000-0000-0000-0000-0000000000e1'), 'signature records whatsapp final + cpf');
SELECT pg_temp.assert_true((SELECT verified_by = 'whatsapp:8258' FROM public.proposal_acceptances WHERE proposal_id='90000000-0000-0000-0000-0000000000e1'), 'acceptance records whatsapp final');
SELECT pg_temp.assert_true((SELECT status = 'accepted' FROM public.proposals WHERE id='90000000-0000-0000-0000-0000000000e1'), 'proposal accepted');
SELECT pg_temp.assert_true((SELECT kanban_stage = 'closed_won' FROM public.leads WHERE id='b0000000-0000-0000-0000-0000000000e1'), 'lead closed won');
SELECT pg_temp.assert_true((SELECT length(document_hash) = 64 AND snapshot ->> 'proposal_number' = 'P-E1' FROM public.proposal_acceptances), 'acceptance evidence');
SELECT pg_temp.assert_true((SELECT process_status = 'pending_confirmation' AND signed_at IS NOT NULL AND document_hash = encode(sha256(convert_to('<p>Contrato da Elisa</p>','UTF8')),'hex') FROM public.contracts WHERE id='c0000000-0000-0000-0000-0000000000e1'), 'contract ready to activate, hash recorded');
SELECT pg_temp.assert_true((SELECT count(*) = 2 FROM public.notifications WHERE user_id='10000000-0000-0000-0000-0000000000e1'), 'staff notified twice');
SELECT pg_temp.assert_true((SELECT failed_attempts = 2 FROM public.proposal_links WHERE proposal_id='90000000-0000-0000-0000-0000000000e1'), 'failed attempts counted');

ROLLBACK;
