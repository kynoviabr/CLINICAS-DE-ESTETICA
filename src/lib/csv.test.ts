import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from './csv';

describe('csv', () => {
  it('escapa ponto e vírgula, aspas e quebras de linha', () => {
    expect(csvCell('simples')).toBe('simples');
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('diz "oi"')).toBe('"diz ""oi"""');
    expect(csvCell('linha\noutra')).toBe('"linha\noutra"');
    expect(csvCell(null)).toBe('');
  });
  it('monta cabeçalho e linhas com ;', () => {
    expect(toCsv(['Data', 'Quem'], [['11/12/2026 10:00', 'Ana; Recepção']])).toBe('Data;Quem\r\n11/12/2026 10:00;"Ana; Recepção"');
  });
});
