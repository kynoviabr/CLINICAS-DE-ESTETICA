import { useState } from 'react';
import { useAgendaSlotMinutes } from '@/hooks/useAgendaSlotMinutes';
import { BrandBadge } from '@/components/ui/brand-badge';
import { format } from 'date-fns';
import { Plus, GripVertical } from 'lucide-react';
import { availabilityStateAt, dayHours, daySlots } from '@/lib/agenda/daySlots';
import { placeBlocks, toMin } from '@/lib/agenda/blocks';

const ROW_PX = 56;
import { appointmentDepositState } from '@/lib/finance/deposit';
import { statusConfig, formatDurationMinutes } from '@/lib/agenda/model';
import type { AgendaPageController } from './useAgendaPage';
import { DayColumnsView } from './DayColumnsView';
import { useIsMobile } from '@/hooks/useIsMobile';

export function DayView({ ctx }: { ctx: AgendaPageController }) {
  const slotMinutes = useAgendaSlotMinutes();
  const [draggingApptId, setDraggingApptId] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);
  const isMobile = useIsMobile();

  const {
    currentDate,
    viewMode,
    setViewAppt,
    getAppointmentStartDate,
    getAppointmentEndDate,
    getAppointmentDisplayName,
    getBlocksForDay,
    getProfessionalLabel,
    getApptsForDay,
    availability,
    filterProfessional,
    filterProfessionals,
    resetForm,
    setSelectedDate,
    setSelectedTime,
    setSelectedProfessional,
    setDialogOpen,
    isProfessional,
    myProfessionalId,
    moveAppointmentMutation,
  } = ctx;

  const dayAppts = getApptsForDay(currentDate);
  const dayBlocks = getBlocksForDay(currentDate);
  const hours = dayHours(availability, currentDate.getDay(), filterProfessional);
  const slots = daySlots(
    hours,
    dayAppts.flatMap((a) => [
      format(getAppointmentStartDate(a), 'HH:mm'),
      format(getAppointmentEndDate(a), 'HH:mm'),
    ]),
    slotMinutes,
  );
  const professionalIsClosed = hours === null && dayAppts.length === 0;
  const visibleBlocks = professionalIsClosed ? [] : dayBlocks;
  const slotDate = (time: string) => new Date(`${format(currentDate, 'yyyy-MM-dd')}T${time}:00`);
  const isBusy = (time: string) => {
    const start = slotDate(time).getTime();
    return dayAppts.some((a) => getAppointmentStartDate(a).getTime() < start + slotMinutes * 60000 && getAppointmentEndDate(a).getTime() > start);
  };
  const blockAt = (time: string) => {
    const start = slotDate(time).getTime();
    return visibleBlocks.find((b) => new Date(b.start_at).getTime() <= start && new Date(b.end_at).getTime() > start);
  };

  // "+" na grade: abre o agendamento já com o dia e o horário.
  const openNewAt = (time: string) => {
    resetForm();
    setSelectedDate(format(currentDate, 'yyyy-MM-dd'));
    setSelectedTime(time);
    if (filterProfessional !== 'all' && filterProfessional !== 'unassigned') setSelectedProfessional(filterProfessional);
    else if (isProfessional && myProfessionalId) setSelectedProfessional(myProfessionalId);
    setDialogOpen(true);
  };

  // 2 ou mais profissionais escolhidas: uma coluna para cada.
  const columnProfessionals = filterProfessionals.filter((id) => id !== 'unassigned');
  // No celular as colunas não cabem: mostra a lista do dia (com o nome da profissional em cada horário).
  if (viewMode === 'day' && columnProfessionals.length >= 2 && !isMobile) {
    return <DayColumnsView ctx={ctx} professionalIds={columnProfessionals} />;
  }

  const isDraggable = (status: string) => !['cancelled', 'completed', 'rescheduled'].includes(status);
  // Grade em blocos: cada atendimento ocupa as linhas da sua duração.
  const firstSlotMin = slots.length ? Number(slots[0].slice(0, 2)) * 60 + Number(slots[0].slice(3, 5)) : 0;
  const placed = placeBlocks(
    dayAppts.map((a) => ({ id: a.id, startMin: toMin(getAppointmentStartDate(a)), endMin: toMin(getAppointmentEndDate(a)) })),
    firstSlotMin, slotMinutes, slots.length,
  );

  return (
    <>
    {viewMode === 'day' && (
      <div className="bg-card rounded-xl shadow-card p-4 animate-fade-in">
        {professionalIsClosed && (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Esta profissional não atende neste dia.
          </div>
        )}
        {visibleBlocks.length > 0 && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-sm font-semibold text-amber-800">Dia com bloqueios operacionais</p>
            <div className="mt-2 space-y-1 text-xs text-amber-700">
              {visibleBlocks.map((block) => (
                <p key={block.id}>
                  {format(new Date(block.start_at), 'HH:mm')} - {format(new Date(block.end_at), 'HH:mm')} · {block.reason}
                </p>
              ))}
            </div>
          </div>
        )}
        {slots.length > 0 && (
        <div
          className="relative grid"
          style={{ gridTemplateColumns: '3rem minmax(0, 1fr)', gridTemplateRows: `repeat(${slots.length}, ${ROW_PX}px)` }}
        >
          {slots.map((time, i) => {
            const block = blockAt(time);
            const availabilityState = availabilityStateAt(availability, currentDate.getDay(), filterProfessionals, time);
            const open = availabilityState === 'working' || availabilityState === 'unconfigured';
            const busy = isBusy(time);
            const free = !busy && !block && open;
            const isHovered = dragOverSlot === time;
            return (
              <div key={time} className="contents">
                <div className="border-t border-border/60 pt-1 text-xs font-medium tabular-nums text-muted-foreground" style={{ gridColumn: 1, gridRow: i + 1 }}>{time}</div>
                <div
                  style={{ gridColumn: 2, gridRow: i + 1 }}
                  onDragOver={(e) => {
                    if (draggingApptId) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverSlot !== time) setDragOverSlot(time);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                    if (dragOverSlot === time) setDragOverSlot(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverSlot(null);
                    const appointmentId = e.dataTransfer.getData('text/plain') || draggingApptId;
                    if (!appointmentId) return;
                    setDraggingApptId(null);
                    moveAppointmentMutation.mutate({ appointmentId, newDate: format(currentDate, 'yyyy-MM-dd'), newTime: time });
                  }}
                  className={`border-t border-border/60 px-1 py-1 transition-colors ${isHovered ? 'bg-primary/10 ring-2 ring-inset ring-primary/40' : ''} ${!open && !busy ? 'bg-muted/30' : ''}`}
                >
                  {isHovered && !busy && !block && (
                    <div className="rounded-md border border-dashed border-primary/50 bg-primary/5 px-3 py-1 text-center text-xs font-medium text-primary">Mover agendamento para {time}</div>
                  )}
                  {block && !busy && <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700">Bloqueado · {block.reason}</div>}
                  {availabilityState === 'pause' && !busy && !block && <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700">Pausa</div>}
                  {free && !isHovered && (
                    <button
                      type="button"
                      onClick={() => openNewAt(time)}
                      className="group flex h-full w-full items-center justify-center rounded-md border border-dashed border-transparent text-muted-foreground/50 transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                      title={`Agendar às ${time}`}
                    >
                      <Plus className="h-4 w-4" />
                      <span className="ml-1 text-xs opacity-0 transition-opacity group-hover:opacity-100">Agendar às {time}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Um bloco por atendimento, ocupando as linhas da duração */}
          {dayAppts.map((a) => {
            const p = placed.get(a.id);
            if (!p) return null;
            const sc = statusConfig[a.status];
            const canDrag = isDraggable(a.status);
            const isDraggingThis = draggingApptId === a.id;
            const apptNote = a.notes?.trim();
            const contactNote = ((a.patients as { notes?: string | null } | null)?.notes || (a.leads as { notes?: string | null } | null)?.notes || '').trim();
            const note = apptNote || contactNote;
            const durMin = Math.round((getAppointmentEndDate(a).getTime() - getAppointmentStartDate(a).getTime()) / 60000);
            const durLabel = formatDurationMinutes(durMin);
            const deposit = appointmentDepositState((a as { appointment_deposits?: Array<{ status: string; created_at?: string }> }).appointment_deposits);
            const tall = p.span >= 2;
            return (
              <div
                key={a.id}
                draggable={canDrag}
                onDragStart={(e) => {
                  if (!canDrag) return;
                  e.dataTransfer.setData('text/plain', a.id);
                  e.dataTransfer.effectAllowed = 'move';
                  setDraggingApptId(a.id);
                }}
                onDragEnd={() => { setDraggingApptId(null); setDragOverSlot(null); }}
                onClick={() => setViewAppt(a)}
                title={`${getAppointmentDisplayName(a)} · ${format(getAppointmentStartDate(a), 'HH:mm')}–${format(getAppointmentEndDate(a), 'HH:mm')}${canDrag ? ' · arraste para mover' : ''}`}
                style={{
                  gridColumn: 2,
                  gridRow: `${p.row + 1} / span ${p.span}`,
                  width: `calc(${100 / p.lanes}% - 6px)`,
                  marginLeft: `calc(${(100 * p.lane) / p.lanes}% + 3px)`,
                  pointerEvents: draggingApptId && !isDraggingThis ? 'none' : undefined,
                }}
                className={`z-10 my-[3px] flex min-w-0 flex-col overflow-hidden rounded-lg border px-3 py-1.5 shadow-sm transition-all hover:shadow-md ${sc?.style || ''} ${
                  canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                } ${isDraggingThis ? 'opacity-40 ring-2 ring-primary ring-offset-1' : ''}`}
              >
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {canDrag && <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />}
                    <p className="truncate text-sm font-semibold text-foreground">{getAppointmentDisplayName(a)}</p>
                    {a.appointment_type === 'evaluation' && <span className="shrink-0 rounded-full bg-sky-100 px-1.5 text-[10px] font-medium text-sky-700">Avaliação</span>}
                    {a.appointment_type === 'single_session' && <span className="shrink-0 rounded-full bg-amber-100 px-1.5 text-[10px] font-medium text-amber-800">Avulsa</span>}
                    {deposit === 'pending' && <span className="shrink-0 rounded-full bg-amber-200 px-1.5 text-[10px] font-semibold text-amber-900">Aguardando sinal</span>}
                    {deposit === 'paid' && <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 text-[10px] font-medium text-emerald-800">Sinal pago</span>}
                    {a.is_batch && <span className="shrink-0 rounded-full bg-violet-100 px-1.5 text-[10px] font-medium text-violet-700">Lote</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-xs font-semibold tabular-nums text-foreground">{format(getAppointmentStartDate(a), 'HH:mm')}–{format(getAppointmentEndDate(a), 'HH:mm')}</span>
                    {durLabel && p.lanes === 1 && <span className="rounded bg-primary/10 px-1 text-[10px] font-semibold text-primary">{durLabel}</span>}
                    <BrandBadge status={sc?.badge || 'default'} className="scale-90">{sc?.label || a.status}</BrandBadge>
                  </div>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {(a.treatments as { name?: string | null } | null)?.name || 'Sem tratamento'} · {getProfessionalLabel(a.professional_id)}
                </p>
                {tall && note && <p className="mt-1 line-clamp-2 text-xs text-foreground/80"><span className="font-semibold text-blue-600">Nota:</span> {note}</p>}
              </div>
            );
          })}
        </div>
        )}
      </div>
    )}
    </>
  );
}
