import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { whatsappLink } from '@/lib/proposals/sale';
import { isWindowOpen } from '@/lib/whatsapp/inbox';
import { callWhatsapp, useConversationFor, useWhatsappChannel } from '@/hooks/useWhatsapp';
import { AFTERCARE_DISCLAIMER, AFTERCARE_TEMPLATES, buildAftercareMessage } from '@/lib/aftercare/templates';

type Prepared = {
  appointment_id: string; patient_id: string; patient_name: string; phone: string | null; evaluation: boolean;
  treatment_id: string | null; treatment_name: string | null; aftercare_text: string | null; next_session_at: string | null;
  sent_at: string | null; sent_channel: string | null; can_edit_aftercare: boolean;
};

type Props = { appointmentId: string | null; clinicId: string | null; onClose: () => void };

/** Janela "Enviar cuidados": mensagem pronta e editável; WhatsApp (link ou Aura) ou copiar. */
export function AftercareDialog({ appointmentId, clinicId, onClose }: Props) {
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [template, setTemplate] = useState('');
  const [careDraft, setCareDraft] = useState('');

  const { data: prep, isLoading, refetch } = useQuery({
    queryKey: ['aftercare-prepare', appointmentId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('aftercare_prepare', { p_appointment_id: appointmentId! });
      if (error) throw error;
      return data as unknown as Prepared;
    },
    enabled: !!appointmentId,
  });
  const { data: channel } = useWhatsappChannel(clinicId);
  const { data: conversation } = useConversationFor(clinicId, { patientId: prep?.patient_id });
  const auraReady = channel?.status === 'connected' && !!conversation && isWindowOpen(conversation.last_incoming_at);

  useEffect(() => {
    if (!prep) return;
    setText(buildAftercareMessage({
      patientName: prep.patient_name, treatmentName: prep.treatment_name, aftercareText: prep.aftercare_text,
      evaluation: prep.evaluation, nextSessionAt: prep.next_session_at,
    }));
  }, [prep]);

  const needsCare = !!prep && !prep.evaluation && !!prep.treatment_id && !prep.aftercare_text;

  const saveCare = async () => {
    if (!prep?.treatment_id) return;
    const { error } = await supabase.from('treatments').update({ aftercare_text: careDraft.trim() || null }).eq('id', prep.treatment_id);
    if (error) { toast.error('Não foi possível salvar os cuidados do tratamento.'); return; }
    toast.success('Cuidados salvos no tratamento.');
    queryClient.invalidateQueries({ queryKey: ['treatments'] });
    setTemplate(''); setCareDraft('');
    refetch();
  };

  const record = async (channelUsed: 'whatsapp_link' | 'aura' | 'copied') => {
    const { error } = await supabase.rpc('aftercare_record', { p_appointment_id: appointmentId!, p_body: text, p_channel: channelUsed });
    if (error) { toast.error('Mensagem enviada, mas não foi possível registrar no prontuário.'); return; }
    queryClient.invalidateQueries({ queryKey: ['patient-chart'] });
    queryClient.invalidateQueries({ queryKey: ['aftercare-prepare', appointmentId] });
  };

  const send = async () => {
    if (!prep || !text.trim()) return;
    setBusy(true);
    try {
      if (auraReady && conversation) {
        await callWhatsapp('send_text', { conversationId: conversation.id, text });
        await record('aura');
        toast.success('Cuidados enviados pelo WhatsApp.');
      } else {
        window.open(whatsappLink(prep.phone, text), '_blank', 'noopener');
        await record('whatsapp_link');
      }
      onClose();
    } catch {
      // Aura falhou: abre o WhatsApp com o texto pronto.
      window.open(whatsappLink(prep.phone, text), '_blank', 'noopener');
      await record('whatsapp_link');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(text); } catch { toast.error('Não foi possível copiar.'); return; }
    await record('copied');
    toast.success('Texto copiado.');
    onClose();
  };

  return (
    <Dialog open={!!appointmentId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Enviar cuidados</DialogTitle>
          <DialogDescription>Confira a mensagem antes de enviar. Você pode editar o texto.</DialogDescription>
        </DialogHeader>
        {isLoading || !prep ? <p className="text-sm text-muted-foreground">Preparando mensagem…</p> : (
          <div className="space-y-3">
            {prep.sent_at && (
              <p className="text-sm bg-muted rounded-md px-3 py-2">Cuidados já enviados em {new Date(prep.sent_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.</p>
            )}
            {needsCare && (
              <div className="rounded-md border border-warning/50 bg-warning/5 p-3 space-y-2">
                <p className="text-sm font-medium">Este tratamento ainda não tem cuidados cadastrados.</p>
                {prep.can_edit_aftercare ? (
                  <>
                    <Select value={template} onValueChange={(v) => { setTemplate(v); setCareDraft(AFTERCARE_TEMPLATES.find((t) => t.key === v)?.text ?? ''); }}>
                      <SelectTrigger aria-label="Usar modelo"><SelectValue placeholder="Usar modelo" /></SelectTrigger>
                      <SelectContent>{AFTERCARE_TEMPLATES.map((t) => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}</SelectContent>
                    </Select>
                    {template && (
                      <>
                        <Label htmlFor="care-draft" className="text-xs">Revise antes de salvar (uma linha por cuidado)</Label>
                        <Textarea id="care-draft" value={careDraft} onChange={(e) => setCareDraft(e.target.value.slice(0, 2000))} rows={6} />
                        <p className="text-xs text-muted-foreground">{AFTERCARE_DISCLAIMER}</p>
                        <Button size="sm" onClick={saveCare}>Salvar no tratamento</Button>
                      </>
                    )}
                  </>
                ) : <p className="text-xs text-muted-foreground">Peça ao administrador para cadastrar em Tratamentos. Por enquanto vai só o agradecimento.</p>}
              </div>
            )}
            <Label htmlFor="aftercare-text" className="sr-only">Mensagem</Label>
            <Textarea id="aftercare-text" value={text} onChange={(e) => setText(e.target.value.slice(0, 4000))} rows={10} />
            {!prep.phone && <p className="text-sm text-destructive">Paciente sem WhatsApp cadastrado. Copie o texto e envie por outro meio.</p>}
            <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
              <Button variant="outline" onClick={copy} disabled={busy || !text.trim()}><Copy className="w-4 h-4 mr-1" />Copiar texto</Button>
              {prep.phone && (
                <Button onClick={send} disabled={busy || !text.trim()}><MessageCircle className="w-4 h-4 mr-1" />{busy ? 'Enviando…' : 'Enviar pelo WhatsApp'}</Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
