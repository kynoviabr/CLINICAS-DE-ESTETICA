import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { formatBRL } from '@/lib/proposals/sale';
import { InvoicePdfButton } from './InvoicePdfButton';
import { InvoiceStatusBadge } from './InvoiceStatusBadge';

const br = (d: string) => d.slice(0, 10).split('-').reverse().join('/');

/** Notas da paciente na ficha. Só aparece quando existe nota e a pessoa tem acesso ao financeiro. */
export function PatientInvoicesCard({ patientId }: { patientId: string }) {
  const { data: invoices = [] } = useQuery({
    queryKey: ['patient-invoices', patientId],
    queryFn: async () => {
      const { data, error } = await supabase.from('fiscal_invoices')
        .select('id, number, amount, competence, status, environment, provider_environment, contracts(contract_number)')
        .eq('patient_id', patientId).neq('status', 'error').order('competence', { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!invoices.length) return null;
  return (
    <Card className="mt-4 shadow-card">
      <CardHeader><CardTitle>Notas fiscais</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {invoices.map((i) => (
          <div key={i.id} className="flex flex-col gap-2 rounded-lg bg-secondary/50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium">{i.number ? `Nota ${i.number}` : 'Nota em andamento'}, {formatBRL(Number(i.amount))}</p>
              <p className="text-xs text-muted-foreground">
                Pagamento de {br(i.competence)}{i.contracts && 'contract_number' in i.contracts && i.contracts.contract_number ? `, contrato ${i.contracts.contract_number}` : ''}
              </p>
              <InvoiceStatusBadge invoice={i} />
            </div>
            {['issued', 'cancelled'].includes(i.status) && <InvoicePdfButton id={i.id} number={i.number} />}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
