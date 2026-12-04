type CostItemLike = { id: string; category_ids?: string[] | null; auto_include?: boolean | null; auto_quantity?: number | null };

/** O insumo serve para a categoria? Sem categorias marcadas, serve para todas. */
export function costItemFitsCategory(item: CostItemLike, categoryId: string | null | undefined): boolean {
  const cats = item.category_ids || [];
  if (cats.length === 0) return true;
  return !!categoryId && cats.includes(categoryId);
}

/** Itens para escolher no tratamento: os da categoria + os que já estão na lista (para não sumir o que foi escolhido). */
export function costItemsForCategory<T extends CostItemLike>(items: T[], categoryId: string | null | undefined, keepIds: string[] = []): T[] {
  const keep = new Set(keepIds);
  return items.filter((i) => keep.has(i.id) || costItemFitsCategory(i, categoryId));
}

/** Linhas iniciais de um tratamento novo: insumos padrão que servem para a categoria. */
export function defaultCostLines(items: CostItemLike[], categoryId: string | null | undefined) {
  return items.filter((i) => i.auto_include && costItemFitsCategory(i, categoryId))
    .map((i) => ({ cost_item_id: i.id, quantity: String(i.auto_quantity ?? 1) }));
}
