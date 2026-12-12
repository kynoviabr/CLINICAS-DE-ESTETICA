import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_FOLLOWUP_TEXT } from '@/lib/aftercare/templates';

/** Lembrete "Como você está?" 48 h depois dos cuidados (desligado por padrão). */
export default function AftercareFollowupCard({ clinicId, canEdit }: { clinicId: string | null; canEdit: boolean }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['clinic-aftercare-followup', clinicId],
    enabled: !!clinicId,
    queryFn: async () => (await supabase.from('clinics').select('aftercare_followup_enabled, aftercare_followup_text').eq('id', clinicId!).maybeSingle()).data,
  });
  const [text, setText] = useState('');
  useEffect(() => { setText(data?.aftercare_followup_text || DEFAULT_FOLLOWUP_TEXT); }, [data]);

  const save = async (patch: { aftercare_followup_enabled?: boolean; aftercare_followup_text?: string | null }) => {
    const { error } = await supabase.from('clinics').update(patch).eq('id', clinicId!);
    if (error) { toast({ title: 'Não foi possível salvar', variant: 'destructive' }); return; }
    qc.invalidateQueries({ queryKey: ['clinic-aftercare-followup', clinicId] });
    toast({ title: 'Salvo' });
  };

  return (
    <Card className="shadow-card mt-4">
      <CardHeader><CardTitle className="text-base">Depois da sessão</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="followup-on">Perguntar como a paciente está 48 h depois</Label>
          <Switch id="followup-on" disabled={!canEdit || !data} checked={!!data?.aftercare_followup_enabled}
            onCheckedChange={(v) => save({ aftercare_followup_enabled: v })} />
        </div>
        <p className="text-xs text-muted-foreground">Ligado: 48 h depois de enviar os cuidados (em horário comercial), aparece em Meu dia a tarefa com a mensagem pronta para o WhatsApp.</p>
        {data?.aftercare_followup_enabled && (
          <>
            <Label htmlFor="followup-text" className="text-xs">Mensagem ({'{nome}'} vira o primeiro nome)</Label>
            <Textarea id="followup-text" rows={3} maxLength={1000} value={text} disabled={!canEdit} onChange={(e) => setText(e.target.value)} />
            {canEdit && <Button size="sm" onClick={() => save({ aftercare_followup_text: text.trim() || null })}>Salvar mensagem</Button>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
