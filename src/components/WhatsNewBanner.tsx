import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useSeenOnOpen } from '@/hooks/useWhatsNew';
import { whatsNewText, type WhatsNewArea } from '@/lib/ux/whatsNew';

/**
 * Faixa no topo da tela: o que entrou desde a última vez que a pessoa abriu a área.
 * Com onView, mostra o link "Ver", que recebe a hora da última olhada.
 */
export function WhatsNewBanner({ area, onView }: { area: WhatsNewArea; onView?: (since: string) => void }) {
  const snapshot = useSeenOnOpen(area);
  const [closed, setClosed] = useState(false);
  const text = whatsNewText(area, snapshot);
  if (!text || closed || !snapshot) return null;
  return (
    <div role="status" className="mb-4 flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm">
      <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="flex-1">{text}</span>
      {onView && (
        <button type="button" onClick={() => onView(snapshot.since)} className="rounded px-2 py-1 font-medium text-primary underline-offset-2 hover:underline">
          Ver
        </button>
      )}
      <button type="button" onClick={() => setClosed(true)} className="rounded p-1 text-muted-foreground hover:bg-background/60 hover:text-foreground" aria-label="Fechar aviso de novidades">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
