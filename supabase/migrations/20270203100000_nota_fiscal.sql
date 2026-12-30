-- Nota fiscal de serviço (NFS-e), etapa 1.
-- 1) Dados fiscais da clínica (sem chave nem certificado: a chave do emissor fica só nos segredos do servidor).
-- 2) Código de serviço por tratamento (opcional; vazio usa o padrão da clínica).
-- 3) Notas: uma por pagamento recebido, com trava contra duplicidade.
-- 4) Quem grava é o servidor (função nota-fiscal); a tela só pede e lê.

CREATE TABLE IF NOT EXISTS public.clinic_fiscal_settings (
  clinic_id uuid PRIMARY KEY REFERENCES public.clinics(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  environment text NOT NULL DEFAULT 'homologacao' CHECK (environment IN ('homologacao', 'producao')),
  tax_regime text NOT NULL DEFAULT 'simples' CHECK (tax_regime IN ('simples', 'mei', 'normal')),
  municipal_registration text CHECK (length(municipal_registration) <= 20),
  service_code text CHECK (service_code ~ '^[0-9]{6}$'),
  service_description text NOT NULL DEFAULT 'Serviços de estética' CHECK (length(trim(service_description)) BETWEEN 5 AND 300),
  iss_rate numeric(5,2) CHECK (iss_rate BETWEEN 0 AND 5),
  updated_by uuid DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT clinic_fiscal_settings_complete CHECK (NOT enabled OR (service_code IS NOT NULL AND iss_rate IS NOT NULL))
);
ALTER TABLE public.clinic_fiscal_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Finance views fiscal settings" ON public.clinic_fiscal_settings FOR SELECT TO authenticated
  USING (public.has_menu_access((SELECT auth.uid()), clinic_id, 'finance_contracts.view'));
CREATE POLICY "Admin creates fiscal settings" ON public.clinic_fiscal_settings FOR INSERT TO authenticated
  WITH CHECK (public.has_clinic_role((SELECT auth.uid()), clinic_id, 'admin'));
CREATE POLICY "Admin updates fiscal settings" ON public.clinic_fiscal_settings FOR UPDATE TO authenticated
  USING (public.has_clinic_role((SELECT auth.uid()), clinic_id, 'admin'))
  WITH CHECK (public.has_clinic_role((SELECT auth.uid()), clinic_id, 'admin'));
REVOKE ALL ON public.clinic_fiscal_settings FROM anon;
REVOKE DELETE, TRUNCATE ON public.clinic_fiscal_settings FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.clinic_fiscal_settings TO authenticated;
GRANT ALL ON public.clinic_fiscal_settings TO service_role;

ALTER TABLE public.treatments ADD COLUMN IF NOT EXISTS fiscal_service_code text CHECK (fiscal_service_code ~ '^[0-9]{6}$');
COMMENT ON COLUMN public.treatments.fiscal_service_code IS 'Código de serviço da nota fiscal (LC 116, 6 dígitos). Vazio: usa o padrão da clínica.';

CREATE TABLE IF NOT EXISTS public.fiscal_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES public.patients(id) ON DELETE SET NULL,
  contract_id uuid REFERENCES public.contracts(id) ON DELETE SET NULL,
  installment_id uuid REFERENCES public.contract_installments(id) ON DELETE SET NULL,
  -- sending: pedido criado, ainda sem confirmação do emissor (pode reenviar sem duplicar).
  status text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'queued', 'processing', 'issued', 'error', 'cancelling', 'cancelled')),
  environment text NOT NULL CHECK (environment IN ('homologacao', 'producao')),
  provider_environment text CHECK (provider_environment IN ('homologacao', 'producao')),
  provider text NOT NULL DEFAULT 'notaas',
  provider_invoice_id text,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  competence date NOT NULL,
  service_code text NOT NULL CHECK (service_code ~ '^[0-9]{6}$'),
  iss_rate numeric(5,2) NOT NULL,
  description text NOT NULL,
  taker_name text NOT NULL,
  taker_cpf text NOT NULL CHECK (taker_cpf ~ '^[0-9]{11}$'),
  number text,
  access_key text,
  error_code text,
  error_message text,
  cancel_reason text,
  cancelled_by uuid,
  issued_at timestamptz,
  cancelled_at timestamptz,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Uma nota válida por pagamento. Nota de teste não impede a nota de verdade.
CREATE UNIQUE INDEX IF NOT EXISTS fiscal_invoices_one_active ON public.fiscal_invoices (installment_id, environment)
  WHERE installment_id IS NOT NULL AND status NOT IN ('error', 'cancelled');
CREATE UNIQUE INDEX IF NOT EXISTS fiscal_invoices_provider_idx ON public.fiscal_invoices (provider, provider_invoice_id) WHERE provider_invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS fiscal_invoices_clinic_idx ON public.fiscal_invoices (clinic_id, created_at DESC);
CREATE INDEX IF NOT EXISTS fiscal_invoices_patient_idx ON public.fiscal_invoices (patient_id);
CREATE INDEX IF NOT EXISTS fiscal_invoices_contract_idx ON public.fiscal_invoices (contract_id);
CREATE INDEX IF NOT EXISTS fiscal_invoices_installment_idx ON public.fiscal_invoices (installment_id);

ALTER TABLE public.fiscal_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Finance views fiscal invoices" ON public.fiscal_invoices FOR SELECT TO authenticated
  USING (public.has_menu_access((SELECT auth.uid()), clinic_id, 'finance_contracts.view'));
CREATE POLICY "Patient views own issued invoices" ON public.fiscal_invoices FOR SELECT TO authenticated
  USING (status = 'issued' AND coalesce(provider_environment, environment) = 'producao'
    AND patient_id IN (SELECT public.get_patient_ids_for_user((SELECT auth.uid()))));
REVOKE ALL ON public.fiscal_invoices FROM anon, authenticated;
GRANT SELECT ON public.fiscal_invoices TO authenticated;
GRANT ALL ON public.fiscal_invoices TO service_role;

-- Quem paga: responsável financeiro do contrato, depois o do cadastro, senão a própria paciente.
CREATE OR REPLACE FUNCTION private.fiscal_taker(p_contract_id uuid)
RETURNS TABLE (name text, cpf text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN py.id IS NULL THEN p.full_name ELSE py.name END,
         regexp_replace(coalesce(CASE WHEN py.id IS NULL THEN p.cpf ELSE py.cpf END, ''), '\D', '', 'g')
  FROM public.contracts c
  JOIN public.patients p ON p.id = c.patient_id
  LEFT JOIN public.payers py ON py.clinic_id = c.clinic_id
    AND py.id = coalesce(c.payer_id, CASE WHEN p.is_self_payer IS FALSE THEN p.payer_id END)
  WHERE c.id = p_contract_id;
$$;

-- Código de serviço do contrato. Tratamentos com códigos diferentes: NULL (a pessoa escolhe na tela).
CREATE OR REPLACE FUNCTION private.fiscal_service_code(p_contract_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH c AS (SELECT id, clinic_id, proposal_id FROM public.contracts WHERE id = p_contract_id),
  def AS (SELECT s.service_code FROM public.clinic_fiscal_settings s JOIN c ON c.clinic_id = s.clinic_id),
  codes AS (
    SELECT DISTINCT coalesce(t.fiscal_service_code, (SELECT service_code FROM def)) AS code
    FROM public.treatments t
    WHERE t.id IN (
      SELECT pi.treatment_id FROM public.proposal_items pi JOIN c ON c.proposal_id = pi.proposal_id
      UNION
      SELECT a.treatment_id FROM public.contract_item_adjustments a JOIN c ON c.id = a.contract_id WHERE a.sessions_delta > 0)
  )
  SELECT CASE (SELECT count(*) FROM codes) WHEN 0 THEN (SELECT service_code FROM def) WHEN 1 THEN (SELECT code FROM codes) END;
$$;
REVOKE EXECUTE ON FUNCTION private.fiscal_taker(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION private.fiscal_service_code(uuid) FROM PUBLIC, anon, authenticated;

-- Pagamentos recebidos no período que ainda não têm nota, já com os dados para conferir.
CREATE OR REPLACE FUNCTION public.fiscal_pending_payments(p_clinic_id uuid, p_start date, p_end date)
RETURNS TABLE (installment_id uuid, contract_id uuid, contract_number text, patient_id uuid, patient_name text,
  installment_number integer, installments_count integer, paid_at date, amount numeric,
  taker_name text, taker_cpf text, service_code text, last_error text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.has_menu_access(auth.uid(), p_clinic_id, 'finance_contracts.view') THEN
    RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT ci.id, c.id, c.contract_number::text, c.patient_id, p.full_name::text, ci.installment_number::int, ci.installments_count::int,
    ci.paid_at::date, coalesce(ci.paid_amount, ci.amount)::numeric, k.name, k.cpf, private.fiscal_service_code(c.id),
    (SELECT f.error_message FROM public.fiscal_invoices f WHERE f.installment_id = ci.id AND coalesce(f.provider_environment, f.environment) = s.environment ORDER BY f.created_at DESC LIMIT 1)
  FROM public.contract_installments ci
  JOIN public.contracts c ON c.id = ci.contract_id
  JOIN public.patients p ON p.id = c.patient_id
  JOIN public.clinic_fiscal_settings s ON s.clinic_id = ci.clinic_id
  CROSS JOIN LATERAL private.fiscal_taker(c.id) k
  WHERE ci.clinic_id = p_clinic_id AND ci.status = 'pago' AND ci.paid_at BETWEEN p_start AND p_end
    AND coalesce(ci.paid_amount, ci.amount) > 0
    AND NOT EXISTS (SELECT 1 FROM public.fiscal_invoices f WHERE f.installment_id = ci.id AND coalesce(f.provider_environment, f.environment) = s.environment
      AND f.status NOT IN ('error', 'cancelled'))
  ORDER BY ci.paid_at DESC, p.full_name;
END;
$$;

-- Reserva a nota (antes de falar com o emissor). Valor, quem paga e data vêm do banco, nunca da tela.
CREATE OR REPLACE FUNCTION public.fiscal_invoice_prepare(p_installment_id uuid, p_description text, p_service_code text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_i public.contract_installments%ROWTYPE; v_s public.clinic_fiscal_settings%ROWTYPE; v_c public.contracts%ROWTYPE;
  v_name text; v_cpf text; v_code text; v_desc text; v_id uuid;
BEGIN
  SELECT * INTO v_i FROM public.contract_installments WHERE id = p_installment_id FOR UPDATE;
  IF v_i.id IS NULL OR NOT public.has_menu_access(auth.uid(), v_i.clinic_id, 'finance_contracts.view') THEN
    RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_s FROM public.clinic_fiscal_settings WHERE clinic_id = v_i.clinic_id;
  IF v_s.clinic_id IS NULL OR NOT v_s.enabled THEN
    RAISE EXCEPTION 'Ative a nota fiscal em Configurações › Nota fiscal.' USING ERRCODE = '22023';
  END IF;
  IF v_i.status <> 'pago' OR coalesce(v_i.paid_amount, v_i.amount) <= 0 THEN
    RAISE EXCEPTION 'A nota só pode ser emitida depois do pagamento.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.fiscal_invoices f WHERE f.installment_id = v_i.id AND coalesce(f.provider_environment, f.environment) = v_s.environment AND f.status NOT IN ('error', 'cancelled')) THEN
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
  VALUES (v_i.clinic_id, v_c.patient_id, v_i.contract_id, v_i.id, v_s.environment, coalesce(v_i.paid_amount, v_i.amount), coalesce(v_i.paid_at, current_date),
    v_code, v_s.iss_rate, v_desc, trim(v_name), v_cpf, auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- Pedido de cancelamento: só a administradora, com motivo (15 a 255 letras, exigência do governo).
CREATE OR REPLACE FUNCTION public.fiscal_invoice_request_cancel(p_invoice_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.fiscal_invoices%ROWTYPE;
BEGIN
  SELECT * INTO v FROM public.fiscal_invoices WHERE id = p_invoice_id FOR UPDATE;
  IF v.id IS NULL OR NOT public.has_clinic_role(auth.uid(), v.clinic_id, 'admin') THEN
    RAISE EXCEPTION 'Só a administradora pode cancelar a nota.' USING ERRCODE = '42501';
  END IF;
  IF v.status <> 'issued' THEN RAISE EXCEPTION 'Só uma nota emitida pode ser cancelada.' USING ERRCODE = '22023'; END IF;
  IF length(trim(coalesce(p_reason, ''))) NOT BETWEEN 15 AND 255 THEN
    RAISE EXCEPTION 'Explique o motivo do cancelamento (15 a 255 letras).' USING ERRCODE = '22023';
  END IF;
  UPDATE public.fiscal_invoices SET status = 'cancelling', cancel_reason = trim(p_reason), cancelled_by = auth.uid(),
    error_code = NULL, error_message = NULL, updated_at = now() WHERE id = v.id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.fiscal_pending_payments(uuid, date, date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fiscal_invoice_prepare(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fiscal_invoice_request_cancel(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fiscal_pending_payments(uuid, date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fiscal_invoice_prepare(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fiscal_invoice_request_cancel(uuid, text) TO authenticated;

-- Pagamento com nota de verdade não volta para "a receber" antes de cancelar a nota.
CREATE OR REPLACE FUNCTION private.installment_keep_invoiced()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.status = 'pago' AND NEW.status <> 'pago' AND EXISTS (
    SELECT 1 FROM public.fiscal_invoices f WHERE f.installment_id = OLD.id
      AND coalesce(f.provider_environment, f.environment) = 'producao' AND f.status NOT IN ('error', 'cancelled')) THEN
    RAISE EXCEPTION 'Este pagamento tem nota fiscal. Cancele a nota antes de corrigir a baixa.' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.installment_keep_invoiced() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS contract_installments_keep_invoiced ON public.contract_installments;
CREATE TRIGGER contract_installments_keep_invoiced BEFORE UPDATE OF status ON public.contract_installments
  FOR EACH ROW EXECUTE FUNCTION private.installment_keep_invoiced();
