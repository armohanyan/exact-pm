import { useMutation, useQuery, useQueryClient, type QueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import { api, ApiError } from './api';

/** GET with caching. The key is the path itself, so invalidating by prefix works: invalidate(['/projects/x/scope']). */
export function useApi<T>(path: string | null, opts: Omit<UseQueryOptions<T>, 'queryKey' | 'queryFn'> = {}) {
  return useQuery<T>({ queryKey: [path], queryFn: () => api.get<T>(path!), enabled: !!path && (opts.enabled ?? true), ...opts });
}

export interface ActionOptions<TRes> {
  /** Invalidate every cached GET whose path starts with one of these prefixes. */
  invalidate?: string[];
  /** Toast shown on success. */
  success?: string;
  onSuccess?: (r: TRes) => void;
  /** Module i18n namespace: `errors.<code>` is looked up there first (e.g. dependency_cycle). */
  ns?: string;
}

/**
 * Mutation helper: runs `fn`, shows a toast on error, and invalidates every cached GET whose path starts with one of `invalidate`.
 */
export function useAction<TArgs = void, TRes = unknown>(fn: (args: TArgs) => Promise<TRes>, opts: ActionOptions<TRes> = {}) {
  const qc = useQueryClient();
  const { t, i18n } = useTranslation(opts.ns);
  return useMutation<TRes, unknown, TArgs>({
    mutationFn: fn,
    onSuccess: (r) => {
      for (const prefix of opts.invalidate ?? []) invalidatePrefix(qc, prefix);
      if (opts.success) toast.success(opts.success);
      opts.onSuccess?.(r);
    },
    onError: (e) => {
      if (opts.ns && e instanceof ApiError) {
        const key = `errors.${e.code}`;
        if (i18n.exists(key, { ns: opts.ns })) {
          const details = (e.details && typeof e.details === 'object' ? e.details : {}) as Record<string, unknown>;
          toast.error(t(key, details));
          return;
        }
      }
      toast.error(errorText(e, t));
    },
  });
}

/** useAction with a module namespace for error messages. */
export const useModAction = <TArgs = void, TRes = unknown>(ns: string, fn: (args: TArgs) => Promise<TRes>, opts: Omit<ActionOptions<TRes>, 'ns'> = {}) => useAction<TArgs, TRes>(fn, { ...opts, ns });

/** Invalidate cached GETs by path prefix (query keys are the request path). */
export function invalidatePrefix(qc: QueryClient, prefix: string) {
  return qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith(prefix) });
}

export function errorText(e: unknown, t: TFunction) {
  if (e instanceof ApiError) {
    if (e.status === 403) return t('common:errors.forbidden');
    return t(`common:errors.${e.code}`, { defaultValue: e.message || t('common:errors.generic') });
  }
  return t('common:errors.generic');
}
