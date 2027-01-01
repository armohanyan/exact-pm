import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, FolderPlus, Lock, Plus } from 'lucide-react';
import { CURRENCIES, PROJECT_KINDS, type ProjectIndicators, type Traffic } from '@exact/shared';
import { useAuth } from '@/auth/AuthContext';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Progress, Select, Stat, Textarea, TrafficBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, fmtMoney, fmtPct } from '@/lib/format';
import type { Project } from '@/project/ProjectContext';
import { SCurve, type CurvePoint } from '@/modules/dashboard/charts';

interface Rollup {
  count: number;
  bac: number;
  ev: number;
  ac: number;
  eac: number;
  plannedPct: number;
  actualPct: number;
  spi: number;
  cpi: number;
  start: string | null;
  finish: string | null;
  forecastFinish: string | null;
  scheduleTraffic: Traffic;
  costTraffic: Traffic;
}
interface ProjectRow {
  project: Project;
  perspective: string;
  indicators: ProjectIndicators;
  deviation: number;
  actualsAllowed?: boolean;
  topRisks?: { id: string; code: string; title: string; score: number; impactDays: number }[];
}
interface Program {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

function RollupStats({ r, currency }: { r: Rollup; currency: string }) {
  const { t } = useTranslation('dashboard');
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Stat label={t('budget')} value={fmtMoney(r.bac, currency, { compact: true })} sub={`${t('eac')}: ${fmtMoney(r.eac, currency, { compact: true })}`} traffic={r.costTraffic} />
      <Stat
        label={t('progress')}
        value={fmtPct(r.actualPct)}
        sub={
          <div className="mt-2 space-y-1">
            <Progress value={r.actualPct} marker={r.plannedPct} tone={r.scheduleTraffic === 'green' ? 'green' : r.scheduleTraffic === 'yellow' ? 'yellow' : 'red'} />
            <div>
              {t('plannedPct')}: {fmtPct(r.plannedPct)}
            </div>
          </div>
        }
        traffic={r.scheduleTraffic}
      />
      <Stat label={t('finishWindow')} value={`${fmtDate(r.start)} – ${fmtDate(r.finish)}`} sub={`${t('forecastFinish')}: ${fmtDate(r.forecastFinish)}`} />
      <Stat label="SPI · CPI" value={`${r.spi.toFixed(2)} · ${r.cpi.toFixed(2)}`} sub={t('projectsN', { n: r.count })} />
    </div>
  );
}

/** Վ-4: worst deviation first. */
function ProjectTable({ rows }: { rows: ProjectRow[] }) {
  const { t } = useTranslation('dashboard');
  const tc = useTranslation().t;
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>{tc('levels.project')}</th>
            <th className="num">{t('budget')}</th>
            <th>{t('progress')}</th>
            <th>{t('scheduleQ')}</th>
            <th>{t('costQ')}</th>
            <th>{t('forecastFinish')}</th>
            <th>{t('topRisks')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const i = r.indicators;
            const days = i.scheduleDays;
            return (
              <tr key={r.project.id}>
                <td>
                  <Link to={`/p/${r.project.id}`} className="font-medium text-brand-700 hover:underline">
                    {r.project.code}
                  </Link>
                  <div className="text-xs text-slate-500">{r.project.name}</div>
                  <div className="mt-0.5 flex gap-1">
                    <Badge>{tc(`kinds.${r.project.kind}`)}</Badge>
                    <Badge tone="purple">{tc(`status.${r.project.status}`)}</Badge>
                  </div>
                </td>
                <td className="num">{fmtMoney(i.bac, r.project.currency, { compact: true })}</td>
                <td className="min-w-32">
                  <Progress value={i.actualPct} marker={i.plannedPct} tone={i.scheduleTraffic === 'green' ? 'green' : i.scheduleTraffic === 'yellow' ? 'yellow' : 'red'} />
                  <div className="mt-1 text-xs text-slate-500">
                    {fmtPct(i.actualPct, 0)} / {fmtPct(i.plannedPct, 0)}
                  </div>
                </td>
                <td>
                  {r.actualsAllowed === false ? '—' : <TrafficBadge traffic={i.scheduleTraffic}>{days > 0 ? t('late', { n: days }) : days < 0 ? t('ahead', { n: -days }) : t('onTime')}</TrafficBadge>}
                </td>
                <td>
                  {r.actualsAllowed === false ? '—' : (
                    <TrafficBadge traffic={i.costTraffic}>
                      {i.costVariance >= 0 ? '+' : '−'}
                      {fmtMoney(Math.abs(i.costVariance), r.project.currency, { compact: true })}
                    </TrafficBadge>
                  )}
                </td>
                <td className="whitespace-nowrap">{fmtDate(i.forecastFinish)}</td>
                <td className="max-w-64">
                  {(r.topRisks ?? []).length === 0 ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    <ul className="space-y-0.5 text-xs">
                      {r.topRisks!.map((x) => (
                        <li key={x.id} className="truncate">
                          <span className="font-mono text-slate-400">{x.code}</span> {x.title}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function NewProjectModal({ open, onClose, programs }: { open: boolean; onClose: () => void; programs: Program[] }) {
  const { t } = useTranslation();
  const { org } = useAuth();
  const [f, setF] = useState({ code: '', name: '', kind: 'construction', programId: '', currency: 'AMD', plannedStart: '', plannedFinish: '', buildingType: '', address: '', region: '', description: '' });
  const create = useAction(() => api.post<Project>('/projects', { ...f, programId: f.programId || null }), {
    invalidate: ['/projects', '/portfolio'],
    onSuccess: (p) => {
      onClose();
      window.location.href = `/p/${p.id}/scope`;
    },
  });
  const tier3 = (org?.plan ?? 1) >= 3;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('dashboard:newProject')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button loading={create.isPending} onClick={() => create.mutate()} disabled={!f.code || !f.name || !f.plannedStart || !f.plannedFinish}>
            {t('actions.create')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t('common.code')}>
          <Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
        </Field>
        <Field label={t('common.type')} hint={!tier3 ? t('plan.upgrade') : undefined}>
          <Select value={f.kind} disabled={!tier3} onChange={(e) => setF({ ...f, kind: e.target.value })} options={PROJECT_KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
        </Field>
        <Field label={t('common.name')} className="sm:col-span-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        {tier3 && (
          <Field label={t('levels.program')}>
            <Select value={f.programId} onChange={(e) => setF({ ...f, programId: e.target.value })} placeholder={t('levels.standalone')} options={programs.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} />
          </Field>
        )}
        <Field label={t('common.currency')}>
          <Select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
        </Field>
        <Field label={t('common.start')}>
          <Input type="date" value={f.plannedStart} onChange={(e) => setF({ ...f, plannedStart: e.target.value })} />
        </Field>
        <Field label={t('common.finish')}>
          <Input type="date" value={f.plannedFinish} onChange={(e) => setF({ ...f, plannedFinish: e.target.value })} />
        </Field>
        <Field label="Building type" className="sm:col-span-2">
          <Input value={f.buildingType} onChange={(e) => setF({ ...f, buildingType: e.target.value })} placeholder="12-storey monolithic residential…" />
        </Field>
        <Field label="Address">
          <Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        </Field>
        <Field label="Region">
          <Input value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} />
        </Field>
        <Field label={t('common.description')} className="sm:col-span-2">
          <Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function NewProgramModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [f, setF] = useState({ code: '', name: '', description: '' });
  const create = useAction(() => api.post('/programs', f), { invalidate: ['/programs', '/portfolio'], onSuccess: onClose });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('dashboard:newProgram')}
      footer={
        <Button loading={create.isPending} onClick={() => create.mutate()} disabled={!f.code || !f.name}>
          {t('actions.create')}
        </Button>
      }
    >
      <div className="grid gap-3">
        <Field label={t('common.code')}>
          <Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
        </Field>
        <Field label={t('common.name')}>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={t('common.description')}>
          <Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

/** Portfolio = the whole organization (Մ-1). Tiers 1–2 have one project: go straight into it. */
export function HomePage() {
  const { t } = useTranslation('dashboard');
  const tc = useTranslation().t;
  const { org, user } = useAuth();
  const [newP, setNewP] = useState(false);
  const [newPg, setNewPg] = useState(false);
  const projects = useApi<Project[]>('/projects');
  const programs = useApi<Program[]>('/programs');
  const tier3 = (org?.plan ?? 1) >= 3;
  const portfolio = useApi<{ totals: Rollup; programs: ({ program: Program } & Rollup)[]; projects: ProjectRow[]; restricted: Project[] }>(tier3 ? '/portfolio' : null);
  if (projects.isLoading || (tier3 && portfolio.isLoading)) return <Loading />;
  if (!tier3 || (projects.data?.length ?? 0) <= 1) {
    const first = user?.primaryProjectId && projects.data?.some((p) => p.id === user.primaryProjectId) ? user.primaryProjectId : projects.data?.[0]?.id;
    if (first && !tier3) return <Navigate to={`/p/${first}`} replace />;
  }
  if (portfolio.error) return <ErrorBox error={portfolio.error} />;
  const data = portfolio.data;
  const currency = org?.baseCurrency ?? 'AMD';
  const standalone = data?.projects.filter((r) => !r.project.programId) ?? [];
  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('portfolio')}</span> {org?.name}
          </span>
        }
        subtitle={t('computedNote')}
        actions={
          user?.isOrgAdmin && (
            <>
              {tier3 && (
                <Button variant="secondary" icon={<FolderPlus className="size-4" />} onClick={() => setNewPg(true)}>
                  {t('newProgram')}
                </Button>
              )}
              <Button icon={<Plus className="size-4" />} onClick={() => setNewP(true)}>
                {t('newProject')}
              </Button>
            </>
          )
        }
      />
      {(projects.data?.length ?? 0) === 0 && (
        <Card>
          <Empty icon={<Building2 className="size-8" />}>{t('noProjects')}</Empty>
        </Card>
      )}
      {data && data.projects.length > 0 && (
        <>
          <RollupStats r={data.totals} currency={currency} />
          {new Set(data.projects.map((p) => p.project.currency)).size > 1 && <p className="mt-2 text-xs text-amber-600">{t('mixedCurrency')}</p>}
          {data.programs.length > 0 && (
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.programs.map((pg) => (
                <Link key={pg.program.id} to={`/programs/${pg.program.id}`}>
                  <Card className="h-full transition hover:ring-brand-300">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold uppercase text-slate-400">
                          {t('program')} · {pg.program.code}
                        </div>
                        <div className="font-semibold text-slate-900">{pg.program.name}</div>
                        <div className="text-xs text-slate-500">{t('projectsN', { n: pg.count })}</div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <TrafficBadge traffic={pg.scheduleTraffic}>SPI {pg.spi.toFixed(2)}</TrafficBadge>
                        <TrafficBadge traffic={pg.costTraffic}>CPI {pg.cpi.toFixed(2)}</TrafficBadge>
                      </div>
                    </div>
                    <div className="mt-3">
                      <Progress value={pg.actualPct} marker={pg.plannedPct} />
                      <div className="mt-1 flex justify-between text-xs text-slate-500">
                        <span>{fmtMoney(pg.bac, currency, { compact: true })}</span>
                        <span>
                          {fmtDate(pg.start)} – {fmtDate(pg.finish)}
                        </span>
                      </div>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
          <Card title={t('compare')} actions={<span className="text-xs text-slate-400">{t('worstFirst')}</span>} className="mt-6" bodyClassName="p-0">
            <ProjectTable rows={data.projects} />
          </Card>
          {standalone.length > 0 && data.programs.length > 0 && (
            <p className="mt-2 text-xs text-slate-400">
              {t('standalone')}: {standalone.map((s) => s.project.code).join(', ')}
            </p>
          )}
        </>
      )}
      {data && data.restricted.length > 0 && (
        <Card title={t('restricted')} className="mt-6">
          <div className="flex flex-wrap gap-2">
            {data.restricted.map((p) => (
              <Link key={p.id} to={`/p/${p.id}`} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-sm hover:bg-slate-200">
                <Lock className="size-3 text-slate-400" /> {p.code} · {p.name}
              </Link>
            ))}
          </div>
        </Card>
      )}
      {!tier3 && (projects.data?.length ?? 0) > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.data?.map((p) => (
            <Link key={p.id} to={`/p/${p.id}`}>
              <Card className="hover:ring-brand-300">
                <div className="text-xs text-slate-400">{p.code}</div>
                <div className="font-semibold">{p.name}</div>
                <div className="mt-1 text-xs text-slate-500">{tc(`kinds.${p.kind}`)}</div>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <NewProjectModal open={newP} onClose={() => setNewP(false)} programs={programs.data ?? []} />
      <NewProgramModal open={newPg} onClose={() => setNewPg(false)} />
    </>
  );
}

/** Program = several related projects (Մ-3); numbers rolled up from projects (Մ-4). */
export function ProgramPage() {
  const { programId } = useParams();
  const { t } = useTranslation('dashboard');
  const q = useApi<{ program: Program; projects: ProjectRow[]; curve: CurvePoint[] } & Rollup>(`/programs/${programId}/summary`);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const d = q.data;
  const currency = d.projects[0]?.project.currency ?? 'AMD';
  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('program')}</span> {d.program.code} · {d.program.name}
          </span>
        }
        subtitle={d.program.description ?? t('computedNote')}
      />
      <RollupStats r={d} currency={currency} />
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title={t('curve')} className="xl:col-span-2">
          <SCurve data={d.curve} currency={currency} />
        </Card>
        <Card title={t('compare')} bodyClassName="space-y-4">
          {d.projects.map((r) => (
            <Link key={r.project.id} to={`/p/${r.project.id}`} className="block rounded-lg p-2 hover:bg-slate-50">
              <div className="flex items-center justify-between text-sm">
                <b>{r.project.code}</b>
                <span className="text-xs text-slate-500">{fmtMoney(r.indicators.bac, currency, { compact: true })}</span>
              </div>
              <Progress value={r.indicators.actualPct} marker={r.indicators.plannedPct} tone={r.indicators.scheduleTraffic === 'green' ? 'green' : r.indicators.scheduleTraffic === 'yellow' ? 'yellow' : 'red'} />
            </Link>
          ))}
        </Card>
      </div>
      <Card title={t('compare')} actions={<span className="text-xs text-slate-400">{t('worstFirst')}</span>} className="mt-4" bodyClassName="p-0">
        <ProjectTable rows={d.projects} />
      </Card>
    </>
  );
}
