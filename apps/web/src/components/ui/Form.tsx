import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cx } from './cx';

export function Field({ label, hint, error, children, className }: { label?: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block min-w-0', className)}>
      {label && <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
      {error && (
        <span role="alert" className="mt-1 block text-xs text-rose-600">
          {error}
        </span>
      )}
    </label>
  );
}

/**
 * 16px text on phones (iOS zooms into smaller inputs), 14px from `sm` up.
 * Taller on touch screens so fields are easy to tap.
 */
const inputCls =
  'block w-full min-w-0 rounded-lg border-0 bg-white px-3 py-2 text-base text-slate-800 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-brand-500 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500 sm:text-sm pointer-coarse:min-h-11';

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(inputCls, className)} />;

export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={cx(inputCls, className)} />;

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export function Select({ className, options, placeholder, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { options: SelectOption[]; placeholder?: string }) {
  return (
    <select {...p} className={cx(inputCls, 'pr-8', className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label as string}
        </option>
      ))}
    </select>
  );
}

export function Checkbox({ label, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  const id = useId();
  return (
    <label htmlFor={p.id ?? id} className={cx('inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700 pointer-coarse:min-h-9', className)}>
      <input id={p.id ?? id} type="checkbox" {...p} className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 pointer-coarse:size-5" />
      {label}
    </label>
  );
}

const gridCols = {
  1: '',
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-2 lg:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
} as const;

/**
 * Responsive form layout: one column on phones, `cols` columns from tablet width up.
 * Use `className="sm:col-span-2"` on a child to make it span.
 */
export function FormGrid({ cols = 2, gap = 'md', children, className }: { cols?: keyof typeof gridCols; gap?: 'sm' | 'md'; children: ReactNode; className?: string }) {
  return <div className={cx('grid grid-cols-1', gap === 'sm' ? 'gap-2' : 'gap-3', gridCols[cols], className)}>{children}</div>;
}
