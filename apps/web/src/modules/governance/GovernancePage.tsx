import type { ReactNode } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldOff } from 'lucide-react';
import type { Feature } from '@exact/shared';
import { cx, PageHeader, PlanLocked } from '@/components/ui';
import { useProject, type ProjectCtx } from '@/project/ProjectContext';
import { ChangeRequestDetail, ChangeRequestList } from './ChangeRequests';
import { DelegationsTab } from './Delegations';
import { DocumentsTab } from './Documents';
import { DrawingsTab } from './Drawings';
import { VariancesTab } from './Variances';

interface TabDef {
  path: string;
  label: string;
  feature?: Feature;
  allowed: (p: ProjectCtx) => boolean;
}

const gov = (p: ProjectCtx) => p.can('governance');

function useTabs(): TabDef[] {
  const { t } = useTranslation('governance');
  return [
    { path: 'change-requests', label: t('tabs.changeRequests'), feature: 'changeRequests', allowed: gov },
    { path: 'delegations', label: t('tabs.delegations'), feature: 'changeRequests', allowed: gov },
    { path: 'documents', label: t('tabs.documents'), feature: 'documents', allowed: gov },
    // Վ-7: site staff open the drawings register too (current revision only)
    { path: 'drawings', label: t('tabs.drawings'), feature: 'documents', allowed: (p) => p.can('governance') || p.can('execution') || p.can('issues') },
    { path: 'variances', label: t('tabs.variances'), allowed: gov },
  ];
}

function Forbidden() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
      <ShieldOff className="mx-auto mb-3 size-8 text-slate-400" />
      <p className="text-sm text-slate-600">{t('common.forbidden')}</p>
    </div>
  );
}

function TabGate({ tab, children }: { tab: TabDef; children: ReactNode }) {
  const p = useProject();
  if (!tab.allowed(p)) return <Forbidden />;
  if (tab.feature && !p.has(tab.feature)) return <PlanLocked feature={tab.feature} />;
  return <>{children}</>;
}

/** Governance (Կ-*): nested tabs under /p/:id/governance/*. */
export function GovernancePage() {
  const p = useProject();
  const { t } = useTranslation('governance');
  const tabs = useTabs();
  const visible = tabs.filter((x) => x.allowed(p));
  if (visible.length === 0) return <Forbidden />;
  const first = visible.find((x) => !x.feature || p.has(x.feature)) ?? visible[0];
  const byPath = Object.fromEntries(tabs.map((x) => [x.path, x]));
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 no-print">
        {visible.map((x) => (
          <NavLink
            key={x.path}
            to={`/p/${p.project.id}/governance/${x.path}`}
            className={({ isActive }) =>
              cx(
                '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition',
                isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800',
                x.feature && !p.has(x.feature) && 'opacity-60',
              )
            }
          >
            {x.label}
          </NavLink>
        ))}
      </div>
      <Routes>
        <Route index element={<Navigate to={first.path} replace />} />
        <Route path="change-requests" element={<TabGate tab={byPath['change-requests']}><ChangeRequestList /></TabGate>} />
        <Route path="change-requests/:crId" element={<TabGate tab={byPath['change-requests']}><ChangeRequestDetail /></TabGate>} />
        <Route path="delegations" element={<TabGate tab={byPath.delegations}><DelegationsTab /></TabGate>} />
        <Route path="documents" element={<TabGate tab={byPath.documents}><DocumentsTab /></TabGate>} />
        <Route path="drawings" element={<TabGate tab={byPath.drawings}><DrawingsTab /></TabGate>} />
        <Route path="variances" element={<TabGate tab={byPath.variances}><VariancesTab /></TabGate>} />
        <Route path="*" element={<Navigate to={first.path} replace />} />
      </Routes>
    </>
  );
}
