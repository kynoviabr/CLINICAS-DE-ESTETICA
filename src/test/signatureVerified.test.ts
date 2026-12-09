import { describe, expect, it } from 'vitest';
import { verifiedLabel } from '@/lib/documents/signatureSheet';
import { normalizeTypedPhone } from '@/lib/signing/acceptance';

describe('identidade na folha de assinatura', () => {
  it('mostra o final do WhatsApp conferido', () => {
    expect(verifiedLabel('whatsapp:8258')).toBe('Número de WhatsApp conferido com o cadastro (final 8258)');
    expect(verifiedLabel('whatsapp_cpf:8258')).toContain('CPF');
    expect(verifiedLabel('birth_date')).toContain('nascimento');
  });
});

describe('máscara do WhatsApp', () => {
  it('formata e tira o +55', () => {
    expect(normalizeTypedPhone('13996588258')).toBe('(13) 99658-8258');
    expect(normalizeTypedPhone('+55 13 99658-8258')).toBe('(13) 99658-8258');
    expect(normalizeTypedPhone('1333330000')).toBe('(13) 3333-0000');
  });
});
