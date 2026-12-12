import { StatusBadge } from '@/components/ui/status-badge';

/** Selo do status do contrato. Os nomes vêm de statusLabels (um lugar só). */
export function ContractStatusBadge({ status }: { status: string }) {
  return <StatusBadge domain="contract" status={status} />;
}
