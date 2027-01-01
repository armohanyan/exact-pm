import { Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Traffic } from '@exact/shared';
import { clamp01, fmtMoney, trafficClass, trafficDot } from '@/lib/format';
import { cx } from './cx';

const badgeTone = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-500/10',
  blue: 'bg-brand-50 text-brand-700 ring-brand-600/20',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  yellow: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  red: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  purple: 'bg-violet-50 text-violet-700 ring-violet-600/20',
};
export type Tone = keyof typeof badgeTone;

export const Badge = ({ tone = 'slate', children, className }: { tone?: Tone; children: ReactNode; className?: string }) => (
  <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', badgeTone[tone], className)}>{children}</span>
);

/** Status → colour, shared by all registers. */
export const STATUS_TONE: Record<string, Tone> = {
  draft: 'slate',
  submitted: 'blue',
  checked: 'purple',
  approved: 'green',
  rejected: 'red',
  returned: 'red',
  closed: 'slate',
  open: 'yellow',
  in_progress: 'blue',
  done: 'green',
  todo: 'slate',
  cancelled: 'slate',
  planned: 'blue',
  held: 'green',
  answered: 'purple',
  proposed: 'purple',
  mitigating: 'blue',
  pending: 'yellow',
  paid: 'green',
  ordered: 'blue',
  received: 'green',
  partially_received: 'yellow',
  active: 'blue',
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status] ?? 'slate'}>{t(`status.${status}`, { defaultValue: status })}</Badge>;
}

export const TrafficBadge = ({ traffic, children }: { traffic: Traffic; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', trafficClass[traffic])}>
    <span className={cx('size-2 rounded-full', trafficDot[traffic])} aria-hidden />
    {children}
  </span>
);

export function Stat({ label, value, sub, traffic, icon }: { label: ReactNode; value: ReactNode; sub?: ReactNode; traffic?: Traffic; icon?: ReactNode }) {
  return (
    <div
      className={cx(
        'min-w-0 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 sm:p-4',
        traffic && 'border-l-4',
        traffic === 'green' && 'border-l-emerald-500',
        traffic === 'yellow' && 'border-l-amber-500',
        traffic === 'red' && 'border-l-rose-500',
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
        <span className="min-w-0 truncate">{label}</span>
        {icon}
      </div>
      <div className="mt-1.5 truncate text-lg font-semibold tabular-nums text-slate-900 sm:text-xl">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

/** Responsive grid of <Stat> tiles: 2 per row on phones, more on wider screens. */
export function StatGrid({ children, cols = 4, className }: { children: ReactNode; cols?: 3 | 4 | 5 | 6; className?: string }) {
  const wide = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-3 xl:grid-cols-6' }[cols];
  return <div className={cx('grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3', wide, className)}>{children}</div>;
}

/* ── Money: respects price visibility (Շ-9, Ֆ-6) ── */
export function Money({ value, currency = 'AMD', hidden, compact, className }: { value: number | null | undefined; currency?: string; hidden?: boolean; compact?: boolean; className?: string }) {
  const { t } = useTranslation();
  if (hidden || value === null) {
    return (
      <span title={t('common.hiddenPrice')} className={cx('inline-flex items-center gap-1 text-slate-400', className)}>
        <Lock className="size-3" aria-hidden /> •••
      </span>
    );
  }
  return <span className={cx('tabular-nums', className)}>{fmtMoney(value, currency, { compact })}</span>;
}

/** Shown in place of a module that the organization's tier does not include (Հ-*). */
export function PlanLocked({ feature }: { feature?: string }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 sm:p-8">
      <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
        <Lock className="size-6" aria-hidden />
      </div>
      <h2 className="text-lg font-semibold">{t('plan.upgrade')}</h2>
      {feature && <p className="mt-1 text-xs text-slate-400">{feature}</p>}
      <Link to="/org" className="mt-5 inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
        {t('plan.upgradeCta')}
      </Link>
    </div>
  );
}

/** Horizontal progress bar (0..1). */
export function Progress({ value, tone = 'blue', marker, label }: { value: number; tone?: 'blue' | 'green' | 'yellow' | 'red'; marker?: number; label?: string }) {
  const color = { blue: 'bg-brand-500', green: 'bg-emerald-500', yellow: 'bg-amber-500', red: 'bg-rose-500' }[tone];
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamp01(value) * 100)}
      className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100"
    >
      <div className={cx('h-full rounded-full', color)} style={{ width: `${clamp01(value) * 100}%` }} />
      {marker != null && <div className="absolute top-0 h-full w-0.5 bg-slate-700" style={{ left: `${clamp01(marker) * 100}%` }} />}
    </div>
  );
}
