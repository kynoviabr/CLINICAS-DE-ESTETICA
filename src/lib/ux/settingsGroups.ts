/** Abas de Configurações em 5 grupos (spec UX Fase 1 §6). Valores = ?aba= da URL. */
export const SETTINGS_TAB_LABELS: Record<string, string> = {
  general: 'Geral',
  branding: 'Marca',
  parameters: 'Parâmetros',
  professionals: 'Profissionais',
  team: 'Equipe e acessos',
  roles: 'Cargos',
  entities: 'Conselhos',
  treatments: 'Tratamentos',
  categories: 'Categorias',
  costs: 'Insumos e produtos',
  anamnese: 'Anamnese',
  atendimento: 'Atendimento',
  'crm-kanban': 'CRM',
  goals: 'Metas',
  'contract-template': 'Contrato padrão',
  pagamentos: 'Pagamentos',
  'nota-fiscal': 'Nota fiscal',
  whatsapp: 'WhatsApp',
};

export const SETTINGS_GROUPS: { label: string; tabs: string[] }[] = [
  { label: 'Clínica', tabs: ['general', 'branding', 'parameters'] },
  { label: 'Equipe e acesso', tabs: ['professionals', 'team', 'roles', 'entities'] },
  { label: 'Atendimento', tabs: ['treatments', 'categories', 'costs', 'anamnese', 'atendimento'] },
  { label: 'Vendas', tabs: ['crm-kanban', 'goals', 'contract-template', 'pagamentos', 'nota-fiscal'] },
  { label: 'Integrações', tabs: ['whatsapp'] },
];

/** Grupos só com as abas visíveis e que batem com o filtro (sem acento, sem caixa). */
export function visibleSettingsGroups(isVisible: (tab: string) => boolean, filter = '') {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const f = norm(filter.trim());
  return SETTINGS_GROUPS.map((g) => ({
    label: g.label,
    tabs: g.tabs.filter((t) => isVisible(t) && (!f || norm(SETTINGS_TAB_LABELS[t]).includes(f) || norm(g.label).includes(f))),
  })).filter((g) => g.tabs.length > 0);
}
