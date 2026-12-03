import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { FilePenLine, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { BrandButton } from '@/components/ui/brand-button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { reissueContractPath } from '@/lib/contracts/reissue';

type ReissueContract = {
  id: string;
  contract_number: string | null;
  reissue_reason?: string | null;
  reissued_at?: string | null;
  replaces_contract_id?: string | null;
  replaced_by_contract_id?: string | null;
};

/** Pode reemitir? (só antes do aceite da cliente e sem pagamento registrado) */
export function useReissueCheck(contractId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['contract-reissue-check', contractId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('contract_reissue_check', { p_contract_id: contractId });
      if (error) throw error;
      return data as { allowed: boolean; reason: string | null };
    },
  });
}

/** Corrigir e reemitir: cancela o contrato com o motivo e abre a emissão com a mesma proposta. */
export function ReissueDialog({ open, onOpenChange, contract, onDone }: {
  open: boolean; onOpenChange: (v: boolean) => void; contract: ReissueContract; onDone: () => void;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    setSaving(true);
    const { data: proposalId, error } = await supabase.rpc('contract_cancel_for_reissue', { p_contract_id: contract.id, p_reason: reason.trim() });
    setSaving(false);
    if (error || !proposalId) {
      toast({ title: 'Não foi possível reemitir', description: error?.message, variant: 'destructive' });
      return;
    }
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['contracts'] }),
      qc.invalidateQueries({ queryKey: ['approved-proposals-no-contract'] }),
      qc.invalidateQueries({ queryKey: ['deposits'] }),
    ]);
    toast({ title: `Contrato ${contract.contract_number || ''} cancelado para correção`, description: 'Confira os dados e emita o contrato corrigido.' });
    onOpenChange(false);
    onDone();
    navigate(reissueContractPath(proposalId));
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FilePenLine className="h-5 w-5 text-primary" /> Corrigir e reemitir</DialogTitle>
          <DialogDescription>
            O contrato {contract.contract_number} será cancelado e continua no histórico. Em seguida abre a emissão com a mesma
            proposta, para você corrigir e emitir um contrato novo, com outro número. A cliente precisa aceitar o novo.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="reissue-reason">O que está errado</Label>
          <Textarea id="reissue-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
            placeholder="Ex.: forma de pagamento errada; endereço da cliente incompleto" />
          <p className="text-xs text-muted-foreground">Fica registrado no contrato cancelado.</p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <BrandButton variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Voltar</BrandButton>
          <BrandButton onClick={confirm} disabled={saving || reason.trim().length < 5}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Cancelar e reemitir
          </BrandButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Aviso no contrato: cancelado para correção / substitui outro. */
export function ReissueNotice({ contract }: { contract: ReissueContract }) {
  const ids = [contract.replaced_by_contract_id, contract.replaces_contract_id].filter(Boolean) as string[];
  const { data: numbers = {} } = useQuery({
    queryKey: ['contract-numbers', ...ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from('contracts').select('id, contract_number').in('id', ids);
      return Object.fromEntries((data || []).map((r) => [r.id, r.contract_number])) as Record<string, string | null>;
    },
  });
  if (!contract.reissued_at && !contract.replaces_contract_id) return null;
  return (
    <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
      {contract.reissued_at && (
        <>
          <p className="font-medium">
            Cancelado para correção em {format(new Date(contract.reissued_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
            {contract.replaced_by_contract_id
              ? `. Substituído pelo contrato ${numbers[contract.replaced_by_contract_id] || ''}.`
              : '. O contrato corrigido ainda não foi emitido.'}
          </p>
          {contract.reissue_reason && <p>Motivo: {contract.reissue_reason}</p>}
        </>
      )}
      {contract.replaces_contract_id && (
        <p>Este contrato substitui o contrato {numbers[contract.replaces_contract_id] || ''}, cancelado antes do aceite.</p>
      )}
    </div>
  );
}
