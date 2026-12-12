import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { BrandButton } from '@/components/ui/brand-button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';

type Treatment = { id: string; name: string; duration_minutes: number | null };

export type EditableAppointment = {
  id: string;
  treatment_id: string | null;
  appointment_type: string;
  notes: string | null;
  durationMinutes: number;
  treatmentName?: string | null;
};

const TYPE_LABELS: Record<string, string> = {
  evaluation: 'Avaliação',
  session: 'Sessão',
  single_session: 'Avulsa',
};

const NO_TREATMENT = '__none__';

/** Edita tratamento, tipo, duração e observação. Data/hora ficam em "Remarcar". */
export function EditAppointmentDialog({
  appointment,
  treatments,
  open,
  onOpenChange,
  onSaved,
}: {
  appointment: EditableAppointment | null;
  treatments: Treatment[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [treatmentId, setTreatmentId] = useState<string>(NO_TREATMENT);
  const [type, setType] = useState('session');
  const [duration, setDuration] = useState(30);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && appointment) {
      setTreatmentId(appointment.treatment_id ?? NO_TREATMENT);
      setType(appointment.appointment_type);
      setDuration(appointment.durationMinutes);
      setNotes(appointment.notes ?? '');
      setError(null);
    }
  }, [open, appointment]);

  // Tratamento atual pode estar inativo: mantém na lista para não sumir.
  const options = [...treatments];
  if (appointment?.treatment_id && !options.some((t) => t.id === appointment.treatment_id)) {
    options.unshift({ id: appointment.treatment_id, name: `${appointment.treatmentName ?? 'Tratamento'} (inativo)`, duration_minutes: null });
  }

  const handleTreatment = (value: string) => {
    setTreatmentId(value);
    const t = options.find((o) => o.id === value);
    if (type === 'evaluation') setDuration(30);
    else if (t?.duration_minutes) setDuration(Math.min(480, Math.max(5, Math.round(t.duration_minutes / 5) * 5)));
  };

  const durationValid = Number.isInteger(duration) && duration >= 5 && duration <= 480 && duration % 5 === 0;
  const notesValid = notes.trim().length <= 2000;
  const dirty = !!appointment && (
    (treatmentId === NO_TREATMENT ? null : treatmentId) !== appointment.treatment_id
    || type !== appointment.appointment_type
    || duration !== appointment.durationMinutes
    || notes.trim() !== (appointment.notes ?? '').trim()
  );

  const save = useMutation({
    mutationFn: async () => {
      const { data, error: rpcError } = await supabase.rpc('update_appointment_details', {
        p_appointment_id: appointment!.id,
        p_treatment_id: treatmentId === NO_TREATMENT ? null : treatmentId,
        p_appointment_type: type,
        p_duration_minutes: duration,
        p_notes: notes.trim() || null,
      });
      if (rpcError) throw new Error(rpcError.message);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['appointments'] });
      qc.invalidateQueries({ queryKey: ['appointment-audit', appointment?.id] });
      toast({ title: 'Agendamento atualizado' });
      onOpenChange(false);
      onSaved?.();
    },
    onError: (e: Error) => setError(e.message || 'Não foi possível salvar. Tente de novo.'),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!save.isPending) onOpenChange(o); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Editar agendamento</DialogTitle>
          <DialogDescription>Para mudar data ou hora, use "Remarcar agendamento".</DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => { e.preventDefault(); if (dirty && durationValid && notesValid && !save.isPending) { setError(null); save.mutate(); } }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="edit-appt-treatment">Tratamento</Label>
            <Select value={treatmentId} onValueChange={handleTreatment}>
              <SelectTrigger id="edit-appt-treatment"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_TREATMENT}>Sem tratamento</SelectItem>
                {options.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-appt-type">Tipo *</Label>
              <Select value={type} onValueChange={(v) => { setType(v); if (v === 'evaluation') setDuration(30); }}>
                <SelectTrigger id="edit-appt-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(TYPE_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-appt-duration">Duração (min) *</Label>
              <Input
                id="edit-appt-duration"
                type="number"
                inputMode="numeric"
                min={5}
                max={480}
                step={5}
                value={Number.isNaN(duration) ? '' : duration}
                onChange={(e) => setDuration(e.target.value === '' ? NaN : Number(e.target.value))}
                aria-invalid={!durationValid}
              />
            </div>
          </div>
          {!durationValid && <p className="text-xs text-destructive">Use de 5 a 480 minutos, de 5 em 5.</p>}
          <p className="text-xs text-muted-foreground">O início fica igual; o fim muda conforme a duração.</p>

          <div className="space-y-1.5">
            <Label htmlFor="edit-appt-notes">Observação</Label>
            <Textarea id="edit-appt-notes" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            <p className="text-right text-xs text-muted-foreground">{notes.trim().length}/2000</p>
          </div>

          {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}

          <DialogFooter className="gap-2">
            <BrandButton type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>Cancelar</BrandButton>
            <BrandButton type="submit" disabled={!dirty || !durationValid || !notesValid || save.isPending}>
              {save.isPending ? 'Salvando...' : 'Salvar alterações'}
            </BrandButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
