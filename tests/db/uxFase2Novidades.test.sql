\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;

INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000d1','N Clinica','n-clinica'),('20000000-0000-0000-0000-0000000000d2','N Outra','n-outra');
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
('10000000-0000-0000-0000-0000000000d1','n-admin@test',now()),('10000000-0000-0000-0000-0000000000d2','n-prof@test',now()),
('10000000-0000-0000-0000-0000000000d3','n-vendas@test',now()),('10000000-0000-0000-0000-0000000000d4','n-outra@test',now()),
('10000000-0000-0000-0000-0000000000d5','n-paciente@test',now()),('10000000-0000-0000-0000-0000000000d6','n-recep@test',now());
INSERT INTO public.user_roles(user_id,clinic_id,role,is_active) VALUES
('10000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','admin',true),
('10000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','professional',true),
('10000000-0000-0000-0000-0000000000d3','20000000-0000-0000-0000-0000000000d1','sales',true),
('10000000-0000-0000-0000-0000000000d4','20000000-0000-0000-0000-0000000000d2','admin',true),
('10000000-0000-0000-0000-0000000000d5','20000000-0000-0000-0000-0000000000d1','patient',true),
('10000000-0000-0000-0000-0000000000d6','20000000-0000-0000-0000-0000000000d1','receptionist',true);
INSERT INTO public.professionals(id,clinic_id,user_id,full_name,status) VALUES
('60000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d2','Dra N','active'),
('60000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1',NULL,'Dra Outra','active');
-- Última olhada de admin e profissional: ontem. Recepção nunca abriu.
INSERT INTO public.user_seen(user_id,clinic_id,area,seen_at) VALUES
('10000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','agenda',now() - interval '1 day'),
('10000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','crm',now() - interval '1 day'),
('10000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','agenda',now() - interval '1 day'),
('10000000-0000-0000-0000-0000000000d3','20000000-0000-0000-0000-0000000000d1','crm',now() - interval '1 day');
-- Agendamentos de hoje: 1 pelo link (sem autor) da Dra N, 1 do admin (não conta para ele), 1 da outra profissional, 1 cancelado, 1 antigo.
INSERT INTO public.appointments(clinic_id,professional_id,created_by,start_time,end_time,status,created_at) VALUES
('20000000-0000-0000-0000-0000000000d1','60000000-0000-0000-0000-0000000000d1',NULL,now()+interval '1 day',now()+interval '25 hours','scheduled',now()),
('20000000-0000-0000-0000-0000000000d1','60000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d1',now()+interval '2 day',now()+interval '49 hours','scheduled',now()),
('20000000-0000-0000-0000-0000000000d1','60000000-0000-0000-0000-0000000000d2',NULL,now()+interval '3 day',now()+interval '73 hours','scheduled',now()),
('20000000-0000-0000-0000-0000000000d1','60000000-0000-0000-0000-0000000000d1',NULL,now()+interval '4 day',now()+interval '97 hours','cancelled',now()),
('20000000-0000-0000-0000-0000000000d1','60000000-0000-0000-0000-0000000000d1',NULL,now()+interval '5 day',now()+interval '121 hours','scheduled',now() - interval '3 days');
INSERT INTO public.leads(clinic_id,full_name,created_at) VALUES
('20000000-0000-0000-0000-0000000000d1','Lead novo',now()),('20000000-0000-0000-0000-0000000000d1','Lead antigo',now() - interval '3 days');
INSERT INTO public.access_logs(clinic_id,user_id,action,created_at)
SELECT '20000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d6', CASE WHEN i % 3 = 0 THEN 'photos_view' ELSE 'record_view' END, now() - (i || ' hours')::interval
  FROM generate_series(1, 60) i;
INSERT INTO public.access_logs(clinic_id,user_id,action) VALUES
('20000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d1','anamnese_view'),
('20000000-0000-0000-0000-0000000000d2','10000000-0000-0000-0000-0000000000d4','record_view');

CREATE TEMP TABLE r(k text, v jsonb);
GRANT ALL ON r TO authenticated, anon;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d1';
INSERT INTO r VALUES ('admin', public.whats_new());
INSERT INTO r VALUES ('log', public.access_log_page());
INSERT INTO r VALUES ('log-fotos', public.access_log_page(p_kind => 'fotos'));
INSERT INTO r VALUES ('log-pessoa', public.access_log_page(p_user_id => '10000000-0000-0000-0000-0000000000d1'));
INSERT INTO r VALUES ('log-p2', public.access_log_page(p_limit => 50, p_offset => 50));
INSERT INTO r VALUES ('log-csv', public.access_log_page(p_limit => 99999));
SELECT public.mark_seen('agenda');
INSERT INTO r VALUES ('admin2', public.whats_new());
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d2';
INSERT INTO r VALUES ('prof', public.whats_new());
DO $$ BEGIN INSERT INTO public.user_seen(user_id,clinic_id,area) VALUES ('10000000-0000-0000-0000-0000000000d2','20000000-0000-0000-0000-0000000000d1','crm'); RAISE EXCEPTION 'ASSERT: direct write to user_seen';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: no direct writes to user_seen'; END $$;
DO $$ BEGIN PERFORM public.mark_seen('crm'); RAISE EXCEPTION 'ASSERT: prof marked crm';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: professional has no CRM'; END $$;
DO $$ BEGIN PERFORM public.access_log_page(); RAISE EXCEPTION 'ASSERT: prof read access log';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: professional cannot read access log'; END $$;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d3';
INSERT INTO r VALUES ('vendas', public.whats_new());
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d6';
INSERT INTO r VALUES ('recep', public.whats_new());
INSERT INTO r SELECT 'recep-seen', to_jsonb(count(*)) FROM public.user_seen;
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d4';
INSERT INTO r VALUES ('outra', public.whats_new());
INSERT INTO r VALUES ('outra-log', public.access_log_page());
SET LOCAL request.jwt.claim.sub = '10000000-0000-0000-0000-0000000000d5';
DO $$ BEGIN PERFORM public.whats_new(); RAISE EXCEPTION 'ASSERT: patient got news';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: patient role has no news'; END $$;
RESET ROLE;

SELECT pg_temp.assert_true((SELECT (v->'agenda'->>'total')::int FROM r WHERE k='admin') = 2, 'admin: 2 new appointments (link + other professional)');
SELECT pg_temp.assert_true((SELECT (v->'crm'->>'total')::int FROM r WHERE k='admin') = 1, 'admin: 1 new lead');
SELECT pg_temp.assert_true((SELECT (v->'agenda'->>'total')::int FROM r WHERE k='admin2') = 0, 'mark_seen zeroes agenda');
SELECT pg_temp.assert_true((SELECT (v->'agenda'->>'total')::int FROM r WHERE k='prof') = 2 AND (SELECT v->'crm' FROM r WHERE k='prof') = 'null'::jsonb, 'professional sees only own appointments, no CRM');
SELECT pg_temp.assert_true((SELECT v->'agenda' FROM r WHERE k='vendas') = 'null'::jsonb AND (SELECT (v->'crm'->>'total')::int FROM r WHERE k='vendas') = 1, 'sales: CRM only');
SELECT pg_temp.assert_true((SELECT (v->'agenda'->>'total')::int FROM r WHERE k='recep') = 0 AND (SELECT (v->'crm'->>'total')::int FROM r WHERE k='recep') = 0, 'first look starts counting now');
SELECT pg_temp.assert_true((SELECT v FROM r WHERE k='recep-seen') = '2'::jsonb, 'first look recorded, sees only own rows');
SELECT pg_temp.assert_true((SELECT (v->'agenda'->>'total')::int FROM r WHERE k='outra') = 0, 'other clinic sees nothing');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='log') = 61 AND (SELECT jsonb_array_length(v->'rows') FROM r WHERE k='log') = 50, 'access log total and page of 50');
SELECT pg_temp.assert_true((SELECT jsonb_array_length(v->'rows') FROM r WHERE k='log-p2') = 11, 'access log second page');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='log-fotos') = 20, 'filter by kind');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='log-pessoa') = 1, 'filter by person');
SELECT pg_temp.assert_true((SELECT jsonb_array_length(v->'rows') FROM r WHERE k='log-csv') = 61, 'export within limit');
SELECT pg_temp.assert_true((SELECT (v->>'total')::int FROM r WHERE k='outra-log') = 1, 'other clinic log isolated');
SELECT pg_temp.assert_true(NOT has_function_privilege('anon', 'public.whats_new()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.mark_seen(text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.access_log_page(text,uuid,uuid,date,date,int,int)', 'EXECUTE'), 'anon has no execute');
ROLLBACK;
