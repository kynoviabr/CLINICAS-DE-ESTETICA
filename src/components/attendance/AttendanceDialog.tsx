import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { baseName } from '@/lib/proposals/units';
import { maskExpiry, maskQuantity, parseQuantity, quantityToText } from '@/lib/chart/chart';
import {
  applyUnits, attendanceError, isAboveApproved, toLine, toPayload, type AttendanceLine, type AttendancePrefill,
} from '@/lib/attendance/attendance';

export type AttendanceTarget = { appointmentId: string } | { patientId: string; treatmentId: string };

type Props = { target: AttendanceTarget | null; clinicId: string | null; onClose: () => void; onDone?: () => void };

const REFRESH = ['appointments', 'sessions', 'session-appointments', 'patient-sessions', 'patient-chart', 'chart-open-today', 'chart-lots', 'stock', 'crm-leads'];

/** Fechar atendimento: confirma o que foi usado e grava sessão, prontuário, baixa e conclusão de uma vez. */
export function AttendanceDialog({ target, clinicId, onClose, onDone }: Props) {
  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Fechar atendimento</DialogTitle>
          <DialogDescription>Confira o que foi usado. A sessão, o prontuário e o estoque são gravados juntos.</DialogDescription>
        </DialogHeader>
        {target && <AttendanceForm key={JSON.stringify(target)} target={target} clinicId={clinicId} onClose={onClose} onDone={onDone} />}
      </DialogContent>
    </Dialog>
  );
}

function AttendanceForm({ target, clinicId, onClose, onDone }: Omit<Props, 'target'> & { target: AttendanceTarget }) {
  const qc = useQueryClient();
  const appointmentId = 'appointmentId' in target ? target.appointmentId : null;
  const patientId = 'patientId' in target ? target.patientId : null;
  const treatmentId = 'treatmentId' in target ? target.treatmentId : null;
  // Identifica este fechamento: repetir o envio não grava duas vezes.
  const [sessionId] = useState(() => crypto.randomUUID());
  const [touchup, setTouchup] = useState(false);
  const [lines, setLines] = useState<AttendanceLine[]>([]);
  const [unitsText, setUnitsText] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  const { data: prefill, isLoading, isError } = useQuery({
    queryKey: ['attendance-prefill', appointmentId, patientId, treatmentId, touchup],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('attendance_prefill', {
        p_appointment_id: appointmentId, p_patient_id: patientId, p_treatment_id: treatmentId, p_touchup: touchup,
      });
      if (error) throw error;
      return data as unknown as AttendancePrefill;
    },
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (!prefill) return;
    setLines(prefill.materials.map((m, i) => toLine(m, `${m.cost_item_id}-${i}`)));
    setUnitsText(prefill.by_unit ? quantityToText(Number(prefill.units ?? 1)) : '');
  }, [prefill]);

  const { data: catalog = [] } = useQuery({
    queryKey: ['attendance-items', clinicId],
    queryFn: async () => {
      const { data, error } = await supabase.from('cost_items').select('id, name, brand, unit, requires_lot')
        .eq('clinic_id', clinicId!).eq('status', 'active').neq('type', 'labor').order('name');
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!clinicId,
  });

  if (isLoading) return <p className="py-6 text-sm text-muted-foreground">Carregando…</p>;
  if (isError || !prefill) return <p className="py-6 text-sm text-destructive">Não foi possível abrir o atendimento. Feche e tente de novo.</p>;
  if (prefill.closed) return <p className="py-6 text-sm">Este atendimento já foi fechado.</p>;

  const update = (key: string, patch: Partial<AttendanceLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const draft = { lines, unitsText, touchup, reason };
  const problem = attendanceError(prefill, draft);
  const above = isAboveApproved(prefill, draft);
  const units = parseQuantity(unitsText);

  const addLot = (line: AttendanceLine) => setLines((ls) => {
    const i = ls.findIndex((l) => l.key === line.key);
    return [...ls.slice(0, i + 1), { ...line, key: crypto.randomUUID(), qtyText: '1', lot: '', expiry: '' }, ...ls.slice(i + 1)];
  });
  const addMaterial = (id: string) => {
    const c = catalog.find((x) => x.id === id);
    if (!c) return;
    setLines((ls) => [...ls, {
      key: crypto.randomUUID(), cost_item_id: c.id, name: c.name, brand: c.brand, unit: c.unit || 'un', quantity: 1,
      scales: false, per_unit: 1, requires_lot: c.requires_lot, lots: [], qtyText: '1', lot: '', expiry: '',
    }]);
  };

  const save = async () => {
    setTried(true);
    if (problem) return;
    setSaving(true);
    const { error } = await supabase.rpc('attendance_close', {
      p_session_id: sessionId, p_appointment_id: appointmentId, p_patient_id: patientId, p_treatment_id: treatmentId,
      p_materials: toPayload(lines), p_units_applied: prefill.by_unit ? units : null, p_touchup: touchup,
      p_extra_reason: above ? reason.trim() : null, p_notes: notes.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast.error(['22023', '42501'].includes(error.code) ? error.message : 'Não foi possível fechar o atendimento. Tente de novo.');
      return;
    }
    REFRESH.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    toast.success('Atendimento fechado.');
    onClose();
    onDone?.();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-secondary/40 p-3 text-sm">
        <p className="font-semibold">{prefill.patient_name}</p>
        <p>{prefill.by_unit ? baseName(prefill.treatment_name) : prefill.treatment_name}</p>
        <p className="text-muted-foreground">
          {touchup ? 'Retoque' : `Sessão ${prefill.session_number}${prefill.contract_id ? ` de ${prefill.total_sessions}` : ''}`}
          {prefill.contract_number ? `, contrato ${prefill.contract_number}` : ''}
          {prefill.by_unit && prefill.contract_id && !touchup ? `, ${quantityToText(Number(prefill.units))} ${prefill.unit_label} aprovados` : ''}
        </p>
      </div>

      {!prefill.contract_id && (
        <p className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Sem contrato com saldo para este tratamento. O atendimento será gravado como avulso.
        </p>
      )}
      {(prefill.can_touchup || touchup) && (
        <div className="flex items-center justify-between gap-3">
          <div>
            <Label htmlFor="att-touchup">É um retoque</Label>
            <p className="text-xs text-muted-foreground">Não gasta sessão. O material entra no custo do contrato original.</p>
          </div>
          <Switch id="att-touchup" checked={touchup} onCheckedChange={setTouchup} />
        </div>
      )}

      {prefill.by_unit && (
        <div className="space-y-1">
          <Label htmlFor="att-units">Quantos {prefill.unit_label} foram aplicados?</Label>
          <Input id="att-units" inputMode="decimal" className="w-32 text-lg font-semibold" value={unitsText}
            onChange={(e) => {
              const next = maskQuantity(e.target.value);
              setUnitsText(next);
              setLines((ls) => applyUnits(ls, parseQuantity(next)));
            }} />
          <p className="text-xs text-muted-foreground">O prontuário registra o aplicado. O estoque baixa o que foi aberto.</p>
          {above && (
            <div className="space-y-1 pt-2">
              <Label htmlFor="att-reason">Passou do aprovado. Motivo da cortesia</Label>
              <Input id="att-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-sm font-medium">Materiais usados</p>
        {lines.length === 0 && <p className="text-sm text-muted-foreground">Este tratamento não tem materiais cadastrados. Adicione o que foi usado.</p>}
        <ul className="divide-y rounded-lg border">
          {lines.map((l) => (
            <li key={l.key} className="space-y-2 p-3">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-sm">{l.name}{l.brand ? ` (${l.brand})` : ''}</span>
                <Input inputMode="decimal" className="h-9 w-20 text-right" aria-label={`Quantidade de ${l.name}`} value={l.qtyText}
                  onChange={(e) => update(l.key, { qtyText: maskQuantity(e.target.value) })} />
                <span className="w-16 truncate text-xs text-muted-foreground">{l.unit}</span>
                <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${l.name}`}
                  onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><Trash2 className="h-4 w-4" /></Button>
              </div>
              {l.requires_lot && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Input aria-label={`Lote de ${l.name}`} placeholder="Lote (obrigatório)" maxLength={60} value={l.lot}
                      aria-invalid={tried && !l.lot.trim()} onChange={(e) => update(l.key, { lot: e.target.value.toUpperCase() })} />
                    <Input aria-label={`Validade de ${l.name}`} placeholder="Validade MM/AAAA" inputMode="numeric" value={l.expiry}
                      onChange={(e) => update(l.key, { expiry: maskExpiry(e.target.value) })} />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {l.lots.filter((x) => x.lot !== l.lot).slice(0, 4).map((x) => (
                      <Button key={x.lot} type="button" variant="outline" size="sm" className="h-7 text-xs"
                        onClick={() => update(l.key, { lot: x.lot, expiry: x.expiry ?? '' })}>
                        {x.lot}{x.expiry ? `, vence ${x.expiry}` : ''}
                      </Button>
                    ))}
                    <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => addLot(l)}>
                      <Plus className="mr-1 h-3 w-3" />Outro lote
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        <Select value="" onValueChange={addMaterial}>
          <SelectTrigger aria-label="Adicionar material"><SelectValue placeholder="Adicionar material" /></SelectTrigger>
          <SelectContent>
            {catalog.filter((c) => !lines.some((l) => l.cost_item_id === c.id)).map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}{c.brand ? ` (${c.brand})` : ''}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1">
        <Label htmlFor="att-notes">{prefill.can_chart ? 'Anotação para o prontuário' : 'Observação da sessão'}</Label>
        <Textarea id="att-notes" rows={3} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      {tried && problem && <p role="alert" className="text-sm font-medium text-destructive">{problem}</p>}
      <div className="flex gap-3">
        <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Cancelar</Button>
        <Button type="button" className="flex-1" onClick={save} disabled={saving}>{saving ? 'Gravando…' : 'Fechar atendimento'}</Button>
      </div>
    </div>
  );
}
