import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { MessageCircle, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { whatsappLink } from '@/lib/proposals/sale';
import { isWindowOpen } from '@/lib/whatsapp/inbox';
import { callWhatsapp, useConversationFor, useWhatsappChannel } from '@/hooks/useWhatsapp';
import { buildSurveyMessage, surveyUrl } from '@/lib/survey/survey';
import { firstName } from '@/lib/aftercare/templates';

type Row = {
  id: string; due_at: string; patient_id: string;
  patients: { full_name: string; phone: string | null } | null;
  treatments: { name: string } | null;
};
type Prepared = { token: string; patient_name: string; phone: string | null; treatment_name: string | null; clinic_name: string; survey_text: string | null; days: number };

/** Meu dia: pesquisas de satisfação que já podem ser enviadas (Q3: só aparece com a pesquisa ligada). */
export function SurveysToSendCard({ clinicId }: { clinicId: string | null }) {
  const { data: rows = [] } = useQuery({
    queryKey: ['surveys-to-send', clinicId],
    enabled: !!clinicId,
    queryFn: async () => {
      const { data, error } = await supabase.from('satisfaction_surveys')
        .select('id, due_at, patient_id, patients(full_name, phone), treatments(name)')
        .eq('clinic_id', clinicId!).lte('due_at', new Date().toISOString())
        .is('sent_at', null).is('skipped_at', null).is('cancelled_at', null)
        .order('due_at').limit(20);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });
  const { data: channel } = useWhatsappChannel(clinicId);
  if (!rows.length) return null;

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Pesquisas para enviar</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {rows.map((r) => <SurveyRow key={r.id} row={r} clinicId={clinicId} auraConnected={channel?.status === 'connected'} />)}
      </CardContent>
    </Card>
  );
}

function SurveyRow({ row, clinicId, auraConnected }: { row: Row; clinicId: string | null; auraConnected: boolean }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data: conversation } = useConversationFor(clinicId, { patientId: row.patient_id });
  const auraReady = auraConnected && !!conversation && isWindowOpen(conversation.last_incoming_at);
  const refresh = () => qc.invalidateQueries({ queryKey: ['surveys-to-send', clinicId] });

  const send = async () => {
    setBusy(true);
    try {
      const channelUsed = auraReady ? 'aura' : 'whatsapp_link';
      const { data, error } = await supabase.rpc('survey_prepare', { p_survey_id: row.id, p_channel: channelUsed });
      if (error) throw error;
      const p = data as unknown as Prepared;
      const text = buildSurveyMessage({
        template: p.survey_text, patientName: p.patient_name, treatmentName: p.treatment_name,
        clinicName: p.clinic_name, days: p.days, link: surveyUrl(window.location.origin, p.token),
      });
      if (auraReady && conversation) {
        try {
          await callWhatsapp('send_text', { conversationId: conversation.id, text });
          toast.success('Pesquisa enviada pelo WhatsApp.');
        } catch {
          await supabase.rpc('survey_prepare', { p_survey_id: row.id, p_channel: 'whatsapp_link' }).then(({ data: d2 }) => {
            const p2 = d2 as unknown as Prepared | null;
            if (p2) window.open(whatsappLink(p2.phone, text.replace(p.token, p2.token)), '_blank', 'noopener');
          });
        }
      } else {
        window.open(whatsappLink(p.phone, text), '_blank', 'noopener');
      }
      refresh();
    } catch {
      toast.error('Não foi possível preparar a pesquisa.');
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    const { error } = await supabase.rpc('survey_skip', { p_survey_id: row.id });
    if (error) { toast.error('Não foi possível marcar.'); return; }
    refresh();
  };

  return (
    <div className="flex flex-col gap-2 border-b pb-2 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">
        {firstName(row.patients?.full_name)}{' '}
        <span className="text-muted-foreground">({row.treatments?.name ? `${row.treatments.name}, ` : ''}desde {format(new Date(row.due_at), 'dd/MM')})</span>
      </p>
      <div className="flex gap-2">
        {row.patients?.phone ? (
          <Button size="sm" onClick={send} disabled={busy}><MessageCircle className="mr-1 h-4 w-4" />Enviar</Button>
        ) : <span className="self-center text-xs text-muted-foreground">Sem WhatsApp</span>}
        <Button size="sm" variant="outline" onClick={skip} disabled={busy}><X className="mr-1 h-4 w-4" />Não enviar</Button>
      </div>
    </div>
  );
}
