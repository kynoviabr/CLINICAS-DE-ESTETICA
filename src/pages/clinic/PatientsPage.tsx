import { useState, useEffect } from 'react';
import { useUrlState } from '@/hooks/useUrlState';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useBranding } from '@/contexts/BrandingContext';
import { PageHeader } from '@/components/ui/page-header';
import { BrandButton } from '@/components/ui/brand-button';
import { BrandBadge, type BadgeStatus } from '@/components/ui/brand-badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Plus, Search, MoreHorizontal, Phone, Mail, Edit, Eye, CalendarRange } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MobileFilters } from '@/components/ui/mobile-filters';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { AnamneseBadge, getAnamneseStatus, type AnamneseStatus } from '@/components/patient/AnamneseSection';
import PayerSection, { type PayerData } from '@/components/patient/PayerSection';
import { formatCep, lookupCepAddress } from '@/lib/cep';
import { flattenContractTreatments, type ContractTreatmentRow } from '@/lib/patients/contractTreatments';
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
  const { data: patients = [], isLoading } = useQuery({
    queryKey: ['patients', clinicId, search, statusFilter],
    queryFn: async () => {
      if (!clinicId) return [];
      let q = supabase
        .from('patients')
        .select('*')
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: false });

      if (statusFilter !== 'all') {
        q = q.eq('status', statusFilter as Enums<'patient_status'>);
      }

      const { data, error } = await q.limit(100);
      if (error) throw error;
      return data;
    },
    enabled: !!clinicId,
  });

  const { data: patientContracts = [] } = useQuery({
    queryKey: ['patient-contracts-filter-map', clinicId],
    queryFn: async () => {
      if (!clinicId) return [];
      // Tratamentos do contrato vêm dos itens da proposta que originou o contrato.
      const { data, error } = await supabase
        .from('contracts')
        .select('patient_id, created_at, proposals(proposal_items(treatment_id, treatments(name)))')
        .eq('clinic_id', clinicId);
      if (error) throw error;
      return flattenContractTreatments(data || []);
    },
    enabled: !!clinicId,
  });

  // Fetch latest anamnese per patient
  const { data: anamneses = [] } = useQuery({
    queryKey: ['patient-anamneses-list', clinicId],
    queryFn: async () => {
      if (!clinicId) return [];
      const { data } = await supabase
        .from('patient_anamneses')
        .select('patient_id, uploaded_at')
        .eq('clinic_id', clinicId)
        .order('uploaded_at', { ascending: false });
      return data || [];
    },
    enabled: !!clinicId,
  });

  const { data: validityDays = 45 } = useQuery({
    queryKey: ['anamnese-validity', clinicId],
    queryFn: async () => {
      const { data } = await supabase
        .from('clinic_settings')
        .select('value')
        .eq('clinic_id', clinicId)
        .eq('key', 'anamnese_validity_days')
        .maybeSingle();
      return data ? parseInt((data).value) || 45 : 45;
    },
    enabled: !!clinicId,
  });

  // Build anamnese map (latest per patient)
  const anamneseMap: Record<string, string> = {};
  anamneses.forEach((a) => {
    if (!anamneseMap[a.patient_id]) anamneseMap[a.patient_id] = a.uploaded_at;
  });

  const getPatientAnamneseStatus = (patientId: string): AnamneseStatus => {
    return getAnamneseStatus(anamneseMap[patientId], validityDays);
  };

  const formatDate = (value?: string) => {
    if (!value) return null;
    return new Intl.DateTimeFormat('pt-BR').format(new Date(value));
  };

  const getAnamneseSupportingText = (patientId: string) => {
    const uploadedAt = anamneseMap[patientId];
    const status = getPatientAnamneseStatus(patientId);

    if (!uploadedAt) {
      return anamneseStatusHint.none;
    }

    const uploadedLabel = formatDate(uploadedAt);
    if (status === 'valid') {
      return `Última atualização em ${uploadedLabel}.`;
    }

    if (status === 'expiring') {
      return `Última atualização em ${uploadedLabel}. Planeje a renovação.`;
    }

    return `Última atualização em ${uploadedLabel}. Atualização recomendada.`;
  };

  // Filter patients by anamnese status
  const normalizeDigits = (value?: string | null) => (value || '').replace(/\D/g, '');
  const normalizedSearch = search.trim().toLowerCase();
  const normalizedSearchDigits = normalizeDigits(search);

  const patientContractMeta = patientContracts.reduce<Record<string, { treatments: Set<string>; contractDates: string[] }>>((acc, row: ContractTreatmentRow) => {
    const patientId = row?.contracts?.patient_id;
    if (!patientId) return acc;
    if (!acc[patientId]) {
      acc[patientId] = { treatments: new Set<string>(), contractDates: [] };
    }
    const treatmentId = row?.treatment_id;
    if (treatmentId) acc[patientId].treatments.add(treatmentId);
    if (row?.contracts?.created_at) acc[patientId].contractDates.push(row.contracts.created_at);
    return acc;
  }, {});

  // Todos os filtros, menos o de anamnese (os cards contam sobre esta lista).
  const patientsBeforeAnamnese = patients.filter(p => {
    const fullName = (p.full_name || '').toLowerCase();
    const email = (p.email || '').toLowerCase();
    const phone = normalizeDigits(p.phone);
    const cpf = normalizeDigits(p.cpf);

    const matchSearch = !normalizedSearch ||
      fullName.includes(normalizedSearch) ||
      email.includes(normalizedSearch) ||
      phone.includes(normalizedSearchDigits) ||
      cpf.includes(normalizedSearchDigits);

    if (!matchSearch) return false;

    const contractMeta = patientContractMeta[p.id];
    if (treatmentFilter !== 'all') {
      if (!contractMeta || !contractMeta.treatments.has(treatmentFilter)) return false;
    }

    if (contractDateStart || contractDateEnd) {
      if (!contractMeta || contractMeta.contractDates.length === 0) return false;
      const hasDateInRange = contractMeta.contractDates.some((dateValue) => {
        const date = new Date(dateValue);
        if (Number.isNaN(date.getTime())) return false;
        if (contractDateStart && date < new Date(`${contractDateStart}T00:00:00`)) return false;
        if (contractDateEnd && date > new Date(`${contractDateEnd}T23:59:59`)) return false;
        return true;
      });
      if (!hasDateInRange) return false;
    }

    return true;
  });

  const filteredPatients = anamneseFilter === 'all'
    ? patientsBeforeAnamnese
    : patientsBeforeAnamnese.filter((p) => getPatientAnamneseStatus(p.id) === anamneseFilter);


  const treatmentOptions = patientContracts.reduce<Array<{ id: string; name: string }>>((acc, row: ContractTreatmentRow) => {
    if (!row?.treatment_id || !row?.treatments?.name) return acc;
    if (acc.some((item) => item.id === row.treatment_id)) return acc;
    acc.push({ id: row.treatment_id, name: row.treatments.name });
    return acc;
  }, []).sort((a, b) => a.name.localeCompare(b.name));

  const anamneseCounts = patientsBeforeAnamnese.reduce<Record<AnamneseStatus, number>>((acc, patient) => {
    const status = getPatientAnamneseStatus(patient.id);
    acc[status] += 1;
    return acc;
  }, { none: 0, valid: 0, expiring: 0, expired: 0 });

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
      {!isLoading && patients.length > 0 && (
        <div className="-mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div role="tablist" aria-label="Filtrar por anamnese" className="inline-flex min-w-max gap-1.5">
            {(['all', 'none', 'valid', 'expiring', 'expired'] as const).map((status) => {
              const active = anamneseFilter === status;
              const count = status === 'all' ? patientsBeforeAnamnese.length : anamneseCounts[status];
              const dot = { all: 'bg-muted-foreground/40', none: 'bg-slate-400', valid: 'bg-emerald-500', expiring: 'bg-amber-500', expired: 'bg-rose-500' }[status];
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
                  <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? 'bg-white/20' : alert ? (status === 'expired' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800') : 'bg-muted text-muted-foreground'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Loading */}
      {isLoading && (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="bg-card rounded-xl shadow-card p-4 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-muted" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-muted rounded w-1/3" />
                  <div className="h-3 bg-muted rounded w-1/4" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && filteredPatients.length === 0 && (
        <div className="text-center py-16 animate-fade-in">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <Search className="w-8 h-8 text-primary" />
          </div>
          <h3 className="text-lg font-semibold text-foreground mb-1">Nenhum paciente encontrado</h3>
          <p className="text-sm text-muted-foreground mb-4">
            {search ? 'Tente uma busca diferente' : 'Comece cadastrando seu primeiro paciente'}
          </p>
          {!search && (
            <BrandButton onClick={openNew}>
              <Plus className="w-4 h-4" />
              Novo Paciente
            </BrandButton>
          )}
        </div>
      )}

      {/* Mobile Cards */}
      {!isLoading && filteredPatients.length > 0 && (
        <>
          <div className="space-y-3 md:hidden">
            {filteredPatients.map(p => (
              <div key={p.id} className="bg-card rounded-xl shadow-card p-4 animate-fade-in" onClick={() => navigate(`/clinic/patients/${p.id}`)}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center text-primary-foreground font-semibold text-sm">
                      {initials(p.full_name)}
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-foreground">{p.full_name}</p>
                      {p.email && <p className="text-xs text-muted-foreground">{p.email}</p>}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <BrandBadge status={p.status as BadgeStatus} />
                    <AnamneseBadge status={getPatientAnamneseStatus(p.id)} />
                  </div>
                </div>
                <div className="rounded-xl border bg-secondary/30 px-3 py-2">
                  <p className="text-xs font-medium text-foreground">
                    {anamneseStatusLabel[getPatientAnamneseStatus(p.id)]}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {getAnamneseSupportingText(p.id)}
                  </p>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground mt-3 pt-3 border-t">
                  {p.phone && (
                    <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{p.phone}</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-card rounded-xl shadow-card overflow-hidden animate-fade-in">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-secondary/50">
                  <th className="text-left text-xs font-semibold text-muted-foreground px-4 py-3">Paciente</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground px-4 py-3">Telefone</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground px-4 py-3">CPF</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground px-4 py-3">Status</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground px-4 py-3">Anamnese</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filteredPatients.map(p => (
                  <tr key={p.id} className="border-b last:border-0 hover:bg-secondary/30 transition-colors cursor-pointer" onClick={() => navigate(`/clinic/patients/${p.id}`)}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full gradient-primary flex items-center justify-center text-primary-foreground font-semibold text-xs">
                          {initials(p.full_name)}
                        </div>
                        <div>
                          <p className="font-medium text-sm text-foreground">{p.full_name}</p>
                          {p.email && <p className="text-xs text-muted-foreground">{p.email}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{p.phone || '—'}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{p.cpf || '—'}</td>
                    <td className="px-4 py-3">
                      <BrandBadge status={p.status as BadgeStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        <AnamneseBadge status={getPatientAnamneseStatus(p.id)} />
                        <p className="text-xs text-muted-foreground">
                          {getAnamneseSupportingText(p.id)}
                        </p>
                      </div>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger className="p-1 rounded hover:bg-secondary text-muted-foreground">
                          <MoreHorizontal className="w-4 h-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => navigate(`/clinic/patients/${p.id}`)}>
                            <Eye className="w-4 h-4 mr-2" /> Ver detalhes
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openEdit(p)}>
                            <Edit className="w-4 h-4 mr-2" /> Editar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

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
