/**
 * Gantt chart (Ժ-1, Ժ-2, Ժ-6, Կղ-5): rows = BOQ lines grouped Building › Package, inline start/finish inputs,
 * bars coloured planned / critical / passive, done % fill, actual line, baseline ghost, data-date line.
 * The whole chart scrolls horizontally (and vertically with sticky header) so it works on phones.
 */
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowDownToLine, ShieldAlert } from 'lucide-react';
import { addDays, diffDays, monthEnd, monthRange, parseISO } from '@exact/shared';
import { Badge, cx } from '@/components/ui';
import { fmtDate, fmtMonth } from '@/lib/format';
import type { Pkg, Row, ScheduleView, Segment } from './types';

export type Scale = 'month' | 'week';

/** Date input that commits on blur / Enter (avoids saving half-typed years). */
export function DateInput({ value, onCommit, disabled, className, min }: { value: string | null; onCommit: (v: string | null) => void; disabled?: boolean; className?: string; min?: string | null }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => setV(value ?? ''), [value]);
  const commit = () => {
    const nv = v || null;
    if (nv === (value ?? null)) return;
    if (nv && !/^\d{4}-\d{2}-\d{2}$/.test(nv)) return setV(value ?? '');
    onCommit(nv);
  };
  return (
    <input
      type="date"
      value={v}
      min={min ?? undefined}
      disabled={disabled}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className={cx(
        'w-full rounded-md border-0 bg-white px-1.5 py-1 text-xs tabular-nums text-slate-700 ring-1 ring-inset ring-slate-200 focus:ring-2 focus:ring-brand-500 disabled:bg-transparent disabled:ring-0 disabled:text-slate-500',
        className,
      )}
    />
  );
}

interface Props {
  view: ScheduleView;
  scale: Scale;
  onOpenLine: (r: Row) => void;
  onSegDates: (seg: Segment, patch: { start?: string | null; finish?: string | null }) => void;
  onPkgDates: (pkg: Pkg, patch: { plannedStart?: string | null; plannedFinish?: string | null }) => void;
  onApplyPkg: (pkg: Pkg) => void;
}

export function Gantt({ view, scale, onOpenLine, onSegDates, onPkgDates, onApplyPkg }: Props) {
  const { t } = useTranslation('schedule');
  const ppd = scale === 'week' ? 9 : 2.2;
  const { from, to, months } = useMemo(() => {
    const lo = [view.range.from, view.dataDate].sort()[0];
    const hi = [view.range.to, view.dataDate].sort().at(-1)!;
    const f = `${lo.slice(0, 7)}-01`;
    const tt = monthEnd(hi.slice(0, 7));
    return { from: f, to: tt, months: monthRange(f, tt) };
  }, [view.range.from, view.range.to, view.dataDate]);
  const x = (d: string) => diffDays(d, from) * ppd;
  const width = (diffDays(to, from) + 1) * ppd;
  const weeks = useMemo(() => {
    if (scale !== 'week') return [];
    const out: string[] = [];
    let d = from;
    while (parseISO(d).getUTCDay() !== 1) d = addDays(d, 1);
    for (; d <= to; d = addDays(d, 7)) out.push(d);
    return out;
  }, [scale, from, to]);
  const gatesByPkg = useMemo(() => new Set(view.gates.map((g) => g.packageId)), [view.gates]);
  const pkgById = useMemo(() => new Map(view.packages.map((p) => [p.id, p])), [view.packages]);

  const groups = useMemo(() => {
    const out: { pkg: Pkg; rows: Row[] }[] = [];
    for (const r of view.rows) {
      const last = out.at(-1);
      if (last && last.pkg.id === r.packageId) last.rows.push(r);
      else out.push({ pkg: pkgById.get(r.packageId)!, rows: [r] });
    }
    return out;
  }, [view.rows, pkgById]);

  const left = 'sticky left-0 z-10 w-[176px] shrink-0 border-r border-slate-200 bg-white lg:w-[560px]';
  const dataX = x(view.dataDate);
  const DataLine = () => <div className="pointer-events-none absolute inset-y-0 w-px bg-rose-500/70" style={{ left: dataX }} />;

  let lastBuilding = '';
  return (
    <div className="max-h-[72vh] overflow-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
      <div style={{ minWidth: width + 176 }} className="relative text-sm">
        {/* header */}
        <div className="sticky top-0 z-20 flex border-b border-slate-200 bg-slate-100/95 backdrop-blur">
          <div className={cx(left, 'z-30 flex items-end bg-slate-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500')}>
            <span className="flex-1">{t('col.work')}</span>
            <span className="hidden w-[118px] lg:block">{t('col.start')}</span>
            <span className="hidden w-[118px] lg:block">{t('col.finish')}</span>
            <span className="hidden w-[44px] text-right lg:block">%</span>
          </div>
          <div className="relative" style={{ width, height: scale === 'week' ? 44 : 34 }}>
            {months.map((mk) => (
              <div key={mk} className="absolute top-0 h-full border-l border-slate-300 px-1 pt-1 text-[11px] font-medium text-slate-600" style={{ left: x(`${mk}-01`), width: (diffDays(monthEnd(mk), `${mk}-01`) + 1) * ppd }}>
                <span className="block truncate">{fmtMonth(mk)}</span>
              </div>
            ))}
            {weeks.map((w) => (
              <div key={w} className="absolute bottom-0 border-l border-slate-200 pl-0.5 text-[10px] text-slate-400" style={{ left: x(w), height: 16 }}>
                {w.slice(8)}
              </div>
            ))}
            <div className="absolute bottom-0 -translate-x-1/2 rounded bg-rose-500 px-1 text-[10px] font-semibold text-white" style={{ left: dataX }} title={t('legend.dataDate')}>
              {fmtDate(view.dataDate).slice(0, 5)}
            </div>
          </div>
        </div>

        {groups.map(({ pkg, rows }, gi) => {
          const showBuilding = pkg.buildingName !== lastBuilding;
          lastBuilding = pkg.buildingName;
          const starts = rows.map((r) => r.plannedStart).filter(Boolean) as string[];
          const ends = rows.map((r) => r.plannedFinish).filter(Boolean) as string[];
          const sumStart = starts.sort()[0];
          const sumEnd = ends.sort().at(-1);
          return (
            <Fragment key={`${pkg.id}-${gi}`}>
              {showBuilding && (
                <div className="flex border-b border-slate-200 bg-slate-200/60">
                  <div className={cx(left, 'bg-slate-200 px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-600')}>{pkg.buildingName}</div>
                  <div style={{ width }} />
                </div>
              )}
              {/* package row (Ժ-7) */}
              <div className={cx('flex border-b border-slate-200 bg-slate-50', !pkg.active && 'opacity-60')}>
                <div className={cx(left, 'bg-slate-50 px-3 py-1.5')}>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <span className="text-slate-400">{pkg.code}</span>
                        <span className="truncate">{pkg.name}</span>
                        {gatesByPkg.has(pkg.id) && <ShieldAlert className="size-3.5 shrink-0 text-amber-600" aria-label={t('line.gate')} />}
                      </div>
                      {pkg.partyName && <div className="truncate text-[11px] text-slate-400">{pkg.partyName}</div>}
                    </div>
                    <div className="hidden w-[118px] lg:block">
                      <DateInput value={pkg.plannedStart} disabled={!pkg.canEdit} onCommit={(v) => onPkgDates(pkg, { plannedStart: v })} />
                    </div>
                    <div className="hidden w-[118px] lg:block">
                      <DateInput value={pkg.plannedFinish} disabled={!pkg.canEdit} onCommit={(v) => onPkgDates(pkg, { plannedFinish: v })} />
                    </div>
                    <div className="hidden w-[44px] justify-end lg:flex">
                      {pkg.canEdit && pkg.plannedStart && pkg.plannedFinish && (
                        <button onClick={() => onApplyPkg(pkg)} title={t('pkg.apply')} className="rounded p-1 text-slate-500 hover:bg-white hover:text-brand-600">
                          <ArrowDownToLine className="size-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <div className="relative" style={{ width, height: 34 }}>
                  {sumStart && sumEnd && <div className={cx('absolute top-[14px] h-[6px] rounded-sm', pkg.active ? 'bg-slate-700' : 'bg-slate-400')} style={{ left: x(sumStart), width: Math.max(3, (diffDays(sumEnd, sumStart) + 1) * ppd) }} />}
                  {pkg.plannedStart && pkg.plannedFinish && (
                    <div className="absolute top-[8px] h-[18px] rounded border border-dashed border-brand-400" title={`${t('pkg.dates')}: ${fmtDate(pkg.plannedStart)} – ${fmtDate(pkg.plannedFinish)}`} style={{ left: x(pkg.plannedStart), width: Math.max(3, (diffDays(pkg.plannedFinish, pkg.plannedStart) + 1) * ppd) }} />
                  )}
                  <DataLine />
                </div>
              </div>
              {rows.map((r) => (
                <LineRow key={r.boqItemId} r={r} left={left} width={width} x={x} ppd={ppd} dataDate={view.dataDate} onOpen={() => onOpenLine(r)} onSegDates={onSegDates} DataLine={DataLine} />
              ))}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

function LineRow({ r, left, width, x, ppd, dataDate, onOpen, onSegDates, DataLine }: { r: Row; left: string; width: number; x: (d: string) => number; ppd: number; dataDate: string; onOpen: () => void; onSegDates: Props['onSegDates']; DataLine: () => ReactNode }) {
  const { t } = useTranslation('schedule');
  const single = r.segments.length === 1 ? r.segments[0] : null;
  const passive = !r.active;
  return (
    <div className={cx('group flex border-b border-slate-100 hover:bg-brand-50/30', passive && 'text-slate-400')}>
      <div className={cx(left, 'px-3 py-1 group-hover:bg-brand-50/60', passive && 'bg-slate-50/80')}>
        <div className="flex items-center gap-2">
          <button onClick={onOpen} className="min-w-0 flex-1 text-left" title={passive ? t('passiveHint') : t('line.edit')}>
            <div className="flex items-center gap-1.5">
              <span className={cx('shrink-0 text-[11px] tabular-nums', passive ? 'text-slate-300' : 'text-slate-400')}>{r.code}</span>
              <span className={cx('truncate text-[13px]', passive ? 'text-slate-400' : 'text-slate-800 group-hover:text-brand-700', r.critical && !passive && 'font-medium')}>{r.name}</span>
              {r.needsReschedule && <AlertTriangle className="size-3.5 shrink-0 text-amber-500" aria-label={t('needsRescheduleShort')} />}
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-400">
              {r.segments.length > 1 && <span>{t('partsN', { count: r.segments.length })}</span>}
              {r.note && <span className="truncate italic">· {r.note}</span>}
              <span className="lg:hidden">{r.plannedStart ? `${fmtDate(r.plannedStart).slice(0, 5)}–${fmtDate(r.plannedFinish)}` : t('noDates')}</span>
              {r.slipDays != null && r.slipDays !== 0 && <Badge tone={r.slipDays > 0 ? 'red' : 'green'} className="!px-1 !py-0 text-[10px]">{r.slipDays > 0 ? t('slipLate', { count: r.slipDays }) : t('slipEarly', { count: -r.slipDays })}</Badge>}
            </div>
          </button>
          <div className="hidden w-[118px] lg:block">
            {single ? <DateInput value={single.start} disabled={!r.canEdit} onCommit={(v) => onSegDates(single, { start: v })} className={single.inherited ? 'italic text-slate-400' : ''} /> : <span className="text-xs tabular-nums">{fmtDate(r.plannedStart)}</span>}
          </div>
          <div className="hidden w-[118px] lg:block">
            {single ? <DateInput value={single.finish} min={single.start} disabled={!r.canEdit} onCommit={(v) => onSegDates(single, { finish: v })} /> : <span className="text-xs tabular-nums">{fmtDate(r.plannedFinish)}</span>}
          </div>
          <div className="hidden w-[44px] text-right text-xs tabular-nums lg:block">{Math.round(r.donePct * 100)}%</div>
        </div>
      </div>
      <div className="relative" style={{ width, height: 38 }}>
        {r.segments.map((s) => (
          <SegBars key={s.id} s={s} r={r} x={x} ppd={ppd} dataDate={dataDate} onClick={onOpen} />
        ))}
        <DataLine />
      </div>
    </div>
  );
}

function SegBars({ s, r, x, ppd, dataDate, onClick }: { s: Segment; r: Row; x: (d: string) => number; ppd: number; dataDate: string; onClick: () => void }) {
  const { t } = useTranslation('schedule');
  const w = (a: string, b: string) => Math.max(3, (diffDays(b, a) + 1) * ppd);
  const passive = !r.active;
  const color = passive ? 'bg-slate-300' : s.critical ? 'bg-rose-500' : 'bg-brand-500';
  const fill = passive ? 'bg-slate-400' : s.critical ? 'bg-rose-800/70' : 'bg-brand-800/70';
  const actualEnd = s.actualFinish ?? (s.actualStart && s.actualStart <= dataDate ? dataDate : null);
  const title = [
    `${r.code} ${r.name}${s.label ? ` — ${s.label}` : ''}`,
    `${t('legend.planned')}: ${fmtDate(s.effStart)} – ${fmtDate(s.effFinish)}${s.inherited ? ` (${t('legend.inherited')})` : ''}`,
    s.actualStart ? `${t('legend.actual')}: ${fmtDate(s.actualStart)} – ${fmtDate(s.actualFinish)}` : '',
    s.baselineFinish ? `${t('legend.baseline')}: ${fmtDate(s.baselineStart)} – ${fmtDate(s.baselineFinish)}` : '',
    `${t('legend.done')}: ${Math.round(r.donePct * 100)}%`,
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <>
      {s.baselineStart && s.baselineFinish && <div className="absolute top-[29px] h-[4px] rounded-sm bg-slate-300/90" style={{ left: x(s.baselineStart), width: w(s.baselineStart, s.baselineFinish) }} />}
      {s.effStart && s.effFinish && (
        <button
          onClick={onClick}
          title={title}
          className={cx('absolute top-[7px] h-[16px] overflow-hidden rounded-[4px] shadow-sm', color, s.inherited && 'opacity-60 [background-image:repeating-linear-gradient(45deg,transparent_0,transparent_4px,rgba(255,255,255,.45)_4px,rgba(255,255,255,.45)_8px)]')}
          style={{ left: x(s.effStart), width: w(s.effStart, s.effFinish) }}
        >
          <span className={cx('absolute inset-y-0 left-0', fill)} style={{ width: `${Math.round(r.donePct * 100)}%` }} />
          {s.label && <span className="relative block truncate px-1 text-left text-[10px] leading-4 text-white">{s.label}</span>}
        </button>
      )}
      {s.actualStart && actualEnd && <div className="absolute top-[25px] h-[3px] rounded-full bg-emerald-500" style={{ left: x(s.actualStart), width: w(s.actualStart, actualEnd) }} />}
    </>
  );
}

export function Legend() {
  const { t } = useTranslation('schedule');
  const item = (cls: string, label: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={cx('inline-block h-2.5 w-5 rounded-sm', cls)} />
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
      {item('bg-brand-500', t('legend.planned'))}
      {item('bg-brand-800/70', t('legend.done'))}
      {item('bg-rose-500', t('legend.critical'))}
      {item('bg-emerald-500 !h-1', t('legend.actual'))}
      {item('bg-slate-300 !h-1', t('legend.baseline'))}
      {item('bg-slate-300', t('legend.passive'))}
      {item('bg-brand-500 opacity-60', t('legend.inherited'))}
      {item('bg-rose-500 !w-px !h-3', t('legend.dataDate'))}
    </div>
  );
}
