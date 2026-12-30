// Fechar atendimento: regras da tela (o banco confere tudo de novo).
import { expiryExpired, expiryValid, parseQuantity, quantityToText } from '@/lib/chart/chart';

export type PrefillMaterial = {
  cost_item_id: string; name: string; brand: string | null; unit: string; quantity: number;
  /** Acompanha a quantidade vendida (ex.: ácido hialurônico por ml). */
  scales: boolean; per_unit: number; requires_lot: boolean; lots: { lot: string; expiry: string | null }[];
};

export type AttendancePrefill = {
  patient_name: string; treatment_name: string; closed: boolean;
  contract_id: string | null; contract_number: string | null; session_number: number; total_sessions: number;
  can_touchup: boolean; by_unit: boolean; units: number | null; unit_label: string; can_chart: boolean;
  materials: PrefillMaterial[];
};

export type AttendanceLine = PrefillMaterial & { key: string; qtyText: string; lot: string; expiry: string };

export type AttendanceDraft = { lines: AttendanceLine[]; unitsText: string; touchup: boolean; reason: string };

/** Seringa aberta é seringa usada: 1,5 ml abre 2. */
export const openedUnits = (units: number, perUnit = 1) => Math.ceil(Math.round(units * perUnit * 1000) / 1000);

export function toLine(m: PrefillMaterial, key: string): AttendanceLine {
  const only = m.lots.length === 1 ? m.lots[0] : null;
  return { ...m, key, qtyText: quantityToText(Number(m.quantity)), lot: only?.lot ?? '', expiry: only?.expiry ?? '' };
}

/** Mudou os ml: ajusta o produto. Com mais de um lote, a pessoa divide na mão. */
export function applyUnits(lines: AttendanceLine[], units: number | null): AttendanceLine[] {
  if (units == null || lines.filter((l) => l.scales).length !== 1) return lines;
  return lines.map((l) => (l.scales ? { ...l, qtyText: quantityToText(openedUnits(units, l.per_unit)) } : l));
}

export const isAboveApproved = (prefill: AttendancePrefill, draft: Pick<AttendanceDraft, 'unitsText' | 'touchup'>) =>
  prefill.by_unit && !draft.touchup && !!prefill.contract_id && (parseQuantity(draft.unitsText) ?? 0) > Number(prefill.units ?? 1);

/** Mensagem do que falta, ou null quando pode fechar. */
export function attendanceError(prefill: AttendancePrefill, draft: AttendanceDraft): string | null {
  const units = parseQuantity(draft.unitsText);
  if (prefill.by_unit && units == null) return `Informe quantos ${prefill.unit_label} foram aplicados.`;
  if (isAboveApproved(prefill, draft) && draft.reason.trim().length < 3) return 'Informe o motivo da quantidade a mais.';
  const used = draft.lines.filter((l) => (parseQuantity(l.qtyText) ?? 0) > 0);
  if (prefill.by_unit && units! > 0 && prefill.materials.some((m) => m.scales) && !used.some((l) => l.scales)) return 'Informe o produto aplicado.';
  for (const l of used) {
    if (l.requires_lot && !l.lot.trim()) return `Informe o lote de ${l.name}.`;
    if (l.expiry && !expiryValid(l.expiry)) return `Validade de ${l.name}: use MM/AAAA (ex.: 06/2027).`;
    if (expiryExpired(l.expiry)) return `${l.name}, lote ${l.lot || 'sem número'}, está vencido.`;
  }
  const keys = used.map((l) => `${l.cost_item_id}|${l.lot.trim().toUpperCase()}`);
  if (new Set(keys).size !== keys.length) return 'O mesmo produto e lote aparece duas vezes. Junte em uma linha só.';
  return null;
}

export function toPayload(lines: AttendanceLine[]) {
  return lines
    .map((l) => ({ cost_item_id: l.cost_item_id, quantity: parseQuantity(l.qtyText) ?? 0, lot: l.lot.trim().toUpperCase() || null, expiry: l.expiry || null }))
    .filter((l) => l.quantity > 0);
}

/** Sessão com paciente e tratamento passa pelo fechamento; avaliação e horário sem tratamento só concluem. */
export const needsAttendance = (a: { patient_id?: string | null; treatment_id?: string | null; appointment_type?: string | null }) =>
  !!a.patient_id && !!a.treatment_id && a.appointment_type !== 'evaluation';
