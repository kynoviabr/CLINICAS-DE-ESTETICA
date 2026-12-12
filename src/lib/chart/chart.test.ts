import { describe, expect, it } from 'vitest';
import { cleanProcedures, expiredMessage, expiryExpired, expiryValid, maskExpiry, procedureLine, chartError, maskQuantity, parseQuantity, quantityToText } from './chart';

describe('prontuário', () => {
  it('máscara da validade', () => {
    expect(maskExpiry('0627')).toBe('06/27');
    expect(maskExpiry('062027')).toBe('06/2027');
    expect(maskExpiry('06/2027x')).toBe('06/2027');
  });
  it('validade válida e vencida', () => {
    expect(expiryValid('06/2027')).toBe(true);
    expect(expiryValid('13/2027')).toBe(false);
    const hoje = new Date(2026, 11, 9);
    expect(expiryExpired('11/2026', hoje)).toBe(true);
    expect(expiryExpired('12/2026', hoje)).toBe(false);
    expect(expiredMessage('06/2026')).toBe('Produto vencido em 30/06/2026');
  });
  it('linha do produto', () => {
    expect(procedureLine({ product: 'Botox', brand: 'Allergan', lot: 'AB123', expiry: '06/2027', quantity: 20, unit: 'U', area: 'glabela' }))
      .toBe('Botox (Allergan) · lote AB123 · vence 06/2027 · 20 U · glabela');
    expect(procedureLine({ product: 'Ácido', quantity: 0.5, unit: 'mL' })).toBe('Ácido · 0,5 mL');
  });
  it('limpa produtos vazios', () => {
    expect(cleanProcedures([{ product: ' ' }, { product: 'A ', lot: '', brand: 'B', quantity: null }])).toEqual([{ product: 'A', brand: 'B' }]);
  });
  it('mensagens de erro', () => {
    expect(chartError('Só o administrador pode ocultar anotações.')).toBe('Você não tem permissão para isso.');
    expect(chartError('Validade no formato MM/AAAA.')).toMatch(/06\/2027/);
  });
});

describe('quantidade do prontuário', () => {
  it('aceita só números e uma vírgula', () => {
    expect(maskQuantity('abc')).toBe('');
    expect(maskQuantity('1,')).toBe('1,');
    expect(maskQuantity('0.5')).toBe('0,5');
    expect(maskQuantity('1,2,3')).toBe('1,23');
    expect(maskQuantity(',5')).toBe('0,5');
  });
  it('converte para número', () => {
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('1,')).toBe(1);
    expect(parseQuantity('0,5')).toBe(0.5);
    expect(quantityToText(0.5)).toBe('0,5');
    expect(quantityToText(Number.NaN)).toBe('');
  });
});
