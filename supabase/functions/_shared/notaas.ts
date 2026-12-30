/**
 * Emissor de nota fiscal (Notaas): só tradução entre a nossa nota e a API deles, sem rede.
 * Trocar de fornecedor = trocar este arquivo; banco e telas não conhecem a Notaas.
 */
export const NOTAAS_URL = "https://platform.notaas.com.br/api/v1";

export type FiscalEnvironment = "homologacao" | "producao";
export type FiscalStatus = "sending" | "queued" | "processing" | "issued" | "error" | "cancelling" | "cancelled";

export type InvoiceRow = {
  id: string;
  amount: number | string;
  competence: string;
  service_code: string;
  iss_rate: number | string;
  description: string;
  taker_name: string;
  taker_cpf: string;
};

/** Nome do segredo com a chave de cada clínica: a chave define o CNPJ que emite, então nunca é compartilhada. */
export function keySecretName(clinicId: string): string {
  return `NOTAAS_KEY_${clinicId.replace(/-/g, "").toUpperCase()}`;
}

/**
 * Corpo da emissão. Sai sempre igual para a mesma nota (exigência para reenviar sem duplicar).
 * Vai só o necessário: nome e CPF de quem paga. Endereço, e-mail e telefone não são enviados.
 */
export function buildPayload(row: InvoiceRow) {
  return {
    referencia: row.id,
    competencia: row.competence,
    tomador: { cpf: row.taker_cpf, nome: row.taker_name },
    servico: { codigo: row.service_code, descricao: row.description },
    valores: { total: Number(row.amount), aliquotaIss: Number(row.iss_rate) },
  };
}

type Json = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function readEnvironment(body: Json | null | undefined): FiscalEnvironment | null {
  const v = body?.ambiente;
  if (v === "producao" || v === 1 || v === "1") return "producao";
  if (v === "homologacao" || v === 2 || v === "2") return "homologacao";
  return null;
}

/** Número curto da nota. No padrão nacional vem dentro da chave de 50 posições. */
export function invoiceNumber(number: unknown, accessKey: unknown): string | null {
  const n = text(number);
  const key = text(accessKey);
  if (key && key.length === 50 && (!n || n.startsWith("NFS"))) {
    const short = key.substring(23, 36);
    return /^\d+$/.test(short) ? String(Number(short)) : short;
  }
  return n;
}

const KNOWN: Record<string, string> = {
  CREDIT_LIMIT: "O limite de notas do mês no emissor acabou.",
  CERT_MISSING: "Falta enviar o certificado digital da clínica no emissor.",
  CERT_EXPIRED: "O certificado digital da clínica venceu. Envie o novo no emissor.",
  E0039: "A cidade não está liberada no Emissor Nacional para esta clínica. Fale com o contador.",
  E0312: "O código de serviço não vale para esta cidade na data da nota. Confira com o contador.",
  E0540: "A cidade não reconhece o código de serviço informado. Confira com o contador.",
};

/** Mensagem que a clínica entende; o detalhe do emissor vai junto quando existe. */
export function errorText(body: Json | null | undefined, httpStatus?: number): { code: string | null; message: string } {
  const code = text(body?.errorCode) ?? text(body?.cod_rejeicao);
  if (code && KNOWN[code]) return { code, message: KNOWN[code] };
  if (httpStatus === 401) return { code, message: "A chave do emissor de notas não foi aceita." };
  const list = (Array.isArray(body?.errors) ? body?.errors : Array.isArray(body?.rejection_errors) ? body?.rejection_errors : []) as unknown[];
  const details = list.map((e) => {
    const o = (e ?? {}) as Json;
    return typeof e === "string" ? e : [text(o.Codigo), text(o.Descricao) ?? text(o.message)].filter(Boolean).join(": ");
  }).filter(Boolean);
  const main = text(body?.errorMessage) ?? text(body?.msg_rejeicao) ?? text(body?.message) ?? text(body?.error);
  const fields = body?.campos && typeof body.campos === "object" ? `Campos: ${Array.isArray(body.campos) ? body.campos.map((c) => typeof c === "string" ? c : JSON.stringify(c)).join(", ") : Object.keys(body.campos).join(", ")}` : null;
  const message = [main, ...details.filter((d) => d !== main), fields].filter(Boolean).join(" · ");
  return { code, message: (message || "O emissor recusou a nota sem explicar o motivo.").slice(0, 500) };
}

/** O emissor recusou de vez? Se não (rede, limite de velocidade, erro deles, conflito), a nota continua "enviando". */
export function isFinalRefusal(httpStatus: number): boolean {
  return httpStatus >= 400 && httpStatus < 500 && ![408, 409, 425, 429].includes(httpStatus);
}

const STATUS: Record<string, FiscalStatus> = {
  queued: "queued", processing: "processing", issued: "issued", validated: "issued",
  error: "error", cancelling: "cancelling", cancelled: "cancelled",
};

/** Consulta de status do emissor → colunas da nossa nota. null = resposta que não entendemos (não mexe). */
export function statusPatch(body: Json): Json | null {
  const status = STATUS[String(body.status)];
  if (!status) return null;
  const patch: Json = { status };
  const env = readEnvironment(body);
  if (env) patch.provider_environment = env;
  if (status === "issued" || status === "cancelled") {
    patch.number = invoiceNumber(body.numeroNfe, body.chNFSe);
    patch.access_key = text(body.chNFSe);
    if (text(body.emittedAt)) patch.issued_at = body.emittedAt;
  }
  if (status === "cancelled") patch.cancelled_at = text(body.cancelledAt) ?? new Date().toISOString();
  if (status === "issued" && body.cancelOutcome === "pending_analysis") {
    patch.error_code = "CANCEL_PENDING";
    patch.error_message = "Cancelamento em análise. A nota continua valendo até a resposta.";
  } else if (status === "error" || (status === "issued" && body.cancelOutcome === "rejected")) {
    const e = errorText(body);
    patch.error_code = e.code;
    patch.error_message = status === "issued" ? `Cancelamento recusado: ${e.message}` : e.message;
  } else {
    patch.error_code = null;
    patch.error_message = null;
  }
  return patch;
}

/** Só segue link de documento do próprio emissor. */
export function isProviderUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "notaas.com.br" || u.hostname.endsWith(".notaas.com.br"));
  } catch {
    return false;
  }
}
