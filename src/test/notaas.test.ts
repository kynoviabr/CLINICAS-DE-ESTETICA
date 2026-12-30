import { describe, expect, it } from 'vitest';
import { buildPayload, errorText, invoiceNumber, isFinalRefusal, isProviderUrl, keySecretName, readEnvironment, statusPatch } from '../../supabase/functions/_shared/notaas';

const row = { id: 'abc', amount: '149.90', competence: '2026-12-30', service_code: '060200', iss_rate: '2.00', description: 'Serviços de estética', taker_name: 'Lia', taker_cpf: '11144477735' };
const KEY = '41069022212345678000199000000000012342603000000015';

describe('nota fiscal: tradução para o emissor', () => {
  it('envia só nome e CPF de quem paga, com valores numéricos', () => {
    const p = buildPayload(row);
    expect(p.tomador).toEqual({ cpf: '11144477735', nome: 'Lia' });
    expect(p.valores).toEqual({ total: 149.9, aliquotaIss: 2 });
    expect(p.referencia).toBe('abc');
    expect(JSON.stringify(buildPayload(row))).toBe(JSON.stringify(p));
  });
  it('cada clínica tem a sua chave', () => {
    expect(keySecretName('09e13d38-899b-4edb-9540-7bf4f1ed071e')).toBe('NOTAAS_KEY_09E13D38899B4EDB95407BF4F1ED071E');
  });
  it('tira o número curto da chave nacional', () => {
    expect(KEY).toHaveLength(50);
    expect(invoiceNumber(`NFS${KEY}`, KEY)).toBe(String(Number(KEY.substring(23, 36))));
    expect(invoiceNumber('1234', 'ABC')).toBe('1234');
    expect(invoiceNumber(null, null)).toBeNull();
  });
  it('separa recusa de falha passageira', () => {
    expect([400, 401, 403, 422].every(isFinalRefusal)).toBe(true);
    expect([200, 202, 409, 429, 500, 503].some(isFinalRefusal)).toBe(false);
  });
  it('lê o ambiente', () => {
    expect(readEnvironment({ ambiente: 'producao' })).toBe('producao');
    expect(readEnvironment({ ambiente: 2 })).toBe('homologacao');
    expect(readEnvironment({})).toBeNull();
  });
  it('traduz o status', () => {
    expect(statusPatch({ status: 'issued', chNFSe: KEY, numeroNfe: `NFS${KEY}`, ambiente: 'homologacao', emittedAt: '2026-12-30T10:00:00Z' }))
      .toMatchObject({ status: 'issued', provider_environment: 'homologacao', access_key: KEY, error_message: null });
    expect(statusPatch({ status: 'error', errorCode: 'CERT_EXPIRED' })).toMatchObject({ status: 'error', error_message: expect.stringContaining('certificado') });
    expect(statusPatch({ status: 'issued', cancelOutcome: 'rejected', errorMessage: 'Fora do prazo' })).toMatchObject({ status: 'issued', error_message: 'Cancelamento recusado: Fora do prazo' });
    expect(statusPatch({ status: 'cancelled', cancelledAt: '2026-12-30T11:00:00Z' })).toMatchObject({ status: 'cancelled', cancelled_at: '2026-12-30T11:00:00Z' });
    expect(statusPatch({ status: 'novo' })).toBeNull();
  });
  it('explica o erro', () => {
    expect(errorText({ errors: [{ Codigo: 'X1', Descricao: 'CPF inválido' }] }).message).toBe('X1: CPF inválido');
    expect(errorText({}, 401).message).toContain('chave');
    expect(errorText({}).message).toContain('sem explicar');
  });
  it('só baixa documento do próprio emissor', () => {
    expect(isProviderUrl('https://documents.notaas.com.br/pdf/a.pdf')).toBe(true);
    expect(isProviderUrl('https://notaas.com.br.golpe.com/a.pdf')).toBe(false);
    expect(isProviderUrl('http://documents.notaas.com.br/a.pdf')).toBe(false);
  });
});
