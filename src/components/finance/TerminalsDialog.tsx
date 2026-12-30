import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Landmark, Pencil, Plus, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { BrandButton } from '@/components/ui/brand-button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { todayIso } from '@/lib/finance/installments';
import { BRANDS, describeTerminal, parseRates, rateToForm, ratesOn, type RateForm, type Terminal, type TerminalRate } from '@/lib/finance/terminals';

type Form = Omit<Terminal, 'id' | 'rates'> & { id?: string; max: number; rates: RateForm[]; validFrom: string; current: TerminalRate[] };

const emptyRate = (brand: string, max: number): RateForm => ({ brand, pix: '', debit: '', credit: Array(max).fill('') });
const newForm = (kind: 'terminal' | 'account'): Form => ({
  name: '', active: true, kind, credit_mode: 'advance', advance_days: 1, debit_days: 1, pix_days: 0, deposit_account_id: null,
  max: 12, rates: [emptyRate('all', 12)], validFrom: todayIso(), current: [],
});
const editForm = (t: Terminal): Form => {
  const current = ratesOn(t, todayIso());
  const max = Math.max(1, ...current.map((r) => r.credit_fees?.length ?? 0));
  const size = current.some((r) => r.credit_fees) ? max : 12;
  const sorted = [...current].sort((a, b) => Number(b.brand === 'all') - Number(a.brand === 'all'));
  return { ...t, max: size, rates: sorted.length ? sorted.map((r) => rateToForm(r, size)) : [emptyRate('all', size)], validFrom: todayIso(), current };
};

export function useTerminals(clinicId: string | null | undefined) {
  return useQuery({
    queryKey: ['payment-terminals', clinicId],
    enabled: !!clinicId,
    queryFn: async () => {
      const { data, error } = await supabase.from('payment_terminals')
        .select('id, name, active, kind, credit_mode, advance_days, debit_days, pix_days, deposit_account_id, rates:payment_terminal_rates(valid_from, brand, pix_fee, debit_fee, credit_fees)')
        .eq('clinic_id', clinicId!).order('name');
      if (error) throw error;
      return (data || []) as unknown as Terminal[];
    },
  });
}

function Days({ id, label, value, max, onChange }: { id: string; label: string; value: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Input id={id} type="number" min={0} max={max} value={value} onChange={(e) => onChange(Math.max(0, Math.min(max, Math.trunc(Number(e.target.value)) || 0)))} />
    </div>
  );
}

/** Maquininhas e contas da clínica: taxa e prazo de cada forma de pagamento. */
export function TerminalsDialog({ clinicId, open, onOpenChange }: { clinicId: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: terminals = [], isLoading, isError, refetch } = useTerminals(clinicId);
  const [editing, setEditing] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const today = todayIso();
  const accounts = terminals.filter((t) => t.kind === 'account');

  const edit = (form: Form | null) => { setError(null); setEditing(form); };
  const patch = (p: Partial<Form>) => { setError(null); setEditing((c) => c && { ...c, ...p }); };
  const setRate = (brand: string, p: Partial<RateForm>) => patch({ rates: editing!.rates.map((r) => (r.brand === brand ? { ...r, ...p } : r)) });
  const setMax = (max: number) => patch({ max, rates: editing!.rates.map((r) => ({ ...r, credit: Array.from({ length: max }, (_, i) => r.credit[i] ?? '') })) });

  const currentDate = editing?.current[0]?.valid_from;
  const changed = !!editing && (editing.current.length === 0
    || JSON.stringify(parseRates(editing.rates, editing.kind).rates) !== JSON.stringify(parseRates(editForm({ ...editing, id: '', rates: editing.current }).rates, editing.kind).rates));

  const save = async () => {
    if (!editing) return;
    if (editing.name.trim().length < 2) { setError('Dê um nome, como "Stone da recepção".'); return; }
    const { rates, error: invalid } = parseRates(editing.rates, editing.kind);
    if (invalid) { setError(invalid); return; }
    setSaving(true);
    const { kind, active, credit_mode, advance_days, debit_days, pix_days, deposit_account_id } = editing;
    const { error: failed } = await supabase.rpc('save_payment_terminal', {
      p_clinic_id: clinicId, p_terminal_id: editing.id ?? null,
      p_data: { name: editing.name.trim(), kind, active, credit_mode, advance_days, debit_days, pix_days, deposit_account_id },
      p_rates: changed ? rates : null, p_valid_from: editing.validFrom,
    });
    setSaving(false);
    if (failed) { toast({ title: 'Não foi possível salvar', description: failed.message, variant: 'destructive' }); return; }
    toast({ title: kind === 'account' ? 'Conta salva' : 'Maquininha salva' });
    edit(null);
    qc.invalidateQueries({ queryKey: ['payment-terminals', clinicId] });
  };

  const isTerminal = editing?.kind === 'terminal';
  const freeBrands = Object.keys(BRANDS).filter((b) => !editing?.rates.some((r) => r.brand === b));

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) edit(null); onOpenChange(v); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{!editing ? 'Maquininhas e contas' : `${editing.id ? 'Editar' : 'Nova'} ${isTerminal ? 'maquininha' : 'conta'}`}</DialogTitle>
          <DialogDescription>
            {!editing ? 'Cadastre a taxa e o prazo de cada forma de pagamento. O sistema calcula quanto você recebe e quando.'
              : isTerminal ? 'Copie as taxas do contrato ou do aplicativo da operadora.' : 'Use para o Pix que cai direto no banco, sem passar pela maquininha.'}
          </DialogDescription>
        </DialogHeader>

        {!editing && (
          <div className="space-y-2">
            {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : isError ? (
              <div className="flex items-center justify-between gap-2 rounded-md bg-muted p-3 text-sm">
                Não foi possível carregar as maquininhas. <BrandButton size="sm" variant="outline" onClick={() => refetch()}>Tentar de novo</BrandButton>
              </div>
            ) : terminals.length === 0 && <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">Nenhuma maquininha ou conta cadastrada.</p>}
            {terminals.map((t) => (
              <div key={t.id} className={`flex items-start justify-between gap-3 rounded-lg border p-3 text-sm ${t.active ? '' : 'opacity-60'}`}>
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium">
                    {t.kind === 'account' ? <Landmark className="h-4 w-4 shrink-0" /> : <CreditCard className="h-4 w-4 shrink-0" />} {t.name}{!t.active && ' (desativada)'}
                  </p>
                  <p className="text-xs text-muted-foreground">{describeTerminal(t, today)}</p>
                  {t.deposit_account_id && <p className="text-xs text-muted-foreground">Deposita em {accounts.find((a) => a.id === t.deposit_account_id)?.name ?? 'outra conta'}</p>}
                </div>
                <BrandButton size="sm" variant="outline" onClick={() => edit(editForm(t))}><Pencil className="h-4 w-4" /> Editar</BrandButton>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-1">
              <BrandButton size="sm" onClick={() => edit(newForm('terminal'))}><Plus className="h-4 w-4" /> Nova maquininha</BrandButton>
              <BrandButton size="sm" variant="outline" onClick={() => edit(newForm('account'))}><Plus className="h-4 w-4" /> Nova conta</BrandButton>
            </div>
          </div>
        )}

        {editing && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="term-name" className="text-xs">Nome</Label>
                <Input id="term-name" maxLength={60} placeholder={isTerminal ? 'Ex.: Stone da recepção' : 'Ex.: Itaú da clínica'} value={editing.name} onChange={(e) => patch({ name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="term-active" className="text-xs">Situação</Label>
                <Select value={editing.active ? 'on' : 'off'} onValueChange={(v) => patch({ active: v === 'on' })}>
                  <SelectTrigger id="term-active"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="on">Ativa</SelectItem><SelectItem value="off">Desativada</SelectItem></SelectContent>
                </Select>
              </div>
              {isTerminal && accounts.length > 0 && (
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="term-account" className="text-xs">Conta em que o dinheiro cai</Label>
                  <Select value={editing.deposit_account_id ?? 'none'} onValueChange={(v) => patch({ deposit_account_id: v === 'none' ? null : v })}>
                    <SelectTrigger id="term-account"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Não informada</SelectItem>
                      {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Prazo para o dinheiro cair</h3>
                <p className="text-xs text-muted-foreground">Em dias depois da venda. 0 = na hora.</p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Days id="days-pix" label="Pix" value={editing.pix_days} max={30} onChange={(v) => patch({ pix_days: v })} />
                {isTerminal && <Days id="days-debit" label="Débito" value={editing.debit_days} max={30} onChange={(v) => patch({ debit_days: v })} />}
                {isTerminal && editing.credit_mode === 'advance' && <Days id="days-credit" label="Crédito" value={editing.advance_days} max={90} onChange={(v) => patch({ advance_days: v })} />}
              </div>
              {isTerminal && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="credit-mode" className="text-xs">Crédito parcelado</Label>
                    <Select value={editing.credit_mode} onValueChange={(v) => patch({ credit_mode: v })}>
                      <SelectTrigger id="credit-mode"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="advance">Recebo tudo de uma vez</SelectItem>
                        <SelectItem value="flow">Uma parcela a cada 30 dias</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="credit-max" className="text-xs">Máximo de parcelas</Label>
                    <Select value={String(editing.max)} onValueChange={(v) => setMax(Number(v))}>
                      <SelectTrigger id="credit-max"><SelectValue /></SelectTrigger>
                      <SelectContent>{Array.from({ length: 24 }, (_, i) => <SelectItem key={i} value={String(i + 1)}>{i + 1}x</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </section>

            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Taxas em %</h3>
                <p className="text-xs text-muted-foreground">Sem custo: 0. Não aceita: deixe vazio.{isTerminal && ' Se recebe antecipado, use a taxa total, já com a antecipação.'}</p>
              </div>
              {editing.rates.map((r) => (
                <div key={r.brand} className="space-y-3 rounded-lg border p-3">
                  {editing.rates.length > 1 && (
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">{r.brand === 'all' ? 'Todas as outras bandeiras' : BRANDS[r.brand]}</p>
                      {r.brand !== 'all' && <BrandButton size="sm" variant="ghost" onClick={() => patch({ rates: editing.rates.filter((x) => x.brand !== r.brand) })}><X className="h-4 w-4" /> Remover</BrandButton>}
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {r.brand === 'all' && <FeeInput label="Pix" id={`${r.brand}-pix`} value={r.pix} onChange={(pix) => setRate(r.brand, { pix })} />}
                    {isTerminal && <FeeInput label="Débito" id={`${r.brand}-debit`} value={r.debit} onChange={(debit) => setRate(r.brand, { debit })} />}
                  </div>
                  {isTerminal && (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {r.credit.map((c, i) => (
                        <FeeInput key={i} label={i === 0 ? 'Crédito 1x' : `${i + 1}x`} id={`${r.brand}-c${i + 1}`} value={c}
                          onChange={(v) => setRate(r.brand, { credit: r.credit.map((x, k) => (k === i ? v : x)) })} />
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {isTerminal && freeBrands.length > 0 && (
                <Select value="" onValueChange={(b) => patch({ rates: [...editing.rates, { ...editing.rates.find((r) => r.brand === 'all')!, brand: b, pix: '' }] })}>
                  <SelectTrigger aria-label="Adicionar taxa de uma bandeira" className="sm:w-72"><SelectValue placeholder="Uma bandeira tem taxa diferente?" /></SelectTrigger>
                  <SelectContent>{freeBrands.map((b) => <SelectItem key={b} value={b}>{BRANDS[b]}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </section>

            {editing.id && changed && (
              <div className="space-y-1">
                <Label htmlFor="valid-from" className="text-xs">As novas taxas valem a partir de</Label>
                <Input id="valid-from" type="date" className="sm:w-56" value={editing.validFrom} onChange={(e) => patch({ validFrom: e.target.value || today })} />
                <p className="text-xs text-muted-foreground">
                  Vendas já registradas não mudam.{currentDate && ` Para corrigir a tabela atual, use a data dela: ${currentDate.split('-').reverse().join('/')}.`}
                </p>
              </div>
            )}

            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <BrandButton variant="ghost" onClick={() => edit(null)} disabled={saving}>Voltar</BrandButton>
              <BrandButton disabled={saving} onClick={save}>{saving ? 'Salvando…' : isTerminal ? 'Salvar maquininha' : 'Salvar conta'}</BrandButton>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FeeInput({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={`fee-${id}`} className="text-xs">{label}</Label>
      <Input id={`fee-${id}`} inputMode="decimal" maxLength={7} className="tabular-nums" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
