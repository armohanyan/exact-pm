import { Link, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, Coins, Flame, Info, ShieldAlert, TrendingUp } from 'lucide-react';
import type { Module, ProjectIndicators, Traffic } from '@exact/shared';
import { Gate } from '@/components/Gate';
import { Badge, Card, cx, Empty, ErrorBox, Loading, PageHeader, Progress, Stat, TrafficBadge } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtMoney, fmtPct, trafficClass } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { CashChart, SCurve, type CashRow, type CurvePoint } from './charts';

export interface DashboardData {
  project: { id: string; code: string; name: string; currency: string; plannedStart: string; plannedFinish: string };
  perspective: 'cost' | 'contract';
  dataDate: string;
  actualsAllowed: boolean;
  indicators: ProjectIndicators;
  curve: CurvePoint[];
  cash: { current: (CashRow & { plannedNet: number; actualNet: number }) | null; next: (CashRow & { plannedNet: number; actualNet: number }) | null; rows: CashRow[] };
  late: { id: string; code: string; name: string; packageName: string; finish: string; planned: number; done: number; critical: boolean }[];
  overruns: { po: string; supplier: string; material: string; unitPrice: number; basePrice: number; pct: number }[];
  overdueTasks: { id: string; title: string; dueDate: string; group: string; assignee: string | null }[];
  quality: { kind: string; n: number; critical: number }[];
  pending: { kind: string; id: string; title: string; link: string; since: string | null }[];
  needsExplanation: { metric: 'cost' | 'schedule'; deviationPct: number }[];
  unpriced: number;
  unscheduled: number;
}

/** Վ-3: deviations in plain words and colour, not only SPI/CPI. */
function Headline({ ind, currency, actuals, plannedFinish }: { ind: ProjectIndicators; currency: string; actuals: boolean; plannedFinish: string }) {
  const { t } = useTranslation('dashboard');
  const days = ind.scheduleDays;
  const schedText = days > 0 ? t('late', { n: days }) : days < 0 ? t('ahead', { n: -days }) : t('onTime');
  const cv = ind.costVariance;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className={cx('rounded-2xl p-5 ring-1 ring-inset', trafficClass[ind.scheduleTraffic])}>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide opacity-80">
          <CalendarClock className="size-4" /> {t('scheduleQ')}
        </div>
        <div className="mt-2 text-3xl font-bold">{actuals ? schedText : '—'}</div>
        <div className="mt-1 text-sm opacity-80">
          {t('forecastFinish')}: <b>{fmtDate(ind.forecastFinish)}</b> · {t('plannedFinish', { date: fmtDate(plannedFinish) })}
        </div>
      </div>
      <div className={cx('rounded-2xl p-5 ring-1 ring-inset', trafficClass[ind.costTraffic])}>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide opacity-80">
          <Coins className="size-4" /> {t('costQ')}
        </div>
        <div className="mt-2 text-3xl font-bold">{actuals ? t('spent', { amount: fmtMoney(ind.ac, currency, { compact: true }) }) : '—'}</div>
        <div className="mt-1 text-sm opacity-80">{actuals ? t(cv >= 0 ? 'over' : 'under', { amount: fmtMoney(Math.abs(cv), currency, { compact: true }) }) : ''}</div>
      </div>
    </div>
  );
}

function Dashboard() {
  const { t } = useTranslation('dashboard');
  const p = useProject();
  const q = useApi<DashboardData>(`${p.base}/dashboard`);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const d = q.data;
  const ind = d.indicators;
  const cur = d.project.currency;
  const link = (to: string) => `/p/${p.project.id}/${to}`;
  const tone = (tr: Traffic) => (tr === 'green' ? 'green' : tr === 'yellow' ? 'yellow' : 'red');
  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={
          <>
            {t('dataDate')}: <b>{fmtDate(d.dataDate)}</b> · {t(`perspective.${d.perspective}`)}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-1.5">
            {d.unpriced > 0 && <Badge tone="yellow">{t('unpriced', { n: d.unpriced })}</Badge>}
            {d.unscheduled > 0 && <Badge tone="yellow">{t('unscheduled', { n: d.unscheduled })}</Badge>}
          </div>
        }
      />
      {!d.actualsAllowed && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-brand-50 p-3 text-sm text-brand-800 ring-1 ring-brand-200">
          <Info className="size-4 shrink-0" /> {t('planOnly')}
        </div>
      )}
      {d.needsExplanation.length > 0 && (
        <Link to={link('governance')} className="mb-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200 hover:bg-rose-100">
          <AlertTriangle className="size-4 shrink-0" />
          <span className="flex-1">
            {t('explain')}: {d.needsExplanation.map((n) => `${t(`explainMetric.${n.metric}`)} ${n.deviationPct}%`).join(' · ')}
          </span>
          <ArrowRight className="size-4" />
        </Link>
      )}

      <Headline ind={ind} currency={cur} actuals={d.actualsAllowed} plannedFinish={d.project.plannedFinish} />

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label={t('actualPct')}
          value={d.actualsAllowed ? fmtPct(ind.actualPct) : '—'}
          sub={
            <div className="mt-2 space-y-1">
              <Progress value={ind.actualPct} marker={ind.plannedPct} tone={tone(ind.scheduleTraffic)} />
              <div>
                {t('plannedPct')}: {fmtPct(ind.plannedPct)}
              </div>
            </div>
          }
          traffic={d.actualsAllowed ? ind.scheduleTraffic : undefined}
        />
        <Stat label={t('forecastFinish')} value={fmtDate(ind.forecastFinish)} sub={t('plannedFinish', { date: fmtDate(d.project.plannedFinish) })} traffic={d.actualsAllowed ? ind.scheduleTraffic : undefined} />
        <Stat label={t('eac')} value={fmtMoney(ind.eac, cur, { compact: true })} sub={t('bac', { amount: fmtMoney(ind.bac, cur, { compact: true }) })} traffic={d.actualsAllowed ? ind.eacTraffic : undefined} />
        <Stat label="SPI · CPI" value={d.actualsAllowed ? `${ind.spi.toFixed(2)} · ${ind.cpi.toFixed(2)}` : '—'} sub={`${t('pv')} ${fmtMoney(ind.pv, cur, { compact: true })} · ${t('ev')} ${fmtMoney(ind.ev, cur, { compact: true })}`} icon={<TrendingUp className="size-4" />} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title={t('pending')} className="xl:col-span-1" bodyClassName="p-0">
          {d.pending.length === 0 ? (
            <Empty icon={<CheckCircle2 className="size-6 text-emerald-400" />}>{t('noPending')}</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.pending.map((x) => (
                <li key={`${x.kind}-${x.id}`}>
                  <Link to={link(x.link)} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-slate-50">
                    <Badge tone="blue">{t(`pendingKinds.${x.kind}`)}</Badge>
                    <span className="flex-1 truncate">{x.title}</span>
                    <ArrowRight className="size-4 text-slate-300" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t('curve')} className="xl:col-span-2">
          <SCurve data={d.curve} currency={cur} />
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title={t('cash')} className="xl:col-span-2">
          <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(['current', 'next'] as const).map((k) => {
              const r = d.cash[k];
              return (
                <div key={k} className="rounded-xl bg-slate-50 p-3 text-sm">
                  <div className="mb-1 text-xs font-semibold uppercase text-slate-500">{t(k === 'current' ? 'thisMonth' : 'nextMonth')}</div>
                  {r ? (
                    <div className="grid grid-cols-3 gap-2 tabular-nums">
                      <div>
                        <div className="text-xs text-slate-400">{t('inflow')}</div>
                        <div className="font-semibold text-emerald-700">{fmtMoney(r.plannedIn + r.actualIn, cur, { compact: true })}</div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">{t('outflow')}</div>
                        <div className="font-semibold text-rose-700">{fmtMoney(r.plannedOut + r.actualOut, cur, { compact: true })}</div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">{t('net')}</div>
                        <div className="font-semibold">{fmtMoney(r.plannedNet + r.actualNet, cur, { compact: true })}</div>
                      </div>
                    </div>
                  ) : (
                    '—'
                  )}
                </div>
              );
            })}
          </div>
          <CashChart rows={d.cash.rows} currency={cur} />
        </Card>
        <Card title={t('quality')} actions={<ShieldAlert className="size-4 text-slate-400" />}>
          {d.quality.length === 0 ? (
            <Empty>—</Empty>
          ) : (
            <ul className="space-y-2 text-sm">
              {d.quality.map((x) => (
                <li key={x.kind} className="flex items-center justify-between">
                  <Link to={link('issues')} className="hover:text-brand-700">
                    {t(`issueKinds.${x.kind}`)}
                  </Link>
                  <span className="flex items-center gap-2">
                    {x.critical > 0 && (
                      <Badge tone="red">
                        <Flame className="size-3" /> {t('criticalN', { n: x.critical })}
                      </Badge>
                    )}
                    <b className="tabular-nums">{x.n}</b>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title={t('lateWorks')} bodyClassName="p-0" className="xl:col-span-1">
          {d.late.length === 0 ? (
            <Empty>{t('noLate')}</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.late.map((w) => (
                <li key={w.id} className="px-4 py-2.5 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">{w.code}</span>
                    <span className="flex-1 truncate">{w.name}</span>
                    {w.critical && <Badge tone="red">{t('critical')}</Badge>}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <span className="truncate">{w.packageName}</span>
                    <span className="ml-auto whitespace-nowrap">{t('gap', { p: fmtPct(w.planned, 0), d: fmtPct(w.done, 0) })}</span>
                  </div>
                  <div className="mt-1">
                    <Progress value={w.done} marker={w.planned} tone={w.critical ? 'red' : 'yellow'} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t('overdueTasks')} bodyClassName="p-0">
          {d.overdueTasks.length === 0 ? (
            <Empty>{t('noOverdue')}</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.overdueTasks.map((x) => (
                <li key={x.id}>
                  <Link to={link('tasks')} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-slate-50">
                    <span className="flex-1 truncate">{x.title}</span>
                    <span className="text-xs text-slate-400">{x.assignee}</span>
                    <Badge tone="red">{fmtDate(x.dueDate)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t('overruns')} bodyClassName="p-0">
          {d.overruns.length === 0 ? (
            <Empty>{p.access.prices.cost ? t('noOverruns') : '—'}</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.overruns.map((x, i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{x.material}</div>
                    <div className="text-xs text-slate-400">
                      {x.po} · {x.supplier}
                    </div>
                  </div>
                  <div className="text-right text-xs tabular-nums">
                    <div>{fmtMoney(x.unitPrice, cur)}</div>
                    <div className="text-slate-400 line-through">{fmtMoney(x.basePrice, cur)}</div>
                  </div>
                  <TrafficBadge traffic={x.pct > 0.1 ? 'red' : x.pct > 0.05 ? 'yellow' : 'green'}>+{fmtPct(x.pct)}</TrafficBadge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

/** Users without a dashboard (e.g. site specialists, Շ-7) land on their first available section instead. */
const FALLBACK: [Module, string][] = [['execution', 'execution/daily-log'], ['scope', 'scope'], ['resources', 'resources'], ['finance', 'finance'], ['schedule', 'schedule'], ['issues', 'issues'], ['tasks', 'tasks']];

export function DashboardPage() {
  const p = useProject();
  if (!p.can('dashboard')) {
    const f = FALLBACK.find(([m]) => p.can(m));
    if (f) return <Navigate to={`/p/${p.project.id}/${f[1]}`} replace />;
  }
  return (
    <Gate module="dashboard">
      <Dashboard />
    </Gate>
  );
}
