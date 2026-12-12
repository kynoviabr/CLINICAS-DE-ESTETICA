import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isStaleChunkError, reloadOnce } from './staleChunk';

describe('versão nova publicada', () => {
  beforeEach(() => sessionStorage.clear());

  it('reconhece o erro de arquivo que não existe mais', () => {
    expect(isStaleChunkError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/SimpleFinancePage-abc.js'))).toBe(true);
    expect(isStaleChunkError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isStaleChunkError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isStaleChunkError(null)).toBe(false);
  });

  it('recarrega uma vez e não entra em repetição', () => {
    const reload = vi.fn();
    expect(reloadOnce(1_000_000, reload)).toBe(true);
    expect(reloadOnce(1_010_000, reload)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reloadOnce(1_100_000, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
