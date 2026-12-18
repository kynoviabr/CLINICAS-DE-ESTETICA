/**
 * Só aceita caminhos internos do app ("/clinic/..."). Bloqueia "//site.com", "/\\site.com",
 * "https://..." e "javascript:", que levariam a pessoa para fora (redirecionamento aberto).
 */
export function safeInternalPath(raw: string | null | undefined, fallback = '/clinic'): string {
  if (!raw) return fallback;
  const v = raw.trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\') || /[\u0000-\u001f]/.test(v)) return fallback;
  return v;
}
