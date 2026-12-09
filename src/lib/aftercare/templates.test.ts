import { describe, expect, it } from 'vitest';
import { AFTERCARE_TEMPLATES, bulletList, buildAftercareMessage, firstName, followupMessage } from './templates';

describe('pós-sessão', () => {
  it('primeiro nome', () => {
    expect(firstName('  Karine França de Lima ')).toBe('Karine');
    expect(firstName(null)).toBe('');
  });
  it('lista com marcadores', () => {
    expect(bulletList('- Não deite\n\n• Evite sol\n')).toBe('• Não deite\n• Evite sol');
  });
  it('mensagem completa', () => {
    const m = buildAftercareMessage({ patientName: 'Karine Lima', treatmentName: 'Toxina', aftercareText: 'Não deite por 4 horas.', evaluation: false, nextSessionAt: '2026-12-23T14:00:00' });
    expect(m).toContain('Obrigada pela visita hoje, Karine! 💚');
    expect(m).toContain('Cuidados para os próximos dias após Toxina:\n• Não deite por 4 horas.');
    expect(m).toContain('Qualquer reação diferente, fale com a gente por aqui.');
    expect(m).toContain('Sua próxima sessão: 23/12/2026 às 14:00.');
  });
  it('sem cuidados ou avaliação: só agradecimento', () => {
    const semCuidados = buildAftercareMessage({ patientName: 'Ana', treatmentName: 'Peeling', aftercareText: null, evaluation: false, nextSessionAt: null });
    expect(semCuidados).not.toContain('Cuidados');
    const avaliacao = buildAftercareMessage({ patientName: 'Ana', treatmentName: 'Toxina', aftercareText: 'x', evaluation: true, nextSessionAt: null });
    expect(avaliacao).not.toContain('Cuidados');
  });
  it('lembrete com nome', () => {
    expect(followupMessage('Oi {nome}, tudo bem?', 'Karine Lima')).toBe('Oi Karine, tudo bem?');
    expect(followupMessage(null, 'Ana')).toContain('Oi, Ana!');
  });
  it('8 modelos, cada um até 2.000 caracteres', () => {
    expect(AFTERCARE_TEMPLATES).toHaveLength(8);
    AFTERCARE_TEMPLATES.forEach((t) => expect(t.text.length).toBeLessThanOrEqual(2000));
  });
});
