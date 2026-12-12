import { useEffect, useMemo, useState } from 'react';
import { DataTable } from '@/components/ui/data-table';
import { useTableUrlState } from '@/hooks/useTableUrlState';
import { clampPage, paginate, sortRows } from '@/lib/table/tableState';
import { useUrlState } from '@/hooks/useUrlState';
import { BreakdownBars } from '@/components/finance/BreakdownBars';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight, FileBarChart, Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { BrandButton } from '@/components/ui/brand-button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useUserRole } from '@/hooks/useUserRole';
import { useClinicFeatures } from '@/hooks/useClinicFeatures';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { EXPENSE_CATEGORIES } from '@/lib/finance/dre';
import { monthBounds, monthLabel, shiftMonth } from '@/lib/finance/simpleFinance';
import { formatBRL } from '@/lib/proposals/sale';

type Expense = Tables<'expenses'>;
type ExpenseSort = 'vencimento' | 'categoria' | 'valor';
type Form = { id: string | null; amount: string; date: string; category: string; otherCategory: string; description: string; paid: boolean; recurring: boolean; isCopy: boolean;
  supplier: string; dueDate: string; installments: number; paidAt: string; paymentMethod: string };

const PAY_METHODS: Record<string, string> = { pix: 'Pix', boleto: 'Boleto', credit: 'Cartão de crédito', debit: 'Cartão de débito', transfer: 'Transferência', cash: 'Dinheiro', other: 'Outra' };
const addMonths = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };
const todayStr = () => format(new Date(), 'yyyy-MM-dd');

const OTHER = '__outra__';
const toNumber = (v: string) => Number(v.replace(/\./g, '').replace(',', '.'));

export default function ExpensesPage({ embedded = false }: { embedded?: boolean }) {
  const { clinicId } = useUserRole();
  const { isEnabled } = useClinicFeatures();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [month, setMonth] = useUrlState<string>('mes', format(new Date(), 'yyyy-MM'));
  const [form, setForm] = useState<Form | null>(null);
  const { start, end } = monthBounds(month);

  // Despesas fixas ("repete todo mês") aparecem sozinhas ao abrir o mês.
  useEffect(() => {
    if (!clinicId) return;
    supabase.rpc('ensure_recurring_expenses', { p_clinic_id: clinicId, p_month: start }).then(({ data }) => {
      if (Number(data) > 0) qc.invalidateQueries({ queryKey: ['expenses'] });
    });
  }, [clinicId, start, qc]);

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ['expenses', clinicId, month],
    queryFn: async () => {
      const { data, error } = await supabase.from('expenses').select('*')
        .eq('clinic_id', clinicId!).gte('expense_date', start).lte('expense_date', end).order('expense_date');
      if (error) throw error;
      return data as Expense[];
    },
    enabled: !!clinicId,
  });
  const table = useTableUrlState<ExpenseSort>({ sort: 'vencimento', dir: 'asc' }, ['vencimento', 'categoria', 'valor']);
  const sortedExpenses = sortRows(expenses, (e) => (
    table.sort === 'categoria' ? e.category : table.sort === 'valor' ? Number(e.amount) : (e.due_date || e.expense_date)
  ), table.dir);
  const expensesPage = clampPage(String(table.page), sortedExpenses.length);

  const { data: usedCategories = [] } = useQuery({
    queryKey: ['expense-categories', clinicId],
    queryFn: async () => {
      const { data } = await supabase.from('expenses').select('category').eq('clinic_id', clinicId!).limit(1000);
      return [...new Set((data || []).map((r) => r.category))];
    },
    enabled: !!clinicId,
  });
  const categories = useMemo(
    () => [...EXPENSE_CATEGORIES, ...usedCategories.filter((c) => !(EXPENSE_CATEGORIES as readonly string[]).includes(c)).sort()],
    [usedCategories],
  );

  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const toPay = expenses.filter((e) => !e.paid).reduce((s, e) => s + Number(e.amount), 0);
  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    expenses.forEach((e) => map.set(e.category, (map.get(e.category) ?? 0) + Number(e.amount)));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['expenses'] });
    qc.invalidateQueries({ queryKey: ['expense-categories'] });
    qc.invalidateQueries({ queryKey: ['dre'] });
  };

  const save = useMutation({
    mutationFn: async (f: Form) => {
      const amount = toNumber(f.amount);
      const category = (f.category === OTHER ? f.otherCategory : f.category).trim();
      if (!(amount > 0)) throw new Error('Informe o valor.');
      if (!category) throw new Error('Escolha a categoria.');
      if (!f.date) throw new Error('Informe a data.');
      const base = {
        clinic_id: clinicId!, category, description: f.description.trim() || null, supplier: f.supplier.trim() || null,
        expense_date: f.date, paid: f.paid, paid_at: f.paid ? (f.paidAt || todayStr()) : null, payment_method: f.paymentMethod || null,
        recurring: f.isCopy ? false : f.recurring,
      };
      let error;
      if (f.id) {
        ({ error } = await supabase.from('expenses').update({ ...base, amount, due_date: f.dueDate || f.date }).eq('id', f.id));
      } else if (f.installments > 1 && !f.recurring) {
        // Compra parcelada: uma conta por parcela, cada uma com seu vencimento; todas na competência da compra.
        const group = crypto.randomUUID();
        const n = f.installments;
        const part = Math.round((amount / n) * 100) / 100;
        const rows = Array.from({ length: n }, (_, i) => ({
          ...base, recurring: false, paid: f.paid && i === 0, paid_at: f.paid && i === 0 ? (f.paidAt || todayStr()) : null,
          amount: i === n - 1 ? Math.round((amount - part * (n - 1)) * 100) / 100 : part,
          due_date: addMonths(f.dueDate || f.date, i), installment_group: group, installment_number: i + 1, installments_count: n,
          description: `${f.description.trim() || category} (${i + 1}/${n})`,
        }));
        ({ error } = await supabase.from('expenses').insert(rows));
      } else {
        ({ error } = await supabase.from('expenses').insert({ ...base, amount, due_date: f.dueDate || f.date }));
      }
      if (error) throw error;
    },
    onSuccess: () => { refresh(); setForm(null); toast({ title: 'Despesa salva' }); },
    onError: (err: Error) => toast({ title: 'Não foi possível salvar', description: err.message, variant: 'destructive' }),
  });

  const togglePaid = useMutation({
    mutationFn: async (e: Expense) => {
      const { error } = await supabase.from('expenses').update({ paid: !e.paid, paid_at: !e.paid ? todayStr() : null }).eq('id', e.id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: async (e: Expense) => {
      const { error } = await supabase.from('expenses').delete().eq('id', e.id);
      if (error) throw error;
    },
    onSuccess: () => { refresh(); toast({ title: 'Despesa excluída' }); },
    onError: (err: Error) => toast({ title: 'Erro ao excluir', description: err.message, variant: 'destructive' }),
  });

  const openNew = () => setForm({
    id: null, amount: '', date: month === format(new Date(), 'yyyy-MM') ? format(new Date(), 'yyyy-MM-dd') : start,
    category: '', otherCategory: '', description: '', paid: true, recurring: false, isCopy: false,
    supplier: '', dueDate: '', installments: 1, paidAt: todayStr(), paymentMethod: 'pix',
  });
  const openEdit = (e: Expense) => setForm({
    id: e.id, amount: String(e.amount).replace('.', ','), date: e.expense_date,
    category: categories.includes(e.category) ? e.category : OTHER, otherCategory: categories.includes(e.category) ? '' : e.category,
    description: e.description ?? '', paid: e.paid, recurring: e.recurring, isCopy: !!e.recurrence_parent,
    supplier: e.supplier ?? '', dueDate: e.due_date ?? e.expense_date, installments: 1, paidAt: e.paid_at ?? todayStr(), paymentMethod: e.payment_method ?? 'pix',
  });

  if (!isEnabled('expenses')) {
    return (
      <div>
        <PageHeader title="Despesas" embedded={embedded} />
        <p className="text-sm text-muted-foreground">Despesas está desligado. Para usar, ligue em Configurações › Geral › Funcionalidades.</p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Despesas" description="O que a clínica gastou no mês: aluguel, anúncios, contador, material..." embedded={embedded}>
        {!embedded && <Link to="/clinic/financeiro?aba=dre"><BrandButton variant="outline"><FileBarChart className="w-4 h-4" /> DRE</BrandButton></Link>}
        <BrandButton onClick={openNew}><Plus className="w-4 h-4" /> Nova despesa</BrandButton>
      </PageHeader>

      <div className="mb-4 flex items-center gap-2">
        <button type="button" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))} className="rounded-lg p-2 hover:bg-secondary"><ChevronLeft className="h-5 w-5" /></button>
        <h2 className="min-w-[180px] text-center text-lg font-semibold">{monthLabel(month)}</h2>
        <button type="button" aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))} className="rounded-lg p-2 hover:bg-secondary"><ChevronRight className="h-5 w-5" /></button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Card className="shadow-card"><CardContent className="p-3">
          <p className="text-xl font-bold">{formatBRL(total)}</p><p className="text-xs text-muted-foreground">Despesas do mês</p>
        </CardContent></Card>
        <Card className="shadow-card"><CardContent className="p-3">
          <p className="text-xl font-bold text-amber-700">{formatBRL(toPay)}</p><p className="text-xs text-muted-foreground">A pagar</p>
        </CardContent></Card>
        <Card className="col-span-2 shadow-card sm:col-span-1"><CardContent className="p-3">
          <p className="text-xl font-bold">{expenses.length}</p><p className="text-xs text-muted-foreground">Lançamentos</p>
        </CardContent></Card>
      </div>

      {byCategory.length > 0 && (
        <Card className="mb-4 shadow-card"><CardContent className="space-y-2 p-4">
          <p className="text-sm font-semibold">Por categoria</p>
          <BreakdownBars rows={byCategory} barClassName="bg-rose-400" />
        </CardContent></Card>
      )}

      <DataTable<Expense>
        caption="Despesas do mês"
        loading={isLoading}
        rows={paginate(sortedExpenses, expensesPage)}
        rowKey={(e) => e.id}
        total={sortedExpenses.length}
        page={expensesPage}
        onPage={table.setPage}
        sort={table.sort}
        dir={table.dir}
        onSort={(k, d) => table.toggleSort(k as ExpenseSort, d)}
        onRowClick={(e) => openEdit(e)}
        empty={{
          title: `Nenhuma despesa em ${monthLabel(month).toLowerCase()}`,
          description: 'Lance aluguel, contador e outras fixas com "repete todo mês" e elas aparecem sozinhas nos próximos meses.',
          action: <BrandButton onClick={openNew}><Plus className="w-4 h-4" /> Nova despesa</BrandButton>,
        }}
        actions={[
          { label: 'Editar', icon: <Pencil className="h-4 w-4" />, onSelect: (e) => openEdit(e) },
          { label: 'Marcar como paga', onSelect: (e) => togglePaid.mutate(e), hidden: (e) => !!e.paid },
          { label: 'Marcar como a pagar', onSelect: (e) => togglePaid.mutate(e), hidden: (e) => !e.paid },
          { label: 'Excluir', icon: <Trash2 className="h-4 w-4" />, destructive: true, onSelect: (e) => { if (window.confirm('Excluir esta despesa?')) remove.mutate(e); } },
        ]}
        columns={[
          { key: 'vencimento', header: 'Vencimento', sortable: true, cell: (e) => <span className="text-muted-foreground">{format(parseISO(e.due_date || e.expense_date), 'dd/MM/yyyy')}</span> },
          {
            key: 'categoria', header: 'Categoria', sortable: true,
            cell: (e) => (
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-medium text-foreground">
                  {e.category}
                  {(e.recurring || e.recurrence_parent) && <span title="Repete todo mês"><Repeat className="h-3.5 w-3.5 text-muted-foreground" /></span>}
                </p>
                <p className="truncate text-xs text-muted-foreground">{[e.supplier, e.description].filter(Boolean).join(' · ')}</p>
              </div>
            ),
          },
          { key: 'valor', header: 'Valor', sortable: true, defaultDir: 'desc', className: 'text-right', cell: (e) => <span className="font-semibold text-foreground">{formatBRL(Number(e.amount))}</span> },
          {
            key: 'situacao', header: 'Situação',
            cell: (e) => (
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${e.paid ? 'bg-success/10 text-success' : 'bg-warning/15 text-warning'}`}>
                {e.paid ? `Pago${e.paid_at ? ` em ${format(parseISO(e.paid_at), 'dd/MM')}` : ''}${e.paid && e.payment_method ? ` (${PAY_METHODS[e.payment_method] || e.payment_method})` : ''}` : 'A pagar'}
              </span>
            ),
          },
        ]}
        mobileCard={(e) => (
          <div className="space-y-1">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-sm text-foreground">{e.category}</p>
              <span className="font-semibold text-sm">{formatBRL(Number(e.amount))}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {e.paid ? 'Pago' : `Vence ${format(parseISO(e.due_date || e.expense_date), 'dd/MM')}`}
              {e.supplier ? ` · ${e.supplier}` : ''}
            </p>
          </div>
        )}
      />

      <Dialog open={!!form} onOpenChange={(o) => { if (!o) setForm(null); }}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
          <DialogHeader><DialogTitle>{form?.id ? 'Editar conta' : 'Nova conta a pagar'}</DialogTitle></DialogHeader>
          {form && (
            <form className="space-y-3" onSubmit={(ev) => { ev.preventDefault(); save.mutate(form); }}>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Valor (R$) *</Label>
                  <Input inputMode="decimal" autoFocus value={form.amount} onChange={(ev) => setForm({ ...form, amount: ev.target.value })} placeholder="0,00" required />
                </div>
                <div className="space-y-1.5"><Label>Data da compra *</Label>
                  <Input type="date" value={form.date} onChange={(ev) => setForm({ ...form, date: ev.target.value })} required />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>{form.installments > 1 ? '1º vencimento' : 'Vencimento'}</Label>
                  <Input type="date" value={form.dueDate} onChange={(ev) => setForm({ ...form, dueDate: ev.target.value })} placeholder="Igual à data" />
                </div>
                <div className="space-y-1.5"><Label>Parcelas</Label>
                  <Input type="number" min={1} max={48} disabled={!!form.id || form.recurring} value={form.installments}
                    onChange={(ev) => setForm({ ...form, installments: Math.max(1, Math.min(48, Number(ev.target.value) || 1)) })} />
                </div>
              </div>
              <div className="space-y-1.5"><Label>Fornecedor</Label>
                <Input value={form.supplier} onChange={(ev) => setForm({ ...form, supplier: ev.target.value })} placeholder="Ex.: Distribuidora X, Imobiliária" />
              </div>
              <div className="space-y-1.5"><Label>Categoria *</Label>
                <Select value={form.category} onValueChange={(v) => v && setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue placeholder="Escolha" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    <SelectItem value={OTHER}>Outra categoria…</SelectItem>
                  </SelectContent>
                </Select>
                {form.category === OTHER && (
                  <Input value={form.otherCategory} onChange={(ev) => setForm({ ...form, otherCategory: ev.target.value })} placeholder="Nome da categoria" />
                )}
              </div>
              <div className="space-y-1.5"><Label>Descrição</Label>
                <Input value={form.description} onChange={(ev) => setForm({ ...form, description: ev.target.value })} placeholder="Ex.: Instagram Ads, conta de luz" />
              </div>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>Já foi pago{form.installments > 1 && !form.id ? <span className="block text-xs text-muted-foreground">Marca só a 1ª parcela como paga.</span> : null}</span>
                <Switch checked={form.paid} onCheckedChange={(v) => setForm({ ...form, paid: v })} />
              </label>
              {form.paid && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Pago em</Label>
                    <Input type="date" value={form.paidAt} max={todayStr()} onChange={(ev) => setForm({ ...form, paidAt: ev.target.value })} />
                  </div>
                  <div className="space-y-1.5"><Label>Forma</Label>
                    <Select value={form.paymentMethod} onValueChange={(v) => setForm({ ...form, paymentMethod: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{Object.entries(PAY_METHODS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
              )}
              {!form.isCopy && (
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>Repete todo mês <span className="block text-xs text-muted-foreground">Aluguel, contador, internet… entra sozinha nos próximos meses.</span></span>
                  <Switch checked={form.recurring} onCheckedChange={(v) => setForm({ ...form, recurring: v })} />
                </label>
              )}
              <BrandButton type="submit" className="w-full" disabled={save.isPending}>Salvar</BrandButton>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
