import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_SURVEY_DAYS, DEFAULT_SURVEY_TEXT } from '@/lib/survey/survey';

/** Pesquisa de satisfação depois do tratamento (desligada por padrão, Q3). */
export default function SurveySettingsCard({ clinicId, canEdit }: { clinicId: string | null; canEdit: boolean }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['clinic-survey-settings', clinicId],
    enabled: !!clinicId,
    queryFn: async () => (await supabase.from('clinics')
      .select('survey_enabled, survey_default_days, survey_text, google_review_url').eq('id', clinicId!).maybeSingle()).data,
  });
  const [days, setDays] = useState(String(DEFAULT_SURVEY_DAYS));
  const [text, setText] = useState('');
  const [google, setGoogle] = useState('');
  useEffect(() => {
    setDays(String(data?.survey_default_days ?? DEFAULT_SURVEY_DAYS));
    setText(data?.survey_text || DEFAULT_SURVEY_TEXT);
    setGoogle(data?.google_review_url || '');
  }, [data]);

  const save = async (patch: { survey_enabled?: boolean; survey_default_days?: number; survey_text?: string | null; google_review_url?: string | null }) => {
    const { error } = await supabase.from('clinics').update(patch).eq('id', clinicId!);
    if (error) { toast({ title: 'Não foi possível salvar', description: 'Confira os campos e tente de novo.', variant: 'destructive' }); return; }
    qc.invalidateQueries({ queryKey: ['clinic-survey-settings', clinicId] });
    toast({ title: 'Salvo' });
  };

  const saveAll = () => {
    const d = Number(days);
    if (!Number.isInteger(d) || d < 1 || d > 180) { toast({ title: 'Prazo deve ser de 1 a 180 dias', variant: 'destructive' }); return; }
    const g = google.trim();
    if (g && !/^https:\/\/\S+$/.test(g)) { toast({ title: 'O link do Google deve começar com https://', variant: 'destructive' }); return; }
    save({ survey_default_days: d, survey_text: text.trim() === DEFAULT_SURVEY_TEXT ? null : text.trim() || null, google_review_url: g || null });
  };

  return (
    <Card className="shadow-card mt-4">
      <CardHeader><CardTitle className="text-base">Pesquisa de satisfação</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="survey-on">Enviar pesquisa depois do tratamento</Label>
          <Switch id="survey-on" disabled={!canEdit || !data} checked={!!data?.survey_enabled}
            onCheckedChange={(v) => save({ survey_enabled: v })} />
        </div>
        <p className="text-xs text-muted-foreground">
          Ligada: alguns dias depois de cada atendimento concluído (avaliações não entram), a pesquisa aparece em Meu dia para enviar pelo WhatsApp.
          Cada tratamento pode ter o próprio prazo em Tratamentos.
        </p>
        {data?.survey_enabled && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="survey-days" className="text-xs">Prazo padrão (dias depois do atendimento)</Label>
                <Input id="survey-days" type="number" min={1} max={180} value={days} disabled={!canEdit} onChange={(e) => setDays(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="survey-google" className="text-xs">Link para avaliar no Google (opcional)</Label>
                <Input id="survey-google" type="url" placeholder="https://g.page/r/…" value={google} disabled={!canEdit} onChange={(e) => setGoogle(e.target.value)} />
              </div>
            </div>
            <Label htmlFor="survey-text" className="text-xs">
              Mensagem ({'{nome}'}, {'{dias}'}, {'{tratamento}'}, {'{clinica}'} e {'{link}'} são trocados na hora)
            </Label>
            <Textarea id="survey-text" rows={4} maxLength={1000} value={text} disabled={!canEdit} onChange={(e) => setText(e.target.value)} />
            {canEdit && <Button size="sm" onClick={saveAll}>Salvar pesquisa</Button>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
