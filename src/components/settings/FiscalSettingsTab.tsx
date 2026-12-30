import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BrandButton } from '@/components/ui/brand-button';
import { PageState } from '@/components/ui/page-state';
import { useToast } from '@/hooks/use-toast';
import { useUserRole } from '@/hooks/useUserRole';
import { callFiscal, useFiscalSettings } from '@/hooks/useFiscal';
import { supabase } from '@/integrations/supabase/client';
import { fiscalKeyName, formatServiceCode, normalizeServiceCode } from '@/lib/finance/fiscal';
import { errorMessage } from '@/lib/errors';

type Check = { ok: boolean; message: string | null; system?: string | null; certificate?: boolean | null; ready?: boolean | null; warnings?: string[] };

const EMPTY = { enabled: false, environment: 'homologacao', tax_regime: 'simples', municipal_registration: '', service_code: '', service_description: 'Serviços de estética', iss_rate: '' };

/** Configurações › Nota fiscal. A chave do emissor nunca passa por esta tela. */
export function FiscalSettingsTab() {
  const { clinicId } = useUserRole();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useFiscalSettings(clinicId);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);

  useEffect(() => {
    if (!data) return;
    setForm({
      enabled: data.enabled, environment: data.environment, tax_regime: data.tax_regime, municipal_registration: data.municipal_registration ?? '',
      service_code: formatServiceCode(data.service_code), service_description: data.service_description,
      iss_rate: data.iss_rate === null ? '' : String(data.iss_rate).replace('.', ','),
    });
  }, [data]);

  if (isLoading) return <PageState kind="loading" />;
  if (isError || !clinicId) return <PageState kind="error" onRetry={() => refetch()} />;

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    const code = normalizeServiceCode(form.service_code);
    const iss = form.iss_rate.trim() ? Number(form.iss_rate.replace(',', '.')) : null;
    const problem = form.service_code.trim() && !code ? 'O código de serviço tem 6 números.'
      : iss !== null && !(iss >= 0 && iss <= 5) ? 'O ISS vai de 0 a 5%.'
      : form.enabled && (!code || iss === null) ? 'Para ativar, preencha o código de serviço e o ISS.'
      : form.service_description.trim().length < 5 ? 'Escreva a descrição que sai na nota.' : null;
    if (problem) { toast({ title: 'Confira os dados', description: problem, variant: 'destructive' }); return; }
    setSaving(true);
    try {
      const { error } = await supabase.from('clinic_fiscal_settings').upsert({
        clinic_id: clinicId, enabled: form.enabled, environment: form.environment, tax_regime: form.tax_regime,
        municipal_registration: form.municipal_registration.trim() || null, service_code: code, iss_rate: iss,
        service_description: form.service_description.trim(), updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      setCheck(null);
      qc.invalidateQueries({ queryKey: ['fiscal-settings'] });
      qc.invalidateQueries({ queryKey: ['fiscal-pending'] });
      toast({ title: 'Nota fiscal salva' });
    } catch (e) {
      toast({ title: 'Não foi possível salvar', description: errorMessage(e, 'Tente de novo.'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setChecking(true);
    try {
      setCheck(await callFiscal<Check>({ action: 'check', clinicId }));
    } catch (e) {
      setCheck({ ok: false, message: errorMessage(e, 'Tente de novo.') });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Nota fiscal de serviço</CardTitle>
          <CardDescription>Peça estes dados ao contador. Eles entram em todas as notas da clínica.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
            <span>Emitir notas pelo sistema<span className="block text-xs text-muted-foreground">Mostra a aba Notas fiscais no Financeiro.</span></span>
            <Switch checked={form.enabled} onCheckedChange={(v) => set('enabled', v)} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="nf-env">Tipo de nota</Label>
              <Select value={form.environment} onValueChange={(v) => set('environment', v)}>
                <SelectTrigger id="nf-env"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="homologacao">Teste, sem valor fiscal</SelectItem>
                  <SelectItem value="producao">Com valor fiscal</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Precisa estar igual no painel do emissor.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nf-regime">Regime da empresa</Label>
              <Select value={form.tax_regime} onValueChange={(v) => set('tax_regime', v)}>
                <SelectTrigger id="nf-regime"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="simples">Simples Nacional</SelectItem>
                  <SelectItem value="mei">MEI</SelectItem>
                  <SelectItem value="normal">Lucro presumido ou real</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nf-code-default">Código de serviço padrão</Label>
              <Input id="nf-code-default" inputMode="numeric" maxLength={8} placeholder="00.00.00" value={form.service_code} onChange={(e) => set('service_code', e.target.value)} />
              <p className="text-xs text-muted-foreground">Um tratamento pode ter outro código, na tela dele.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nf-iss">ISS (%)</Label>
              <Input id="nf-iss" inputMode="decimal" value={form.iss_rate} onChange={(e) => set('iss_rate', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nf-im">Inscrição municipal</Label>
              <Input id="nf-im" maxLength={20} value={form.municipal_registration} onChange={(e) => set('municipal_registration', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nf-desc-default">Descrição que sai na nota</Label>
              <Input id="nf-desc-default" maxLength={300} value={form.service_description} onChange={(e) => set('service_description', e.target.value)} />
              <p className="text-xs text-muted-foreground">O número do contrato entra no fim. Ex.: {form.service_description.trim() || 'Serviços de estética'}. Contrato CT-20261124-8992</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">CNPJ, regime e inscrição municipal que valem na nota são os cadastrados no emissor. Aqui eles ficam para consulta.</p>
          <BrandButton onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar nota fiscal'}</BrandButton>
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Ligação com o emissor</CardTitle>
          <CardDescription>As notas saem pela Notaas. A chave fica guardada no servidor, nunca nesta tela.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm">Nome do segredo desta clínica no Supabase:</p>
          <code className="block break-all rounded-lg border bg-muted/40 p-3 text-xs">{fiscalKeyName(clinicId)}</code>
          <BrandButton variant="outline" onClick={test} disabled={checking || !data}>{checking ? 'Testando…' : 'Testar ligação'}</BrandButton>
          {!data && <p className="text-xs text-muted-foreground">Salve os dados acima antes de testar.</p>}
          {check && (
            <div role="status" className={`rounded-lg border p-3 text-sm ${check.ok ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'}`}>
              <p className="font-medium">{check.ok ? 'O emissor aceitou os dados da clínica.' : 'O emissor não aceitou.'}</p>
              {check.message && <p>{check.message}</p>}
              {check.certificate === false && <p>Falta enviar o certificado digital A1 no painel do emissor.</p>}
              {check.system && <p>Sistema usado pela cidade: {check.system}</p>}
              {check.warnings?.map((w) => <p key={w}>{w}</p>)}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
