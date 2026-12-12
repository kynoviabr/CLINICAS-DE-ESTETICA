/**
 * Versão nova publicada com o sistema aberto: a tela pede um arquivo que não existe
 * mais. Recarrega a página uma vez para pegar a versão nova. Se o erro voltar logo
 * depois, não recarrega de novo (mostra a tela de erro normal).
 */
const KEY = 'klinova.recarregou-versao';
const WINDOW_MS = 30_000;

const PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Unable to preload CSS/i,
  /ChunkLoadError/i,
];

export function isStaleChunkError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  return PATTERNS.some((p) => p.test(msg));
}

/** Recarrega se não recarregou há pouco. Devolve true quando vai recarregar. */
export function reloadOnce(now: number = Date.now(), reload: () => void = () => window.location.reload()): boolean {
  let last = 0;
  try { last = Number(sessionStorage.getItem(KEY) || 0); } catch { /* sem armazenamento */ }
  if (last && now - last < WINDOW_MS) return false;
  try { sessionStorage.setItem(KEY, String(now)); } catch { return false; }
  reload();
  return true;
}

/** Erro de carregamento avisado pelo Vite antes de chegar na tela. */
export function installStaleChunkReload() {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadOnce()) event.preventDefault();
  });
}
