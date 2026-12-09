import { useEffect, useState } from 'react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { BrandButton } from '@/components/ui/brand-button';
import { WhatsappConfirmField, HelpButton } from '@/components/public/IdentityFields';
import { whatsappReady } from '@/lib/signing/acceptance';
import AnamnesisFormModal from '@/components/patient/AnamnesisFormModal';
import type { AnamneseTemplate } from '@/lib/anamnese/templates';
import type { Json } from '@/integrations/supabase/types';

type LinkStatus = { status: 'ok' | 'used' | 'expired' | 'locked' | 'invalid'; clinic_name?: string; logo_url?: string | null };

const MESSAGES: Record<Exclude<LinkStatus['status'], 'ok'>, string> = {
  used: 'Este link já foi usado. Obrigada!',
  expired: 'Este link venceu. Peça um novo à clínica pelo WhatsApp.',
  locked: 'Este link foi bloqueado por tentativas erradas. Peça um novo à clínica.',
  invalid: 'Link inválido. Confira se copiou o endereço completo.',
};

/**
 * Página aberta pela paciente (sem login): confirma o WhatsApp, preenche a anamnese no celular
 * e envia direto para o cadastro dela na clínica.
 */
export default function PublicAnamnesePage() {
  const { token = '' } = useParams<{ token: string }>();
  const [link, setLink] = useState<LinkStatus | null>(null);
  useDocumentTitle(link?.clinic_name ? `Anamnese · ${link.clinic_name}` : null);
  const [whatsapp, setWhatsapp] = useState('');
  const [info, setInfo] = useState<{ identity_check: 'whatsapp' | 'none'; clinic_phone: string | null } | null>(null);
  const [fails, setFails] = useState(0);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState<{ firstName: string; fullName: string; general: boolean; templates: AnamneseTemplate[] } | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    supabase.rpc('anamnese_link_status', { p_token: token }).then(({ data, error: err }) => {
      setLink(err ? { status: 'invalid' } : (data as LinkStatus));
    });
    supabase.rpc('anamnese_link_info', { p_token: token }).then(({ data }) => {
      if (data) setInfo(data as { identity_check: 'whatsapp' | 'none'; clinic_phone: string | null });
    });
  }, [token]);

  const confirm = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setChecking(true);
    setError('');
    const { data, error: err } = await supabase.rpc('anamnese_link_open', { p_token: token, p_whatsapp: whatsapp });
    setChecking(false);
    if (err) { setError(err.message); return; }
    const result = data as { ok: boolean; message?: string; attempts_left?: number; first_name?: string; full_name?: string; templates?: string; include_general?: boolean; selected?: boolean };
    if (!result.ok) {
      setFails((f) => f + 1);
      setError(`${result.message || 'Não foi possível confirmar.'}${result.attempts_left != null ? ` Restam ${result.attempts_left} tentativa(s).` : ''}`);
      return;
    }
    let templates: AnamneseTemplate[] = [];
    try { templates = JSON.parse(result.templates || '[]'); } catch { templates = []; }
    // Links antigos (sem escolha da Dra) seguem só com a anamnese inicial.
    setOpened({
      firstName: result.first_name || '',
      fullName: result.full_name || '',
      general: result.include_general !== false,
      templates: result.selected && Array.isArray(templates) ? templates : [],
    });
  };

  const submit = async (formData: Json) => {
    const { data, error: err } = await supabase.rpc('anamnese_link_submit', { p_token: token, p_whatsapp: whatsapp, p_form_data: formData });
    if (err) throw new Error(err.message);
    const result = data as { ok: boolean; message?: string };
    if (!result.ok) throw new Error(result.message || 'Não foi possível enviar.');
    setDone(true);
  };

  return (
    <div className="min-h-screen bg-muted/30">
      <div className="mx-auto max-w-2xl px-4 py-6">
        <header className="mb-5 flex items-center gap-3">
          {link?.logo_url && <img src={link.logo_url} alt="" className="h-10 w-10 rounded-lg object-cover" />}
          <div>
            <p className="font-heading text-lg font-semibold">{link?.clinic_name || 'Anamnese'}</p>
            <p className="text-xs text-muted-foreground">Ficha de anamnese</p>
          </div>
        </header>

        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          {!link ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</p>
          ) : done ? (
            <div className="py-6 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-600" />
              <p className="text-lg font-semibold">Anamnese enviada!</p>
              <p className="mt-1 text-sm text-muted-foreground">Obrigada, {opened?.firstName}. A clínica já recebeu suas respostas. Pode fechar esta página.</p>
            </div>
          ) : link.status !== 'ok' ? (
            <p className="py-6 text-center text-sm">{MESSAGES[link.status]}</p>
          ) : !opened ? (
            <form onSubmit={confirm} className="space-y-4">
              <div>
                <p className="font-medium">Olá! Antes de começar, confirme que é você.</p>
                <p className="mt-1 text-sm text-muted-foreground">Leva uns 5 minutos. Suas respostas vão direto e com segurança para a sua ficha na clínica.</p>
              </div>
              {info?.identity_check !== 'none' && <WhatsappConfirmField value={whatsapp} onChange={setWhatsapp} />}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              {fails >= 2 && info?.clinic_phone && (
                <HelpButton clinicPhone={info.clinic_phone} text="Olá! Não consegui confirmar meu número no link da anamnese." label="Preciso de ajuda" prominent />
              )}
              <BrandButton type="submit" className="w-full" disabled={checking || (info?.identity_check !== 'none' && !whatsappReady(whatsapp))}>
                {checking ? 'Confirmando…' : 'Começar'}
              </BrandButton>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" /> Link pessoal, de uso único. Não compartilhe.</p>
            </form>
          ) : (
            <>
              <p className="mb-3 text-sm">Olá, <strong>{opened.firstName}</strong>! Responda com calma; dá para voltar às etapas anteriores.</p>
              <AnamnesisFormModal
                variant="page"
                open
                onOpenChange={() => undefined}
                patientId=""
                clinicId=""
                validityDays={180}
                chosen={{ general: opened.general, templates: opened.templates }}
                onSubmitForm={submit}
                signerName={opened.fullName || undefined}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
