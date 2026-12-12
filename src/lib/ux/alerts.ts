/** Avisos do sino (clinic_alerts). Texto curto e ordem de urgência. */
export type ClinicAlert = { code: string; total: number; url: string };

const TEXT: Record<string, (n: number) => string> = {
  survey_low: (n) => (n === 1 ? '1 paciente precisa de retorno (pesquisa)' : `${n} pacientes precisam de retorno (pesquisa)`),
  overdue: (n) => (n === 1 ? '1 parcela vencida' : `${n} parcelas vencidas`),
  confirm_tomorrow: (n) => (n === 1 ? '1 confirmação pendente para amanhã' : `${n} confirmações pendentes para amanhã`),
  no_show: (n) => (n === 1 ? '1 falta para remarcar' : `${n} faltas para remarcar`),
  new_leads: (n) => (n === 1 ? '1 novo contato no CRM' : `${n} novos contatos no CRM`),
  low_stock: (n) => (n === 1 ? '1 item com estoque baixo' : `${n} itens com estoque baixo`),
};
const ORDER = ['survey_low', 'overdue', 'confirm_tomorrow', 'no_show', 'new_leads', 'low_stock'];

export function alertText(a: ClinicAlert): string {
  return TEXT[a.code]?.(a.total) ?? `${a.total} pendência(s)`;
}

export function sortAlerts(list: ClinicAlert[]): ClinicAlert[] {
  const rank = (c: string) => (ORDER.indexOf(c) === -1 ? 99 : ORDER.indexOf(c));
  return [...list].filter((a) => a.total > 0).sort((a, b) => rank(a.code) - rank(b.code));
}

export function alertsTotal(list: ClinicAlert[]): number {
  return list.reduce((s, a) => s + (a.total > 0 ? a.total : 0), 0);
}
