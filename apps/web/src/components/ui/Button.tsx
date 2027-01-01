import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
  secondary: 'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 shadow-sm',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
};

/** Keyboard focus ring shared by every interactive element of the kit. */
export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  /** Stretch to the full width (useful in mobile sheets). */
  block?: boolean;
}

export function Button({ variant = 'primary', size = 'md', loading, icon, block, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      {...rest}
      disabled={rest.disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex max-w-full items-center justify-center gap-1.5 rounded-lg text-center font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        focusRing,
        // Bigger touch targets on touch screens (phones, tablets).
        // Long labels wrap on phones instead of pushing the page wider; small (table) buttons never wrap.
        size === 'sm' ? 'whitespace-nowrap px-2.5 py-1 text-xs pointer-coarse:min-h-9' : 'px-3.5 py-2 text-sm sm:whitespace-nowrap pointer-coarse:min-h-11',
        variants[variant],
        block && 'w-full',
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Required: read by screen readers and shown as a tooltip. */
  label: string;
  icon: ReactNode;
  variant?: 'ghost' | 'secondary' | 'danger';
  size?: 'sm' | 'md';
  /** Small red counter in the corner (e.g. unread notifications). */
  badge?: number;
}

/** Square button with only an icon. Always has an accessible name. */
export function IconButton({ label, icon, variant = 'ghost', size = 'md', badge, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        'relative inline-flex shrink-0 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-50',
        focusRing,
        size === 'sm' ? 'size-7 pointer-coarse:size-9' : 'size-9 pointer-coarse:size-11',
        variant === 'ghost' && 'text-slate-500 hover:bg-slate-100 hover:text-slate-700',
        variant === 'secondary' && 'bg-white text-slate-600 ring-1 ring-inset ring-slate-300 hover:bg-slate-50',
        variant === 'danger' && 'text-rose-600 hover:bg-rose-50',
        className,
      )}
    >
      {icon}
      {badge != null && badge > 0 && (
        <span className="absolute right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-4 text-white">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  );
}
