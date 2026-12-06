import { format } from 'date-fns';

export type AppointmentChangeSet = {
  treatment?: [string | null, string | null];
  type?: [string | null, string | null];
  duration?: [number | null, number | null];
  notes?: [string | null, string | null];
};

export type AppointmentAuditData = {
  created_at: string | null;
  created_via: 'equipe' | 'paciente' | 'integracao' | null;
  created_by_name: string | null;
  changes: { at: string; by: string | null; changes: AppointmentChangeSet }[];
};

const TYPE_LABELS: Record<string, string> = { evaluation: 'Avaliação', session: 'Sessão', single_session: 'Avulsa' };
const typeLabel = (v: string | null) => (v ? TYPE_LABELS[v] ?? v : '—');

/** Linha "Marcado por ..." do modal. */
export function describeAuthor(a: Pick<AppointmentAuditData, 'created_at' | 'created_via' | 'created_by_name'>): string {
  const when = a.created_at ? ` em ${format(new Date(a.created_at), 'dd/MM/yyyy HH:mm')}` : '';
  if (a.created_via === 'paciente') return `Marcado pela paciente (agendamento online)${when}`;
  if (a.created_via === 'integracao') return `Marcado por integração${when}`;
  if (a.created_by_name) return `Marcado por ${a.created_by_name}${when}`;
  return 'Origem não registrada';
}

/** Uma frase por campo alterado. */
export function describeChanges(c: AppointmentChangeSet): string[] {
  const out: string[] = [];
  if (c.treatment) out.push(`Tratamento: ${c.treatment[0] ?? '—'} → ${c.treatment[1] ?? '—'}`);
  if (c.type) out.push(`Tipo: ${typeLabel(c.type[0])} → ${typeLabel(c.type[1])}`);
  if (c.duration) out.push(`Duração: ${c.duration[0] ?? '—'} min → ${c.duration[1] ?? '—'} min`);
  if (c.notes) out.push(c.notes[1] ? 'Observação alterada' : 'Observação removida');
  return out;
}
