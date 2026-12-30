import { describe, expect, it } from 'vitest';
import { acceptsPix, describeTerminal, needsBrand, paidThroughReceivable, parseFee, parseRates, rateToForm, salePreview, terminalFee, type Terminal } from '@/lib/finance/terminals';

const old = { valid_from: '2026-01-01', brand: 'all', pix_fee: 0.5, debit_fee: 1.5, credit_fees: [3, 4, 4.2, 4.4, 4.6, 5] };
const base: Terminal = {
  id: '1', name: 'Stone', active: true, kind: 'terminal', credit_mode: 'advance', advance_days: 1, debit_days: 1, pix_days: 0, deposit_account_id: null,
  rates: [old, { ...old, brand: 'elo', pix_fee: null, credit_fees: [6, 7] }, { ...old, valid_from: '2026-12-10', debit_fee: 1, credit_fees: [2] }],
};

describe('condições de recebimento', () => {
  it('antecipado: tudo em D+1 com a taxa da parcela', () => {
    expect(salePreview(base, 'credit', 6, 1200, '2026-12-01', 'visa')).toEqual({ feePct: 5, fee: 60, net: 1140, dates: ['2026-12-02'] });
  });
  it('no fluxo: uma parcela a cada 30 dias', () => {
    expect(salePreview({ ...base, credit_mode: 'flow' }, 'credit', 3, 300, '2026-12-01')?.dates).toEqual(['2026-12-31', '2027-01-30', '2027-03-01']);
  });
  it('débito e Pix', () => {
    expect(salePreview(base, 'debit', 6, 100, '2026-12-01')).toMatchObject({ feePct: 1.5, net: 98.5, dates: ['2026-12-02'] });
    expect(salePreview(base, 'pix', 1, 200, '2026-12-01')).toMatchObject({ fee: 1, net: 199, dates: ['2026-12-01'] });
  });
  it('bandeira com taxa própria; as outras usam a geral', () => {
    expect(terminalFee(base, 'credit', 2, '2026-12-01', 'elo')).toBe(7);
    expect(terminalFee(base, 'credit', 2, '2026-12-01', 'visa')).toBe(4);
    expect(terminalFee(base, 'pix', 1, '2026-12-01', 'elo')).toBe(0.5);
    expect(needsBrand(base, '2026-12-01')).toBe(true);
    expect(needsBrand(base, '2026-12-10')).toBe(false);
  });
  it('taxa da data da venda; antes da primeira tabela vale a primeira', () => {
    expect(terminalFee(base, 'debit', 1, '2026-12-09')).toBe(1.5);
    expect(terminalFee(base, 'debit', 1, '2026-12-10')).toBe(1);
    expect(terminalFee(base, 'debit', 1, '2025-01-01')).toBe(1.5);
  });
  it('parcela sem taxa não tem prévia', () => {
    expect(salePreview(base, 'credit', 2, 100, '2026-12-10')).toBeNull();
    expect(acceptsPix({ ...base, rates: [{ ...old, pix_fee: null }] }, '2026-12-01')).toBe(false);
    expect(acceptsPix({ ...base, rates: [{ ...old, pix_fee: 0 }] }, '2026-12-01')).toBe(true);
  });
  it('lê a taxa como se escreve no Brasil', () => {
    expect(parseFee('1,99')).toBe(1.99);
    expect(parseFee(' 3.5% ')).toBe(3.5);
    expect(parseFee('')).toBeNull();
    expect(parseFee('abc')).toBeUndefined();
    expect(parseFee('101')).toBeUndefined();
  });
  it('confere o formulário', () => {
    const form = rateToForm(old, 6);
    expect(parseRates([form], 'terminal')).toEqual({ error: null, rates: [{ brand: 'all', pix_fee: 0.5, debit_fee: 1.5, credit_fees: old.credit_fees }] });
    expect(parseRates([{ ...form, credit: ['3', '', '4'] }], 'terminal').error).toContain('2x');
    expect(parseRates([{ brand: 'all', pix: '', debit: '', credit: ['', ''] }], 'terminal').error).toContain('pelo menos uma');
    expect(parseRates([{ ...form, debit: 'x' }], 'terminal').error).toContain('inválida');
    expect(parseRates([form, { brand: 'elo', pix: '', debit: '', credit: ['', ''] }], 'terminal').error).toContain('Elo');
    expect(parseRates([{ ...form, pix: '0' }], 'account').rates).toEqual([{ brand: 'all', pix_fee: 0, debit_fee: null, credit_fees: null }]);
  });
  it('resume e separa o que entra pelo recebível', () => {
    expect(describeTerminal(base, '2026-12-01')).toBe('Pix 0,5%, na hora. Débito 1,5%, em 1 dia. Crédito 3% à vista a 5% em 6x, em 1 dia');
    expect(paidThroughReceivable('Cartão (crédito) 3x · Stone')).toBe(true);
    expect(paidThroughReceivable('Pix (Banco)')).toBe(true);
    expect(paidThroughReceivable('Venda no cartão em 3x, sem maquininha cadastrada')).toBe(false);
    expect(paidThroughReceivable(null)).toBe(false);
  });
});
