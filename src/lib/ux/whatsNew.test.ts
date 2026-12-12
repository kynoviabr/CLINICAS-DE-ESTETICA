import { describe, expect, it } from 'vitest';
import { sinceText, whatsNewText } from './whatsNew';

const now = new Date(2026, 11, 11, 10, 0);

describe('novidades', () => {
  it('fala hoje, ontem ou a data', () => {
    expect(sinceText(new Date(2026, 11, 11, 8, 5).toISOString(), now)).toBe('desde hoje às 08:05');
    expect(sinceText(new Date(2026, 11, 10, 18, 40).toISOString(), now)).toBe('desde ontem às 18:40');
    expect(sinceText(new Date(2026, 11, 8, 9, 0).toISOString(), now)).toBe('desde 08/12/2026 às 09:00');
  });
  it('singular, plural e vazio', () => {
    const since = new Date(2026, 11, 10, 18, 40).toISOString();
    expect(whatsNewText('agenda', { total: 1, since }, now)).toBe('1 agendamento novo desde ontem às 18:40');
    expect(whatsNewText('agenda', { total: 3, since }, now)).toBe('3 agendamentos novos desde ontem às 18:40');
    expect(whatsNewText('crm', { total: 2, since }, now)).toBe('2 contatos novos no CRM desde ontem às 18:40');
    expect(whatsNewText('crm', { total: 0, since }, now)).toBe('');
    expect(whatsNewText('crm', null, now)).toBe('');
  });
});
