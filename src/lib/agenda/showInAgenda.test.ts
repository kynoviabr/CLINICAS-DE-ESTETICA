import { describe, expect, it } from 'vitest';
import { showInAgenda } from './model';

describe('showInAgenda', () => {
  it('cancelado e remarcado saem da grade e liberam o horário', () => {
    expect(showInAgenda('cancelled', 'all')).toBe(false);
    expect(showInAgenda('rescheduled', 'all')).toBe(false);
    expect(showInAgenda('scheduled', 'all')).toBe(true);
    expect(showInAgenda('no_show', 'all')).toBe(true);
  });
  it('filtro por status mostra só aquele status', () => {
    expect(showInAgenda('cancelled', 'cancelled')).toBe(true);
    expect(showInAgenda('scheduled', 'cancelled')).toBe(false);
  });
});
