import { birthDateError, isValidCpf, isValidPhone, onlyDigits } from '@/lib/patients/validation';

export type RegistrationPatient = {
  cpf?: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  address?: string | null;
  address_number?: string | null;
  city?: string | null;
};

export type RegistrationField = 'cpf' | 'phone' | 'date_of_birth' | 'address';

export const registrationFieldLabels: Record<RegistrationField, string> = {
  cpf: 'CPF',
  phone: 'Telefone',
  date_of_birth: 'Data de nascimento',
  address: 'Endereço',
};

/** O que falta no cadastro para a cliente poder receber proposta e contrato. */
export function missingRegistrationFields(p: RegistrationPatient): RegistrationField[] {
  const missing: RegistrationField[] = [];
  if (!onlyDigits(p.cpf) || !isValidCpf(p.cpf)) missing.push('cpf');
  if (!onlyDigits(p.phone) || !isValidPhone(p.phone)) missing.push('phone');
  if (birthDateError(p.date_of_birth)) missing.push('date_of_birth');
  if (!p.address?.trim() || !p.address_number?.trim() || !p.city?.trim()) missing.push('address');
  return missing;
}
