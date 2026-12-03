import { describe, expect, it } from 'vitest';
import { contractIssuanceKey, proposalIdsWithContract, reissueContractPath, replacementNoteHtml } from '@/lib/contracts/reissue';

describe('reemissão de contrato', () => {
  it('chave da 1ª emissão igual à de antes; reemissões com sufixo', () => {
    expect(contractIssuanceKey('p1', 0)).toBe('proposal:p1');
    expect(contractIssuanceKey('p1', 1)).toBe('proposal:p1:r1');
    expect(contractIssuanceKey('p1', 2)).toBe('proposal:p1:r2');
  });
  it('proposta com contrato cancelado para reemitir volta para a emissão', () => {
    expect(proposalIdsWithContract([
      { proposal_id: 'a', reissued_at: '2026-12-01' },
      { proposal_id: 'b', reissued_at: null },
      { proposal_id: 'c', reissued_at: '2026-12-01' },
      { proposal_id: 'c', reissued_at: null },
      { proposal_id: null },
    ])).toEqual(['b', 'c']);
  });
  it('aviso de substituição escapa o número', () => {
    expect(replacementNoteHtml('CT-1<b>')).toContain('Contrato nº CT-1&lt;b&gt;');
  });
  it('abre a emissão com a proposta', () => {
    expect(reissueContractPath('p 1')).toBe('/clinic/contracts?emitir=p%201');
  });
});
