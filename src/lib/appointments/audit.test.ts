import { describe, expect, it } from 'vitest';
import { describeAuthor, describeChanges } from './audit';

describe('describeAuthor', () => {
  it('equipe com nome', () => {
    expect(describeAuthor({ created_at: null, created_via: 'equipe', created_by_name: 'Ana' })).toBe('Marcado por Ana');
  });
  it('paciente e integração', () => {
    expect(describeAuthor({ created_at: null, created_via: 'paciente', created_by_name: null })).toBe('Marcado pela paciente (agendamento online)');
    expect(describeAuthor({ created_at: null, created_via: 'integracao', created_by_name: null })).toBe('Marcado por integração');
  });
  it('antigos sem autor', () => {
    expect(describeAuthor({ created_at: '2026-12-01T10:00:00Z', created_via: null, created_by_name: null })).toBe('Origem não registrada');
  });
});

describe('describeChanges', () => {
  it('descreve cada campo', () => {
    expect(describeChanges({ treatment: ['A', 'B'], type: ['evaluation', 'session'], duration: [30, 60], notes: [null, 'x'] })).toEqual([
      'Tratamento: A → B',
      'Tipo: Avaliação → Sessão',
      'Duração: 30 min → 60 min',
      'Observação alterada',
    ]);
  });
});
