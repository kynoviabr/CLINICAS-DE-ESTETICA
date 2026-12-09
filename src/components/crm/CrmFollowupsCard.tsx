import { useQuery } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { whatsappLink } from '@/lib/proposals/sale';
import { CRM_RULE_DEFAULTS, crmFollowups, type CrmRules, type FollowupLead } from '@/lib/crm/followups';

/** Meu dia: quem retomar hoje no CRM (sem Aura, a mensagem sai pelo WhatsApp com 1 toque). */
export function CrmFollowupsCard({ clinicId }: { clinicId: string | null }) {
  const { data = [] } = useQuery({
    queryKey: ['crm-followups', clinicId],
    enabled: !!clinicId,
    queryFn: async () => {
      const [{ data: leads }, { data: rules }] = await Promise.all([
        supabase.from('leads')
          .select('id, full_name, phone, kanban_stage, stage_changed_at, created_at, last_interaction_at, last_incoming_at, proposal_sent_at, no_show_at')
          .eq('clinic_id', clinicId!).is('deleted_at', null).in('kanban_stage', ['contacted', 'scheduling', 'scheduled', 'closed_lost'])
          .order('stage_changed_at', { ascending: true }).limit(500),
        supabase.from('clinic_crm_settings').select('*').eq('clinic_id', clinicId!).maybeSingle(),
      ]);
      return crmFollowups((leads ?? []) as FollowupLead[], { ...CRM_RULE_DEFAULTS, ...(rules ?? {}) } as CrmRules).slice(0, 15);
    },
  });
  if (!data.length) return null;
  return (
    <Card className="shadow-card">
      <CardHeader><CardTitle className="text-base">Retomar contato</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {data.map((f) => (
          <div key={f.lead.id} className="flex flex-col gap-2 border-b pb-2 last:border-0 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <Link to={`/clinic/crm?leadId=${f.lead.id}`} className="text-sm font-medium hover:underline">{f.lead.full_name}</Link>
              <p className="text-xs text-muted-foreground">{f.label}</p>
            </div>
            {f.lead.phone && (
              <Button size="sm" variant="outline" onClick={() => window.open(whatsappLink(f.lead.phone, f.message), '_blank', 'noopener')}>
                <MessageCircle className="mr-1 h-4 w-4" />WhatsApp
              </Button>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
