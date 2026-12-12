import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { CalendarDays, FileText, Search, UserPlus, UserRound, KanbanSquare, CornerDownLeft, CalendarPlus, UserRoundPlus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export type SearchPage = { to: string; label: string; icon: LucideIcon };
type Hit = { kind: string; id: string; title: string; subtitle: string; url: string };

const KIND_LABEL: Record<string, { label: string; icon: LucideIcon }> = {
  patient: { label: 'Pacientes', icon: UserRound },
  lead: { label: 'Contatos', icon: KanbanSquare },
  appointment: { label: 'Agendamentos de hoje e amanhã', icon: CalendarDays },
};

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

const itemClass = 'flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm text-foreground aria-selected:bg-secondary';
const groupClass = '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground';

/**
 * Busca global (⌘K / Ctrl+K). Pacientes, leads (conforme o perfil), agendamentos
 * de hoje e amanhã, páginas do menu e ações rápidas. Nada é guardado no navegador.
 */
export default function GlobalSearch({ pages, canCreate, trigger, hotkey = false }: {
  hotkey?: boolean;
  pages: SearchPage[];
  canCreate: { appointment: boolean; patient: boolean; proposal: boolean; lead?: boolean };
  trigger: (open: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const term = useDebounced(q.trim(), 250);
  const navigate = useNavigate();

  useEffect(() => {
    if (!hotkey) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hotkey]);
  useEffect(() => { if (!open) setQ(''); }, [open]);

  const { data: hits = [], isFetching, isError } = useQuery({
    queryKey: ['global-search', term],
    enabled: open && term.length >= 2,
    staleTime: 30_000,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('global_search', { p_query: term, p_limit: 6 });
      if (error) throw error;
      return (data ?? []) as Hit[];
    },
  });

  const grouped = useMemo(() => {
    const m = new Map<string, Hit[]>();
    for (const h of hits) m.set(h.kind, [...(m.get(h.kind) ?? []), h]);
    return m;
  }, [hits]);

  const actions = [
    canCreate.appointment && { to: '/clinic/appointments?openNew=1', label: 'Novo agendamento', icon: CalendarPlus },
    canCreate.patient && { to: '/clinic/patients?openNew=1', label: 'Novo paciente', icon: UserPlus },
    canCreate.proposal && { to: '/clinic/proposals?openNew=1', label: 'Nova proposta', icon: FileText },
    canCreate.lead && { to: '/clinic/crm?openNew=1', label: 'Novo contato', icon: UserRoundPlus },
  ].filter(Boolean) as SearchPage[];

  const go = (to: string) => { setOpen(false); navigate(to); };

  return (
    <>
      {trigger(() => setOpen(true))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogTitle className="sr-only">Buscar</DialogTitle>
          <Command shouldFilter={false} label="Busca global">
            <div className="flex items-center gap-2 border-b px-3">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <Command.Input
                value={q}
                onValueChange={setQ}
                placeholder="Buscar paciente, contato, página…"
                className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <Command.List className="max-h-[60vh] overflow-y-auto p-2">
              {term.length >= 2 && !isFetching && !isError && hits.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nada encontrado para “{term}”.</p>
              )}
              {isError && <p className="px-3 py-6 text-center text-sm text-destructive">Não foi possível buscar. Tente de novo.</p>}
              {[...grouped.entries()].map(([kind, list]) => {
                const meta = KIND_LABEL[kind] ?? { label: kind, icon: Search };
                return (
                  <Command.Group key={kind} heading={meta.label} className={groupClass}>
                    {list.map((h) => (
                      <Command.Item key={`${kind}-${h.id}`} value={`${kind}-${h.id}`} onSelect={() => go(h.url)} className={itemClass}>
                        <meta.icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{h.title}</span>
                        {h.subtitle && <span className="shrink-0 text-xs text-muted-foreground">{h.subtitle}</span>}
                      </Command.Item>
                    ))}
                  </Command.Group>
                );
              })}
              <PageGroup heading="Ações rápidas" items={actions} q={q} onGo={go} />
              <PageGroup heading="Ir para" items={pages} q={q} onGo={go} />
            </Command.List>
            <div className="hidden items-center gap-1 border-t px-3 py-2 text-[11px] text-muted-foreground sm:flex">
              <CornerDownLeft className="h-3 w-3" aria-hidden="true" /> abrir · Esc fecha · Ctrl+K ou ⌘K abre de qualquer tela
            </div>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}

function PageGroup({ heading, items, q, onGo }: { heading: string; items: SearchPage[]; q: string; onGo: (to: string) => void }) {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const f = norm(q.trim());
  const list = f ? items.filter((p) => norm(p.label).includes(f)) : items;
  if (!list.length) return null;
  return (
    <Command.Group heading={heading} className={cn(groupClass)}>
      {list.map((p) => (
        <Command.Item key={p.to} value={`page-${p.to}`} onSelect={() => onGo(p.to)} className={itemClass}>
          <p.icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{p.label}</span>
        </Command.Item>
      ))}
    </Command.Group>
  );
}
