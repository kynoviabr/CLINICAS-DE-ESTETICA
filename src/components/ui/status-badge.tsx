import { BrandBadge } from '@/components/ui/brand-badge';
import { statusLabel, type StatusDomain } from '@/lib/ux/statusLabels';

/** Selo de status com nome em português (nunca o código do banco). */
export function StatusBadge({ domain, status, className }: { domain: StatusDomain; status: string | null | undefined; className?: string }) {
  const s = statusLabel(domain, status);
  return <BrandBadge status={s.tone} className={className}>{s.label}</BrandBadge>;
}
