import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { endOfMonth, format, startOfMonth, subDays, subMonths } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatBRL } from '@/lib/proposals/sale';
import { getLeadSourceMeta } from '@/lib/crm/model';
import { closeRate, periodRange, type OriginPeriod } from '@/lib/crm/origins';

/** Painel por origem/campanha (admin e vendas): de onde vêm as pacientes que fecham. */
export function CrmOriginsPanel() {
  const [period, setPeriod] = useState<OriginPeriod>('this_month');
  const { from, to } = useMemo(() => periodRange(period, new Date(), { startOfMonth, endOfMonth, subMonths, subDays }), [period]);
  const { data = [], isLoading, isError } = useQuery({
    queryKey: ['crm-origins', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('crm_origin_report', { p_from: from, p_to: to });
      if (error) throw error;
      return data ?? [];
    },
  });
  const totals = data.reduce((t, r) => ({ n: t.n + Number(r.new_count), won: t.won + Number(r.won), amount: t.amount + Number(r.won_amount) }), { n: 0, won: 0, amount: 0 });

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="text-base">Origens</CardTitle>
        <Select value={period} onValueChange={(v) => setPeriod(v as OriginPeriod)}>
          <SelectTrigger className="w-44" aria-label="Período"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="this_month">Este mês</SelectItem>
            <SelectItem value="last_month">Mês passado</SelectItem>
            <SelectItem value="90_days">Últimos 90 dias</SelectItem>
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground mb-3">
          Contatos que chegaram de {format(new Date(`${from}T12:00:00`), 'dd/MM/yyyy')} a {format(new Date(`${to}T12:00:00`), 'dd/MM/yyyy')} · {totals.n} novos · {totals.won} fechados · {formatBRL(totals.amount)}
        </p>
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p>
          : isError ? <p className="text-sm text-destructive">Não foi possível carregar as origens.</p>
          : data.length === 0 ? <p className="text-sm text-muted-foreground py-6 text-center">Nenhum contato novo neste período.</p>
          : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground border-b">
                    <th className="py-2 pr-3 font-medium">Origem</th>
                    <th className="py-2 px-2 font-medium text-right">Novos</th>
                    <th className="py-2 px-2 font-medium text-right">Conversaram</th>
                    <th className="py-2 px-2 font-medium text-right">Em agendamento</th>
                    <th className="py-2 px-2 font-medium text-right">Agendados (compareceram)</th>
                    <th className="py-2 px-2 font-medium text-right">Fechados</th>
                    <th className="py-2 px-2 font-medium text-right">Perdidos</th>
                    <th className="py-2 pl-2 font-medium text-right">Fechamento</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((r) => (
                    <tr key={r.source} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{r.source === 'Não informada' ? r.source : getLeadSourceMeta(r.source).label}</td>
                      <td className="py-2 px-2 text-right">{r.new_count}</td>
                      <td className="py-2 px-2 text-right">{r.talked}</td>
                      <td className="py-2 px-2 text-right">{r.scheduling}</td>
                      <td className="py-2 px-2 text-right">{r.scheduled} ({r.attended})</td>
                      <td className="py-2 px-2 text-right">{r.won} · {formatBRL(Number(r.won_amount))}</td>
                      <td className="py-2 px-2 text-right">{r.lost}</td>
                      <td className="py-2 pl-2 text-right">{closeRate(Number(r.won), Number(r.new_count))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </CardContent>
    </Card>
  );
}
