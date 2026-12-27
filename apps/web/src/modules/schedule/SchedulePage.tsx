/** Schedule page (Ժ-1 … Ժ-8, Կղ-4 … Կղ-6): Gantt, delayed works, unscheduled lines, dependencies, baselines. */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlertTriangle, Download, Flag, ShieldAlert, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, cx } from '@/components/ui';
import { api, download, qs } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtDateTime, fmtPct } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { DateInput, Gantt, Legend, type Scale } from './Gantt';
import { LineModal } from './LineModal';
import type { BaselineRow, Overview, Pkg, Row, ScheduleView, Segment } from './types';
import { useModAction } from './useModAction';

type Tab = 'gantt' | 'delayed' | 'unscheduled' | 'deps' | 'baselines';

export function SchedulePage() {
  const { t } = useTranslation('schedule');
  const p = useProject();
  const S = `${p.base}/schedule`;
  const [tab, setTab] = useState<Tab>('gantt');
  const [scale, setScale] = useState<Scale>('month');
  const [partyId, setPartyId] = useState('');
  const [baselineId, setBaselineId] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [blOpen, setBlOpen] = useState(false);
  const q = useApi<ScheduleView>(`${S}${qs({ partyId, baselineId })}`);
  const baselines = useApi<BaselineRow[]>(`${S}/baselines`);
  const inv = { invalidate: [S, `${p.base}/resources`] };
  const segDates = useModAction('schedule', ({ seg, patch }: { seg: Segment; patch: Record<string, unknown> }) => api.patch(`${S}/segments/${seg.id}`, patch), inv);
  const pkgDates = useModAction('schedule', ({ pkg, patch }: { pkg: Pkg; patch: Record<string, unknown> }) => api.patch(`${S}/packages/${pkg.id}`, patch), inv);
  const applyPkg = useModAction('schedule', (pkg: Pkg) => api.post<{ updated: number }>(`${S}/packages/${pkg.id}/apply-dates`, {}), { ...inv, onSuccess: (r) => toast.success(t('pkg.applied', { count: r.updated })) });

  const v = q.data;
  const openRow = v?.rows.find((r) => r.boqItemId === openId) ?? null;
  const editableAny = !!v?.viewer.canEdit;

  if (q.isLoading) return <Loading />;
  if (q.error || !v) return <ErrorBox error={q.error} />;

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'gantt', label: t('tabs.gantt') },
    { value: 'delayed', label: t('tabs.delayed') },
    { value: 'unscheduled', label: t('tabs.unscheduled'), count: v.unscheduled.length || undefined },
    { value: 'deps', label: t('tabs.deps'), count: v.deps.length || undefined },
    { value: 'baselines', label: t('tabs.baselines') },
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={`${t('subtitle')} · ${t('dataDate')}: ${fmtDate(v.dataDate)}`}
        actions={
          <>
            {v.viewer.developer && v.parties.length > 0 && (
              <Select className="w-auto" value={partyId} onChange={(e) => setPartyId(e.target.value)} placeholder={t('allParties')} options={v.parties.map((x) => ({ value: x.id, label: x.name }))} />
            )}
            <Select
              className="w-auto"
              value={baselineId}
              onChange={(e) => setBaselineId(e.target.value)}
              placeholder={baselines.data?.length ? t('baseline.label', { no: baselines.data.at(-1)!.no }) : t('baseline.none')}
              options={(baselines.data ?? []).slice(0, -1).map((b) => ({ value: b.id, label: t('baseline.label', { no: b.no }) }))}
            />
            <div className="flex overflow-hidden rounded-lg ring-1 ring-slate-300">
              {(['month', 'week'] as const).map((s) => (
                <button key={s} onClick={() => setScale(s)} className={cx('px-3 py-2 text-sm font-medium', scale === s ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50')}>
                  {t(`scale.${s}`)}
                </button>
              ))}
            </div>
            <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => void download(`${S}/export.xlsx${qs({ partyId })}`, `${p.project.code}_schedule.xlsx`)}>
              {t('exportExcel')}
            </Button>
          </>
        }
      />

      {v.gates.length > 0 && (
        <div className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <div className="mb-1 flex items-center gap-1.5 font-semibold"><ShieldAlert className="size-4" /> {t('gate.title')}</div>
          {v.gates.map((g) => (
            <div key={g.id}>{t('gate.text', { pkg: v.packages.find((x) => x.id === g.packageId)?.code ?? '', name: g.name })}</div>
          ))}
        </div>
      )}
      {v.needsReschedule.length > 0 && (
        <div className="mb-3 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle className="size-4 shrink-0" /> {t('needsRescheduleN', { count: v.needsReschedule.length })}
        </div>
      )}

      <Tabs value={tab} onChange={setTab} tabs={tabs} />

      {tab === 'gantt' && (
        <div className="space-y-3">
          <Legend />
          <Gantt
            view={v}
            scale={scale}
            onOpenLine={(r) => setOpenId(r.boqItemId)}
            onSegDates={(seg, patch) => segDates.mutate({ seg, patch })}
            onPkgDates={(pkg, patch) => pkgDates.mutate({ pkg, patch })}
            onApplyPkg={(pkg) => applyPkg.mutate(pkg)}
          />
          {v.baseline && <p className="text-xs text-slate-400">{t('baseline.compareHint')} · {t('baseline.label', { no: v.baseline.no })}{v.baseline.reason ? ` — ${v.baseline.reason}` : ''}</p>}
        </div>
      )}
      {tab === 'delayed' && <DelayedTab view={v} onOpen={setOpenId} />}
      {tab === 'unscheduled' && <UnscheduledTab view={v} onSeg={(seg, patch) => segDates.mutate({ seg, patch })} onOpen={setOpenId} />}
      {tab === 'deps' && <DepsTab view={v} />}
      {tab === 'baselines' && (
        <Card
          title={t('baseline.list')}
          actions={
            editableAny && (v.viewer.developer || p.project.kind === 'construction') && (
              <Button size="sm" icon={<Flag className="size-4" />} onClick={() => setBlOpen(true)}>
                {t('baseline.save')}
              </Button>
            )
          }
          bodyClassName="p-0"
        >
          {!baselines.data?.length ? (
            <Empty />
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t('baseline.reason')}</th>
                    <th>{t('common:common.date')}</th>
                    <th className="num">{t('baseline.segments')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {baselines.data.map((b) => (
                    <tr key={b.id}>
                      <td>{b.no}</td>
                      <td>{b.reason ?? '—'}</td>
                      <td>{fmtDateTime(b.createdAt)}</td>
                      <td className="num">{b.segments}</td>
                      <td className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => { setBaselineId(b.id); setTab('gantt'); }}>
                          {t('common:actions.open')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {openRow && <LineModal row={openRow} view={v} onClose={() => setOpenId(null)} />}
      {blOpen && <BaselineModal onClose={() => setBlOpen(false)} />}
    </>
  );
}

function BaselineModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('schedule');
  const p = useProject();
  const [reason, setReason] = useState('');
  const save = useModAction('schedule', () => api.post(`${p.base}/schedule/baselines`, { reason: reason || null }), { invalidate: [`${p.base}/schedule`], success: t('baseline.saved'), onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={t('baseline.save')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button loading={save.isPending} onClick={() => save.mutate()}>{t('common:actions.save')}</Button>
        </>
      }
    >
      <Field label={t('baseline.reason')}>
        <Input value={reason} placeholder={t('baseline.reasonPh')} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

function DelayedTab({ view, onOpen }: { view: ScheduleView; onOpen: (id: string) => void }) {
  const { t } = useTranslation('schedule');
  const p = useProject();
  const ov = useApi<Overview>(`${p.base}/schedule/overview`);
  const byId = useMemo(() => new Map(view.rows.map((r) => [r.boqItemId, r])), [view.rows]);
  if (ov.isLoading) return <Loading />;
  const list = (ov.data?.delayed ?? []).filter((d) => byId.has(d.boqItemId));
  return (
    <Card bodyClassName="p-0">
      <p className="px-4 pt-3 text-xs text-slate-500">{t('delayed.hint')}</p>
      {list.length === 0 ? (
        <Empty>{t('delayed.empty')}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl mt-2">
            <thead>
              <tr>
                <th>{t('common:common.code')}</th>
                <th>{t('col.work')}</th>
                <th>{t('col.package')}</th>
                <th>{t('col.finish')}</th>
                <th className="num">{t('col.done')}</th>
                <th className="num">{t('delayed.daysLate')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((d) => {
                const r = byId.get(d.boqItemId)!;
                return (
                  <tr key={d.boqItemId} className="cursor-pointer" onClick={() => onOpen(d.boqItemId)}>
                    <td className="text-slate-400">{d.code}</td>
                    <td className={cx(!r.active && 'text-slate-400')}>{d.name}</td>
                    <td className="text-slate-500">{d.packageName}</td>
                    <td>{fmtDate(d.plannedFinish)}</td>
                    <td className="num">{fmtPct(d.donePct, 0)}</td>
                    <td className="num font-semibold text-rose-600">{t('daysShort', { count: d.daysLate })}</td>
                    <td className="space-x-1 whitespace-nowrap">
                      {d.critical && <Badge tone="red">{t('delayed.critical')}</Badge>}
                      {r.lateStart && <Badge tone="yellow">{t('delayed.lateStart')}</Badge>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function UnscheduledTab({ view, onSeg, onOpen }: { view: ScheduleView; onSeg: (s: Segment, patch: Record<string, unknown>) => void; onOpen: (id: string) => void }) {
  const { t } = useTranslation('schedule');
  const ids = new Set(view.unscheduled);
  const rows: Row[] = view.rows.filter((r) => ids.has(r.boqItemId));
  return (
    <Card bodyClassName="p-0">
      <p className="px-4 pt-3 text-xs text-slate-500">{t('unscheduled.hint')}</p>
      {rows.length === 0 ? (
        <Empty>{t('unscheduled.empty')}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl mt-2">
            <thead>
              <tr>
                <th>{t('common:common.code')}</th>
                <th>{t('col.work')}</th>
                <th>{t('col.label')}</th>
                <th>{t('col.start')}</th>
                <th>{t('col.finish')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.flatMap((r) =>
                r.segments
                  .filter((s) => !s.effStart || !s.effFinish)
                  .map((s) => (
                    <tr key={s.id}>
                      <td className="text-slate-400">{r.code}</td>
                      <td>
                        <button className="text-left hover:text-brand-700" onClick={() => onOpen(r.boqItemId)}>{r.name}</button>
                        {r.needsReschedule && <Badge tone="yellow" className="ml-2">{t('needsRescheduleShort')}</Badge>}
                      </td>
                      <td>{s.label ?? '—'}</td>
                      <td className="min-w-36"><DateInput value={s.start} disabled={!r.canEdit} onCommit={(v) => onSeg(s, { start: v })} /></td>
                      <td className="min-w-36"><DateInput value={s.finish} min={s.start} disabled={!r.canEdit} onCommit={(v) => onSeg(s, { finish: v })} /></td>
                    </tr>
                  )),
              )}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function DepsTab({ view }: { view: ScheduleView }) {
  const { t } = useTranslation('schedule');
  const p = useProject();
  const del = useModAction('schedule', (id: string) => api.del(`${p.base}/schedule/deps/${id}`), { invalidate: [`${p.base}/schedule`] });
  const idx = useMemo(() => {
    const m = new Map<string, { r: Row; s: Segment }>();
    for (const r of view.rows) for (const s of r.segments) m.set(s.id, { r, s });
    return m;
  }, [view.rows]);
  const name = (id: string) => {
    const x = idx.get(id);
    return x ? (
      <span>
        <span className="text-slate-400">{x.r.code}</span> {x.r.name}
        {x.s.label ? <span className="text-slate-500"> — {x.s.label}</span> : null}
      </span>
    ) : (
      '…'
    );
  };
  return (
    <Card bodyClassName="p-0">
      <p className="px-4 pt-3 text-xs text-slate-500">{t('deps.hint')}</p>
      {view.deps.length === 0 ? (
        <Empty>{t('deps.empty')}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl mt-2">
            <thead>
              <tr>
                <th>{t('deps.from')}</th>
                <th>{t('deps.to')}</th>
                <th className="num">{t('col.lag')}</th>
                <th>{t('common:common.status')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {view.deps.map((d) => {
                const canDel = idx.get(d.fromId)?.r.canEdit || idx.get(d.toId)?.r.canEdit;
                return (
                  <tr key={d.id} className={cx(view.criticalIds.includes(d.fromId) && view.criticalIds.includes(d.toId) && 'bg-rose-50/40')}>
                    <td>{name(d.fromId)}</td>
                    <td>{name(d.toId)}</td>
                    <td className="num">{d.lagDays}</td>
                    <td>{d.violated ? <Badge tone="red">{t('deps.violated')}</Badge> : <Badge tone="green">{t('deps.ok')}</Badge>}</td>
                    <td className="text-right">
                      {canDel && (
                        <button onClick={() => del.mutate(d.id)} className="rounded p-1 text-slate-400 hover:text-rose-600">
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
