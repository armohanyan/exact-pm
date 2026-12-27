import type { ReactNode } from 'react';
import { ShieldOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Feature, Module } from '@exact/shared';
import { useProject } from '@/project/ProjectContext';
import { PlanLocked } from './ui';

/**
 * Wrap every project page: checks the module permission of the viewer's roles and the tier feature of the project's organization.
 * <Gate module="risks" feature="risks"><RisksPage/></Gate>
 */
export function Gate({ module, feature, level = 'view', children }: { module?: Module; feature?: Feature; level?: 'view' | 'edit'; children: ReactNode }) {
  const p = useProject();
  const { t } = useTranslation();
  if (feature && !p.has(feature)) return <PlanLocked feature={feature} />;
  if (module && !p.can(module, level)) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
        <ShieldOff className="mx-auto mb-3 size-8 text-slate-400" />
        <p className="text-sm text-slate-600">{t('common.forbidden')}</p>
      </div>
    );
  }
  return <>{children}</>;
}
