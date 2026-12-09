\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;
CREATE TEMP TABLE t_id(kind text, id uuid);
GRANT ALL ON t_id TO PUBLIC;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000c1','PR Clinica','pr-clinica'),('20000000-0000-0000-0000-0000000000c2','PR Outra','pr-outra');
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('10000000-0000-0000-0000-0000000000c1','pr-admin@test',now(),'{"full_name":"Dra. Paula"}'),
('10000000-0000-0000-0000-0000000000c2','pr-prof@test',now(),NULL),
('10000000-0000-0000-0000-0000000000c3','pr-recep@test',now(),NULL),
('10000000-0000-0000-0000-0000000000c4','pr-vendas@test',now(),NULL),
('10000000-0000-0000-0000-0000000000c5','pr-outra@test',now(),NULL);
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','admin',true),
('10000000-0000-0000-0000-0000000000c2','20000000-0000-0000-0000-0000000000c1','professional',true),
('10000000-0000-0000-0000-0000000000c3','20000000-0000-0000-0000-0000000000c1','receptionist',true),
('10000000-0000-0000-0000-0000000000c4','20000000-0000-0000-0000-0000000000c1','sales',true),
('10000000-0000-0000-0000-0000000000c5','20000000-0000-0000-0000-0000000000c2','admin',true);
INSERT INTO public.patients(id,clinic_id,full_name,notes) VALUES
('70000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','Paciente Um',
 '<!--PATIENT_NOTES_V1-->[{"id":"n1","date":"2026-01-02T10:00:00Z","author_name":"Ana","author_role":"admin","text":"Nota V1"},{"id":"n2","date":"x","author_name":"","author_role":"","text":"Outra"}]'),
('70000000-0000-0000-0000-0000000000c2','20000000-0000-0000-0000-0000000000c1','Paciente Dois','Texto antigo simples');
INSERT INTO public.patient_anamneses(anamnese_number,clinic_id,patient_id,form_data,filled_at,source_type,status)
VALUES ('A1','20000000-0000-0000-0000-0000000000c1','70000000-0000-0000-0000-0000000000c1',
 '{"allergies":{"has_allergies":true,"allergies_list":"dipirona"},"health_history":{"is_pregnant":false},"medications":{"takes_medication":true,"medications_list":"isotretinoína"}}',
 now() - interval '7 days','form','completed');

-- Importação das notas antigas (idempotente)
SELECT private.import_patient_notes();
SELECT private.import_patient_notes();
SELECT pg_temp.assert_true((SELECT count(*) = 3 FROM public.clinical_notes WHERE imported), 'old notes imported once');
SELECT pg_temp.assert_true((SELECT author_name = 'Ana' AND created_at = '2026-01-02T10:00:00Z' FROM public.clinical_notes WHERE import_key = 'n1'), 'V1 note keeps author and date');
SELECT pg_temp.assert_true((SELECT body = 'Texto antigo simples' FROM public.clinical_notes WHERE patient_id = '70000000-0000-0000-0000-0000000000c2'), 'plain note imported');

INSERT INTO public.appointments(id,clinic_id,patient_id,start_time,end_time,appointment_type,duration_minutes)
VALUES ('80000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','70000000-0000-0000-0000-0000000000c2',now(),now()+interval '1 hour','procedure',60);

-- Admin anota com produto e lote
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c1';
INSERT INTO t_id SELECT 'n1', public.clinical_note_add('70000000-0000-0000-0000-0000000000c1', 'Aplicação glabela',
  '[{"product":"Botox","brand":"Allergan","lot":"AB123","expiry":"06/2027","quantity":20,"unit":"U","area":"glabela"}]'::jsonb);
SELECT pg_temp.assert_true((SELECT author_name = 'Dra. Paula' FROM public.clinical_notes WHERE id = (SELECT id FROM t_id WHERE kind='n1')), 'admin note saved with author');
SELECT pg_temp.assert_true((SELECT count(*) = 1 FROM public.product_lots WHERE lot = 'AB123' AND expiry = '06/2027'), 'lot remembered');
-- Atendimento de outra paciente recusado
DO $$ BEGIN
  PERFORM public.clinical_note_add('70000000-0000-0000-0000-0000000000c1', 'x', '[]', '80000000-0000-0000-0000-0000000000c1');
  RAISE EXCEPTION 'ASSERT: appointment';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: appointment of another patient refused';
END $$;
DO $$ BEGIN
  PERFORM public.clinical_note_add('70000000-0000-0000-0000-0000000000c1', 'x', '[{"product":"A","expiry":"2027-06"}]');
  RAISE EXCEPTION 'ASSERT: expiry';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: wrong expiry format refused';
END $$;
DO $$ BEGIN
  PERFORM public.clinical_note_add('70000000-0000-0000-0000-0000000000c1', repeat('a', 5001));
  RAISE EXCEPTION 'ASSERT: size';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: note over 5000 refused';
END $$;
-- Não edita nem apaga direto (sem política de escrita; e a trava do banco recusa)
UPDATE public.clinical_notes SET body = 'mudou';
DELETE FROM public.clinical_notes;
SELECT pg_temp.assert_true((SELECT count(*) = 3 AND bool_and(body <> 'mudou') FROM public.clinical_notes WHERE patient_id = '70000000-0000-0000-0000-0000000000c1'), 'authenticated cannot update or delete notes');
RESET ROLE;
DO $$ BEGIN
  UPDATE public.clinical_notes SET body = 'mudou' WHERE body = 'Aplicação glabela';
  RAISE EXCEPTION 'ASSERT: trigger update';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: even the owner cannot edit a note';
END $$;
DO $$ BEGIN
  DELETE FROM public.clinical_notes WHERE body = 'Aplicação glabela';
  RAISE EXCEPTION 'ASSERT: trigger delete';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: even the owner cannot delete a note';
END $$;
SET LOCAL ROLE authenticated;
-- Linha do tempo + alerta + registro de acesso
SELECT pg_temp.assert_true((SELECT (public.patient_chart('70000000-0000-0000-0000-0000000000c1') -> 'alert' -> 'items') ? 'Alergia: dipirona'), 'alert shows allergy');
SELECT pg_temp.assert_true((SELECT jsonb_array_length(public.patient_chart('70000000-0000-0000-0000-0000000000c1') -> 'items') = 4), 'timeline: 3 notes + anamnese');
SELECT pg_temp.assert_true((SELECT jsonb_array_length(public.patient_chart('70000000-0000-0000-0000-0000000000c1', NULL, 'notes', 'glabela') -> 'items') = 1), 'search in notes');
SELECT pg_temp.assert_true((SELECT count(*) = 1 FROM public.access_logs WHERE patient_id = '70000000-0000-0000-0000-0000000000c1' AND detail = 'Prontuário'), 'access logged once');
SELECT pg_temp.assert_true((SELECT count(*) = 1 FROM public.lot_recipients('ab123')), 'lot recipients found');

-- Profissional anota e corrige; não oculta
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c2';
INSERT INTO t_id SELECT 'n2', public.clinical_note_add('70000000-0000-0000-0000-0000000000c1', 'Correção: frontal', '[]', NULL, (SELECT id FROM t_id WHERE kind='n1'));
SELECT pg_temp.assert_true((SELECT count(*) = 1 FROM public.clinical_notes WHERE corrects_id = (SELECT id FROM t_id WHERE kind='n1')), 'professional corrects note');
SELECT pg_temp.assert_true((SELECT body = 'Aplicação glabela' FROM public.clinical_notes WHERE id = (SELECT id FROM t_id WHERE kind='n1')), 'original kept after correction');
SELECT pg_temp.assert_true((SELECT (it ->> 'corrected_at') IS NOT NULL FROM jsonb_array_elements(public.patient_chart('70000000-0000-0000-0000-0000000000c1') -> 'items') it WHERE it ->> 'id' = (SELECT id::text FROM t_id WHERE kind='n1')), 'timeline marks corrected note');
DO $$ BEGIN
  PERFORM public.clinical_note_hide((SELECT id FROM t_id WHERE kind='n1'), 'paciente errada');
  RAISE EXCEPTION 'ASSERT: prof hide';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: professional cannot hide';
END $$;

-- Admin oculta com motivo
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c1';
DO $$ BEGIN
  PERFORM public.clinical_note_hide((SELECT id FROM t_id WHERE kind='n2'), ' ');
  RAISE EXCEPTION 'ASSERT: reason';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: hide without reason refused';
END $$;
SELECT public.clinical_note_hide((SELECT id FROM t_id WHERE kind='n2'), 'paciente errada');
SELECT pg_temp.assert_true((SELECT hidden_at IS NOT NULL AND body = 'Correção: frontal' FROM public.clinical_notes WHERE id = (SELECT id FROM t_id WHERE kind='n2')), 'hidden note kept, not deleted');
SELECT pg_temp.assert_true((SELECT (it ->> 'body') IS NULL FROM jsonb_array_elements(public.patient_chart('70000000-0000-0000-0000-0000000000c1') -> 'items') it WHERE it ->> 'id' = (SELECT id::text FROM t_id WHERE kind='n2')), 'hidden note body not shown');

-- Recepção: só o alerta
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c3';
SELECT pg_temp.assert_true((SELECT (c -> 'alert' ->> 'status') = 'ok' AND jsonb_array_length(c -> 'items') = 0 AND NOT (c ->> 'full')::boolean
  FROM public.patient_chart('70000000-0000-0000-0000-0000000000c1') c), 'reception gets only alert');
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.clinical_notes), 'reception reads no notes');
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.product_lots), 'reception reads no lots');
DO $$ BEGIN
  PERFORM public.clinical_note_add('70000000-0000-0000-0000-0000000000c1', 'x');
  RAISE EXCEPTION 'ASSERT: recep add';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: reception cannot write';
END $$;
DO $$ BEGIN
  PERFORM * FROM public.lot_recipients('AB123');
  RAISE EXCEPTION 'ASSERT: recep lot';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: reception cannot search lot';
END $$;

-- Vendas: nada
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c4';
DO $$ BEGIN
  PERFORM public.patient_chart('70000000-0000-0000-0000-0000000000c1');
  RAISE EXCEPTION 'ASSERT: sales chart';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: sales cannot open chart';
END $$;
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.clinical_notes), 'sales reads no notes');

-- Outra clínica: nada
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000c5';
DO $$ BEGIN
  PERFORM public.patient_chart('70000000-0000-0000-0000-0000000000c1');
  RAISE EXCEPTION 'ASSERT: other chart';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: other clinic cannot open chart';
END $$;
DO $$ BEGIN
  PERFORM public.clinical_note_add('70000000-0000-0000-0000-0000000000c1', 'x');
  RAISE EXCEPTION 'ASSERT: other add';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: other clinic cannot write';
END $$;
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.clinical_notes), 'other clinic reads no notes');
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.lot_recipients('AB123')), 'other clinic finds no lot');

-- Anônimo: nada
SET LOCAL ROLE anon;
RESET request.jwt.claim.sub;
DO $$ BEGIN
  PERFORM public.patient_chart('70000000-0000-0000-0000-0000000000c1');
  RAISE EXCEPTION 'ASSERT: anon';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: anon cannot call chart';
END $$;
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM public.clinical_notes), 'anon reads no notes');
ROLLBACK;
