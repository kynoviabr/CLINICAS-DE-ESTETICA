import { useEffect, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useUserRole } from '@/hooks/useUserRole';
import { channelStatus, pollInterval, REALTIME_INVALIDATES, type RealtimeStatus } from '@/lib/ux/realtime';

// Status do canal, compartilhado por todas as telas.
let status: RealtimeStatus = 'connecting';
const listeners = new Set<() => void>();
function setStatus(next: RealtimeStatus) {
  if (next === status) return;
  status = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/**
 * Um canal só por clínica para a sessão inteira (montado uma vez no layout).
 * Quando um agendamento ou contato muda, renova as consultas das telas abertas.
 * A RLS decide o que chega: a profissional só recebe os próprios agendamentos.
 */
export function useClinicRealtime() {
  const qc = useQueryClient();
  const { clinicId } = useUserRole();

  useEffect(() => {
    if (!clinicId) return;
    setStatus('connecting');
    // Nome único: dois canais com o mesmo nome derrubam o app (PR 168).
    let channel = supabase.channel(`clinica-${clinicId}-${crypto.randomUUID()}`);
    (Object.keys(REALTIME_INVALIDATES) as Array<keyof typeof REALTIME_INVALIDATES>).forEach((table) => {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `clinic_id=eq.${clinicId}` }, () => {
        REALTIME_INVALIDATES[table].forEach((key) => void qc.invalidateQueries({ queryKey: [key] }));
      });
    });
    channel.subscribe((s) => setStatus(channelStatus(s)));
    return () => {
      setStatus('down');
      void supabase.removeChannel(channel);
    };
  }, [clinicId, qc]);
}

/** Intervalo de consulta para as telas: 60 s só quando o canal não está no ar. */
export function useRealtimePoll(): number | false {
  const s = useSyncExternalStore(subscribe, () => status, () => 'connecting' as RealtimeStatus);
  return pollInterval(s);
}
