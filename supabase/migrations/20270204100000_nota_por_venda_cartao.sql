-- Venda no cartão parcelada = um recebimento = uma nota fiscal.
-- O parcelamento é entre a paciente e a operadora; a clínica recebe a venda inteira.
-- 1) As parcelas quitadas na mesma venda ficam ligadas (card_sale_id).
-- 2) A nota sai uma vez, com a soma da venda. Pix, boleto e dinheiro continuam uma nota por pagamento.
-- 3) Sem maquininha cadastrada, a venda no cartão também quita todas as parcelas dessa forma de pagamento.
-- 4) Corrigir a baixa de uma venda no cartão desfaz a venda inteira.

ALTER TABLE public.contract_installments ADD COLUMN IF NOT EXISTS card_sale_id uuid;
CREATE INDEX IF NOT EXISTS contract_installments_card_sale_idx ON public.contract_installments (card_sale_id) WHERE card_sale_id IS NOT NULL;

-- Vendas já registradas: liga só quando há uma única venda possível para a parcela.
UPDATE public.contract_installments ci SET card_sale_id = s.sale_id
FROM (
  SELECT contract_id, sale_date, card_type, (array_agg(DISTINCT sale_id))[1] AS sale_id
  FROM public.card_receivables WHERE kind = 'sale' AND contract_id IS NOT NULL
  GROUP BY contract_id, sale_date, card_type HAVING count(DISTINCT sale_id) = 1
) s
WHERE ci.card_sale_id IS NULL AND ci.status = 'pago' AND ci.contract_id = s.contract_id
  AND ci.paid_at = s.sale_date AND ci.paid_method = s.card_type AND ci.notes LIKE 'Cartão (%';

-- Parcelas do mesmo recebimento: as da venda no cartão, ou só a própria.
CREATE OR REPLACE FUNCTION private.fiscal_group(p_installment_id uuid)
RETURNS SETOF public.contract_installments
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT g.* FROM public.contract_installments i
  JOIN public.contract_installments g ON g.id = i.id
    OR (g.contract_id = i.contract_id AND g.card_sale_id = i.card_sale_id AND g.status = 'pago' AND i.status = 'pago')
  WHERE i.id = p_installment_id;
$$;
REVOKE EXECUTE ON FUNCTION private.fiscal_group(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.register_card_sale(p_installment_id uuid, p_terminal_id uuid, p_card_type text, p_installments integer, p_sale_date date)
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
  SELECT * INTO t FROM public.payment_terminals WHERE id = p_terminal_id AND clinic_id = v_inst.clinic_id AND active;
  -- Sem maquininha cadastrada a venda também quita tudo; só não há taxa nem recebível para acompanhar.
  IF t.id IS NULL AND (p_terminal_id IS NOT NULL OR EXISTS (SELECT 1 FROM public.payment_terminals x WHERE x.clinic_id = v_inst.clinic_id AND x.active)) THEN RAISE EXCEPTION 'Escolha uma maquininha da clínica.' USING ERRCODE = '22023'; END IF;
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

  v_fee_pct := private.terminal_fee(t, p_card_type, v_n);
  v_fee := round(v_gross * v_fee_pct / 100, 2);
  v_net := v_gross - v_fee;

  IF p_card_type = 'debit' OR t.credit_mode = 'advance' THEN
    INSERT INTO public.card_receivables (clinic_id, contract_id, sale_id, terminal_id, terminal_name, card_type, sale_date, installments_count, number, gross, fee_percent, fee_amount, net, expected_date)
    VALUES (v_inst.clinic_id, v_inst.contract_id, v_sale, t.id, t.name, p_card_type, p_sale_date, v_n, 1, v_gross, v_fee_pct, v_fee, v_net,
      p_sale_date + CASE WHEN p_card_type = 'debit' THEN t.debit_days ELSE t.advance_days END);
  ELSE
    FOR i IN 1..v_n LOOP
      v_part_gross := CASE WHEN i = v_n THEN v_gross - round(v_gross / v_n, 2) * (v_n - 1) ELSE round(v_gross / v_n, 2) END;
      v_part_fee := CASE WHEN i = v_n THEN v_fee - round(v_fee / v_n, 2) * (v_n - 1) ELSE round(v_fee / v_n, 2) END;
      INSERT INTO public.card_receivables (clinic_id, contract_id, sale_id, terminal_id, terminal_name, card_type, sale_date, installments_count, number, gross, fee_percent, fee_amount, net, expected_date)
      VALUES (v_inst.clinic_id, v_inst.contract_id, v_sale, t.id, t.name, p_card_type, p_sale_date, v_n, i, v_part_gross, v_fee_pct, v_part_fee, v_part_gross - v_part_fee, p_sale_date + 30 * i);
    END LOOP;
  END IF;
  RETURN v_sale;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_card_sale(uuid, uuid, text, integer, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_card_sale(uuid, uuid, text, integer, date) TO authenticated;

-- Corrigir baixa. Venda no cartão volta inteira, e os recebíveis lançados por engano são cancelados (sem taxa no DRE).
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
    IF EXISTS (SELECT 1 FROM public.card_receivables WHERE sale_id = v.card_sale_id AND clinic_id = v.clinic_id AND (kind = 'reversal' OR status = 'received')) THEN
      RAISE EXCEPTION 'O dinheiro desta venda no cartão já caiu ou foi estornado. Use o estorno da venda no cartão.' USING ERRCODE = '22023';
    END IF;
    UPDATE public.contract_installments SET status = 'previsto', paid_at = NULL, paid_amount = NULL, paid_method = NULL, card_sale_id = NULL, notes = NULL
     WHERE contract_id = v.contract_id AND card_sale_id = v.card_sale_id AND status = 'pago';
    UPDATE public.card_receivables SET status = 'cancelled', fee_amount = 0, net = gross, reason = 'Baixa corrigida: ' || left(trim(p_reason), 300)
     WHERE sale_id = v.card_sale_id AND clinic_id = v.clinic_id AND status = 'expected';
  END IF;
  PERFORM set_config('app.payment_correction_reason', '', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.correct_installment_payment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.correct_installment_payment(uuid, text) TO authenticated;

-- Recebimentos sem nota: a venda no cartão aparece uma vez, com o total. (Muda as colunas: precisa recriar.)
DROP FUNCTION IF EXISTS public.fiscal_pending_payments(uuid, date, date);
CREATE FUNCTION public.fiscal_pending_payments(p_clinic_id uuid, p_start date, p_end date)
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
      CASE WHEN ci.card_sale_id IS NOT NULL THEN count(*)::int END AS card_parts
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

-- Reserva a nota (antes de falar com o emissor). Valor, quem paga e data vêm do banco, nunca da tela.
CREATE OR REPLACE FUNCTION public.fiscal_invoice_prepare(p_installment_id uuid, p_description text, p_service_code text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_i public.contract_installments%ROWTYPE; v_s public.clinic_fiscal_settings%ROWTYPE; v_c public.contracts%ROWTYPE;
  v_name text; v_cpf text; v_code text; v_desc text; v_id uuid; v_amount numeric(12,2);
BEGIN
  SELECT * INTO v_i FROM public.contract_installments WHERE id = p_installment_id FOR UPDATE;
  IF v_i.id IS NULL OR NOT public.has_menu_access(auth.uid(), v_i.clinic_id, 'finance_contracts.view') THEN
    RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501';
  END IF;
  -- Venda no cartão: a nota é da venda inteira e fica presa à primeira parcela (a trava impede duas ao mesmo tempo).
  IF v_i.card_sale_id IS NOT NULL THEN
    SELECT * INTO v_i FROM public.contract_installments
     WHERE id = (SELECT g.id FROM private.fiscal_group(p_installment_id) g ORDER BY g.installment_number, g.id LIMIT 1) FOR UPDATE;
  END IF;
  SELECT sum(coalesce(g.paid_amount, g.amount)) INTO v_amount FROM private.fiscal_group(v_i.id) g;
  SELECT * INTO v_s FROM public.clinic_fiscal_settings WHERE clinic_id = v_i.clinic_id;
  IF v_s.clinic_id IS NULL OR NOT v_s.enabled THEN
    RAISE EXCEPTION 'Ative a nota fiscal em Configurações › Nota fiscal.' USING ERRCODE = '22023';
  END IF;
  IF v_i.status <> 'pago' OR coalesce(v_amount, 0) <= 0 THEN
    RAISE EXCEPTION 'A nota só pode ser emitida depois do pagamento.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.fiscal_invoices f WHERE f.installment_id IN (SELECT g.id FROM private.fiscal_group(v_i.id) g) AND coalesce(f.provider_environment, f.environment) = v_s.environment AND f.status NOT IN ('error', 'cancelled')) THEN
    RAISE EXCEPTION 'Este pagamento já tem nota fiscal.' USING ERRCODE = '23505';
  END IF;
  SELECT * INTO v_c FROM public.contracts WHERE id = v_i.contract_id;
  SELECT k.name, k.cpf INTO v_name, v_cpf FROM private.fiscal_taker(v_i.contract_id) k;
  IF length(coalesce(v_cpf, '')) <> 11 THEN
    RAISE EXCEPTION 'Complete o CPF de % para emitir a nota.', coalesce(v_name, 'quem paga') USING ERRCODE = '22023';
  END IF;
  v_code := coalesce(nullif(regexp_replace(coalesce(p_service_code, ''), '\D', '', 'g'), ''), private.fiscal_service_code(v_i.contract_id));
  IF v_code IS NULL THEN RAISE EXCEPTION 'Este contrato tem tratamentos com códigos diferentes. Escolha o código de serviço.' USING ERRCODE = '22023'; END IF;
  IF v_code !~ '^[0-9]{6}$' THEN RAISE EXCEPTION 'O código de serviço tem 6 números.' USING ERRCODE = '22023'; END IF;
  v_desc := trim(coalesce(p_description, ''));
  IF length(v_desc) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'Escreva a descrição do serviço.' USING ERRCODE = '22023'; END IF;

  INSERT INTO public.fiscal_invoices (clinic_id, patient_id, contract_id, installment_id, environment, amount, competence, service_code, iss_rate, description, taker_name, taker_cpf, created_by)
  VALUES (v_i.clinic_id, v_c.patient_id, v_i.contract_id, v_i.id, v_s.environment, v_amount, coalesce(v_i.paid_at, current_date),
    v_code, v_s.iss_rate, v_desc, trim(v_name), v_cpf, auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.fiscal_invoice_prepare(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fiscal_invoice_prepare(uuid, text, text) TO authenticated;

-- Nenhuma parcela de uma venda com nota de verdade volta para "a receber" antes de cancelar a nota.
CREATE OR REPLACE FUNCTION private.installment_keep_invoiced()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.status = 'pago' AND NEW.status <> 'pago' AND EXISTS (
    SELECT 1 FROM public.fiscal_invoices f JOIN public.contract_installments g ON g.id = f.installment_id
    WHERE (g.id = OLD.id OR (g.contract_id = OLD.contract_id AND g.card_sale_id = OLD.card_sale_id))
      AND coalesce(f.provider_environment, f.environment) = 'producao' AND f.status NOT IN ('error', 'cancelled')) THEN
    RAISE EXCEPTION 'Este pagamento tem nota fiscal. Cancele a nota antes de corrigir a baixa.' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.installment_keep_invoiced() FROM PUBLIC, anon, authenticated;
