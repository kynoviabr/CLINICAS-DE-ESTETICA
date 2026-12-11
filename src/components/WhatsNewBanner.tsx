import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useSeenOnOpen } from '@/hooks/useWhatsNew';
import { whatsNewText, type WhatsNewArea } from '@/lib/ux/whatsNew';

/** Faixa no topo da tela: o que entrou desde a última vez que a pessoa abriu a área. */
export function WhatsNewBanner({ area }: { area: WhatsNewArea }) {
  const snapshot = useSeenOnOpen(area);
  const [closed, setClosed] = useState(false);
  const text = whatsNewText(area, snapshot);
  if (!text || closed) return null;
  return (
    <div role="status" className="mb-4 flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm">
      <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="flex-1">{text}</span>
      <button type="button" onClick={() => setClosed(true)} className="rounded p-1 text-muted-foreground hover:bg-background/60 hover:text-foreground" aria-label="Fechar aviso de novidades">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
