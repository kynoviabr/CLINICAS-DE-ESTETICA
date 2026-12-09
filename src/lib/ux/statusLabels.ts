import type { BadgeStatus } from '@/components/ui/brand-badge';

/** Nome em português e tom do selo de cada status salvo no banco (spec UX Fase 1 §2). */
export type StatusDomain = 'appointment' | 'proposal' | 'contract' | 'installment' | 'patient' | 'anamnese';
type Entry = { label: string; tone: BadgeStatus };

export const STATUS_LABELS: Record<StatusDomain, Record<string, Entry>> = {
  appointment: {
    scheduled: { label: 'Agendado', tone: 'scheduled' },
    confirmed: { label: 'Confirmado', tone: 'confirmed' },
    in_progress: { label: 'Em atendimento', tone: 'in_progress' },
    completed: { label: 'Concluído', tone: 'completed' },
    cancelled: { label: 'Cancelado', tone: 'cancelled' },
    no_show: { label: 'Não compareceu', tone: 'no_show' },
    rescheduled: { label: 'Remarcado', tone: 'scheduled' },
  },
  proposal: {
    draft: { label: 'Rascunho', tone: 'draft' },
    sent: { label: 'Enviada', tone: 'sent' },
    accepted: { label: 'Aprovada', tone: 'approved' },
    rejected: { label: 'Recusada', tone: 'rejected' },
    expired: { label: 'Vencida', tone: 'expired' },
  },
  contract: {
    pending_upload: { label: 'Gerado', tone: 'draft' },
    pending_confirmation: { label: 'Assinado recebido', tone: 'pending' },
    overdue: { label: 'Revisar documento', tone: 'overdue' },
    confirmed: { label: 'Ativo', tone: 'approved' },
    cancelled: { label: 'Cancelado', tone: 'cancelled' },
  },
  installment: {
    previsto: { label: 'A receber', tone: 'pending' },
    pago: { label: 'Pago', tone: 'paid' },
    cancelado: { label: 'Cancelado', tone: 'cancelled' },
  },
  patient: {
    active: { label: 'Ativo', tone: 'active' },
    inactive: { label: 'Inativo', tone: 'default' },
    completed: { label: 'Tratamento concluído', tone: 'completed' },
    pending: { label: 'Pendente', tone: 'pending' },
  },
  anamnese: {
    valid: { label: 'Anamnese em dia', tone: 'approved' },
    pending: { label: 'Anamnese pendente', tone: 'pending' },
    expired: { label: 'Anamnese vencida', tone: 'expired' },
  },
};

/** Nunca devolve o código cru: sem mapa, mostra "Outro". */
export function statusLabel(domain: StatusDomain, code: string | null | undefined): Entry {
  if (!code) return { label: '—', tone: 'default' };
  return STATUS_LABELS[domain][code] ?? { label: 'Outro', tone: 'default' };
}
