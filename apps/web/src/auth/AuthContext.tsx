import { createContext, useContext, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import i18n from 'i18next';
import { api } from '@/lib/api';

export interface Me {
  id: string;
  orgId: string;
  email: string;
  name: string;
  title: string | null;
  locale: 'hy' | 'ru' | 'en';
  isOrgAdmin: boolean;
  primaryProjectId: string | null;
}
export interface Org {
  id: string;
  name: string;
  plan: 1 | 2 | 3;
  baseCurrency: string;
}

interface AuthState {
  user: Me | null;
  org: Org | null;
  loading: boolean;
  refresh: () => Promise<unknown>;
  logout: () => Promise<void>;
}
const Ctx = createContext<AuthState>({ user: null, org: null, loading: true, refresh: async () => {}, logout: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['auth/me'],
    queryFn: async () => {
      try {
        const r = await api.get<{ user: Me; org: Org }>('/auth/me');
        if (r.user.locale && !localStorage.getItem('lang')) void i18n.changeLanguage(r.user.locale);
        return r;
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
  });
  const value: AuthState = {
    user: q.data?.user ?? null,
    org: q.data?.org ?? null,
    loading: q.isLoading,
    refresh: () => q.refetch(),
    logout: async () => {
      await api.post('/auth/logout');
      qc.clear();
      window.location.href = '/login';
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
