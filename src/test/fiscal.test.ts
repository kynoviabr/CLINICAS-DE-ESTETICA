import { describe, expect, it } from 'vitest';
import { fiscalKeyName, formatServiceCode, invoiceDescription, isTestInvoice, isWaiting, missingForInvoice, normalizeServiceCode, paymentPart } from '@/lib/finance/fiscal';
import { keySecretName } from '../../supabase/functions/_shared/notaas';

describe('nota fiscal na tela', () => {
  it('código de serviço com ou sem pontos', () => {
    expect(normalizeServiceCode('06.02.00')).toBe('060200');
    expect(normalizeServiceCode('0602')).toBeNull();
    expect(formatServiceCode('060200')).toBe('06.02.00');
    expect(formatServiceCode(null)).toBe('');
  });
  it('descrição genérica, com o contrato e sem a parcela', () => {
    expect(invoiceDescription('Serviços de estética', { contract_number: 'CT-1' })).toBe('Serviços de estética. Contrato CT-1');
    expect(invoiceDescription(' ', { contract_number: null })).toBe('Serviços de estética');
  });
  it('venda no cartão é um recebimento só; Pix parcelado mostra a parcela', () => {
    expect(paymentPart({ installment_number: 1, installments_count: 3, card_installments: 3 })).toBe('venda no cartão, 3 parcelas');
    expect(paymentPart({ installment_number: 1, installments_count: 1, card_installments: 1 })).toBe('venda no cartão');
    expect(paymentPart({ installment_number: 2, installments_count: 3, card_installments: null })).toBe('parcela 2 de 3');
    expect(paymentPart({ installment_number: 1, installments_count: 1, card_installments: null })).toBe('');
  });
  it('diz o que falta', () => {
    expect(missingForInvoice({ taker_name: 'Lia', taker_cpf: '11144477735' })).toEqual([]);
    expect(missingForInvoice({ taker_name: 'Lia', taker_cpf: '' })).toEqual(['CPF de quem paga']);
  });
  it('vale o ambiente informado pelo emissor', () => {
    expect(isTestInvoice({ environment: 'homologacao', provider_environment: 'producao' })).toBe(false);
    expect(isTestInvoice({ environment: 'homologacao', provider_environment: null })).toBe(true);
    expect(isWaiting('cancelling')).toBe(true);
    expect(isWaiting('issued')).toBe(false);
  });
  it('mostra o mesmo nome de segredo que o servidor lê', () => {
    const id = '09e13d38-899b-4edb-9540-7bf4f1ed071e';
    expect(fiscalKeyName(id)).toBe(keySecretName(id));
  });
});
