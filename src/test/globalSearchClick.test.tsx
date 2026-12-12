import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Home } from 'lucide-react';

const HITS = [
  { kind: 'patient', id: '1', title: 'Ana Paciente', subtitle: '', url: '/clinic/patients/1' },
  { kind: 'lead', id: '2', title: 'Ana Contato', subtitle: '', url: '/clinic/crm?leadId=2' },
  { kind: 'appointment', id: '3', title: 'Ana Agendada', subtitle: '', url: '/clinic/appointments?visao=day&data=2026-12-13' },
];
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(async () => ({ data: HITS, error: null })) } }));
import GlobalSearch from '@/components/GlobalSearch';

beforeAll(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never;
  Element.prototype.scrollIntoView = () => {};
});

function Loc() { const l = useLocation(); return <div data-testid="loc">{l.pathname + l.search}</div>; }

function setup() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/clinic/financeiro']}>
        <GlobalSearch
          pages={[{ to: '/clinic/estoque', label: 'Estoque', icon: Home }]}
          canCreate={{ appointment: true, patient: false, proposal: false }}
          trigger={(o) => <button onClick={o}>abrir</button>}
        />
        <Routes><Route path="*" element={<Loc />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('abrir'));
}

describe('busca: clicar no resultado abre a tela certa', () => {
  it.each([
    ['Ana Paciente', '/clinic/patients/1'],
    ['Ana Contato', '/clinic/crm?leadId=2'],
    ['Ana Agendada', '/clinic/appointments?visao=day&data=2026-12-13'],
  ])('%s', async (title, url) => {
    setup();
    fireEvent.change(screen.getByPlaceholderText(/Buscar paciente/), { target: { value: 'Ana' } });
    fireEvent.click(await screen.findByText(title, {}, { timeout: 3000 }));
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe(url));
  });
  it('página e ação rápida', async () => {
    setup();
    fireEvent.click(screen.getByText('Estoque'));
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/clinic/estoque'));
    fireEvent.click(screen.getByText('abrir'));
    fireEvent.click(screen.getByText('Novo agendamento'));
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/clinic/appointments?openNew=1'));
  });
});
