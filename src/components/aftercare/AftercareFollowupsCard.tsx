import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Check, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { whatsappLink } from '@/lib/proposals/sale';
import { firstName, followupMessage } from '@/lib/aftercare/templates';

type Row = {
  id: string; sent_at: string; followup_at: string;
  patients: { full_name: string; phone: string | null } | null;
  treatments: { name: string } | null;
};

/** Meu dia: "Perguntar como está" 48 h depois dos cuidados (lembrete ligado em Configurações). */
export function AftercareFollowupsCard({ clinicId }: { clinicId: string | null }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['aftercare-followups', clinicId],
    enabled: !!clinicId,
    queryFn: async () => {
      const [{ data: rows }, { data: clinic }] = await Promise.all([
        supabase.from('aftercare_sends').select('id, sent_at, followup_at, patients(full_name, phone), treatments(name)')
          .eq('clinic_id', clinicId!).lte('followup_at', new Date().toISOString())
          .is('followup_sent_at', null).is('followup_cancelled_at', null).order('followup_at').limit(20),
        supabase.from('clinics').select('aftercare_followup_text').eq('id', clinicId!).maybeSingle(),
      ]);
      return { rows: (rows ?? []) as unknown as Row[], template: clinic?.aftercare_followup_text ?? null };
    },
  });
  if (!data?.rows.length) return null;

  const done = async (id: string) => {
    const { error } = await supabase.rpc('aftercare_followup_done', { p_send_id: id });
    if (error) { toast.error('Não foi possível marcar como feito.'); return; }
    qc.invalidateQueries({ queryKey: ['aftercare-followups', clinicId] });
  };

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Perguntar como está</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {data.rows.map((r) => (
          <div key={r.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b last:border-0 pb-2">
            <p className="text-sm">
              {firstName(r.patients?.full_name)}{' '}
              <span className="text-muted-foreground">({r.treatments?.name ? `${r.treatments.name}, ` : ''}{format(new Date(r.sent_at), 'dd/MM')})</span>
            </p>
            <div className="flex gap-2">
              {r.patients?.phone && (
                <Button size="sm" onClick={() => { window.open(whatsappLink(r.patients?.phone, followupMessage(data.template, r.patients?.full_name ?? null)), '_blank', 'noopener'); done(r.id); }}>
                  <MessageCircle className="w-4 h-4 mr-1" />WhatsApp
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => done(r.id)}><Check className="w-4 h-4 mr-1" />Feito</Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
