import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { CRM_RULE_DEFAULTS, type CrmRules } from '@/lib/crm/followups';

type Key = keyof CrmRules;
const LOST: { on: Key; days: Key; label: string; max: number }[] = [
  { on: 'lost_no_reply_enabled', days: 'lost_no_reply_days', label: 'Sem resposta (Conversa Inicial ou Agendamento)', max: 90 },
  { on: 'lost_proposal_enabled', days: 'lost_proposal_days', label: 'Depois da proposta, sem resposta', max: 180 },
  { on: 'lost_no_show_enabled', days: 'lost_no_show_days', label: 'Faltou e não remarcou', max: 90 },
];
const TASKS: { on: Key; label: string }[] = [
  { on: 'followup_no_reply_enabled', label: 'Retomar conversa após 24 h sem resposta' },
  { on: 'followup_proposal_enabled', label: 'Lembrar da proposta após 2 dias' },
  { on: 'followup_no_show_enabled', label: 'Chamar para remarcar quem faltou' },
  { on: 'followup_lost_enabled', label: 'Retomada única 30 dias depois de Perdido' },
];

/** Regras automáticas do CRM: prazos para Perdido e tarefas de retomada no Meu dia. */
export default function CrmRulesCard({ clinicId, canEdit }: { clinicId: string | null; canEdit: boolean }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: rules } = useQuery({
    queryKey: ['crm-rules', clinicId],
    enabled: !!clinicId,
    queryFn: async () => {
      const { data } = await supabase.from('clinic_crm_settings').select('*').eq('clinic_id', clinicId!).maybeSingle();
      return { ...CRM_RULE_DEFAULTS, ...(data ?? {}) } as CrmRules;
    },
  });
  const save = async (patch: Partial<CrmRules>) => {
    const { error } = await supabase.from('clinic_crm_settings').upsert({ clinic_id: clinicId!, ...rules, ...patch, updated_at: new Date().toISOString() });
    if (error) { toast({ title: 'Não foi possível salvar', variant: 'destructive' }); return; }
    qc.invalidateQueries({ queryKey: ['crm-rules', clinicId] });
    qc.invalidateQueries({ queryKey: ['crm-lost-forecast'] });
  };
  if (!rules) return null;
  return (
    <Card className="shadow-card mt-4">
      <CardHeader><CardTitle className="text-base">CRM automático</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-3">
          <p className="text-sm font-medium">Vai para Perdido sozinho</p>
          {LOST.map((r) => (
            <div key={r.on} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Label htmlFor={r.on} className="text-sm font-normal">{r.label}</Label>
              <div className="flex items-center gap-2">
                <Input type="number" min={1} max={r.max} className="w-20 h-8" aria-label={`Dias: ${r.label}`} disabled={!canEdit || !rules[r.on]}
                  defaultValue={rules[r.days] as number}
                  onBlur={(e) => { const v = Math.min(r.max, Math.max(1, parseInt(e.target.value) || 1)); if (v !== rules[r.days]) save({ [r.days]: v } as Partial<CrmRules>); }} />
                <span className="text-xs text-muted-foreground">dias</span>
                <Switch id={r.on} checked={!!rules[r.on]} disabled={!canEdit} onCheckedChange={(v) => save({ [r.on]: v } as Partial<CrmRules>)} />
              </div>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">O cartão avisa "Vai para Perdido em X dias" a partir de 2 dias antes. Se a pessoa escrever de novo, volta para Conversa Inicial.</p>
        </div>
        <div className="space-y-3">
          <p className="text-sm font-medium">Tarefas no Meu dia (com o WhatsApp pronto)</p>
          {TASKS.map((t) => (
            <div key={t.on} className="flex items-center justify-between gap-3">
              <Label htmlFor={t.on} className="text-sm font-normal">{t.label}</Label>
              <Switch id={t.on} checked={!!rules[t.on]} disabled={!canEdit} onCheckedChange={(v) => save({ [t.on]: v } as Partial<CrmRules>)} />
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Com a Aura, o envio sozinho dessas mensagens chega numa próxima etapa.</p>
        </div>
      </CardContent>
    </Card>
  );
}
