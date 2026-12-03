-- Corrigir e reemitir contrato que a cliente ainda não aceitou.
-- Antes do aceite, um contrato emitido com erro (modelo, dados, pagamento) é substituído por um novo:
-- o atual é cancelado com o motivo (fica no histórico, com o PDF), a mesma proposta volta para emissão
-- e o contrato novo, com número novo, registra qual substituiu. Depois do aceite, só por aditivo.

ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS reissue_reason text,
  ADD COLUMN IF NOT EXISTS reissued_at timestamptz,
  ADD COLUMN IF NOT EXISTS reissued_by uuid,
  ADD COLUMN IF NOT EXISTS replaces_contract_id uuid REFERENCES public.contracts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS replaced_by_contract_id uuid REFERENCES public.contracts(id) ON DELETE SET NULL;

-- O que impede a reemissão (null = pode reemitir).
CREATE OR REPLACE FUNCTION private.contract_reissue_blocker(p_contract_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN c.id IS NULL THEN 'Contrato não encontrado.'
    WHEN c.process_status = 'cancelled' THEN 'Contrato cancelado.'
    WHEN c.process_status = 'confirmed' OR c.signed_at IS NOT NULL
      OR EXISTS (SELECT 1 FROM public.contract_signatures s WHERE s.contract_id = c.id)
      OR EXISTS (SELECT 1 FROM public.document_acceptances a WHERE a.document_kind = 'contract' AND a.document_id = c.id)
      THEN 'A cliente já aceitou este contrato. Para corrigir, use a revisão (aditivo).'
    WHEN EXISTS (SELECT 1 FROM public.contract_installments i
                 WHERE i.contract_id = c.id AND i.status = 'pago' AND i.installment_number <> 0)
      OR EXISTS (SELECT 1 FROM public.card_receivables r WHERE r.contract_id = c.id)
      THEN 'Já há pagamento registrado neste contrato. Para corrigir, use a revisão (aditivo).'
    WHEN EXISTS (SELECT 1 FROM public.contract_amendments m WHERE m.contract_id = c.id AND m.status = 'pending_acceptance')
      THEN 'Há uma revisão aguardando o aceite da cliente.'
  END
  FROM (SELECT p_contract_id AS id) x
  LEFT JOIN public.contracts c ON c.id = x.id;
$$;
REVOKE EXECUTE ON FUNCTION private.contract_reissue_blocker(uuid) FROM PUBLIC, anon, authenticated;

-- Para a tela: pode reemitir? (motivo quando não pode)
CREATE OR REPLACE FUNCTION public.contract_reissue_check(p_contract_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clinic uuid;
  v_blocker text;
BEGIN
  SELECT clinic_id INTO v_clinic FROM public.contracts WHERE id = p_contract_id;
  IF v_clinic IS NULL OR NOT public.is_clinic_staff(auth.uid(), v_clinic) THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  v_blocker := private.contract_reissue_blocker(p_contract_id);
  RETURN jsonb_build_object('allowed', v_blocker IS NULL, 'reason', v_blocker);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.contract_reissue_check(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contract_reissue_check(uuid) TO authenticated;

-- Cancela para reemitir: devolve o sinal abatido, apaga parcelas e plano (sem pagamento), encerra links
-- e pedidos de aceite. Devolve a proposta, que volta para a emissão.
CREATE OR REPLACE FUNCTION public.contract_cancel_for_reissue(p_contract_id uuid, p_reason text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_c public.contracts%ROWTYPE;
  v_blocker text;
BEGIN
  SELECT * INTO v_c FROM public.contracts WHERE id = p_contract_id FOR UPDATE;
  IF v_c.id IS NULL OR NOT public.is_clinic_staff(auth.uid(), v_c.clinic_id) THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  IF length(trim(coalesce(p_reason, ''))) < 5 THEN RAISE EXCEPTION 'Informe o que está errado no contrato.' USING ERRCODE = '22023'; END IF;
  IF v_c.proposal_id IS NULL THEN RAISE EXCEPTION 'Contrato sem proposta: não dá para reemitir.' USING ERRCODE = '22023'; END IF;
  v_blocker := private.contract_reissue_blocker(p_contract_id);
  IF v_blocker IS NOT NULL THEN RAISE EXCEPTION '%', v_blocker USING ERRCODE = '22023'; END IF;

  -- Sinal abatido volta a ficar disponível para o contrato novo.
  UPDATE public.appointment_deposits SET status = 'paid', applied_at = NULL, applied_contract_id = NULL, updated_at = now()
  WHERE applied_contract_id = v_c.id AND status = 'applied';

  DELETE FROM public.contract_installments WHERE contract_id = v_c.id;
  DELETE FROM public.contract_payment_methods WHERE contract_id = v_c.id;
  DELETE FROM public.contract_payment_plans WHERE contract_id = v_c.id;

  UPDATE public.contract_links SET revoked_at = now() WHERE contract_id = v_c.id AND revoked_at IS NULL;
  UPDATE public.whatsapp_acceptance_requests SET status = 'cancelled'
  WHERE document_kind = 'contract' AND document_id = v_c.id AND status = 'pending';
  UPDATE public.contract_amendments SET status = 'discarded' WHERE contract_id = v_c.id AND status = 'pending_acceptance';

  UPDATE public.contracts SET
    status = 'cancelled', process_status = 'cancelled',
    reissue_reason = trim(p_reason), reissued_at = now(), reissued_by = auth.uid()
  WHERE id = v_c.id;

  RETURN v_c.proposal_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.contract_cancel_for_reissue(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contract_cancel_for_reissue(uuid, text) TO authenticated;

-- Contrato novo que substitui outro: marca o anterior (só se for da mesma clínica e proposta e foi cancelado para reemitir).
CREATE OR REPLACE FUNCTION private.contract_link_replacement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.replaces_contract_id IS NOT NULL THEN
    UPDATE public.contracts SET replaced_by_contract_id = NEW.id
    WHERE id = NEW.replaces_contract_id AND clinic_id = NEW.clinic_id
      AND proposal_id IS NOT DISTINCT FROM NEW.proposal_id
      AND reissued_at IS NOT NULL AND replaced_by_contract_id IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Contrato substituído inválido.' USING ERRCODE = '22023'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS contracts_link_replacement ON public.contracts;
CREATE TRIGGER contracts_link_replacement AFTER INSERT ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION private.contract_link_replacement();

-- Os campos da reemissão também ficam fixos depois de gravados.
CREATE OR REPLACE FUNCTION private.contract_reissue_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (OLD.reissued_at IS NOT NULL AND (NEW.reissued_at IS DISTINCT FROM OLD.reissued_at
        OR NEW.reissue_reason IS DISTINCT FROM OLD.reissue_reason OR NEW.reissued_by IS DISTINCT FROM OLD.reissued_by))
     OR NEW.replaces_contract_id IS DISTINCT FROM OLD.replaces_contract_id
     OR (OLD.replaced_by_contract_id IS NOT NULL AND NEW.replaced_by_contract_id IS DISTINCT FROM OLD.replaced_by_contract_id)
     OR (OLD.reissued_at IS NOT NULL AND NEW.process_status IS DISTINCT FROM OLD.process_status) THEN
    RAISE EXCEPTION 'Registro da reemissão não pode ser alterado.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS contracts_reissue_immutable ON public.contracts;
CREATE TRIGGER contracts_reissue_immutable BEFORE UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION private.contract_reissue_immutable();
