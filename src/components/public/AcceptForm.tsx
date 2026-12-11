import { PUBLIC_FALLBACK_COLOR } from '@/lib/brand/colors';
import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { WhatsappConfirmField, CpfField, HelpButton } from '@/components/public/IdentityFields';
import { whatsappReady, type IdentityCheck } from '@/lib/signing/acceptance';
import { isValidCpf } from '@/lib/patients/validation';

/**
 * Formulário de aceite/assinatura. O nome vem do cadastro (não é digitado).
 * Confirma o WhatsApp (e o CPF no contrato) e a concordância.
 */
export default function AcceptForm({ identityCheck, signerName, requireCpf = false, clinicPhone, agreeText, buttonLabel, busy, error, color, onSubmit }: {
  identityCheck: IdentityCheck;
  signerName: string;
  requireCpf?: boolean;
  clinicPhone?: string | null;
  agreeText: string;
  buttonLabel: string;
  busy: boolean;
  error: string;
  color?: string | null;
  onSubmit: (fullName: string, identity: string, cpf: string) => void;
}) {
  const [whatsapp, setWhatsapp] = useState('');
  const [cpf, setCpf] = useState('');
  const [agree, setAgree] = useState(false);
  const [fails, setFails] = useState(0);
  useEffect(() => { if (error) setFails((f) => f + 1); }, [error]);

  const asksWhatsapp = identityCheck === 'whatsapp';
  const ready = (!asksWhatsapp || whatsappReady(whatsapp)) && (!requireCpf || isValidCpf(cpf)) && agree && !busy;

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit(signerName, whatsapp, cpf); }}>
      <div className="rounded-xl bg-slate-50 p-3 text-sm">
        <p className="text-slate-600">Assinando como</p>
        <p className="text-base font-semibold text-slate-900">{signerName}</p>
        {clinicPhone && (
          <HelpButton clinicPhone={clinicPhone} text={`Olá! Meu nome está errado no cadastro. O certo é: `} label="Meu nome está errado" />
        )}
      </div>
      {asksWhatsapp && <WhatsappConfirmField value={whatsapp} onChange={setWhatsapp} />}
      {requireCpf && <CpfField value={cpf} onChange={setCpf} />}
      <label className="flex items-start gap-3 text-sm">
        <Checkbox checked={agree} onCheckedChange={(v) => setAgree(v === true)} className="mt-0.5" aria-label="Concordo" />
        <span>{agreeText}</span>
      </label>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {fails >= 2 && clinicPhone && (
        <HelpButton clinicPhone={clinicPhone} text="Olá! Não consegui confirmar meu número no link." label="Preciso de ajuda" prominent />
      )}
      <button type="submit" disabled={!ready}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold text-white shadow-sm transition disabled:opacity-50"
        style={{ backgroundColor: color || PUBLIC_FALLBACK_COLOR }}>
        {busy && <Loader2 className="h-5 w-5 animate-spin" />} {buttonLabel}
      </button>
      <p className="flex items-center gap-1.5 text-xs text-slate-500"><ShieldCheck className="h-3.5 w-3.5" /> Registramos data, hora, aparelho e endereço de rede como prova do aceite.</p>
    </form>
  );
}
