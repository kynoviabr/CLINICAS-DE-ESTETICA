import { describe, expect, it } from 'vitest';
import { sanitizeDocumentHtml } from './sanitizeDocument';

describe('sanitizeDocumentHtml', () => {
  it('tira script e eventos, mantém texto, imagem e estilo', () => {
    const out = sanitizeDocumentHtml('<style>p{color:red}</style><p onclick="x()">Olá</p><img src="https://a/b.png" onerror="x()"><script>x()</script><a href="javascript:x()">l</a>');
    expect(out).toContain('<style>');
    expect(out).toContain('Olá');
    expect(out).toContain('<img src="https://a/b.png">');
    expect(out).not.toMatch(/script|onclick|onerror|javascript:/);
  });
});
