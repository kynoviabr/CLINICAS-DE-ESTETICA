import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type Props =
  | { kind: 'loading'; rows?: number; className?: string }
  | { kind: 'empty'; title: string; description?: string; action?: ReactNode; className?: string }
  | { kind: 'error'; onRetry?: () => void; description?: string; className?: string }
  | { kind: 'forbidden'; className?: string };

/** Estados padrão de tela (spec UX Fase 1 §1): carregando, vazio, erro e sem permissão. */
export function PageState(props: Props) {
  if (props.kind === 'loading') {
    return (
      <div role="status" aria-label="Carregando" className={cn('space-y-3 p-4', props.className)}>
        {Array.from({ length: props.rows ?? 4 }).map((_, i) => (
          <Skeleton key={i} className={cn('h-10 w-full', i === 0 && 'w-2/3')} />
        ))}
      </div>
    );
  }
  const box = 'flex flex-col items-center justify-center gap-2 px-4 py-10 text-center';
  if (props.kind === 'empty') {
    return (
      <div className={cn(box, props.className)}>
        <Inbox className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">{props.title}</p>
        {props.description && <p className="max-w-sm text-sm text-muted-foreground">{props.description}</p>}
        {props.action && <div className="pt-2">{props.action}</div>}
      </div>
    );
  }
  if (props.kind === 'error') {
    return (
      <div role="alert" className={cn(box, props.className)}>
        <AlertTriangle className="h-8 w-8 text-destructive" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">Não foi possível carregar.</p>
        <p className="max-w-sm text-sm text-muted-foreground">{props.description ?? 'Verifique a internet e tente de novo.'}</p>
        {props.onRetry && <Button size="sm" variant="outline" className="mt-2" onClick={props.onRetry}>Tentar de novo</Button>}
      </div>
    );
  }
  return (
    <div className={cn(box, props.className)}>
      <Lock className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm font-medium text-foreground">Você não tem acesso a esta área.</p>
      <Link to="/clinic/meu-dia" className="text-sm font-medium text-primary hover:underline">Ir para Meu dia</Link>
    </div>
  );
}
