// Monograma da clínica: iniciais do nome, sem palavras como "Clínica" ou "Dra.".
const IGNORAR = new Set(['clinica', 'clínica', 'dr', 'dra', 'de', 'da', 'do', 'das', 'dos', 'e', 'estetica', 'estética', 'instituto', 'espaco', 'espaço', 'studio']);

export function clinicMonogram(name: string | null | undefined): string {
  const palavras = (name ?? '').split(/\s+/).map((p) => p.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  const uteis = palavras.filter((p) => !IGNORAR.has(p.toLowerCase()));
  const base = uteis.length ? uteis : palavras;
  if (!base.length) return 'K';
  const letras = base.length === 1 ? base[0].slice(0, 2) : base[0][0] + base[base.length - 1][0];
  return letras.toUpperCase();
}
