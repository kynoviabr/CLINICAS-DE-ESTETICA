import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { functionError } from '@/lib/errors';
import { deliverPdf, isNativeApp } from '@/lib/documents/output';
import { isWaiting, type FiscalInvoice, type FiscalSettings, type PendingPayment } from '@/lib/finance/fiscal';

const SELECT = '*, patients(full_name), contracts(contract_number)';

export function useFiscalSettings(clinicId: string | null | undefined) {
  return useQuery({
    queryKey: ['fiscal-settings', clinicId],
    queryFn: async (): Promise<FiscalSettings | null> => {
      const { data, error } = await supabase.from('clinic_fiscal_settings').select('*').eq('clinic_id', clinicId!).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!clinicId,
  });
}

export function useFiscalInvoices(clinicId: string | null | undefined, start: string, end: string) {
  return useQuery({
    queryKey: ['fiscal-invoices', clinicId, start],
    queryFn: async () => {
      const { data, error } = await supabase.from('fiscal_invoices').select(SELECT).eq('clinic_id', clinicId!)
        .gte('competence', start).lte('competence', end).order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as FiscalInvoice[];
    },
    enabled: !!clinicId,
  });
}

export function useFiscalPending(clinicId: string | null | undefined, start: string, end: string, enabled: boolean) {
  return useQuery({
    queryKey: ['fiscal-pending', clinicId, start],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('fiscal_pending_payments', { p_clinic_id: clinicId!, p_start: start, p_end: end });
      if (error) throw error;
      return (data ?? []) as PendingPayment[];
    },
    enabled: !!clinicId && enabled,
  });
}

export async function callFiscal<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('nota-fiscal', { body });
  if (error) throw await functionError(error);
  return data as T;
}

export type FiscalResult = { invoice: { id: string; status: string; number: string | null; error_message: string | null } };

export function refreshFiscal(qc: QueryClient) {
  for (const key of ['fiscal-invoices', 'fiscal-pending', 'patient-invoices']) qc.invalidateQueries({ queryKey: [key] });
}

/** Enquanto houver nota em andamento na tela, pergunta ao emissor (até 12 vezes, a cada 8 segundos). */
export function useFollowInvoices(invoices: FiscalInvoice[]) {
  const qc = useQueryClient();
  const ids = useMemo(() => invoices.filter((i) => isWaiting(i.status)).map((i) => i.id).slice(0, 5).join(','), [invoices]);
  useEffect(() => {
    if (!ids) return;
    let rounds = 0;
    let busy = false;
    const timer = setInterval(async () => {
      if (busy || document.hidden) return;
      if (++rounds > 12) { clearInterval(timer); return; }
      busy = true;
      await Promise.allSettled(ids.split(',').map((invoiceId) => callFiscal({ action: 'refresh', invoiceId })));
      refreshFiscal(qc);
      busy = false;
    }, 8000);
    return () => clearInterval(timer);
  }, [ids, qc]);
}

/** Baixa o PDF ou o XML pelo nosso servidor (o endereço do emissor não aparece para ninguém). */
export async function downloadInvoice(id: string, number: string | null, kind: 'pdf' | 'xml') {
  const raw = await callFiscal<Blob>({ action: 'document', invoiceId: id, kind });
  const name = `Nota-fiscal-${number || id.slice(0, 8)}`;
  if (kind === 'pdf') {
    await deliverPdf(new Blob([raw], { type: 'application/pdf' }), name, `Nota fiscal ${number ?? ''}`.trim());
    return;
  }
  if (isNativeApp()) throw new Error('Baixe o XML pelo computador.');
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/xml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.xml`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
