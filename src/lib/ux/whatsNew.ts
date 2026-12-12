/** Novidades desde a última olhada (whats_new). Área sem acesso vem como null. */
export type WhatsNewArea = 'agenda' | 'crm';
export type WhatsNewItem = { total: number; since: string };
export type WhatsNew = Partial<Record<WhatsNewArea, WhatsNewItem | null>>;

const NOUN: Record<WhatsNewArea, [string, string]> = {
  agenda: ['agendamento novo', 'agendamentos novos'],
  crm: ['contato novo no CRM', 'contatos novos no CRM'],
};

const pad = (n: number) => String(n).padStart(2, '0');

/** "desde hoje às 08:15", "desde ontem às 18:40" ou "desde 08/12/2026 às 09:00". */
export function sinceText(sinceIso: string, now: Date = new Date()): string {
  const d = new Date(sinceIso);
  const hora = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((dia(now) - dia(d)) / 86_400_000);
  if (diff === 0) return `desde hoje às ${hora}`;
  if (diff === 1) return `desde ontem às ${hora}`;
  return `desde ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${hora}`;
}

/** Texto da faixa: "3 agendamentos novos desde ontem às 18:40". Vazio quando não há nada. */
export function whatsNewText(area: WhatsNewArea, item: WhatsNewItem | null | undefined, now?: Date): string {
  if (!item || item.total <= 0) return '';
  const [one, many] = NOUN[area];
  return `${item.total} ${item.total === 1 ? one : many} ${sinceText(item.since, now)}`;
}

export const WHATS_NEW_ROUTES: Record<string, WhatsNewArea> = {
  '/clinic/appointments': 'agenda',
  '/clinic/crm': 'crm',
};
