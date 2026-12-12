import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { format, subDays } from 'date-fns';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageState } from '@/components/ui/page-state';
import { npsLabel } from '@/lib/survey/survey';

type Report = {
  sent: number; answered: number; low: number; nps: number | null;
  avg_feeling: number | null; avg_result: number | null; avg_service: number | null;
  portal_count: number; portal_avg: number | null;
  by_treatment: { name: string; answered: number; avg_result: number; avg_feeling: number; nps: number }[];
  by_professional: { name: string; answered: number; avg_service: number; avg_result: number }[];
};
const iso = (d: Date) => format(d, 'yyyy-MM-dd');
const num = (v: number | null | undefined) => (v === null || v === undefined ? '—' : String(v).replace('.', ','));

/** Médias por tratamento e por profissional, índice de indicação e taxa de resposta. */
export function SurveyReportPanel() {
  const [from, setFrom] = useState(iso(subDays(new Date(), 90)));
  const [to, setTo] = useState(iso(new Date()));
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['survey-report', from, to],
    queryFn: async () => {
      const { data: d, error } = await supabase.rpc('survey_report', { p_from: from, p_to: to });
      if (error) throw error;
      return d as unknown as Report;
    },
  });

  const stat = (label: string, value: string, hint?: string) => (
    <Card className="shadow-card"><CardContent className="p-4">
      <p className="text-2xl font-bold text-foreground">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </CardContent></Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1"><Label htmlFor="sr-from" className="text-xs">De</Label><Input id="sr-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" /></div>
        <div className="space-y-1"><Label htmlFor="sr-to" className="text-xs">Até</Label><Input id="sr-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" /></div>
      </div>
      {isLoading ? <PageState kind="loading" /> : isError || !data ? <PageState kind="error" onRetry={() => refetch()} /> : data.sent === 0 && data.portal_count === 0 ? (
        <PageState kind="empty" title="Nenhuma pesquisa no período" description="Ligue a pesquisa em Configurações › Atendimento. As enviadas aparecem aqui." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {stat('Índice de indicação', npsLabel(data.nps), `${data.answered} resposta(s)`)}
            {stat('Taxa de resposta', data.sent ? `${Math.round((100 * data.answered) / data.sent)}%` : '—', `${data.answered} de ${data.sent} enviadas`)}
            {stat('Resultado (média)', num(data.avg_result), 'de 1 a 5')}
            {stat('Atendimento (média)', num(data.avg_service), 'de 1 a 5')}
            {stat('Notas baixas', String(data.low))}
          </div>
          {data.portal_count > 0 && (
            <p className="text-xs text-muted-foreground">Avaliações do Portal no período: {data.portal_count} (média {num(data.portal_avg)} de 5).</p>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="shadow-card">
              <CardHeader><CardTitle className="text-base">Por tratamento</CardTitle></CardHeader>
              <CardContent>
                {data.by_treatment.length === 0 ? <p className="text-sm text-muted-foreground">Sem respostas.</p> : (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Tratamento</th><th>Respostas</th><th>Resultado</th><th>Indicação</th></tr></thead>
                    <tbody>{data.by_treatment.map((r) => (
                      <tr key={r.name} className="border-t"><td className="py-1.5">{r.name}</td><td>{r.answered}</td><td>{num(r.avg_result)}</td><td>{npsLabel(r.nps)}</td></tr>
                    ))}</tbody>
                  </table>
                )}
              </CardContent>
            </Card>
            <Card className="shadow-card">
              <CardHeader><CardTitle className="text-base">Por profissional</CardTitle></CardHeader>
              <CardContent>
                {data.by_professional.length === 0 ? <p className="text-sm text-muted-foreground">Sem respostas.</p> : (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Profissional</th><th>Respostas</th><th>Atendimento</th><th>Resultado</th></tr></thead>
                    <tbody>{data.by_professional.map((r) => (
                      <tr key={r.name} className="border-t"><td className="py-1.5">{r.name}</td><td>{r.answered}</td><td>{num(r.avg_service)}</td><td>{num(r.avg_result)}</td></tr>
                    ))}</tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

type LowRow = {
  id: string; answered_at: string; patient_id: string; q_feeling: number; q_result: number; q_service: number; q_nps: number;
  comment: string | null; had_reaction: boolean; reaction_text: string | null;
  patients: { full_name: string; phone: string | null } | null; treatments: { name: string } | null;
};

/** Notas baixas sem retorno: "Falei com a paciente" tira o aviso do sino. */
export function SurveyFollowupList({ clinicId }: { clinicId: string | null }) {
  const qc = useQueryClient();
  const [handling, setHandling] = useState<LowRow | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { data: rows = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['survey-low', clinicId],
    enabled: !!clinicId,
    queryFn: async () => {
      const { data, error } = await supabase.from('satisfaction_surveys')
        .select('id, answered_at, patient_id, q_feeling, q_result, q_service, q_nps, comment, had_reaction, reaction_text, patients(full_name, phone), treatments(name)')
        .eq('clinic_id', clinicId!).eq('is_low', true).is('handled_at', null).order('answered_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as LowRow[];
    },
  });

  const save = async () => {
    if (!handling || !note.trim()) return;
    setBusy(true);
    const { error } = await supabase.rpc('survey_handled', { p_survey_id: handling.id, p_note: note.trim() });
    setBusy(false);
    if (error) { toast.error('Não foi possível registrar.'); return; }
    toast.success('Retorno registrado no prontuário.');
    setHandling(null); setNote('');
    qc.invalidateQueries({ queryKey: ['survey-low', clinicId] });
    qc.invalidateQueries({ queryKey: ['clinic-alerts'] });
  };

  if (isLoading) return <PageState kind="loading" />;
  if (isError) return <PageState kind="error" onRetry={() => refetch()} />;
  if (!rows.length) return <PageState kind="empty" title="Nenhuma paciente esperando retorno" description="Quando uma pesquisa chegar com nota baixa ou reação, ela aparece aqui e no sino." />;

  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <Card key={r.id} className="shadow-card border-destructive/30">
          <CardContent className="space-y-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="flex items-center gap-2 font-semibold text-foreground">
                  <AlertTriangle className="h-4 w-4 text-destructive" aria-hidden="true" />
                  <Link to={`/clinic/patients/${r.patient_id}`} className="hover:underline">{r.patients?.full_name}</Link>
                </p>
                <p className="text-xs text-muted-foreground">{r.treatments?.name ?? '—'} · respondeu em {format(new Date(r.answered_at), 'dd/MM/yyyy HH:mm')}</p>
              </div>
              <Button size="sm" onClick={() => { setHandling(r); setNote(''); }}>Falei com a paciente</Button>
            </div>
            {r.had_reaction && <p className="text-sm font-semibold text-destructive">Relatou reação{r.reaction_text ? `: ${r.reaction_text}` : ''}</p>}
            <p className="text-sm">Como está {r.q_feeling}/5 · Resultado {r.q_result}/5 · Atendimento {r.q_service}/5 · Indicação {r.q_nps}/10</p>
            {r.comment && <p className="text-sm text-muted-foreground">“{r.comment}”</p>}
          </CardContent>
        </Card>
      ))}
      <Dialog open={!!handling} onOpenChange={(o) => { if (!o) setHandling(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Falei com a paciente</DialogTitle>
            <DialogDescription>Escreva em poucas palavras o que foi combinado. Fica no prontuário.</DialogDescription>
          </DialogHeader>
          <Label htmlFor="handled-note" className="sr-only">Nota</Label>
          <Textarea id="handled-note" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: liguei, inchaço normal, retorno marcado para 15/12." />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setHandling(null)}>Cancelar</Button>
            <Button onClick={save} disabled={busy || !note.trim()}>Salvar retorno</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
