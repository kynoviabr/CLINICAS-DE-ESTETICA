/** Reemissão de contrato corrigido (antes do aceite da cliente). */

export const reissueContractPath = (proposalId: string) => `/clinic/contracts?emitir=${encodeURIComponent(proposalId)}`;

/** Chave de emissão: a 1ª é "proposal:<id>"; cada reemissão ganha um sufixo, para não colidir com a cancelada. */
export const contractIssuanceKey = (proposalId: string, previousContracts: number) =>
  previousContracts > 0 ? `proposal:${proposalId}:r${previousContracts}` : `proposal:${proposalId}`;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));

/** Linha no topo do contrato novo. */
export const replacementNoteHtml = (replacedNumber: string) =>
  `<p style="margin:0 0 12px;font-size:11px;color:#555">Este contrato substitui o Contrato nº ${escapeHtml(replacedNumber)}, cancelado antes do aceite para correção.</p>`;

type ContractLink = { proposal_id: string | null; reissued_at?: string | null };

/** Propostas que já têm contrato valendo (as canceladas para reemitir voltam para a emissão). */
export const proposalIdsWithContract = (contracts: ContractLink[]) =>
  [...new Set(contracts.filter((c) => c.proposal_id && !c.reissued_at).map((c) => c.proposal_id as string))];
