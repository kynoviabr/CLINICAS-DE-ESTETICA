// Abas da tela Financeiro. A aba fica no endereço (?aba=) e o mês (?mes=) vale para todas.
export const FINANCE_TABS = [
  { key: 'resumo', label: 'Resumo' },
  { key: 'a-pagar', label: 'A pagar' },
  { key: 'caixa', label: 'Caixa' },
  { key: 'notas', label: 'Notas fiscais' },
  { key: 'formas', label: 'Por forma de pagamento' },
  { key: 'dre', label: 'DRE' },
] as const;

export type FinanceTab = (typeof FINANCE_TABS)[number]['key'];

/** Quais abas a pessoa vê. "A pagar" só com Despesas ligado e para admin ou recepção. "Notas fiscais" para a admin, e para a equipe depois de ativada. */
export function visibleFinanceTabs(opts: { expenses: boolean; role: string | null; invoices?: boolean }): FinanceTab[] {
  const canExpenses = opts.expenses && (opts.role === 'admin' || opts.role === 'receptionist');
  return FINANCE_TABS.map((t) => t.key).filter((k) => (k !== 'a-pagar' || canExpenses) && (k !== 'notas' || opts.role === 'admin' || !!opts.invoices));
}

/** Endereço antigo → aba nova, guardando o mês. */
export function financeTabUrl(tab: FinanceTab, search = ''): string {
  const params = new URLSearchParams(search);
  if (tab === 'resumo') params.delete('aba');
  else params.set('aba', tab);
  const q = params.toString();
  return `/clinic/financeiro${q ? `?${q}` : ''}`;
}
