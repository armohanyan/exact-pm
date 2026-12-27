/** Daily log (Վ-5, Վ-6, Ռ-7): month calendar, list of days, monthly totals by package. */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Camera, ChevronLeft, ChevronRight, Plus, Users } from 'lucide-react';
import { addDays, monthEnd, parseISO } from '@exact/shared';
import { Button, Card, Empty, ErrorBox, Loading, Money, PageHeader, Stat, cx } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtMonth, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { DayEditor, WEATHER_ICON, type LogMeta } from './DayEditor';

interface DayRow {
  id: string;
  date: string;
  weather: string | null;
  temperature: number | null;
  notes: string | null;
  obstacles: string | null;
  workers: number;
  laborHours: number;
  machineHours: number;
  laborCost: number | null;
  machineCost: number | null;
  workEntries: number;
  entryCount: number;
  photoCount: number;
}
interface Summary {
  month: string;
  packages: { packageId: string; code: string; name: string; workerDays: number; laborHours: number; laborCost: number | null; machineHours: number; machineCost: number | null; days: number }[];
  work: { boqItemId: string; code: string; name: string; unit: string; qty: number }[];
  totals: { workerDays: number; laborHours: number; machineHours: number; laborCost: number | null; machineCost: number | null };
}

const shiftMonth = (mk: string, n: number) => {
  const [y, m] = mk.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

export function DailyLogPage() {
  const { t, i18n } = useTranslation('dailylog');
  const p = useProject();
  const D = `${p.base}/daily-log`;
  const [month, setMonth] = useState(p.dataDate.slice(0, 7));
  const [open, setOpen] = useState<string | null>(null);
  const meta = useApi<LogMeta>(`${D}/meta`);
  const days = useApi<DayRow[]>(`${D}?month=${month}`);
  const summary = useApi<Summary>(`${D}/summary?month=${month}`);
  const byDate = useMemo(() => new Map((days.data ?? []).map((d) => [d.date, d])), [days.data]);
  const cur = p.project.currency;
  const today = p.dataDate;

  // Monday-first calendar grid
  const cells = useMemo(() => {
    const first = `${month}-01`;
    const lead = (parseISO(first).getUTCDay() + 6) % 7;
    const out: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = first; d <= monthEnd(month); d = addDays(d, 1)) out.push(d);
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);
  const weekdays = useMemo(() => {
    const loc = { hy: 'hy-AM', ru: 'ru-RU', en: 'en-GB' }[i18n.language as 'hy'] ?? 'en-GB';
    return Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i))));
  }, [i18n.language]);

  const list = days.data ?? [];
  const avgWorkers = list.length ? list.reduce((a, d) => a + d.workers, 0) / list.length : 0;
  const obstacleDays = list.filter((d) => d.obstacles).length;
  const costTotal = summary.data?.totals.laborCost != null ? (summary.data.totals.laborCost ?? 0) + (summary.data.totals.machineCost ?? 0) : null;

  if (meta.isLoading) return <Loading />;
  if (meta.error || !meta.data) return <ErrorBox error={meta.error} />;
  const m = meta.data;

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={t('subtitle')}
        actions={
          m.canEdit && (
            <Button icon={<Plus className="size-4" />} onClick={() => setOpen(today)}>
              {t('newLog')} · {fmtDate(today).slice(0, 5)}
            </Button>
          )
        }
      />
      <div className="mb-3 flex items-center gap-2">
        <Button variant="secondary" size="sm" icon={<ChevronLeft className="size-4" />} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="prev" />
        <span className="min-w-36 text-center text-base font-semibold capitalize">{fmtMonth(month)}</span>
        <Button variant="secondary" size="sm" icon={<ChevronRight className="size-4" />} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="next" />
        {month !== today.slice(0, 7) && (
          <Button variant="ghost" size="sm" onClick={() => setMonth(today.slice(0, 7))}>{t('today')}</Button>
        )}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('stats.days')} value={list.length} />
        <Stat label={t('stats.workers')} value={fmtNum(avgWorkers, 0)} icon={<Users className="size-4" />} />
        <Stat label={t('stats.obstacles')} value={obstacleDays} traffic={obstacleDays > 3 ? 'yellow' : undefined} />
        <Stat label={t('stats.cost')} value={<Money value={costTotal} currency={cur} compact />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card bodyClassName="p-2 sm:p-3">
          {days.isLoading ? (
            <Loading />
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {weekdays.map((w) => (
                <div key={w} className="pb-1 text-center text-[11px] font-semibold uppercase text-slate-400">{w}</div>
              ))}
              {cells.map((d, i) => {
                if (!d) return <div key={i} />;
                const log = byDate.get(d);
                const future = d > today;
                return (
                  <button
                    key={d}
                    disabled={!log && (!m.canEdit || future)}
                    onClick={() => setOpen(d)}
                    className={cx(
                      'flex min-h-16 flex-col rounded-lg p-1 text-left ring-1 transition sm:min-h-20 sm:p-1.5',
                      log ? 'bg-white ring-slate-200 hover:ring-brand-400' : 'bg-slate-50 ring-transparent hover:ring-slate-300',
                      d === today && 'ring-2 ring-brand-500',
                      future && !log && 'opacity-40',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className={cx('text-xs font-semibold', log ? 'text-slate-800' : 'text-slate-400')}>{Number(d.slice(8))}</span>
                      {log?.weather && WEATHER_ICON[log.weather]}
                    </div>
                    {log && (
                      <div className="mt-auto space-y-0.5 text-[10px] leading-tight text-slate-500 sm:text-[11px]">
                        {log.workers > 0 && <div className="flex items-center gap-0.5"><Users className="size-3" />{log.workers}</div>}
                        <div className="flex items-center gap-1">
                          {log.temperature != null && <span>{log.temperature}°</span>}
                          {log.obstacles && <AlertTriangle className="size-3 text-amber-500" />}
                          {log.photoCount > 0 && <Camera className="size-3 text-slate-400" />}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card title={t('list.title')} bodyClassName="p-0">
          {!list.length ? (
            <Empty>{t('list.empty')}</Empty>
          ) : (
            <ul className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto">
              {[...list].reverse().map((d) => (
                <li key={d.id}>
                  <button onClick={() => setOpen(d.date)} className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-brand-50/40">
                    <div className="w-12 shrink-0 text-center">
                      <div className="text-lg font-semibold leading-none">{d.date.slice(8)}</div>
                      <div className="mt-1 flex justify-center">{d.weather && WEATHER_ICON[d.weather]}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm text-slate-700">{d.notes || '—'}</div>
                      {d.obstacles && (
                        <div className="flex items-center gap-1 truncate text-xs text-amber-700">
                          <AlertTriangle className="size-3 shrink-0" /> {d.obstacles}
                        </div>
                      )}
                      <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-400">
                        <span>{t('workers')}: {d.workers}</span>
                        <span>{t('hours')}: {fmtNum(d.laborHours, 0)}</span>
                        {d.photoCount > 0 && <span>{t('list.photos', { count: d.photoCount })}</span>}
                        {d.laborCost != null && <Money value={(d.laborCost ?? 0) + (d.machineCost ?? 0)} currency={cur} compact />}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title={`${t('summary.title')} · ${fmtMonth(month)}`} className="mt-4" bodyClassName="p-0">
        {summary.isLoading ? (
          <Loading />
        ) : !summary.data?.packages.length ? (
          <Empty>{t('summary.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('package')}</th>
                  <th className="num">{t('summary.days')}</th>
                  <th className="num">{t('summary.workerDays')}</th>
                  <th className="num">{t('summary.laborHours')}</th>
                  <th className="num">{t('summary.laborCost')}</th>
                  <th className="num">{t('summary.machineHours')}</th>
                  <th className="num">{t('summary.machineCost')}</th>
                </tr>
              </thead>
              <tbody>
                {summary.data.packages.map((r) => (
                  <tr key={r.packageId}>
                    <td>
                      <span className="text-slate-400">{r.code}</span> {r.name}
                    </td>
                    <td className="num">{r.days}</td>
                    <td className="num">{fmtNum(r.workerDays, 0)}</td>
                    <td className="num">{fmtNum(r.laborHours, 0)}</td>
                    <td className="num"><Money value={r.laborCost} currency={cur} /></td>
                    <td className="num">{fmtNum(r.machineHours, 0)}</td>
                    <td className="num"><Money value={r.machineCost} currency={cur} /></td>
                  </tr>
                ))}
                <tr className="group-row">
                  <td>{t('summary.total')}</td>
                  <td />
                  <td className="num">{fmtNum(summary.data.totals.workerDays, 0)}</td>
                  <td className="num">{fmtNum(summary.data.totals.laborHours, 0)}</td>
                  <td className="num"><Money value={summary.data.totals.laborCost} currency={cur} /></td>
                  <td className="num">{fmtNum(summary.data.totals.machineHours, 0)}</td>
                  <td className="num"><Money value={summary.data.totals.machineCost} currency={cur} /></td>
                </tr>
              </tbody>
            </table>
            {summary.data.work.length > 0 && (
              <div className="border-t border-slate-100 p-4">
                <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">{t('summary.workDone')}</h4>
                <div className="flex flex-wrap gap-2">
                  {summary.data.work.map((w) => (
                    <span key={w.boqItemId} className="rounded-md bg-slate-50 px-2 py-1 text-xs ring-1 ring-slate-200">
                      <span className="text-slate-400">{w.code}</span> {w.name}: <b className="tabular-nums">{fmtNum(w.qty, 1)}</b> {t(`common:units.${w.unit}`, { defaultValue: w.unit })}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {open && <DayEditor key={open} date={open} meta={m} onClose={() => setOpen(null)} />}
    </>
  );
}
