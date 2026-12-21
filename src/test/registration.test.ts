import { describe, expect, it } from 'vitest';
import { missingRegistrationFields } from '@/lib/patients/registration';

const complete = { cpf: '52998224725', phone: '13997021099', date_of_birth: '1990-05-10', address: 'Rua A', address_number: '10', city: 'Santos' };

describe('cadastro completo para vender', () => {
  it('cadastro completo não falta nada', () => {
    expect(missingRegistrationFields(complete)).toEqual([]);
  });
  it('só com o nome: falta tudo', () => {
    expect(missingRegistrationFields({})).toEqual(['cpf', 'phone', 'date_of_birth', 'address']);
  });
  it('CPF inválido conta como faltando', () => {
    expect(missingRegistrationFields({ ...complete, cpf: '11111111111' })).toEqual(['cpf']);
  });
  it('endereço sem número ou sem cidade conta como faltando', () => {
    expect(missingRegistrationFields({ ...complete, address_number: '' })).toEqual(['address']);
    expect(missingRegistrationFields({ ...complete, city: ' ' })).toEqual(['address']);
  });
  it('nascimento no futuro é inválido', () => {
    expect(missingRegistrationFields({ ...complete, date_of_birth: '2999-01-01' })).toEqual(['date_of_birth']);
  });
});
