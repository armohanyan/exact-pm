import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import { api, ApiError } from './api';

/** GET with caching. The key is the path itself, so invalidating by prefix works: invalidate(['/projects/x/scope']). */
export function useApi<T>(path: string | null, opts: Omit<UseQueryOptions<T>, 'queryKey' | 'queryFn'> = {}) {
  return useQuery<T>({ queryKey: [path], queryFn: () => api.get<T>(path!), enabled: !!path && (opts.enabled ?? true), ...opts });
}

/**
 * Mutation helper: runs `fn`, shows a toast on error, and invalidates every cached GET whose path starts with one of `invalidate`.
 */
export function useAction<TArgs = void, TRes = unknown>(fn: (args: TArgs) => Promise<TRes>, opts: { invalidate?: string[]; success?: string; onSuccess?: (r: TRes) => void } = {}) {
  const qc = useQueryClient();
  const { t } = useTranslation();
  return useMutation<TRes, unknown, TArgs>({
    mutationFn: fn,
    onSuccess: (r) => {
      for (const prefix of opts.invalidate ?? []) {
        qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && (q.queryKey[0] as string).startsWith(prefix) });
      }
      if (opts.success) toast.success(opts.success);
      opts.onSuccess?.(r);
    },
    onError: (e) => toast.error(errorText(e, t)),
  });
}

export function errorText(e: unknown, t: TFunction) {
  if (e instanceof ApiError) {
    if (e.status === 403) return t('errors.forbidden') as string;
    return t(`errors.${e.code}`, { defaultValue: e.message || t('errors.generic') }) as string;
  }
  return t('errors.generic') as string;
}
