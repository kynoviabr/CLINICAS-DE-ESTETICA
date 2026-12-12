import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { PageState } from '@/components/ui/page-state';
import { PAGE_SIZE, pageCount, pageLabel, type SortDir } from '@/lib/table/tableState';
import { cn } from '@/lib/utils';

export type DataColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  /** Direção do 1º clique (datas e valores costumam começar do maior). */
  defaultDir?: SortDir;
  className?: string;
};
export type RowAction<T> = { label: string; icon?: ReactNode; onSelect: (row: T) => void; destructive?: boolean; hidden?: (row: T) => boolean };

type Props<T> = {
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  total: number;
  page: number;
  onPage: (page: number) => void;
  sort?: string;
  dir?: SortDir;
  onSort?: (key: string, defaultDir?: SortDir) => void;
  onRowClick?: (row: T) => void;
  actions?: RowAction<T>[];
  /** Cartão no celular; sem ele, mostra as 3 primeiras colunas. */
  mobileCard?: (row: T) => ReactNode;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  empty: { title: string; description?: string; action?: ReactNode };
  pageSize?: number;
  caption?: string;
};

/** Tabela padrão (spec UX Fase 2 §1): cabeçalho fixo, ordenação, menu ⋯, paginação e cartões no celular. */
export function DataTable<T>(p: Props<T>) {
  const size = p.pageSize ?? PAGE_SIZE;
  if (p.loading) return <div className="rounded-xl bg-card shadow-card"><PageState kind="loading" rows={6} /></div>;
  if (p.error) return <div className="rounded-xl bg-card shadow-card"><PageState kind="error" onRetry={p.onRetry} /></div>;
  if (!p.rows.length) return <div className="rounded-xl bg-card shadow-card"><PageState kind="empty" {...p.empty} /></div>;

  const menu = (row: T) => {
    const items = (p.actions ?? []).filter((a) => !a.hidden?.(row));
    if (!items.length) return null;
    return (
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger className="rounded p-1.5 text-muted-foreground hover:bg-secondary" aria-label="Ações" onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal className="h-4 w-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          {items.map((a) => (
            <DropdownMenuItem key={a.label} onClick={() => a.onSelect(row)} className={cn(a.destructive && 'text-destructive focus:text-destructive')}>
              {a.icon}<span className={cn(a.icon && 'ml-2')}>{a.label}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const sortIcon = (key: string) =>
    p.sort !== key ? <ArrowUpDown className="h-3 w-3 opacity-40" aria-hidden="true" />
      : p.dir === 'asc' ? <ArrowUp className="h-3 w-3" aria-hidden="true" /> : <ArrowDown className="h-3 w-3" aria-hidden="true" />;

  return (
    <div className="space-y-3">
      {/* Celular: cartões */}
      <ul className="space-y-2 md:hidden">
        {p.rows.map((row) => (
          <li key={p.rowKey(row)} className={cn('flex items-start gap-2 rounded-xl bg-card p-4 shadow-card', p.onRowClick && 'cursor-pointer')} onClick={() => p.onRowClick?.(row)}>
            <div className="min-w-0 flex-1">
              {p.mobileCard ? p.mobileCard(row) : (
                <div className="space-y-1">
                  {p.columns.slice(0, 3).map((c, i) => (
                    <div key={c.key} className={cn('text-sm', i === 0 ? 'font-medium text-foreground' : 'text-muted-foreground')}>{c.cell(row)}</div>
                  ))}
                </div>
              )}
            </div>
            {menu(row)}
          </li>
        ))}
      </ul>

      {/* Computador: tabela com cabeçalho fixo */}
      <div className="hidden overflow-hidden rounded-xl bg-card shadow-card md:block">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full text-sm">
            {p.caption && <caption className="sr-only">{p.caption}</caption>}
            <thead className="sticky top-0 z-10 bg-secondary">
              <tr className="border-b">
                {p.columns.map((c) => (
                  <th key={c.key} scope="col" className={cn('px-4 py-3 text-left text-xs font-semibold text-muted-foreground', c.className)}
                    aria-sort={p.sort === c.key ? (p.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                    {c.sortable && p.onSort ? (
                      <button type="button" onClick={() => p.onSort!(c.key, c.defaultDir)} className="inline-flex items-center gap-1 hover:text-foreground">
                        {c.header}{sortIcon(c.key)}
                      </button>
                    ) : c.header}
                  </th>
                ))}
                {p.actions?.length ? <th className="w-10 px-2" aria-label="Ações" /> : null}
              </tr>
            </thead>
            <tbody>
              {p.rows.map((row) => (
                <tr key={p.rowKey(row)} className={cn('border-b last:border-0 transition-colors hover:bg-secondary/30', p.onRowClick && 'cursor-pointer')} onClick={() => p.onRowClick?.(row)}>
                  {p.columns.map((c) => <td key={c.key} className={cn('px-4 py-3 align-top', c.className)}>{c.cell(row)}</td>)}
                  {p.actions?.length ? <td className="px-2 py-2 align-top" onClick={(e) => e.stopPropagation()}>{menu(row)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <TablePagination page={p.page} total={p.total} size={size} onPage={p.onPage} />
    </div>
  );
}

export function TablePagination({ page, total, size = PAGE_SIZE, onPage }: { page: number; total: number; size?: number; onPage: (p: number) => void }) {
  const last = pageCount(total, size);
  return (
    <nav aria-label="Paginação" className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
      <span aria-live="polite">{pageLabel(page, total, size)}</span>
      {last > 1 && (
        <div className="flex gap-1">
          <Button variant="outline" size="sm" onClick={() => onPage(page - 1)} disabled={page <= 1}><ChevronLeft className="h-4 w-4" />Anterior</Button>
          <Button variant="outline" size="sm" onClick={() => onPage(page + 1)} disabled={page >= last}>Próxima<ChevronRight className="h-4 w-4" /></Button>
        </div>
      )}
    </nav>
  );
}
