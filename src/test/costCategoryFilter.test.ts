import { describe, expect, it } from 'vitest';
import { costItemsForCategory, defaultCostLines } from '@/lib/costs/categoryFilter';

const items = [
  { id: 'mascara', category_ids: [], auto_include: true, auto_quantity: 1 },
  { id: 'acido', category_ids: ['inj'] },
  { id: 'esfoliante', category_ids: ['facial'] },
  { id: 'seringa', category_ids: ['inj'], auto_include: true, auto_quantity: 2 },
];

describe('insumos por categoria', () => {
  it('mostra os da categoria e os sem categoria', () => {
    expect(costItemsForCategory(items, 'inj').map((i) => i.id)).toEqual(['mascara', 'acido', 'seringa']);
  });
  it('sem categoria escolhida, mostra só os gerais', () => {
    expect(costItemsForCategory(items, '').map((i) => i.id)).toEqual(['mascara']);
  });
  it('mantém um item já escolhido mesmo fora da categoria', () => {
    expect(costItemsForCategory(items, 'facial', ['acido']).map((i) => i.id)).toEqual(['mascara', 'acido', 'esfoliante']);
  });
  it('padrões do tratamento novo respeitam a categoria', () => {
    expect(defaultCostLines(items, 'inj')).toEqual([{ cost_item_id: 'mascara', quantity: '1' }, { cost_item_id: 'seringa', quantity: '2' }]);
    expect(defaultCostLines(items, 'facial')).toEqual([{ cost_item_id: 'mascara', quantity: '1' }]);
  });
});
