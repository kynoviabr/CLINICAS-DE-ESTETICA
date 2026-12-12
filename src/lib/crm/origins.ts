// Painel de origens do CRM: período e taxa de fechamento.
export type OriginPeriod = 'this_month' | 'last_month' | '90_days';

type Fns = {
  startOfMonth: (d: Date) => Date; endOfMonth: (d: Date) => Date;
  subMonths: (d: Date, n: number) => Date; subDays: (d: Date, n: number) => Date;
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function periodRange(p: OriginPeriod, now: Date, f: Fns): { from: string; to: string } {
  if (p === 'last_month') {
    const m = f.subMonths(now, 1);
    return { from: iso(f.startOfMonth(m)), to: iso(f.endOfMonth(m)) };
  }
  if (p === '90_days') return { from: iso(f.subDays(now, 90)), to: iso(now) };
  return { from: iso(f.startOfMonth(now)), to: iso(now) };
}

/** "25%" — fechados sobre novos; sem novos, "—". */
export function closeRate(won: number, total: number): string {
  if (!total) return '—';
  return `${Math.round((won / total) * 100)}%`;
}
