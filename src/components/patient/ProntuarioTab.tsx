import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertTriangle, MessageCircle, HeartHandshake, Camera, ClipboardList, FileText, Plus, Search, Trash2, PackageSearch, EyeOff, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SendAnamneseLink } from '@/components/anamnese/SendAnamneseLink';
import { AttendanceDialog } from '@/components/attendance/AttendanceDialog';
import { needsAttendance } from '@/lib/attendance/attendance';
import { AftercareDialog } from '@/components/aftercare/AftercareDialog';
import { withSignedUrls } from '@/lib/photos/sign';
import { maskQuantity, parseQuantity, quantityToText,
  CHART_KINDS, UNITS, chartError, cleanProcedures, expiredMessage, expiryExpired, expiryValid, maskExpiry, procedureLine,
  type ChartData, type ChartItem, type ChartProcedure,
} from '@/lib/chart/chart';

type Props = {
  patientId: string;
  clinicId: string;
  clinicName?: string;
  isAdmin: boolean;
  /** Recepção: só o alerta. */
  alertOnly: boolean;
  onOpenTab: (tab: string) => void;
};

const fmt = (iso: string, withTime = true) => format(new Date(iso), withTime ? 'dd/MM/yyyy HH:mm' : 'dd/MM/yyyy');
const emptyProc = (): ChartProcedure => ({ product: '', brand: '', lot: '', expiry: '', quantity: null, unit: 'U', area: '' });

export default function ProntuarioTab({ patientId, clinicId, clinicName, isAdmin, alertOnly, onOpenTab }: Props) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [older, setOlder] = useState<ChartItem[]>([]);
  const [hasMoreOlder, setHasMoreOlder] = useState<boolean | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const chartKey = ['patient-chart', patientId, kind, appliedSearch];
  const { data: chart, isLoading, isError } = useQuery({
    queryKey: chartKey,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('patient_chart', { p_patient_id: patientId, p_kind: kind, p_search: appliedSearch || null });
      if (error) throw error;
      return data as unknown as ChartData;
    },
  });
  useEffect(() => { setOlder([]); setHasMoreOlder(null); }, [kind, appliedSearch, chart]);

  const items = useMemo(() => [...(chart?.items ?? []), ...older], [chart, older]);
  const hasMore = hasMoreOlder ?? chart?.has_more ?? false;

  const loadMore = async () => {
    const last = items[items.length - 1];
    if (!last) return;
    setLoadingMore(true);
    const { data, error } = await supabase.rpc('patient_chart', { p_patient_id: patientId, p_kind: kind, p_search: appliedSearch || null, p_before: last.at });
    setLoadingMore(false);
    if (error) { toast.error('Não foi possível carregar mais.'); return; }
    const page = data as unknown as ChartData;
    setOlder((o) => [...o, ...page.items]);
    setHasMoreOlder(page.has_more);
  };

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['patient-chart', patientId] });

  // Correção / ocultar
  const [correcting, setCorrecting] = useState<Extract<ChartItem, { kind: 'note' }> | null>(null);
  const [hiding, setHiding] = useState<string | null>(null);
  const [hideReason, setHideReason] = useState('');
  const hideNote = async () => {
    if (!hiding) return;
    const { error } = await supabase.rpc('clinical_note_hide', { p_note_id: hiding, p_reason: hideReason });
    if (error) { toast.error(chartError(error.message)); return; }
    toast.success('Anotação ocultada. Ela continua guardada no registro.');
    setHiding(null); setHideReason(''); refresh();
  };

  const [lotOpen, setLotOpen] = useState(false);

  // Pós-sessão: atendimento de hoje ainda aberto → "Concluir e enviar cuidados".
  const [aftercareFor, setAftercareFor] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [closing, setClosing] = useState<{ appointmentId: string } | null>(null);
  const { data: openToday } = useQuery({
    queryKey: ['chart-open-today', patientId],
    queryFn: async () => {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date(start); end.setDate(end.getDate() + 1);
      const { data } = await supabase.from('appointments').select('id, start_time, patient_id, treatment_id, appointment_type, treatments(name)')
        .eq('patient_id', patientId).in('status', ['scheduled', 'confirmed', 'in_progress'])
        .gte('start_time', start.toISOString()).lt('start_time', end.toISOString()).order('start_time').limit(1).maybeSingle();
      return (data ?? null) as unknown as { id: string; start_time: string; patient_id: string; treatment_id: string | null; appointment_type: string | null; treatments: { name: string } | null } | null;
    },
  });
  const finishAndSend = async () => {
    if (!openToday) return;
    if (needsAttendance(openToday)) { setClosing({ appointmentId: openToday.id }); return; }
    setFinishing(true);
    const { error } = await supabase.from('appointments').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', openToday.id);
    setFinishing(false);
    if (error) { toast.error('Não foi possível concluir o atendimento.'); return; }
    queryClient.invalidateQueries({ queryKey: ['chart-open-today', patientId] });
    queryClient.invalidateQueries({ queryKey: ['appointments'] });
    setAftercareFor(openToday.id);
  };

  return (
    <div className="space-y-4">
      <AlertCard chart={chart} isLoading={isLoading} isError={isError} patientId={patientId} clinicName={clinicName}
        onOpenAnamnese={() => onOpenTab('anamnese')} onOpenAccess={isAdmin ? () => onOpenTab('access-log') : undefined} />

      {openToday && (
        <Card>
          <CardContent className="p-4 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
            <p className="text-sm">Atendimento de hoje {format(new Date(openToday.start_time), 'HH:mm')}{openToday.treatments?.name ? ` · ${openToday.treatments.name}` : ''}</p>
            <Button onClick={finishAndSend} disabled={finishing}><MessageCircle className="w-4 h-4 mr-1" />{finishing ? 'Concluindo…' : 'Fechar e enviar cuidados'}</Button>
          </CardContent>
        </Card>
      )}

      {!alertOnly && chart?.full && (
        <>
          <NoteComposer patientId={patientId} clinicId={clinicId} correcting={correcting}
            onCancelCorrection={() => setCorrecting(null)} onSaved={() => { setCorrecting(null); refresh(); }} />

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenTab('photos')}><Camera className="w-4 h-4 mr-1" />Todas as fotos</Button>
            <Button variant="outline" size="sm" onClick={() => onOpenTab('anamnese')}><FileText className="w-4 h-4 mr-1" />Anamneses</Button>
            <Button variant="outline" size="sm" onClick={() => onOpenTab('photos')}><Camera className="w-4 h-4 mr-1" />Antes e depois</Button>
            <Button variant="outline" size="sm" onClick={() => onOpenTab('sessions')}><ClipboardList className="w-4 h-4 mr-1" />Nova sessão</Button>
            <Button variant="outline" size="sm" onClick={() => setLotOpen(true)}><PackageSearch className="w-4 h-4 mr-1" />Quem recebeu o lote?</Button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
            <h3 className="font-semibold">Linha do tempo</h3>
            <div className="flex gap-2">
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger className="w-36" aria-label="Filtrar linha do tempo"><SelectValue /></SelectTrigger>
                <SelectContent>{CHART_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
              <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); setAppliedSearch(search.trim()); if (search.trim()) setKind('notes'); }}>
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar nas anotações" className="w-44" aria-label="Buscar nas anotações" />
                <Button type="submit" variant="outline" size="icon" aria-label="Buscar"><Search className="w-4 h-4" /></Button>
              </form>
            </div>
          </div>

          {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p>
            : items.length === 0 ? <p className="text-sm text-muted-foreground py-6 text-center">{appliedSearch ? 'Nada encontrado.' : 'Nada registrado ainda. Escreva a primeira anotação acima.'}</p>
            : (
              <ol className="space-y-3">
                {items.map((it) => (
                  <TimelineItem key={`${it.kind}-${it.id ?? (it.kind === 'photos' ? it.day : it.at)}`} item={it} isAdmin={isAdmin}
                    onCorrect={(n) => { setCorrecting(n); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    onHide={(id) => setHiding(id)} onOpenTab={onOpenTab} />
                ))}
              </ol>
            )}
          {hasMore && (
            <Button variant="outline" className="w-full" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Carregando…' : 'Ver mais'}</Button>
          )}
        </>
      )}

      <Dialog open={!!hiding} onOpenChange={(o) => { if (!o) { setHiding(null); setHideReason(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ocultar anotação</DialogTitle>
            <DialogDescription>Use só em engano grave (ex.: paciente errada). A anotação não é apagada: fica guardada com o motivo no registro.</DialogDescription>
          </DialogHeader>
          <Label htmlFor="hide-reason">Motivo</Label>
          <Input id="hide-reason" value={hideReason} onChange={(e) => setHideReason(e.target.value)} maxLength={300} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setHiding(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={hideNote} disabled={hideReason.trim().length < 3}>Ocultar</Button>
          </div>
        </DialogContent>
      </Dialog>

      <LotSearchDialog open={lotOpen} onOpenChange={setLotOpen} />
      <AttendanceDialog target={closing} clinicId={clinicId} onClose={() => setClosing(null)}
        onDone={() => { if (closing) setAftercareFor(closing.appointmentId); }} />
      <AftercareDialog appointmentId={aftercareFor} clinicId={clinicId} onClose={() => setAftercareFor(null)} />
    </div>
  );
}

function AlertCard({ chart, isLoading, isError, patientId, clinicName, onOpenAnamnese, onOpenAccess }: {
  chart?: ChartData; isLoading: boolean; isError: boolean; patientId: string; clinicName?: string; onOpenAnamnese: () => void;
  /** Só admin: abre a aba "Acessos" desta paciente. */
  onOpenAccess?: () => void;
}) {
  if (isLoading) return <Card><CardContent className="p-4 text-sm text-muted-foreground">Carregando prontuário…</CardContent></Card>;
  if (isError || !chart) return <Card><CardContent className="p-4 text-sm text-destructive">Não foi possível abrir o prontuário.</CardContent></Card>;
  const a = chart.alert;
  if (a.status === 'missing') {
    return (
      <Card className="border-warning/50 bg-warning/5">
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <p className="text-sm font-medium flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-warning" />Anamnese pendente</p>
          <SendAnamneseLink patientId={patientId} clinicName={clinicName} size="sm" />
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className={a.items.length ? 'border-destructive/50 bg-destructive/5' : ''}>
      <CardContent className="p-4 space-y-2">
        {a.items.length ? (
          <ul className="flex flex-wrap gap-2">
            {a.items.map((t) => (
              <li key={t}><Badge variant="destructive" className="text-sm font-normal"><AlertTriangle className="w-3.5 h-3.5 mr-1" />{t}</Badge></li>
            ))}
          </ul>
        ) : <p className="text-sm">Sem alertas na última anamnese.</p>}
        <p className="text-xs text-muted-foreground">
          {a.status === 'old' ? `Anamnese de ${fmt(a.filled_at, false)} — pedir atualização?` : `Última anamnese: ${fmt(a.filled_at, false)}`}
          {' · '}<button type="button" className="underline" onClick={onOpenAnamnese}>Ver completa</button>
          {onOpenAccess && <>{' · '}<button type="button" className="underline" onClick={onOpenAccess}>Quem acessou</button></>}
        </p>
      </CardContent>
    </Card>
  );
}

type CostItem = { id: string; name: string; brand: string | null; unit: string | null };
type Lot = { cost_item_id: string | null; product_key: string; lot: string; expiry: string | null; brand: string | null; last_used_at: string };

function NoteComposer({ patientId, clinicId, correcting, onCancelCorrection, onSaved }: {
  patientId: string; clinicId: string; correcting: Extract<ChartItem, { kind: 'note' }> | null; onCancelCorrection: () => void; onSaved: () => void;
}) {
  const [body, setBody] = useState('');
  const [procs, setProcs] = useState<ChartProcedure[]>([]);
  const [appointmentId, setAppointmentId] = useState<string>('none');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (correcting) { setBody(correcting.body ?? ''); setProcs(correcting.procedures.map((p) => ({ ...emptyProc(), ...p }))); }
  }, [correcting]);

  const { data: costItems = [] } = useQuery({
    queryKey: ['chart-cost-items', clinicId],
    queryFn: async () => {
      const { data } = await supabase.from('cost_items').select('id, name, brand, unit').eq('clinic_id', clinicId).eq('status', 'active').order('name');
      return (data ?? []) as CostItem[];
    },
  });
  const { data: lots = [] } = useQuery({
    queryKey: ['chart-lots', clinicId],
    queryFn: async () => {
      const { data } = await supabase.from('product_lots').select('cost_item_id, product_key, lot, expiry, brand, last_used_at').eq('clinic_id', clinicId).order('last_used_at', { ascending: false });
      return (data ?? []) as Lot[];
    },
  });
  const { data: todayAppointments = [] } = useQuery({
    queryKey: ['chart-today-appointments', patientId],
    queryFn: async () => {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date(start); end.setDate(end.getDate() + 1);
      const { data } = await supabase.from('appointments').select('id, start_time, treatment_id, treatments(name)')
        .eq('patient_id', patientId).gte('start_time', start.toISOString()).lt('start_time', end.toISOString()).order('start_time');
      return (data ?? []) as unknown as { id: string; start_time: string; treatment_id: string | null; treatments: { name: string } | null }[];
    },
  });
  useEffect(() => { if (todayAppointments.length && appointmentId === 'none' && !correcting) setAppointmentId(todayAppointments[0].id); }, [todayAppointments]); // eslint-disable-line react-hooks/exhaustive-deps

  const lotsFor = (p: ChartProcedure) => {
    const key = p.cost_item_id || p.product.trim().toLowerCase();
    return lots.filter((l) => (l.cost_item_id ?? l.product_key) === key && !expiryExpired(l.expiry));
  };

  const pickProduct = (i: number, costItemId: string) => {
    const ci = costItems.find((c) => c.id === costItemId);
    if (!ci) return;
    const last = lots.find((l) => l.cost_item_id === ci.id);
    setProcs((ps) => ps.map((p, j) => j !== i ? p : {
      ...p, product: ci.name, cost_item_id: ci.id, brand: ci.brand ?? last?.brand ?? '', lot: last?.lot ?? '', expiry: last?.expiry ?? '',
    }));
  };

  // Ao ligar à sessão, sugere os insumos do tratamento (se a lista ainda estiver vazia).
  const suggestFromTreatment = async (apptId: string) => {
    const appt = todayAppointments.find((a) => a.id === apptId);
    if (!appt?.treatment_id || procs.length) return;
    const { data } = await supabase.from('treatment_cost_items').select('cost_item_id, quantity').eq('treatment_id', appt.treatment_id);
    const rows = (data ?? []) as { cost_item_id: string; quantity: number }[];
    const suggested = rows.map((r) => {
      const ci = costItems.find((c) => c.id === r.cost_item_id);
      if (!ci) return null;
      const last = lots.find((l) => l.cost_item_id === ci.id);
      return { ...emptyProc(), product: ci.name, cost_item_id: ci.id, brand: ci.brand ?? '', lot: last?.lot ?? '', expiry: last?.expiry ?? '', quantity: r.quantity, unit: ci.unit || 'U' };
    }).filter(Boolean) as ChartProcedure[];
    if (suggested.length) setProcs(suggested);
  };

  const update = (i: number, patch: Partial<ChartProcedure>) => setProcs((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const save = async () => {
    const clean = cleanProcedures(procs);
    if (procs.some((p) => !p.product.trim() && (p.lot || p.area || p.quantity != null))) { toast.error('Informe o nome do produto.'); return; }
    if (clean.some((p) => p.expiry && !expiryValid(p.expiry))) { toast.error('Validade no formato MM/AAAA (ex.: 06/2027).'); return; }
    if (!body.trim() && !clean.length) { toast.error('Escreva a anotação ou informe um produto.'); return; }
    setSaving(true);
    const { error } = await supabase.rpc('clinical_note_add', {
      p_patient_id: patientId, p_body: body, p_procedures: clean as unknown as never,
      p_appointment_id: appointmentId === 'none' ? null : appointmentId, p_corrects_id: correcting?.id ?? null,
    });
    setSaving(false);
    if (error) { toast.error(chartError(error.message)); return; }
    toast.success(correcting ? 'Correção salva.' : 'Anotação salva.');
    setBody(''); setProcs([]);
    onSaved();
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        {correcting && (
          <div className="flex items-center justify-between text-sm bg-muted rounded-md px-3 py-2">
            <span>Correção de {fmt(correcting.at)}</span>
            <Button variant="ghost" size="sm" onClick={() => { onCancelCorrection(); setBody(''); setProcs([]); }}>Cancelar</Button>
          </div>
        )}
        <Label htmlFor="chart-body" className="sr-only">Escrever no prontuário</Label>
        <Textarea id="chart-body" value={body} onChange={(e) => setBody(e.target.value.slice(0, 5000))} placeholder="Escrever no prontuário…" rows={3} />
        {body.length > 4500 && <p className="text-xs text-muted-foreground text-right">{body.length}/5.000</p>}

        {procs.map((p, i) => {
          const expired = expiryValid(p.expiry) && expiryExpired(p.expiry);
          const lotOptions = lotsFor(p).filter((l) => l.lot !== p.lot).slice(0, 5);
          return (
            <div key={i} className="rounded-md border p-3 space-y-2">
              <div className="flex gap-2">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs">Produto</Label>
                  {costItems.length > 0 && (
                    <Select value={p.cost_item_id ?? ''} onValueChange={(v) => pickProduct(i, v)}>
                      <SelectTrigger aria-label="Escolher da lista de insumos"><SelectValue placeholder="Escolher dos insumos" /></SelectTrigger>
                      <SelectContent>{costItems.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}{c.brand ? ` · ${c.brand}` : ''}</SelectItem>)}</SelectContent>
                    </Select>
                  )}
                  <Input value={p.product} onChange={(e) => update(i, { product: e.target.value, cost_item_id: null })} maxLength={120} placeholder="Ou digite o produto" aria-label="Produto" />
                </div>
                <Button variant="ghost" size="icon" aria-label="Remover produto" onClick={() => setProcs((ps) => ps.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></Button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><Label className="text-xs">Marca</Label><Input value={p.brand ?? ''} onChange={(e) => update(i, { brand: e.target.value })} maxLength={80} /></div>
                <div><Label className="text-xs">Lote</Label><Input value={p.lot ?? ''} onChange={(e) => update(i, { lot: e.target.value.toUpperCase() })} maxLength={40} /></div>
                <div><Label className="text-xs">Validade (MM/AAAA)</Label><Input value={p.expiry ?? ''} inputMode="numeric" placeholder="06/2027" onChange={(e) => update(i, { expiry: maskExpiry(e.target.value) })} /></div>
                <div><Label className="text-xs">Região</Label><Input value={p.area ?? ''} onChange={(e) => update(i, { area: e.target.value })} maxLength={80} /></div>
                <div><Label className="text-xs">Quantidade</Label><Input inputMode="decimal" placeholder="Ex.: 0,5" value={p.quantityText ?? quantityToText(p.quantity)} onChange={(e) => { const t = maskQuantity(e.target.value); update(i, { quantityText: t, quantity: parseQuantity(t) }); }} /></div>
                <div>
                  <Label className="text-xs">Unidade</Label>
                  <Select value={p.unit ?? 'U'} onValueChange={(v) => update(i, { unit: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              {lotOptions.length > 0 && (
                <div className="flex flex-wrap gap-1 items-center text-xs">
                  <span className="text-muted-foreground">Lotes usados:</span>
                  {lotOptions.map((l) => (
                    <Button key={l.lot} type="button" variant="outline" size="sm" className="h-7" onClick={() => update(i, { lot: l.lot, expiry: l.expiry ?? '' })}>
                      {l.lot}{l.expiry ? ` · vence ${l.expiry}` : ''}
                    </Button>
                  ))}
                </div>
              )}
              {expired && p.expiry && <p className="text-sm text-destructive font-medium">{expiredMessage(p.expiry)}</p>}
            </div>
          );
        })}

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
          <div className="flex flex-col sm:flex-row gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setProcs((ps) => [...ps, emptyProc()])}><Plus className="w-4 h-4 mr-1" />Produto</Button>
            {todayAppointments.length > 0 && (
              <Select value={appointmentId} onValueChange={(v) => { setAppointmentId(v); if (v !== 'none') suggestFromTreatment(v); }}>
                <SelectTrigger className="sm:w-64" aria-label="Ligar à sessão"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem ligar a atendimento</SelectItem>
                  {todayAppointments.map((a) => (
                    <SelectItem key={a.id} value={a.id}>Hoje {format(new Date(a.start_time), 'HH:mm')}{a.treatments?.name ? ` · ${a.treatments.name}` : ''}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <Button onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function TimelineItem({ item, isAdmin, onCorrect, onHide, onOpenTab }: {
  item: ChartItem; isAdmin: boolean; onCorrect: (n: Extract<ChartItem, { kind: 'note' }>) => void; onHide: (id: string) => void; onOpenTab: (tab: string) => void;
}) {
  if (item.kind === 'note') {
    const hidden = !!item.hidden_at;
    const corrected = !!item.corrected_at;
    return (
      <li className="rounded-md border p-3">
        <p className="text-xs text-muted-foreground">
          {fmt(item.at)} · {item.author} · {item.imported ? 'Nota antiga' : item.corrects_at ? `Correção de ${fmt(item.corrects_at)}` : 'Anotação'}
        </p>
        {hidden ? (
          <p className="text-sm text-muted-foreground italic mt-1">Anotação oculta pelo administrador{item.hidden_reason ? `: ${item.hidden_reason}` : ''}.</p>
        ) : (
          <div className={corrected ? 'line-through text-muted-foreground' : ''}>
            {item.body && <p className="text-sm whitespace-pre-wrap mt-1">{item.body}</p>}
            {item.procedures.map((p, i) => <p key={i} className="text-sm mt-1"><span className="text-muted-foreground">Produto:</span> {procedureLine(p)}</p>)}
          </div>
        )}
        {corrected && !hidden && <p className="text-xs text-muted-foreground mt-1">Corrigida em {fmt(item.corrected_at as string)}</p>}
        {!hidden && (
          <div className="flex gap-2 mt-2">
            {!corrected && <Button variant="ghost" size="sm" className="h-7" onClick={() => onCorrect(item)}><PenLine className="w-3.5 h-3.5 mr-1" />Corrigir</Button>}
            {isAdmin && <Button variant="ghost" size="sm" className="h-7" onClick={() => onHide(item.id)}><EyeOff className="w-3.5 h-3.5 mr-1" />Ocultar</Button>}
          </div>
        )}
      </li>
    );
  }
  if (item.kind === 'session') {
    return (
      <li className="rounded-md border p-3">
        <p className="text-xs text-muted-foreground">{fmt(item.at, false)} · {item.is_touchup ? 'Retoque' : `Sessão ${item.session_number}/${item.total_sessions}`}{item.treatment ? ` · ${item.treatment}` : ''}</p>
        {item.notes && <p className="text-sm mt-1 whitespace-pre-wrap">{item.notes}</p>}
        {item.products_used && <p className="text-sm mt-1"><span className="text-muted-foreground">Produtos:</span> {item.products_used}</p>}
        {item.observations && <p className="text-sm mt-1"><span className="text-muted-foreground">Observações:</span> {item.observations}</p>}
        <Button variant="link" size="sm" className="h-7 px-0" onClick={() => onOpenTab('sessions')}>Ver sessões</Button>
      </li>
    );
  }
  if (item.kind === 'metric') {
    return (
      <li className="rounded-md border p-3">
        <p className="text-xs text-muted-foreground">{fmt(item.at, false)} · Medida</p>
        <p className="text-sm mt-1">{item.metric_type}: {String(item.value).replace('.', ',')} {item.unit}{item.notes ? ` · ${item.notes}` : ''}</p>
        <Button variant="link" size="sm" className="h-7 px-0" onClick={() => onOpenTab('evolution')}>Ver evolução</Button>
      </li>
    );
  }
  if (item.kind === 'aftercare') {
    return (
      <li className="rounded-md border p-3">
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <HeartHandshake className="w-3.5 h-3.5" />Cuidados enviados em {fmt(item.at)} · {item.author}{item.channel === 'copied' ? ' · texto copiado' : ''}
        </p>
        <details className="mt-1">
          <summary className="text-sm cursor-pointer">Ver mensagem</summary>
          <p className="text-sm whitespace-pre-wrap mt-1">{item.body}</p>
        </details>
      </li>
    );
  }
  if (item.kind === 'survey') {
    return (
      <li className={cn('rounded-md border p-3', item.is_low && !item.handled_at && 'border-destructive/50 bg-destructive/5')}>
        <p className="text-xs text-muted-foreground">
          Pesquisa respondida em {fmt(item.at)}{item.treatment ? ` · ${item.treatment}` : ''}
        </p>
        {item.had_reaction && (
          <p className="mt-1 text-sm font-semibold text-destructive">Relatou reação{item.reaction_text ? `: ${item.reaction_text}` : ''}</p>
        )}
        <p className="mt-1 text-sm">
          Como está {item.feeling}/5 · Resultado {item.result}/5 · Atendimento {item.service}/5 · Indicação {item.nps}/10
        </p>
        {item.comment && <p className="mt-1 whitespace-pre-wrap text-sm">“{item.comment}”</p>}
        {item.handled_at ? (
          <p className="mt-1 text-xs text-muted-foreground">Retorno em {fmt(item.handled_at)} · {item.handled_by ?? 'Equipe'}: {item.handled_note}</p>
        ) : item.is_low ? (
          <Button variant="link" size="sm" className="h-7 px-0" asChild><Link to="/clinic/feedback?aba=retorno">Registrar retorno</Link></Button>
        ) : null}
      </li>
    );
  }
  if (item.kind === 'anamnese') {
    return (
      <li className="rounded-md border p-3 flex items-center justify-between gap-2">
        <p className="text-sm"><span className="text-xs text-muted-foreground">{fmt(item.at, false)} · </span>{item.name} preenchida</p>
        <Button variant="link" size="sm" className="h-7" onClick={() => onOpenTab('anamnese')}>Ver</Button>
      </li>
    );
  }
  return <PhotosItem item={item} onOpenTab={onOpenTab} />;
}

function PhotosItem({ item, onOpenTab }: { item: Extract<ChartItem, { kind: 'photos' }>; onOpenTab: (tab: string) => void }) {
  const { data: thumbs = [] } = useQuery({
    queryKey: ['chart-photos', item.day, item.photos.map((p) => p.id).join(',')],
    queryFn: async () => withSignedUrls(item.photos.map((p) => ({ id: p.id, photo_url: p.path, thumbnail_url: null }))),
    staleTime: 30 * 60 * 1000,
  });
  return (
    <li className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{format(new Date(`${item.day}T12:00:00`), 'dd/MM/yyyy')} · {item.count} {item.count === 1 ? 'foto' : 'fotos'}</p>
      <div className="flex gap-2 mt-2">
        {thumbs.map((t) => t.thumbUrl ? <img key={t.id} src={t.thumbUrl} alt="Foto da paciente" className="w-16 h-16 object-cover rounded" /> : null)}
      </div>
      <Button variant="link" size="sm" className="h-7 px-0" onClick={() => onOpenTab('photos')}>Ver galeria</Button>
    </li>
  );
}

function LotSearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [lot, setLot] = useState('');
  const [rows, setRows] = useState<{ patient_id: string; patient_name: string; used_at: string; product: string; brand: string | null; expiry: string | null }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('lot_recipients', { p_lot: lot });
    setBusy(false);
    if (error) { toast.error(chartError(error.message)); return; }
    setRows(data ?? []);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setLot(''); setRows(null); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quem recebeu o lote?</DialogTitle>
          <DialogDescription>Útil em recall do fabricante ou reação. Busca nas anotações do prontuário.</DialogDescription>
        </DialogHeader>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(); }}>
          <Input value={lot} onChange={(e) => setLot(e.target.value.toUpperCase())} placeholder="Ex.: AB123" aria-label="Lote" />
          <Button type="submit" disabled={busy || lot.trim().length < 2}>Buscar</Button>
        </form>
        {rows && (rows.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma paciente recebeu esse lote.</p> : (
          <ul className="divide-y max-h-80 overflow-y-auto">
            {rows.map((r, i) => (
              <li key={i} className="py-2 text-sm">
                <a className="font-medium underline" href={`/clinic/patients/${r.patient_id}?aba=chart`}>{r.patient_name}</a>
                <span className="text-muted-foreground"> · {fmt(r.used_at)} · {r.product}{r.brand ? ` (${r.brand})` : ''}{r.expiry ? ` · vence ${r.expiry}` : ''}</span>
              </li>
            ))}
          </ul>
        ))}
      </DialogContent>
    </Dialog>
  );
}
