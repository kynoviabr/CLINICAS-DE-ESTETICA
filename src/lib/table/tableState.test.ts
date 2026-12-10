import { describe, it, expect } from 'vitest';
import { clampPage, nextSort, pageCount, pageLabel, paginate, sortRows } from './tableState';

describe('tableState', () => {
  it('mostra a faixa no formato "1–50 de 230"', () => {
    expect(pageLabel(1, 230)).toBe('1–50 de 230');
    expect(pageLabel(5, 230)).toBe('201–230 de 230');
    expect(pageLabel(1, 0)).toBe('0 de 0');
    expect(pageCount(230)).toBe(5);
    expect(pageCount(0)).toBe(1);
  });
  it('lê a página da URL com segurança', () => {
    expect(clampPage('3')).toBe(3);
    expect(clampPage('abc')).toBe(1);
    expect(clampPage('-2')).toBe(1);
    expect(clampPage('9', 120)).toBe(3);
  });
  it('pagina e ordena com vazios no fim e sem acento', () => {
    const rows = [{ n: 'Ébano' }, { n: null }, { n: 'ana' }, { n: 'Bia' }];
    expect(sortRows(rows, (r) => r.n, 'asc').map((r) => r.n)).toEqual(['ana', 'Bia', 'Ébano', null]);
    expect(sortRows(rows, (r) => r.n, 'desc').map((r) => r.n)).toEqual(['Ébano', 'Bia', 'ana', null]);
    expect(paginate([1, 2, 3, 4, 5], 2, 2)).toEqual([3, 4]);
  });
  it('alterna a direção na mesma coluna', () => {
    expect(nextSort({ sort: 'nome', dir: 'asc' }, 'nome')).toEqual({ sort: 'nome', dir: 'desc' });
    expect(nextSort({ sort: 'nome', dir: 'asc' }, 'valor', 'desc')).toEqual({ sort: 'valor', dir: 'desc' });
  });
});
