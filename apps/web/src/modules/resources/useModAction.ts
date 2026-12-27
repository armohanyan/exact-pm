import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api';

/**
 * Like useAction, but error codes are looked up in the module namespace first (`errors.<code>` in the module i18n),
 * so module-specific errors (dependency_cycle, split_qty_mismatch …) show a proper message.
 */
export function useModAction<TArgs = void, TRes = unknown>(ns: string, fn: (args: TArgs) => Promise<TRes>, opts: { invalidate?: string[]; success?: string; onSuccess?: (r: TRes) => void } = {}) {
  const qc = useQueryClient();
  const { t, i18n } = useTranslation(ns);
  return useMutation<TRes, unknown, TArgs>({
    mutationFn: fn,
    onSuccess: (r) => {
      for (const prefix of opts.invalidate ?? []) {
        qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && (q.queryKey[0] as string).startsWith(prefix) });
      }
      if (opts.success) toast.success(opts.success);
      opts.onSuccess?.(r);
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        const key = `errors.${e.code}`;
        const details = (e.details && typeof e.details === 'object' ? e.details : {}) as Record<string, unknown>;
        if (i18n.exists(key, { ns })) return toast.error(t(key, details));
        if (e.status === 403) return toast.error(t('common:errors.forbidden'));
        return toast.error(t(`common:errors.${e.code}`, { defaultValue: e.message || t('common:errors.generic') }));
      }
      toast.error(t('common:errors.generic'));
    },
  });
}
