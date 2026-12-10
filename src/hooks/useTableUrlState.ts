import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { clampPage, nextSort, type SortDir } from '@/lib/table/tableState';

/**
 * Página e ordenação da tabela no endereço (?pagina=2&ordem=nome&dir=asc).
 * Voltar e compartilhar o link mantêm a lista como estava.
 */
export function useTableUrlState<K extends string>(defaults: { sort: K; dir: SortDir }, allowed: readonly K[]) {
  const [params, setParams] = useSearchParams();
  const rawSort = params.get('ordem') as K | null;
  const sort = rawSort && allowed.includes(rawSort) ? rawSort : defaults.sort;
  const dir: SortDir = params.get('dir') === 'asc' ? 'asc' : params.get('dir') === 'desc' ? 'desc' : defaults.dir;
  const page = clampPage(params.get('pagina'));

  const update = useCallback((patch: Record<string, string | null>) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) next.delete(k); else next.set(k, v);
      }
      return next;
    }, { replace: true });
  }, [setParams]);

  const setPage = useCallback((p: number) => update({ pagina: p <= 1 ? null : String(p) }), [update]);
  const toggleSort = useCallback((key: K, defaultDir: SortDir = 'asc') => {
    const n = nextSort({ sort, dir }, key, defaultDir);
    update({ ordem: n.sort, dir: n.dir, pagina: null });
  }, [sort, dir, update]);
  /** Ao mudar busca ou filtro, volta para a página 1. */
  const resetPage = useCallback(() => update({ pagina: null }), [update]);

  return { sort, dir, page, setPage, toggleSort, resetPage };
}
