-- Estoque, etapa 1: vender e atender com a quantidade certa.
-- 1) Tratamento vendido por quantidade (ex.: preenchimento por ml): preço por unidade.
-- 2) A quantidade por sessão é ajustada na proposta, aprovada pela paciente e segue para o contrato.
-- 3) Fechar o atendimento grava tudo junto: sessão (ligada ao contrato), prontuário, baixa e conclusão.
-- 4) Injetáveis exigem lote.

-- ---------- Cadastro ----------
-- Produto que acompanha a quantidade vendida (vazio = tratamento com preço fechado).
ALTER TABLE public.treatments ADD COLUMN IF NOT EXISTS unit_cost_item_id uuid REFERENCES public.cost_items(id) ON DELETE SET NULL;
ALTER TABLE public.treatments ADD COLUMN IF NOT EXISTS unit_label text NOT NULL DEFAULT 'ml' CHECK (length(unit_label) BETWEEN 1 AND 20);
ALTER TABLE public.cost_items ADD COLUMN IF NOT EXISTS requires_lot boolean NOT NULL DEFAULT false;

-- Quantidade por sessão combinada na proposta (vazio = padrão do tratamento).
ALTER TABLE public.proposal_items ADD COLUMN IF NOT EXISTS units_per_session numeric(6,2) CHECK (units_per_session > 0 AND units_per_session <= 100);
ALTER TABLE public.proposal_items ADD COLUMN IF NOT EXISTS unit_label text CHECK (unit_label IS NULL OR length(unit_label) <= 20);

ALTER TABLE public.session_records ADD COLUMN IF NOT EXISTS contract_id uuid REFERENCES public.contracts(id) ON DELETE SET NULL;
ALTER TABLE public.session_records ADD COLUMN IF NOT EXISTS units_approved numeric(6,2);
ALTER TABLE public.session_records ADD COLUMN IF NOT EXISTS units_applied numeric(6,2) CHECK (units_applied IS NULL OR units_applied >= 0);
ALTER TABLE public.session_records ADD COLUMN IF NOT EXISTS is_touchup boolean NOT NULL DEFAULT false;
ALTER TABLE public.session_records ADD COLUMN IF NOT EXISTS extra_reason text CHECK (extra_reason IS NULL OR length(extra_reason) <= 300);
CREATE INDEX IF NOT EXISTS session_records_contract_idx ON public.session_records (contract_id) WHERE contract_id IS NOT NULL;

-- Injetáveis: lote obrigatório ao fechar o atendimento.
CREATE OR REPLACE FUNCTION private.is_injectable(p_name text, p_type text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p_type = 'medication' AND p_name ~* 'hialur.nic|botul.nic|bioestimulador|skinbooster|intradermo|lipol.tic'
$$;
REVOKE EXECUTE ON FUNCTION private.is_injectable(text, text) FROM PUBLIC, anon, authenticated;
UPDATE public.cost_items SET requires_lot = true WHERE NOT requires_lot AND private.is_injectable(name, type);

-- Preenchedores: preço por ml, puxando o ácido hialurônico que já está na lista de materiais.
UPDATE public.treatments t SET unit_cost_item_id = (
  SELECT ci.id FROM public.treatment_cost_items tci JOIN public.cost_items ci ON ci.id = tci.cost_item_id
  WHERE tci.treatment_id = t.id AND ci.type = 'medication' AND ci.name ILIKE '%hialur_nic%' ORDER BY tci.created_at LIMIT 1)
WHERE t.unit_cost_item_id IS NULL AND t.name ILIKE '%preenchimento%';

-- Clínica nova: os materiais do catálogo já chegam com lote obrigatório e o preenchimento por ml.
DO $do$
DECLARE v_def text := pg_get_functiondef('public.apply_catalog_materials(uuid)'::regprocedure); v_new text;
BEGIN
  IF position('is_injectable' IN v_def) > 0 THEN RETURN; END IF;
  v_new := replace(v_def, 'unit_cost, status)', 'unit_cost, status, requires_lot)');
  v_new := replace(v_new, 'mc.reference_cost, ''active''', 'mc.reference_cost, ''active'', private.is_injectable(mc.name, mc.type)');
  v_new := replace(v_new, '  RETURN v_count;', $x$  IF v_name ILIKE '%preenchimento%' THEN
    UPDATE public.treatments SET unit_cost_item_id = (
      SELECT ci.id FROM public.treatment_cost_items tci JOIN public.cost_items ci ON ci.id = tci.cost_item_id
      WHERE tci.treatment_id = p_treatment_id AND ci.type = 'medication' AND ci.name ILIKE '%hialur_nic%' ORDER BY tci.created_at LIMIT 1)
    WHERE id = p_treatment_id AND unit_cost_item_id IS NULL;
  END IF;
  RETURN v_count;$x$);
  IF v_new NOT LIKE '%status, requires_lot)%' OR v_new NOT LIKE '%is_injectable(mc.name%' OR v_new NOT LIKE '%unit_cost_item_id%' THEN
    RAISE EXCEPTION 'apply_catalog_materials mudou: revise a migração.';
  END IF;
  EXECUTE v_new;
END $do$;

-- Mesmo material com dois lotes no mesmo atendimento: uma linha por lote.
DROP INDEX IF EXISTS public.stock_movements_appointment_item_uq;
CREATE UNIQUE INDEX stock_movements_appointment_item_uq
  ON public.stock_movements (appointment_id, cost_item_id, coalesce(lot, '')) WHERE appointment_id IS NOT NULL;
DROP INDEX IF EXISTS public.stock_movements_session_item_uq;
CREATE UNIQUE INDEX stock_movements_session_item_uq
  ON public.stock_movements (session_record_id, cost_item_id, coalesce(lot, '')) WHERE session_record_id IS NOT NULL;

-- ---------- O que a paciente aprova ----------
-- Só acrescenta a quantidade quando existe: o código de integridade das propostas antigas não muda.
CREATE OR REPLACE FUNCTION private.proposal_item_units(p_units numeric, p_label text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_units IS NULL THEN '{}'::jsonb
    ELSE jsonb_build_object('units_per_session', p_units, 'unit_label', coalesce(p_label, 'ml')) END
$$;
REVOKE EXECUTE ON FUNCTION private.proposal_item_units(numeric, text) FROM PUBLIC, anon, authenticated;

DO $do$
DECLARE f regprocedure; v_def text; v_new text;
BEGIN
  FOREACH f IN ARRAY ARRAY['private.proposal_acceptance_snapshot(uuid)', 'public.accept_public_proposal(text,text,text)', 'public.sign_in_person(text,uuid,text,text)']::regprocedure[] LOOP
    v_def := pg_get_functiondef(f);
    CONTINUE WHEN position('proposal_item_units' IN v_def) > 0;
    v_new := replace(v_def, '''unit_price'', pi.unit_price) ORDER BY',
      '''unit_price'', pi.unit_price) || private.proposal_item_units(pi.units_per_session, pi.unit_label) ORDER BY');
    IF v_new = v_def THEN RAISE EXCEPTION 'Função % mudou: revise a migração.', f; END IF;
    EXECUTE v_new;
  END LOOP;
  v_def := pg_get_functiondef('public.get_public_proposal(text)'::regprocedure);
  IF position('units_per_session' IN v_def) = 0 THEN
    v_new := replace(v_def, '''num_sessions'', t.num_sessions',
      '''num_sessions'', t.num_sessions, ''units_per_session'', pi.units_per_session, ''unit_label'', pi.unit_label');
    IF v_new = v_def THEN RAISE EXCEPTION 'get_public_proposal mudou: revise a migração.'; END IF;
    EXECUTE v_new;
  END IF;
END $do$;

-- Linha do tempo do prontuário: identifica o retoque.
DO $do$
DECLARE v_def text; v_new text; v_oid oid;
BEGIN
  SELECT p.oid INTO STRICT v_oid FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'patient_chart';
  v_def := pg_get_functiondef(v_oid);
  IF position('is_touchup' IN v_def) = 0 THEN
    v_new := replace(v_def, '''session_number'', s.session_number,', '''session_number'', s.session_number, ''is_touchup'', s.is_touchup,');
    IF v_new = v_def THEN RAISE EXCEPTION 'patient_chart mudou: revise a migração.'; END IF;
    EXECUTE v_new;
  END IF;
END $do$;

-- ---------- Contrato ----------
-- Sessões usadas: as ligadas ao contrato; as antigas (sem ligação) seguem a regra anterior. Retoque não gasta sessão.
CREATE OR REPLACE FUNCTION private.contract_items_now(p_contract_id uuid)
RETURNS TABLE (treatment_id uuid, name text, contracted integer, used integer, value numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH c AS (SELECT * FROM public.contracts WHERE id = p_contract_id),
  p AS (SELECT pr.* FROM public.proposals pr, c WHERE pr.id = c.proposal_id),
  factor AS (SELECT CASE WHEN coalesce(p.total_amount, 0) > 0 THEN p.final_amount / p.total_amount ELSE 1 END AS f FROM p),
  base AS (
    SELECT pi.treatment_id, t.name, (pi.quantity * greatest(coalesce(t.num_sessions, 1), 1))::int AS sessions,
           round(pi.subtotal * coalesce((SELECT f FROM factor), 1), 2) AS value
    FROM public.proposal_items pi JOIN c ON pi.proposal_id = c.proposal_id LEFT JOIN public.treatments t ON t.id = pi.treatment_id
    UNION ALL
    SELECT a.treatment_id, a.treatment_name, a.sessions_delta, a.value_delta FROM public.contract_item_adjustments a WHERE a.contract_id = p_contract_id
  ),
  agg AS (SELECT b.treatment_id, max(b.name) AS name, sum(b.sessions)::int AS contracted, sum(b.value) AS value FROM base b GROUP BY b.treatment_id)
  SELECT agg.treatment_id, agg.name, agg.contracted,
    (SELECT count(*)::int FROM public.session_records s, c
      WHERE s.patient_id = c.patient_id AND s.treatment_id = agg.treatment_id AND NOT s.is_touchup
        AND (s.contract_id = c.id OR (s.contract_id IS NULL AND s.performed_at >= c.created_at))) AS used,
    agg.value
  FROM agg;
$$;
REVOKE EXECUTE ON FUNCTION private.contract_items_now(uuid) FROM PUBLIC, anon, authenticated;

-- Contrato que cobre o atendimento: o mais antigo com saldo. Retoque: o mais recente com o tratamento.
CREATE OR REPLACE FUNCTION private.attendance_contract(p_clinic uuid, p_patient uuid, p_treatment uuid, p_touchup boolean, p_preferred uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id FROM public.contracts c
  CROSS JOIN LATERAL private.contract_items_now(c.id) i
  WHERE c.clinic_id = p_clinic AND c.patient_id = p_patient AND i.treatment_id = p_treatment AND i.contracted > 0
    AND c.status <> 'cancelled' AND coalesce(c.process_status, '') <> 'cancelled'
    AND CASE WHEN p_touchup THEN i.used > 0 ELSE i.contracted > i.used END
  ORDER BY (c.id = p_preferred) DESC NULLS LAST,
    CASE WHEN p_touchup THEN c.created_at END DESC, c.created_at
  LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION private.attendance_contract(uuid, uuid, uuid, boolean, uuid) FROM PUBLIC, anon, authenticated;

-- Quantidade aprovada para a sessão nº N (a proposta pode ter o mesmo tratamento com quantidades diferentes).
CREATE OR REPLACE FUNCTION private.contract_units(p_contract uuid, p_treatment uuid, p_session integer)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH x AS (
    SELECT pi.units_per_session AS units,
           sum(pi.quantity * greatest(coalesce(t.num_sessions, 1), 1)) OVER (ORDER BY pi.created_at, pi.id) AS upto
    FROM public.contracts c JOIN public.proposal_items pi ON pi.proposal_id = c.proposal_id
    JOIN public.treatments t ON t.id = pi.treatment_id
    WHERE c.id = p_contract AND pi.treatment_id = p_treatment)
  SELECT units FROM x ORDER BY (upto >= greatest(p_session, 1)) DESC,
    CASE WHEN upto >= greatest(p_session, 1) THEN upto END, upto DESC LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION private.contract_units(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;

-- Materiais previstos. O produto vendido por quantidade acompanha os ml e arredonda para cima: seringa aberta é seringa usada.
CREATE OR REPLACE FUNCTION private.attendance_materials(p_clinic uuid, p_treatment uuid, p_units numeric)
RETURNS TABLE (cost_item_id uuid, quantity numeric, scales boolean, per_unit numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT ci.id,
    CASE WHEN ci.id = t.unit_cost_item_id THEN ceil(sum(tci.quantity) * coalesce(p_units, 1)) ELSE sum(tci.quantity) END,
    coalesce(ci.id = t.unit_cost_item_id, false), sum(tci.quantity)
  FROM public.treatments t
  JOIN public.treatment_cost_items tci ON tci.treatment_id = t.id AND tci.quantity > 0
  JOIN public.cost_items ci ON ci.id = tci.cost_item_id AND ci.clinic_id = p_clinic AND ci.type <> 'labor'
  WHERE t.id = p_treatment AND t.clinic_id = p_clinic
  GROUP BY ci.id, t.unit_cost_item_id
$$;
REVOKE EXECUTE ON FUNCTION private.attendance_materials(uuid, uuid, numeric) FROM PUBLIC, anon, authenticated;

-- Situação do atendimento: contrato, número da sessão e quantidade aprovada.
CREATE OR REPLACE FUNCTION private.attendance_context(p_clinic uuid, p_patient uuid, p_treatment uuid, p_touchup boolean, p_preferred uuid)
RETURNS TABLE (contract_id uuid, session_number integer, total_sessions integer, units numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_by_unit boolean;
BEGIN
  contract_id := private.attendance_contract(p_clinic, p_patient, p_treatment, p_touchup, p_preferred);
  IF contract_id IS NOT NULL THEN
    SELECT CASE WHEN p_touchup THEN greatest(i.used, 1) ELSE i.used + 1 END, i.contracted INTO session_number, total_sessions
    FROM private.contract_items_now(contract_id) i WHERE i.treatment_id = p_treatment;
  ELSE
    SELECT count(*)::int + 1 INTO session_number FROM public.session_records s
    WHERE s.patient_id = p_patient AND s.treatment_id = p_treatment AND NOT s.is_touchup;
    total_sessions := session_number;
  END IF;
  SELECT t.unit_cost_item_id IS NOT NULL INTO v_by_unit FROM public.treatments t WHERE t.id = p_treatment;
  units := private.contract_units(contract_id, p_treatment, session_number);
  IF units IS NULL AND v_by_unit THEN units := 1; END IF;
  RETURN NEXT;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.attendance_context(uuid, uuid, uuid, boolean, uuid) FROM PUBLIC, anon, authenticated;

-- ---------- Baixa automática (caminhos antigos) ----------
-- Continua valendo para o aplicativo ainda não atualizado. O fechamento novo grava a própria baixa.
CREATE OR REPLACE FUNCTION public.stock_consume_on_appointment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_units numeric;
BEGIN
  IF current_setting('kynovia.closing_attendance', true) = '1' THEN RETURN NEW; END IF;
  IF NEW.status = 'completed' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'completed') AND NEW.treatment_id IS NOT NULL THEN
    -- Sessão já registrada (e baixada) antes de concluir na agenda: não baixa de novo.
    IF EXISTS (
      SELECT 1 FROM public.stock_movements sm JOIN public.session_records sr ON sr.id = sm.session_record_id
      WHERE sr.appointment_id = NEW.id
    ) THEN
      RETURN NEW;
    END IF;
    SELECT x.units INTO v_units FROM private.attendance_context(NEW.clinic_id, NEW.patient_id, NEW.treatment_id, false, NEW.contract_id) x;
    INSERT INTO public.stock_movements (clinic_id, cost_item_id, kind, quantity, appointment_id, created_by, notes)
    SELECT NEW.clinic_id, m.cost_item_id, 'consumo', -m.quantity, NEW.id, NULL, 'Baixa automática da sessão'
    FROM private.attendance_materials(NEW.clinic_id, NEW.treatment_id, v_units) m
    ON CONFLICT DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'completed' AND NEW.status IS DISTINCT FROM 'completed' THEN
    -- Reabriu: devolve o material, inclusive o que foi baixado pela sessão.
    DELETE FROM public.stock_movements sm WHERE sm.kind = 'consumo'
      AND (sm.appointment_id = NEW.id OR sm.session_record_id IN (SELECT sr.id FROM public.session_records sr WHERE sr.appointment_id = NEW.id));
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.stock_consume_on_session()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.treatment_id IS NULL OR current_setting('kynovia.closing_attendance', true) = '1' THEN RETURN NEW; END IF;
  IF NEW.appointment_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.stock_movements WHERE appointment_id = NEW.appointment_id
  ) THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.stock_movements (clinic_id, cost_item_id, kind, quantity, session_record_id, created_by, notes)
  SELECT NEW.clinic_id, m.cost_item_id, 'consumo', -m.quantity, NEW.id, NULL, 'Baixa automática da sessão'
  FROM private.attendance_materials(NEW.clinic_id, NEW.treatment_id, NEW.units_approved) m
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.stock_consume_on_appointment() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.stock_consume_on_session() FROM PUBLIC, anon, authenticated;

-- Sessão gravada por um caminho antigo também fica ligada ao contrato.
CREATE OR REPLACE FUNCTION private.session_link_contract()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record;
BEGIN
  IF current_setting('kynovia.closing_attendance', true) = '1' THEN RETURN NEW; END IF;
  NEW.contract_id := NULL; NEW.units_approved := NULL;
  IF NEW.treatment_id IS NOT NULL THEN
    SELECT * INTO v FROM private.attendance_context(NEW.clinic_id, NEW.patient_id, NEW.treatment_id, NEW.is_touchup,
      (SELECT a.contract_id FROM public.appointments a WHERE a.id = NEW.appointment_id));
    NEW.contract_id := v.contract_id;
    NEW.units_approved := v.units;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.session_link_contract() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS session_records_link_contract ON public.session_records;
CREATE TRIGGER session_records_link_contract BEFORE INSERT ON public.session_records
  FOR EACH ROW EXECUTE FUNCTION private.session_link_contract();

-- Retoque não abre tarefa de renovação.
DROP TRIGGER IF EXISTS trg_detect_renewal_on_session_record ON public.session_records;
CREATE TRIGGER trg_detect_renewal_on_session_record AFTER INSERT ON public.session_records
  FOR EACH ROW WHEN (NOT NEW.is_touchup) EXECUTE FUNCTION public.detect_renewal_from_session();

-- ---------- Fechar atendimento ----------
-- Dados para abrir a tela já preenchida. Com agendamento, ou paciente + tratamento (sessão sem agenda).
CREATE OR REPLACE FUNCTION public.attendance_prefill(p_appointment_id uuid, p_patient_id uuid DEFAULT NULL, p_treatment_id uuid DEFAULT NULL, p_touchup boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_a public.appointments%ROWTYPE; v_clinic uuid; v_patient uuid; v_treatment uuid; v_x record; v_t public.treatments%ROWTYPE;
BEGIN
  IF p_appointment_id IS NOT NULL THEN
    SELECT * INTO v_a FROM public.appointments WHERE id = p_appointment_id;
    v_clinic := v_a.clinic_id; v_patient := v_a.patient_id; v_treatment := v_a.treatment_id;
  ELSE
    SELECT clinic_id, id INTO v_clinic, v_patient FROM public.patients WHERE id = p_patient_id;
    v_treatment := p_treatment_id;
  END IF;
  IF v_clinic IS NULL OR NOT public.is_clinic_staff(auth.uid(), v_clinic) THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_t FROM public.treatments WHERE id = v_treatment AND clinic_id = v_clinic;
  IF v_patient IS NULL OR v_t.id IS NULL THEN RAISE EXCEPTION 'O atendimento precisa de paciente e tratamento.' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_x FROM private.attendance_context(v_clinic, v_patient, v_treatment, coalesce(p_touchup, false), v_a.contract_id);
  RETURN jsonb_build_object(
    'patient_name', (SELECT full_name FROM public.patients WHERE id = v_patient),
    'treatment_name', v_t.name,
    'closed', EXISTS (SELECT 1 FROM public.session_records WHERE appointment_id = p_appointment_id) AND coalesce(v_a.status::text, '') = 'completed',
    'contract_id', v_x.contract_id,
    'contract_number', (SELECT contract_number FROM public.contracts WHERE id = v_x.contract_id),
    'session_number', v_x.session_number, 'total_sessions', v_x.total_sessions,
    'can_touchup', private.attendance_contract(v_clinic, v_patient, v_treatment, true, v_a.contract_id) IS NOT NULL,
    'by_unit', v_t.unit_cost_item_id IS NOT NULL, 'units', v_x.units, 'unit_label', v_t.unit_label,
    'can_chart', private.is_clinical_staff(v_clinic),
    'materials', coalesce((
      SELECT jsonb_agg(jsonb_build_object('cost_item_id', ci.id, 'name', ci.name, 'brand', ci.brand, 'unit', coalesce(ci.unit, 'un'),
        'quantity', m.quantity, 'scales', m.scales, 'per_unit', m.per_unit, 'requires_lot', ci.requires_lot,
        'lots', coalesce((
          SELECT jsonb_agg(jsonb_build_object('lot', l.lot, 'expiry', l.expiry) ORDER BY l.ends NULLS LAST) FROM (
            SELECT DISTINCT ON (y.lot) y.lot, y.expiry, private.expiry_end(y.expiry) AS ends FROM (
              SELECT pl.lot, pl.expiry FROM public.product_lots pl WHERE pl.clinic_id = v_clinic AND pl.cost_item_id = ci.id
              UNION ALL
              SELECT sm.lot, to_char(sm.expires_at, 'MM/YYYY') FROM public.stock_movements sm
              WHERE sm.cost_item_id = ci.id AND sm.kind = 'entrada' AND sm.lot IS NOT NULL) y
            WHERE coalesce(private.expiry_end(y.expiry), 'infinity'::date) >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
            ORDER BY y.lot, y.expiry NULLS LAST) l), '[]'::jsonb))
        ORDER BY m.scales DESC, ci.requires_lot DESC, ci.name)
      FROM private.attendance_materials(v_clinic, v_treatment, v_x.units) m JOIN public.cost_items ci ON ci.id = m.cost_item_id), '[]'::jsonb));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.attendance_prefill(uuid, uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attendance_prefill(uuid, uuid, uuid, boolean) TO authenticated;

-- Grava tudo ou nada. Repetir o mesmo envio (toque duplo, internet ruim) não duplica: p_session_id identifica o fechamento.
-- p_materials: [{cost_item_id, quantity (baixa), lot, expiry, area}]
CREATE OR REPLACE FUNCTION public.attendance_close(
  p_session_id uuid, p_appointment_id uuid, p_patient_id uuid, p_treatment_id uuid,
  p_materials jsonb, p_units_applied numeric DEFAULT NULL, p_touchup boolean DEFAULT false,
  p_extra_reason text DEFAULT NULL, p_notes text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_a public.appointments%ROWTYPE; v_t public.treatments%ROWTYPE; v_clinic uuid; v_patient uuid; v_treatment uuid;
  v_x record; v_id uuid; v_m jsonb; v_ci public.cost_items%ROWTYPE; v_qty numeric; v_lot text; v_expiry text;
  v_procs jsonb := '[]'; v_lines text[] := '{}'; v_reason text := nullif(btrim(coalesce(p_extra_reason, '')), '');
  v_units numeric := p_units_applied; v_notes text := nullif(btrim(coalesce(p_notes, '')), ''); v_scaled numeric := 0;
  v_first boolean := true; v_applied numeric; v_clinical boolean;
BEGIN
  IF p_session_id IS NULL THEN RAISE EXCEPTION 'Atendimento inválido.' USING ERRCODE = '22023'; END IF;
  IF p_appointment_id IS NOT NULL THEN
    SELECT * INTO v_a FROM public.appointments WHERE id = p_appointment_id FOR UPDATE;
    v_clinic := v_a.clinic_id; v_patient := v_a.patient_id; v_treatment := v_a.treatment_id;
  ELSE
    -- Trava a paciente: dois fechamentos ao mesmo tempo não pegam o mesmo número de sessão.
    SELECT clinic_id, id INTO v_clinic, v_patient FROM public.patients WHERE id = p_patient_id FOR UPDATE;
    v_treatment := p_treatment_id;
  END IF;
  IF v_clinic IS NULL OR NOT public.is_clinic_staff(auth.uid(), v_clinic) THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  IF p_appointment_id IS NOT NULL THEN PERFORM 1 FROM public.patients WHERE id = v_patient FOR UPDATE; END IF;

  -- Anotação clínica fica só no prontuário: a sessão é lida pela recepção e pela paciente.
  v_clinical := private.is_clinical_staff(v_clinic);

  -- Já fechado: devolve o que existe.
  SELECT id INTO v_id FROM public.session_records WHERE id = p_session_id AND clinic_id = v_clinic;
  IF v_id IS NOT NULL THEN RETURN jsonb_build_object('session_id', v_id, 'already', true); END IF;
  IF p_appointment_id IS NOT NULL THEN
    SELECT id INTO v_id FROM public.session_records WHERE appointment_id = p_appointment_id ORDER BY created_at LIMIT 1;
    IF v_id IS NOT NULL AND v_a.status = 'completed' THEN RETURN jsonb_build_object('session_id', v_id, 'already', true); END IF;
    IF v_a.status IN ('cancelled', 'rescheduled', 'no_show') THEN
      RAISE EXCEPTION 'Este agendamento foi cancelado, remarcado ou marcado como falta.' USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT * INTO v_t FROM public.treatments WHERE id = v_treatment AND clinic_id = v_clinic;
  IF v_patient IS NULL OR v_t.id IS NULL THEN RAISE EXCEPTION 'O atendimento precisa de paciente e tratamento.' USING ERRCODE = '22023'; END IF;
  IF jsonb_typeof(coalesce(p_materials, '[]')) <> 'array' OR jsonb_array_length(coalesce(p_materials, '[]')) > 60 THEN
    RAISE EXCEPTION 'Lista de materiais inválida.' USING ERRCODE = '22023';
  END IF;

  -- Do contrato, ou do fechamento anterior quando o atendimento foi reaberto.
  IF v_id IS NOT NULL THEN
    SELECT s.contract_id, s.session_number, s.total_sessions, s.units_approved AS units INTO v_x FROM public.session_records s WHERE s.id = v_id;
  ELSE
    SELECT * INTO v_x FROM private.attendance_context(v_clinic, v_patient, v_treatment, coalesce(p_touchup, false), v_a.contract_id);
  END IF;
  IF coalesce(p_touchup, false) AND v_x.contract_id IS NULL THEN
    RAISE EXCEPTION 'Retoque precisa de um contrato com este tratamento.' USING ERRCODE = '22023';
  END IF;

  IF v_t.unit_cost_item_id IS NULL THEN v_units := NULL;
  ELSE
    IF v_units IS NULL OR v_units < 0 OR v_units > 100 THEN
      RAISE EXCEPTION 'Informe quantos % foram aplicados.', v_t.unit_label USING ERRCODE = '22023';
    END IF;
    IF NOT coalesce(p_touchup, false) AND v_x.contract_id IS NOT NULL AND v_units > coalesce(v_x.units, 1) AND v_reason IS NULL THEN
      RAISE EXCEPTION 'Foi aplicado mais do que o aprovado no contrato. Informe o motivo da cortesia.' USING ERRCODE = '22023';
    END IF;
  END IF;

  PERFORM set_config('kynovia.closing_attendance', '1', true);

  -- O contrato vai para o agendamento antes da sessão: a tarefa de renovação lê de lá.
  IF p_appointment_id IS NOT NULL AND v_x.contract_id IS NOT NULL THEN
    UPDATE public.appointments SET contract_id = v_x.contract_id WHERE id = p_appointment_id;
  END IF;

  IF v_id IS NULL THEN
    v_id := p_session_id;
    INSERT INTO public.session_records (id, clinic_id, appointment_id, patient_id, treatment_id, professional_id, session_number, total_sessions,
      notes, performed_at, contract_id, units_approved, units_applied, is_touchup, extra_reason)
    VALUES (v_id, v_clinic, p_appointment_id, v_patient, v_treatment, v_a.professional_id, v_x.session_number, greatest(v_x.total_sessions, v_x.session_number),
      CASE WHEN NOT v_clinical THEN v_notes END, coalesce(v_a.start_time, now()), v_x.contract_id, v_x.units, v_units, coalesce(p_touchup, false), left(v_reason, 300));
  ELSE
    UPDATE public.session_records SET notes = CASE WHEN NOT v_clinical THEN v_notes END, units_applied = v_units, extra_reason = left(v_reason, 300) WHERE id = v_id;
  END IF;

  -- Troca a baixa automática (se houve) pelo que foi confirmado agora.
  DELETE FROM public.stock_movements WHERE kind = 'consumo' AND (session_record_id = v_id OR appointment_id = p_appointment_id);

  FOR v_m IN SELECT * FROM jsonb_array_elements(coalesce(p_materials, '[]')) LOOP
    SELECT * INTO v_ci FROM public.cost_items WHERE id = (v_m->>'cost_item_id')::uuid AND clinic_id = v_clinic AND type <> 'labor';
    IF v_ci.id IS NULL THEN RAISE EXCEPTION 'Material não é desta clínica.' USING ERRCODE = '22023'; END IF;
    v_qty := coalesce((v_m->>'quantity')::numeric, 0);
    IF v_qty < 0 OR v_qty > 100000 THEN RAISE EXCEPTION 'Quantidade inválida de %.', v_ci.name USING ERRCODE = '22023'; END IF;
    CONTINUE WHEN v_qty = 0;
    v_lot := nullif(left(btrim(coalesce(v_m->>'lot', '')), 60), '');
    v_expiry := nullif(btrim(coalesce(v_m->>'expiry', '')), '');
    IF v_ci.requires_lot AND v_lot IS NULL THEN RAISE EXCEPTION 'Informe o lote de %.', v_ci.name USING ERRCODE = '22023'; END IF;
    IF v_expiry IS NOT NULL AND v_expiry !~ '^(0[1-9]|1[0-2])/[0-9]{4}$' THEN RAISE EXCEPTION 'Validade no formato MM/AAAA.' USING ERRCODE = '22023'; END IF;
    IF v_ci.id = v_t.unit_cost_item_id THEN
      v_qty := ceil(v_qty);
      v_scaled := v_scaled + v_qty;
    END IF;
    INSERT INTO public.stock_movements (clinic_id, cost_item_id, kind, quantity, lot, expires_at, appointment_id, session_record_id, created_by, notes)
    VALUES (v_clinic, v_ci.id, 'consumo', -v_qty, v_lot, private.expiry_end(v_expiry), p_appointment_id, v_id, auth.uid(), 'Atendimento fechado')
    ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RAISE EXCEPTION '% está repetido com o mesmo lote. Junte em uma linha só.', v_ci.name USING ERRCODE = '22023'; END IF;
    v_lines := v_lines || (v_ci.name || ': ' || replace(trim_scale(v_qty)::text, '.', ',') || ' ' || coalesce(v_ci.unit, 'un') || coalesce(' (lote ' || v_lot || ')', ''));
    -- Prontuário: só o que tem lote. Vendido por quantidade: registra os ml aplicados, não as seringas abertas.
    IF v_lot IS NOT NULL THEN
      v_applied := CASE WHEN v_ci.id = v_t.unit_cost_item_id THEN CASE WHEN v_first THEN v_units END ELSE v_qty END;
      IF v_ci.id = v_t.unit_cost_item_id THEN v_first := false; END IF;
      v_procs := v_procs || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('product', v_ci.name, 'cost_item_id', v_ci.id, 'brand', v_ci.brand,
        'lot', v_lot, 'expiry', v_expiry, 'quantity', v_applied,
        'unit', CASE WHEN v_applied IS NULL THEN NULL WHEN v_ci.id = v_t.unit_cost_item_id THEN v_t.unit_label ELSE v_ci.unit END, 'area', v_m->>'area')));
    END IF;
  END LOOP;
  IF v_t.unit_cost_item_id IS NOT NULL AND v_units > 0 AND v_scaled = 0 THEN
    RAISE EXCEPTION 'Informe o produto aplicado e o lote.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.session_records SET products_used = nullif(array_to_string(v_lines, E'\n'), '') WHERE id = v_id;

  IF v_clinical AND (v_notes IS NOT NULL OR jsonb_array_length(v_procs) > 0) THEN
    PERFORM public.clinical_note_add(v_patient, coalesce(v_notes, ''), v_procs, p_appointment_id, NULL);
  END IF;

  IF p_appointment_id IS NOT NULL THEN
    UPDATE public.appointments SET status = 'completed', completed_at = coalesce(completed_at, now())
    WHERE id = p_appointment_id;
  END IF;
  PERFORM set_config('kynovia.closing_attendance', '', true);
  RETURN jsonb_build_object('session_id', v_id, 'already', false, 'contract_id', v_x.contract_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.attendance_close(uuid, uuid, uuid, uuid, jsonb, numeric, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attendance_close(uuid, uuid, uuid, uuid, jsonb, numeric, boolean, text, text) TO authenticated;
