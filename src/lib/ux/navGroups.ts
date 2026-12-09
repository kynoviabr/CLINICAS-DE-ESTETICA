/** Seções do menu (D5): ninguém perde item; seção vazia some. */
export type NavSection = 'top' | 'atendimento' | 'vendas' | 'gestao' | 'sistema';

export const NAV_SECTIONS: { id: Exclude<NavSection, 'top'>; label: string }[] = [
  { id: 'atendimento', label: 'Atendimento' },
  { id: 'vendas', label: 'Vendas' },
  { id: 'gestao', label: 'Gestão' },
  { id: 'sistema', label: 'Sistema' },
];

export const NAV_SECTION_OF: Record<string, NavSection> = {
  '/clinic/meu-dia': 'top',
  '/clinic': 'top',
  '/clinic/appointments': 'atendimento',
  '/clinic/patients': 'atendimento',
  '/clinic/sessions': 'atendimento',
  '/clinic/evolution': 'atendimento',
  '/clinic/photos': 'atendimento',
  '/clinic/feedback': 'atendimento',
  '/clinic/retorno': 'atendimento',
  '/clinic/treatments': 'atendimento',
  '/clinic/crm': 'vendas',
  '/clinic/conversas': 'vendas',
  '/clinic/proposals': 'vendas',
  '/clinic/contracts': 'vendas',
  '/clinic/metas/acompanhamento': 'vendas',
  '/clinic/financeiro': 'gestao',
  '/clinic/despesas': 'gestao',
  '/clinic/estoque': 'gestao',
  '/clinic/reports': 'gestao',
  '/clinic/automacoes': 'sistema',
  '/clinic/settings': 'sistema',
};

export function groupNav<T extends { to: string }>(items: T[]) {
  const top = items.filter((i) => (NAV_SECTION_OF[i.to] ?? 'sistema') === 'top');
  const sections = NAV_SECTIONS.map((s) => ({
    ...s,
    items: items.filter((i) => (NAV_SECTION_OF[i.to] ?? 'sistema') === s.id),
  })).filter((s) => s.items.length > 0);
  return { top, sections };
}

/** Rota ativa: exata para /clinic, por prefixo nas demais. */
export function isNavActive(pathname: string, to: string) {
  return pathname === to || (to !== '/clinic' && pathname.startsWith(to));
}
