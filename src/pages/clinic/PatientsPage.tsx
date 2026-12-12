import { useState, useEffect } from 'react';
import { useUrlState } from '@/hooks/useUrlState';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { DataTable } from '@/components/ui/data-table';
import { StatusBadge } from '@/components/ui/status-badge';
import { useTableUrlState } from '@/hooks/useTableUrlState';
import { PAGE_SIZE } from '@/lib/table/tableState';
import { supabase } from '@/integrations/supabase/client';
import { useBranding } from '@/contexts/BrandingContext';
import { PageHeader } from '@/components/ui/page-header';
import { BrandButton } from '@/components/ui/brand-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Plus, Search, Phone, Mail, Edit, Eye, CalendarRange } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MobileFilters } from '@/components/ui/mobile-filters';
import { AnamneseBadge, type AnamneseStatus } from '@/components/patient/AnamneseSection';
import PayerSection, { type PayerData } from '@/components/patient/PayerSection';
import { formatCep, lookupCepAddress } from '@/lib/cep';
import type { Tables, Enums } from '@/integrations/supabase/types';
import { formatCpf, formatPhone, onlyDigits, patientSaveErrorMessage, validatePatientFields, type PatientFieldErrors } from '@/lib/patients/validation';
import { PatientDuplicateAlert } from '@/components/patient/PatientDuplicateAlert';
import { usePatientDuplicateCheck } from '@/hooks/usePatientDuplicateCheck';

interface PatientForm {
  full_name: string;
  email: string;
  phone: string;
  cpf: string;
  date_of_birth: string;
  gender: string;
  zip_code: string;
  address: string;
  address_number: string;
  address_complement: string;
  city: string;
  state: string;
  notes: string;
}

const emptyForm: PatientForm = {
  full_name: '', email: '', phone: '', cpf: '',
  date_of_birth: '', gender: '', zip_code: '', address: '', address_number: '', address_complement: '', city: '', state: '', notes: '',
};

const defaultPayerData: PayerData = {
  is_self_payer: true,
  payer_id: null,
};

const anamneseStatusLabel: Record<AnamneseStatus, string> = {
  none: 'Sem anamnese',
  valid: 'Anamnese válida',
  expiring: 'Próxima do vencimento',
  expired: 'Anamnese vencida',
};

const anamneseStatusHint: Record<AnamneseStatus, string> = {
  none: 'Cadastrar ficha antes do próximo atendimento.',
  valid: 'Paciente apto para seguir no fluxo clínico.',
  expiring: 'Vale renovar em breve para evitar bloqueios operacionais.',
  expired: 'Priorize atualização antes da próxima sessão.',
};

type PatientListRow = Tables<'patients'> & { anamnese_at: string | null; last_visit: string | null; anamnese_status: AnamneseStatus };
type PatientListResult = { total: number; counts: Record<'all' | AnamneseStatus, number>; rows: PatientListRow[] };

function useDebouncedValue<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export default function PatientsPage() {
  const { clinicId } = useBranding();
  const { toast } = useToast();
  const [fieldErrors, setFieldErrors] = useState<PatientFieldErrors>({});
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [anamneseFilter, setAnamneseFilter] = useUrlState<'all' | AnamneseStatus>('anamnese', 'all', ['all', 'none', 'valid', 'expiring', 'expired']);
  const [treatmentFilter, setTreatmentFilter] = useState<string>('all');
  const [contractDateStart, setContractDateStart] = useState('');
  const [contractDateEnd, setContractDateEnd] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const duplicates = usePatientDuplicateCheck(clinicId, editingId);
  const [form, setForm] = useState<PatientForm>(emptyForm);
  const [payerData, setPayerData] = useState<PayerData>(defaultPayerData);
  const table = useTableUrlState<'name' | 'last_visit' | 'created_at'>({ sort: 'created_at', dir: 'desc' }, ['name', 'last_visit', 'created_at']);
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const filtersKey = [debouncedSearch, statusFilter, anamneseFilter, treatmentFilter, contractDateStart, contractDateEnd].join('|');
  const [lastFiltersKey, setLastFiltersKey] = useState(filtersKey);
  useEffect(() => {
    // Mudou busca ou filtro: volta para a página 1.
    if (filtersKey !== lastFiltersKey) { setLastFiltersKey(filtersKey); table.resetPage(); }
  }, [filtersKey, lastFiltersKey, table]);

  const { data: list, isLoading, isError, refetch } = useQuery({
    queryKey: ['patients', clinicId, filtersKey, table.sort, table.dir, table.page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('patient_list', {
        p_search: debouncedSearch || null,
        p_status: statusFilter,
        p_anamnese: anamneseFilter,
        p_treatment_id: treatmentFilter === 'all' ? null : treatmentFilter,
        p_contract_from: contractDateStart || null,
        p_contract_to: contractDateEnd || null,
        p_order: table.sort,
        p_dir: table.dir,
        p_limit: PAGE_SIZE,
        p_offset: (table.page - 1) * PAGE_SIZE,
      });
      if (error) throw error;
      return data as unknown as PatientListResult;
    },
    enabled: !!clinicId,
  });
  const patients = list?.rows ?? [];

  const { data: treatmentOptions = [] } = useQuery({
    queryKey: ['patients-treatment-options', clinicId],
    queryFn: async () => {
      const { data, error } = await supabase.from('treatments').select('id, name').eq('clinic_id', clinicId!).order('name');
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!clinicId,
  });

  const formatDate = (value?: string | null) => {
    if (!value) return null;
    return new Intl.DateTimeFormat('pt-BR').format(new Date(value));
  };

  const getAnamneseSupportingText = (p: PatientListRow) => {
    if (!p.anamnese_at) return anamneseStatusHint.none;
    const uploadedLabel = formatDate(p.anamnese_at);
    if (p.anamnese_status === 'valid') return `Última atualização em ${uploadedLabel}.`;
    if (p.anamnese_status === 'expiring') return `Última atualização em ${uploadedLabel}. Planeje a renovação.`;
    return `Última atualização em ${uploadedLabel}. Atualização recomendada.`;
  };

  const saveMutation = useMutation({
    mutationFn: async (data: PatientForm) => {
      if (!clinicId) throw new Error('Clínica não encontrada');

      // Handle payer creation if not self-payer
      let payerId: string | null = null;
      if (!payerData.is_self_payer) {
        if (payerData.payer_id) {
          payerId = payerData.payer_id;
        } else if (payerData.new_payer) {
          if (!payerData.new_payer.name.trim()) throw new Error('Nome do pagador é obrigatório');
          if (!payerData.new_payer.cpf.trim()) throw new Error('CPF do pagador é obrigatório');
          const { data: newPayer, error: payerError } = await supabase
            .from('payers')
            .insert({
              clinic_id: clinicId,
              name: payerData.new_payer.name.trim(),
              cpf: payerData.new_payer.cpf.trim(),
              birth_date: payerData.new_payer.birth_date || null,
            })
            .select('id')
            .single();
          if (payerError) throw payerError;
          payerId = (newPayer).id;
        }
      }

      const payload = {
        ...data,
        clinic_id: clinicId,
        date_of_birth: data.date_of_birth || null,
        email: data.email || null,
        phone: data.phone.trim() || null,
        cpf: onlyDigits(data.cpf) || null,
        gender: data.gender || null,
        zip_code: data.zip_code || null,
        address: data.address || null,
        address_number: data.address_number.trim() || null,
        address_complement: data.address_complement.trim() || null,
        city: data.city || null,
        state: data.state || null,
        notes: data.notes || null,
        is_self_payer: payerData.is_self_payer,
        payer_id: payerId,
      };

      if (editingId) {
        const { error } = await supabase.from('patients').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        // Auto-create payer from patient data if self-payer
        if (payerData.is_self_payer) {
          const { data: autoPayer, error: autoErr } = await supabase
            .from('payers')
            .insert({
              clinic_id: clinicId,
              name: data.full_name.trim(),
              cpf: onlyDigits(data.cpf) || null,
              email: data.email?.trim() || null,
              phone: data.phone?.trim() || null,
              birth_date: data.date_of_birth || null,
            })
            .select('id')
            .single();
          if (!autoErr && autoPayer) {
            payload.payer_id = (autoPayer).id;
          }
        }
        const { error } = await supabase.from('patients').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      setDialogOpen(false);
      setEditingId(null);
      setForm(emptyForm);
      setPayerData(defaultPayerData);
      toast({ title: editingId ? 'Paciente atualizado!' : 'Paciente criado!' });
    },
    onError: (err: Error) => {
      toast({ title: 'Erro ao salvar', description: patientSaveErrorMessage(err), variant: 'destructive' });
    },
  });

  const openEdit = (patient: Tables<'patients'>) => {
    setEditingId(patient.id);
    setForm({
      full_name: patient.full_name || '',
      email: patient.email || '',
      phone: patient.phone || '',
      cpf: patient.cpf || '',
      date_of_birth: patient.date_of_birth || '',
      gender: patient.gender || '',
      zip_code: patient.zip_code || '',
      address: patient.address || '',
      address_number: patient.address_number || '',
      address_complement: patient.address_complement || '',
      city: patient.city || '',
      state: patient.state || '',
      notes: patient.notes || '',
    });
    setFieldErrors({});
    duplicates.reset();
    setPayerData({
      is_self_payer: patient.is_self_payer ?? true,
      payer_id: patient.payer_id || null,
    });
    setDialogOpen(true);
  };

  const openNew = () => {
    setEditingId(null);
    setForm(emptyForm);
    setPayerData(defaultPayerData);
    setFieldErrors({});
    duplicates.reset();
    setDialogOpen(true);
  };

  // ?openNew=1 (ação rápida da busca) abre o cadastro.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('openNew') !== '1') return;
    params.delete('openNew');
    window.history.replaceState(null, '', `${window.location.pathname}${params.toString() ? `?${params}` : ''}`);
    openNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      toast({ title: 'Nome é obrigatório', variant: 'destructive' });
      return;
    }
    const errors = validatePatientFields(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      toast({ title: 'Confira os campos destacados', description: Object.values(errors).join(' '), variant: 'destructive' });
      return;
    }
    try {
      setCheckingDuplicates(true);
      if (!(await duplicates.canSave(form.cpf, form.phone))) return;
    } catch (err) {
      toast({ title: 'Não foi possível checar duplicidade', description: patientSaveErrorMessage(err), variant: 'destructive' });
      return;
    } finally {
      setCheckingDuplicates(false);
    }
    saveMutation.mutate(form);
  };

  const checkDuplicatesOnBlur = () => {
    duplicates.check(form.cpf, form.phone).catch(() => undefined);
  };

  const handleCepChange = async (value: string) => {
    const zipCode = formatCep(value);
    setForm((current) => ({ ...current, zip_code: zipCode }));

    if (zipCode.replace(/\D/g, '').length !== 8) return;

    try {
      const address = await lookupCepAddress(zipCode);
      if (!address) {
        toast({ title: 'CEP não encontrado', variant: 'destructive' });
        return;
      }
      setForm((current) => {
        if (current.zip_code.replace(/\D/g, '') !== zipCode.replace(/\D/g, '')) return current;
        return {
          ...current,
          zip_code: address.zip_code,
          address: address.address || current.address,
          city: address.city || current.city,
          state: address.state || current.state,
        };
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Não foi possível consultar o CEP.';
      toast({ title: 'Erro ao consultar CEP', description: message, variant: 'destructive' });
    }
  };

  const initials = (name: string) =>
    name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();

  return (
    <div>
      <PageHeader title="Pacientes" description="Gerencie os pacientes da clínica">
        <BrandButton onClick={openNew}>
          <Plus className="w-4 h-4" />
          Novo Paciente
        </BrandButton>
      </PageHeader>

      {/* Filtros: busca + seletores + período do contrato */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:min-w-[240px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, e-mail, telefone ou CPF"
            className="h-10 pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <MobileFilters activeCount={(statusFilter !== 'all' ? 1 : 0) + (treatmentFilter !== 'all' ? 1 : 0) + (contractDateStart || contractDateEnd ? 1 : 0)}>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-36 h-10">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="active">Ativos</SelectItem>
            <SelectItem value="inactive">Inativos</SelectItem>
            <SelectItem value="completed">Concluídos</SelectItem>
            <SelectItem value="pending">Pendentes</SelectItem>
          </SelectContent>
        </Select>
        <Select value={treatmentFilter} onValueChange={setTreatmentFilter}>
          <SelectTrigger className="w-full sm:w-52 h-10">
            <SelectValue placeholder="Tratamento" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos tratamentos</SelectItem>
            {treatmentOptions.map((option) => (
              <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={`flex h-10 w-full items-center gap-2 rounded-md border px-3 text-sm sm:w-auto ${contractDateStart || contractDateEnd ? 'border-primary/50 bg-primary/5 text-foreground' : 'border-input bg-background text-muted-foreground'}`}
            >
              <CalendarRange className="h-4 w-4" />
              {contractDateStart || contractDateEnd
                ? `Contrato: ${contractDateStart ? contractDateStart.split('-').reverse().join('/') : '…'} – ${contractDateEnd ? contractDateEnd.split('-').reverse().join('/') : '…'}`
                : 'Período do contrato'}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 space-y-3">
            <p className="text-sm font-medium">Contrato assinado entre</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs text-muted-foreground">De
                <Input type="date" value={contractDateStart} onChange={(e) => setContractDateStart(e.target.value)} />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">Até
                <Input type="date" value={contractDateEnd} onChange={(e) => setContractDateEnd(e.target.value)} />
              </label>
            </div>
            {(contractDateStart || contractDateEnd) && (
              <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => { setContractDateStart(''); setContractDateEnd(''); }}>
                Limpar período
              </button>
            )}
          </PopoverContent>
        </Popover>
        </MobileFilters>
      </div>

      {/* Anamnese: abas compactas com contagem (substituem os cartões grandes) */}
      {list && list.counts.all > 0 && (
        <div className="-mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div role="tablist" aria-label="Filtrar por anamnese" className="inline-flex min-w-max gap-1.5">
            {(['all', 'none', 'valid', 'expiring', 'expired'] as const).map((status) => {
              const active = anamneseFilter === status;
              const count = list.counts[status];
              const dot = { all: 'bg-muted-foreground/40', none: 'bg-muted-foreground', valid: 'bg-success', expiring: 'bg-warning', expired: 'bg-destructive' }[status];
              const alert = (status === 'expired' || status === 'none' || status === 'expiring') && count > 0;
              return (
                <button
                  key={status}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={status === 'all' ? 'Todos os pacientes' : anamneseStatusHint[status]}
                  onClick={() => setAnamneseFilter(status)}
                  className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-card text-foreground hover:border-primary/40'
                  }`}
                >
                  {!active && <span className={`h-2 w-2 rounded-full ${dot}`} />}
                  {status === 'all' ? 'Todos' : anamneseStatusLabel[status]}
                  <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? 'bg-white/20' : alert ? (status === 'expired' ? 'bg-destructive/10 text-destructive' : 'bg-warning/15 text-warning') : 'bg-muted text-muted-foreground'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <DataTable<PatientListRow>
        caption="Pacientes"
        loading={isLoading}
        error={isError}
        onRetry={() => refetch()}
        rows={patients}
        rowKey={(p) => p.id}
        total={list?.total ?? 0}
        page={table.page}
        onPage={table.setPage}
        sort={table.sort}
        dir={table.dir}
        onSort={(k, d) => table.toggleSort(k as 'name' | 'last_visit' | 'created_at', d)}
        onRowClick={(p) => navigate(`/clinic/patients/${p.id}`)}
        empty={{
          title: search || statusFilter !== 'all' || anamneseFilter !== 'all' || treatmentFilter !== 'all' || contractDateStart || contractDateEnd
            ? 'Nenhum paciente com esses filtros' : 'Nenhum paciente ainda',
          description: search ? 'Tente outro nome, telefone ou o CPF completo.' : 'Cadastre o primeiro paciente para começar.',
          action: !search ? <BrandButton onClick={openNew}><Plus className="w-4 h-4" />Novo paciente</BrandButton> : undefined,
        }}
        actions={[
          { label: 'Ver ficha', icon: <Eye className="w-4 h-4" />, onSelect: (p) => navigate(`/clinic/patients/${p.id}`) },
          { label: 'Editar', icon: <Edit className="w-4 h-4" />, onSelect: (p) => openEdit(p as unknown as Tables<'patients'>) },
        ]}
        columns={[
          {
            key: 'name', header: 'Paciente', sortable: true,
            cell: (p) => (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 shrink-0 rounded-full gradient-primary flex items-center justify-center text-primary-foreground font-semibold text-xs">{initials(p.full_name)}</div>
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{p.full_name}</p>
                  {p.email && <p className="text-xs text-muted-foreground">{p.email}</p>}
                </div>
              </div>
            ),
          },
          { key: 'phone', header: 'Telefone', cell: (p) => <span className="text-muted-foreground">{p.phone || '—'}</span> },
          { key: 'last_visit', header: 'Última visita', sortable: true, defaultDir: 'desc', cell: (p) => <span className="text-muted-foreground">{formatDate(p.last_visit) ?? '—'}</span> },
          { key: 'status', header: 'Status', cell: (p) => <StatusBadge domain="patient" status={p.status} /> },
          {
            key: 'anamnese', header: 'Anamnese',
            cell: (p) => (
              <div className="space-y-1">
                <AnamneseBadge status={p.anamnese_status} />
                <p className="text-xs text-muted-foreground">{getAnamneseSupportingText(p)}</p>
              </div>
            ),
          },
          { key: 'created_at', header: 'Cadastro', sortable: true, defaultDir: 'desc', cell: (p) => <span className="text-muted-foreground">{formatDate(p.created_at)}</span> },
        ]}
        mobileCard={(p) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-sm text-foreground">{p.full_name}</p>
                {p.phone && <p className="flex items-center gap-1 text-xs text-muted-foreground"><Phone className="w-3 h-3" />{p.phone}</p>}
              </div>
              <StatusBadge domain="patient" status={p.status} />
            </div>
            <div className="flex items-center gap-2">
              <AnamneseBadge status={p.anamnese_status} />
              {p.last_visit && <span className="text-xs text-muted-foreground">Última visita {formatDate(p.last_visit)}</span>}
            </div>
          </div>
        )}
      />

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Paciente' : 'Novo Paciente'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Nome completo *</Label>
              <Input value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>E-mail</Label>
                <Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Telefone *</Label>
                <Input
                  value={form.phone}
                  onChange={e => setForm({ ...form, phone: formatPhone(e.target.value) })}
                  onBlur={checkDuplicatesOnBlur}
                  placeholder="(11) 99999-9999"
                  inputMode="tel"
                  aria-invalid={!!fieldErrors.phone}
                  className={fieldErrors.phone ? 'border-destructive' : undefined}
                />
                {fieldErrors.phone && <p className="text-xs text-destructive">{fieldErrors.phone}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>CPF *</Label>
                <Input
                  value={formatCpf(form.cpf)}
                  onChange={e => setForm({ ...form, cpf: formatCpf(e.target.value) })}
                  onBlur={checkDuplicatesOnBlur}
                  placeholder="000.000.000-00"
                  inputMode="numeric"
                  aria-invalid={!!fieldErrors.cpf}
                  className={fieldErrors.cpf ? 'border-destructive' : undefined}
                />
                {fieldErrors.cpf && <p className="text-xs text-destructive">{fieldErrors.cpf}</p>}
              </div>
              <div className="space-y-2">
                <Label>Data de nascimento *</Label>
                <Input
                  type="date"
                  value={form.date_of_birth}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={e => setForm({ ...form, date_of_birth: e.target.value })}
                  aria-invalid={!!fieldErrors.date_of_birth}
                  className={fieldErrors.date_of_birth ? 'border-destructive' : undefined}
                  required
                />
                {fieldErrors.date_of_birth && <p className="text-xs text-destructive">{fieldErrors.date_of_birth}</p>}
              </div>
            </div>
            <PatientDuplicateAlert cpfMatch={duplicates.cpfMatch} phoneMatches={duplicates.phoneMatches} />
            <div className="space-y-2">
              <Label>Gênero</Label>
              <Select value={form.gender} onValueChange={v => setForm({ ...form, gender: v })}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="female">Feminino</SelectItem>
                  <SelectItem value="male">Masculino</SelectItem>
                  <SelectItem value="other">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <PayerSection value={payerData} onChange={setPayerData} patientName={form.full_name} />
            <div className="rounded-lg border p-4 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Endereço</h3>
                <p className="text-xs text-muted-foreground mt-1">Dados complementares usados na ficha do paciente e na formalização do contrato.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>CEP</Label>
                  <Input value={form.zip_code} onChange={e => handleCepChange(e.target.value)} placeholder="00000-000" />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Rua e bairro</Label>
                  <Input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Rua, bairro" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>Número{form.address.trim() ? ' *' : ''}</Label>
                  <Input
                    value={form.address_number}
                    onChange={e => setForm({ ...form, address_number: e.target.value })}
                    placeholder="123 ou S/N"
                    aria-invalid={!!fieldErrors.address_number}
                    className={fieldErrors.address_number ? 'border-destructive' : undefined}
                  />
                  {fieldErrors.address_number && <p className="text-xs text-destructive">{fieldErrors.address_number}</p>}
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Complemento</Label>
                  <Input value={form.address_complement} onChange={e => setForm({ ...form, address_complement: e.target.value })} placeholder="Apto, bloco, casa..." />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2 sm:col-span-2">
                  <Label>Cidade</Label>
                  <Input value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>UF</Label>
                  <Input value={form.state} onChange={e => setForm({ ...form, state: e.target.value.toUpperCase().slice(0, 2) })} placeholder="SP" maxLength={2} />
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Observações</Label>
              <Textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={3} />
            </div>
            <div className="flex gap-3 pt-2">
              <BrandButton type="button" variant="outline" onClick={() => setDialogOpen(false)} className="flex-1">
                Cancelar
              </BrandButton>
              <BrandButton type="submit" className="flex-1" disabled={saveMutation.isPending || checkingDuplicates}>
                {saveMutation.isPending ? 'Salvando...' : checkingDuplicates ? 'Verificando...' : editingId ? 'Atualizar' : 'Cadastrar'}
              </BrandButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
