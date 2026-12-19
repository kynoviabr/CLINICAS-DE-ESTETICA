import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

// Saldo de sessões por paciente e tratamento, calculado no banco (função session_balances).
export interface SessionBalanceRow {
  patient_id: string;
  treatment_id: string | null;
  treatment_name: string;
  contracted: number;
  performed: number;
  balance: number;
  last_performed_at: string | null;
}

export function useSessionBalances(clinicId: string | null | undefined) {
  return useQuery({
    queryKey: ['session-balances', clinicId],
    enabled: !!clinicId,
    queryFn: async (): Promise<SessionBalanceRow[]> => {
      const { data, error } = await supabase.rpc('session_balances', { p_clinic_id: clinicId! });
      if (error) throw error;
      return (data || []) as SessionBalanceRow[];
    },
  });
}
