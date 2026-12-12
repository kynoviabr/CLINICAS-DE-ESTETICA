import { MessageCircle } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCpf, isValidCpf, onlyDigits } from '@/lib/patients/validation';
import { normalizeTypedPhone } from '@/lib/signing/acceptance';
import { whatsappLink } from '@/lib/proposals/sale';

/** "Confirme seu WhatsApp": máscara (13) 99658-8258, teclado numérico, campo grande. */
export function WhatsappConfirmField({ value, onChange, id = 'confirm-whatsapp' }: { value: string; onChange: (v: string) => void; id?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-base">Confirme seu WhatsApp</Label>
      <p className="text-sm text-slate-600">O mesmo número que recebeu esta mensagem.</p>
      <Input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        value={value}
        onChange={(e) => onChange(normalizeTypedPhone(e.target.value))}
        className="h-14 text-lg"
        placeholder="(00) 00000-0000"
      />
      <p className="text-xs text-slate-500">Exemplo: (13) 99658-8258</p>
    </div>
  );
}

/** CPF com máscara 000.000.000-00 (só no contrato). */
export function CpfField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const done = onlyDigits(value).length === 11;
  const invalid = done && !isValidCpf(value);
  return (
    <div className="space-y-1.5">
      <Label htmlFor="confirm-cpf" className="text-base">Seu CPF</Label>
      <Input
        id="confirm-cpf"
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(formatCpf(e.target.value))}
        className="h-14 text-lg"
        placeholder="000.000.000-00"
        aria-invalid={invalid}
      />
      {invalid && <p className="text-sm text-red-700">Confira os números do CPF.</p>}
    </div>
  );
}

/** Abre o WhatsApp da clínica com uma mensagem pronta. */
export function HelpButton({ clinicPhone, text, label, prominent = false }: { clinicPhone: string; text: string; label: string; prominent?: boolean }) {
  return (
    <a
      href={whatsappLink(clinicPhone, text)}
      target="_blank"
      rel="noreferrer"
      className={prominent
        ? 'flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-base font-semibold text-slate-800'
        : 'mt-1 inline-flex items-center gap-1 text-xs text-slate-600 underline'}
    >
      <MessageCircle className={prominent ? 'h-5 w-5' : 'h-3.5 w-3.5'} /> {label}
    </a>
  );
}
