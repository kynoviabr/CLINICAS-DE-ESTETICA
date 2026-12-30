// Condições de recebimento: maquininhas e contas, com a taxa e o prazo que a clínica fechou.
// A conta daqui é só prévia: quem grava é o banco (private.terminal_fee), com a mesma regra.
export type SaleType = 'credit' | 'debit' | 'pix';

export type TerminalRate = {
  valid_from: string; brand: string;
  /** Vazio = não aceita esta forma. credit_fees[0] = à vista, [1] = 2x… */
  pix_fee: number | null; debit_fee: number | null; credit_fees: number[] | null;
};

export type Terminal = {
  id: string; name: string; active: boolean; kind: 'terminal' | 'account' | string;
  credit_mode: 'flow' | 'advance' | string; advance_days: number; debit_days: number; pix_days: number;
  deposit_account_id: string | null; rates: TerminalRate[];
};

export const BRANDS: Record<string, string> = { visa: 'Visa', mastercard: 'Mastercard', elo: 'Elo', amex: 'American Express', hipercard: 'Hipercard', other: 'Outra bandeira' };

/** Tabela de taxas que vale na data: a mais recente até ela; antes da primeira, a primeira. */
export function ratesOn(t: Pick<Terminal, 'rates'>, date: string): TerminalRate[] {
  const dates = [...new Set(t.rates.map((r) => r.valid_from))].sort();
  const from = dates.filter((d) => d <= date).pop() ?? dates[0];
  return t.rates.filter((r) => r.valid_from === from);
}

export const needsBrand = (t: Pick<Terminal, 'rates'>, date: string) => ratesOn(t, date).some((r) => r.brand !== 'all');

/** Taxa em %, ou null quando a forma não tem taxa cadastrada. */
export function terminalFee(t: Pick<Terminal, 'rates'>, type: SaleType, n: number, date: string, brand?: string | null): number | null {
  const table = ratesOn(t, date);
  const general = table.find((r) => r.brand === 'all');
  const rate = type === 'pix' ? general : table.find((r) => r.brand === brand && r.brand !== 'all') ?? general;
  const fee = type === 'pix' ? rate?.pix_fee : type === 'debit' ? rate?.debit_fee : rate?.credit_fees?.[Math.max(1, n) - 1];
  return fee === null || fee === undefined ? null : Number(fee);
}

export const acceptsPix = (t: Terminal, date: string) => terminalFee(t, 'pix', 1, date) !== null;

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Prévia: quanto a clínica recebe e quando. null = falta cadastrar a taxa. */
export function salePreview(t: Terminal, type: SaleType, n: number, gross: number, saleDate: string, brand?: string | null) {
  const parts = type === 'credit' ? Math.max(1, n) : 1;
  const feePct = terminalFee(t, type, parts, saleDate, brand);
  if (feePct === null) return null;
  const fee = Math.round(gross * feePct) / 100;
  const net = Math.round((gross - fee) * 100) / 100;
  const dates = type === 'debit' ? [addDays(saleDate, t.debit_days)]
    : type === 'pix' ? [addDays(saleDate, t.pix_days)]
      : t.credit_mode === 'advance' ? [addDays(saleDate, t.advance_days)]
        : Array.from({ length: parts }, (_, i) => addDays(saleDate, 30 * (i + 1)));
  return { feePct, fee, net, dates };
}

/** "1,99" ou "1.99" → 1.99; vazio → null (não aceita); texto inválido → undefined. */
export function parseFee(value: string): number | null | undefined {
  const text = value.trim().replace('%', '').replace(',', '.').trim();
  if (!text) return null;
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(text)) return undefined;
  const n = Number(text);
  return n <= 100 ? n : undefined;
}
export const formatFee = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(Number(v)).replace('.', ','));

/** Linha de taxas como está sendo digitada. */
export type RateForm = { brand: string; pix: string; debit: string; credit: string[] };

export const rateToForm = (r: TerminalRate, max: number): RateForm => ({
  brand: r.brand, pix: formatFee(r.pix_fee), debit: formatFee(r.debit_fee), credit: Array.from({ length: max }, (_, i) => formatFee(r.credit_fees?.[i])),
});

/** Confere o que foi digitado. Crédito: ou todas as parcelas têm taxa, ou nenhuma (não aceita crédito). */
export function parseRates(forms: RateForm[], kind: string): { rates: Omit<TerminalRate, 'valid_from'>[]; error: null } | { rates: null; error: string } {
  const rates: Omit<TerminalRate, 'valid_from'>[] = [];
  for (const f of forms) {
    const where = f.brand === 'all' ? '' : ` (${BRANDS[f.brand] ?? f.brand})`;
    const pix = f.brand === 'all' ? parseFee(f.pix) : null;
    const debit = kind === 'terminal' ? parseFee(f.debit) : null;
    const credit = kind === 'terminal' ? f.credit.map(parseFee) : [];
    if (pix === undefined || debit === undefined || credit.includes(undefined)) return { rates: null, error: `Há uma taxa inválida${where}. Use um número de 0 a 100, como 2,99.` };
    const filled = credit.filter((c) => c !== null).length;
    if (filled > 0 && filled < credit.length) return { rates: null, error: `Falta a taxa de crédito em ${credit.indexOf(null) + 1}x${where}.` };
    if (f.brand !== 'all' && debit === null && filled === 0) return { rates: null, error: `Preencha as taxas de ${BRANDS[f.brand] ?? f.brand} ou remova a bandeira.` };
    rates.push({ brand: f.brand, pix_fee: pix, debit_fee: debit, credit_fees: filled ? (credit as number[]) : null });
  }
  const general = rates.find((r) => r.brand === 'all');
  if (!general || (general.pix_fee === null && general.debit_fee === null && !general.credit_fees)) return { rates: null, error: 'Preencha a taxa de pelo menos uma forma de pagamento. Sem custo? Coloque 0.' };
  return { rates, error: null };
}

const pct = (v: number) => `${formatFee(v)}%`;
const when = (d: number) => (d === 0 ? 'na hora' : `em ${d} ${d === 1 ? 'dia' : 'dias'}`);

/** Resumo de uma linha das condições que valem hoje. */
export function describeTerminal(t: Terminal, date: string): string {
  const r = ratesOn(t, date).find((x) => x.brand === 'all');
  if (!r) return 'Sem taxas cadastradas';
  const parts: string[] = [];
  if (r.pix_fee !== null) parts.push(`Pix ${pct(r.pix_fee)}, ${when(t.pix_days)}`);
  if (r.debit_fee !== null) parts.push(`Débito ${pct(r.debit_fee)}, ${when(t.debit_days)}`);
  if (r.credit_fees?.length) {
    const c = r.credit_fees;
    parts.push(`Crédito ${pct(c[0])} à vista${c.length > 1 ? ` a ${pct(c[c.length - 1])} em ${c.length}x` : ''}, ${t.credit_mode === 'advance' ? when(t.advance_days) : 'uma parcela a cada 30 dias'}`);
  }
  return parts.join('. ');
}

/** Pagamento que o caixa conta pelo recebível (líquido, na data em que cai), e não pela parcela. */
export const paidThroughReceivable = (notes: string | null | undefined) => /^(Cartão|Pix) \(/.test(notes ?? '');
