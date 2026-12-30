import DOMPurify from 'dompurify';

/**
 * Limpa o HTML de documentos (contrato, recibo, papel timbrado) antes de mostrar ou gerar PDF.
 * Mantém texto, tabelas, imagens e estilos; tira scripts, eventos (onclick…) e links "javascript:".
 */
export function sanitizeDocumentHtml(html: string): string {
  return DOMPurify.sanitize(html, { ADD_TAGS: ['style'], FORCE_BODY: true });
}
