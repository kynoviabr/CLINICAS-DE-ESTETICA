// Agenda em blocos: cada atendimento vira UM bloco que ocupa as linhas da sua duração
// (ex.: 60 min numa grade de 30 = 2 linhas), em vez de repetir o nome em cada linha.
// Atendimentos que se sobrepõem na mesma coluna ficam lado a lado (faixas).

export type BlockInput = { id: string; startMin: number; endMin: number };
export type Placed = { row: number; span: number; lane: number; lanes: number };

/** Posição de cada atendimento na grade. firstSlotMin = minuto da 1ª linha; rows = quantidade de linhas. */
export function placeBlocks(items: BlockInput[], firstSlotMin: number, step: number, rows: number): Map<string, Placed> {
  const out = new Map<string, Placed>();
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  // Grupos de sobreposição: dentro de cada grupo, faixas (colunas) por ordem de início.
  let group: { item: BlockInput; lane: number }[] = [];
  let groupEnd = -Infinity;
  const flush = () => {
    const lanes = Math.max(1, ...group.map((g) => g.lane + 1));
    for (const g of group) {
      const rowStartMin = Math.floor(g.item.startMin / step) * step;
      const row = Math.max(0, Math.round((rowStartMin - firstSlotMin) / step));
      const span = Math.max(1, Math.min(rows - row, Math.ceil((g.item.endMin - rowStartMin) / step)));
      out.set(g.item.id, { row, span, lane: g.lane, lanes });
    }
    group = [];
  };
  for (const item of sorted) {
    if (item.startMin >= groupEnd && group.length) flush();
    const laneEnds: number[] = [];
    group.forEach((g) => { laneEnds[g.lane] = Math.max(laneEnds[g.lane] ?? -Infinity, g.item.endMin); });
    let lane = laneEnds.findIndex((end) => end <= item.startMin);
    if (lane === -1) lane = laneEnds.length;
    group.push({ item, lane });
    groupEnd = Math.max(groupEnd, item.endMin);
  }
  if (group.length) flush();
  return out;
}

export const toMin = (d: Date) => d.getHours() * 60 + d.getMinutes();
