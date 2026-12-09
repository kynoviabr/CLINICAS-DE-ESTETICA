-- CRM simples e automático (docs/ux/spec-crm-automatico.md, decisões C1–C7).
-- Etapas: Novo Contato → Conversa Inicial → Agendamento → Agendado → Contrato Fechado → Perdido.
-- As regras ficam no banco: o cartão anda por qualquer caminho (agenda, link, Aura, aceite).

-- Selos e datas usadas nas regras.
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS attended_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS proposal_sent_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS no_show_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS last_incoming_at timestamptz;
ALTER TABLE public.lead_stage_history ADD COLUMN IF NOT EXISTS by_system boolean NOT NULL DEFAULT false;

-- Configurações do CRM por clínica (prazos de Perdido e tarefas de retomada).
CREATE TABLE IF NOT EXISTS public.clinic_crm_settings (
  clinic_id uuid PRIMARY KEY REFERENCES public.clinics(id) ON DELETE CASCADE,
  lost_no_reply_enabled boolean NOT NULL DEFAULT true,
  lost_no_reply_days integer NOT NULL DEFAULT 7 CHECK (lost_no_reply_days BETWEEN 1 AND 90),
  lost_proposal_enabled boolean NOT NULL DEFAULT true,
  lost_proposal_days integer NOT NULL DEFAULT 30 CHECK (lost_proposal_days BETWEEN 1 AND 180),
  lost_no_show_enabled boolean NOT NULL DEFAULT true,
  lost_no_show_days integer NOT NULL DEFAULT 7 CHECK (lost_no_show_days BETWEEN 1 AND 90),
  followup_no_reply_enabled boolean NOT NULL DEFAULT true,
  followup_proposal_enabled boolean NOT NULL DEFAULT true,
  followup_no_show_enabled boolean NOT NULL DEFAULT true,
  followup_lost_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid DEFAULT auth.uid()
);
ALTER TABLE public.clinic_crm_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Staff reads crm settings" ON public.clinic_crm_settings;
CREATE POLICY "Staff reads crm settings" ON public.clinic_crm_settings FOR SELECT TO authenticated
  USING (public.is_clinic_staff(auth.uid(), clinic_id));
DROP POLICY IF EXISTS "Admin inserts crm settings" ON public.clinic_crm_settings;
CREATE POLICY "Admin inserts crm settings" ON public.clinic_crm_settings FOR INSERT TO authenticated
  WITH CHECK (public.has_clinic_role(auth.uid(), clinic_id, 'admin'));
DROP POLICY IF EXISTS "Admin updates crm settings" ON public.clinic_crm_settings;
CREATE POLICY "Admin updates crm settings" ON public.clinic_crm_settings FOR UPDATE TO authenticated
  USING (public.has_clinic_role(auth.uid(), clinic_id, 'admin'))
  WITH CHECK (public.has_clinic_role(auth.uid(), clinic_id, 'admin'));
REVOKE DELETE, TRUNCATE ON public.clinic_crm_settings FROM anon, authenticated;
REVOKE ALL ON public.clinic_crm_settings FROM anon;

-- Histórico: mudança feita pelo sistema grava o motivo e "sistema".
CREATE OR REPLACE FUNCTION public.track_lead_stage_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_reason text := nullif(current_setting('app.lead_stage_reason', true), '');
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.kanban_stage IS DISTINCT FROM OLD.kanban_stage THEN
    NEW.stage_changed_at := now();
    INSERT INTO public.lead_stage_history (clinic_id, lead_id, from_stage, to_stage, changed_by, notes, by_system)
    VALUES (NEW.clinic_id, NEW.id, OLD.kanban_stage, NEW.kanban_stage,
            CASE WHEN v_reason IS NULL THEN auth.uid() END, v_reason, v_reason IS NOT NULL);
  END IF;
  RETURN NEW;
END;
$$;

-- Ordem das etapas. Perdido vale 0 (o sistema avança de qualquer etapa, C7).
-- Etapa personalizada da clínica fica logo depois da etapa do sistema que vem antes dela (C4).
CREATE OR REPLACE FUNCTION private.lead_stage_rank(p_clinic uuid, p_stage text)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_list jsonb; v_e jsonb; v_last numeric := 1;
BEGIN
  CASE p_stage
    WHEN 'closed_lost' THEN RETURN 0;
    WHEN 'new_lead' THEN RETURN 1;
    WHEN 'contacted' THEN RETURN 2;
    WHEN 'scheduling' THEN RETURN 3;
    WHEN 'scheduled' THEN RETURN 4;
    WHEN 'proposal_sent' THEN RETURN 4;
    WHEN 'attended' THEN RETURN 4;
    WHEN 'negotiating' THEN RETURN 4;
    WHEN 'closed_won' THEN RETURN 5;
    ELSE NULL;
  END CASE;
  BEGIN
    SELECT value::jsonb INTO v_list FROM public.clinic_settings WHERE clinic_id = p_clinic AND key = 'crm_kanban_stages';
  EXCEPTION WHEN others THEN v_list := NULL;
  END;
  IF v_list IS NULL OR jsonb_typeof(v_list) <> 'array' THEN RETURN 1; END IF;
  FOR v_e IN SELECT * FROM jsonb_array_elements(v_list) LOOP
    IF v_e->>'code' = p_stage THEN RETURN v_last + 0.5; END IF;
    IF v_e->>'code' IN ('new_lead', 'contacted', 'scheduling', 'scheduled', 'closed_won') THEN
      v_last := private.lead_stage_rank(p_clinic, v_e->>'code');
    END IF;
  END LOOP;
  RETURN 1;
END;
$$;

-- Avança o cartão (nunca volta sozinho). Contrato Fechado não sai daqui pelo sistema.
CREATE OR REPLACE FUNCTION private.lead_advance(p_lead_id uuid, p_to text, p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lead record;
BEGIN
  SELECT id, clinic_id, kanban_stage INTO v_lead FROM public.leads WHERE id = p_lead_id AND deleted_at IS NULL;
  IF v_lead.id IS NULL OR v_lead.kanban_stage = 'closed_won' THEN RETURN false; END IF;
  IF private.lead_stage_rank(v_lead.clinic_id, p_to) <= private.lead_stage_rank(v_lead.clinic_id, v_lead.kanban_stage) THEN
    RETURN false;
  END IF;
  PERFORM set_config('app.lead_stage_reason', p_reason, true);
  UPDATE public.leads SET kanban_stage = p_to,
         lost_reason = CASE WHEN kanban_stage = 'closed_lost' THEN NULL ELSE lost_reason END,
         converted_at = CASE WHEN p_to = 'closed_won' THEN coalesce(converted_at, now()) ELSE converted_at END
   WHERE id = p_lead_id;
  PERFORM set_config('app.lead_stage_reason', '', true);
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION private.lead_mark_lost(p_lead_id uuid, p_reason text, p_note text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_stage text;
BEGIN
  SELECT kanban_stage INTO v_stage FROM public.leads WHERE id = p_lead_id AND deleted_at IS NULL;
  IF v_stage IS NULL OR v_stage IN ('closed_won', 'closed_lost') THEN RETURN false; END IF;
  PERFORM set_config('app.lead_stage_reason', p_note, true);
  UPDATE public.leads SET kanban_stage = 'closed_lost', lost_reason = p_reason WHERE id = p_lead_id;
  PERFORM set_config('app.lead_stage_reason', '', true);
  RETURN true;
END;
$$;

-- Leads da paciente que ainda estão em aberto (para eventos que só têm a paciente).
CREATE OR REPLACE FUNCTION private.open_leads_of_patient(p_patient uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT id FROM public.leads
   WHERE patient_id = p_patient AND deleted_at IS NULL AND kanban_stage <> 'closed_won'
     AND created_at > now() - interval '180 days'
$$;

-- 1) Mensagem recebida no WhatsApp → Conversa Inicial (também tira de Perdido).
CREATE OR REPLACE FUNCTION private.crm_on_whatsapp_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lead uuid;
BEGIN
  IF NEW.direction <> 'incoming' THEN RETURN NEW; END IF;
  SELECT lead_id INTO v_lead FROM public.whatsapp_conversations WHERE id = NEW.conversation_id;
  IF v_lead IS NULL THEN RETURN NEW; END IF;
  UPDATE public.leads SET last_incoming_at = greatest(coalesce(last_incoming_at, NEW.sent_at), NEW.sent_at) WHERE id = v_lead;
  -- 1ª mensagem dela = Novo Contato; Conversa Inicial quando ela responde (ou volta de Perdido).
  IF EXISTS (SELECT 1 FROM public.whatsapp_messages m WHERE m.conversation_id = NEW.conversation_id AND m.direction = 'outgoing' AND m.sent_at <= NEW.sent_at)
     OR EXISTS (SELECT 1 FROM public.leads WHERE id = v_lead AND kanban_stage = 'closed_lost') THEN
    PERFORM private.lead_advance(v_lead, 'contacted', 'Sistema: a pessoa respondeu no WhatsApp');
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_on_whatsapp_message ON public.whatsapp_messages;
CREATE TRIGGER crm_on_whatsapp_message AFTER INSERT ON public.whatsapp_messages
  FOR EACH ROW EXECUTE FUNCTION private.crm_on_whatsapp_message();

-- Conversa ligada ao lead depois da 1ª mensagem: considera a última mensagem recebida.
CREATE OR REPLACE FUNCTION private.crm_on_conversation_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.lead_id IS NOT NULL AND NEW.lead_id IS DISTINCT FROM OLD.lead_id AND NEW.last_incoming_at IS NOT NULL THEN
    UPDATE public.leads SET last_incoming_at = greatest(coalesce(last_incoming_at, NEW.last_incoming_at), NEW.last_incoming_at) WHERE id = NEW.lead_id;
    IF EXISTS (SELECT 1 FROM public.whatsapp_messages m WHERE m.conversation_id = NEW.id AND m.direction = 'outgoing') THEN
      PERFORM private.lead_advance(NEW.lead_id, 'contacted', 'Sistema: a pessoa respondeu no WhatsApp');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_on_conversation_link ON public.whatsapp_conversations;
CREATE TRIGGER crm_on_conversation_link AFTER UPDATE OF lead_id ON public.whatsapp_conversations
  FOR EACH ROW EXECUTE FUNCTION private.crm_on_conversation_link();

-- 2) Contato registrado pela equipe → Conversa Inicial.
CREATE OR REPLACE FUNCTION private.crm_on_interaction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.lead_advance(NEW.lead_id, 'contacted', 'Sistema: contato registrado pela equipe');
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_on_interaction ON public.lead_interactions;
CREATE TRIGGER crm_on_interaction AFTER INSERT ON public.lead_interactions
  FOR EACH ROW EXECUTE FUNCTION private.crm_on_interaction();

-- 3) Link de cadastro ou pedido de sinal → Agendamento.
CREATE OR REPLACE FUNCTION private.crm_on_signup_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.lead_advance(NEW.lead_id, 'scheduling', 'Sistema: link de cadastro enviado');
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_on_signup_link ON public.lead_signup_links;
CREATE TRIGGER crm_on_signup_link AFTER INSERT ON public.lead_signup_links
  FOR EACH ROW EXECUTE FUNCTION private.crm_on_signup_link();

CREATE OR REPLACE FUNCTION private.crm_on_deposit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lead uuid;
BEGIN
  IF NEW.lead_id IS NOT NULL THEN
    PERFORM private.lead_advance(NEW.lead_id, 'scheduling', 'Sistema: pedido de sinal enviado');
  ELSIF NEW.patient_id IS NOT NULL THEN
    FOR v_lead IN SELECT private.open_leads_of_patient(NEW.patient_id) LOOP
      PERFORM private.lead_advance(v_lead, 'scheduling', 'Sistema: pedido de sinal enviado');
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_on_deposit ON public.appointment_deposits;
CREATE TRIGGER crm_on_deposit AFTER INSERT ON public.appointment_deposits
  FOR EACH ROW EXECUTE FUNCTION private.crm_on_deposit();

-- 4) Agendamento → Agendado; avaliação concluída → selo Compareceu; falta → selo Faltou.
CREATE OR REPLACE FUNCTION private.crm_on_appointment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lead uuid; v_status text := NEW.status::text;
BEGIN
  FOR v_lead IN
    SELECT NEW.lead_id WHERE NEW.lead_id IS NOT NULL
    UNION SELECT private.open_leads_of_patient(NEW.patient_id) WHERE NEW.patient_id IS NOT NULL
  LOOP
    IF TG_OP = 'INSERT' AND v_status NOT IN ('cancelled', 'no_show') THEN
      UPDATE public.leads SET appointment_id = coalesce(appointment_id, NEW.id), no_show_at = NULL WHERE id = v_lead;
      PERFORM private.lead_advance(v_lead, 'scheduled', 'Sistema: atendimento marcado em '
        || to_char(NEW.start_time AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'));
    ELSIF TG_OP = 'UPDATE' AND v_status IS DISTINCT FROM OLD.status::text THEN
      IF v_status = 'completed' AND NEW.appointment_type = 'evaluation' THEN
        UPDATE public.leads SET attended_at = coalesce(attended_at, now()), no_show_at = NULL WHERE id = v_lead;
        PERFORM private.lead_advance(v_lead, 'scheduled', 'Sistema: avaliação realizada');
      ELSIF v_status = 'no_show' THEN
        UPDATE public.leads SET no_show_at = now() WHERE id = v_lead AND kanban_stage <> 'closed_won';
      END IF;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_on_appointment ON public.appointments;
CREATE TRIGGER crm_on_appointment AFTER INSERT OR UPDATE OF status ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION private.crm_on_appointment();

-- 5) Proposta para o lead → Agendado + selo Proposta enviada; recusada → Perdido.
CREATE OR REPLACE FUNCTION private.crm_on_proposal()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lead uuid; v_status text := NEW.status::text;
BEGIN
  FOR v_lead IN
    SELECT id FROM public.leads WHERE proposal_id = NEW.id AND deleted_at IS NULL
    UNION SELECT private.open_leads_of_patient(NEW.patient_id) WHERE NEW.patient_id IS NOT NULL
  LOOP
    IF v_status IN ('draft', 'sent') AND (TG_OP = 'INSERT' OR OLD.status::text IS DISTINCT FROM v_status) THEN
      UPDATE public.leads SET proposal_sent_at = coalesce(proposal_sent_at, now()) WHERE id = v_lead;
      PERFORM private.lead_advance(v_lead, 'scheduled', 'Sistema: proposta criada');
    ELSIF v_status = 'rejected' AND TG_OP = 'UPDATE' AND OLD.status::text <> 'rejected' THEN
      PERFORM private.lead_mark_lost(v_lead, 'Recusou a proposta', 'Sistema: proposta recusada');
    ELSIF v_status = 'accepted' AND TG_OP = 'UPDATE' AND OLD.status::text <> 'accepted' THEN
      PERFORM private.lead_advance(v_lead, 'closed_won', 'Sistema: proposta aceita');
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_on_proposal ON public.proposals;
CREATE TRIGGER crm_on_proposal AFTER INSERT OR UPDATE OF status ON public.proposals
  FOR EACH ROW EXECUTE FUNCTION private.crm_on_proposal();

-- Lead ligado a uma proposta depois (CRM): selo + Agendado.
CREATE OR REPLACE FUNCTION private.crm_on_lead_proposal_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.proposal_id IS NOT NULL AND NEW.proposal_id IS DISTINCT FROM OLD.proposal_id THEN
    UPDATE public.leads SET proposal_sent_at = coalesce(proposal_sent_at, now()) WHERE id = NEW.id;
    PERFORM private.lead_advance(NEW.id, 'scheduled', 'Sistema: proposta criada');
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_on_lead_proposal_link ON public.leads;
CREATE TRIGGER crm_on_lead_proposal_link AFTER UPDATE OF proposal_id ON public.leads
  FOR EACH ROW EXECUTE FUNCTION private.crm_on_lead_proposal_link();

-- 6) Contrato assinado → Contrato Fechado.
CREATE OR REPLACE FUNCTION private.crm_on_contract_signed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lead uuid;
BEGIN
  IF NEW.signed_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.signed_at IS NULL) THEN
    FOR v_lead IN
      SELECT id FROM public.leads WHERE NEW.proposal_id IS NOT NULL AND proposal_id = NEW.proposal_id AND deleted_at IS NULL
      UNION SELECT private.open_leads_of_patient(NEW.patient_id) WHERE NEW.patient_id IS NOT NULL
    LOOP
      PERFORM private.lead_advance(v_lead, 'closed_won', 'Sistema: contrato assinado');
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS crm_on_contract_signed ON public.contracts;
CREATE TRIGGER crm_on_contract_signed AFTER INSERT OR UPDATE OF signed_at ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION private.crm_on_contract_signed();

-- Prazo para Perdido de um lead (null = não vai sozinho). Usado no cartão e na rotina.
CREATE OR REPLACE FUNCTION private.lead_lost_due(p_lead public.leads, p_s public.clinic_crm_settings)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN p_lead.deleted_at IS NOT NULL OR p_lead.kanban_stage IN ('closed_won', 'closed_lost') THEN NULL
    WHEN p_lead.kanban_stage = 'scheduled' AND p_lead.no_show_at IS NOT NULL AND coalesce(p_s.lost_no_show_enabled, true)
         AND NOT EXISTS (SELECT 1 FROM public.appointments a WHERE (a.lead_id = p_lead.id OR (p_lead.patient_id IS NOT NULL AND a.patient_id = p_lead.patient_id))
                         AND a.start_time > p_lead.no_show_at AND a.status::text NOT IN ('cancelled', 'no_show'))
      THEN jsonb_build_object('at', p_lead.no_show_at + make_interval(days => coalesce(p_s.lost_no_show_days, 7)), 'reason', 'Não compareceu e não remarcou')
    WHEN p_lead.kanban_stage = 'scheduled' AND p_lead.proposal_sent_at IS NOT NULL AND coalesce(p_s.lost_proposal_enabled, true)
         AND NOT EXISTS (SELECT 1 FROM public.appointments a WHERE (a.lead_id = p_lead.id OR (p_lead.patient_id IS NOT NULL AND a.patient_id = p_lead.patient_id))
                         AND a.start_time > now() AND a.status::text NOT IN ('cancelled', 'no_show'))
      THEN jsonb_build_object('at', greatest(p_lead.proposal_sent_at, coalesce(p_lead.last_incoming_at, p_lead.proposal_sent_at)) + make_interval(days => coalesce(p_s.lost_proposal_days, 30)), 'reason', 'Não respondeu à proposta')
    WHEN p_lead.kanban_stage IN ('contacted', 'scheduling') AND coalesce(p_s.lost_no_reply_enabled, true)
      THEN jsonb_build_object('at', greatest(coalesce(p_lead.last_incoming_at, p_lead.created_at), coalesce(p_lead.stage_changed_at, p_lead.created_at), p_lead.created_at) + make_interval(days => coalesce(p_s.lost_no_reply_days, 7)), 'reason', 'Não respondeu')
    ELSE NULL
  END
$$;

-- Rotina de hora em hora: move para Perdido quem passou do prazo.
CREATE OR REPLACE FUNCTION private.crm_auto_lost()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_l public.leads; v_s public.clinic_crm_settings; v_due jsonb; v_n integer := 0;
BEGIN
  FOR v_l IN SELECT * FROM public.leads WHERE deleted_at IS NULL AND kanban_stage IN ('contacted', 'scheduling', 'scheduled') LOOP
    SELECT * INTO v_s FROM public.clinic_crm_settings WHERE clinic_id = v_l.clinic_id;
    v_due := private.lead_lost_due(v_l, v_s);
    IF v_due IS NOT NULL AND (v_due->>'at')::timestamptz <= now() THEN
      IF private.lead_mark_lost(v_l.id, v_due->>'reason', 'Sistema: ' || (v_due->>'reason')) THEN v_n := v_n + 1; END IF;
    END IF;
  END LOOP;
  RETURN v_n;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.crm_auto_lost() FROM PUBLIC;

-- Quando cada lead vai para Perdido (cartão mostra "Vai para Perdido em X dias").
CREATE OR REPLACE FUNCTION public.crm_lost_forecast()
RETURNS TABLE (lead_id uuid, lost_at timestamptz, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid; v_s public.clinic_crm_settings;
BEGIN
  SELECT ur.clinic_id INTO v_clinic FROM public.user_roles ur
   WHERE ur.user_id = auth.uid() AND ur.is_active AND ur.role IN ('admin', 'receptionist', 'sales') LIMIT 1;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_s FROM public.clinic_crm_settings WHERE clinic_id = v_clinic;
  RETURN QUERY
    SELECT l.id, (d->>'at')::timestamptz, d->>'reason'
      FROM public.leads l CROSS JOIN LATERAL (SELECT private.lead_lost_due(l, v_s) AS d) x
     WHERE l.clinic_id = v_clinic AND d IS NOT NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.crm_lost_forecast() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_lost_forecast() TO authenticated;

-- Painel por origem (admin e vendas, C5).
CREATE OR REPLACE FUNCTION public.crm_origin_report(p_from date, p_to date)
RETURNS TABLE (source text, new_count bigint, talked bigint, scheduling bigint, scheduled bigint, attended bigint,
               won bigint, won_amount numeric, lost bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_clinic uuid;
BEGIN
  SELECT ur.clinic_id INTO v_clinic FROM public.user_roles ur
   WHERE ur.user_id = auth.uid() AND ur.is_active AND ur.role IN ('admin', 'sales') LIMIT 1;
  IF v_clinic IS NULL THEN RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
    WITH l AS (
      SELECT ld.*, coalesce(nullif(btrim(ld.source), ''), 'Não informada') AS src,
             private.lead_stage_rank(ld.clinic_id, ld.kanban_stage) AS rk,
             EXISTS (SELECT 1 FROM public.lead_stage_history h WHERE h.lead_id = ld.id AND h.to_stage IN ('contacted', 'scheduling', 'scheduled', 'closed_won')) AS ever_talked,
             EXISTS (SELECT 1 FROM public.lead_stage_history h WHERE h.lead_id = ld.id AND h.to_stage IN ('scheduling', 'scheduled', 'closed_won')) AS ever_scheduling,
             EXISTS (SELECT 1 FROM public.lead_stage_history h WHERE h.lead_id = ld.id AND h.to_stage IN ('scheduled', 'closed_won')) AS ever_scheduled
        FROM public.leads ld
       WHERE ld.clinic_id = v_clinic AND ld.deleted_at IS NULL
         AND (ld.created_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN p_from AND p_to
    )
    SELECT l.src, count(*),
           count(*) FILTER (WHERE l.rk >= 2 OR l.ever_talked),
           count(*) FILTER (WHERE l.rk >= 3 OR l.ever_scheduling),
           count(*) FILTER (WHERE l.rk >= 4 OR l.ever_scheduled),
           count(*) FILTER (WHERE l.attended_at IS NOT NULL),
           count(*) FILTER (WHERE l.kanban_stage = 'closed_won'),
           coalesce(sum(p.final_amount) FILTER (WHERE l.kanban_stage = 'closed_won'), 0),
           count(*) FILTER (WHERE l.kanban_stage = 'closed_lost')
      FROM l LEFT JOIN public.proposals p ON p.id = l.proposal_id
     GROUP BY l.src
     ORDER BY count(*) DESC;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.crm_origin_report(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_origin_report(date, date) TO authenticated;

-- Migração: Proposta deixa de ser coluna (C1) → Agendado com selo.
UPDATE public.leads SET proposal_sent_at = coalesce(proposal_sent_at, stage_changed_at, updated_at, now())
 WHERE kanban_stage IN ('proposal_sent', 'negotiating') OR (proposal_id IS NOT NULL AND proposal_sent_at IS NULL);
UPDATE public.leads SET attended_at = coalesce(attended_at, stage_changed_at, updated_at, now()) WHERE kanban_stage = 'attended';
DO $$ BEGIN
  PERFORM set_config('app.lead_stage_reason', 'Sistema: Proposta virou selo em Agendado', true);
  UPDATE public.leads SET kanban_stage = 'scheduled' WHERE kanban_stage IN ('proposal_sent', 'attended', 'negotiating');
  PERFORM set_config('app.lead_stage_reason', '', true);
END $$;

-- Etapas configuradas pela clínica: tira Proposta e põe Agendamento depois de Conversa Inicial.
DO $$
DECLARE v_row record; v_list jsonb; v_new jsonb; v_e jsonb; v_has boolean;
BEGIN
  FOR v_row IN SELECT id, value FROM public.clinic_settings WHERE key = 'crm_kanban_stages' LOOP
    BEGIN v_list := v_row.value::jsonb; EXCEPTION WHEN others THEN CONTINUE; END;
    IF jsonb_typeof(v_list) <> 'array' THEN CONTINUE; END IF;
    v_has := EXISTS (SELECT 1 FROM jsonb_array_elements(v_list) e WHERE e->>'code' = 'scheduling');
    v_new := '[]'::jsonb;
    FOR v_e IN SELECT * FROM jsonb_array_elements(v_list) LOOP
      IF v_e->>'code' IN ('proposal_sent', 'attended', 'negotiating') THEN CONTINUE; END IF;
      v_new := v_new || jsonb_build_array(v_e);
      IF v_e->>'code' = 'contacted' AND NOT v_has THEN
        v_new := v_new || jsonb_build_array(jsonb_build_object('code', 'scheduling', 'label', 'Agendamento', 'description', 'Recebeu link de cadastro, opções de horário ou pedido de sinal.'));
        v_has := true;
      END IF;
    END LOOP;
    UPDATE public.clinic_settings SET value = v_new::text WHERE id = v_row.id;
  END LOOP;
END $$;

-- Agendador: de hora em hora (só onde existe pg_cron).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'klinova-crm-perdido';
    PERFORM cron.schedule('klinova-crm-perdido', '7 * * * *', 'SELECT private.crm_auto_lost()');
  END IF;
END $$;
