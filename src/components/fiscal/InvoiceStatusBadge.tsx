import { Badge } from '@/components/ui/badge';
import { FISCAL_STATUS, isTestInvoice, type FiscalInvoice } from '@/lib/finance/fiscal';

export function InvoiceStatusBadge({ invoice }: { invoice: Pick<FiscalInvoice, 'status' | 'environment' | 'provider_environment'> }) {
  const s = FISCAL_STATUS[invoice.status] ?? FISCAL_STATUS.processing;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge variant="secondary" className={s.className}>{s.label}</Badge>
      {isTestInvoice(invoice) && <Badge variant="outline">Teste, sem valor fiscal</Badge>}
    </span>
  );
}
