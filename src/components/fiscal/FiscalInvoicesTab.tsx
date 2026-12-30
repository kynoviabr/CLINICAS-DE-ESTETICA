import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BrandButton } from '@/components/ui/brand-button';
import { PageState } from '@/components/ui/page-state';
import { useToast } from '@/hooks/use-toast';
import { useUrlState } from '@/hooks/useUrlState';
import { useUserRole } from '@/hooks/useUserRole';
import { callFiscal, refreshFiscal, useFiscalInvoices, useFiscalPending, useFiscalSettings, useFollowInvoices } from '@/hooks/useFiscal';
import { isWaiting, missingForInvoice, type FiscalInvoice, type PendingPayment } from '@/lib/finance/fiscal';
import { todayIso } from '@/lib/finance/installments';
import { monthBounds, monthLabel, shiftMonth } from '@/lib/finance/simpleFinance';
import { formatBRL } from '@/lib/proposals/sale';
import { errorMessage } from '@/lib/errors';
import { CancelInvoiceDialog } from './CancelInvoiceDialog';
import { InvoicePdfButton } from './InvoicePdfButton';
import { InvoiceStatusBadge } from './InvoiceStatusBadge';
import { IssueInvoiceDialog } from './IssueInvoiceDialog';

const br = (d: string) => d.slice(0, 10).split('-').reverse().join('/');

/** Financeiro › Notas fiscais: pagamentos do mês sem nota e as notas já pedidas. */
export function FiscalInvoicesTab() {
  const { clinicId, role } = useUserRole();
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();
  const current = todayIso().slice(0, 7);
  const [rawMonth, setMonth] = useUrlState<string>('mes', current);
  const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : current;
  const { start, end } = monthBounds(month);
  const settings = useFiscalSettings(clinicId);
  const enabled = !!settings.data?.enabled;
  const pending = useFiscalPending(clinicId, start, end, enabled);
  const invoices = useFiscalInvoices(clinicId, start, end);
  const [issuing, setIssuing] = useState<PendingPayment | null>(null);
  const [cancelling, setCancelling] = useState<FiscalInvoice | null>(null);
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const rows = invoices.data ?? [];
  useFollowInvoices(rows);

  if (settings.isLoading) return <PageState kind="loading" />;
  if (settings.isError || invoices.isError || pending.isError) {
    return <PageState kind="error" onRetry={() => { settings.refetch(); invoices.refetch(); if (enabled) pending.refetch(); }} />;
  }
  if (!enabled && rows.length === 0) {
    return (
      <PageState kind="empty" title="A nota fiscal ainda não está ativada"
        description="Preencha os dados fiscais da clínica para emitir a nota a partir de cada pagamento recebido."
        action={role === 'admin' ? <BrandButton onClick={() => navigate('/clinic/settings?aba=nota-fiscal')}>Configurar nota fiscal</BrandButton> : undefined} />
    );
  }

  const refresh = async (id: string) => {
    setRefreshing(id);
    try {
      await callFiscal({ action: 'refresh', invoiceId: id });
    } catch (e) {
      toast({ title: 'Não foi possível atualizar', description: errorMessage(e, 'Tente de novo.'), variant: 'destructive' });
    } finally {
      refreshFiscal(qc);
      setRefreshing(null);
    }
  };

  const list = pending.data ?? [];
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1">
        <BrandButton size="sm" variant="ghost" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="h-4 w-4" /></BrandButton>
        <span className="min-w-36 text-center text-sm font-medium">{monthLabel(month)}</span>
        <BrandButton size="sm" variant="ghost" aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="h-4 w-4" /></BrandButton>
      </div>

      {enabled && settings.data?.environment !== 'producao' && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Modo de teste: as notas emitidas aqui não têm valor fiscal.</p>
      )}

      {enabled && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Pagamentos sem nota</CardTitle>
            <CardDescription>
              {list.length ? `${list.length} ${list.length === 1 ? 'pagamento recebido' : 'pagamentos recebidos'}, ${formatBRL(list.reduce((s, p) => s + Number(p.amount), 0))}` : 'Parcelas de contrato recebidas no mês.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {pending.isLoading ? <PageState kind="loading" rows={2} /> : list.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Nenhum pagamento esperando nota neste mês.</p>
            ) : (
              <ul className="divide-y">
                {list.map((p) => {
                  const missing = missingForInvoice(p);
                  return (
                    <li key={p.installment_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{p.patient_name}</p>
                        <p className="text-xs text-muted-foreground">
                          Pago em {br(p.paid_at)}{p.contract_number ? `, contrato ${p.contract_number}` : ''}{p.installments_count > 1 ? `, parcela ${p.installment_number} de ${p.installments_count}` : ''}
                        </p>
                        {missing.length > 0 && (
                          <p className="text-xs text-red-700">Falta {missing.join(' e ')}. <Link className="font-medium underline underline-offset-2" to={`/clinic/patients/${p.patient_id}`}>Abrir a ficha</Link></p>
                        )}
                        {p.last_error && <p className="text-xs text-red-700">Última tentativa: {p.last_error}</p>}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold tabular-nums">{formatBRL(Number(p.amount))}</span>
                        <BrandButton size="sm" onClick={() => setIssuing(p)} disabled={missing.length > 0}>Emitir nota</BrandButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="shadow-card">
        <CardHeader><CardTitle>Notas do mês</CardTitle></CardHeader>
        <CardContent>
          {invoices.isLoading ? <PageState kind="loading" rows={2} /> : rows.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma nota neste mês.</p>
          ) : (
            <ul className="divide-y">
              {rows.map((i) => (
                <li key={i.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium">{i.number ? `Nota ${i.number}` : 'Nota sem número'}, {i.taker_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatBRL(Number(i.amount))}, pago em {br(i.competence)}{i.contracts?.contract_number ? `, contrato ${i.contracts.contract_number}` : ''}
                    </p>
                    <InvoiceStatusBadge invoice={i} />
                    {i.error_message && <p className="text-xs text-red-700">{i.error_message}</p>}
                    {i.status === 'cancelled' && i.cancel_reason && <p className="text-xs text-muted-foreground">Motivo: {i.cancel_reason}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(isWaiting(i.status) || (i.status === 'issued' && i.error_message)) && (
                      <BrandButton size="sm" variant="outline" onClick={() => refresh(i.id)} disabled={refreshing === i.id}>
                        <RefreshCw className="h-3.5 w-3.5" /> {refreshing === i.id ? 'Atualizando…' : 'Atualizar'}
                      </BrandButton>
                    )}
                    {['issued', 'cancelled'].includes(i.status) && (
                      <>
                        <InvoicePdfButton id={i.id} number={i.number} />
                        <InvoicePdfButton id={i.id} number={i.number} kind="xml" />
                      </>
                    )}
                    {i.status === 'issued' && role === 'admin' && <BrandButton size="sm" variant="ghost" onClick={() => setCancelling(i)}>Cancelar nota</BrandButton>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {settings.data && <IssueInvoiceDialog payment={issuing} settings={settings.data} onClose={() => setIssuing(null)} />}
      <CancelInvoiceDialog invoice={cancelling} onClose={() => setCancelling(null)} />
    </div>
  );
}
