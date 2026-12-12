import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useUserRole } from '@/hooks/useUserRole';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageState } from '@/components/ui/page-state';
import { sinceText } from '@/lib/ux/whatsNew';

type Row = {
  id: string;
  start_time: string;
  patients: { full_name: string | null } | null;
  leads: { full_name: string | null } | null;
  treatments: { name: string | null } | null;
};

/** Só os agendamentos que outras pessoas criaram desde a última olhada. Clicar leva ao dia. */
export function NewAppointmentsDialog({ since, onClose, onPick }: { since: string | null; onClose: () => void; onPick: (date: Date) => void }) {
  const { user } = useAuth();
  const { clinicId } = useUserRole();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['agenda-novos', clinicId, since],
    enabled: !!since && !!clinicId,
    queryFn: async () => {
      let q = supabase
        .from('appointments')
        .select('id, start_time, patients(full_name), leads!appointments_lead_id_fkey(full_name), treatments(name)')
        .eq('clinic_id', clinicId!)
        .gt('created_at', since!)
        .neq('status', 'cancelled')
        .order('start_time')
        .limit(100);
      if (user?.id) q = q.or(`created_by.is.null,created_by.neq.${user.id}`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });

  return (
    <Dialog open={!!since} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Agendamentos novos</DialogTitle>
          {since && <DialogDescription>Criados por outras pessoas {sinceText(since)}.</DialogDescription>}
        </DialogHeader>
        {isLoading ? <PageState kind="loading" rows={3} />
          : isError ? <PageState kind="error" onRetry={() => void refetch()} />
          : !data?.length ? <PageState kind="empty" title="Nenhum agendamento novo" />
          : (
            <ul className="max-h-80 divide-y overflow-y-auto">
              {data.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onPick(parseISO(a.start_time))} className="flex w-full items-center justify-between gap-3 px-1 py-2 text-left text-sm hover:bg-muted">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{a.patients?.full_name || a.leads?.full_name || 'Sem nome'}</span>
                      {a.treatments?.name && <span className="block truncate text-xs text-muted-foreground">{a.treatments.name}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{format(parseISO(a.start_time), 'dd/MM/yyyy HH:mm')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </DialogContent>
    </Dialog>
  );
}
