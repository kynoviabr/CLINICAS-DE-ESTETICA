import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useUserRole } from '@/hooks/useUserRole';
import type { WhatsNew, WhatsNewArea, WhatsNewItem } from '@/lib/ux/whatsNew';
import { useRealtimePoll } from '@/hooks/useClinicRealtime';

const STAFF = ['admin', 'receptionist', 'professional', 'sales'];

/** Contagem de novidades por área. Atualiza na hora pelo canal da clínica; sem canal, a cada 60 s. */
export function useWhatsNew() {
  const { clinicId, role } = useUserRole();
  const poll = useRealtimePoll();
  return useQuery({
    queryKey: ['whats-new', clinicId],
    enabled: !!clinicId && !!role && STAFF.includes(role),
    refetchInterval: poll,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<WhatsNew> => {
      const { data, error } = await supabase.rpc('whats_new');
      if (error) throw error;
      return (data ?? {}) as WhatsNew;
    },
  });
}

/**
 * Ao abrir a tela: guarda o que era novo (para a faixa) e marca a área como vista.
 * Devolve o retrato tirado na abertura; null enquanto carrega ou sem acesso.
 */
export function useSeenOnOpen(area: WhatsNewArea) {
  const qc = useQueryClient();
  const { clinicId } = useUserRole();
  const { data, isSuccess } = useWhatsNew();
  const [snapshot, setSnapshot] = useState<WhatsNewItem | null | undefined>(undefined);

  useEffect(() => {
    if (!isSuccess || snapshot !== undefined) return;
    const item = data?.[area] ?? null;
    setSnapshot(item);
    if (!item) return; // sem acesso a esta área
    void supabase.rpc('mark_seen', { p_area: area }).then(({ error }) => {
      if (!error) void qc.invalidateQueries({ queryKey: ['whats-new', clinicId] });
    });
  }, [isSuccess, data, area, snapshot, qc, clinicId]);

  return snapshot ?? null;
}
