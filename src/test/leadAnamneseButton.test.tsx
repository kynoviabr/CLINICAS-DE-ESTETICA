import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));
vi.mock('@/components/anamnese/SendAnamneseLink', () => ({
  SendAnamneseLink: ({ patientId, autoOpen }: { patientId: string; autoOpen?: boolean }) => <div>anamnese:{patientId}:{autoOpen ? 'aberta' : 'fechada'}</div>,
}));

import { LeadAnamneseButton } from '@/components/anamnese/LeadAnamneseButton';

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('Enviar Anamnese para lead', () => {
  it('sem cadastro preenchido também envia (sem trava)', () => {
    wrap(<LeadAnamneseButton leadId="l1" patientId={null} signupCompletedAt={null} />);
    expect(screen.getByRole('button', { name: /Enviar Anamnese/ })).toBeEnabled();
  });

  it('sem lead nem paciente: desativado', () => {
    wrap(<LeadAnamneseButton leadId={null} patientId={null} />);
    expect(screen.getByRole('button', { name: /Enviar Anamnese/ })).toBeDisabled();
  });

  it('com cadastro preenchido: vira paciente no clique e já abre a anamnese', async () => {
    rpc.mockResolvedValueOnce({ data: { patient_id: 'p1', created: true }, error: null });
    const onPatient = vi.fn();
    wrap(<LeadAnamneseButton leadId="l1" patientId={null} signupCompletedAt="2026-11-28T02:43:00Z" onPatient={onPatient} />);
    fireEvent.click(screen.getByRole('button', { name: /Enviar Anamnese/ }));
    await waitFor(() => expect(screen.getByText('anamnese:p1:aberta')).toBeInTheDocument());
    expect(rpc).toHaveBeenCalledWith('lead_ensure_patient', { p_lead_id: 'l1' });
    expect(onPatient).toHaveBeenCalledWith('p1');
  });

  it('já paciente: usa o envio normal', () => {
    wrap(<LeadAnamneseButton leadId="l1" patientId="p9" />);
    expect(screen.getByText('anamnese:p9:fechada')).toBeInTheDocument();
  });
});
