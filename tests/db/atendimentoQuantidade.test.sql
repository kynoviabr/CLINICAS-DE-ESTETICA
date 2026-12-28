-- Vender e atender com a quantidade certa: ml aprovado, lote, baixa, retoque, reabertura e acesso.
\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.ok(c boolean, m text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF c IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', m; END IF; RAISE NOTICE 'PASS: %', m; END $$;
CREATE FUNCTION pg_temp.fails(q text, pat text, m text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
  BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN IF SQLERRM ILIKE pat THEN RAISE NOTICE 'PASS: %', m; RETURN; END IF; RAISE EXCEPTION 'FALHOU %: erro %', m, SQLERRM; END;
  RAISE EXCEPTION 'FALHOU: % (não deu erro)', m; END $$;
DO $$
DECLARE u uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); cl uuid; p uuid; t uuid; tl uuid; ah uuid; luva uuid; pr uuid; c uuid; a uuid; a2 uuid; a3 uuid; s uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); r jsonb; h text; h2 text; n int; q numeric; v record; pr2 uuid;
BEGIN
  INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES (u,'regras@teste.local','{"full_name":"Dra Teste"}'),(u2,'fora@teste.local','{}');
  INSERT INTO public.clinics(name, slug) VALUES ('Teste','teste-estoque') RETURNING id INTO cl;
  INSERT INTO public.user_roles(user_id, clinic_id, role, is_active) VALUES (u, cl, 'admin', true);
  INSERT INTO public.patients(clinic_id, full_name) VALUES (cl,'Maria Teste') RETURNING id INTO p;
  INSERT INTO public.cost_items(clinic_id,name,type,unit,unit_cost,requires_lot) VALUES (cl,'AH 1 ml','medication','seringa',400,true) RETURNING id INTO ah;
  INSERT INTO public.cost_items(clinic_id,name,type,unit,unit_cost) VALUES (cl,'Luva','supply','par',0.8) RETURNING id INTO luva;
  INSERT INTO public.treatments(clinic_id,name,price,num_sessions,unit_cost_item_id) VALUES (cl,'Boca',1500,1,ah) RETURNING id INTO t;
  INSERT INTO public.treatments(clinic_id,name,price,num_sessions) VALUES (cl,'Limpeza X',200,3) RETURNING id INTO tl;
  DELETE FROM public.treatment_cost_items WHERE treatment_id IN (t,tl);
  INSERT INTO public.treatment_cost_items(treatment_id,cost_item_id,quantity) VALUES (t,ah,1),(t,luva,1),(tl,luva,2);
  INSERT INTO public.proposals(clinic_id,patient_id,proposal_number,total_amount,final_amount) VALUES (cl,p,'P1',3200,3200) RETURNING id INTO pr;
  INSERT INTO public.proposal_items(proposal_id,treatment_id,quantity,unit_price,subtotal,units_per_session,unit_label) VALUES (pr,t,1,1500,3000,2,'ml'),(pr,tl,1,200,200,NULL,NULL);
  r := private.proposal_acceptance_snapshot(pr);
  PERFORM pg_temp.ok(r->'items' @> '[{"treatment":"Boca","units_per_session":2,"unit_label":"ml"}]', 'aceite guarda os 2 ml');
  PERFORM pg_temp.ok(NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'items') i WHERE i->>'treatment'='Limpeza X' AND i ? 'units_per_session'), 'item sem ml não muda o código');
  INSERT INTO public.contracts(clinic_id,patient_id,proposal_id,contract_number,status) VALUES (cl,p,pr,'C1','active') RETURNING id INTO c;
  INSERT INTO public.appointments(clinic_id,patient_id,treatment_id,start_time,end_time,scheduled_at,status) VALUES (cl,p,t,now(),now()+interval '1h',now(),'in_progress') RETURNING id INTO a;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', u::text, true);
  r := public.attendance_prefill(a);
  PERFORM pg_temp.ok((r->>'units')::numeric=2 AND r->>'contract_id'=c::text AND r->'materials'->0->>'quantity'='2', 'tela abre com 2 ml, contrato e 2 seringas');
  PERFORM pg_temp.ok(NOT (r->>'can_touchup')::boolean, 'sem sessão feita não oferece retoque');
  PERFORM pg_temp.fails(format('SELECT public.attendance_close(%L,%L,NULL,NULL,%L,1.5)', s, a, jsonb_build_array(jsonb_build_object('cost_item_id',ah,'quantity',2))), '%lote%', 'exige lote do injetável');
  PERFORM pg_temp.fails(format('SELECT public.attendance_close(%L,%L,NULL,NULL,%L,3)', s, a, jsonb_build_array(jsonb_build_object('cost_item_id',ah,'quantity',3,'lot','L1'))), '%cortesia%', 'mais que o aprovado pede motivo');
  PERFORM pg_temp.fails(format('SELECT public.attendance_close(%L,%L,NULL,NULL,%L,1)', s, a, '[]'), '%produto aplicado%', 'ml aplicado sem produto');
  PERFORM pg_temp.ok((SELECT status='in_progress' FROM public.appointments WHERE id=a) AND NOT EXISTS(SELECT 1 FROM public.session_records WHERE clinic_id=cl), 'erro não grava nada');
  r := public.attendance_close(s,a,NULL,NULL,jsonb_build_array(jsonb_build_object('cost_item_id',ah,'quantity',1,'lot','L1','expiry','12/2030'),jsonb_build_object('cost_item_id',ah,'quantity',1,'lot','L2'),jsonb_build_object('cost_item_id',luva,'quantity',1)),1.5,false,NULL,'Aplicação tranquila');
  PERFORM pg_temp.ok((SELECT status='completed' AND contract_id=c FROM public.appointments WHERE id=a), 'agenda concluída e ligada ao contrato');
  PERFORM pg_temp.ok((SELECT contract_id=c AND units_applied=1.5 AND units_approved=2 AND session_number=1 AND total_sessions=1 FROM public.session_records WHERE id=s), 'sessão com ml e contrato');
  PERFORM pg_temp.ok((SELECT sum(quantity)=-2 AND count(*)=2 FROM public.stock_movements WHERE cost_item_id=ah), 'baixa 2 seringas de 2 lotes');
  PERFORM pg_temp.ok((SELECT count(*)=3 FROM public.stock_movements WHERE clinic_id=cl), 'sem baixa automática em dobro');
  PERFORM pg_temp.ok((SELECT unit_cost=400 FROM public.stock_movements WHERE cost_item_id=ah LIMIT 1), 'custo gravado na baixa');
  PERFORM pg_temp.ok((SELECT procedures->0->>'quantity'='1.5' AND procedures->0->>'unit'='ml' AND jsonb_array_length(procedures)=2 FROM public.clinical_notes WHERE patient_id=p), 'prontuário registra 1,5 ml e os lotes');
  PERFORM pg_temp.ok((SELECT notes IS NULL FROM public.session_records WHERE id=s) AND EXISTS(SELECT 1 FROM public.clinical_notes WHERE patient_id=p AND body='Aplicação tranquila'), 'anotação clínica só no prontuário');
  r := public.attendance_close(s,a,NULL,NULL,'[]',1.5); PERFORM pg_temp.ok((r->>'already')::boolean, 'toque duplo não duplica');
  r := public.attendance_close(gen_random_uuid(),a,NULL,NULL,'[]',1.5); PERFORM pg_temp.ok((r->>'already')::boolean AND (SELECT count(*)=1 FROM public.session_records WHERE clinic_id=cl), 'outro aparelho não duplica');
  -- retoque
  INSERT INTO public.appointments(clinic_id,patient_id,treatment_id,start_time,end_time,scheduled_at,status) VALUES (cl,p,t,now()+interval '2h',now()+interval '3h',now(),'in_progress') RETURNING id INTO a2;
  r := public.attendance_prefill(a2); PERFORM pg_temp.ok(r->>'contract_id' IS NULL AND (r->>'can_touchup')::boolean, 'sem saldo: oferece retoque');
  r := public.attendance_close(s2,a2,NULL,NULL,jsonb_build_array(jsonb_build_object('cost_item_id',ah,'quantity',1,'lot','L1')),1,true);
  PERFORM pg_temp.ok((SELECT contract_id=c AND is_touchup FROM public.session_records WHERE id=s2) AND (SELECT used=1 FROM private.contract_items_now(c) i WHERE i.treatment_id=t), 'retoque vai para o contrato sem gastar sessão');
  PERFORM pg_temp.ok(public.patient_chart(p)::text LIKE '%"is_touchup": true%', 'timeline mostra retoque');
  -- reabrir
  UPDATE public.appointments SET status='in_progress' WHERE id=a2;
  PERFORM pg_temp.ok(NOT EXISTS(SELECT 1 FROM public.stock_movements WHERE session_record_id=s2), 'reabrir devolve o material');
  r := public.attendance_close(gen_random_uuid(),a2,NULL,NULL,jsonb_build_array(jsonb_build_object('cost_item_id',ah,'quantity',2,'lot','L9')),1.2,true);
  PERFORM pg_temp.ok(r->>'session_id'=s2::text AND (SELECT sum(quantity)=-2 FROM public.stock_movements WHERE session_record_id=s2), 'fechar de novo usa a mesma sessão');
  -- caminho antigo
  INSERT INTO public.appointments(clinic_id,patient_id,treatment_id,start_time,end_time,scheduled_at,status) VALUES (cl,p,tl,now()+interval '4h',now()+interval '5h',now(),'in_progress') RETURNING id INTO a3;
  UPDATE public.appointments SET status='completed' WHERE id=a3;
  PERFORM pg_temp.ok((SELECT quantity=-2 FROM public.stock_movements WHERE appointment_id=a3), 'caminho antigo ainda baixa');
  r := public.attendance_close(gen_random_uuid(),a3,NULL,NULL,jsonb_build_array(jsonb_build_object('cost_item_id',luva,'quantity',3)));
  PERFORM pg_temp.ok((SELECT sum(quantity)=-3 FROM public.stock_movements WHERE appointment_id=a3), 'concluído sem sessão: troca a baixa pela confirmada');
  -- sem agenda e inserção direta
  r := public.attendance_close(gen_random_uuid(),NULL,p,tl,jsonb_build_array(jsonb_build_object('cost_item_id',luva,'quantity',2)));
  INSERT INTO public.session_records(clinic_id,patient_id,treatment_id) VALUES (cl,p,tl);
  PERFORM pg_temp.ok((SELECT used=3 AND contracted=3 FROM private.contract_items_now(c) i WHERE i.treatment_id=tl), 'sem agenda e tela antiga contam no contrato');
  PERFORM pg_temp.ok((SELECT max(session_number)=2 FROM public.session_records WHERE treatment_id=tl), 'número da sessão segue o contrato');
  -- ml diferentes no mesmo contrato
  INSERT INTO public.proposals(clinic_id,patient_id,proposal_number,total_amount,final_amount) VALUES (cl,p,'P2',4500,4500) RETURNING id INTO pr2;
  INSERT INTO public.proposal_items(proposal_id,treatment_id,quantity,unit_price,subtotal,units_per_session,created_at) VALUES (pr2,t,1,1500,1500,1,now()),(pr2,t,1,1500,3000,2,now()+interval '1s');
  INSERT INTO public.contracts(clinic_id,patient_id,proposal_id,contract_number,status) VALUES (cl,p,pr2,'C2','active') RETURNING id INTO c;
  PERFORM pg_temp.ok(private.contract_units(c,t,1)=1 AND private.contract_units(c,t,2)=2, 'cada sessão com seus ml');
  INSERT INTO public.treatments(clinic_id,name,price) VALUES (cl,'Preenchimento labial (1 ml)',1500) RETURNING id INTO t;
  PERFORM pg_temp.ok((SELECT ci.requires_lot AND ci.name ILIKE '%hialur%' FROM public.treatments x JOIN public.cost_items ci ON ci.id=x.unit_cost_item_id WHERE x.id=t), 'catálogo: preenchimento novo já nasce por ml e com lote');
  -- outra clínica
  PERFORM set_config('request.jwt.claims', json_build_object('sub',u2,'role','authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', u2::text, true);
  PERFORM pg_temp.fails(format('SELECT public.attendance_prefill(%L)', a), '%acesso%', 'pessoa de fora não lê');
  PERFORM pg_temp.fails(format('SELECT public.attendance_close(%L,%L,NULL,NULL,''[]'')', gen_random_uuid(), a), '%acesso%', 'pessoa de fora não fecha');
END $$;
SELECT pg_temp.ok(position('units_per_session' in pg_get_functiondef('public.get_public_proposal(text)'::regprocedure))>0 AND position('proposal_item_units' in pg_get_functiondef('public.sign_in_person(text,uuid,text,text)'::regprocedure))>0,'página pública e aceites mostram ml');
SELECT pg_temp.ok(NOT has_function_privilege('anon','public.attendance_close(uuid,uuid,uuid,uuid,jsonb,numeric,boolean,text,text)','execute'),'anônimo não fecha');
ROLLBACK;
