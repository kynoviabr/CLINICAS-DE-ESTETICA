// CRM automático: regras padrão e tarefas de retomada do Meu dia (sem Aura, C6).
import { firstName } from '@/lib/aftercare/templates';

export type CrmRules = {
  lost_no_reply_enabled: boolean; lost_no_reply_days: number;
  lost_proposal_enabled: boolean; lost_proposal_days: number;
  lost_no_show_enabled: boolean; lost_no_show_days: number;
  followup_no_reply_enabled: boolean; followup_proposal_enabled: boolean;
  followup_no_show_enabled: boolean; followup_lost_enabled: boolean;
};

export const CRM_RULE_DEFAULTS: CrmRules = {
  lost_no_reply_enabled: true, lost_no_reply_days: 7,
  lost_proposal_enabled: true, lost_proposal_days: 30,
  lost_no_show_enabled: true, lost_no_show_days: 7,
  followup_no_reply_enabled: true, followup_proposal_enabled: true,
  followup_no_show_enabled: true, followup_lost_enabled: false,
};

export type FollowupLead = {
  id: string; full_name: string; phone: string | null; kanban_stage: string;
  stage_changed_at: string | null; created_at: string; last_interaction_at?: string | null;
  last_incoming_at?: string | null; proposal_sent_at?: string | null; no_show_at?: string | null;
};

export type FollowupKind = 'no_reply' | 'proposal' | 'no_show' | 'lost';
export type Followup = { lead: FollowupLead; kind: FollowupKind; label: string; message: string };

const H = 3600 * 1000;
const D = 24 * H;
const t = (v: string | null | undefined) => (v ? new Date(v).getTime() : 0);

/** Quem retomar hoje. Um lead aparece uma vez, pela tarefa mais importante. */
export function crmFollowups(leads: FollowupLead[], rules: CrmRules, now: Date = new Date()): Followup[] {
  const n = now.getTime();
  const out: Followup[] = [];
  for (const l of leads) {
    const name = firstName(l.full_name);
    const lastTouch = Math.max(t(l.last_incoming_at), t(l.last_interaction_at), t(l.stage_changed_at), t(l.created_at));
    if (rules.followup_no_show_enabled && l.kanban_stage === 'scheduled' && l.no_show_at) {
      out.push({ lead: l, kind: 'no_show', label: 'Faltou: chamar para remarcar',
        message: `Oi, ${name}! Sentimos sua falta hoje. Quer escolher um novo horário? É só me dizer o melhor dia.` });
    } else if (rules.followup_proposal_enabled && l.kanban_stage === 'scheduled' && l.proposal_sent_at
      && n - t(l.proposal_sent_at) >= 2 * D && n - lastTouch >= 2 * D) {
      out.push({ lead: l, kind: 'proposal', label: 'Proposta enviada há 2 dias',
        message: `Oi, ${name}! Conseguiu ver a proposta que te enviei? Posso tirar alguma dúvida?` });
    } else if (rules.followup_no_reply_enabled && (l.kanban_stage === 'contacted' || l.kanban_stage === 'scheduling')
      && n - lastTouch >= D) {
      out.push({ lead: l, kind: 'no_reply', label: 'Sem resposta há 24 h',
        message: `Oi, ${name}! Passando para saber se posso te ajudar a escolher o melhor horário. 😊` });
    } else if (rules.followup_lost_enabled && l.kanban_stage === 'closed_lost'
      && n - t(l.stage_changed_at) >= 30 * D && n - t(l.stage_changed_at) < 37 * D) {
      out.push({ lead: l, kind: 'lost', label: 'Perdido há 30 dias: retomada única',
        message: `Oi, ${name}! Tudo bem? Temos horários nesta semana. Quer que eu reserve um para você?` });
    }
  }
  return out;
}
