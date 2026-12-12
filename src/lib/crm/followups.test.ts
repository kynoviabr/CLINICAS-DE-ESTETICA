import { describe, expect, it } from 'vitest';
import { CRM_RULE_DEFAULTS, crmFollowups, type FollowupLead } from './followups';
import { closeRate, periodRange } from './origins';
import { lostCountdown, withSystemStages, normalizeStageCode } from './model';
import { endOfMonth, startOfMonth, subDays, subMonths } from 'date-fns';

const now = new Date('2026-12-09T12:00:00');
const base: FollowupLead = { id: '1', full_name: 'Karine Lima', phone: '13999990000', kanban_stage: 'contacted', stage_changed_at: '2026-12-07T10:00:00', created_at: '2026-12-07T10:00:00' };

describe('CRM automático', () => {
  it('retomada após 24 h sem resposta', () => {
    const f = crmFollowups([base], CRM_RULE_DEFAULTS, now);
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('no_reply');
    expect(f[0].message).toContain('Karine');
    expect(crmFollowups([{ ...base, last_incoming_at: '2026-12-09T08:00:00' }], CRM_RULE_DEFAULTS, now)).toHaveLength(0);
  });
  it('proposta há 2 dias, falta e regra desligada', () => {
    const p = { ...base, kanban_stage: 'scheduled', proposal_sent_at: '2026-12-06T10:00:00', stage_changed_at: '2026-12-06T10:00:00' };
    expect(crmFollowups([p], CRM_RULE_DEFAULTS, now)[0].kind).toBe('proposal');
    expect(crmFollowups([{ ...p, no_show_at: '2026-12-08T10:00:00' }], CRM_RULE_DEFAULTS, now)[0].kind).toBe('no_show');
    expect(crmFollowups([p], { ...CRM_RULE_DEFAULTS, followup_proposal_enabled: false }, now)).toHaveLength(0);
  });
  it('perdido há 30 dias só se ligado', () => {
    const l = { ...base, kanban_stage: 'closed_lost', stage_changed_at: '2026-11-08T10:00:00' };
    expect(crmFollowups([l], CRM_RULE_DEFAULTS, now)).toHaveLength(0);
    expect(crmFollowups([l], { ...CRM_RULE_DEFAULTS, followup_lost_enabled: true }, now)[0].kind).toBe('lost');
  });
  it('aviso de Perdido só a 2 dias', () => {
    expect(lostCountdown('2026-12-15T12:00:00', now)).toBeNull();
    expect(lostCountdown('2026-12-11T12:00:00', now)).toBe('Vai para Perdido em 2 dias');
    expect(lostCountdown('2026-12-10T10:00:00', now)).toBe('Vai para Perdido amanhã');
    expect(lostCountdown('2026-12-09T10:00:00', now)).toBe('Vai para Perdido hoje');
  });
  it('etapas: Proposta vira Agendado e Agendamento entra depois de Conversa', () => {
    expect(normalizeStageCode('proposal_sent')).toBe('scheduled');
    const list = withSystemStages([{ code: 'new_lead' }, { code: 'contacted' }, { code: 'retorno' }, { code: 'scheduled' }, { code: 'scheduled' }, { code: 'closed_won' }, { code: 'closed_lost' }], (code) => ({ code }));
    expect(list.map((s) => s.code)).toEqual(['new_lead', 'contacted', 'scheduling', 'retorno', 'scheduled', 'closed_won', 'closed_lost']);
  });
  it('origens: período e taxa', () => {
    const f = { startOfMonth, endOfMonth, subMonths, subDays };
    expect(periodRange('this_month', now, f)).toEqual({ from: '2026-12-01', to: '2026-12-09' });
    expect(periodRange('last_month', now, f)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(closeRate(1, 4)).toBe('25%');
    expect(closeRate(0, 0)).toBe('—');
  });
});
