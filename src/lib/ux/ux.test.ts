import { describe, it, expect } from 'vitest';
import { STATUS_LABELS, statusLabel } from './statusLabels';
import { alertText, sortAlerts, alertsTotal } from './alerts';
import { groupNav, NAV_SECTION_OF } from './navGroups';
import { SETTINGS_GROUPS } from './settingsGroups';

describe('statusLabels', () => {
  it('todo status conhecido tem nome em português diferente do código', () => {
    for (const domain of Object.values(STATUS_LABELS)) {
      for (const [code, e] of Object.entries(domain)) {
        expect(e.label).not.toBe(code);
        expect(e.label.length).toBeGreaterThan(1);
      }
    }
  });
  it('código desconhecido não aparece cru', () => {
    expect(statusLabel('proposal', 'weird_code').label).toBe('Outro');
    expect(statusLabel('appointment', 'no_show').label).toBe('Não compareceu');
    expect(statusLabel('contract', null).label).toBe('—');
  });
});

describe('alerts', () => {
  it('ordena por urgência, ignora zerados e soma', () => {
    const list = sortAlerts([
      { code: 'low_stock', total: 2, url: '' },
      { code: 'overdue', total: 1, url: '' },
      { code: 'new_leads', total: 0, url: '' },
      { code: 'confirm_tomorrow', total: 3, url: '' },
    ]);
    expect(list.map((a) => a.code)).toEqual(['overdue', 'confirm_tomorrow', 'low_stock']);
    expect(alertsTotal(list)).toBe(6);
    expect(alertText(list[1])).toBe('3 confirmações pendentes para amanhã');
    expect(alertText({ code: 'overdue', total: 1, url: '' })).toBe('1 parcela vencida');
  });
});

describe('navGroups', () => {
  it('agrupa sem perder itens e some com seção vazia', () => {
    const items = ['/clinic/meu-dia', '/clinic', '/clinic/crm', '/clinic/patients'].map((to) => ({ to }));
    const g = groupNav(items);
    expect(g.top.map((i) => i.to)).toEqual(['/clinic/meu-dia', '/clinic']);
    expect(g.sections.map((s) => s.id)).toEqual(['atendimento', 'vendas']);
    const total = g.top.length + g.sections.reduce((s, x) => s + x.items.length, 0);
    expect(total).toBe(items.length);
  });
  it('todas as 20 telas antigas têm seção', () => {
    expect(Object.keys(NAV_SECTION_OF).length).toBe(21);
  });
});

describe('settingsGroups', () => {
  it('cada aba aparece em um só grupo', () => {
    const all = SETTINGS_GROUPS.flatMap((g) => g.tabs);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(17);
  });
});
