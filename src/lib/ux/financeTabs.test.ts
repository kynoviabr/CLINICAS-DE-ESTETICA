import { describe, expect, it } from 'vitest';
import { financeTabUrl, visibleFinanceTabs } from './financeTabs';

describe('abas do Financeiro', () => {
  it('esconde A pagar sem Despesas ou para a vendedora', () => {
    expect(visibleFinanceTabs({ expenses: true, role: 'admin' })).toContain('a-pagar');
    expect(visibleFinanceTabs({ expenses: false, role: 'admin' })).not.toContain('a-pagar');
    expect(visibleFinanceTabs({ expenses: true, role: 'sales' })).not.toContain('a-pagar');
  });
  it('mostra Notas fiscais para a admin e, depois de ativada, para a equipe', () => {
    expect(visibleFinanceTabs({ expenses: true, role: 'admin' })).toContain('notas');
    expect(visibleFinanceTabs({ expenses: true, role: 'receptionist' })).not.toContain('notas');
    expect(visibleFinanceTabs({ expenses: true, role: 'receptionist', invoices: true })).toContain('notas');
  });
  it('monta o endereço guardando o mês', () => {
    expect(financeTabUrl('caixa', '?mes=2026-12')).toBe('/clinic/financeiro?mes=2026-12&aba=caixa');
    expect(financeTabUrl('resumo', '?aba=dre&mes=2026-11')).toBe('/clinic/financeiro?mes=2026-11');
    expect(financeTabUrl('a-pagar')).toBe('/clinic/financeiro?aba=a-pagar');
  });
});
