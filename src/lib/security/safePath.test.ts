import { describe, expect, it } from 'vitest';
import { safeInternalPath } from './safePath';

describe('safeInternalPath', () => {
  it('aceita caminho interno', () => expect(safeInternalPath('/clinic/agenda?x=1')).toBe('/clinic/agenda?x=1'));
  it('bloqueia sites de fora', () => {
    for (const v of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/\tevil', '']) {
      expect(safeInternalPath(v)).toBe('/clinic');
    }
  });
});
