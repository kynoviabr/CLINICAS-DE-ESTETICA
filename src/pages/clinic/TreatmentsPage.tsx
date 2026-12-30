import { costItemsForCategory, defaultCostLines } from '@/lib/costs/categoryFilter';
import { useState } from 'react';
import { useUrlState } from '@/hooks/useUrlState';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useBranding } from '@/contexts/BrandingContext';
import { useUserRole } from '@/hooks/useUserRole';
import { PageHeader } from '@/components/ui/page-header';
import { BrandButton } from '@/components/ui/brand-button';
import { Button } from '@/components/ui/button';
import { BrandBadge } from '@/components/ui/brand-badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Plus, Search, Edit, Stethoscope, Trash2, DollarSign, Copy } from 'lucide-react';
import { formatServiceCode, normalizeServiceCode } from '@/lib/finance/fiscal';
import CombosTab from '@/components/treatments/CombosTab';
import { AFTERCARE_DISCLAIMER, AFTERCARE_TEMPLATES } from '@/lib/aftercare/templates';
import { suggestSurveyDays } from '@/lib/survey/survey';
import type { Tables } from '@/integrations/supabase/types';

interface TreatmentForm {
  name: string;
  category_id: string;
  description: string;
  price: string;
  default_price: string;
  min_price: string;
  duration_minutes: string;
  maintenance_days: string;
  num_sessions: string;
  renewal_enabled: boolean;
  renewal_trigger_days: string;
  price_display: string; // 'default' = padrão da clínica
  requires_evaluation: boolean;
  ai_bookable: boolean;
  professional_ids: string[];
  aftercare_text: string;
  survey_days: string;
  unit_cost_item_id: string; // vazio = preço fechado
  unit_label: string;
  fiscal_service_code: string; // vazio = padrão da clínica
}

interface CostLineItem {
  id?: string;
  cost_item_id: string;
  quantity: string;
}

const emptyForm: TreatmentForm = {
  name: '', category_id: '', description: '', price: '',
  default_price: '', min_price: '', duration_minutes: '60', maintenance_days: '', num_sessions: '1',
  renewal_enabled: true, renewal_trigger_days: '7',
  price_display: 'default', requires_evaluation: false, ai_bookable: true, professional_ids: [], aftercare_text: '', survey_days: '',
  unit_cost_item_id: '', unit_label: 'ml', fiscal_service_code: '',
};

const PRICE_DISPLAY_OPTIONS = [
  { value: 'default', label: 'Padrão da clínica' },
  { value: 'exact', label: 'Informar o preço' },
  { value: 'from', label: 'Dizer "a partir de"' },
  { value: 'hidden', label: 'Só após avaliação' },
];

interface TreatmentsPageProps {
  embedded?: boolean;
  readOnly?: boolean;
}

export default function TreatmentsPage({ embedded = false, readOnly = false }: TreatmentsPageProps = {}) {
  const { clinicId } = useBranding();
  const { role } = useUserRole();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  // Inativos ficam escondidos: a clínica desativa o que não faz para não poluir a lista.
  const [showInactive, setShowInactive] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TreatmentForm>(emptyForm);
  const [costLines, setCostLines] = useState<CostLineItem[]>([]);

  const isAdmin = role === 'admin';
  const canManage = isAdmin && !readOnly;

  const { data: treatments = [], isLoading } = useQuery({
    queryKey: ['treatments', clinicId, search, categoryFilter],
    queryFn: async () => {
      if (!clinicId) return [];
      let q = supabase.from('treatments').select('*, treatment_categories(name)').eq('clinic_id', clinicId).order('name');
      if (search) q = q.ilike('name', `%${search}%`);
      if (categoryFilter === 'uncategorized') {
        q = q.is('category_id', null);
      } else if (categoryFilter !== 'all') {
        q = q.eq('category_id', categoryFilter);
      }
      const { data } = await q;
      return data || [];
    },
    enabled: !!clinicId,
  });

  // Profissionais ativos e quem faz cada tratamento (a agenda e a IA só oferecem horários de quem faz).
  const { data: professionals = [] } = useQuery({
    queryKey: ['professionals-active', clinicId],
    queryFn: async () => {
      if (!clinicId) return [];
      const { data } = await supabase.from('professionals').select('id, full_name').eq('clinic_id', clinicId).eq('status', 'active').order('full_name');
      return data || [];
    },
    enabled: !!clinicId,
  });
  const { data: links = [] } = useQuery({
    queryKey: ['professional-treatments', clinicId],
    queryFn: async () => {
      if (!clinicId) return [];
      const { data } = await supabase.from('professional_treatments').select('professional_id, treatment_id, professionals!inner(clinic_id)')
        .eq('professionals.clinic_id', clinicId).eq('status', 'active');
      return (data || []) as { professional_id: string; treatment_id: string }[];
    },
    enabled: !!clinicId,
  });
  const prosOf = (treatmentId: string) => links.filter((l) => l.treatment_id === treatmentId).map((l) => l.professional_id);

  const { data: categories = [] } = useQuery({
    queryKey: ['treatment-categories-active', clinicId],
    queryFn: async () => {
      if (!clinicId) return [];
      const { data } = await supabase.from('treatment_categories').select('*').eq('clinic_id', clinicId).eq('status', 'active').order('name');
      return data || [];
    },
    enabled: !!clinicId,
  });

  const { data: costItems = [] } = useQuery({
    queryKey: ['cost-items-active', clinicId],
    queryFn: async () => {
      if (!clinicId || !canManage) return [];
      const { data } = await supabase.from('cost_items').select('*').eq('clinic_id', clinicId).eq('status', 'active').order('name');
      return data || [];
    },
    enabled: !!clinicId && canManage,
  });

  const visibleTreatments = showInactive ? treatments : treatments.filter((t) => t.is_active);
  const hiddenInactive = treatments.length - treatments.filter((t) => t.is_active).length;

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from('treatments').update({ is_active: active }).eq('id', id).eq('clinic_id', clinicId!);
      if (error) throw error;
    },
    onSuccess: (_data, { active }) => {
      qc.invalidateQueries({ queryKey: ['treatments'] });
      toast({
        title: active ? 'Tratamento ativado' : 'Tratamento desativado',
        description: active
          ? 'Ele volta a aparecer na lista, na agenda, nas propostas e nos combos.'
          : 'Ele sai da lista e deixa de ser oferecido na agenda, nas propostas e nos combos. Use "Mostrar inativos" para reativar.',
      });
    },
    onError: (err: Error) => {
      toast({ title: 'Não foi possível alterar o tratamento', description: err.message, variant: 'destructive' });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (data: TreatmentForm) => {
      const payload = {
        name: data.name,
        category_id: data.category_id || null,
        description: data.description || null,
        price: parseFloat(data.price) || 0,
        default_price: data.default_price ? parseFloat(data.default_price) : null,
        min_price: data.min_price ? parseFloat(data.min_price) : null,
        duration_minutes: parseInt(data.duration_minutes) || 60,
        maintenance_days: data.maintenance_days ? Math.min(730, Math.max(7, parseInt(data.maintenance_days) || 0)) : null,
        num_sessions: parseInt(data.num_sessions) || 1,
        renewal_enabled: data.renewal_enabled,
        renewal_trigger_days: Math.max(1, parseInt(data.renewal_trigger_days) || 7),
        price_display: data.price_display === 'default' ? null : data.price_display,
        requires_evaluation: data.requires_evaluation,
        aftercare_text: data.aftercare_text.trim() ? data.aftercare_text.trim().slice(0, 2000) : null,
        survey_days: (() => { const d = parseInt(data.survey_days); return d >= 1 && d <= 180 ? d : null; })(),
        ai_bookable: data.ai_bookable,
        fiscal_service_code: normalizeServiceCode(data.fiscal_service_code),
        // Só vale se o produto estiver na lista de materiais.
        ...(canManage ? {
          unit_cost_item_id: costLines.some((l) => l.cost_item_id === data.unit_cost_item_id && parseFloat(l.quantity) > 0) ? data.unit_cost_item_id : null,
          unit_label: data.unit_label.trim() || 'ml',
        } : {}),
        clinic_id: clinicId!,
      };

      let treatmentId = editingId;

      if (editingId) {
        const { error } = await supabase.from('treatments').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { data: inserted, error } = await supabase.from('treatments').insert(payload).select('id').single();
        if (error) throw error;
        treatmentId = inserted.id;
      }

      // Quem faz este tratamento
      if (canManage && treatmentId) {
        const current = prosOf(treatmentId);
        const remove = current.filter((id) => !data.professional_ids.includes(id));
        const add = data.professional_ids.filter((id) => !current.includes(id));
        if (remove.length) {
          const { error } = await supabase.from('professional_treatments').delete().eq('treatment_id', treatmentId).in('professional_id', remove);
          if (error) throw error;
        }
        if (add.length) {
          const { error } = await supabase.from('professional_treatments')
            .upsert(add.map((professional_id) => ({ professional_id, treatment_id: treatmentId!, status: 'active' })), { onConflict: 'professional_id,treatment_id' });
          if (error) throw error;
        }
      }

      // Save cost composition (admin only)
      if (canManage && treatmentId) {
        // Delete existing
        await supabase.from('treatment_cost_items').delete().eq('treatment_id', treatmentId);
        // Insert new
        if (costLines.length > 0) {
          const items = costLines.filter(l => l.cost_item_id && parseFloat(l.quantity) > 0).map(l => ({
            treatment_id: treatmentId!,
            cost_item_id: l.cost_item_id,
            quantity: parseFloat(l.quantity) || 1,
          }));
          if (items.length > 0) {
            const { error } = await supabase.from('treatment_cost_items').insert(items);
            if (error) throw error;
          }
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['treatments'] });
      qc.invalidateQueries({ queryKey: ['professional-treatments'] });
      setDialogOpen(false);
      setEditingId(null);
      setForm(emptyForm);
      setCostLines([]);
      toast({ title: editingId ? 'Tratamento atualizado!' : 'Tratamento criado!' });
    },
    onError: (err: Error) => toast({ title: 'Erro', description: err.message, variant: 'destructive' }),
  });

  const openEdit = async (t: Tables<'treatments'>) => {
    setEditingId(t.id);
    setForm({
      name: t.name,
      category_id: t.category_id || '',
      description: t.description || '',
      price: String(t.price),
      default_price: t.default_price ? String(t.default_price) : '',
      min_price: t.min_price ? String(t.min_price) : '',
      duration_minutes: String(t.duration_minutes),
      maintenance_days: t.maintenance_days ? String(t.maintenance_days) : '',
      num_sessions: String(t.num_sessions),
      renewal_enabled: t.renewal_enabled ?? true,
      renewal_trigger_days: String(t.renewal_trigger_days ?? 7),
      price_display: t.price_display || 'default',
      aftercare_text: t.aftercare_text ?? '',
      survey_days: t.survey_days ? String(t.survey_days) : '',
      requires_evaluation: !!t.requires_evaluation,
      ai_bookable: t.ai_bookable !== false,
      professional_ids: prosOf(t.id),
      unit_cost_item_id: t.unit_cost_item_id ?? '',
      unit_label: t.unit_label || 'ml',
      fiscal_service_code: formatServiceCode(t.fiscal_service_code),
    });

    if (canManage) {
      const { data } = await supabase.from('treatment_cost_items').select('*').eq('treatment_id', t.id);
      setCostLines((data || []).map((d) => ({
        id: d.id,
        cost_item_id: d.cost_item_id,
        quantity: String(d.quantity),
      })));
    }

    setDialogOpen(true);
  };

  const openDuplicate = async (t: Tables<'treatments'>) => {
    await openEdit(t);
    setEditingId(null);
    setForm((current) => ({
      ...current,
      name: current.name ? `${current.name} (Cópia)` : 'Novo tratamento (Cópia)',
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.min_price && form.default_price && parseFloat(form.min_price) > parseFloat(form.default_price)) {
      toast({ title: 'Preço mínimo não pode ser maior que o preço padrão', variant: 'destructive' });
      return;
    }
    saveMutation.mutate(form);
  };

  // Tratamento novo já começa com os insumos padrão da clínica (ex.: máscara facial).
  const openNewTreatment = () => {
    setEditingId(null);
    setForm(emptyForm);
    setCostLines(defaultCostLines(costItems, ''));
    setDialogOpen(true);
  };
  // Tratamento novo: ao trocar a categoria, ajusta os insumos padrão (tira os que não servem, põe os que faltam).
  const changeCategory = (categoryId: string) => {
    setForm({ ...form, category_id: categoryId });
    if (editingId) return;
    const defaults = defaultCostLines(costItems, categoryId);
    const autoIds = new Set(costItems.filter((c) => c.auto_include).map((c) => c.id));
    const kept = costLines.filter((l) => !autoIds.has(l.cost_item_id) || defaults.some((d) => d.cost_item_id === l.cost_item_id));
    const missing = defaults.filter((d) => !kept.some((l) => l.cost_item_id === d.cost_item_id));
    setCostLines([...kept, ...missing]);
  };
  const addCostLine = () => setCostLines([...costLines, { cost_item_id: '', quantity: '1' }]);
  const removeCostLine = (idx: number) => setCostLines(costLines.filter((_, i) => i !== idx));
  const updateCostLine = (idx: number, field: string, value: string) => {
    const updated = [...costLines];
    (updated[idx])[field] = value;
    setCostLines(updated);
  };

  // Produtos da lista que podem definir a quantidade vendida (mão de obra não).
  const unitOptions = costLines
    .map((l) => costItems.find((c) => c.id === l.cost_item_id))
    .filter((c, i, all): c is NonNullable<typeof c> => !!c && c.type !== 'labor' && all.findIndex((x) => x?.id === c.id) === i);
  const byUnit = unitOptions.some((c) => c.id === form.unit_cost_item_id);
  const perUnit = byUnit ? ` por ${form.unit_label || 'ml'}` : '';

  const getCostItemById = (id: string) => costItems.find((c) => c.id === id);
  const totalCost = costLines.reduce((sum, l) => {
    const item = getCostItemById(l.cost_item_id);
    return sum + (item ? Number(item.unit_cost) * (parseFloat(l.quantity) || 0) : 0);
  }, 0);
  const grossPrice = parseFloat(form.price) || 0;
  const grossMarginPercent = grossPrice > 0 ? ((grossPrice - totalCost) / grossPrice) * 100 : null;
  const marginToneClass =
    grossMarginPercent === null
      ? 'text-muted-foreground'
      : grossMarginPercent >= 30
        ? 'text-emerald-700'
        : grossMarginPercent >= 15
          ? 'text-amber-700'
          : 'text-destructive';

  // Dentro de Configurações, 'aba' já é a aba de Configurações; usamos 'subaba' para não conflitar.
  const [activeTab, setActiveTab] = useUrlState<'treatments' | 'combos'>(
    embedded ? 'subaba' : 'aba',
    'treatments',
    ['treatments', 'combos'],
  );

  return (
    <div>
      {!embedded && (
        <PageHeader
          title="Tratamentos"
          description={readOnly ? 'Visualização dos tratamentos e combos da clínica' : 'Cadastre os tratamentos e combos da clínica'}
        >
          {activeTab === 'treatments' && canManage && (
            <BrandButton onClick={() => { openNewTreatment(); }}>
              <Plus className="w-4 h-4" /> Novo Tratamento
            </BrandButton>
          )}
        </PageHeader>
      )}

      {embedded && (
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Tratamentos e Combos</h3>
            <p className="text-sm text-muted-foreground">Cadastro e configuração dos tratamentos da clínica.</p>
          </div>
          {activeTab === 'treatments' && canManage && (
            <BrandButton onClick={() => { openNewTreatment(); }}>
              <Plus className="w-4 h-4" /> Novo Tratamento
            </BrandButton>
          )}
        </div>
      )}

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="mb-6">
        <TabsList>
          <TabsTrigger value="treatments">Tratamentos</TabsTrigger>
          <TabsTrigger value="combos">Combos</TabsTrigger>
        </TabsList>

        <TabsContent value="combos">
          <CombosTab readOnly={readOnly} />
        </TabsContent>

        <TabsContent value="treatments">

      <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-[1fr_260px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Buscar tratamento..." className="pl-10" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger>
            <SelectValue placeholder="Tipo de tratamento" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os tipos</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
            ))}
            <SelectItem value="uncategorized">Sem categoria</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {(hiddenInactive > 0 || showInactive) && (
        <div className="-mt-3 mb-5 flex items-center gap-2">
          <Switch id="show-inactive" checked={showInactive} onCheckedChange={setShowInactive} />
          <Label htmlFor="show-inactive" className="cursor-pointer text-sm font-normal text-muted-foreground">
            Mostrar inativos{hiddenInactive > 0 ? ` (${hiddenInactive})` : ''}
          </Label>
        </div>
      )}

      {isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => <div key={i} className="h-40 bg-muted rounded-xl animate-pulse" />)}
        </div>
      )}

      {!isLoading && treatments.length === 0 && (
        <div className="text-center py-16 animate-fade-in">
          <Stethoscope className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <h3 className="text-lg font-semibold">Nenhum tratamento cadastrado</h3>
          <p className="text-sm text-muted-foreground mb-4">Cadastre os tratamentos oferecidos pela clínica</p>
          {canManage && (
            <BrandButton onClick={() => { openNewTreatment(); }}>
              <Plus className="w-4 h-4" /> Novo Tratamento
            </BrandButton>
          )}
        </div>
      )}

      {!isLoading && treatments.length > 0 && visibleTreatments.length === 0 && (
        <div className="text-center py-12 text-sm text-muted-foreground">
          Todos os tratamentos desta busca estão inativos.{' '}
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => setShowInactive(true)}>
            Mostrar inativos
          </button>
        </div>
      )}

      {!isLoading && visibleTreatments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleTreatments.map((t) => (
            <div key={t.id} className={`bg-card rounded-xl shadow-card p-5 animate-fade-in hover:shadow-card-hover transition-shadow ${t.is_active ? '' : 'opacity-70'}`}>
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-foreground">{t.name}</h3>
                  {t.treatment_categories?.name && (
                    <span className="text-xs text-muted-foreground">{t.treatment_categories.name}</span>
                  )}
                  {!t.treatment_categories?.name && t.category && (
                    <span className="text-xs text-muted-foreground">{t.category}</span>
                  )}
                </div>
                {canManage ? (
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
                    {t.is_active ? 'Ativo' : 'Inativo'}
                    <Switch
                      checked={!!t.is_active}
                      disabled={toggleActiveMutation.isPending && toggleActiveMutation.variables?.id === t.id}
                      onCheckedChange={(active) => toggleActiveMutation.mutate({ id: t.id, active })}
                      aria-label={t.is_active ? `Desativar ${t.name}` : `Ativar ${t.name}`}
                    />
                  </label>
                ) : (
                  <BrandBadge status={t.is_active ? 'active' : 'cancelled'}>
                    {t.is_active ? 'Ativo' : 'Inativo'}
                  </BrandBadge>
                )}
              </div>
              {t.description && <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{t.description}</p>}
              <div className="text-sm border-t pt-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Preço</span>
                  <span className="font-bold text-foreground">R$ {Number(t.price).toFixed(2)}</span>
                </div>
                {t.default_price && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Preço Padrão</span>
                    <span className="text-foreground">R$ {Number(t.default_price).toFixed(2)}</span>
                  </div>
                )}
                {t.min_price && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Preço Mínimo</span>
                    <span className="text-foreground">R$ {Number(t.min_price).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Profissionais</span>
                  {t.requires_evaluation
                    ? <span className="text-foreground">Começa com avaliação</span>
                    : prosOf(t.id).length
                      ? <span className="truncate text-right text-foreground">{prosOf(t.id).map((id) => professionals.find((p) => p.id === id)?.full_name).filter(Boolean).join(', ')}</span>
                      : <span className="text-amber-700">Nenhum: a agenda não oferece horários</span>}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Duração / Sessões</span>
                  <span className="text-foreground">{t.duration_minutes}min · {t.num_sessions} sessões</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Renovação</span>
                  <span className="text-foreground">
                    {t.renewal_enabled === false
                      ? 'Desativada'
                      : Number(t.num_sessions || 1) > 1
                        ? 'Antepenúltima sessão'
                        : `D+${t.renewal_trigger_days || 7}`}
                  </span>
                </div>
              </div>
              {canManage && (
                <div className="mt-3 flex items-center gap-3 text-xs">
                  <button onClick={() => openEdit(t)} className="text-primary hover:underline flex items-center gap-1">
                    <Edit className="w-3 h-3" /> Editar
                  </button>
                  <button onClick={() => openDuplicate(t)} className="text-primary hover:underline flex items-center gap-1">
                    <Copy className="w-3 h-3" /> Duplicar
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {canManage && (
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Tratamento' : 'Novo Tratamento'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Categoria</Label>
                <Select value={form.category_id} onValueChange={changeCategory}>
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Tratamento *</Label>
                <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label>Preço{perUnit} (R$)</Label>
                <Input type="number" step="0.01" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Preço Padrão{perUnit} (R$)</Label>
                <Input type="number" step="0.01" value={form.default_price} onChange={e => setForm({ ...form, default_price: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Preço Mínimo{perUnit} (R$)</Label>
                <Input type="number" step="0.01" value={form.min_price} onChange={e => setForm({ ...form, min_price: e.target.value })} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Duração (min)</Label>
                <Input type="number" value={form.duration_minutes} onChange={e => setForm({ ...form, duration_minutes: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Nº Sessões</Label>
                <Input type="number" value={form.num_sessions} onChange={e => setForm({ ...form, num_sessions: e.target.value })} />
              </div>
              <div className="col-span-2 space-y-2">
                <Label>Manutenção recomendada (dias)</Label>
                <Input type="number" min={7} max={730} placeholder="Ex.: 120 para toxina. Vazio = sem manutenção" value={form.maintenance_days} onChange={e => setForm({ ...form, maintenance_days: e.target.value })} />
                <p className="text-xs text-muted-foreground">Quando vencer, o paciente aparece em Retorno de pacientes para a equipe chamar.</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="treat-fiscal-code">Código de serviço na nota fiscal</Label>
              <Input id="treat-fiscal-code" inputMode="numeric" maxLength={8} placeholder="Vazio = código padrão da clínica" value={form.fiscal_service_code}
                onChange={e => setForm({ ...form, fiscal_service_code: e.target.value })} />
              <p className="text-xs text-muted-foreground">Preencha só se o contador indicar um código diferente para este tratamento.</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="aftercare-text">Cuidados pós-procedimento</Label>
                <Select value="" onValueChange={(v) => setForm({ ...form, aftercare_text: AFTERCARE_TEMPLATES.find((t) => t.key === v)?.text ?? form.aftercare_text })}>
                  <SelectTrigger className="w-40 h-8" aria-label="Usar modelo de cuidados"><SelectValue placeholder="Usar modelo" /></SelectTrigger>
                  <SelectContent>{AFTERCARE_TEMPLATES.map((t) => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <Textarea id="aftercare-text" rows={5} maxLength={2000} placeholder="Um cuidado por linha. Vai na mensagem de agradecimento ao concluir a sessão." value={form.aftercare_text} onChange={e => setForm({ ...form, aftercare_text: e.target.value })} />
              <p className="text-xs text-muted-foreground">{AFTERCARE_DISCLAIMER} Revise o modelo antes de usar.</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="survey-days">Pesquisa de satisfação após (dias)</Label>
                <Button type="button" size="sm" variant="ghost" className="h-8" onClick={() => setForm({ ...form, survey_days: String(suggestSurveyDays(form.name)) })}>
                  Usar sugestão
                </Button>
              </div>
              <Input id="survey-days" type="number" min={1} max={180} placeholder="Vazio = prazo padrão da clínica" value={form.survey_days} onChange={e => setForm({ ...form, survey_days: e.target.value })} />
              <p className="text-xs text-muted-foreground">Só vale com a pesquisa ligada em Configurações › Atendimento.</p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <p className="text-sm font-medium">Agenda e atendimento pelo WhatsApp</p>
              <div className="space-y-2">
                <Label>Profissionais que fazem este tratamento</Label>
                {professionals.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Cadastre profissionais em Configurações &gt; Profissionais.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {professionals.map((p) => {
                      const on = form.professional_ids.includes(p.id);
                      return (
                        <button key={p.id} type="button" disabled={!canManage}
                          onClick={() => setForm({ ...form, professional_ids: on ? form.professional_ids.filter((x) => x !== p.id) : [...form.professional_ids, p.id] })}
                          className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-foreground'}`}>
                          {p.full_name}
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">A agenda e a IA só oferecem horários de quem faz o tratamento, dentro do horário de cada um.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Como a IA fala do preço</Label>
                  <Select value={form.price_display} onValueChange={(v) => setForm({ ...form, price_display: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{PRICE_DISPLAY_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2">
                    <Checkbox id="requires_evaluation" checked={form.requires_evaluation} onCheckedChange={(v) => setForm({ ...form, requires_evaluation: !!v })} />
                    <Label htmlFor="requires_evaluation">Começa com avaliação</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox id="ai_bookable" checked={form.ai_bookable} onCheckedChange={(v) => setForm({ ...form, ai_bookable: !!v })} />
                    <Label htmlFor="ai_bookable">A IA pode agendar</Label>
                  </div>
                </div>
              </div>
              {form.requires_evaluation && <p className="text-xs text-muted-foreground">A IA oferece primeiro a avaliação e anota este tratamento como interesse.</p>}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="flex items-start gap-3">
                <Checkbox
                  id="renewal_enabled"
                  checked={form.renewal_enabled}
                  onCheckedChange={(value) => setForm({ ...form, renewal_enabled: !!value })}
                />
                <div className="space-y-1">
                  <Label htmlFor="renewal_enabled">Habilitar renovação automática</Label>
                  <p className="text-xs text-muted-foreground">
                    Cria tarefa comercial no CRM para retenção quando o paciente entra na janela de renovação.
                  </p>
                </div>
              </div>

              {form.renewal_enabled && Number(form.num_sessions || 1) <= 1 && (
                <div className="space-y-2">
                  <Label>Acionar após (dias)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={form.renewal_trigger_days}
                    onChange={(e) => setForm({ ...form, renewal_trigger_days: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Para sessão única, a tarefa de renovação aparece em D+N.
                  </p>
                </div>
              )}

              {form.renewal_enabled && Number(form.num_sessions || 1) > 1 && (
                <p className="text-xs text-muted-foreground">
                  Para tratamentos com múltiplas sessões, o gatilho é automático na antepenúltima sessão.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Descrição</Label>
              <Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} />
            </div>

            {/* Cost Composition - Admin only */}
            {isAdmin && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <DollarSign className="w-4 h-4" /> Materiais por sessão
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {costLines.map((line, idx) => {
                    const item = getCostItemById(line.cost_item_id);
                    const subtotal = item ? Number(item.unit_cost) * (parseFloat(line.quantity) || 0) : 0;
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <Select value={line.cost_item_id} onValueChange={v => updateCostLine(idx, 'cost_item_id', v)}>
                          <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione item..." /></SelectTrigger>
                          <SelectContent>
                            {costItemsForCategory(costItems, form.category_id, line.cost_item_id ? [line.cost_item_id] : []).map((c) => (
                              <SelectItem key={c.id} value={c.id}>{c.name}{c.brand ? ` · ${c.brand}` : ''} (R$ {Number(c.unit_cost).toFixed(2)}/{c.unit || 'un'})</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          type="number"
                          step="0.01"
                          className="w-24"
                          placeholder={item?.type === 'labor' ? 'Horas' : 'Qtd'}
                          value={line.quantity}
                          onChange={e => updateCostLine(idx, 'quantity', e.target.value)}
                        />
                        <span className="text-sm text-muted-foreground w-24 text-right">
                          R$ {subtotal.toFixed(2)}
                        </span>
                        <BrandButton type="button" variant="ghost" size="sm" onClick={() => removeCostLine(idx)}>
                          <Trash2 className="w-3 h-3 text-destructive" />
                        </BrandButton>
                      </div>
                    );
                  })}
                  <BrandButton type="button" variant="outline" size="sm" onClick={addCostLine}>
                    <Plus className="w-3 h-3" /> Adicionar item
                  </BrandButton>
                  {unitOptions.length > 0 && (
                    <div className="space-y-3 border-t pt-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <Label htmlFor="treat-by-unit">Cobrar por quantidade</Label>
                          <p className="text-xs text-muted-foreground">Ex.: preenchimento por ml. O preço vale por unidade e a quantidade é ajustada na proposta.</p>
                        </div>
                        <Switch id="treat-by-unit" checked={byUnit}
                          onCheckedChange={(on) => setForm({ ...form, unit_cost_item_id: on ? (unitOptions.find((c) => c.requires_lot) ?? unitOptions[0]).id : '' })} />
                      </div>
                      {byUnit && (
                        <div className="grid grid-cols-[1fr_6rem] gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs">Produto que acompanha a quantidade</Label>
                            <Select value={form.unit_cost_item_id} onValueChange={(v) => setForm({ ...form, unit_cost_item_id: v })}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>{unitOptions.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs" htmlFor="treat-unit-label">Medida</Label>
                            <Input id="treat-unit-label" maxLength={20} value={form.unit_label} onChange={(e) => setForm({ ...form, unit_label: e.target.value })} />
                          </div>
                          <p className="col-span-2 text-xs text-muted-foreground">Na lista acima, deixe a quantidade usada em 1 {form.unit_label || 'ml'}.</p>
                        </div>
                      )}
                    </div>
                  )}
                  {costLines.length > 0 && (
                    <div className="flex items-center justify-between pt-3 border-t">
                      <span className="text-sm font-semibold text-foreground">Custo Total</span>
                      <span className="text-sm font-bold text-foreground">R$ {totalCost.toFixed(2)}</span>
                    </div>
                  )}
                  {form.min_price && costLines.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Margem sobre preço mínimo: R$ {(parseFloat(form.min_price) - totalCost).toFixed(2)}
                    </p>
                  )}
                  {costLines.length > 0 && grossMarginPercent !== null && (
                    <p className={`text-xs font-medium ${marginToneClass}`}>
                      Margem bruta: {grossMarginPercent.toFixed(1)}%
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            <div className="flex gap-3 pt-2">
              <BrandButton type="button" variant="outline" onClick={() => setDialogOpen(false)} className="flex-1">Cancelar</BrandButton>
              <BrandButton type="submit" className="flex-1" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Salvando...' : 'Salvar'}
              </BrandButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      )}
      </TabsContent>
      </Tabs>
    </div>
  );
}
