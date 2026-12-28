import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useBranding } from '@/contexts/BrandingContext';
import { useUserRole } from '@/hooks/useUserRole';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BrandButton } from '@/components/ui/brand-button';
import { BrandBadge } from '@/components/ui/brand-badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { useTableUrlState } from '@/hooks/useTableUrlState';
import { paginate, sortRows } from '@/lib/table/tableState';
import { formatBRL } from '@/lib/proposals/sale';
import { useToast } from '@/hooks/use-toast';
import { Plus, Search, Edit, DollarSign, Copy } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';

/** Quem não é admin não lê o custo unitário. */
type CostItem = Omit<Tables<'cost_items'>, 'unit_cost'> & { unit_cost?: number };

const typeLabels: Record<string, string> = {
  labor: 'Mão de Obra',
  medication: 'Medicamento',
  supply: 'Insumo/Descartável',
};

const typeColors: Record<string, string> = {
  labor: 'bg-blue-100 text-blue-700',
  medication: 'bg-purple-100 text-purple-700',
  supply: 'bg-orange-100 text-orange-700',
};

interface CostPreset {
  name: string;
  type: 'supply' | 'medication' | 'labor';
  unit: string;
}

const UNIT_OPTIONS = [
  'unidade',
  'caixa',
  'pacote',
  'frasco',
  'ampola',
  'seringa',
  'dose',
  'mg',
  'ml',
  'g',
  'kg',
  'litro',
  'rolo',
  'par',
  'sessão',
];

const COST_ITEM_PRESETS: CostPreset[] = [
  { name: 'Algodão', type: 'supply', unit: 'pacote' },
  { name: 'Gaze estéril', type: 'supply', unit: 'pacote' },
  { name: 'Luva descartável', type: 'supply', unit: 'par' },
  { name: 'Máscara descartável', type: 'supply', unit: 'unidade' },
  { name: 'Touca descartável', type: 'supply', unit: 'unidade' },
  { name: 'Lençol descartável', type: 'supply', unit: 'unidade' },
  { name: 'Papel toalha', type: 'supply', unit: 'rolo' },
  { name: 'Álcool 70%', type: 'supply', unit: 'ml' },
  { name: 'Álcool gel', type: 'supply', unit: 'ml' },
  { name: 'Clorexidina', type: 'supply', unit: 'ml' },
  { name: 'Soro fisiológico', type: 'supply', unit: 'frasco' },
  { name: 'Agulha descartável', type: 'supply', unit: 'unidade' },
  { name: 'Seringa descartável', type: 'supply', unit: 'unidade' },
  { name: 'Microcânula', type: 'supply', unit: 'unidade' },
  { name: 'Lâmina de bisturi', type: 'supply', unit: 'unidade' },
  { name: 'Anestésico tópico', type: 'medication', unit: 'g' },
  { name: 'Gel condutor', type: 'supply', unit: 'ml' },
  { name: 'Creme de massagem', type: 'supply', unit: 'g' },
  { name: 'Óleo de massagem', type: 'supply', unit: 'ml' },
  { name: 'Creme redutor', type: 'supply', unit: 'g' },
  { name: 'Creme firmador', type: 'supply', unit: 'g' },
  { name: 'Máscara facial', type: 'supply', unit: 'unidade' },
  { name: 'Ácido para peeling', type: 'medication', unit: 'ml' },
  { name: 'Neutralizante de peeling', type: 'supply', unit: 'ml' },
  { name: 'Esfoliante facial', type: 'supply', unit: 'g' },
  { name: 'Esfoliante corporal', type: 'supply', unit: 'g' },
  { name: 'Protetor solar profissional', type: 'supply', unit: 'g' },
  { name: 'Enzima lipolítica', type: 'medication', unit: 'ml' },
  { name: 'Enzima facial', type: 'medication', unit: 'ml' },
  { name: 'Bioestimulador de colágeno', type: 'medication', unit: 'frasco' },
  { name: 'Toxina botulínica', type: 'medication', unit: 'unidade' },
  { name: 'Preenchedor ácido hialurônico', type: 'medication', unit: 'seringa' },
  { name: 'Skinbooster', type: 'medication', unit: 'seringa' },
  { name: 'Fios de PDO', type: 'supply', unit: 'unidade' },
  { name: 'Tirzepatida', type: 'medication', unit: 'mg' },
  { name: 'Semaglutida', type: 'medication', unit: 'mg' },
  { name: 'Liraglutida', type: 'medication', unit: 'mg' },
  { name: 'Complexo vitamínico', type: 'medication', unit: 'ampola' },
  { name: 'Fita métrica descartável', type: 'supply', unit: 'unidade' },
  { name: 'Eletrodo adesivo', type: 'supply', unit: 'unidade' },
  { name: 'Ponteira descartável', type: 'supply', unit: 'unidade' },
  { name: 'Ponteira de criolipólise / manta anticongelante', type: 'supply', unit: 'unidade' },
  { name: 'Manta térmica descartável', type: 'supply', unit: 'unidade' },
  { name: 'Filme osmótico', type: 'supply', unit: 'rolo' },
  { name: 'Espátula descartável', type: 'supply', unit: 'unidade' },
  { name: 'Cubeta descartável', type: 'supply', unit: 'unidade' },
  { name: 'Saco infectante', type: 'supply', unit: 'unidade' },
  { name: 'Coletor perfurocortante', type: 'supply', unit: 'unidade' },
  { name: 'Material de assepsia da sala', type: 'supply', unit: 'ml' },
  { name: 'Sachê ou dose de produto cosmético', type: 'supply', unit: 'unidade' },
];

interface CostItemForm {
  name: string;
  type: string;
  unit_cost: string;
  unit: string;
  status: string;
  auto_include: boolean;
  auto_quantity: string;
  category_ids: string[];
  brand: string;
  requires_lot: boolean;
}

const emptyForm: CostItemForm = { name: '', type: 'supply', unit_cost: '', unit: '', status: 'active', auto_include: false, auto_quantity: '1', category_ids: [], brand: '', requires_lot: false };

const COST_SORTS = ['nome', 'valor'] as const;
type CostSort = (typeof COST_SORTS)[number];

export default function CostItemsTab() {
  const { clinicId } = useBranding();
  const { role } = useUserRole();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CostItemForm>(emptyForm);

  const isAdmin = role === 'admin';

  const { data: categories = [] } = useQuery({
    queryKey: ['treatment-categories-active', clinicId],
    queryFn: async () => {
      if (!clinicId) return [];
      const { data } = await supabase.from('treatment_categories').select('id, name').eq('clinic_id', clinicId).eq('status', 'active').order('name');
      return data || [];
    },
    enabled: !!clinicId,
  });
  const categoryNames = (ids: string[] | null | undefined) =>
    (ids || []).map((id) => categories.find((c) => c.id === id)?.name).filter(Boolean).join(', ');
  const toggleCategory = (id: string) =>
    setForm((f) => ({ ...f, category_ids: f.category_ids.includes(id) ? f.category_ids.filter((x) => x !== id) : [...f.category_ids, id] }));

  const { data: costItems = [], isLoading } = useQuery({
    queryKey: ['cost-items', clinicId, search],
    queryFn: async () => {
      if (!clinicId) return [];
      const columns = isAdmin ? '*' : 'id,clinic_id,name,type,unit,status,created_at,category_ids,brand,requires_lot';
      let q = supabase.from('cost_items').select(columns).eq('clinic_id', clinicId).order('name');
      const term = search.replace(/[,()%*]/g, ' ').trim();
      if (term) q = q.or(`name.ilike.%${term}%,brand.ilike.%${term}%`);
      const { data } = await q;
      return (data || []) as unknown as CostItem[];
    },
    enabled: !!clinicId,
  });

  const table = useTableUrlState<CostSort>({ sort: 'nome', dir: 'asc' }, COST_SORTS);
  const sortedItems = sortRows(costItems, (r) => (table.sort === 'valor' ? Number(r.unit_cost) : r.name), table.dir);

  const saveMutation = useMutation({
    mutationFn: async (data: CostItemForm) => {
      const payload = {
        name: data.name,
        type: data.type,
        unit_cost: parseFloat(data.unit_cost) || 0,
        unit: data.unit || null,
        status: data.status,
        auto_include: data.auto_include,
        auto_quantity: parseFloat(data.auto_quantity) > 0 ? parseFloat(data.auto_quantity) : 1,
        category_ids: data.category_ids,
        brand: data.brand.trim() || null,
        requires_lot: data.requires_lot,
        clinic_id: clinicId!,
      };
      if (editingId) {
        const { error } = await supabase.from('cost_items').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('cost_items').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cost-items'] });
      setDialogOpen(false);
      setEditingId(null);
      setForm(emptyForm);
      toast({ title: editingId ? 'Item atualizado!' : 'Item criado!' });
    },
    onError: (err: Error) => toast({ title: 'Erro', description: err.message, variant: 'destructive' }),
  });

  const openEdit = (item: CostItem) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      type: item.type,
      unit_cost: String(item.unit_cost || ''),
      unit: item.unit || '',
      status: item.status ?? 'active',
      auto_include: !!item.auto_include,
      auto_quantity: String(item.auto_quantity ?? 1),
      category_ids: item.category_ids || [],
      brand: item.brand || '',
      requires_lot: !!item.requires_lot,
    });
    setDialogOpen(true);
  };

  // Duplicar: abre um item novo já preenchido (ex.: mesma toxina, outra marca e outro preço).
  const openDuplicate = (item: CostItem) => {
    openEdit(item);
    setEditingId(null);
    setForm((f) => ({ ...f, name: `${item.name} (cópia)`, auto_include: false }));
  };

  const applyCostPreset = (presetName: string) => {
    const preset = COST_ITEM_PRESETS.find((item) => item.name === presetName);
    if (!preset) return;
    setForm((prev) => ({ ...prev, name: preset.name, type: preset.type, unit: preset.unit }));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Buscar insumo, produto ou marca..." className="pl-10" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {isAdmin && (
          <BrandButton onClick={() => { setEditingId(null); setForm(emptyForm); setDialogOpen(true); }}>
            <Plus className="w-4 h-4" /> Novo insumo
          </BrandButton>
        )}
      </div>

      <Card className="shadow-card">
        <CardHeader><CardTitle className="flex items-center gap-2"><DollarSign className="w-5 h-5" />Insumos e produtos</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => <div key={i} className="h-12 bg-muted rounded animate-pulse" />)}
            </div>
          ) : costItems.length === 0 ? (
            <div className="text-center py-12">
              <DollarSign className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
              <h3 className="text-lg font-semibold">Nenhum insumo cadastrado</h3>
              <p className="text-sm text-muted-foreground mb-4">Cadastre insumos, medicamentos e mão de obra</p>
              {isAdmin && (
                <BrandButton onClick={() => { setEditingId(null); setForm(emptyForm); setDialogOpen(true); }}>
                  <Plus className="w-4 h-4" /> Novo insumo
                </BrandButton>
              )}
            </div>
          ) : (
            <DataTable
              caption="Insumos cadastrados"
              empty={{ title: "Nenhum insumo" }}
              columns={[
                { key: 'nome', header: 'Nome', sortable: true, cell: (item: CostItem) => <span className="font-medium text-foreground">{item.name}</span> },
                { key: 'marca', header: 'Marca', cell: (item: CostItem) => item.brand || '—' },
                { key: 'tipo', header: 'Tipo', cell: (item: CostItem) => <Badge className={typeColors[item.type] || ''}>{typeLabels[item.type] || item.type}</Badge> },
                ...(isAdmin ? [{ key: 'valor', header: 'Valor unitário', sortable: true, defaultDir: 'desc' as const, cell: (item: CostItem) => <span className="font-semibold">{formatBRL(Number(item.unit_cost))}</span> }] : []),
                { key: 'unidade', header: 'Unidade', cell: (item: CostItem) => item.unit || '—' },
                { key: 'categorias', header: 'Categorias', cell: (item: CostItem) => categoryNames(item.category_ids) || 'Todas' },
                { key: 'status', header: 'Status', cell: (item: CostItem) => (
                  <Badge variant={item.status === 'active' ? 'default' : 'secondary'}>{item.status === 'active' ? 'Ativo' : 'Inativo'}</Badge>
                ) },
              ]}
              rows={paginate(sortedItems, table.page)}
              rowKey={(item) => item.id}
              total={sortedItems.length}
              page={table.page}
              onPage={table.setPage}
              sort={table.sort}
              dir={table.dir}
              onSort={(k, d) => table.toggleSort(k as CostSort, d)}
              actions={isAdmin ? [
                { label: 'Editar', icon: <Edit className="h-4 w-4" />, onSelect: (item) => openEdit(item) },
                { label: 'Duplicar (outra marca ou preço)', icon: <Copy className="h-4 w-4" />, onSelect: (item) => openDuplicate(item) },
              ] : undefined}
            />
          )}
        </CardContent>
      </Card>

      {isAdmin && (
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingId ? 'Editar insumo' : 'Novo insumo'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={e => { e.preventDefault(); saveMutation.mutate(form); }} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label>Modelo de item (opcional)</Label>
                <Select onValueChange={applyCostPreset}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecionar modelo" />
                  </SelectTrigger>
                  <SelectContent>
                    {COST_ITEM_PRESETS.map((preset) => (
                      <SelectItem key={preset.name} value={preset.name}>{preset.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Nome *</Label>
                <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cost-brand">Marca</Label>
                <Input id="cost-brand" maxLength={80} placeholder="Ex.: Botox, Dysport, Restylane" value={form.brand} onChange={e => setForm({ ...form, brand: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Tipo *</Label>
                <Select value={form.type} onValueChange={v => setForm({ ...form, type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="labor">Mão de Obra (hora)</SelectItem>
                    <SelectItem value="medication">Medicamento</SelectItem>
                    <SelectItem value="supply">Insumo/Descartável</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Valor de Custo (R$) *</Label>
                  <Input type="number" step="0.01" value={form.unit_cost} onChange={e => setForm({ ...form, unit_cost: e.target.value })} required />
                </div>
                <div className="space-y-2">
                  <Label>Unidade</Label>
                  <Select value={form.unit || undefined} onValueChange={(value) => setForm({ ...form, unit: value })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecionar unidade" />
                    </SelectTrigger>
                    <SelectContent>
                      {UNIT_OPTIONS.map((unit) => (
                        <SelectItem key={unit} value={unit}>{unit}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <Label>Status</Label>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">{form.status === 'active' ? 'Ativo' : 'Inativo'}</span>
                  <Switch checked={form.status === 'active'} onCheckedChange={checked => setForm({ ...form, status: checked ? 'active' : 'inactive' })} />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label htmlFor="cost-lot">Exigir lote ao usar</Label>
                  <p className="text-xs text-muted-foreground">Ligue em todo injetável. O atendimento só fecha com o lote informado.</p>
                </div>
                <Switch id="cost-lot" checked={form.requires_lot} onCheckedChange={checked => setForm({ ...form, requires_lot: checked })} />
              </div>
              {categories.length > 0 && (
                <div className="space-y-2">
                  <Label>Categorias de tratamento</Label>
                  <p className="text-xs text-muted-foreground">Em quais categorias o item aparece para escolher. Nenhuma marcada = todas.</p>
                  <div className="flex flex-wrap gap-2">
                    {categories.map((c) => {
                      const on = form.category_ids.includes(c.id);
                      return (
                        <button key={c.id} type="button" onClick={() => toggleCategory(c.id)} aria-pressed={on}
                          className={`rounded-full border px-3 py-1 text-xs transition-colors ${on ? 'border-primary bg-primary/10 text-primary font-medium' : 'text-muted-foreground hover:bg-muted'}`}>
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label>Incluir em todo tratamento novo{form.category_ids.length ? ' destas categorias' : ''}</Label>
                    <p className="text-xs text-muted-foreground">Entra sozinho na lista de insumos de cada tratamento criado (pode ser removido depois).</p>
                  </div>
                  <Switch checked={form.auto_include} onCheckedChange={checked => setForm({ ...form, auto_include: checked })} />
                </div>
                {form.auto_include && (
                  <div className="flex items-center gap-2">
                    <Label className="text-xs">Quantidade por tratamento</Label>
                    <Input type="number" step="0.01" min="0.01" className="h-8 w-24" value={form.auto_quantity} onChange={e => setForm({ ...form, auto_quantity: e.target.value })} />
                  </div>
                )}
              </div>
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
    </div>
  );
}
