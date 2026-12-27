import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, Loading, PageHeader } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import type { Project } from '@/project/ProjectContext';

/** Portfolio (organization level). Rollups are added by the dashboard module. */
export function HomePage() {
  const { t } = useTranslation();
  const q = useApi<Project[]>('/projects');
  if (q.isLoading) return <Loading />;
  return (
    <>
      <PageHeader title={t('levels.portfolio')} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {q.data?.map((p) => (
          <Link key={p.id} to={`/p/${p.id}`}>
            <Card className="hover:ring-brand-300">
              <div className="text-xs text-slate-400">{p.code}</div>
              <div className="font-semibold">{p.name}</div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}

export function ProgramPage() {
  return <HomePage />;
}
