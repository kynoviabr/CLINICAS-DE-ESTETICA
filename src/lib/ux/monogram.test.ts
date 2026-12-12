import { describe, it, expect } from 'vitest';
import { clinicMonogram } from './monogram';

describe('clinicMonogram', () => {
  it('ignora Clínica e Dra.', () => expect(clinicMonogram('Clinica Dra. Rafaela Erasmo')).toBe('RE'));
  it('usa primeira e última palavra', () => expect(clinicMonogram('Clínica Bella Pele Viva')).toBe('BV'));
  it('uma palavra vira duas letras', () => expect(clinicMonogram('Estética Lumière')).toBe('LU'));
  it('nome vazio', () => expect(clinicMonogram('')).toBe('K'));
});
