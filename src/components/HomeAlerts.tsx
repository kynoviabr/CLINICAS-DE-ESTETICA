import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useUserRole } from '@/hooks/useUserRole';
import { alertText, sortAlerts, type ClinicAlert } from '@/lib/ux/alerts';

/** Os mesmos avisos do sino, em cartões no topo da tela inicial. Usa o mesmo cache do sino. */
export function HomeAlerts() {
  const { clinicId, role } = useUserRole();
  const { data: alerts = [] } = useQuery({
    queryKey: ['clinic-alerts', clinicId],
    enabled: !!clinicId && !!role && role !== 'patient',
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('clinic_alerts');
      if (error) throw error;
      return sortAlerts((data ?? []) as ClinicAlert[]);
    },
  });
  if (!alerts.length) return null;
  return (
    <section aria-label="Avisos" className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {alerts.map((a) => (
        <Link
          key={a.code}
          to={a.url}
          className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-warning/15"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span className="flex-1">{alertText(a)}</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </Link>
      ))}
    </section>
  );
}
