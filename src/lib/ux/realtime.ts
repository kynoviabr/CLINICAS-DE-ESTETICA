// Tempo real (spec UX Fase 3 §2): um canal por clínica. Se o canal cair, as telas voltam a
// consultar o banco a cada 60 s, sem aviso para a pessoa.
export type RealtimeStatus = 'connecting' | 'live' | 'down';

export const FALLBACK_POLL_MS = 60_000;

/** Intervalo de consulta de uma tela: nenhum com o canal no ar; 60 s quando ele caiu ou ainda conecta. */
export function pollInterval(status: RealtimeStatus): number | false {
  return status === 'live' ? false : FALLBACK_POLL_MS;
}

/** Status do canal do Supabase → o nosso. */
export function channelStatus(s: string): RealtimeStatus {
  if (s === 'SUBSCRIBED') return 'live';
  if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') return 'down';
  return 'connecting';
}

/** Que consultas cada tabela renova quando muda. */
export const REALTIME_INVALIDATES: Record<'appointments' | 'leads', string[]> = {
  appointments: ['appointments', 'whats-new', 'agenda-novos'],
  leads: ['crm-leads', 'whats-new'],
};
