import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Aviso de erro para qualquer tela da clínica: se alguma consulta falhar,
 * mostra "Não foi possível carregar" com "Tentar de novo" (refaz só as que falharam).
 */
export default function QueryErrorNotice() {
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const [failed, setFailed] = useState(0);

  useEffect(() => {
    const count = () => qc.getQueryCache().findAll({ predicate: (q) => q.state.status === 'error' && q.getObserversCount() > 0 }).length;
    setFailed(count());
    return qc.getQueryCache().subscribe(() => setFailed(count()));
  }, [qc, pathname]);

  if (!failed) return null;
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
      <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
      <span className="flex-1 text-foreground">Não foi possível carregar parte desta tela. Verifique a internet e tente de novo.</span>
      <Button size="sm" variant="outline" onClick={() => qc.refetchQueries({ predicate: (q) => q.state.status === 'error' })}>
        Tentar de novo
      </Button>
    </div>
  );
}
