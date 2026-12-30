-- Condições de recebimento completas: Pix, débito, crédito parcela a parcela, por bandeira e com data de início.
-- 1) payment_terminals passa a guardar maquininhas ('terminal') e contas que recebem Pix direto ('account').
-- 2) As taxas ficam em payment_terminal_rates. Cada mudança é uma tabela nova, que vale da data em diante.
--    Venda já registrada guarda a própria taxa e não muda.
-- 3) Pix com conta ou maquininha escolhida também gera recebível (bruto, taxa, líquido e data).
-- As colunas antigas de taxa em payment_terminals (debit_fee, credit_*_fee) deixam de ser usadas.

ALTER TABLE public.payment_terminals
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'terminal' CHECK (kind IN ('terminal', 'account')),
  ADD COLUMN IF NOT EXISTS pix_days integer NOT NULL DEFAULT 0 CHECK (pix_days BETWEEN 0 AND 30),
  ADD COLUMN IF NOT EXISTS deposit_account_id uuid REFERENCES public.payment_terminals(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS payment_terminals_deposit_idx ON public.payment_terminals (deposit_account_id) WHERE deposit_account_id IS NOT NULL;

ALTER TABLE public.card_receivables
  ADD COLUMN IF NOT EXISTS brand text,
  ADD COLUMN IF NOT EXISTS deposit_account_id uuid REFERENCES public.payment_terminals(id) ON DELETE SET NULL,
  -- Pix que cai na hora: entra como recebido sozinho, sem ninguém confirmar.
  ADD COLUMN IF NOT EXISTS auto_received boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS card_receivables_deposit_idx ON public.card_receivables (deposit_account_id) WHERE deposit_account_id IS NOT NULL;
ALTER TABLE public.card_receivables DROP CONSTRAINT IF EXISTS card_receivables_card_type_check;
ALTER TABLE public.card_receivables ADD CONSTRAINT card_receivables_card_type_check CHECK (card_type IN ('credit', 'debit', 'pix'));

CREATE TABLE IF NOT EXISTS public.payment_terminal_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  terminal_id uuid NOT NULL REFERENCES public.payment_terminals(id) ON DELETE CASCADE,
  valid_from date NOT NULL,
  -- 'all' = taxa geral. As outras linhas são exceções da bandeira.
  brand text NOT NULL DEFAULT 'all' CHECK (brand IN ('all', 'visa', 'mastercard', 'elo', 'amex', 'hipercard', 'other')),
  -- Vazio = não aceita esta forma. credit_fees[n] = taxa em n vezes; o tamanho da lista é o máximo de parcelas.
  pix_fee numeric(6,3) CHECK (pix_fee BETWEEN 0 AND 100),
  debit_fee numeric(6,3) CHECK (debit_fee BETWEEN 0 AND 100),
  credit_fees numeric(6,3)[] CHECK (credit_fees IS NULL OR (cardinality(credit_fees) BETWEEN 1 AND 24
    AND array_position(credit_fees, NULL) IS NULL AND 0 <= ALL (credit_fees) AND 100 >= ALL (credit_fees))),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (terminal_id, valid_from, brand)
);
CREATE INDEX IF NOT EXISTS payment_terminal_rates_clinic_idx ON public.payment_terminal_rates (clinic_id);
ALTER TABLE public.payment_terminal_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff views terminal rates" ON public.payment_terminal_rates FOR SELECT TO authenticated
  USING (public.is_clinic_staff((SELECT auth.uid()), clinic_id));
REVOKE ALL ON public.payment_terminal_rates FROM anon, authenticated;
GRANT SELECT ON public.payment_terminal_rates TO authenticated;
GRANT ALL ON public.payment_terminal_rates TO service_role;

-- Maquininhas já cadastradas: as três faixas viram 12 parcelas.
INSERT INTO public.payment_terminal_rates (clinic_id, terminal_id, valid_from, debit_fee, credit_fees)
SELECT t.clinic_id, t.id, (t.created_at AT TIME ZONE 'America/Sao_Paulo')::date, t.debit_fee,
  ARRAY[t.credit_1_fee] || array_fill(t.credit_2_6_fee, ARRAY[5]) || array_fill(t.credit_7_12_fee, ARRAY[6])
FROM public.payment_terminals t
ON CONFLICT DO NOTHING;

-- Cadastro e taxas são gravados juntos, só pela função abaixo.
DROP POLICY IF EXISTS "Finance adds terminals" ON public.payment_terminals;
DROP POLICY IF EXISTS "Finance edits terminals" ON public.payment_terminals;
REVOKE INSERT, UPDATE ON public.payment_terminals FROM anon, authenticated;

-- p_rates: [{brand, pix_fee, debit_fee, credit_fees: []}] ou NULL quando as taxas não mudaram.
CREATE OR REPLACE FUNCTION public.save_payment_terminal(p_clinic_id uuid, p_terminal_id uuid, p_data jsonb, p_rates jsonb DEFAULT NULL, p_valid_from date DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid; v_kind text; v_account uuid := nullif(p_data->>'deposit_account_id', '')::uuid;
  v_from date := coalesce(p_valid_from, (now() AT TIME ZONE 'America/Sao_Paulo')::date);
BEGIN
  IF NOT public.has_menu_access(auth.uid(), p_clinic_id, 'finance_contracts.view') THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  IF p_terminal_id IS NULL THEN
    v_kind := coalesce(p_data->>'kind', 'terminal');
    IF p_rates IS NULL THEN RAISE EXCEPTION 'Informe as taxas.' USING ERRCODE = '22023'; END IF;
  ELSE
    SELECT t.kind INTO v_kind FROM public.payment_terminals t WHERE t.id = p_terminal_id AND t.clinic_id = p_clinic_id FOR UPDATE;
    IF v_kind IS NULL THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  END IF;
  IF v_kind = 'account' THEN v_account := NULL; END IF;
  IF v_account IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.payment_terminals a WHERE a.id = v_account AND a.clinic_id = p_clinic_id AND a.kind = 'account') THEN
    RAISE EXCEPTION 'Escolha uma conta da clínica.' USING ERRCODE = '22023';
  END IF;

  IF p_terminal_id IS NULL THEN
    INSERT INTO public.payment_terminals (clinic_id, kind, name, active, credit_mode, advance_days, debit_days, pix_days, deposit_account_id)
    VALUES (p_clinic_id, v_kind, trim(p_data->>'name'), coalesce((p_data->>'active')::boolean, true), coalesce(p_data->>'credit_mode', 'advance'),
      coalesce((p_data->>'advance_days')::int, 1), coalesce((p_data->>'debit_days')::int, 1), coalesce((p_data->>'pix_days')::int, 0), v_account)
    RETURNING id INTO v_id;
  ELSE
    v_id := p_terminal_id;
    UPDATE public.payment_terminals t SET name = trim(p_data->>'name'), active = coalesce((p_data->>'active')::boolean, t.active),
      credit_mode = coalesce(p_data->>'credit_mode', t.credit_mode), advance_days = coalesce((p_data->>'advance_days')::int, t.advance_days),
      debit_days = coalesce((p_data->>'debit_days')::int, t.debit_days), pix_days = coalesce((p_data->>'pix_days')::int, t.pix_days),
      deposit_account_id = v_account, updated_at = now() WHERE t.id = v_id;
  END IF;

  IF p_rates IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_rates) r WHERE coalesce(r->>'brand', 'all') = 'all'
        AND (jsonb_typeof(r->'pix_fee') = 'number' OR (v_kind = 'terminal' AND (jsonb_typeof(r->'debit_fee') = 'number' OR jsonb_typeof(r->'credit_fees') = 'array')))) THEN
      RAISE EXCEPTION 'Preencha a taxa de pelo menos uma forma de pagamento.' USING ERRCODE = '22023';
    END IF;
    DELETE FROM public.payment_terminal_rates WHERE terminal_id = v_id AND valid_from = v_from;
    INSERT INTO public.payment_terminal_rates (clinic_id, terminal_id, valid_from, brand, pix_fee, debit_fee, credit_fees)
    SELECT p_clinic_id, v_id, v_from, coalesce(r->>'brand', 'all'),
      CASE WHEN coalesce(r->>'brand', 'all') = 'all' THEN (r->>'pix_fee')::numeric END,
      CASE WHEN v_kind = 'terminal' THEN (r->>'debit_fee')::numeric END,
      CASE WHEN v_kind = 'terminal' AND jsonb_typeof(r->'credit_fees') = 'array'
        THEN (SELECT array_agg(f.value::numeric ORDER BY f.ordinality) FROM jsonb_array_elements_text(r->'credit_fees') WITH ORDINALITY f) END
    FROM jsonb_array_elements(p_rates) r;
  END IF;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.save_payment_terminal(uuid, uuid, jsonb, jsonb, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_payment_terminal(uuid, uuid, jsonb, jsonb, date) TO authenticated;

-- Taxa que valia no dia da venda. Venda anterior à primeira tabela usa a primeira.
CREATE OR REPLACE FUNCTION private.terminal_fee(p_terminal_id uuid, p_type text, p_n int, p_brand text, p_date date)
RETURNS numeric
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_from date; x public.payment_terminal_rates%ROWTYPE; v_fee numeric;
BEGIN
  SELECT coalesce(max(valid_from) FILTER (WHERE valid_from <= p_date), min(valid_from)) INTO v_from
    FROM public.payment_terminal_rates WHERE terminal_id = p_terminal_id;
  IF p_type <> 'pix' AND p_brand IS NULL AND EXISTS (SELECT 1 FROM public.payment_terminal_rates WHERE terminal_id = p_terminal_id AND valid_from = v_from AND brand <> 'all') THEN
    RAISE EXCEPTION 'Escolha a bandeira do cartão.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO x FROM public.payment_terminal_rates WHERE terminal_id = p_terminal_id AND valid_from = v_from
    AND brand IN ('all', CASE WHEN p_type = 'pix' THEN 'all' ELSE p_brand END) ORDER BY (brand = 'all') LIMIT 1;
  v_fee := CASE p_type WHEN 'pix' THEN x.pix_fee WHEN 'debit' THEN x.debit_fee ELSE x.credit_fees[greatest(p_n, 1)] END;
  IF v_fee IS NULL THEN
    RAISE EXCEPTION 'Cadastre a taxa de % desta maquininha.', CASE p_type WHEN 'pix' THEN 'Pix' WHEN 'debit' THEN 'débito' ELSE format('crédito em %sx', p_n) END USING ERRCODE = '22023';
  END IF;
  RETURN v_fee;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.terminal_fee(uuid, text, int, text, date) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.register_card_sale(uuid, uuid, text, integer, date);
CREATE FUNCTION public.register_card_sale(p_installment_id uuid, p_terminal_id uuid, p_card_type text, p_installments integer, p_sale_date date, p_brand text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_inst public.contract_installments%ROWTYPE; t public.payment_terminals%ROWTYPE;
  v_sale uuid := gen_random_uuid(); v_gross numeric(12,2); v_fee_pct numeric; v_fee numeric(12,2); v_net numeric(12,2);
  v_n int := greatest(coalesce(p_installments, 1), 1); i int; v_part_gross numeric(12,2); v_part_fee numeric(12,2);
BEGIN
  SELECT * INTO v_inst FROM public.contract_installments WHERE id = p_installment_id FOR UPDATE;
  IF v_inst.id IS NULL OR NOT public.has_menu_access(auth.uid(), v_inst.clinic_id, 'finance_contracts.view') THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  IF v_inst.status <> 'previsto' THEN RAISE EXCEPTION 'Esta parcela não está em aberto.' USING ERRCODE = '22023'; END IF;
  SELECT * INTO t FROM public.payment_terminals WHERE id = p_terminal_id AND clinic_id = v_inst.clinic_id AND active AND kind = 'terminal';
  -- Sem maquininha cadastrada a venda também quita tudo; só não há taxa nem recebível para acompanhar.
  IF t.id IS NULL AND (p_terminal_id IS NOT NULL OR EXISTS (SELECT 1 FROM public.payment_terminals x WHERE x.clinic_id = v_inst.clinic_id AND x.active AND x.kind = 'terminal')) THEN RAISE EXCEPTION 'Escolha uma maquininha da clínica.' USING ERRCODE = '22023'; END IF;
  IF p_card_type NOT IN ('credit', 'debit') THEN RAISE EXCEPTION 'Tipo de cartão inválido.' USING ERRCODE = '22023'; END IF;
  IF p_card_type = 'debit' THEN v_n := 1; END IF;
  IF v_n > 24 THEN RAISE EXCEPTION 'Até 24 parcelas.' USING ERRCODE = '22023'; END IF;
  IF p_sale_date IS NULL OR p_sale_date > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'Data da venda inválida.' USING ERRCODE = '22023'; END IF;

  -- Parcelas cobertas: todas as em aberto da mesma forma de pagamento do contrato (ou só esta, em contratos antigos).
  CREATE TEMP TABLE IF NOT EXISTS _sale_inst (id uuid, amount numeric) ON COMMIT DROP;
  DELETE FROM _sale_inst;
  INSERT INTO _sale_inst SELECT id, amount FROM public.contract_installments
   WHERE contract_id = v_inst.contract_id AND status = 'previsto'
     AND (id = v_inst.id OR (v_inst.payment_method_id IS NOT NULL AND payment_method_id = v_inst.payment_method_id));
  SELECT sum(amount) INTO v_gross FROM _sale_inst;

  UPDATE public.contract_installments ci SET status = 'pago', paid_at = p_sale_date, paid_amount = ci.amount, paid_method = p_card_type, card_sale_id = v_sale,
    -- O caixa ignora parcelas com 'Cartão (' (entram pelo recebível). Sem maquininha não há recebível: o texto é outro.
    notes = CASE WHEN t.id IS NULL THEN format('Venda no cartão em %sx, sem maquininha cadastrada', v_n)
      ELSE format('Cartão (%s) %sx · %s', CASE WHEN p_card_type = 'debit' THEN 'débito' ELSE 'crédito' END, v_n, t.name) END
  WHERE ci.id IN (SELECT id FROM _sale_inst);

  IF t.id IS NULL THEN RETURN v_sale; END IF;

  v_fee_pct := private.terminal_fee(t.id, p_card_type, v_n, p_brand, p_sale_date);
  v_fee := round(v_gross * v_fee_pct / 100, 2);
  v_net := v_gross - v_fee;

  IF p_card_type = 'debit' OR t.credit_mode = 'advance' THEN
    INSERT INTO public.card_receivables (clinic_id, contract_id, sale_id, terminal_id, terminal_name, card_type, sale_date, installments_count, number, gross, fee_percent, fee_amount, net, expected_date, brand, deposit_account_id)
    VALUES (v_inst.clinic_id, v_inst.contract_id, v_sale, t.id, t.name, p_card_type, p_sale_date, v_n, 1, v_gross, v_fee_pct, v_fee, v_net,
      p_sale_date + CASE WHEN p_card_type = 'debit' THEN t.debit_days ELSE t.advance_days END, p_brand, t.deposit_account_id);
  ELSE
    FOR i IN 1..v_n LOOP
      v_part_gross := CASE WHEN i = v_n THEN v_gross - round(v_gross / v_n, 2) * (v_n - 1) ELSE round(v_gross / v_n, 2) END;
      v_part_fee := CASE WHEN i = v_n THEN v_fee - round(v_fee / v_n, 2) * (v_n - 1) ELSE round(v_fee / v_n, 2) END;
      INSERT INTO public.card_receivables (clinic_id, contract_id, sale_id, terminal_id, terminal_name, card_type, sale_date, installments_count, number, gross, fee_percent, fee_amount, net, expected_date, brand, deposit_account_id)
      VALUES (v_inst.clinic_id, v_inst.contract_id, v_sale, t.id, t.name, p_card_type, p_sale_date, v_n, i, v_part_gross, v_fee_pct, v_part_fee, v_part_gross - v_part_fee, p_sale_date + 30 * i, p_brand, t.deposit_account_id);
    END LOOP;
  END IF;
  RETURN v_sale;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_card_sale(uuid, uuid, text, integer, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_card_sale(uuid, uuid, text, integer, date, text) TO authenticated;
DROP FUNCTION IF EXISTS private.terminal_fee(public.payment_terminals, text, int);

-- Pix recebido em uma conta ou maquininha: quita só esta parcela, com taxa e prazo próprios.
CREATE OR REPLACE FUNCTION public.register_pix_payment(p_installment_id uuid, p_terminal_id uuid, p_amount numeric, p_paid_at date)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.contract_installments%ROWTYPE; t public.payment_terminals%ROWTYPE; v_sale uuid := gen_random_uuid();
  v_gross numeric(12,2) := round(p_amount, 2); v_pct numeric; v_fee numeric(12,2);
BEGIN
  SELECT * INTO v FROM public.contract_installments WHERE id = p_installment_id FOR UPDATE;
  IF v.id IS NULL OR NOT public.has_menu_access(auth.uid(), v.clinic_id, 'finance_contracts.view') THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  IF v.status <> 'previsto' THEN RAISE EXCEPTION 'Esta parcela não está em aberto.' USING ERRCODE = '22023'; END IF;
  SELECT * INTO t FROM public.payment_terminals WHERE id = p_terminal_id AND clinic_id = v.clinic_id AND active;
  IF t.id IS NULL THEN RAISE EXCEPTION 'Escolha onde o Pix caiu.' USING ERRCODE = '22023'; END IF;
  IF v_gross IS NULL OR v_gross <= 0 THEN RAISE EXCEPTION 'Informe o valor recebido.' USING ERRCODE = '22023'; END IF;
  IF p_paid_at IS NULL OR p_paid_at > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'Data do pagamento inválida.' USING ERRCODE = '22023'; END IF;
  v_pct := private.terminal_fee(t.id, 'pix', 1, NULL, p_paid_at);
  v_fee := round(v_gross * v_pct / 100, 2);
  -- 'Pix (' no texto: o caixa conta pelo recebível (líquido), não pela parcela.
  UPDATE public.contract_installments SET status = 'pago', paid_at = p_paid_at, paid_amount = v_gross, paid_method = 'pix', card_sale_id = v_sale,
    notes = format('Pix (%s)', t.name) WHERE id = v.id;
  INSERT INTO public.card_receivables (clinic_id, contract_id, sale_id, terminal_id, terminal_name, card_type, sale_date, gross, fee_percent, fee_amount, net, expected_date,
    status, received_at, auto_received, deposit_account_id)
  VALUES (v.clinic_id, v.contract_id, v_sale, t.id, t.name, 'pix', p_paid_at, v_gross, v_pct, v_fee, v_gross - v_fee, p_paid_at + t.pix_days,
    CASE WHEN t.pix_days = 0 THEN 'received' ELSE 'expected' END, CASE WHEN t.pix_days = 0 THEN p_paid_at END, t.pix_days = 0,
    CASE WHEN t.kind = 'account' THEN t.id ELSE t.deposit_account_id END);
  RETURN v_sale;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_pix_payment(uuid, uuid, numeric, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_pix_payment(uuid, uuid, numeric, date) TO authenticated;

-- Corrigir baixa: o Pix que entrou sozinho como recebido também pode ser desfeito.
CREATE OR REPLACE FUNCTION public.correct_installment_payment(p_installment_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v public.contract_installments%ROWTYPE;
BEGIN
  SELECT * INTO v FROM public.contract_installments WHERE id = p_installment_id FOR UPDATE;
  IF v.id IS NULL OR NOT public.has_menu_access(auth.uid(), v.clinic_id, 'finance_contracts.view') THEN
    RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501';
  END IF;
  IF v.status <> 'pago' THEN RAISE EXCEPTION 'Esta parcela não está paga.' USING ERRCODE = '22023'; END IF;
  IF length(trim(coalesce(p_reason, ''))) < 5 THEN RAISE EXCEPTION 'Informe o motivo da correção.' USING ERRCODE = '22023'; END IF;
  PERFORM set_config('app.payment_correction_reason', trim(p_reason), true);
  IF v.card_sale_id IS NULL THEN
    UPDATE public.contract_installments SET status = 'previsto', paid_at = NULL, paid_amount = NULL, paid_method = NULL WHERE id = v.id;
  ELSE
    PERFORM 1 FROM public.card_receivables WHERE sale_id = v.card_sale_id AND clinic_id = v.clinic_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.card_receivables WHERE sale_id = v.card_sale_id AND clinic_id = v.clinic_id AND (kind = 'reversal' OR (status = 'received' AND NOT auto_received))) THEN
      RAISE EXCEPTION 'O dinheiro desta venda já caiu ou foi estornado. Use o estorno da venda.' USING ERRCODE = '22023';
    END IF;
    UPDATE public.contract_installments SET status = 'previsto', paid_at = NULL, paid_amount = NULL, paid_method = NULL, card_sale_id = NULL, notes = NULL
     WHERE contract_id = v.contract_id AND card_sale_id = v.card_sale_id AND status = 'pago';
    UPDATE public.card_receivables SET status = 'cancelled', received_at = NULL, auto_received = false, fee_amount = 0, net = gross, reason = 'Baixa corrigida: ' || left(trim(p_reason), 300)
     WHERE sale_id = v.card_sale_id AND clinic_id = v.clinic_id AND (status = 'expected' OR auto_received);
  END IF;
  PERFORM set_config('app.payment_correction_reason', '', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.correct_installment_payment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.correct_installment_payment(uuid, text) TO authenticated;

-- Pix com recebível não é "venda no cartão" na lista de notas.
CREATE OR REPLACE FUNCTION public.fiscal_pending_payments(p_clinic_id uuid, p_start date, p_end date)
RETURNS TABLE (installment_id uuid, contract_id uuid, contract_number text, patient_id uuid, patient_name text,
  installment_number integer, installments_count integer, paid_at date, amount numeric,
  taker_name text, taker_cpf text, service_code text, last_error text, card_installments integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.has_menu_access(auth.uid(), p_clinic_id, 'finance_contracts.view') THEN
    RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH receipts AS (
    SELECT (array_agg(ci.id ORDER BY ci.installment_number, ci.id))[1] AS id, array_agg(ci.id) AS ids, ci.contract_id AS cid,
      min(ci.installment_number)::int AS num, max(ci.installments_count)::int AS cnt, max(ci.paid_at)::date AS paid,
      sum(coalesce(ci.paid_amount, ci.amount))::numeric AS total,
      CASE WHEN ci.card_sale_id IS NOT NULL AND max(ci.paid_method) <> 'pix' THEN count(*)::int END AS card_parts
    FROM public.contract_installments ci
    WHERE ci.clinic_id = p_clinic_id AND ci.status = 'pago' AND ci.paid_at BETWEEN p_start AND p_end
    GROUP BY ci.contract_id, ci.card_sale_id, CASE WHEN ci.card_sale_id IS NULL THEN ci.id END
  )
  SELECT r.id, c.id, c.contract_number::text, c.patient_id, p.full_name::text, r.num, r.cnt, r.paid, r.total,
    k.name, k.cpf, private.fiscal_service_code(c.id),
    (SELECT f.error_message FROM public.fiscal_invoices f WHERE f.installment_id = ANY (r.ids) AND coalesce(f.provider_environment, f.environment) = s.environment ORDER BY f.created_at DESC LIMIT 1),
    r.card_parts
  FROM receipts r
  JOIN public.contracts c ON c.id = r.cid
  JOIN public.patients p ON p.id = c.patient_id
  JOIN public.clinic_fiscal_settings s ON s.clinic_id = p_clinic_id
  CROSS JOIN LATERAL private.fiscal_taker(c.id) k
  WHERE r.total > 0
    AND NOT EXISTS (SELECT 1 FROM public.fiscal_invoices f WHERE f.installment_id = ANY (r.ids) AND coalesce(f.provider_environment, f.environment) = s.environment
      AND f.status NOT IN ('error', 'cancelled'))
  ORDER BY r.paid DESC, p.full_name;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.fiscal_pending_payments(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fiscal_pending_payments(uuid, date, date) TO authenticated;
