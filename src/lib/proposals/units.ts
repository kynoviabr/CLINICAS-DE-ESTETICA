// Tratamento vendido por quantidade (ex.: preenchimento por ml): o preço é por unidade.
import { quantityToText } from '@/lib/chart/chart';

export interface UnitFields {
  /** Quantidade em cada sessão (vazio = preço fechado). */
  units_per_session?: number | null;
  unit_label?: string | null;
}

/** pacotes × quantidade por sessão × preço por unidade. */
export function itemTotal(item: UnitFields & { quantity: number; unit_price: number }): number {
  return Math.round(item.quantity * Number(item.units_per_session ?? 1) * item.unit_price * 100) / 100;
}

/** Ao escolher o tratamento: por quantidade começa em 1; preço fechado fica vazio. */
export function unitsForTreatment(t: { unit_cost_item_id?: string | null; unit_label?: string | null } | null | undefined): UnitFields {
  return t?.unit_cost_item_id
    ? { units_per_session: 1, unit_label: t.unit_label || 'ml' }
    : { units_per_session: null, unit_label: null };
}

/** "2 ml" ou "" quando o preço é fechado. */
export function unitsText(item: UnitFields): string {
  return item.units_per_session == null ? '' : `${quantityToText(Number(item.units_per_session))} ${item.unit_label || 'ml'}`;
}

/** Tira o "(1 ml)" do fim do nome, que contradiz a quantidade combinada: "Preenchimento labial (1 ml)" → "Preenchimento labial". */
export function baseName(name: string): string {
  return name.replace(/\s*(\(\s*1\s*ml\s*\)|\b1\s*ml)\s*$/i, '') || name;
}

/** "Preenchimento labial: 2 ml" para proposta, contrato e mensagem. */
export function nameWithUnits(name: string, item: UnitFields, sessions = 1): string {
  const units = unitsText(item);
  if (!units) return name;
  return `${baseName(name)}: ${units}${sessions > 1 ? ' por sessão' : ''}`;
}
