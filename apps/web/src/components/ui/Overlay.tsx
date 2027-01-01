import { X } from 'lucide-react';
import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useClickOutside, useEscape, useFocusTrap, useLockBodyScroll } from '@/lib/dom';
import { IconButton } from './Button';
import { cx } from './cx';

/**
 * Dialog. A bottom sheet on phones, a centred window from `sm` up.
 * Locks page scroll, traps focus, closes on Escape or a click on the backdrop.
 */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEscape(open, onClose);
  useLockBodyScroll(open);
  useFocusTrap(ref, open);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx('flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-xl outline-none sm:max-h-[90vh] sm:rounded-2xl', wide ? 'sm:max-w-4xl' : 'sm:max-w-lg')}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 pl-4 pr-2 sm:pl-5">
          <h2 id={titleId} className="min-w-0 truncate text-base font-semibold text-slate-900">
            {title}
          </h2>
          <IconButton label={t('actions.close', { defaultValue: 'Close' })} icon={<X className="size-5" />} onClick={onClose} />
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-5 sm:pb-3 [&>button]:w-full sm:[&>button]:w-auto">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Side panel that slides over the page (mobile / tablet navigation, filters). */
export function Drawer({
  open,
  onClose,
  title,
  side = 'left',
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  side?: 'left' | 'right';
  children: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEscape(open, onClose);
  useLockBodyScroll(open);
  useFocusTrap(ref, open);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 bg-slate-900/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={cx(
          'absolute inset-y-0 flex w-[min(20rem,88vw)] flex-col bg-white shadow-xl outline-none',
          'pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]',
          side === 'left' ? 'left-0 animate-[drawer-in-left_160ms_ease-out]' : 'right-0 animate-[drawer-in-right_160ms_ease-out]',
          className,
        )}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0 truncate text-sm font-semibold text-slate-800">{title}</div>
          <IconButton label={t('actions.close', { defaultValue: 'Close' })} icon={<X className="size-5" />} onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Dropdown panel anchored to a trigger. On phones it becomes a full-width panel under the top bar.
 * The trigger is rendered by the caller via `trigger({ open, toggle })`.
 */
export function Popover({
  open,
  onClose,
  trigger,
  children,
  align = 'right',
  className,
}: {
  open: boolean;
  onClose: () => void;
  trigger: ReactNode;
  children: ReactNode;
  align?: 'left' | 'right';
  className?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  useEscape(open, onClose);
  useClickOutside([wrap], open, onClose);
  return (
    <div ref={wrap} className="relative">
      {trigger}
      {open && (
        <div
          className={cx(
            'fixed inset-x-2 top-14 z-40 mt-1 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-xl bg-white shadow-lg ring-1 ring-slate-200',
            'sm:absolute sm:inset-x-auto sm:top-full sm:mt-2 sm:w-80',
            align === 'right' ? 'sm:right-0' : 'sm:left-0',
            className,
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
