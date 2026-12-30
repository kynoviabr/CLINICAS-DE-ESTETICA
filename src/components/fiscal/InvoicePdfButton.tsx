import { useState } from 'react';
import { FileText } from 'lucide-react';
import { BrandButton } from '@/components/ui/brand-button';
import { useToast } from '@/hooks/use-toast';
import { downloadInvoice } from '@/hooks/useFiscal';
import { errorMessage } from '@/lib/errors';

export function InvoicePdfButton({ id, number, kind = 'pdf', className }: { id: string; number: string | null; kind?: 'pdf' | 'xml'; className?: string }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    try {
      await downloadInvoice(id, number, kind);
    } catch (e) {
      toast({ title: 'Não foi possível baixar a nota', description: errorMessage(e, 'Tente de novo.'), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <BrandButton size="sm" variant="outline" className={className} onClick={open} disabled={busy}>
      <FileText className="h-3.5 w-3.5" /> {busy ? 'Baixando…' : kind === 'xml' ? 'XML' : 'Nota fiscal'}
    </BrandButton>
  );
}
