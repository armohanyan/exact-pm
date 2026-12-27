import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Gate } from '@/components/Gate';
import { PageHeader, Tabs } from '@/components/ui';
import { useProject } from '@/project/ProjectContext';
import { CashflowTab } from './CashflowTab';
import { ContractsTab } from './ContractsTab';
import { EstimateTab } from './EstimateTab';
import { PaymentsTab } from './PaymentsTab';
import { useFinanceErrors } from './shared';

type Tab = 'estimate' | 'contracts' | 'payments' | 'cashflow';

/** finance/* — tabs live in the URL: finance/estimate, finance/contracts, finance/payments, finance/cashflow. */
export function FinancePage() {
  return (
    <Gate module="finance">
      <Finance />
    </Gate>
  );
}

function Finance() {
  useFinanceErrors();
  const { t } = useTranslation('finance');
  const p = useProject();
  const loc = useLocation();
  const nav = useNavigate();
  const seg = (loc.pathname.split('/finance/')[1] ?? '').split('/')[0] as Tab;
  const tab: Tab = (['estimate', 'contracts', 'payments', 'cashflow'] as Tab[]).includes(seg) ? seg : 'estimate';
  const lock = (f: boolean) => (f ? '' : ' 🔒');
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Tabs<Tab>
        value={tab}
        onChange={(v) => nav(`/p/${p.project.id}/finance/${v}`)}
        tabs={[
          { value: 'estimate', label: t('tabs.estimate') },
          { value: 'contracts', label: t('tabs.contracts') + lock(p.has('contracts')) },
          { value: 'payments', label: t('tabs.payments') + lock(p.has('contracts')) },
          { value: 'cashflow', label: t('tabs.cashflow') },
        ]}
      />
      <Routes>
        <Route index element={<Navigate to="estimate" replace />} />
        <Route path="estimate" element={<EstimateTab />} />
        <Route
          path="contracts"
          element={
            <Gate module="finance" feature="contracts">
              <ContractsTab />
            </Gate>
          }
        />
        <Route
          path="payments"
          element={
            <Gate module="finance" feature="contracts">
              <PaymentsTab />
            </Gate>
          }
        />
        <Route path="cashflow" element={<CashflowTab />} />
        <Route path="*" element={<Navigate to="estimate" replace />} />
      </Routes>
    </>
  );
}
