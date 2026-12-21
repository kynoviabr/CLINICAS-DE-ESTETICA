import { useEffect, useState } from 'react';
import type { Database } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { BrandButton } from '@/components/ui/brand-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatCep, lookupCepAddress } from '@/lib/cep';
import { birthDateError, formatCpf, formatPhone, isValidCpf, isValidPhone, onlyDigits, patientSaveErrorMessage } from '@/lib/patients/validation';
import { missingRegistrationFields, type RegistrationField } from '@/lib/patients/registration';

export type RegistrationRow = {
  id: string;
  full_name: string;
  cpf: string | null;
  phone: string | null;
  date_of_birth: string | null;
  address: string | null;
  address_number: string | null;
  address_complement: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
};

/** Completa, na própria tela, o que falta no cadastro para vender (CPF, telefone, nascimento, endereço). */
export function CompleteRegistrationDialog({ patient, clinicId, open, onSaved, onCancel }: {
  patient: RegistrationRow | null;
  clinicId: string;
  open: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState({ cpf: '', phone: '', date_of_birth: '', zip_code: '', address: '', address_number: '', address_complement: '', city: '', state: '' });
  const [missing, setMissing] = useState<RegistrationField[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!patient || !open) return;
    setMissing(missingRegistrationFields(patient));
    setErrors({});
    setForm({
      cpf: patient.cpf ? formatCpf(patient.cpf) : '', phone: patient.phone ? formatPhone(patient.phone) : '',
      date_of_birth: patient.date_of_birth || '', zip_code: patient.zip_code || '', address: patient.address || '',
      address_number: patient.address_number || '', address_complement: patient.address_complement || '',
      city: patient.city || '', state: patient.state || '',
    });
  }, [patient, open]);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const onCep = async (value: string) => {
    const zip = formatCep(value);
    set('zip_code', zip);
    if (zip.replace(/\D/g, '').length !== 8) return;
    try {
      const found = await lookupCepAddress(zip);
      if (found) setForm((f) => ({ ...f, zip_code: found.zip_code, address: found.address || f.address, city: found.city || f.city, state: found.state || f.state }));
    } catch { /* sem internet para o CEP: segue digitando */ }
  };

  const save = async () => {
    if (!patient) return;
    const e: Record<string, string> = {};
    if (missing.includes('cpf') && !isValidCpf(form.cpf)) e.cpf = 'CPF inválido. Confira os 11 dígitos.';
    if (missing.includes('phone') && !isValidPhone(form.phone)) e.phone = 'Telefone inválido. Use DDD + número.';
    if (missing.includes('date_of_birth')) { const d = birthDateError(form.date_of_birth); if (d) e.date_of_birth = d; }
    if (missing.includes('address')) {
      if (!form.address.trim()) e.address = 'Informe o endereço.';
      if (!form.address_number.trim()) e.address_number = 'Informe o número (ou "S/N").';
      if (!form.city.trim()) e.city = 'Informe a cidade.';
    }
    setErrors(e);
    if (Object.keys(e).length) return;

    const patch: Database['public']['Tables']['patients']['Update'] = {};
    if (missing.includes('cpf')) patch.cpf = onlyDigits(form.cpf);
    if (missing.includes('phone')) patch.phone = onlyDigits(form.phone);
    if (missing.includes('date_of_birth')) patch.date_of_birth = form.date_of_birth;
    if (missing.includes('address')) {
      Object.assign(patch, { address: form.address.trim(), address_number: form.address_number.trim(), address_complement: form.address_complement.trim() || null,
        city: form.city.trim(), state: form.state.trim() || null, zip_code: form.zip_code.trim() || null });
    }
    setSaving(true);
    const { error } = await supabase.from('patients').update(patch).eq('id', patient.id).eq('clinic_id', clinicId);
    setSaving(false);
    if (error) { toast({ title: 'Não foi possível salvar o cadastro', description: patientSaveErrorMessage(error), variant: 'destructive' }); return; }
    onSaved();
  };

  const err = (k: string) => (errors[k] ? <p className="text-xs text-destructive">{errors[k]}</p> : null);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onCancel(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Complete o cadastro de {patient?.full_name}</DialogTitle>
          <DialogDescription>Para vender, a proposta e o contrato precisam destes dados. Preencha aqui e já continua.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {missing.includes('cpf') && (
            <div className="space-y-1"><Label>CPF</Label><Input value={form.cpf} inputMode="numeric" onChange={(e) => set('cpf', formatCpf(e.target.value))} />{err('cpf')}</div>
          )}
          {missing.includes('phone') && (
            <div className="space-y-1"><Label>Telefone (WhatsApp)</Label><Input value={form.phone} inputMode="tel" onChange={(e) => set('phone', formatPhone(e.target.value))} />{err('phone')}</div>
          )}
          {missing.includes('date_of_birth') && (
            <div className="space-y-1"><Label>Data de nascimento</Label><Input type="date" value={form.date_of_birth} onChange={(e) => set('date_of_birth', e.target.value)} />{err('date_of_birth')}</div>
          )}
          {missing.includes('address') && (
            <>
              <div className="space-y-1"><Label>CEP</Label><Input value={form.zip_code} inputMode="numeric" onChange={(e) => onCep(e.target.value)} /></div>
              <div className="space-y-1"><Label>Endereço</Label><Input value={form.address} onChange={(e) => set('address', e.target.value)} />{err('address')}</div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label>Número</Label><Input value={form.address_number} onChange={(e) => set('address_number', e.target.value)} />{err('address_number')}</div>
                <div className="space-y-1"><Label>Complemento</Label><Input value={form.address_complement} onChange={(e) => set('address_complement', e.target.value)} /></div>
              </div>
              <div className="grid grid-cols-[1fr_5rem] gap-3">
                <div className="space-y-1"><Label>Cidade</Label><Input value={form.city} onChange={(e) => set('city', e.target.value)} />{err('city')}</div>
                <div className="space-y-1"><Label>UF</Label><Input value={form.state} maxLength={2} onChange={(e) => set('state', e.target.value.toUpperCase())} /></div>
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <BrandButton variant="outline" onClick={onCancel} disabled={saving}>Agora não</BrandButton>
          <BrandButton onClick={save} disabled={saving}>{saving ? 'Salvando...' : 'Salvar e continuar'}</BrandButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
