import { useState } from 'react';
import { useAgendaSlotMinutes } from '@/hooks/useAgendaSlotMinutes';
import { format, isSameDay } from 'date-fns';
import { Plus, GripVertical } from 'lucide-react';
import { appointmentDepositState } from '@/lib/finance/deposit';
import { statusConfig } from '@/lib/agenda/model';
import { visibleWeekDays, workingWeekdays } from '@/lib/agenda/workDays';
import { availabilityStateAt, daySlots, weekHours } from '@/lib/agenda/daySlots';
import { placeBlocks, toMin } from '@/lib/agenda/blocks';
import type { AgendaPageController } from './useAgendaPage';

export function WeekView({ ctx }: { ctx: AgendaPageController }) {
  const slotMinutes = useAgendaSlotMinutes();
  const [draggingApptId, setDraggingApptId] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const {
    viewMode,
    setViewAppt,
    calendarDays,
    getAppointmentStartDate,
    getAppointmentEndDate,
    getAppointmentDisplayName,
    getBlocksForDay,
    getProfColor,
    getApptsForDay,
    dayNames,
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

  const workdays = workingWeekdays(availability, filterProfessional);
  const days = visibleWeekDays(calendarDays, workdays, (day) => getApptsForDay(day).length > 0);
  const hours = weekHours(availability, days.map((d) => d.getDay()), filterProfessional);
  const slots = daySlots(
    hours,
    days.flatMap((day) =>
      getApptsForDay(day).flatMap((a) => [
        format(getAppointmentStartDate(a), 'HH:mm'),
        format(getAppointmentEndDate(a), 'HH:mm'),
      ])
    ),
    slotMinutes,
  );

  const at = (day: Date, time: string) => new Date(`${format(day, 'yyyy-MM-dd')}T${time}:00`).getTime();

  // "+" na grade: abre o agendamento já com o dia e o horário.
  const openNewAt = (day: Date, time: string) => {
    resetForm();
    setSelectedDate(format(day, 'yyyy-MM-dd'));
    setSelectedTime(time);
    if (filterProfessional !== 'all' && filterProfessional !== 'unassigned') setSelectedProfessional(filterProfessional);
    else if (isProfessional && myProfessionalId) setSelectedProfessional(myProfessionalId);
    setDialogOpen(true);
  };

  if (viewMode !== 'week') return null;

  const firstSlotMin = slots.length ? Number(slots[0].slice(0, 2)) * 60 + Number(slots[0].slice(3, 5)) : 0;
  const columns = `3.5rem repeat(${days.length}, minmax(7rem, 1fr))`;
  return (
    <div className="bg-card rounded-xl shadow-card overflow-x-auto animate-fade-in">
      <div className="min-w-fit">
        {/* Cabeçalho dos dias */}
        <div className="grid border-b bg-secondary/50" style={{ gridTemplateColumns: columns }}>
          <div />
          {days.map((day) => {
            const isToday = isSameDay(day, new Date());
            return (
              <div key={day.toISOString()} className={`px-2 py-2 text-center border-l ${isToday ? 'bg-primary/10' : ''}`}>
                <div className="text-xs text-muted-foreground">{dayNames[day.getDay()]}</div>
                <div className={`text-sm font-semibold ${isToday ? 'text-primary' : ''}`}>{format(day, 'd')}</div>
              </div>
            );
          })}
        </div>

        {/* Grade de horários: fundo por horário + um bloco por atendimento */}
        <div className="grid" style={{ gridTemplateColumns: columns, gridTemplateRows: `repeat(${slots.length}, 48px)` }}>
          {slots.map((time, i) => (
            <div key={`t-${time}`} className="border-b border-border/60 px-2 pt-1.5 text-[11px] font-medium text-muted-foreground tabular-nums" style={{ gridColumn: 1, gridRow: i + 1 }}>{time}</div>
          ))}
          {days.map((day, d) => {
            const dayAppts = getApptsForDay(day);
            return slots.map((time, i) => {
              const start = at(day, time);
              const busy = dayAppts.some((a) => getAppointmentStartDate(a).getTime() < start + slotMinutes * 60000 && getAppointmentEndDate(a).getTime() > start);
              const block = getBlocksForDay(day).find((b) => new Date(b.start_at).getTime() <= start && new Date(b.end_at).getTime() > start);
              const availabilityState = availabilityStateAt(availability, day.getDay(), filterProfessionals, time);
              const open = availabilityState === 'working' || availabilityState === 'unconfigured';
              const free = !busy && !block && open;
              const cellKey = `${format(day, 'yyyy-MM-dd')}_${time}`;
              const isHovered = dragOverKey === cellKey;
              return (
                <div
                  key={cellKey}
                  style={{ gridColumn: d + 2, gridRow: i + 1 }}
                  onDragOver={(e) => {
                    if (draggingApptId) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverKey !== cellKey) setDragOverKey(cellKey);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                    if (dragOverKey === cellKey) setDragOverKey(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverKey(null);
                    const appointmentId = e.dataTransfer.getData('text/plain') || draggingApptId;
                    if (!appointmentId) return;
                    setDraggingApptId(null);
                    moveAppointmentMutation.mutate({ appointmentId, newDate: format(day, 'yyyy-MM-dd'), newTime: time });
                  }}
                  className={`border-b border-l border-border/60 p-0.5 transition-colors ${!open && !busy ? 'bg-muted/40' : ''} ${isHovered ? 'bg-primary/10 ring-2 ring-inset ring-primary/40' : ''}`}
                >
                  {block && !busy && <div className="truncate rounded bg-amber-50 px-1.5 py-1 text-[10px] text-amber-700" title={block.reason}>Bloqueado</div>}
                  {availabilityState === 'pause' && !busy && !block && <div className="truncate rounded bg-amber-50 px-1.5 py-1 text-[10px] text-amber-700">Pausa</div>}
                  {free && (
                    <button
                      type="button"
                      onClick={() => openNewAt(day, time)}
                      className="flex h-full w-full items-center justify-center rounded text-muted-foreground/40 transition-colors hover:bg-primary/5 hover:text-primary"
                      title={`Agendar ${dayNames[day.getDay()]} ${format(day, 'dd/MM')} às ${time}`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            });
          })}
          {days.map((day, d) => {
            const dayAppts = getApptsForDay(day);
            const placed = placeBlocks(
              dayAppts.map((a) => ({ id: a.id, startMin: toMin(getAppointmentStartDate(a)), endMin: toMin(getAppointmentEndDate(a)) })),
              firstSlotMin, slotMinutes, slots.length,
            );
            return dayAppts.map((a) => {
              const p = placed.get(a.id);
              if (!p) return null;
              const canDrag = !['cancelled', 'completed', 'rescheduled'].includes(a.status);
              const isDraggingThis = draggingApptId === a.id;
              const deposit = appointmentDepositState((a as { appointment_deposits?: Array<{ status: string; created_at?: string }> }).appointment_deposits);
              const note = (a.notes || (a.patients as { notes?: string | null } | null)?.notes || (a.leads as { notes?: string | null } | null)?.notes)?.trim();
              return (
                <button
                  type="button"
                  key={a.id}
                  draggable={canDrag}
                  onDragStart={(e) => {
                    if (!canDrag) return;
                    e.dataTransfer.setData('text/plain', a.id);
                    e.dataTransfer.effectAllowed = 'move';
                    setDraggingApptId(a.id);
                  }}
                  onDragEnd={() => { setDraggingApptId(null); setDragOverKey(null); }}
                  onClick={() => setViewAppt(a)}
                  title={`${getAppointmentDisplayName(a)} · ${format(getAppointmentStartDate(a), 'HH:mm')}–${format(getAppointmentEndDate(a), 'HH:mm')}${canDrag ? ' · arraste para mover' : ''}`}
                  style={{
                    gridColumn: d + 2,
                    gridRow: `${p.row + 1} / span ${p.span}`,
                    width: `calc(${100 / p.lanes}% - 4px)`,
                    marginLeft: `calc(${(100 * p.lane) / p.lanes}% + 2px)`,
                    backgroundColor: getProfColor(a.professional_id),
                    pointerEvents: draggingApptId && !isDraggingThis ? 'none' : undefined,
                  }}
                  className={`z-10 my-0.5 flex min-w-0 flex-col overflow-hidden rounded p-1.5 text-left text-[11px] text-white shadow-sm transition-all ${statusConfig[a.status]?.style || ''} ${canDrag ? 'cursor-grab active:cursor-grabbing' : ''} ${isDraggingThis ? 'opacity-40 ring-2 ring-white/60' : ''}`}
                >
                  <div className="flex w-full items-center justify-between font-semibold">
                    <span className="truncate tabular-nums">{format(getAppointmentStartDate(a), 'HH:mm')}–{format(getAppointmentEndDate(a), 'HH:mm')}</span>
                    {canDrag && <GripVertical className="h-3 w-3 shrink-0 opacity-70" />}
                  </div>
                  <div className="w-full truncate">{getAppointmentDisplayName(a)}</div>
                  <div className="w-full truncate opacity-80">{(a.treatments as { name?: string | null } | null)?.name}</div>
                  {p.span >= 2 && (
                    <div className="flex flex-wrap gap-0.5">
                      {a.appointment_type === 'evaluation' && <span className="rounded bg-white/20 px-1 text-[9px]">Avaliação</span>}
                      {a.appointment_type === 'single_session' && <span className="rounded bg-white/20 px-1 text-[9px]">Avulsa</span>}
                      {deposit === 'pending' && <span className="rounded bg-amber-300 px-1 text-[9px] text-amber-950">Aguardando sinal</span>}
                      {deposit === 'paid' && <span className="rounded bg-white/20 px-1 text-[9px]">Sinal pago</span>}
                    </div>
                  )}
                  {p.span >= 3 && note && <p className="mt-0.5 line-clamp-2 w-full break-words text-[10px] opacity-90"><span className="font-semibold text-sky-200">Nota:</span> {note}</p>}
                </button>
              );
            });
          })}
        </div>
      </div>
    </div>
  );
}
