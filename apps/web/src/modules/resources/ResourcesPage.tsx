/** Resources (Ռ-*): demand for every tier; purchasing, warehouse and invoices need the `procurement` tier feature. */
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ErrorBox, Loading, PageHeader, PlanLocked, Tabs } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { fmtDate } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { DemandTab } from './DemandTab';
import { InvoicesTab } from './InvoicesTab';
import { PurchasingTab } from './PurchasingTab';
import type { Meta } from './types';
import { WarehouseTab } from './WarehouseTab';

type Tab = 'demand' | 'purchasing' | 'warehouse' | 'invoices';
const TABS: Tab[] = ['demand', 'purchasing', 'warehouse', 'invoices'];

export function ResourcesPage() {
  const { t } = useTranslation('resources');
  const p = useProject();
  const nav = useNavigate();
  const sub = (useParams()['*'] ?? '').split('/')[0];
  const tab: Tab = sub === 'stock' ? 'warehouse' : TABS.includes(sub as Tab) ? (sub as Tab) : 'demand';
  const meta = useApi<Meta>(`${p.base}/resources/meta`);
  const proc = p.has('procurement');
  return (
    <>
      <PageHeader title={t('title')} subtitle={`${t('subtitle')}${meta.data ? ` · ${fmtDate(meta.data.dataDate)}` : ''}`} />
      <Tabs value={tab} onChange={(v) => nav(`/p/${p.project.id}/resources/${v}`)} tabs={TABS.map((v) => ({ value: v, label: t(`tabs.${v}`) }))} />
      {meta.isLoading ? (
        <Loading />
      ) : meta.error || !meta.data ? (
        <ErrorBox error={meta.error} />
      ) : tab === 'demand' ? (
        <DemandTab meta={meta.data} />
      ) : !proc ? (
        <PlanLocked feature="procurement" />
      ) : tab === 'purchasing' ? (
        <PurchasingTab meta={meta.data} />
      ) : tab === 'warehouse' ? (
        <WarehouseTab meta={meta.data} />
      ) : (
        <InvoicesTab meta={meta.data} />
      )}
    </>
  );
}
