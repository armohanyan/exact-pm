import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/lib/api';
import { cx } from './cx';

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('size-5 animate-spin text-brand-600', className)} aria-hidden />;
}

export function Loading() {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
      <Spinner /> {t('common.loading')}
    </div>
  );
}

export function Empty({ children, icon }: { children?: ReactNode; icon?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-sm text-slate-400">
      {icon}
      {children ?? t('common.empty')}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const e = error instanceof ApiError ? error : undefined;
  return (
    <div role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700 ring-1 ring-rose-200">
      {e?.status === 403 ? t('common.forbidden') : t(`errors.${e?.code ?? 'generic'}`, { defaultValue: e?.message ?? t('errors.generic') })}
    </div>
  );
}
