import { useState, useEffect } from 'react';
import { BrandButton } from '@/components/ui/brand-button';
import { BrandBadge } from '@/components/ui/brand-badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Check, X, AlertTriangle, ClipboardList, CalendarCheck2, Pencil, MessageCircle, FileText } from 'lucide-react';
import { AnamneseAlertBanner } from '@/components/anamnese/AnamneseAlertBanner';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { statusConfig, formatDurationMinutes } from '@/lib/agenda/model';
import { useBranding } from '@/contexts/BrandingContext';
import { useToast } from '@/hooks/use-toast';
import { whatsappLink } from '@/lib/proposals/sale';
import { LeadAnamneseButton } from '@/components/anamnese/LeadAnamneseButton';
import { TreatmentAnamneseAlert } from '@/components/anamnese/TreatmentAnamneseAlert';
import { createAppointmentLink, reminderMessage } from '@/lib/appointments/patientLink';
import { AppointmentDepositPanel } from '@/components/deposits/AppointmentDepositPanel';
import type { AgendaPageController } from './useAgendaPage';
import { EditAppointmentDialog } from './EditAppointmentDialog';
import { AppointmentAudit } from './AppointmentAudit';
import { AftercareDialog } from '@/components/aftercare/AftercareDialog';

export function AppointmentDetailsDialog({ ctx }: { ctx: AgendaPageController }) {
  const { clinicName } = useBranding();
  const { toast } = useToast();
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [aftercareFor, setAftercareFor] = useState<string | null>(null);

  const {
    navigate,
    viewAppt,
    setViewAppt,
    reassignProfessional,
    setReassignProfessional,
    proposalLoadingId,
    isProfessional,
    role,
    treatments,
    professionals,
    getSelectedPatientData,
    getAppointmentStartDate,
    getAppointmentEndDate,
    getAppointmentDisplayName,
    getProfessionalLabel,
    openExceptionModal,
    updateStatusMutation,
    reassignProfessionalMutation,
    updateAppointmentNoteMutation,
    openProposalFromEvaluation,
    clinicId,
  } = ctx;

  useEffect(() => {
    if (viewAppt) {
      setNoteDraft(viewAppt.notes || '');
      setIsEditingNote(false);
    }
  }, [viewAppt]);

  const [reminderLoading, setReminderLoading] = useState(false);

  /** Lembrete com link: o paciente confirma, remarca ou cancela pelo celular, sem precisar responder. */
  const handleSendReminder = async () => {
    if (!viewAppt) return;
    const patientData = getSelectedPatientData(viewAppt.patient_id);
    const recipientName = getAppointmentDisplayName(viewAppt);
    const phone =
      (viewAppt.leads as { phone?: string | null } | null)?.phone ||
      (patientData as { phone?: string | null } | undefined)?.phone ||
      (viewAppt.patients as { phone?: string | null } | null)?.phone;

    if (!phone) {
      toast({
        title: 'Telefone não encontrado',
        description: 'Este paciente não possui telefone cadastrado para envio do lembrete via WhatsApp.',
        variant: 'destructive',
      });
      return;
    }

    // Abre a aba já no clique (no celular, abrir depois de esperar é bloqueado).
    const tab = window.open('', '_blank');
    setReminderLoading(true);
    try {
      const { url } = await createAppointmentLink(viewAppt.id);
      const message = reminderMessage({
        firstName: recipientName.split(' ')[0] || recipientName,
        clinicName: clinicName || 'nossa clínica',
        service: (viewAppt.treatments as { name?: string | null } | null)?.name || (viewAppt.appointment_type === 'evaluation' ? 'Avaliação' : 'Atendimento'),
        when: format(getAppointmentStartDate(viewAppt), "EEEE, dd/MM 'às' HH:mm", { locale: ptBR }),
        professional: viewAppt.professional_id ? getProfessionalLabel(viewAppt.professional_id) : null,
        url,
      });
      const wa = whatsappLink(phone, message);
      if (tab) tab.location.href = wa; else window.location.href = wa;
      toast({ title: 'WhatsApp aberto!', description: 'Lembrete com link para confirmar, remarcar ou cancelar.' });
    } catch (err: unknown) {
      tab?.close();
      toast({ title: 'Não foi possível gerar o lembrete', description: err instanceof Error ? err.message : 'Tente de novo.', variant: 'destructive' });
    } finally {
      setReminderLoading(false);
    }
  };

  return (
    <Dialog open={!!viewAppt} onOpenChange={() => setViewAppt(null)}>
      <DialogContent className="max-w-4xl">
        {viewAppt && (
          <>
            <DialogHeader>
              <DialogTitle>Agendamento</DialogTitle>
            </DialogHeader>
            <div className="mt-2 grid gap-6 md:grid-cols-2">
            <div className="min-w-0 space-y-4">
              {(() => {
                const p = getSelectedPatientData(viewAppt.patient_id);
                return p ? <AnamneseAlertBanner status={p?.current_anamnese_status} expiresAt={p?.current_anamnese_expires_at} patientId={viewAppt.patient_id} patientName={(viewAppt.patients as { full_name?: string | null; dissatisfaction_flag?: boolean | null; dissatisfaction_level?: string | null; dissatisfaction_reason?: string | null } | null)?.full_name} showActions={false} /> : null;
              })()}
              {viewAppt.patient_id && viewAppt.treatment_id && (
                <TreatmentAnamneseAlert patientId={viewAppt.patient_id} treatmentId={viewAppt.treatment_id} />
              )}
              {(viewAppt.patients as { full_name?: string | null; dissatisfaction_flag?: boolean | null; dissatisfaction_level?: string | null; dissatisfaction_reason?: string | null } | null)?.dissatisfaction_flag && (
                <div className="flex items-center gap-2 p-3 rounded-lg border border-destructive bg-destructive/5">
                  <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-destructive">Paciente insatisfeito — {(viewAppt.patients as { full_name?: string | null; dissatisfaction_flag?: boolean | null; dissatisfaction_level?: string | null; dissatisfaction_reason?: string | null } | null)?.dissatisfaction_level || 'N/A'}</p>
                    {(viewAppt.patients as { full_name?: string | null; dissatisfaction_flag?: boolean | null; dissatisfaction_level?: string | null; dissatisfaction_reason?: string | null } | null)?.dissatisfaction_reason && <p className="text-xs text-muted-foreground">{(viewAppt.patients as { dissatisfaction_reason?: string | null } | null)?.dissatisfaction_reason}</p>}
                  </div>
                </div>
              )}
              <div className="text-sm space-y-2">
                <div className="flex justify-between"><span className="text-muted-foreground">Paciente:</span><span className="font-medium">{getAppointmentDisplayName(viewAppt)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Tipo:</span><span className="font-medium">{viewAppt.appointment_type === 'evaluation' ? 'Avaliação' : 'Sessão'}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Profissional:</span><span className="font-medium">{getProfessionalLabel(viewAppt.professional_id)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Tratamento:</span><span className="font-medium">{(viewAppt.treatments as { name?: string | null } | null)?.name || '—'}</span></div>
                {(viewAppt.leads as { phone?: string | null } | null)?.phone && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Telefone do contato:</span><span className="font-medium">{(viewAppt.leads as { phone?: string | null } | null)?.phone}</span></div>
                )}
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Horário:</span>
                  <span className="font-medium">
                    {format(getAppointmentStartDate(viewAppt), 'dd/MM/yyyy HH:mm', { locale: ptBR })} - {format(getAppointmentEndDate(viewAppt), 'HH:mm')}
                    {(() => {
                      const durMin = Math.round((getAppointmentEndDate(viewAppt).getTime() - getAppointmentStartDate(viewAppt).getTime()) / 60000);
                      const durLabel = formatDurationMinutes(durMin);
                      return durLabel ? <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary font-normal">{durLabel}</span> : null;
                    })()}
                  </span>
                </div>
                <div className="flex justify-between items-center"><span className="text-muted-foreground">Status:</span><span className="flex items-center gap-2">{viewAppt.confirmed_via === 'patient_link' && viewAppt.status === 'confirmed' && <span className="text-xs text-emerald-700">pelo paciente</span>}<BrandBadge status={statusConfig[viewAppt.status]?.badge || 'default'}>{statusConfig[viewAppt.status]?.label || viewAppt.status}</BrandBadge></span></div>
              </div>
              <AppointmentAudit appointmentId={viewAppt.id} />

              {!isProfessional && (
                <AppointmentDepositPanel
                  appt={{
                    id: viewAppt.id,
                    clinicId: viewAppt.clinic_id,
                    status: viewAppt.status,
                    appointmentType: viewAppt.appointment_type,
                    clientName: getAppointmentDisplayName(viewAppt),
                    phone:
                      (viewAppt.leads as { phone?: string | null } | null)?.phone ||
                      (getSelectedPatientData(viewAppt.patient_id) as { phone?: string | null } | undefined)?.phone ||
                      (viewAppt.patients as { phone?: string | null } | null)?.phone ||
                      null,
                  }}
                  onConfirmed={() => setViewAppt({ ...viewAppt, status: 'confirmed', confirmed_at: viewAppt.confirmed_at || new Date().toISOString() })}
                />
              )}

              {/* Seção de Notas */}
              <div className="space-y-2.5 pt-3 border-t">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    Notas e Observações
                  </span>
                  {isEditingNote ? (
                    <div className="flex gap-1.5">
                      <BrandButton
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          setNoteDraft(viewAppt.notes || '');
                          setIsEditingNote(false);
                        }}
                      >
                        Cancelar
                      </BrandButton>
                      <BrandButton
                        type="button"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        disabled={updateAppointmentNoteMutation.isPending}
                        onClick={() => {
                          updateAppointmentNoteMutation.mutate({
                            appointmentId: viewAppt.id,
                            notes: noteDraft,
                          });
                          setIsEditingNote(false);
                        }}
                      >
                        {updateAppointmentNoteMutation.isPending ? 'Salvando...' : 'Salvar nota'}
                      </BrandButton>
                    </div>
                  ) : (
                    <BrandButton
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-primary hover:text-primary/90 flex items-center gap-1"
                      onClick={() => {
                        setNoteDraft(viewAppt.notes || '');
                        setIsEditingNote(true);
                      }}
                    >
                      <Pencil className="w-3 h-3" />
                      {viewAppt.notes ? 'Editar nota' : 'Adicionar nota'}
                    </BrandButton>
                  )}
                </div>

                {isEditingNote ? (
                  <div className="space-y-2">
                    <Textarea
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Escreva uma nota para este agendamento..."
                      rows={3}
                      className="text-sm"
                      autoFocus
                    />
                    <p className="text-[11px] text-muted-foreground">
                      A nota ficará visível diretamente no card da agenda.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {viewAppt.notes ? (
                      <div className="rounded-lg border border-blue-200/80 bg-blue-50/80 p-3 text-xs dark:border-blue-800/40 dark:bg-blue-950/30">
                        <span className="font-semibold text-blue-600 dark:text-blue-400">Nota do Agendamento:</span>
                        <p className="mt-1 whitespace-pre-wrap break-words text-foreground font-normal leading-relaxed">
                          {viewAppt.notes}
                        </p>
                      </div>
                    ) : null}

                    {(viewAppt.patients as { notes?: string | null } | null)?.notes && (
                      <div className="rounded-lg border border-muted bg-muted/30 p-2.5 text-xs">
                        <span className="font-semibold text-muted-foreground">Nota do Cadastro do Paciente:</span>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-foreground/90 font-normal leading-relaxed">
                          {(viewAppt.patients as { notes?: string | null } | null)?.notes}
                        </p>
                      </div>
                    )}

                    {(viewAppt.leads as { notes?: string | null } | null)?.notes && (
                      <div className="rounded-lg border border-muted bg-muted/30 p-2.5 text-xs">
                        <span className="font-semibold text-muted-foreground">Nota do contato:</span>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-foreground/90 font-normal leading-relaxed">
                          {(viewAppt.leads as { notes?: string | null } | null)?.notes}
                        </p>
                      </div>
                    )}

                    {!viewAppt.notes && !(viewAppt.patients as { notes?: string | null } | null)?.notes && !(viewAppt.leads as { notes?: string | null } | null)?.notes && (
                      <p className="text-xs text-muted-foreground italic py-1">Nenhuma nota registrada para este agendamento.</p>
                    )}
                  </div>
                )}
              </div>
    
            </div>
            <div className="min-w-0 space-y-4 border-t pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              {!isProfessional && (
                <div className="space-y-2">
                  <Label>Reatribuir profissional</Label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Select value={reassignProfessional} onValueChange={setReassignProfessional}>
                      <SelectTrigger className="sm:flex-1">
                        <SelectValue placeholder="Selecionar profissional" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">Sem profissional</SelectItem>
                        {professionals.map((professional) => (
                          <SelectItem key={professional.id} value={professional.id}>
                            {professional.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <BrandButton
                      type="button"
                      variant="outline"
                      disabled={reassignProfessionalMutation.isPending || ['completed', 'cancelled', 'no_show'].includes(viewAppt.status)}
                      onClick={() => reassignProfessionalMutation.mutate()}
                    >
                      {reassignProfessionalMutation.isPending ? 'Salvando...' : 'Salvar responsável'}
                    </BrandButton>
                  </div>
                  {['completed', 'cancelled', 'no_show'].includes(viewAppt.status) && (
                    <p className="text-xs text-muted-foreground">Este status não permite reatribuição de profissional.</p>
                  )}
                </div>
              )}
    
              <div className={`space-y-3 ${isProfessional ? '' : 'pt-4 border-t'}`}>
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Ações do agendamento
                </div>
                {(() => {
                  const canAdjustAppointment = !['completed', 'cancelled', 'no_show'].includes(viewAppt.status);
                  return (
                <div className="flex flex-wrap gap-2">
                {canAdjustAppointment && (
                  <>
                    <BrandButton
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30 font-medium"
                      onClick={handleSendReminder}
                      disabled={reminderLoading}
                    >
                      <MessageCircle className="w-4 h-4 mr-1 text-emerald-600 dark:text-emerald-400" />
                      {reminderLoading ? 'Gerando link...' : 'Enviar Lembrete'}
                    </BrandButton>

                    <LeadAnamneseButton
                      key={viewAppt.id}
                      leadId={viewAppt.lead_id}
                      patientId={viewAppt.patient_id}
                      signupCompletedAt={(viewAppt.leads as { signup_completed_at?: string | null } | null)?.signup_completed_at}
                      clinicName={clinicName || undefined}
                      treatmentId={viewAppt.treatment_id}
                      onPatient={(patientId) => setViewAppt({ ...viewAppt, patient_id: patientId })}
                    />
                  </>
                )}
                {viewAppt.status === 'scheduled' && (
                  <BrandButton size="sm" onClick={() => updateStatusMutation.mutate({ id: viewAppt.id, status: 'confirmed' })}>
                    <Check className="w-4 h-4" /> Confirmar
                  </BrandButton>
                )}
                {viewAppt.status === 'confirmed' && (
                  <BrandButton size="sm" onClick={() => updateStatusMutation.mutate({ id: viewAppt.id, status: 'in_progress' })}>
                    <Check className="w-4 h-4" /> Iniciar atendimento
                  </BrandButton>
                )}
                {viewAppt.status === 'in_progress' && viewAppt.patient_id && (
                  <>
                    <BrandButton size="sm" onClick={() => {
                      const apptId = viewAppt.id;
                      updateStatusMutation.mutate({ id: apptId, status: 'completed' }, { onSuccess: () => setAftercareFor(apptId) });
                    }}>
                      <MessageCircle className="w-4 h-4" /> Concluir e enviar cuidados
                    </BrandButton>
                    <BrandButton size="sm" variant="outline" onClick={() => updateStatusMutation.mutate({ id: viewAppt.id, status: 'completed' })}>
                      <Check className="w-4 h-4" /> Só concluir
                    </BrandButton>
                  </>
                )}
                {viewAppt.status === 'in_progress' && !viewAppt.patient_id && (
                  <BrandButton size="sm" onClick={() => updateStatusMutation.mutate({ id: viewAppt.id, status: 'completed' })}>
                    <Check className="w-4 h-4" /> Concluir atendimento
                  </BrandButton>
                )}
                {viewAppt.status === 'completed' && viewAppt.patient_id && (
                  <BrandButton size="sm" variant="outline" onClick={() => setAftercareFor(viewAppt.id)}>
                    <MessageCircle className="w-4 h-4" /> Enviar cuidados
                  </BrandButton>
                )}
                {viewAppt.appointment_type === 'evaluation' && viewAppt.status === 'in_progress' && (
                  <BrandButton size="sm" onClick={() => openProposalFromEvaluation(viewAppt, true)} disabled={proposalLoadingId === viewAppt.id}>
                    <CalendarCheck2 className="w-4 h-4" /> {proposalLoadingId === viewAppt.id ? 'Abrindo...' : 'Finalizar e abrir proposta'}
                  </BrandButton>
                )}
                {viewAppt.appointment_type === 'evaluation' && viewAppt.status === 'completed' && (
                  <BrandButton size="sm" variant="outline" onClick={() => openProposalFromEvaluation(viewAppt, false)} disabled={proposalLoadingId === viewAppt.id}>
                    <CalendarCheck2 className="w-4 h-4" /> {proposalLoadingId === viewAppt.id ? 'Abrindo...' : 'Abrir proposta'}
                  </BrandButton>
                )}
                {canAdjustAppointment && (
                  <>
                    {(role === 'admin' || role === 'receptionist') && viewAppt.status !== 'rescheduled' && (
                      <BrandButton size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                        <Pencil className="w-4 h-4" /> Editar agendamento
                      </BrandButton>
                    )}
                    <BrandButton size="sm" variant="outline" onClick={() => openExceptionModal('reschedule', viewAppt)}>
                      Remarcar agendamento
                    </BrandButton>
                    <BrandButton size="sm" className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => openExceptionModal('cancel', viewAppt)}>
                      <X className="w-4 h-4" /> Cancelar agendamento
                    </BrandButton>
                    <BrandButton size="sm" variant="outline" onClick={() => openExceptionModal('no_show', viewAppt)}>
                      <AlertTriangle className="w-4 h-4" /> Registrar não comparecimento
                    </BrandButton>
                  </>
                )}
                {(viewAppt.status === 'confirmed' || viewAppt.status === 'scheduled' || viewAppt.status === 'in_progress') && (
                  <BrandButton size="sm" variant="outline" onClick={() => {
                    setViewAppt(null);
                    navigate(`/clinic/sessions?appointmentId=${viewAppt.id}`);
                  }}>
                    <ClipboardList className="w-4 h-4" /> Ir para Sessão
                  </BrandButton>
                )}
                </div>
                  );
                })()}
              </div>
            </div>
            </div>
          </>
        )}
      </DialogContent>
      <EditAppointmentDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        treatments={(treatments ?? []) as { id: string; name: string; duration_minutes: number | null }[]}
        onSaved={() => setViewAppt(null)}
        appointment={viewAppt ? {
          id: viewAppt.id,
          treatment_id: viewAppt.treatment_id ?? null,
          appointment_type: viewAppt.appointment_type,
          notes: viewAppt.notes ?? null,
          durationMinutes: Math.round((getAppointmentEndDate(viewAppt).getTime() - getAppointmentStartDate(viewAppt).getTime()) / 60000),
          treatmentName: (viewAppt.treatments as { name?: string | null } | null)?.name ?? null,
        } : null}
      />
      <AftercareDialog appointmentId={aftercareFor} clinicId={clinicId ?? null} onClose={() => setAftercareFor(null)} />
    </Dialog>
  );
}
