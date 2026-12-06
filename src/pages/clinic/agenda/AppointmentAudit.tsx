import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { describeAuthor, describeChanges, type AppointmentAuditData } from '@/lib/appointments/audit';

/** Quem marcou + histórico de edições (recolhido). */
export function AppointmentAudit({ appointmentId }: { appointmentId: string }) {
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['appointment-audit', appointmentId],
    queryFn: async () => {
      const { data: res, error } = await supabase.rpc('appointment_audit', { p_appointment_id: appointmentId });
      if (error) throw error;
      return res as unknown as AppointmentAuditData;
    },
  });

  if (isLoading) return <p className="text-xs text-muted-foreground">Carregando origem...</p>;
  if (isError || !data) return null;

  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <p>{describeAuthor(data)}</p>
      {data.changes.length > 0 && (
        <div>
          <button type="button" className="inline-flex items-center gap-1 font-medium text-foreground hover:underline" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Histórico ({data.changes.length})
          </button>
          {open && (
            <ul className="mt-1 space-y-1 border-l pl-3">
              {data.changes.map((c, i) => (
                <li key={i}>
                  <span className="text-foreground">{format(new Date(c.at), 'dd/MM/yyyy HH:mm')} · {c.by ?? 'Origem não registrada'}</span>
                  <ul>{describeChanges(c.changes).map((line) => <li key={line}>{line}</li>)}</ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
