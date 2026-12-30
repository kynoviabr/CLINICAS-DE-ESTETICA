import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { BrandButton } from '@/components/ui/brand-button';
import { useToast } from '@/hooks/use-toast';
import { callFiscal, refreshFiscal, type FiscalResult } from '@/hooks/useFiscal';
import type { FiscalInvoice } from '@/lib/finance/fiscal';
import { errorMessage } from '@/lib/errors';

export function CancelInvoiceDialog({ invoice, onClose }: { invoice: FiscalInvoice | null; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (invoice) setReason(''); }, [invoice]);
  const size = reason.trim().length;

  const cancel = async () => {
    if (!invoice) return;
    setBusy(true);
    try {
      const { invoice: result } = await callFiscal<FiscalResult>({ action: 'cancel', invoiceId: invoice.id, reason });
      if (result.status === 'issued') toast({ title: 'A nota não foi cancelada', description: result.error_message ?? undefined, variant: 'destructive' });
      else toast({ title: 'Cancelamento pedido', description: 'O resultado aparece na lista.' });
      onClose();
    } catch (e) {
      toast({ title: 'A nota não foi cancelada', description: errorMessage(e, 'Tente de novo.'), variant: 'destructive' });
    } finally {
      refreshFiscal(qc);
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!invoice} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Cancelar nota {invoice?.number ?? ''}</DialogTitle>
          <DialogDescription>O cancelamento é registrado na prefeitura e não pode ser desfeito. O pagamento continua recebido.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="nf-reason">Motivo</Label>
          <Textarea id="nf-reason" rows={3} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: nota emitida com o valor errado" />
          <p className="text-xs text-muted-foreground">{size < 15 ? `Faltam ${15 - size} letras (mínimo de 15).` : 'Não escreva dados de saúde.'}</p>
        </div>
        <div className="flex justify-end gap-2">
          <BrandButton variant="outline" onClick={onClose} disabled={busy}>Voltar</BrandButton>
          <BrandButton onClick={cancel} disabled={busy || size < 15}>{busy ? 'Cancelando…' : 'Cancelar nota'}</BrandButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
