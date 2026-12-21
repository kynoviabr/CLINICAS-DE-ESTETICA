import { useCallback, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { CompleteRegistrationDialog, type RegistrationRow } from '@/components/patient/CompleteRegistrationDialog';
import { missingRegistrationFields } from '@/lib/patients/registration';

/**
 * Antes de criar a proposta: confere o cadastro da cliente. Se faltar algo, abre a janela para completar
 * ali mesmo. `ensure` devolve true quando o cadastro está completo, e false se a equipe desistir.
 */
export function useRegistrationGate(clinicId: string | null | undefined) {
  const [patient, setPatient] = useState<RegistrationRow | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const ensure = useCallback(async (patientId: string): Promise<boolean> => {
    if (!clinicId) return false;
    const { data, error } = await supabase.from('patients')
      .select('id, full_name, cpf, phone, date_of_birth, address, address_number, address_complement, city, state, zip_code')
      .eq('clinic_id', clinicId).eq('id', patientId).single();
    if (error || !data) throw new Error('Cadastro da cliente não encontrado.');
    if (missingRegistrationFields(data).length === 0) return true;
    return new Promise<boolean>((resolve) => { resolver.current = resolve; setPatient(data as RegistrationRow); });
  }, [clinicId]);

  const finish = (ok: boolean) => { setPatient(null); resolver.current?.(ok); resolver.current = null; };

  const dialog = clinicId ? (
    <CompleteRegistrationDialog patient={patient} clinicId={clinicId} open={!!patient} onSaved={() => finish(true)} onCancel={() => finish(false)} />
  ) : null;

  return { ensure, dialog };
}
