// Prontuário: tipos e regras simples (validade, máscara, textos da linha do tempo).

export type ChartProcedure = {
  product: string;
  cost_item_id?: string | null;
  brand?: string | null;
  lot?: string | null;
  expiry?: string | null; // MM/AAAA
  quantity?: number | null;
  /** Texto digitado no campo Quantidade (só na tela; não vai para o banco). */
  quantityText?: string;
  unit?: string | null;
  area?: string | null;
};

export type ChartAlert =
  | { status: 'missing' }
  | { status: 'ok' | 'old'; anamnese_id: string; filled_at: string; name: string | null; items: string[] };

type Base = { at: string; id?: string };
export type ChartItem =
  | (Base & { kind: 'note'; id: string; author: string; imported: boolean; body: string | null; procedures: ChartProcedure[];
      appointment_id: string | null; corrects_id: string | null; corrects_at: string | null; corrected_at: string | null;
      hidden_at: string | null; hidden_reason: string | null })
  | (Base & { kind: 'session'; id: string; is_touchup?: boolean; session_number: number; total_sessions: number; treatment: string | null;
      notes: string | null; products_used: string | null; observations: string | null })
  | (Base & { kind: 'metric'; id: string; metric_type: string; value: number; unit: string; notes: string | null })
  | (Base & { kind: 'anamnese'; id: string; name: string })
  | (Base & { kind: 'aftercare'; id: string; channel: string; body: string; author: string; appointment_id: string | null })
  | (Base & { kind: 'survey'; id: string; feeling: number; result: number; service: number; nps: number; comment: string | null;
      had_reaction: boolean; reaction_text: string | null; is_low: boolean; treatment: string | null;
      handled_at: string | null; handled_by: string | null; handled_note: string | null })
  | (Base & { kind: 'photos'; day: string; count: number; photos: { id: string; path: string; type: string }[] });

export type ChartData = { alert: ChartAlert; full: boolean; items: ChartItem[]; has_more: boolean };

export const CHART_KINDS = [
  { value: 'all', label: 'Tudo' },
  { value: 'notes', label: 'Anotações' },
  { value: 'sessions', label: 'Sessões' },
  { value: 'anamneses', label: 'Anamneses' },
  { value: 'photos', label: 'Fotos' },
] as const;

export const UNITS = ['U', 'mL', 'seringa', 'ampola'] as const;

/** Máscara da validade enquanto digita: "0627" → "06/2027" (mês/ano, como vem na caixa). */
export function maskExpiry(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 6);
  if (d.length <= 2) return d;
  return `${d.slice(0, 2)}/${d.slice(2)}`;
}

export function expiryValid(expiry: string | null | undefined): boolean {
  return !!expiry && /^(0[1-9]|1[0-2])\/\d{4}$/.test(expiry);
}

/** Vencido quando o mês da validade já terminou. */
export function expiryExpired(expiry: string | null | undefined, today: Date = new Date()): boolean {
  if (!expiryValid(expiry)) return false;
  const [m, y] = (expiry as string).split('/').map(Number);
  const lastDay = new Date(y, m, 0, 23, 59, 59); // dia 0 do mês seguinte = último dia do mês
  return lastDay.getTime() < today.getTime();
}

/** "Produto vencido em 30/06/2026" */
export function expiredMessage(expiry: string): string {
  const [m, y] = expiry.split('/').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `Produto vencido em ${String(last).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

/** Texto de um produto na linha do tempo: "Botox (Allergan) · lote AB123 · vence 06/2027 · 20 U · glabela" */
export function procedureLine(p: ChartProcedure): string {
  const parts = [p.brand ? `${p.product} (${p.brand})` : p.product];
  if (p.lot) parts.push(`lote ${p.lot}`);
  if (p.expiry) parts.push(`vence ${p.expiry}`);
  if (p.quantity != null) parts.push(`${String(p.quantity).replace('.', ',')}${p.unit ? ` ${p.unit}` : ''}`);
  if (p.area) parts.push(p.area);
  return parts.join(' · ');
}

/** Campo Quantidade: aceita só números e uma vírgula (até 2 casas). */
export function maskQuantity(raw: string): string {
  const s = raw.replace(/\./g, ',').replace(/[^\d,]/g, '');
  const [int, ...rest] = s.split(',');
  if (!rest.length) return int.slice(0, 6);
  return `${int.slice(0, 6) || '0'},${rest.join('').slice(0, 2)}`;
}

/** Converte o texto da quantidade em número (vazio = sem quantidade). */
export function parseQuantity(text: string): number | null {
  const n = Number(text.replace(',', '.'));
  return text.trim() === '' || Number.isNaN(n) ? null : n;
}

/** Mostra a quantidade salva no formato brasileiro (0.5 → "0,5"). */
export function quantityToText(q: number | null | undefined): string {
  return q == null || Number.isNaN(q) ? '' : String(q).replace('.', ',');
}

/** Limpa a lista antes de salvar: tira linhas sem produto e campos vazios. */
export function cleanProcedures(list: ChartProcedure[]): ChartProcedure[] {
  return list
    .filter((p) => p.product.trim())
    .map((p) => {
      const out: ChartProcedure = { product: p.product.trim() };
      if (p.cost_item_id) out.cost_item_id = p.cost_item_id;
      if (p.brand?.trim()) out.brand = p.brand.trim();
      if (p.lot?.trim()) out.lot = p.lot.trim();
      if (p.expiry?.trim()) out.expiry = p.expiry.trim();
      if (p.quantity != null && !Number.isNaN(p.quantity)) out.quantity = p.quantity;
      if (p.unit?.trim()) out.unit = p.unit.trim();
      if (p.area?.trim()) out.area = p.area.trim();
      return out;
    });
}

/** Mensagem amigável para erros do servidor ao anotar. */
export function chartError(message: string | undefined): string {
  const m = message || '';
  if (/permiss|administrador/i.test(m)) return 'Você não tem permissão para isso.';
  if (/MM\/AAAA/.test(m)) return 'Validade no formato MM/AAAA (ex.: 06/2027).';
  if (/5\.000/.test(m)) return 'A anotação passou de 5.000 caracteres.';
  if (/Informe o produto/.test(m)) return 'Informe o nome do produto.';
  if (/Escreva/.test(m)) return 'Escreva a anotação ou informe um produto.';
  if (/motivo/i.test(m)) return 'Informe o motivo.';
  if (/Atendimento/.test(m)) return 'Esse atendimento não é desta paciente.';
  return 'Não foi possível salvar. Tente de novo.';
}
