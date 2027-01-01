import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import './i18n';
import './index.css';
import { AuthProvider } from './auth/AuthContext';
import App from './App';
import { ApiError } from './lib/api';

/** The session expired or was revoked (password change, "sign out everywhere"): drop the user, RequireAuth sends them to /login. */
const onAuthError = (e: unknown) => {
  if (e instanceof ApiError && e.status === 401) queryClient.setQueryData(['auth/me'], null);
};

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onAuthError }),
  mutationCache: new MutationCache({ onError: onAuthError }),
  defaultOptions: {
    queries: {
      retry: (n, e) => n < 1 && !(e instanceof ApiError && [401, 403, 404].includes(e.status)),
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
        <Toaster richColors position="top-center" closeButton />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
