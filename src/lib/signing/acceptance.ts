import { formatPhone, onlyDigits } from '@/lib/patients/validation';
/** Aceite digital (proposta) e assinatura eletrônica (contrato): textos e regras de tela. */
export type IdentityCheck = 'whatsapp' | 'none' | 'birth_date' | 'cpf';


/** Tira o +55 de quem cola o número completo, para a máscara ficar certa. */
export function normalizeTypedPhone(value: string) {
  let d = onlyDigits(value);
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  return formatPhone(d);
}

/** WhatsApp digitado completo (DDD + número): 10 ou 11 dígitos, aceita +55. */
export function whatsappReady(v: string) {
  let d = v.replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  return d.length === 10 || d.length === 11;
}

export function signingError(reason: string | undefined, attemptsLeft?: number) {
  switch (reason) {
    case 'identity': return `Esse número não confere com o cadastro na clínica.${attemptsLeft != null ? ` Restam ${attemptsLeft} tentativa(s).` : ''}`;
    case 'cpf_invalid': return 'CPF inválido. Confira os números.';
    case 'cpf_taken': return 'Este CPF já está em outro cadastro. Fale com a clínica.';
    case 'locked': return 'Link bloqueado por tentativas erradas. Peça um novo link à clínica.';
    case 'already_accepted': return 'Esta proposta já foi aceita.';
    case 'already_signed': return 'Este contrato já foi assinado.';
    case 'not_acceptable': return 'Esta proposta não pode mais ser aceita (venceu ou foi alterada). Fale com a clínica.';
    case 'not_signable': return 'Este contrato não pode ser assinado. Fale com a clínica.';
    case 'expired': return 'Este link venceu. Peça um novo à clínica pelo WhatsApp.';
    case 'revoked': return 'Este link foi substituído. Use o último que a clínica enviou.';
    default: return 'Link inválido ou erro inesperado. Tente de novo ou fale com a clínica.';
  }
}

/** Mensagem do WhatsApp para enviar o contrato. */
export function contractLinkMessage(firstName: string, clinicName: string, contractNumber: string, url: string) {
  return `Olá, ${firstName}! Aqui é da ${clinicName}. Seu contrato nº ${contractNumber} está pronto. Leia e assine pelo celular neste link seguro:\n\n${url}\n\nPara sua segurança, vamos pedir para confirmar seu número de WhatsApp e seu CPF.`;
}

export function contractCopyMessage(firstName: string, clinicName: string, contractNumber: string, url: string) {
  return `Olá, ${firstName}! Aqui é da ${clinicName}. Segue a cópia do seu contrato nº ${contractNumber}. Você pode ler e baixar o PDF neste link seguro (vale 30 dias):\n\n${url}`;
}

export const contractCopyUrl = (origin: string, token: string) => `${origin.replace(/\/$/, '')}/contrato-copia/${token}`;

export const contractLinkUrl = (origin: string, token: string) => `${origin.replace(/\/$/, '')}/contrato/${token}`;
