/** Ռ-1 / Ժ-4 demand: materials, labour and machinery by month, per-line drill-down, plan vs issued (Ռ-6). */
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Badge, Card, Checkbox, Empty, ErrorBox, Loading, Money, Progress, Select, cx } from '@/components/ui';
import { qs } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtMonth, fmtNum, fmtPct } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import type { CompareRow, Demand, Meta } from './types';

type View = 'materials' | 'labor' | 'machine' | 'lines' | 'compare';

export function DemandTab({ meta }: { meta: Meta }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const [view, setView] = useState<View>('materials');
  const [packageId, setPackageId] = useState('');
  const [showCost, setShowCost] = useState(false);
  const q = useApi<Demand>(`${p.base}/resources/demand${qs({ packageId })}`);
  const d = q.data;
  const cur = meta.currency;
  const unit = (u: string) => t(`common:units.${u}`, { defaultValue: u });

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">{t('demand.hint')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap overflow-hidden rounded-lg ring-1 ring-slate-300">
          {(['materials', 'labor', 'machine', 'lines', 'compare'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={cx('px-3 py-1.5 text-sm font-medium', view === v ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50')}>
              {t(`demand.views.${v}`)}
            </button>
          ))}
        </div>
        {view !== 'compare' && (
          <Select className="w-auto" value={packageId} onChange={(e) => setPackageId(e.target.value)} placeholder={t('demand.allPackages')} options={meta.packages.filter((x) => x.active).map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }))} />
        )}
        {view === 'materials' && d && !d.pricesHidden && <Checkbox label={t('demand.showCost')} checked={showCost} onChange={(e) => setShowCost(e.target.checked)} />}
        {d?.pricesHidden && <span className="text-xs text-slate-400">{t('pricesHidden')}</span>}
      </div>
      {view === 'compare' ? (
        <CompareView />
      ) : q.isLoading ? (
        <Loading />
      ) : q.error || !d ? (
        <ErrorBox error={q.error} />
      ) : view === 'materials' ? (
        <Card bodyClassName="p-0">
          {d.materials.length === 0 ? (
            <Empty />
          ) : (
            <div className="max-h-[70vh] overflow-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-[2] bg-slate-100">{t('demand.material')}</th>
                    <th className="num">{t('demand.total')}</th>
                    {d.materials.some((m) => m.byMonth.unscheduled) && <th className="num">{t('demand.unscheduled')}</th>}
                    {d.months.map((mk) => (
                      <th key={mk} className="num">{fmtMonth(mk)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.materials.map((m) => (
                    <tr key={m.materialId}>
                      <td className="sticky left-0 z-[1] min-w-48 bg-white">
                        <div className="font-medium text-slate-800">{m.name}</div>
                        <div className="text-xs text-slate-400">{m.code} · {unit(m.unit)}</div>
                      </td>
                      <td className="num font-semibold">
                        {fmtNum(m.total, 1)}
                        {showCost && <div className="text-xs font-normal text-slate-500"><Money value={m.cost} currency={cur} compact /></div>}
                      </td>
                      {d.materials.some((x) => x.byMonth.unscheduled) && <td className="num text-amber-700">{m.byMonth.unscheduled ? fmtNum(m.byMonth.unscheduled, 1) : ''}</td>}
                      {d.months.map((mk) => (
                        <td key={mk} className={cx('num', !m.byMonth[mk] && 'text-slate-300')}>
                          {m.byMonth[mk] ? fmtNum(m.byMonth[mk], 1) : '·'}
                          {showCost && m.costByMonth[mk] ? <div className="text-xs text-slate-500"><Money value={m.costByMonth[mk]} currency={cur} compact /></div> : null}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {showCost && (
                    <tr className="group-row">
                      <td className="sticky left-0 bg-slate-50">{t('demand.cost')}</td>
                      <td className="num"><Money value={d.materialCostTotal} currency={cur} compact /></td>
                      {d.materials.some((x) => x.byMonth.unscheduled) && <td />}
                      {d.months.map((mk) => (
                        <td key={mk} className="num"><Money value={d.materialCostByMonth[mk] ?? 0} currency={cur} compact /></td>
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : view === 'labor' || view === 'machine' ? (
        <HoursView d={d} kind={view} />
      ) : (
        <LinesView d={d} />
      )}
    </div>
  );
}

function HoursView({ d, kind }: { d: Demand; kind: 'labor' | 'machine' }) {
  const { t } = useTranslation('resources');
  const src = kind === 'labor' ? d.labor : d.machine;
  const data = d.months.map((mk) => ({ month: fmtMonth(mk), hours: Math.round(src.byMonth[mk] ?? 0), workers: kind === 'labor' ? d.labor.workers[mk] ?? 0 : 0 }));
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[3fr_2fr]">
      <Card title={`${kind === 'labor' ? t('demand.manHours') : t('demand.machineHours')} · ${t('demand.perMonth')}`}>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: -10, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => fmtNum(Number(v), 0)} />
              <Bar dataKey={kind === 'labor' ? 'workers' : 'hours'} name={kind === 'labor' ? t('demand.workers') : t('demand.machineHours')} fill={kind === 'labor' ? '#3b66f5' : '#f59e0b'} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        {kind === 'labor' && <p className="mt-1 text-xs text-slate-400">{t('demand.workersHint')}</p>}
      </Card>
      <Card bodyClassName="p-0">
        <div className="max-h-80 overflow-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('common:common.month')}</th>
                <th className="num">{kind === 'labor' ? t('demand.manHours') : t('demand.machineHours')}</th>
                {kind === 'labor' && <th className="num">{t('demand.workdays')}</th>}
                {kind === 'labor' && <th className="num">{t('demand.workers')}</th>}
              </tr>
            </thead>
            <tbody>
              {d.months.map((mk) => (
                <tr key={mk}>
                  <td>{fmtMonth(mk)}</td>
                  <td className="num">{fmtNum(src.byMonth[mk] ?? 0, 0)}</td>
                  {kind === 'labor' && <td className="num">{d.workdays[mk]}</td>}
                  {kind === 'labor' && <td className="num font-semibold">{fmtNum(d.labor.workers[mk] ?? 0, 1)}</td>}
                </tr>
              ))}
              {src.byMonth.unscheduled ? (
                <tr>
                  <td className="text-amber-700">{t('demand.unscheduled')}</td>
                  <td className="num text-amber-700">{fmtNum(src.byMonth.unscheduled, 0)}</td>
                  {kind === 'labor' && <td colSpan={2} />}
                </tr>
              ) : null}
              <tr className="group-row">
                <td>{t('demand.total')}</td>
                <td className="num">{fmtNum(src.total, 0)}</td>
                {kind === 'labor' && <td colSpan={2} />}
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function LinesView({ d }: { d: Demand }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const [open, setOpen] = useState<string | null>(null);
  const unit = (u: string) => t(`common:units.${u}`, { defaultValue: u });
  return (
    <Card bodyClassName="p-0">
      <div className="max-h-[70vh] overflow-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th />
              <th>{t('common:common.code')}</th>
              <th>{t('common:common.name')}</th>
              <th className="num">{t('common:common.qty')}</th>
              <th>{t('common:common.start')}</th>
              <th>{t('common:common.finish')}</th>
              <th className="num">{t('demand.manHours')}</th>
              <th className="num">{t('demand.machineHours')}</th>
              <th>{t('demand.views.materials')}</th>
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l, i) => {
              const newPkg = i === 0 || d.lines[i - 1].packageId !== l.packageId;
              const isOpen = open === l.boqItemId;
              const months = Object.keys({ ...l.laborByMonth, ...l.machineByMonth }).sort();
              return (
                <Fragment key={l.boqItemId}>
                  {newPkg && (
                    <tr className="group-row">
                      <td colSpan={9}>{l.packageCode} {l.packageName}</td>
                    </tr>
                  )}
                  <tr className="cursor-pointer" onClick={() => setOpen(isOpen ? null : l.boqItemId)}>
                    <td className="w-6 text-slate-400">{isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</td>
                    <td className="text-slate-400">{l.code}</td>
                    <td>
                      {l.name} {!l.hasRate && <Badge tone="yellow">{t('demand.noRate')}</Badge>}
                    </td>
                    <td className="num">{fmtNum(l.qty)} {unit(l.unit)}</td>
                    <td className="whitespace-nowrap">{fmtDate(l.start)}</td>
                    <td className="whitespace-nowrap">{fmtDate(l.finish)}</td>
                    <td className="num">{fmtNum(l.laborHours, 0)}</td>
                    <td className="num">{fmtNum(l.machineHours, 0)}</td>
                    <td className="text-xs text-slate-500">{l.materials.map((m) => `${m.name} ${fmtNum(m.qty, 1)} ${unit(m.unit)}`).join(' · ')}</td>
                  </tr>
                  {isOpen && (
                    <tr>
                      <td />
                      <td colSpan={8} className="bg-slate-50">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <table className="tbl">
                            <thead>
                              <tr>
                                <th>{t('common:common.month')}</th>
                                <th className="num">{t('demand.manHours')}</th>
                                <th className="num">{t('demand.machineHours')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {months.map((mk) => (
                                <tr key={mk}>
                                  <td>{mk === 'unscheduled' ? t('demand.unscheduled') : fmtMonth(mk)}</td>
                                  <td className="num">{fmtNum(l.laborByMonth[mk] ?? 0, 0)}</td>
                                  <td className="num">{fmtNum(l.machineByMonth[mk] ?? 0, 0)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <table className="tbl">
                            <thead>
                              <tr>
                                <th>{t('demand.material')}</th>
                                <th className="num">{t('common:common.qty')}</th>
                                <th className="num">{t('demand.cost')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {l.materials.map((m) => (
                                <tr key={m.materialId}>
                                  <td>{m.name}</td>
                                  <td className="num">{fmtNum(m.qty, 2)} {unit(m.unit)}</td>
                                  <td className="num"><Money value={m.cost} currency={p.project.currency} /></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function CompareView() {
  const { t } = useTranslation('resources');
  const p = useProject();
  const q = useApi<{ dataDate: string; rows: CompareRow[] }>(`${p.base}/resources/demand/compare`);
  const unit = (u: string) => t(`common:units.${u}`, { defaultValue: u });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  return (
    <Card bodyClassName="p-0">
      <p className="px-4 pt-3 text-xs text-slate-500">{t('demand.compareHint')}</p>
      <div className="max-h-[70vh] overflow-auto">
        <table className="tbl mt-2">
          <thead>
            <tr>
              <th>{t('po.package')}</th>
              <th>{t('demand.material')}</th>
              <th className="num">{t('demand.planned')}</th>
              <th className="num">{t('demand.plannedToDate')}</th>
              <th className="num">{t('demand.issued')}</th>
              <th className="num">{t('demand.pending')}</th>
              <th className="min-w-32">{t('demand.pctOfPlan')}</th>
            </tr>
          </thead>
          <tbody>
            {q.data.rows.map((r) => (
              <tr key={`${r.packageId}${r.materialId}`} className={cx(r.overPlan && 'bg-rose-50/50')}>
                <td className="whitespace-nowrap text-slate-500">{r.packageCode}</td>
                <td>
                  {r.materialName} <span className="text-xs text-slate-400">{unit(r.unit)}</span>
                </td>
                <td className="num">{fmtNum(r.planned, 1)}</td>
                <td className="num text-slate-500">{fmtNum(r.plannedToDate, 1)}</td>
                <td className={cx('num font-semibold', r.overPlan && 'text-rose-600')}>{fmtNum(r.issued, 1)}</td>
                <td className="num text-amber-700">{r.pending ? fmtNum(r.pending, 1) : ''}</td>
                <td>
                  <div className="flex items-center gap-2">
                    <Progress value={Math.min(1, r.pctOfPlan ?? 0)} tone={r.overPlan ? 'red' : 'blue'} marker={r.planned ? r.plannedToDate / r.planned : undefined} />
                    <span className="w-12 text-right text-xs tabular-nums">{fmtPct(r.pctOfPlan, 0)}</span>
                    {r.overPlan && <Badge tone="red">{t('demand.overPlan')}</Badge>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
