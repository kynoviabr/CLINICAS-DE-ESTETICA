import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { BrandButton } from '@/components/ui/brand-button';
import { useToast } from '@/hooks/use-toast';
import { callFiscal, refreshFiscal, type FiscalResult } from '@/hooks/useFiscal';
import { formatCpf, formatServiceCode, invoiceDescription, normalizeServiceCode, type FiscalSettings, type PendingPayment } from '@/lib/finance/fiscal';
import { formatBRL } from '@/lib/proposals/sale';
import { errorMessage } from '@/lib/errors';

/** Conferência antes de emitir. Valor, data e quem paga vêm do pagamento e não se editam aqui. */
export function IssueInvoiceDialog({ payment, settings, onClose }: { payment: PendingPayment | null; settings: FiscalSettings; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [description, setDescription] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!payment) return;
    setDescription(invoiceDescription(settings.service_description, payment));
    setCode(formatServiceCode(payment.service_code));
  }, [payment, settings.service_description]);

  const test = settings.environment !== 'producao';
  const serviceCode = normalizeServiceCode(code);

  const issue = async () => {
    if (!payment) return;
    setBusy(true);
    try {
      const { invoice } = await callFiscal<FiscalResult>({ action: 'emit', installmentId: payment.installment_id, description, serviceCode });
      if (invoice.status === 'error') {
        toast({ title: 'A nota não foi emitida', description: invoice.error_message ?? undefined, variant: 'destructive' });
      } else {
        toast({ title: 'Nota enviada', description: 'A prefeitura costuma responder em instantes. O resultado aparece na lista.' });
      }
      onClose();
    } catch (e) {
      toast({ title: 'A nota não foi emitida', description: errorMessage(e, 'Tente de novo.'), variant: 'destructive' });
    } finally {
      refreshFiscal(qc);
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!payment} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{test ? 'Emitir nota de teste' : 'Emitir nota fiscal'}</DialogTitle>
          <DialogDescription>{test ? 'Esta nota não tem valor fiscal.' : 'Confira antes de emitir. Depois, só dá para cancelar.'}</DialogDescription>
        </DialogHeader>
        {payment && (
          <div className="space-y-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border bg-muted/40 p-3 text-sm">
              <dt className="text-muted-foreground">Valor</dt><dd className="font-semibold">{formatBRL(Number(payment.amount))}</dd>
              <dt className="text-muted-foreground">Em nome de</dt><dd>{payment.taker_name}</dd>
              <dt className="text-muted-foreground">CPF</dt><dd>{formatCpf(payment.taker_cpf)}</dd>
              <dt className="text-muted-foreground">Pago em</dt><dd>{payment.paid_at.split('-').reverse().join('/')}</dd>
              <dt className="text-muted-foreground">ISS</dt><dd>{String(settings.iss_rate ?? 0).replace('.', ',')}%</dd>
            </dl>
            {(payment.card_installments ?? 0) > 1 && (
              <p className="text-xs text-muted-foreground">Uma nota para a venda inteira no cartão, sem descontar a taxa da maquininha.</p>
            )}
            {payment.taker_name !== payment.patient_name && (
              <p className="text-xs text-muted-foreground">A nota sai para quem paga o contrato. Paciente: {payment.patient_name}.</p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="nf-desc">Descrição do serviço</Label>
              <Textarea id="nf-desc" rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
              <p className="text-xs text-muted-foreground">Não escreva o procedimento nem dados de saúde: a nota circula fora da clínica.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nf-code">Código de serviço</Label>
              <Input id="nf-code" inputMode="numeric" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} />
              {!payment.service_code && <p className="text-xs text-muted-foreground">Este contrato tem tratamentos com códigos diferentes. Escolha o que vale para este pagamento.</p>}
            </div>
            <div className="flex justify-end gap-2">
              <BrandButton variant="outline" onClick={onClose} disabled={busy}>Voltar</BrandButton>
              <BrandButton onClick={issue} disabled={busy || !serviceCode || description.trim().length < 5}>
                {busy ? 'Emitindo…' : test ? 'Emitir nota de teste' : 'Emitir nota fiscal'}
              </BrandButton>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
