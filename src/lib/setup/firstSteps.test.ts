import { describe, expect, it } from 'vitest';
import { firstStepTitle, pendingSteps } from './firstSteps';

describe('primeiros passos', () => {
  it('sozinha: sem papel; com equipe: diz quem faz', () => {
    expect(firstStepTitle({ key: 'agendamento', done: false, role: null })).toBe('Fazer o primeiro agendamento');
    expect(firstStepTitle({ key: 'agendamento', done: false, role: 'receptionist' })).toBe('Fazer o primeiro agendamento (recepção)');
  });
  it('passo concluído sai da lista', () => {
    const steps = pendingSteps({ solo: true, steps: [
      { key: 'tratamentos', done: true, role: null },
      { key: 'whatsapp', done: false, role: null },
    ] });
    expect(steps.map((s) => s.key)).toEqual(['whatsapp']);
    expect(pendingSteps(null)).toEqual([]);
  });
});
