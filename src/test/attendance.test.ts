import { describe, expect, it } from 'vitest';
import {
  applyUnits, attendanceError, isAboveApproved, needsAttendance, openedUnits, toLine, toPayload,
  type AttendancePrefill, type PrefillMaterial,
} from '@/lib/attendance/attendance';
import { itemTotal, nameWithUnits, unitsForTreatment, unitsText } from '@/lib/proposals/units';
import { proposalShareText, saleTotal } from '@/lib/proposals/sale';
import { proposalWhatsAppMessage } from '@/lib/proposals/whatsappMessage';

const acid: PrefillMaterial = {
  cost_item_id: 'ah', name: 'Ácido hialurônico', brand: null, unit: 'seringa', quantity: 2, scales: true, per_unit: 1, requires_lot: true, lots: [],
};
const glove: PrefillMaterial = { ...acid, cost_item_id: 'luva', name: 'Luva', unit: 'par', quantity: 1, scales: false, requires_lot: false };
const prefill: AttendancePrefill = {
  patient_name: 'Maria', treatment_name: 'Boca', closed: false, contract_id: 'c', contract_number: 'C1', session_number: 1, total_sessions: 1,
  can_touchup: true, by_unit: true, units: 2, unit_label: 'ml', can_chart: true, materials: [acid, glove],
};
const lines = () => prefill.materials.map((m) => toLine(m, m.cost_item_id));
const draft = { lines: lines(), unitsText: '2', touchup: false, reason: '' };
const withLot = (lot: string) => lines().map((l) => (l.scales ? { ...l, lot } : l));

describe('quantidade na proposta', () => {
  it('multiplica pacotes, quantidade e preço por unidade', () => {
    expect(itemTotal({ quantity: 1, units_per_session: 2, unit_price: 1500 })).toBe(3000);
    expect(itemTotal({ quantity: 2, units_per_session: 1.5, unit_price: 997 })).toBe(2991);
    expect(itemTotal({ quantity: 2, unit_price: 180 })).toBe(360);
    expect(saleTotal([{ treatment_id: 't', name: 'Boca', quantity: 1, unit_price: 1500, units_per_session: 2, unit_label: 'ml' }])).toBe(3000);
  });
  it('mostra os ml no nome só quando é por quantidade', () => {
    expect(unitsText({ units_per_session: 1.5, unit_label: 'ml' })).toBe('1,5 ml');
    expect(nameWithUnits('Boca', { units_per_session: 2, unit_label: 'ml' })).toBe('Boca: 2 ml');
    expect(nameWithUnits('Boca', { units_per_session: 2, unit_label: 'ml' }, 3)).toBe('Boca: 2 ml por sessão');
    expect(nameWithUnits('Preenchimento labial (1 ml)', { units_per_session: 2, unit_label: 'ml' })).toBe('Preenchimento labial: 2 ml');
    expect(nameWithUnits('Preenchimento 1ml', { units_per_session: 2, unit_label: 'ml' })).toBe('Preenchimento: 2 ml');
    expect(nameWithUnits('Preenchimento 1ml', {})).toBe('Preenchimento 1ml');
    expect(nameWithUnits('Limpeza', {})).toBe('Limpeza');
    expect(unitsForTreatment({ unit_cost_item_id: null, unit_label: 'ml' }).units_per_session).toBeNull();
    expect(unitsForTreatment({ unit_cost_item_id: 'ah', unit_label: 'ml' }).units_per_session).toBe(1);
  });
  it('a paciente lê a quantidade nas mensagens', () => {
    const share = proposalShareText({ clientName: 'Maria', clinicName: 'X', number: '1', total: 3000, validUntil: '2027-01-10',
      items: [{ treatment_id: 't', name: 'Boca', quantity: 1, unit_price: 1500, units_per_session: 2, unit_label: 'ml' }] });
    expect(share).toContain('Boca: 2 ml');
    const wa = proposalWhatsAppMessage({ clientName: 'Maria', clinicName: 'X', number: '1', standardTotal: 3000, finalTotal: 3000, approveUrl: 'https://x.y/z', pdfAttached: false,
      items: [{ name: 'Boca', quantity: 1, unitPrice: 1500, units_per_session: 2, unit_label: 'ml' }] });
    expect(wa).toMatch(/Boca: 2 ml: R\$\s3\.000,00/);
  });
});

describe('fechar atendimento', () => {
  it('seringa aberta é seringa usada', () => {
    expect(openedUnits(1.5)).toBe(2);
    expect(openedUnits(2)).toBe(2);
    expect(applyUnits(lines(), 2.5).find((l) => l.scales)?.qtyText).toBe('3');
    expect(applyUnits(lines(), 2.5).find((l) => !l.scales)?.qtyText).toBe('1');
  });
  it('com dois lotes, não mexe na divisão feita à mão', () => {
    const two = [...lines(), { ...lines()[0], key: 'b' }];
    expect(applyUnits(two, 5)).toBe(two);
  });
  it('injetável exige lote; o resto não', () => {
    expect(attendanceError(prefill, draft)).toContain('lote de Ácido');
    expect(attendanceError(prefill, { ...draft, lines: withLot('L1') })).toBeNull();
  });
  it('acima do aprovado pede motivo; retoque não', () => {
    const more = { ...draft, lines: withLot('L1'), unitsText: '3' };
    expect(isAboveApproved(prefill, more)).toBe(true);
    expect(attendanceError(prefill, more)).toContain('motivo');
    expect(attendanceError(prefill, { ...more, reason: 'Cortesia' })).toBeNull();
    expect(attendanceError(prefill, { ...more, touchup: true })).toBeNull();
  });
  it('recusa vencido, repetido e sem produto', () => {
    expect(attendanceError(prefill, { ...draft, lines: withLot('L1').map((l) => (l.scales ? { ...l, expiry: '01/2020' } : l)) })).toContain('vencido');
    const dup = withLot('L1');
    expect(attendanceError(prefill, { ...draft, lines: [...dup, { ...dup[0], key: 'x', lot: 'l1' }] })).toContain('duas vezes');
    expect(attendanceError(prefill, { ...draft, lines: lines().filter((l) => !l.scales) })).toContain('produto aplicado');
  });
  it('lote único já vem preenchido e o envio ignora zerados', () => {
    const one = toLine({ ...acid, lots: [{ lot: 'A1', expiry: '12/2030' }] }, 'k');
    expect(one.lot).toBe('A1');
    expect(toPayload([one, { ...toLine(glove, 'g'), qtyText: '0' }])).toEqual([{ cost_item_id: 'ah', quantity: 2, lot: 'A1', expiry: '12/2030' }]);
  });
  it('avaliação e horário sem tratamento só concluem', () => {
    expect(needsAttendance({ patient_id: 'p', treatment_id: 't', appointment_type: 'session' })).toBe(true);
    expect(needsAttendance({ patient_id: 'p', treatment_id: 't', appointment_type: 'evaluation' })).toBe(false);
    expect(needsAttendance({ patient_id: 'p', treatment_id: null, appointment_type: 'session' })).toBe(false);
  });
});
