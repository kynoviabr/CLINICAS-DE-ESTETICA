// Primeiros passos de uso (spec UX Fase 3 §4). O banco diz o que está feito (onboarding_steps);
// aqui ficam os textos e para onde cada passo leva.
export type FirstStepKey = 'tratamentos' | 'cuidados' | 'whatsapp' | 'automacoes' | 'pesquisa' | 'agendamento' | 'proposta';
export type FirstStep = { key: FirstStepKey; done: boolean; role: string | null };
export type FirstStepsData = { solo: boolean; steps: FirstStep[] };

export const FIRST_STEP_TEXT: Record<FirstStepKey, { title: string; href: string }> = {
  tratamentos: { title: 'Cadastrar os tratamentos, com preço e duração', href: '/clinic/settings?aba=treatments' },
  cuidados: { title: 'Revisar os cuidados pós-procedimento', href: '/clinic/settings?aba=treatments' },
  whatsapp: { title: 'Conectar o WhatsApp', href: '/clinic/settings?aba=whatsapp' },
  automacoes: { title: 'Ligar o lembrete automático', href: '/clinic/automacoes' },
  pesquisa: { title: 'Ligar a pesquisa de satisfação', href: '/clinic/settings?aba=atendimento' },
  agendamento: { title: 'Fazer o primeiro agendamento', href: '/clinic/appointments?openNew=1' },
  proposta: { title: 'Fazer a primeira proposta', href: '/clinic/proposals?openNew=1' },
};

const ROLE_TEXT: Record<string, string> = { admin: 'administração', receptionist: 'recepção', sales: 'comercial', professional: 'profissional' };

/** "Fazer o primeiro agendamento (recepção)" com equipe; sem o papel quando a clínica é de uma pessoa só. */
export function firstStepTitle(step: FirstStep): string {
  const base = FIRST_STEP_TEXT[step.key]?.title ?? step.key;
  return step.role ? `${base} (${ROLE_TEXT[step.role] ?? step.role})` : base;
}

/** Só o que falta, na ordem. */
export function pendingSteps(data: FirstStepsData | null | undefined): FirstStep[] {
  return (data?.steps ?? []).filter((s) => !s.done && FIRST_STEP_TEXT[s.key]);
}
