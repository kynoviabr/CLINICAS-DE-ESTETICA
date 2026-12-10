/** Regras da tabela padrão (spec UX Fase 2 §1): 50 por página, ordenação e faixa "1–50 de 230". */
export const PAGE_SIZE = 50;
export type SortDir = 'asc' | 'desc';

export function pageLabel(page: number, total: number, size = PAGE_SIZE): string {
  if (total <= 0) return '0 de 0';
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  return `${from}–${to} de ${total}`;
}

export function pageCount(total: number, size = PAGE_SIZE) {
  return Math.max(1, Math.ceil(total / size));
}

/** Página válida (1..última) a partir do texto da URL. */
export function clampPage(raw: string | null | undefined, total?: number, size = PAGE_SIZE) {
  const n = Math.floor(Number(raw));
  const p = Number.isFinite(n) && n >= 1 ? n : 1;
  return total === undefined ? p : Math.min(p, pageCount(total, size));
}

export function paginate<T>(rows: T[], page: number, size = PAGE_SIZE): T[] {
  return rows.slice((page - 1) * size, page * size);
}

type Sortable = string | number | Date | null | undefined;
/** Ordena sem mudar a lista original; vazios sempre no fim; texto sem acento e sem caixa. */
export function sortRows<T>(rows: T[], get: (r: T) => Sortable, dir: SortDir): T[] {
  const norm = (v: Sortable) => (v instanceof Date ? v.getTime() : typeof v === 'string' ? v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() : v);
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = norm(get(a));
    const y = norm(get(b));
    const ex = x === null || x === undefined || x === '';
    const ey = y === null || y === undefined || y === '';
    if (ex || ey) return ex === ey ? 0 : ex ? 1 : -1;
    if (x! < y!) return -sign;
    if (x! > y!) return sign;
    return 0;
  });
}

/** Clicar na mesma coluna inverte; outra coluna começa na direção padrão dela. */
export function nextSort(current: { sort: string; dir: SortDir }, key: string, defaultDir: SortDir = 'asc') {
  if (current.sort === key) return { sort: key, dir: current.dir === 'asc' ? 'desc' : 'asc' } as const;
  return { sort: key, dir: defaultDir } as const;
}
