import { describe, expect, it } from 'vitest';
import { placeBlocks } from '@/lib/agenda/blocks';

const h = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

describe('agenda em blocos', () => {
  it('atendimento de 60 min numa grade de 30 vira um bloco de 2 linhas', () => {
    const p = placeBlocks([{ id: 'a', startMin: h('09:00'), endMin: h('10:00') }], h('08:00'), 30, 20);
    expect(p.get('a')).toEqual({ row: 2, span: 2, lane: 0, lanes: 1 });
  });
  it('horário quebrado (9:20 a 10:05) ocupa as linhas 9:00, 9:30 e 10:00', () => {
    expect(placeBlocks([{ id: 'a', startMin: h('09:20'), endMin: h('10:05') }], h('09:00'), 30, 10).get('a')).toMatchObject({ row: 0, span: 3 });
  });
  it('sobrepostos ficam lado a lado; o seguinte, sem sobreposição, volta a ocupar a largura toda', () => {
    const p = placeBlocks([
      { id: 'a', startMin: h('09:00'), endMin: h('10:00') },
      { id: 'b', startMin: h('09:30'), endMin: h('10:30') },
      { id: 'c', startMin: h('11:00'), endMin: h('11:30') },
    ], h('09:00'), 30, 10);
    expect(p.get('a')).toMatchObject({ lane: 0, lanes: 2 });
    expect(p.get('b')).toMatchObject({ lane: 1, lanes: 2 });
    expect(p.get('c')).toMatchObject({ lane: 0, lanes: 1 });
  });
  it('não passa do fim da grade', () => {
    expect(placeBlocks([{ id: 'a', startMin: h('17:30'), endMin: h('19:00') }], h('09:00'), 30, 18).get('a')?.span).toBe(1);
  });
});
