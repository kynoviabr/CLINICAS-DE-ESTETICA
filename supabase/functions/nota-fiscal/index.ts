// Nota fiscal de serviço (NFS-e), chamada pelo app com o login da pessoa.
// Ações: emit (reserva e envia), refresh (atualiza ou reenvia sem duplicar), cancel, document (PDF/XML), check (testa a configuração).
// Quem pode o quê é decidido no banco (RPC e RLS com o login da pessoa); a gravação é feita aqui, no servidor.
// Chave do emissor: segredo NOTAAS_KEY_<id da clínica>, uma por clínica, porque a chave define o CNPJ que emite.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError } from "../_shared/monitoring.ts";
import { PRODUCTION_PROJECT_REF } from "../_shared/app-url.ts";
import {
  buildPayload, errorText, isFinalRefusal, isProviderUrl, keySecretName, NOTAAS_URL, readEnvironment, statusPatch, type InvoiceRow,
} from "../_shared/notaas.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

type Json = Record<string, unknown>;
type Invoice = InvoiceRow & {
  clinic_id: string; status: string; environment: string; provider_invoice_id: string | null; number: string | null; cancel_reason: string | null;
  created_at: string; updated_at: string;
};

function clinicKey(clinicId: string): string {
  const key = (Deno.env.get(keySecretName(clinicId)) || "").trim();
  if (!key) throw new HttpError(409, "Falta gravar no servidor a chave do emissor de notas desta clínica.");
  return key;
}

/** Nota com valor fiscal só sai do sistema de produção. */
function assertEnvironment(environment: string) {
  if (environment === "producao" && !(Deno.env.get("SUPABASE_URL") || "").includes(PRODUCTION_PROJECT_REF)) {
    throw new HttpError(409, "Este é o sistema de homologação: aqui só saem notas de teste.");
  }
}

async function notaas(key: string, path: string, init: RequestInit = {}): Promise<{ status: number; body: Json }> {
  const res = await fetch(`${NOTAAS_URL}${path}`, {
    ...init,
    headers: { "x-api-key": key, "Content-Type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(20000),
  });
  const raw = await res.text();
  let body: Json = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { /* resposta sem JSON: tratada pelo código HTTP */ }
  return { status: res.status, body };
}

async function save(admin: SupabaseClient, id: string, patch: Json) {
  const { error } = await admin.from("fiscal_invoices").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

// O emissor não informa por quanto tempo guarda a chave de repetição: depois disso não reenviamos sozinhos.
const RESEND_HOURS = 6;
const CANCEL_GRACE_MS = 10 * 60 * 1000;
const WAITING = "Ainda sem resposta do emissor. Toque em Atualizar em alguns instantes.";

/** Envia a nota reservada. Pode repetir: a mesma nota usa sempre a mesma chave de repetição e o mesmo conteúdo. */
async function send(admin: SupabaseClient, invoice: Invoice) {
  const fail = (code: string | null, message: string) => save(admin, invoice.id, { status: "error", error_code: code, error_message: message });
  let key: string;
  try {
    assertEnvironment(invoice.environment);
    key = clinicKey(invoice.clinic_id);
  } catch (e) {
    return fail("CONFIG", (e as Error).message);
  }
  const payload = buildPayload(invoice);
  try {
    // 1) Conferência sem emitir: pega erro de cadastro antes de gastar número e nota.
    const check = await notaas(key, "/emitir", { method: "POST", body: JSON.stringify({ ...payload, dryRun: true }) });
    if (isFinalRefusal(check.status)) {
      const e = errorText(check.body, check.status);
      return fail(e.code, e.message);
    }
    if (check.status !== 200) return save(admin, invoice.id, { error_message: WAITING });
    const env = readEnvironment(check.body);
    if (env && env !== invoice.environment) {
      return fail("ENVIRONMENT", `No emissor, a clínica está em ${env === "producao" ? "produção" : "teste"}, diferente do que está em Configurações › Nota fiscal.`);
    }
    // 2) Emissão.
    const res = await notaas(key, "/emitir", { method: "POST", body: JSON.stringify(payload), headers: { "Idempotency-Key": `nf_${invoice.id}` } });
    if (isFinalRefusal(res.status)) {
      const e = errorText(res.body, res.status);
      return fail(e.code, e.message);
    }
    const providerId = typeof res.body.invoiceId === "string" ? res.body.invoiceId : null;
    if (res.status >= 300 || !providerId) return save(admin, invoice.id, { error_message: WAITING });
    await save(admin, invoice.id, { status: "queued", provider_invoice_id: providerId, error_code: null, error_message: null });
  } catch (e) {
    // Rede ou tempo esgotado: não sabemos se chegou. Fica "enviando" e o reenvio não duplica.
    console.warn("nota-fiscal envio", (e as Error).name);
    await save(admin, invoice.id, { error_message: WAITING });
  }
}

async function refresh(admin: SupabaseClient, invoice: Invoice) {
  if (!invoice.provider_invoice_id) {
    if (invoice.status !== "sending") return;
    if (Date.now() - Date.parse(invoice.created_at) > RESEND_HOURS * 3600 * 1000) {
      return save(admin, invoice.id, { status: "error", error_code: "UNCONFIRMED", error_message: "O emissor não confirmou esta nota. Confira no painel do emissor se ela saiu antes de emitir de novo." });
    }
    await send(admin, invoice);
    return;
  }
  const res = await notaas(clinicKey(invoice.clinic_id), `/invoices/${encodeURIComponent(invoice.provider_invoice_id)}/status`);
  if (res.status !== 200) throw new HttpError(502, errorText(res.body, res.status).message);
  const patch = statusPatch(res.body);
  if (!patch) return;
  // Cancelamento recém-pedido pode ainda não aparecer no emissor: não volta para "emitida" cedo demais.
  if (invoice.status === "cancelling" && patch.status === "issued" && !res.body.cancelOutcome && Date.now() - Date.parse(invoice.updated_at) < CANCEL_GRACE_MS) return;
  if (patch.provider_environment && patch.provider_environment !== invoice.environment && !patch.error_message) {
    patch.error_code = "ENVIRONMENT";
    patch.error_message = patch.provider_environment === "producao"
      ? "Atenção: o emissor está em produção e esta nota tem valor fiscal, mas o sistema está em modo de teste. Corrija em Configurações › Nota fiscal."
      : "Atenção: o emissor está em modo de teste e esta nota não tem valor fiscal. Corrija no painel do emissor.";
  }
  await save(admin, invoice.id, patch);
}

async function cancel(admin: SupabaseClient, invoice: Invoice) {
  const back = (message: string) => save(admin, invoice.id, { status: "issued", error_message: `Cancelamento não enviado: ${message}` });
  try {
    const res = await notaas(clinicKey(invoice.clinic_id), "/cancelar", {
      method: "POST", body: JSON.stringify({ invoiceId: invoice.provider_invoice_id, motivo: invoice.cancel_reason }),
    });
    // 409 = já existe um pedido: o próximo status conta o resultado.
    if (res.status >= 400 && res.status !== 409) await back(errorText(res.body, res.status).message);
  } catch (e) {
    if (e instanceof HttpError) return back(e.message);
    // Tempo esgotado: o status real vem na próxima atualização ("issued" se não chegou, "cancelling" se chegou).
    console.warn("nota-fiscal cancelamento", (e as Error).name);
  }
}

async function document(invoice: Invoice, kind: "pdf" | "xml") {
  if (!invoice.provider_invoice_id || !["issued", "cancelling", "cancelled"].includes(invoice.status)) throw new HttpError(409, "A nota ainda não foi emitida.");
  const key = clinicKey(invoice.clinic_id);
  let res = await fetch(`${NOTAAS_URL}/invoices/${encodeURIComponent(invoice.provider_invoice_id)}/${kind}`, {
    headers: { "x-api-key": key }, redirect: "manual", signal: AbortSignal.timeout(25000),
  });
  if (res.status >= 300 && res.status < 400) {
    const target = new URL(res.headers.get("location") || "", NOTAAS_URL).toString();
    if (!isProviderUrl(target)) throw new HttpError(502, "O emissor indicou um endereço que não reconhecemos.");
    res = await fetch(target, { redirect: "error", signal: AbortSignal.timeout(25000) });
  }
  if (!res.ok) throw new HttpError(502, "O arquivo da nota ainda não está pronto. Tente de novo em alguns minutos.");
  return new Response(res.body, {
    headers: { ...corsHeaders, "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  let action = "";
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new HttpError(401, "Não autorizado");
    const url = Deno.env.get("SUPABASE_URL")!;
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: person } } = await user.auth.getUser();
    if (!person) throw new HttpError(401, "Sessão expirada. Entre de novo.");
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({})) as Json;
    action = String(body.action || "");

    /** Lê com o login da pessoa: se ela não pode ver a nota, não pode agir sobre ela. */
    const load = async (id: string) => {
      const { data } = await user.from("fiscal_invoices").select("*").eq("id", id).maybeSingle();
      if (!data) throw new HttpError(404, "Nota não encontrada.");
      return data as Invoice;
    };
    const current = async (id: string) => {
      const { data } = await admin.from("fiscal_invoices").select("id, status, number, error_message").eq("id", id).single();
      return reply({ invoice: data });
    };

    if (action === "emit") {
      const { data: id, error } = await user.rpc("fiscal_invoice_prepare", {
        p_installment_id: String(body.installmentId || ""), p_description: String(body.description || ""),
        p_service_code: body.serviceCode ? String(body.serviceCode) : null,
      });
      if (error) throw new HttpError(error.code === "42501" ? 403 : error.code === "23505" ? 409 : 400, error.code === "23505" ? "Este pagamento já tem nota fiscal." : error.message);
      await send(admin, await load(String(id)));
      return await current(String(id));
    }
    if (action === "refresh") {
      const invoice = await load(String(body.invoiceId || ""));
      await refresh(admin, invoice);
      return await current(invoice.id);
    }
    if (action === "cancel") {
      const id = String(body.invoiceId || "");
      const { error } = await user.rpc("fiscal_invoice_request_cancel", { p_invoice_id: id, p_reason: String(body.reason || "") });
      if (error) throw new HttpError(error.code === "42501" ? 403 : 400, error.message);
      await cancel(admin, await load(id));
      return await current(id);
    }
    if (action === "document") {
      return await document(await load(String(body.invoiceId || "")), body.kind === "xml" ? "xml" : "pdf");
    }
    if (action === "check") {
      const clinicId = String(body.clinicId || "");
      const { data: isAdmin } = await admin.rpc("has_clinic_role", { _user_id: person.id, _clinic_id: clinicId, _role: "admin" });
      if (!isAdmin) throw new HttpError(403, "Só a administradora testa a configuração.");
      const { data: s } = await admin.from("clinic_fiscal_settings").select("*").eq("clinic_id", clinicId).maybeSingle();
      if (!s?.service_code || s.iss_rate === null) throw new HttpError(400, "Salve o código de serviço e o ISS antes de testar.");
      const res = await notaas(clinicKey(clinicId), "/emitir", {
        method: "POST",
        body: JSON.stringify({
          dryRun: true, servico: { codigo: s.service_code, descricao: s.service_description },
          valores: { total: 100, aliquotaIss: Number(s.iss_rate) },
        }),
      });
      if (res.status !== 200) return reply({ ok: false, message: errorText(res.body, res.status).message });
      const env = readEnvironment(res.body);
      const list = Array.isArray(res.body.warnings) ? res.body.warnings : [];
      return reply({
        ok: !env || env === s.environment,
        message: env && env !== s.environment ? `No emissor, a clínica está em ${env === "producao" ? "produção" : "teste"}.` : null,
        system: typeof res.body.sistemaNfse === "string" ? res.body.sistemaNfse : null,
        certificate: typeof res.body.certificateConfigured === "boolean" ? res.body.certificateConfigured : null,
        ready: typeof res.body.readyToEmit === "boolean" ? res.body.readyToEmit : null,
        warnings: list.map((w) => typeof w === "string" ? w : String((w as Json)?.message ?? "")).filter(Boolean).slice(0, 5),
      });
    }
    throw new HttpError(400, "Ação desconhecida.");
  } catch (e) {
    if (e instanceof HttpError) return reply({ error: e.message }, e.status);
    await captureError("nota-fiscal", e, { route: action });
    return reply({ error: "Não foi possível falar com o emissor de notas. Tente de novo." }, 500);
  }
});
