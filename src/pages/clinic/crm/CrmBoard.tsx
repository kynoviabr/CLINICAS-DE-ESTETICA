import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { GripVertical, MessageCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { BrandButton } from '@/components/ui/brand-button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { lostCountdown, stageAppearance, relativeDate, normalizePhone, getRiskLabel, getFollowUpStatus, isFollowUpDue, getPriorityBadge, getLeadSourceMeta, type LeadRow } from '@/lib/crm/model';
import type { CrmPageController } from './useCrmPage';

export function CrmBoard({ ctx }: { ctx: CrmPageController }) {
  const {
    clinicId,
    viewMode,
    dragLeadId,
    setDragLeadId,
    setLeadDrawer,
    selectedLeadIds,
    setSelectedLeadIds,
    bulkAssignValue,
    setBulkAssignValue,
    bulkStageValue,
    setBulkStageValue,
    leads,
    visibleStages,
    displayStageOf,
    staff,
    stageMap,
    filteredLeads,
    stageGroups,
    requestLeadStageMove,
    assignLeadMutation,
    bulkAssignMutation,
    bulkMoveStageMutation,
    completeFollowUpMutation,
    bulkCompleteFollowUpMutation,
    canOpenWhatsApp,
    user,
    searchParams,
  } = ctx;
  const novos = searchParams.get('novos');
  // Soltar na coluna "Finalizado": a pessoa escolhe se fechou ou perdeu.
  const [finishLead, setFinishLead] = useState<(typeof leads)[number] | null>(null);
  const stageLabel = (code: string) => stageMap[code]?.label || code;
  // "Vai para Perdido em X dias" (C3), calculado no banco com os prazos da clínica.
  const { data: lostForecast = {} } = useQuery({
    queryKey: ['crm-lost-forecast', leads.length],
    queryFn: async () => {
      const { data } = await supabase.rpc('crm_lost_forecast');
      return Object.fromEntries((data ?? []).map((r) => [r.lead_id, r.lost_at])) as Record<string, string>;
    },
    staleTime: 5 * 60 * 1000,
  });
  return (
    <>
    {viewMode === 'kanban' ? (
      // Colunas dividem a largura: poucas etapas ocupam a tela toda; muitas rolam para o lado.
      // Cada coluna rola por dentro, para muitos leads não empurrarem a página.
      <div className="-mx-1 overflow-x-auto px-1 pb-2">
        <div className="flex gap-2">
        {stageGroups.map((stage) => (
          <Card
            key={stage.code}
            className={`flex min-w-[240px] flex-1 basis-0 flex-col overflow-hidden border bg-gradient-to-b shadow-sm ${stage.surface}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (!dragLeadId) return;
              const dragged = leads.find((lead) => lead.id === dragLeadId);
              if (!dragged || stage.stageCodes.includes(dragged.kanban_stage)) return;
              if (stage.isFinal) setFinishLead(dragged);
              else requestLeadStageMove(dragged, stage.code);
            }}
          >
            <CardHeader className="border-b border-black/5 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="truncate text-sm font-semibold text-slate-800">{stage.label}</CardTitle>
                <span className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${stage.accent}`}>
                  {stage.items.length}
                </span>
              </div>
              {stage.totalValue > 0 && (
                <p className="text-[11px] text-slate-500">R$ {stage.totalValue.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} em negociação</p>
              )}
            </CardHeader>
            <CardContent className="max-h-[calc(100vh-300px)] min-h-[120px] flex-1 space-y-1.5 overflow-y-auto p-1.5">
              {stage.items.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white/70 px-2 py-4 text-center text-[11px] text-slate-500">
                  Nenhum lead nesta etapa.
                </div>
              )}
              {stage.items.map((lead) => {
                const isStale = Math.abs((Date.now() - new Date(lead.last_interaction_at || lead.stage_changed_at || lead.created_at).getTime()) / (1000 * 60 * 60 * 24)) > 3;
                const followUp = getFollowUpStatus(lead.next_action_at);
                const priority = getPriorityBadge(lead.priority_level);
                const isNew = !!novos && lead.created_at > novos && (lead as { created_by?: string | null }).created_by !== user?.id;
                const source = getLeadSourceMeta(lead.source);
                return (
                  <button
                    key={lead.id}
                    draggable
                    onDragStart={() => setDragLeadId(lead.id)}
                    onClick={() => setLeadDrawer(lead)}
                    className={`w-full rounded-lg border bg-white/95 p-2 text-left shadow-sm transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isStale ? 'border-rose-300' : 'border-slate-200'} ${isNew ? 'ring-2 ring-primary/60' : ''}`}
                    title={isStale ? 'Sem contato há mais de 3 dias' : undefined}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 pr-2">
                        <p className="truncate text-[13px] font-semibold tracking-tight text-slate-900">{lead.full_name}</p>
                        {lead.signup_completed_at && (
                          <span
                            className={`mt-0.5 mr-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${(lead.signup_flags || []).length ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}
                            title={(lead.signup_flags || []).length ? 'Cadastro feito pelo contato: há avisos para conferir' : 'Cadastro feito pelo contato'}
                          >
                            {(lead.signup_flags || []).length ? 'Cadastro: conferir' : 'Cadastro completo'}
                          </span>
                        )}
                        {stage.isFinal && (
                          <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${lead.kanban_stage === 'closed_won' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                            {stageLabel(lead.kanban_stage)}
                          </span>
                        )}
                        <LeadBadges lead={lead} lostAt={lostForecast[lead.id]} />
                        {lead.next_action && (
                          <p className="mt-0.5 truncate text-[10px] text-slate-500">{lead.next_action}</p>
                        )}
                      </div>
                      <div className="rounded-full bg-slate-100 p-1 text-slate-400">
                        <GripVertical className="w-3 h-3" />
                      </div>
                    </div>
                    {lead.next_action_at && (
                      <div className="mt-1 flex justify-start">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${followUp.className}`}>
                          {followUp.label}
                        </span>
                      </div>
                    )}
                    {isFollowUpDue(lead.next_action_at) && (
                      <div className="mt-1.5 flex justify-start">
                        <BrandButton
                          size="sm"
                          variant="outline"
                          className="h-6 rounded-md border-amber-200 bg-amber-50 px-2 text-[10px] text-amber-800"
                          onClick={(event) => {
                            event.stopPropagation();
                            completeFollowUpMutation.mutate(lead);
                          }}
                          disabled={completeFollowUpMutation.isPending}
                        >
                          Concluir próxima ação
                        </BrandButton>
                      </div>
                    )}
                    <div className="mt-1.5 flex items-center gap-1">
                      <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${priority.className}`}>
                          {priority.label}
                        </span>
                        {(lead.source || '').trim() && (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${source.className}`}>
                            {source.label}
                          </span>
                        )}
                      </div>
                      {canOpenWhatsApp(lead) && (
                        <span
                          role="link"
                          tabIndex={0}
                          aria-label={`Abrir WhatsApp de ${lead.full_name}`}
                          title="Abrir WhatsApp"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-emerald-700 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={(event) => {
                            event.stopPropagation();
                            window.open(`https://wa.me/55${normalizePhone(lead.phone)}`, '_blank');
                          }}
                          onKeyDown={(event) => {
                            if (event.key !== 'Enter' && event.key !== ' ') return;
                            event.preventDefault();
                            event.stopPropagation();
                            window.open(`https://wa.me/55${normalizePhone(lead.phone)}`, '_blank');
                          }}
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        ))}
        </div>
      </div>
    ) : (
      <Card className="shadow-card">
        <CardContent className="p-0">
          {selectedLeadIds.length > 0 && (
            <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-700">
                <span className="font-semibold text-slate-900">{selectedLeadIds.length}</span> lead(s) selecionado(s)
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Select value={bulkAssignValue} onValueChange={setBulkAssignValue}>
                  <SelectTrigger className="h-8 min-w-[220px] bg-white text-xs">
                    <SelectValue placeholder="Atribuir responsável" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Sem responsável</SelectItem>
                    {staff.map((member) => (
                      <SelectItem key={member.user_id} value={member.user_id}>
                        {member.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <BrandButton
                  size="sm"
                  className="h-8"
                  disabled={bulkAssignMutation.isPending}
                  onClick={() => bulkAssignMutation.mutate(bulkAssignValue === 'unassigned' ? null : bulkAssignValue)}
                >
                  Aplicar responsável
                </BrandButton>
                <Select value={bulkStageValue} onValueChange={setBulkStageValue}>
                  <SelectTrigger className="h-8 min-w-[220px] bg-white text-xs">
                    <SelectValue placeholder="Mover etapa em lote" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Selecionar etapa</SelectItem>
                    {visibleStages.map((stage) => (
                      <SelectItem key={stage.code} value={stage.code}>
                        {stage.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <BrandButton
                  size="sm"
                  variant="outline"
                  className="h-8"
                  disabled={bulkMoveStageMutation.isPending || bulkStageValue === 'none'}
                  onClick={() => bulkMoveStageMutation.mutate(bulkStageValue)}
                >
                  Aplicar etapa
                </BrandButton>
                <BrandButton
                  size="sm"
                  variant="outline"
                  className="h-8 border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  disabled={bulkCompleteFollowUpMutation.isPending}
                  onClick={() => bulkCompleteFollowUpMutation.mutate()}
                >
                  {bulkCompleteFollowUpMutation.isPending ? 'Concluindo...' : 'Concluir follow-up em lote'}
                </BrandButton>
                <BrandButton size="sm" variant="outline" className="h-8" onClick={() => setSelectedLeadIds([])}>
                  Limpar seleção
                </BrandButton>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead className="bg-secondary/50">
              <tr>
                <th className="w-12 px-4 py-3 text-left text-xs font-semibold text-muted-foreground">
                  <Checkbox
                    checked={filteredLeads.length > 0 && filteredLeads.every((lead) => selectedLeadIds.includes(lead.id))}
                    onCheckedChange={(checked) => setSelectedLeadIds(checked ? filteredLeads.map((lead) => lead.id) : [])}
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Contato</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Origem</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Etapa</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Responsável</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Último contato</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Próxima ação</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Prioridade</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">Risco</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeads.map((lead) => {
                const stage = stageMap[displayStageOf(lead.kanban_stage)] || stageAppearance({ code: lead.kanban_stage, label: lead.kanban_stage, description: '' }, 0);
                const risk = getRiskLabel(lead.last_credit_risk_level);
                const followUp = getFollowUpStatus(lead.next_action_at);
                const priority = getPriorityBadge(lead.priority_level);
                const source = getLeadSourceMeta(lead.source);
                return (
                  <tr key={lead.id} className="border-b hover:bg-secondary/20 cursor-pointer" onClick={() => setLeadDrawer(lead)}>
                    <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                      <Checkbox
                        checked={selectedLeadIds.includes(lead.id)}
                        onCheckedChange={(checked) =>
                          setSelectedLeadIds((current) =>
                            checked ? [...current, lead.id] : current.filter((id) => id !== lead.id)
                          )
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-sm text-foreground">{lead.full_name}</p>
                      <p className="text-xs text-muted-foreground">{lead.phone || 'Sem telefone'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${source.className}`}>{source.label}</span>
                    </td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${stage.accent}`}>{stage.label}</span></td>
                    <td className="px-4 py-3 text-sm text-muted-foreground" onClick={(event) => event.stopPropagation()}>
                      <Select
                        value={lead.assigned_to || 'unassigned'}
                        onValueChange={(value) => assignLeadMutation.mutate({
                          leadId: lead.id,
                          clinicId: lead.clinic_id,
                          appointmentId: lead.appointment_id,
                          assignedTo: value === 'unassigned' ? null : value,
                        })}
                      >
                        <SelectTrigger className="h-8 min-w-[180px] text-xs">
                          <SelectValue placeholder="Delegar responsável" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned">Sem responsável</SelectItem>
                          {staff.map((member) => (
                            <SelectItem key={member.user_id} value={member.user_id}>
                              {member.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{relativeDate(lead.last_interaction_at || lead.stage_changed_at)}</td>
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        <p className="text-sm text-foreground">{lead.next_action || 'Sem próxima ação'}</p>
                        {lead.next_action_at && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium ${followUp.className}`}>
                              {format(new Date(lead.next_action_at), "dd/MM 'às' HH:mm", { locale: ptBR })}
                            </span>
                            {isFollowUpDue(lead.next_action_at) && (
                              <BrandButton
                                size="sm"
                                variant="outline"
                                className="h-6 rounded-md border-amber-200 bg-amber-50 px-2 text-[10px] text-amber-800"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  completeFollowUpMutation.mutate(lead);
                                }}
                                disabled={completeFollowUpMutation.isPending}
                              >
                                Concluir
                              </BrandButton>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${priority.className}`}>{priority.label}</span>
                    </td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${risk.className}`}>{risk.label}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </CardContent>
      </Card>
    )}
    <Dialog open={!!finishLead} onOpenChange={(open) => { if (!open) setFinishLead(null); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Finalizar {finishLead?.full_name}</DialogTitle>
          <DialogDescription>Esse contato fechou ou foi perdido?</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          <BrandButton onClick={() => { if (finishLead) requestLeadStageMove(finishLead, 'closed_won'); setFinishLead(null); }}>
            {stageLabel('closed_won')}
          </BrandButton>
          <BrandButton variant="outline" className="border-rose-200 text-rose-700" onClick={() => { if (finishLead) requestLeadStageMove(finishLead, 'closed_lost'); setFinishLead(null); }}>
            {stageLabel('closed_lost')}
          </BrandButton>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}

/** Selos do cartão: Compareceu, Proposta enviada, Faltou e "Vai para Perdido em X dias". */
function LeadBadges({ lead, lostAt }: { lead: LeadRow; lostAt?: string }) {
  const countdown = lostCountdown(lostAt);
  const open = lead.kanban_stage !== 'closed_won' && lead.kanban_stage !== 'closed_lost';
  if (!open || !(lead.attended_at || lead.proposal_sent_at || lead.no_show_at || countdown)) return null;
  return (
    <div className="mt-0.5 flex flex-wrap gap-1">
      {lead.attended_at && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">Compareceu</span>}
      {lead.proposal_sent_at && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">Proposta enviada</span>}
      {lead.no_show_at && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-rose-700">Faltou</span>}
      {countdown && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">{countdown}</span>}
    </div>
  );
}
