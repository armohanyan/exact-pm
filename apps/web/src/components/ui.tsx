/**
 * Small UI kit used by every module. Keep pages simple and consistent (Հ-9).
 */
import { clsx } from 'clsx';
import { Loader2, Lock, X } from 'lucide-react';
import { useEffect, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import type { Traffic } from '@exact/shared';
import { fmtMoney, trafficClass, trafficDot } from '@/lib/format';

export const cx = clsx;

/* ── Buttons ── */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
  secondary: 'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 shadow-sm',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
};
export function Button({ variant = 'primary', size = 'md', loading, icon, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean; icon?: ReactNode }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm',
        variants[variant],
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

/* ── Form fields ── */
export function Field({ label, hint, error, children, className }: { label?: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
    </label>
  );
}
const inputCls = 'block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-800 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-500';
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(inputCls, className)} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={cx(inputCls, className)} />;
export function Select({ className, options, placeholder, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: ReactNode }[]; placeholder?: string }) {
  return (
    <select {...p} className={cx(inputCls, 'pr-8', className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label as string}
        </option>
      ))}
    </select>
  );
}
export function Checkbox({ label, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  const id = useId();
  return (
    <label htmlFor={id} className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
      <input id={id} type="checkbox" {...p} className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
      {label}
    </label>
  );
}

/* ── Layout blocks ── */
export function Card({ title, actions, children, className, bodyClassName }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cx('rounded-xl bg-white shadow-sm ring-1 ring-slate-200', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </header>
      )}
      <div className={cx('p-4', bodyClassName)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode; count?: number }[] }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 no-print">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cx(
            '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition',
            value === t.value ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800',
          )}
        >
          {t.label}
          {t.count != null && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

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
  draft: 'slate', submitted: 'blue', checked: 'purple', approved: 'green', rejected: 'red', returned: 'red', closed: 'slate', open: 'yellow',
  in_progress: 'blue', done: 'green', todo: 'slate', cancelled: 'slate', planned: 'blue', held: 'green', answered: 'purple', proposed: 'purple',
  mitigating: 'blue', pending: 'yellow', paid: 'green', ordered: 'blue', received: 'green', partially_received: 'yellow', active: 'blue',
};
export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status] ?? 'slate'}>{t(`status.${status}`, { defaultValue: status })}</Badge>;
}

export const TrafficBadge = ({ traffic, children }: { traffic: Traffic; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', trafficClass[traffic])}>
    <span className={cx('size-2 rounded-full', trafficDot[traffic])} />
    {children}
  </span>
);

export function Stat({ label, value, sub, traffic, icon }: { label: ReactNode; value: ReactNode; sub?: ReactNode; traffic?: Traffic; icon?: ReactNode }) {
  return (
    <div className={cx('rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200', traffic && 'border-l-4', traffic === 'green' && 'border-l-emerald-500', traffic === 'yellow' && 'border-l-amber-500', traffic === 'red' && 'border-l-rose-500')}>
      <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
        {icon}
      </div>
      <div className="mt-1.5 text-xl font-semibold text-slate-900 tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('size-5 animate-spin text-brand-600', className)} />;
}
export function Loading() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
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
  const e = error as { code?: string; message?: string; status?: number };
  return (
    <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700 ring-1 ring-rose-200">
      {e?.status === 403 ? t('common.forbidden') : t(`errors.${e?.code}`, { defaultValue: e?.message ?? t('errors.generic') })}
    </div>
  );
}

/* ── Modal ── */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx('flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl', wide ? 'sm:max-w-4xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/* ── Money: respects price visibility (Շ-9, Ֆ-6) ── */
export function Money({ value, currency = 'AMD', hidden, compact, className }: { value: number | null | undefined; currency?: string; hidden?: boolean; compact?: boolean; className?: string }) {
  const { t } = useTranslation();
  if (hidden || value === null) {
    return (
      <span title={t('common.hiddenPrice')} className={cx('inline-flex items-center gap-1 text-slate-400', className)}>
        <Lock className="size-3" /> •••
      </span>
    );
  }
  return <span className={cx('tabular-nums', className)}>{fmtMoney(value, currency, { compact })}</span>;
}

/** Shown in place of a module that the organization's tier does not include (Հ-*). */
export function PlanLocked({ feature }: { feature?: string }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
      <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
        <Lock className="size-6" />
      </div>
      <h2 className="text-lg font-semibold">{t('plan.upgrade')}</h2>
      {feature && <p className="mt-1 text-xs text-slate-400">{feature}</p>}
      <a href="/org" className="mt-5 inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
        {t('plan.upgradeCta')}
      </a>
    </div>
  );
}

/** Horizontal progress bar (0..1). */
export function Progress({ value, tone = 'blue', marker }: { value: number; tone?: 'blue' | 'green' | 'yellow' | 'red'; marker?: number }) {
  const color = { blue: 'bg-brand-500', green: 'bg-emerald-500', yellow: 'bg-amber-500', red: 'bg-rose-500' }[tone];
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={cx('h-full rounded-full', color)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      {marker != null && <div className="absolute top-0 h-full w-0.5 bg-slate-700" style={{ left: `${Math.max(0, Math.min(1, marker)) * 100}%` }} />}
    </div>
  );
}
