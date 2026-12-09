-- Prontuário da paciente (docs/ux/spec-prontuario.md, decisões R1–R7).
-- Anotações clínicas que não se apagam nem se editam; correção cria nova anotação;
-- admin pode ocultar com motivo. Produtos usados com marca, lote e validade.

CREATE TABLE IF NOT EXISTS public.clinical_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  author_id uuid,
  author_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 5000),
  procedures jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(procedures) = 'array'),
  corrects_id uuid REFERENCES public.clinical_notes(id),
  hidden_at timestamptz,
  hidden_by uuid,
  hidden_reason text,
  imported boolean NOT NULL DEFAULT false,
  import_key text,
  CHECK (length(btrim(body)) > 0 OR jsonb_array_length(procedures) > 0)
);
CREATE INDEX IF NOT EXISTS clinical_notes_patient_idx ON public.clinical_notes (patient_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS clinical_notes_import_idx ON public.clinical_notes (patient_id, import_key) WHERE import_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS clinical_notes_corrects_idx ON public.clinical_notes (corrects_id) WHERE corrects_id IS NOT NULL;
ALTER TABLE public.clinical_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Clinical staff reads clinical notes" ON public.clinical_notes;
CREATE POLICY "Clinical staff reads clinical notes" ON public.clinical_notes FOR SELECT TO authenticated
  USING (public.has_clinic_role(auth.uid(), clinic_id, 'admin') OR public.has_clinic_role(auth.uid(), clinic_id, 'professional'));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.clinical_notes FROM anon, authenticated;
REVOKE ALL ON public.clinical_notes FROM anon;

-- Anotação não se edita nem se apaga. Só muda o "oculto" (uma vez) e a paciente/clínica excluída leva junto.
CREATE OR REPLACE FUNCTION private.clinical_notes_immutable()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF NOT EXISTS (SELECT 1 FROM public.patients WHERE id = OLD.patient_id) THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'Anotação do prontuário não pode ser apagada.' USING ERRCODE = '42501';
  END IF;
  IF OLD.hidden_at IS NULL AND NEW.hidden_at IS NOT NULL
     AND NEW.body = OLD.body AND NEW.procedures = OLD.procedures AND NEW.created_at = OLD.created_at
     AND NEW.patient_id = OLD.patient_id AND NEW.author_id IS NOT DISTINCT FROM OLD.author_id
     AND NEW.corrects_id IS NOT DISTINCT FROM OLD.corrects_id THEN RETURN NEW; END IF;
  -- Atendimento excluído: só perde o vínculo.
  IF OLD.appointment_id IS NOT NULL AND NEW.appointment_id IS NULL
     AND NEW.body = OLD.body AND NEW.procedures = OLD.procedures AND NEW.hidden_at IS NOT DISTINCT FROM OLD.hidden_at THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Anotação do prontuário não pode ser alterada.' USING ERRCODE = '42501';
END;
$$;
DROP TRIGGER IF EXISTS clinical_notes_immutable ON public.clinical_notes;
CREATE TRIGGER clinical_notes_immutable BEFORE UPDATE OR DELETE ON public.clinical_notes
  FOR EACH ROW EXECUTE FUNCTION private.clinical_notes_immutable();

-- Lotes guardados por produto (sugestão de lote e validade).
CREATE TABLE IF NOT EXISTS public.product_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  cost_item_id uuid REFERENCES public.cost_items(id) ON DELETE CASCADE,
  product text NOT NULL,
  product_key text NOT NULL,
  brand text,
  lot text NOT NULL,
  expiry text CHECK (expiry IS NULL OR expiry ~ '^(0[1-9]|1[0-2])/[0-9]{4}$'),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, product_key, lot)
);
ALTER TABLE public.product_lots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Clinical staff reads product lots" ON public.product_lots;
CREATE POLICY "Clinical staff reads product lots" ON public.product_lots FOR SELECT TO authenticated
  USING (public.has_clinic_role(auth.uid(), clinic_id, 'admin') OR public.has_clinic_role(auth.uid(), clinic_id, 'professional'));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.product_lots FROM anon, authenticated;
REVOKE ALL ON public.product_lots FROM anon;

CREATE OR REPLACE FUNCTION private.is_clinical_staff(p_clinic uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.has_clinic_role(auth.uid(), p_clinic, 'admin') OR public.has_clinic_role(auth.uid(), p_clinic, 'professional')
$$;

-- Último dia do mês da validade (MM/AAAA).
CREATE OR REPLACE FUNCTION private.expiry_end(p_expiry text)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_expiry ~ '^(0[1-9]|1[0-2])/[0-9]{4}$'
    THEN (make_date(split_part(p_expiry, '/', 2)::int, split_part(p_expiry, '/', 1)::int, 1) + interval '1 month - 1 day')::date END
$$;

-- Anotar (admin e profissional de qualquer paciente da clínica).
CREATE OR REPLACE FUNCTION public.clinical_note_add(
  p_patient_id uuid, p_body text, p_procedures jsonb DEFAULT '[]'::jsonb,
  p_appointment_id uuid DEFAULT NULL, p_corrects_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_clinic uuid; v_id uuid; v_proc jsonb; v_clean jsonb := '[]'::jsonb; v_item jsonb;
  v_product text; v_cost uuid; v_brand text; v_lot text; v_expiry text; v_qty numeric; v_name text;
BEGIN
  SELECT clinic_id INTO v_clinic FROM public.patients WHERE id = p_patient_id;
  IF v_clinic IS NULL OR NOT private.is_clinical_staff(v_clinic) THEN
    RAISE EXCEPTION 'Sem permissão para anotar no prontuário.' USING ERRCODE = '42501';
  END IF;
  IF length(coalesce(p_body, '')) > 5000 THEN
    RAISE EXCEPTION 'Anotação com mais de 5.000 caracteres.' USING ERRCODE = '22023';
  END IF;
  IF p_procedures IS NULL OR jsonb_typeof(p_procedures) <> 'array' OR jsonb_array_length(p_procedures) > 30 THEN
    RAISE EXCEPTION 'Lista de produtos inválida.' USING ERRCODE = '22023';
  END IF;
  IF p_appointment_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.appointments WHERE id = p_appointment_id AND patient_id = p_patient_id AND clinic_id = v_clinic) THEN
    RAISE EXCEPTION 'Atendimento não é desta paciente.' USING ERRCODE = '22023';
  END IF;
  IF p_corrects_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.clinical_notes WHERE id = p_corrects_id AND patient_id = p_patient_id) THEN
    RAISE EXCEPTION 'Anotação a corrigir não é desta paciente.' USING ERRCODE = '22023';
  END IF;

  FOR v_proc IN SELECT * FROM jsonb_array_elements(p_procedures) LOOP
    v_product := left(btrim(coalesce(v_proc->>'product', '')), 120);
    IF v_product = '' THEN RAISE EXCEPTION 'Informe o produto.' USING ERRCODE = '22023'; END IF;
    v_cost := NULL;
    IF nullif(v_proc->>'cost_item_id', '') IS NOT NULL THEN
      SELECT id INTO v_cost FROM public.cost_items WHERE id = (v_proc->>'cost_item_id')::uuid AND clinic_id = v_clinic;
      IF v_cost IS NULL THEN RAISE EXCEPTION 'Produto não é desta clínica.' USING ERRCODE = '22023'; END IF;
    END IF;
    v_brand := nullif(left(btrim(coalesce(v_proc->>'brand', '')), 80), '');
    v_lot := nullif(left(btrim(coalesce(v_proc->>'lot', '')), 60), '');
    v_expiry := nullif(btrim(coalesce(v_proc->>'expiry', '')), '');
    IF v_expiry IS NOT NULL AND v_expiry !~ '^(0[1-9]|1[0-2])/[0-9]{4}$' THEN
      RAISE EXCEPTION 'Validade no formato MM/AAAA.' USING ERRCODE = '22023';
    END IF;
    v_qty := CASE WHEN nullif(v_proc->>'quantity', '') IS NULL THEN NULL ELSE (v_proc->>'quantity')::numeric END;
    v_item := jsonb_strip_nulls(jsonb_build_object(
      'product', v_product, 'cost_item_id', v_cost, 'brand', v_brand, 'lot', v_lot, 'expiry', v_expiry,
      'quantity', v_qty, 'unit', nullif(left(btrim(coalesce(v_proc->>'unit', '')), 20), ''),
      'area', nullif(left(btrim(coalesce(v_proc->>'area', '')), 120), '')));
    v_clean := v_clean || jsonb_build_array(v_item);
    IF v_lot IS NOT NULL THEN
      INSERT INTO public.product_lots (clinic_id, cost_item_id, product, product_key, brand, lot, expiry, last_used_at)
      VALUES (v_clinic, v_cost, v_product, coalesce(v_cost::text, lower(v_product)), v_brand, v_lot, v_expiry, now())
      ON CONFLICT (clinic_id, product_key, lot) DO UPDATE
        SET last_used_at = now(), expiry = coalesce(EXCLUDED.expiry, public.product_lots.expiry),
            brand = coalesce(EXCLUDED.brand, public.product_lots.brand);
    END IF;
  END LOOP;

  IF length(btrim(coalesce(p_body, ''))) = 0 AND jsonb_array_length(v_clean) = 0 THEN
    RAISE EXCEPTION 'Escreva a anotação ou informe um produto.' USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(nullif(raw_user_meta_data->>'full_name', ''), nullif(raw_user_meta_data->>'name', ''), split_part(email, '@', 1))
    INTO v_name FROM auth.users WHERE id = auth.uid();
  INSERT INTO public.clinical_notes (clinic_id, patient_id, appointment_id, author_id, author_name, body, procedures, corrects_id)
  VALUES (v_clinic, p_patient_id, p_appointment_id, auth.uid(), v_name, btrim(coalesce(p_body, '')), v_clean, p_corrects_id)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.clinical_note_add(uuid, text, jsonb, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinical_note_add(uuid, text, jsonb, uuid, uuid) TO authenticated;

-- Ocultar (só admin, com motivo). Nunca apaga.
CREATE OR REPLACE FUNCTION public.clinical_note_hide(p_note_id uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_note public.clinical_notes%ROWTYPE;
BEGIN
  SELECT * INTO v_note FROM public.clinical_notes WHERE id = p_note_id;
  IF v_note.id IS NULL OR NOT public.has_clinic_role(auth.uid(), v_note.clinic_id, 'admin') THEN
    RAISE EXCEPTION 'Só o administrador pode ocultar anotações.' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(coalesce(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'Informe o motivo.' USING ERRCODE = '22023';
  END IF;
  IF v_note.hidden_at IS NOT NULL THEN RETURN; END IF;
  UPDATE public.clinical_notes SET hidden_at = now(), hidden_by = auth.uid(), hidden_reason = left(btrim(p_reason), 300)
   WHERE id = p_note_id;
  INSERT INTO public.access_logs (clinic_id, user_id, patient_id, action, detail)
  VALUES (v_note.clinic_id, auth.uid(), v_note.patient_id, 'record_view', left('Anotação ocultada: ' || btrim(p_reason), 200));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.clinical_note_hide(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinical_note_hide(uuid, text) TO authenticated;

-- Alerta lido da última anamnese preenchida (perguntas-chave da ficha padrão).
CREATE OR REPLACE FUNCTION private.chart_alert(p_patient_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_a record; v_f jsonb; v_items jsonb := '[]'::jsonb;
BEGIN
  SELECT id, form_data, filled_at, coalesce(template_name, title) AS name INTO v_a
    FROM public.patient_anamneses
   WHERE patient_id = p_patient_id AND filled_at IS NOT NULL AND cancelled_at IS NULL AND form_data IS NOT NULL
   ORDER BY filled_at DESC LIMIT 1;
  IF v_a.id IS NULL THEN RETURN jsonb_build_object('status', 'missing'); END IF;
  v_f := v_a.form_data;
  IF (v_f #>> '{allergies,has_allergies}')::boolean THEN
    v_items := v_items || jsonb_build_array('Alergia: ' || coalesce(nullif(v_f #>> '{allergies,allergies_list}', ''), 'sim'));
  END IF;
  IF (v_f #>> '{allergies,has_product_sensitivity}')::boolean THEN
    v_items := v_items || jsonb_build_array('Sensibilidade: ' || coalesce(nullif(v_f #>> '{allergies,sensitivities}', ''), 'sim'));
  END IF;
  IF (v_f #>> '{medications,takes_medication}')::boolean THEN
    v_items := v_items || jsonb_build_array('Usa: ' || coalesce(nullif(v_f #>> '{medications,medications_list}', ''), 'medicamento'));
  END IF;
  IF (v_f #>> '{health_history,is_pregnant}')::boolean THEN v_items := v_items || jsonb_build_array('Gestante'); END IF;
  IF (v_f #>> '{health_history,is_breastfeeding}')::boolean THEN v_items := v_items || jsonb_build_array('Amamentando'); END IF;
  IF (v_f #>> '{health_history,has_pacemaker}')::boolean THEN v_items := v_items || jsonb_build_array('Marca-passo'); END IF;
  IF (v_f #>> '{health_history,has_metal_implants}')::boolean THEN v_items := v_items || jsonb_build_array('Implante metálico'); END IF;
  IF (v_f #>> '{health_history,has_chronic_disease}')::boolean THEN
    v_items := v_items || jsonb_build_array('Doença: ' || coalesce(nullif(v_f #>> '{health_history,chronic_diseases}', ''), 'sim'));
  END IF;
  IF (v_f #>> '{health_history,has_skin_conditions}')::boolean THEN
    v_items := v_items || jsonb_build_array('Pele: ' || coalesce(nullif(v_f #>> '{health_history,skin_conditions}', ''), 'sim'));
  END IF;
  IF (v_f #>> '{aesthetic_history,uses_acids_retinoids}')::boolean THEN
    v_items := v_items || jsonb_build_array('Ácidos/retinoides: ' || coalesce(nullif(v_f #>> '{aesthetic_history,acids_details}', ''), 'sim'));
  END IF;
  RETURN jsonb_build_object('status', CASE WHEN v_a.filled_at < now() - interval '12 months' THEN 'old' ELSE 'ok' END,
    'anamnese_id', v_a.id, 'filled_at', v_a.filled_at, 'name', v_a.name, 'items', v_items);
EXCEPTION WHEN invalid_text_representation THEN
  RETURN jsonb_build_object('status', 'ok', 'anamnese_id', v_a.id, 'filled_at', v_a.filled_at, 'name', v_a.name, 'items', v_items);
END;
$$;

-- Prontuário: alerta + linha do tempo (30 itens). Recepção recebe só o alerta.
CREATE OR REPLACE FUNCTION public.patient_chart(
  p_patient_id uuid, p_before timestamptz DEFAULT NULL, p_kind text DEFAULT 'all', p_search text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid; v_items jsonb; v_full boolean; v_before timestamptz := coalesce(p_before, 'infinity'::timestamptz);
  v_kind text := coalesce(nullif(p_kind, ''), 'all'); v_search text := nullif(btrim(coalesce(p_search, '')), '');
BEGIN
  SELECT clinic_id INTO v_clinic FROM public.patients WHERE id = p_patient_id;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501'; END IF;
  v_full := private.is_clinical_staff(v_clinic);
  IF NOT v_full AND NOT public.has_clinic_role(auth.uid(), v_clinic, 'receptionist') THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  IF NOT v_full THEN
    RETURN jsonb_build_object('alert', private.chart_alert(p_patient_id), 'full', false, 'items', '[]'::jsonb, 'has_more', false);
  END IF;

  -- Registro de acesso (uma vez a cada 30 minutos por pessoa e paciente).
  IF p_before IS NULL AND NOT EXISTS (SELECT 1 FROM public.access_logs WHERE user_id = auth.uid() AND patient_id = p_patient_id
       AND action = 'record_view' AND detail = 'Prontuário' AND created_at > now() - interval '30 minutes') THEN
    INSERT INTO public.access_logs (clinic_id, user_id, patient_id, action, detail)
    VALUES (v_clinic, auth.uid(), p_patient_id, 'record_view', 'Prontuário');
  END IF;

  WITH t AS (
    SELECT n.created_at AS at, 'note' AS kind, jsonb_build_object(
      'id', n.id, 'author', coalesce(n.author_name, 'Equipe'), 'imported', n.imported,
      'body', CASE WHEN n.hidden_at IS NULL THEN n.body END,
      'procedures', CASE WHEN n.hidden_at IS NULL THEN n.procedures ELSE '[]'::jsonb END,
      'appointment_id', n.appointment_id, 'corrects_id', n.corrects_id,
      'corrects_at', (SELECT c.created_at FROM public.clinical_notes c WHERE c.id = n.corrects_id),
      'corrected_at', (SELECT min(c.created_at) FROM public.clinical_notes c WHERE c.corrects_id = n.id AND c.hidden_at IS NULL),
      'hidden_at', n.hidden_at, 'hidden_reason', n.hidden_reason) AS data
      FROM public.clinical_notes n
     WHERE n.patient_id = p_patient_id AND v_kind IN ('all', 'notes')
       AND (v_search IS NULL OR n.body ILIKE '%' || v_search || '%' OR n.procedures::text ILIKE '%' || v_search || '%')
    UNION ALL
    SELECT s.performed_at, 'session', jsonb_build_object('id', s.id, 'session_number', s.session_number, 'total_sessions', s.total_sessions,
      'treatment', tr.name, 'notes', s.notes, 'products_used', s.products_used, 'observations', s.observations,
      'appointment_id', s.appointment_id)
      FROM public.session_records s LEFT JOIN public.treatments tr ON tr.id = s.treatment_id
     WHERE s.patient_id = p_patient_id AND v_kind IN ('all', 'sessions') AND v_search IS NULL
    UNION ALL
    SELECT m.recorded_at, 'metric', jsonb_build_object('id', m.id, 'metric_type', m.metric_type, 'value', m.value, 'unit', m.unit, 'notes', m.notes)
      FROM public.patient_metrics m
     WHERE m.patient_id = p_patient_id AND v_kind = 'all' AND v_search IS NULL
    UNION ALL
    SELECT a.filled_at, 'anamnese', jsonb_build_object('id', a.id, 'name', coalesce(a.template_name, a.title, 'Anamnese'))
      FROM public.patient_anamneses a
     WHERE a.patient_id = p_patient_id AND a.filled_at IS NOT NULL AND a.cancelled_at IS NULL
       AND v_kind IN ('all', 'anamneses') AND v_search IS NULL
    UNION ALL
    SELECT max(p.taken_at), 'photos', jsonb_build_object('day', (p.taken_at AT TIME ZONE 'America/Sao_Paulo')::date, 'count', count(*),
      'photos', (array_agg(jsonb_build_object('id', p.id, 'path', coalesce(p.thumbnail_url, p.photo_url), 'type', p.photo_type) ORDER BY p.taken_at))[1:4])
      FROM public.patient_photos p
     WHERE p.patient_id = p_patient_id AND v_kind IN ('all', 'photos') AND v_search IS NULL
     GROUP BY (p.taken_at AT TIME ZONE 'America/Sao_Paulo')::date
  ), page AS (
    SELECT * FROM t WHERE at < v_before ORDER BY at DESC LIMIT 31
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('at', at, 'kind', kind) || data ORDER BY at DESC), '[]'::jsonb) INTO v_items FROM page;

  RETURN jsonb_build_object('alert', private.chart_alert(p_patient_id), 'full', true,
    'items', CASE WHEN jsonb_array_length(v_items) > 30 THEN v_items - 30 ELSE v_items END,
    'has_more', jsonb_array_length(v_items) > 30);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.patient_chart(uuid, timestamptz, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.patient_chart(uuid, timestamptz, text, text) TO authenticated;

-- Quem recebeu o lote X (admin e profissional).
CREATE OR REPLACE FUNCTION public.lot_recipients(p_lot text)
RETURNS TABLE (patient_id uuid, patient_name text, used_at timestamptz, product text, brand text, expiry text, note_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid;
BEGIN
  SELECT ur.clinic_id INTO v_clinic FROM public.user_roles ur
   WHERE ur.user_id = auth.uid() AND ur.is_active AND ur.role IN ('admin', 'professional') LIMIT 1;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501'; END IF;
  IF length(btrim(coalesce(p_lot, ''))) < 2 THEN RETURN; END IF;
  RETURN QUERY
    SELECT n.patient_id, pt.full_name, n.created_at, pr->>'product', pr->>'brand', pr->>'expiry', n.id
      FROM public.clinical_notes n
      JOIN public.patients pt ON pt.id = n.patient_id
      CROSS JOIN LATERAL jsonb_array_elements(n.procedures) pr
     WHERE n.clinic_id = v_clinic AND n.hidden_at IS NULL AND upper(btrim(pr->>'lot')) = upper(btrim(p_lot))
     ORDER BY n.created_at DESC
     LIMIT 500;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.lot_recipients(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lot_recipients(text) TO authenticated;

-- Migração das notas antigas (patients.notes → clinical_notes), idempotente.
CREATE OR REPLACE FUNCTION private.import_patient_notes()
RETURNS integer LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_p record; v_text text; v_arr jsonb; v_e jsonb; v_n integer := 0; v_i integer; v_at timestamptz;
BEGIN
  FOR v_p IN SELECT id, clinic_id, notes FROM public.patients WHERE length(btrim(coalesce(notes, ''))) > 0 LOOP
    v_text := btrim(v_p.notes);
    v_arr := NULL;
    IF v_text LIKE '<!--PATIENT_NOTES_V1-->%' THEN
      BEGIN
        v_arr := btrim(substr(v_text, length('<!--PATIENT_NOTES_V1-->') + 1))::jsonb;
        IF jsonb_typeof(v_arr) <> 'array' THEN v_arr := NULL; END IF;
      EXCEPTION WHEN others THEN v_arr := NULL;
      END;
    END IF;
    IF v_arr IS NULL THEN
      INSERT INTO public.clinical_notes (clinic_id, patient_id, author_name, body, imported, import_key)
      VALUES (v_p.clinic_id, v_p.id, 'Nota antiga', left(v_text, 5000), true, 'legacy')
      ON CONFLICT (patient_id, import_key) WHERE import_key IS NOT NULL DO NOTHING;
      v_n := v_n + 1;
      CONTINUE;
    END IF;
    v_i := 0;
    FOR v_e IN SELECT * FROM jsonb_array_elements(v_arr) LOOP
      v_i := v_i + 1;
      IF length(btrim(coalesce(v_e->>'text', ''))) = 0 THEN CONTINUE; END IF;
      BEGIN v_at := (v_e->>'date')::timestamptz; EXCEPTION WHEN others THEN v_at := NULL; END;
      INSERT INTO public.clinical_notes (clinic_id, patient_id, author_name, body, imported, import_key, created_at)
      VALUES (v_p.clinic_id, v_p.id, coalesce(nullif(v_e->>'author_name', ''), 'Nota antiga'), left(btrim(v_e->>'text'), 5000), true,
              coalesce(nullif(v_e->>'id', ''), 'v1-' || v_i), coalesce(v_at, now()))
      ON CONFLICT (patient_id, import_key) WHERE import_key IS NOT NULL DO NOTHING;
      v_n := v_n + 1;
    END LOOP;
  END LOOP;
  RETURN v_n;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.import_patient_notes() FROM PUBLIC;
SELECT private.import_patient_notes();
