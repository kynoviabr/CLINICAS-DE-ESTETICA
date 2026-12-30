import type { Tables } from '@/integrations/supabase/types';
import type { Database } from '@/integrations/supabase/types';

export type FiscalSettings = Tables<'clinic_fiscal_settings'>;
export type FiscalInvoice = Tables<'fiscal_invoices'> & { patients?: { full_name: string } | null; contracts?: { contract_number: string | null } | null };
export type PendingPayment = Database['public']['Functions']['fiscal_pending_payments']['Returns'][number];

export const FISCAL_STATUS: Record<string, { label: string; className: string }> = {
  sending: { label: 'Enviando', className: 'bg-amber-100 text-amber-800' },
  queued: { label: 'Processando', className: 'bg-amber-100 text-amber-800' },
  processing: { label: 'Processando', className: 'bg-amber-100 text-amber-800' },
  issued: { label: 'Emitida', className: 'bg-emerald-100 text-emerald-800' },
  error: { label: 'Com erro', className: 'bg-red-100 text-red-800' },
  cancelling: { label: 'Cancelando', className: 'bg-amber-100 text-amber-800' },
  cancelled: { label: 'Cancelada', className: 'bg-muted text-muted-foreground' },
};

export const isWaiting = (status: string) => ['sending', 'queued', 'processing', 'cancelling'].includes(status);
/** Vale o ambiente que o emissor informou; sem ele, o configurado na clínica. */
export const isTestInvoice = (i: Pick<FiscalInvoice, 'environment' | 'provider_environment'>) => (i.provider_environment ?? i.environment) !== 'producao';

/** "06.02.00" ou "060200" → "060200"; incompleto → null. */
export function normalizeServiceCode(value: string | null | undefined): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  return digits.length === 6 ? digits : null;
}

export function formatServiceCode(value: string | null | undefined): string {
  const d = normalizeServiceCode(value);
  return d ? `${d.slice(0, 2)}.${d.slice(2, 4)}.${d.slice(4)}` : '';
}

/** Descrição sugerida: genérica de propósito, sem nome de procedimento, dado de saúde nem parcela. */
export function invoiceDescription(base: string, p: Pick<PendingPayment, 'contract_number'>): string {
  const parts = [base.trim() || 'Serviços de estética'];
  if (p.contract_number) parts.push(`Contrato ${p.contract_number}`);
  return parts.join('. ');
}

/** Complemento da linha: venda no cartão é um recebimento só; nas outras formas, cada parcela é um. */
export function paymentPart(p: Pick<PendingPayment, 'installment_number' | 'installments_count' | 'card_installments'>): string {
  if (p.card_installments) return p.card_installments > 1 ? `venda no cartão, ${p.card_installments} parcelas` : 'venda no cartão';
  return p.installments_count > 1 ? `parcela ${p.installment_number} de ${p.installments_count}` : '';
}

/** O que falta para emitir. Vazio = pode emitir. */
export function missingForInvoice(p: Pick<PendingPayment, 'taker_name' | 'taker_cpf'>): string[] {
  const missing: string[] = [];
  if (!p.taker_name?.trim()) missing.push('nome de quem paga');
  if (!/^\d{11}$/.test(p.taker_cpf ?? '')) missing.push('CPF de quem paga');
  return missing;
}

export const formatCpf = (cpf: string) => cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');

/** Nome do segredo com a chave do emissor (o mesmo usado na função nota-fiscal). */
export const fiscalKeyName = (clinicId: string) => `NOTAAS_KEY_${clinicId.replace(/-/g, '').toUpperCase()}`;
