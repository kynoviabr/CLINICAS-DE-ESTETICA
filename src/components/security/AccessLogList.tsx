import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Download } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { ACCESS_LABEL } from '@/lib/accessLog';
import { useStaffDirectory } from '@/hooks/useStaffDirectory';
import { DataTable } from '@/components/ui/data-table';
import { BrandButton } from '@/components/ui/brand-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PAGE_SIZE } from '@/lib/table/tableState';
import { downloadCsv, toCsv } from '@/lib/csv';
import { useToast } from '@/hooks/use-toast';

type LogRow = {
  id: number; created_at: string; user_id: string; user_name: string | null;
  patient_id: string | null; patient_name: string | null; action: string; detail: string | null;
};
type LogPage = { total: number; rows: LogRow[] };

const KINDS = [
  { value: 'all', label: 'Todos os tipos' },
  { value: 'ficha', label: 'Ficha' },
  { value: 'anamnese', label: 'Anamnese' },
  { value: 'fotos', label: 'Fotos' },
  { value: 'contratos', label: 'Contratos' },
  { value: 'arquivos', label: 'Arquivos' },
  { value: 'lgpd', label: 'Exportação e anonimização' },
];
const EXPORT_LIMIT = 5000;
const when = (iso: string) => format(new Date(iso), 'dd/MM/yyyy HH:mm');

/** Registro de acessos (só administradores), da clínica toda ou de uma paciente. */
export default function AccessLogList({ clinicId, patientId, showPatient = false }: { clinicId: string | null; patientId?: string; showPatient?: boolean }) {
  const { toast } = useToast();
  const { staff } = useStaffDirectory(clinicId);
  const [kind, setKind] = useState('all');
  const [person, setPerson] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  useEffect(() => setPage(1), [kind, person, from, to]);

  const args = {
    p_kind: kind === 'all' ? null : kind,
    p_user_id: person === 'all' ? null : person,
    p_patient_id: patientId ?? null,
    p_from: from || null,
    p_to: to || null,
  };
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['access-log', clinicId, args, page],
    enabled: !!clinicId,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<LogPage> => {
      const { data: d, error: e } = await supabase.rpc('access_log_page', { ...args, p_limit: PAGE_SIZE, p_offset: (page - 1) * PAGE_SIZE });
      if (e) throw e;
      return d as unknown as LogPage;
    },
  });

  const exportCsv = async () => {
    if ((data?.total ?? 0) > EXPORT_LIMIT) {
      toast({ title: 'Muitos registros para um arquivo', description: `Filtre por período para ficar com até ${EXPORT_LIMIT.toLocaleString('pt-BR')} registros.`, variant: 'destructive' });
      return;
    }
    setExporting(true);
    try {
      const { data: d, error: e } = await supabase.rpc('access_log_page', { ...args, p_limit: EXPORT_LIMIT, p_offset: 0 });
      if (e) throw e;
      const rows = (d as unknown as LogPage).rows;
      const csv = toCsv(
        ['Data e hora', 'Quem acessou', 'O que fez', 'Paciente', 'Detalhe'],
        rows.map((r) => [when(r.created_at), r.user_name || 'Usuário', ACCESS_LABEL[r.action] || r.action, r.patient_name || '', r.detail || '']),
      );
      downloadCsv(`registro-de-acessos-${format(new Date(), 'yyyy-MM-dd')}.csv`, csv);
    } catch {
      toast({ title: 'Não foi possível exportar', variant: 'destructive' });
    } finally {
      setExporting(false);
    }
  };

  if (error) return <p className="text-sm text-muted-foreground">Só administradores veem o registro de acessos.</p>;

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <div className="space-y-1">
          <Label className="text-xs">Tipo</Label>
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Pessoa da equipe</Label>
          <Select value={person} onValueChange={setPerson}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toda a equipe</SelectItem>
              {staff.map((s) => <SelectItem key={s.user_id} value={s.user_id}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="acesso-de">De</Label>
          <Input id="acesso-de" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="acesso-ate">Até</Label>
          <Input id="acesso-ate" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <BrandButton variant="outline" onClick={exportCsv} disabled={exporting || !data?.total}>
          <Download className="h-4 w-4" /> {exporting ? 'Exportando…' : 'Exportar CSV'}
        </BrandButton>
      </div>

      <DataTable<LogRow>
        caption="Registro de acessos"
        columns={[
          { key: 'quando', header: 'Data e hora', cell: (r) => <span className="whitespace-nowrap">{when(r.created_at)}</span> },
          { key: 'quem', header: 'Quem acessou', cell: (r) => <span className="font-medium">{r.user_name || 'Usuário'}</span> },
          { key: 'acao', header: 'O que fez', cell: (r) => (
            <span>{ACCESS_LABEL[r.action] || r.action}{r.detail && <span className="block text-xs text-muted-foreground">{r.detail}</span>}</span>
          ) },
          ...(showPatient ? [{ key: 'paciente', header: 'Paciente', cell: (r: LogRow) => r.patient_name || '—' }] : []),
        ]}
        rows={data?.rows ?? []}
        rowKey={(r) => String(r.id)}
        total={data?.total ?? 0}
        page={page}
        onPage={setPage}
        loading={isLoading}
        onRetry={() => void refetch()}
        empty={{ title: 'Nenhum acesso encontrado', description: 'Mude os filtros ou espere a equipe abrir fichas, fotos e contratos.' }}
      />
    </div>
  );
}
