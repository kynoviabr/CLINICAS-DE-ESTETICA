-- Fase A: saldo de sessões correto.
-- 1) Congela as sessões do tratamento no dia da venda (proposal_items.sessions_per_unit).
-- 2) Liga cada sessão realizada ao contrato (session_records.contract_id).
-- 3) Cálculo único de saldo no banco (contract_items_now, contract_balances, session_balances).

-- 1) Sessões congeladas por item da proposta
ALTER TABLE public.proposal_items ADD COLUMN IF NOT EXISTS sessions_per_unit integer;
UPDATE public.proposal_items pi
   SET sessions_per_unit = greatest(coalesce((SELECT t.num_sessions FROM public.treatments t WHERE t.id = pi.treatment_id), 1), 1)
 WHERE pi.sessions_per_unit IS NULL;
ALTER TABLE public.proposal_items ALTER COLUMN sessions_per_unit SET NOT NULL;
ALTER TABLE public.proposal_items ALTER COLUMN sessions_per_unit SET DEFAULT 1;

CREATE OR REPLACE FUNCTION private.proposal_item_freeze_sessions()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.treatment_id IS DISTINCT FROM OLD.treatment_id THEN
    NEW.sessions_per_unit := greatest(coalesce(
      (SELECT t.num_sessions FROM public.treatments t WHERE t.id = NEW.treatment_id), 1), 1);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.proposal_item_freeze_sessions() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS proposal_items_freeze_sessions ON public.proposal_items;
CREATE TRIGGER proposal_items_freeze_sessions BEFORE INSERT OR UPDATE OF treatment_id ON public.proposal_items
  FOR EACH ROW EXECUTE FUNCTION private.proposal_item_freeze_sessions();

-- 2) Sessão ligada ao contrato
ALTER TABLE public.session_records ADD COLUMN IF NOT EXISTS contract_id uuid REFERENCES public.contracts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS session_records_contract_idx ON public.session_records (contract_id);

-- Contrato mais antigo, não cancelado, do mesmo paciente, com saldo do tratamento.
-- p_exclude: sessão que está sendo ligada agora (não conta como usada).
CREATE OR REPLACE FUNCTION private.pick_contract_for_session(p_clinic uuid, p_patient uuid, p_treatment uuid, p_at timestamptz)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH cand AS (
    SELECT c.id, c.created_at,
      (SELECT coalesce(sum(pi.quantity * pi.sessions_per_unit), 0) FROM public.proposal_items pi
        WHERE pi.proposal_id = c.proposal_id AND pi.treatment_id = p_treatment)
      + (SELECT coalesce(sum(a.sessions_delta), 0) FROM public.contract_item_adjustments a
          WHERE a.contract_id = c.id AND a.treatment_id = p_treatment) AS contracted,
      (SELECT count(*) FROM public.session_records s WHERE s.contract_id = c.id AND s.treatment_id = p_treatment) AS used
    FROM public.contracts c
    WHERE c.clinic_id = p_clinic AND c.patient_id = p_patient
      AND c.status::text IS DISTINCT FROM 'cancelled' AND c.process_status::text IS DISTINCT FROM 'cancelled'
      AND c.created_at <= p_at
  )
  SELECT id FROM cand WHERE contracted > 0
  ORDER BY (contracted - used > 0) DESC, created_at ASC LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION private.pick_contract_for_session(uuid, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.session_link_contract()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.contract_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = NEW.contract_id AND c.clinic_id = NEW.clinic_id AND c.patient_id = NEW.patient_id) THEN
      RAISE EXCEPTION 'Contrato não pertence a este paciente.' USING ERRCODE = '22023';
    END IF;
  ELSIF NEW.treatment_id IS NOT NULL THEN
    NEW.contract_id := private.pick_contract_for_session(NEW.clinic_id, NEW.patient_id, NEW.treatment_id, coalesce(NEW.performed_at, now()));
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.session_link_contract() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS session_records_link_contract ON public.session_records;
CREATE TRIGGER session_records_link_contract BEFORE INSERT ON public.session_records
  FOR EACH ROW EXECUTE FUNCTION private.session_link_contract();

-- Backfill: sessões antigas, na ordem em que aconteceram, vão para o contrato mais antigo com saldo.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id, clinic_id, patient_id, treatment_id, performed_at FROM public.session_records
           WHERE contract_id IS NULL AND treatment_id IS NOT NULL ORDER BY performed_at, created_at LOOP
    UPDATE public.session_records SET contract_id = private.pick_contract_for_session(r.clinic_id, r.patient_id, r.treatment_id, r.performed_at)
     WHERE id = r.id;
  END LOOP;
END $$;

-- 3) Cálculo único: itens do contrato (sessões congeladas; usadas = ligadas ao contrato)
CREATE OR REPLACE FUNCTION private.contract_items_now(p_contract_id uuid)
RETURNS TABLE (treatment_id uuid, name text, contracted integer, used integer, value numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH c AS (SELECT * FROM public.contracts WHERE id = p_contract_id),
  p AS (SELECT pr.* FROM public.proposals pr, c WHERE pr.id = c.proposal_id),
  factor AS (SELECT CASE WHEN coalesce(p.total_amount, 0) > 0 THEN p.final_amount / p.total_amount ELSE 1 END AS f FROM p),
  base AS (
    SELECT pi.treatment_id, t.name, (pi.quantity * pi.sessions_per_unit)::int AS sessions,
           round(pi.subtotal * coalesce((SELECT f FROM factor), 1), 2) AS value
    FROM public.proposal_items pi JOIN c ON pi.proposal_id = c.proposal_id LEFT JOIN public.treatments t ON t.id = pi.treatment_id
    UNION ALL
    SELECT a.treatment_id, a.treatment_name, a.sessions_delta, a.value_delta FROM public.contract_item_adjustments a WHERE a.contract_id = p_contract_id
  ),
  agg AS (SELECT b.treatment_id, max(b.name) AS name, sum(b.sessions)::int AS contracted, sum(b.value) AS value FROM base b GROUP BY b.treatment_id)
  SELECT agg.treatment_id, agg.name, agg.contracted,
    (SELECT count(*)::int FROM public.session_records s WHERE s.contract_id = p_contract_id AND s.treatment_id = agg.treatment_id) AS used,
    agg.value
  FROM agg;
$$;
REVOKE EXECUTE ON FUNCTION private.contract_items_now(uuid) FROM PUBLIC, anon, authenticated;

-- Saldo de um contrato, para a tela.
CREATE OR REPLACE FUNCTION public.contract_balances(p_contract_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid;
BEGIN
  SELECT clinic_id INTO v_clinic FROM public.contracts WHERE id = p_contract_id;
  IF v_clinic IS NULL OR NOT public.is_clinic_staff(auth.uid(), v_clinic) THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'items', (SELECT coalesce(jsonb_agg(jsonb_build_object('treatment_id', i.treatment_id, 'name', i.name, 'contracted', i.contracted,
              'used', i.used, 'balance', greatest(i.contracted - i.used, 0)) ORDER BY i.name), '[]'::jsonb)
              FROM private.contract_items_now(p_contract_id) i),
    'contracted', (SELECT coalesce(sum(contracted), 0) FROM private.contract_items_now(p_contract_id)),
    'used', (SELECT coalesce(sum(used), 0) FROM private.contract_items_now(p_contract_id)),
    'balance', (SELECT coalesce(sum(greatest(contracted - used, 0)), 0) FROM private.contract_items_now(p_contract_id))
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.contract_balances(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contract_balances(uuid) TO authenticated;

-- Saldo por paciente e tratamento, para a clínica toda.
CREATE OR REPLACE FUNCTION public.session_balances(p_clinic_id uuid)
RETURNS TABLE (patient_id uuid, treatment_id uuid, treatment_name text, contracted integer, performed integer, balance integer, last_performed_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_clinic_staff(auth.uid(), p_clinic_id) THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  WITH per_contract AS (
    SELECT c.patient_id, i.treatment_id, i.name, i.contracted, i.used
    FROM public.contracts c, LATERAL private.contract_items_now(c.id) i
    WHERE c.clinic_id = p_clinic_id AND c.status::text IS DISTINCT FROM 'cancelled' AND c.process_status::text IS DISTINCT FROM 'cancelled'
  ),
  agg AS (
    SELECT pc.patient_id, pc.treatment_id, max(pc.name) AS name, sum(pc.contracted)::int AS contracted,
           sum(greatest(pc.contracted - pc.used, 0))::int AS balance
    FROM per_contract pc GROUP BY pc.patient_id, pc.treatment_id
  ),
  done AS (
    SELECT s.patient_id, s.treatment_id, count(*)::int AS performed, max(s.performed_at) AS last_at
    FROM public.session_records s WHERE s.clinic_id = p_clinic_id AND s.treatment_id IS NOT NULL GROUP BY s.patient_id, s.treatment_id
  )
  SELECT a.patient_id, a.treatment_id, a.name, a.contracted, coalesce(d.performed, 0), a.balance, d.last_at
  FROM agg a LEFT JOIN done d ON d.patient_id = a.patient_id AND d.treatment_id = a.treatment_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.session_balances(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.session_balances(uuid) TO authenticated;

-- Proposta pública: mostra as sessões congeladas, não as atuais do tratamento.
DO $$
DECLARE v_def text; v_new text;
BEGIN
  SELECT pg_get_functiondef('public.get_public_proposal(text)'::regprocedure) INTO v_def;
  v_new := replace(v_def, 't.num_sessions', 'coalesce(pi.sessions_per_unit, t.num_sessions)');
  IF v_new = v_def THEN RAISE EXCEPTION 'get_public_proposal: trecho num_sessions não encontrado'; END IF;
  EXECUTE v_new;
END $$;
