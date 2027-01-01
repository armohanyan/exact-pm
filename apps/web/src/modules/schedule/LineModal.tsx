/** Editing one schedule row: parts & dates (Ժ-2, Ժ-5), actual dates, note (Ժ-8), party visibility (Կղ-6), dependencies (Ժ-6). */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CheckCircle2, Link2, Merge, Plus, Scissors, Trash2 } from 'lucide-react';
import { Badge, Button, Checkbox, Field, Input, Modal, Select, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { DateInput } from './Gantt';
import type { Row, ScheduleView, Segment } from './types';
import { useModAction } from '@/lib/hooks';

interface Part {
  label: string;
  qty: string;
  start: string;
  finish: string;
}

export function LineModal({ row, view, onClose }: { row: Row; view: ScheduleView; onClose: () => void }) {
  const { t } = useTranslation('schedule');
  const p = useProject();
  const S = `${p.base}/schedule`;
  const inv = { invalidate: [S, `${p.base}/resources`] };
  const editable = row.canEdit;
  const pkg = view.packages.find((x) => x.id === row.packageId);
  const gate = view.gates.some((g) => g.packageId === row.packageId);

  const patchSeg = useModAction('schedule', ({ id, body }: { id: string; body: Record<string, unknown> }) => api.patch<{ writeOff: { moves: number } | null }>(`${S}/segments/${id}`, body), {
    ...inv,
    onSuccess: (r) => {
      if (r.writeOff?.moves) toast.info(t('autoWriteOff', { count: r.writeOff.moves }));
    },
  });
  const visibility = useModAction('schedule', ({ id, hidden }: { id: string; hidden: string[] }) => api.patch(`${S}/segments/${id}/visibility`, { hiddenForParties: hidden }), inv);
  const saveNote = useModAction('schedule', (note: string) => api.patch(`${S}/items/${row.boqItemId}`, { note: note || null }), { ...inv, success: t('saved') });
  const split = useModAction('schedule', (parts: Part[]) => api.post(`${S}/items/${row.boqItemId}/split`, { parts: parts.map((x) => ({ label: x.label || null, qty: Number(x.qty), start: x.start || null, finish: x.finish || null })) }), { ...inv, success: t('saved'), onSuccess: () => setSplitting(false) });
  const merge = useModAction('schedule', () => api.post(`${S}/items/${row.boqItemId}/merge`), { ...inv, success: t('saved') });
  const confirm = useModAction('schedule', () => api.post(`${S}/items/${row.boqItemId}/confirm-dates`), { ...inv, success: t('confirmed') });
  const addDep = useModAction('schedule', (b: { fromId: string; toId: string; lagDays: number }) => api.post(`${S}/deps`, b), { ...inv, success: t('saved') });
  const delDep = useModAction('schedule', (id: string) => api.del(`${S}/deps/${id}`), inv);

  const [note, setNote] = useState(row.note ?? '');
  const [splitting, setSplitting] = useState(false);
  const initialParts = (): Part[] =>
    row.segments.length > 1
      ? row.segments.map((s) => ({ label: s.label ?? '', qty: String(s.qty), start: s.start ?? '', finish: s.finish ?? '' }))
      : [
          { label: '', qty: String(Math.round((row.qty / 2) * 100) / 100), start: row.segments[0]?.start ?? '', finish: '' },
          { label: '', qty: String(Math.round((row.qty - Math.round((row.qty / 2) * 100) / 100) * 100) / 100), start: '', finish: row.segments[0]?.finish ?? '' },
        ];
  const [parts, setParts] = useState<Part[]>(initialParts);
  const partSum = parts.reduce((a, x) => a + (Number(x.qty) || 0), 0);
  const sumOk = Math.abs(partSum - row.qty) < 1e-4;

  const segIds = new Set(row.segments.map((s) => s.id));
  const segIndex = useMemo(() => {
    const m = new Map<string, { row: Row; seg: Segment }>();
    for (const r of view.rows) for (const s of r.segments) m.set(s.id, { row: r, seg: s });
    return m;
  }, [view.rows]);
  const segName = (id: string) => {
    const x = segIndex.get(id);
    return x ? `${x.row.code} ${x.row.name}${x.seg.label ? ` — ${x.seg.label}` : ''}` : '…';
  };
  const preds = view.deps.filter((d) => segIds.has(d.toId));
  const succs = view.deps.filter((d) => segIds.has(d.fromId));
  const [depFrom, setDepFrom] = useState('');
  const [depTo, setDepTo] = useState(row.segments[0]?.id ?? '');
  const [lag, setLag] = useState('0');
  const contractors = view.parties.filter((x) => x.side === 'contractor');
  const canHide = view.viewer.developer && view.viewer.canEdit;

  return (
    <Modal open onClose={onClose} wide title={<span className="flex items-center gap-2"><span className="text-slate-400">{row.code}</span> {row.name}</span>}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <Badge>{pkg?.code} {pkg?.name}</Badge>
          <span className="tabular-nums">
            {fmtNum(row.qty)} {t(`common:units.${row.unit}`, { defaultValue: row.unit })}
          </span>
          {row.floor && <span>· {t('common:common.floor')}: {row.floor}</span>}
          <span>· {t('col.done')}: {Math.round(row.donePct * 100)}%</span>
          {row.critical && <Badge tone="red">{t('legend.critical')}</Badge>}
          {row.delayed && <Badge tone="yellow">{t('delayed.daysLate')}: {t('daysShort', { count: row.daysLate })}</Badge>}
        </div>
        {!editable && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">{row.active ? t('line.readOnly') : t('passiveHint')}</p>}
        {gate && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">{t('line.gate')}</p>}
        {row.needsReschedule && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
            {t('needsReschedule')}
            {editable && (
              <Button size="sm" variant="success" icon={<CheckCircle2 className="size-4" />} loading={confirm.isPending} onClick={() => confirm.mutate()}>
                {t('confirmDates')}
              </Button>
            )}
          </div>
        )}

        {/* segments */}
        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-700">{t('line.segments')}</h4>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('col.label')}</th>
                  <th className="num">{t('col.qty')}</th>
                  <th>{t('col.start')}</th>
                  <th>{t('col.finish')}</th>
                  {p.has('actuals') && <th>{t('col.actualStart')}</th>}
                  {p.has('actuals') && <th>{t('col.actualFinish')}</th>}
                  <th className="num">{t('col.float')}</th>
                  <th className="num">{t('col.slip')}</th>
                </tr>
              </thead>
              <tbody>
                {row.segments.map((s) => (
                  <tr key={s.id} className={cx(s.critical && 'bg-rose-50/50')}>
                    <td className="min-w-24">{s.label ?? '—'}</td>
                    <td className="num">{fmtNum(s.qty)}</td>
                    <td className="min-w-32"><DateInput value={s.start} disabled={!editable} onCommit={(v) => patchSeg.mutate({ id: s.id, body: { start: v } })} />{s.inherited && <span className="text-[10px] text-slate-400">{t('legend.inherited')}: {fmtDate(s.effStart)}</span>}</td>
                    <td className="min-w-32"><DateInput value={s.finish} min={s.start} disabled={!editable} onCommit={(v) => patchSeg.mutate({ id: s.id, body: { finish: v } })} /></td>
                    {p.has('actuals') && <td className="min-w-32"><DateInput value={s.actualStart} disabled={!editable} onCommit={(v) => patchSeg.mutate({ id: s.id, body: { actualStart: v } })} /></td>}
                    {p.has('actuals') && <td className="min-w-32"><DateInput value={s.actualFinish} min={s.actualStart} disabled={!editable} onCommit={(v) => patchSeg.mutate({ id: s.id, body: { actualFinish: v } })} /></td>}
                    <td className="num">{s.float ?? '—'}</td>
                    <td className={cx('num', (s.slipDays ?? 0) > 0 && 'text-rose-600', (s.slipDays ?? 0) < 0 && 'text-emerald-600')}>{s.slipDays == null ? '—' : s.slipDays > 0 ? `+${s.slipDays}` : s.slipDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canHide && contractors.length > 0 && (
            <div className="mt-3 space-y-1.5 rounded-lg bg-slate-50 p-3">
              <div className="text-xs font-medium text-slate-600">{t('line.hideFor')}</div>
              {row.segments.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  {row.segments.length > 1 && <span className="w-28 truncate text-slate-500">{s.label ?? '—'}</span>}
                  {contractors.map((c) => {
                    const hidden = s.hiddenForParties ?? [];
                    const on = hidden.includes(c.id);
                    return <Checkbox key={c.id} label={c.name} checked={on} onChange={() => visibility.mutate({ id: s.id, hidden: on ? hidden.filter((h) => h !== c.id) : [...hidden, c.id] })} />;
                  })}
                </div>
              ))}
            </div>
          )}
          {editable && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" icon={<Scissors className="size-4" />} onClick={() => { setParts(initialParts()); setSplitting((v) => !v); }}>
                {t('line.split')}
              </Button>
              {row.segments.length > 1 && (
                <Button size="sm" variant="secondary" icon={<Merge className="size-4" />} loading={merge.isPending} onClick={() => merge.mutate()}>
                  {t('line.merge')}
                </Button>
              )}
            </div>
          )}
          {splitting && (
            <div className="mt-3 rounded-lg p-3 ring-1 ring-brand-200">
              <p className="mb-2 text-xs text-slate-500">{t('line.splitHint')}</p>
              <div className="space-y-2">
                {parts.map((x, i) => (
                  <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_100px_140px_140px_32px]">
                    <Input placeholder={`${t('col.label')} ${i + 1}`} value={x.label} onChange={(e) => setParts(parts.map((y, k) => (k === i ? { ...y, label: e.target.value } : y)))} />
                    <Input type="number" step="any" min="0" value={x.qty} onChange={(e) => setParts(parts.map((y, k) => (k === i ? { ...y, qty: e.target.value } : y)))} />
                    <Input type="date" value={x.start} onChange={(e) => setParts(parts.map((y, k) => (k === i ? { ...y, start: e.target.value } : y)))} />
                    <Input type="date" value={x.finish} onChange={(e) => setParts(parts.map((y, k) => (k === i ? { ...y, finish: e.target.value } : y)))} />
                    <button disabled={parts.length <= 2} onClick={() => setParts(parts.filter((_, k) => k !== i))} className="justify-self-start rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setParts([...parts, { label: '', qty: '0', start: '', finish: '' }])}>
                  {t('line.addPart')}
                </Button>
                <span className={cx('text-sm tabular-nums', sumOk ? 'text-emerald-600' : 'text-rose-600')}>{t('line.sum', { sum: fmtNum(partSum), qty: fmtNum(row.qty) })}</span>
                <Button size="sm" disabled={!sumOk} loading={split.isPending} onClick={() => split.mutate(parts)}>
                  {t('line.doSplit')}
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* note (Ժ-8) */}
        <section>
          <Field label={t('line.note')}>
            <div className="flex gap-2">
              <Input value={note} placeholder={t('line.notePh')} disabled={!editable} onChange={(e) => setNote(e.target.value)} />
              {editable && note !== (row.note ?? '') && (
                <Button variant="secondary" loading={saveNote.isPending} onClick={() => saveNote.mutate(note)}>
                  {t('common:actions.save')}
                </Button>
              )}
            </div>
          </Field>
        </section>

        {/* dependencies (Ժ-6) */}
        <section>
          <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Link2 className="size-4" /> {t('line.deps')}</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              [t('line.predecessors'), preds, (d: (typeof preds)[number]) => d.fromId] as const,
              [t('line.successors'), succs, (d: (typeof preds)[number]) => d.toId] as const,
            ].map(([label, list, other]) => (
              <div key={label} className="rounded-lg bg-slate-50 p-3">
                <div className="mb-1 text-xs font-medium text-slate-500">{label}</div>
                {list.length === 0 && <div className="text-xs text-slate-400">—</div>}
                {list.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 py-0.5 text-sm">
                    <span className="min-w-0 flex-1 truncate">{segName(other(d))}</span>
                    {d.lagDays !== 0 && <Badge>{d.lagDays > 0 ? `+${d.lagDays}` : d.lagDays}</Badge>}
                    {d.violated && <Badge tone="red">{t('deps.violated')}</Badge>}
                    {editable && (
                      <button onClick={() => delDep.mutate(d.id)} className="rounded p-1 text-slate-400 hover:text-rose-600">
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
          {editable && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_90px_auto]">
              <Select
                value={depFrom}
                onChange={(e) => setDepFrom(e.target.value)}
                placeholder={t('line.addPredecessor')}
                options={view.rows.filter((r) => r.boqItemId !== row.boqItemId).flatMap((r) => r.segments.map((s) => ({ value: s.id, label: `${r.code} ${r.name}${s.label ? ` — ${s.label}` : ''}` })))}
              />
              {row.segments.length > 1 ? <Select value={depTo} onChange={(e) => setDepTo(e.target.value)} options={row.segments.map((s) => ({ value: s.id, label: s.label ?? s.id.slice(0, 4) }))} /> : <span />}
              <Input type="number" value={lag} title={t('col.lag')} onChange={(e) => setLag(e.target.value)} />
              <Button variant="secondary" disabled={!depFrom} loading={addDep.isPending} icon={<Plus className="size-4" />} onClick={() => addDep.mutate({ fromId: depFrom, toId: depTo || row.segments[0].id, lagDays: Number(lag) || 0 })}>
                {t('common:actions.add')}
              </Button>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}

