import { Navigate, useLocation } from 'react-router-dom';
import { PageHeader } from '@/components/ui/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlState } from '@/hooks/useUrlState';
import { useUserRole } from '@/hooks/useUserRole';
import { useClinicFeatures } from '@/hooks/useClinicFeatures';
import { FINANCE_TABS, financeTabUrl, visibleFinanceTabs, type FinanceTab } from '@/lib/ux/financeTabs';
import SimpleFinancePage from './SimpleFinancePage';
import ExpensesPage from './ExpensesPage';
import CashFlowPage from './CashFlowPage';
import ReceiptsByMethodPage from './ReceiptsByMethodPage';
import DrePage from './DrePage';

const KEYS = FINANCE_TABS.map((t) => t.key);

/** Financeiro num lugar só: Resumo, A pagar, Caixa, Por forma de pagamento e DRE. */
export default function FinancePage() {
  const { role } = useUserRole();
  const { isEnabled } = useClinicFeatures();
  const [tab, setTab] = useUrlState<FinanceTab>('aba', 'resumo', KEYS);
  const visible = visibleFinanceTabs({ expenses: isEnabled('expenses'), role });
  const current: FinanceTab = visible.includes(tab) ? tab : 'resumo';

  const body = (
    <>
      {current === 'resumo' && <SimpleFinancePage />}
      {current === 'a-pagar' && <ExpensesPage embedded />}
      {current === 'caixa' && <CashFlowPage embedded />}
      {current === 'formas' && <ReceiptsByMethodPage embedded />}
      {current === 'dre' && <DrePage embedded />}
    </>
  );

  return (
    <div>
      <PageHeader title="Financeiro" description="O que entrou, o que vai entrar, o que pagar e o resultado do mês." />
      {visible.length > 1 ? (
        <Tabs value={current} onValueChange={(v) => setTab(v as FinanceTab)}>
          <TabsList className="mb-4 h-auto max-w-full flex-wrap justify-start">
            {FINANCE_TABS.filter((t) => visible.includes(t.key)).map((t) => (
              <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={current} className="mt-0">{body}</TabsContent>
        </Tabs>
      ) : body}
    </div>
  );
}

/** Endereços antigos (/clinic/despesas, /clinic/financeiro/caixa…) abrem a aba certa. */
export function FinanceTabRedirect({ tab }: { tab: FinanceTab }) {
  const { search } = useLocation();
  return <Navigate to={financeTabUrl(tab, search)} replace />;
}
