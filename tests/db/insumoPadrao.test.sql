\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.assert_true(v boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', msg; END IF; RAISE NOTICE 'PASS: %', msg; END $$;
INSERT INTO public.clinics(id,name,slug) VALUES ('20000000-0000-0000-0000-0000000000b1','IP Clinica','ip-clinica'),('20000000-0000-0000-0000-0000000000b2','IP Outra','ip-outra');
INSERT INTO public.cost_items(id,clinic_id,name,type,unit_cost,status,auto_include,auto_quantity) VALUES
('50000000-0000-0000-0000-0000000000b1','20000000-0000-0000-0000-0000000000b1','Mascara','supply',1,'active',true,1),
('50000000-0000-0000-0000-0000000000b2','20000000-0000-0000-0000-0000000000b1','Luva','supply',1,'active',false,1),
('50000000-0000-0000-0000-0000000000b3','20000000-0000-0000-0000-0000000000b1','Velha','supply',1,'inactive',true,1),
('50000000-0000-0000-0000-0000000000b4','20000000-0000-0000-0000-0000000000b2','Outra','supply',1,'active',true,1);
INSERT INTO public.treatments(id,clinic_id,name) VALUES ('60000000-0000-0000-0000-0000000000b1','20000000-0000-0000-0000-0000000000b1','Novo');
SELECT pg_temp.assert_true((SELECT array_agg(cost_item_id::text) = ARRAY['50000000-0000-0000-0000-0000000000b1'] FROM public.treatment_cost_items WHERE treatment_id='60000000-0000-0000-0000-0000000000b1'), 'only active default item of same clinic added');
INSERT INTO public.treatment_categories(id,clinic_id,name,status) VALUES ('70000000-0000-0000-0000-0000000000b1','20000000-0000-0000-0000-0000000000b1','Injetáveis','active'),('70000000-0000-0000-0000-0000000000b2','20000000-0000-0000-0000-0000000000b1','Facial','active');
UPDATE public.cost_items SET category_ids = ARRAY['70000000-0000-0000-0000-0000000000b1'::uuid], auto_include = true WHERE id='50000000-0000-0000-0000-0000000000b2';
INSERT INTO public.treatments(id,clinic_id,name,category_id) VALUES
('60000000-0000-0000-0000-0000000000b2','20000000-0000-0000-0000-0000000000b1','Inj','70000000-0000-0000-0000-0000000000b1'),
('60000000-0000-0000-0000-0000000000b3','20000000-0000-0000-0000-0000000000b1','Fac','70000000-0000-0000-0000-0000000000b2');
SELECT pg_temp.assert_true((SELECT count(*) = 2 FROM public.treatment_cost_items WHERE treatment_id='60000000-0000-0000-0000-0000000000b2'), 'category default added to matching category');
SELECT pg_temp.assert_true((SELECT count(*) = 1 FROM public.treatment_cost_items WHERE treatment_id='60000000-0000-0000-0000-0000000000b3'), 'category default skipped for other category');
ROLLBACK;
