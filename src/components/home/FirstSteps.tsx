import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Rocket, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useUserRole } from '@/hooks/useUserRole';
import { Card, CardContent } from '@/components/ui/card';
import { firstStepTitle, pendingSteps, type FirstStepsData, FIRST_STEP_TEXT } from '@/lib/setup/firstSteps';

/**
 * Primeiros passos de uso no Meu dia. Some quando tudo está feito ou quando a pessoa esconde
 * (preferência de tela, guardada no navegador por pessoa; sem dado de paciente).
 */
export function FirstSteps() {
  const { user } = useAuth();
  const { clinicId } = useUserRole();
  const key = `klinova.primeiros-passos.oculto.${user?.id ?? ''}`;
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(key) === '1'; } catch { return false; } });
  const { data } = useQuery({
    queryKey: ['onboarding-steps', clinicId],
    enabled: !!clinicId && !hidden,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('onboarding_steps');
      if (error) throw error;
      return data as unknown as FirstStepsData | null;
    },
  });
  const pending = pendingSteps(data);
  if (hidden || !data || pending.length === 0) return null;
  const total = data.steps.length;

  const hide = () => {
    setHidden(true);
    try { localStorage.setItem(key, '1'); } catch { /* sem armazenamento: some só nesta tela */ }
  };

  return (
    <Card className="border-primary/30 shadow-card">
      <CardContent className="space-y-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Rocket className="h-4 w-4" /></span>
            <div>
              <h2 className="text-base font-semibold">Primeiros passos</h2>
              <p className="text-sm text-muted-foreground">{total - pending.length} de {total} feitos.</p>
            </div>
          </div>
          <button type="button" onClick={hide} aria-label="Esconder primeiros passos" title="Esconder"
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul className="divide-y rounded-lg border">
          {pending.map((s) => (
            <li key={s.key}>
              <Link to={FIRST_STEP_TEXT[s.key].href} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-muted/60">
                <span>{firstStepTitle(s)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
