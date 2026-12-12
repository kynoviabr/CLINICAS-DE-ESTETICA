/**
 * Cores que precisam ser hex: padrão da marca (gravado no banco e usado no seletor de cor),
 * cor de reserva das páginas públicas, gráficos e canvas. Telas usam tokens do tema.
 * Único lugar do app com hex (a regra do ESLint barra hex em .tsx).
 */
export const DEFAULT_BRAND: { primary: string; secondary: string; accent: string } = {
  primary: '#1a7a6d',
  secondary: '#f5f0e8',
  accent: '#c8912e',
};

/** Cor das páginas públicas quando a clínica não escolheu uma. */
export const PUBLIC_FALLBACK_COLOR = '#059669';

/** Texto sobre a cor da marca: preto em cor clara, branco em cor escura. */
export const CONTRAST_DARK: string = '#000000';
export const CONTRAST_LIGHT: string = '#ffffff';

/** Seletor de cor sem valor válido. */
export const COLOR_INPUT_EMPTY = '#000000';

/** Gráficos: cores extras depois das da marca. */
export const CHART_EXTRA_COLORS = ['#34d399', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#64748b'] as const;
export const CHART_PAYMENTS_COLOR = '#34d399';

/** Assinatura desenhada no canvas (precisa de cor fixa no PNG). */
export const SIGNATURE_INK = '#111827';
export const SIGNATURE_PAPER = '#ffffff';
