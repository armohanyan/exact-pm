/** Risks (Ռս-1 … Ռս-5): reserve, 5×5 heat map, AI suggestions awaiting approval, register, response → task. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Check, ListPlus, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { Badge, Button, Card, Checkbox, cx, Empty, ErrorBox, Field, Input, Loading, Modal, Money, PageHeader, Select, Stat, StatusBadge, Textarea, type Tone } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { MemberSelect, withErrors } from '@/modules/registers/common';
import { tf } from '@/modules/governance/tf';

interface Risk {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: string | null;
  probability: number;
  impactMoney: number | null;
  impactDays: number;
  ownerId: string | null;
  ownerName: string | null;
  responseType: string | null;
  response: string | null;
  status: string;
  source: string;
  taskId: string | null;
  impactLevel: number;
  score: number;
  task: { id: string; status: string; dueDate: string | null } | null;
}
interface RisksRes {
  items: Risk[];
  heat: number[][];
  reserve: { money: number | null; days: number; count: number };
  currency: string;
}

const RESPONSE_TYPES = ['avoid', 'mitigate', 'transfer', 'accept'] as const;
const STATUS_TONE: Record<string, Tone> = { proposed: 'purple', open: 'yellow', mitigating: 'blue', closed: 'slate', rejected: 'slate' };
const scoreTone = (s: number) => (s >= 15 ? 'red' : s >= 8 ? 'yellow' : 'green');
const cellCls = { red: 'bg-rose-500/80 text-white', yellow: 'bg-amber-300/80 text-amber-950', green: 'bg-emerald-400/70 text-emerald-950' };

export function RisksPage() {
  const p = useProject();
  const { t } = useTranslation('risks');
  const path = `${p.base}/risks`;
  const q = useApi<RisksRes>(path);
  const [cell, setCell] = useState<{ p: number; i: number } | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [editing, setEditing] = useState<Risk | 'new' | null>(null);
  const canEdit = p.can('risks', 'edit');
  const inv = { invalidate: [path, `${p.base}/tasks`] };
  const suggest = useAction(withErrors(tf(t), () => api.post<{ source: 'ai' | 'rules'; created: number }>(`${path}/suggest`)), {
    ...inv,
    onSuccess: (r) => (r.created ? toast.success(t('suggested', { count: r.created, source: t(`sources.${r.source}`) })) : toast.info(t('suggestedNone'))),
  });
  const act = useAction(withErrors(tf(t), ({ id, action }: { id: string; action: 'approve' | 'reject' | 'task' }) => api.post(`${path}/${id}/${action}`)), {
    ...inv,
    onSuccess: () => undefined,
  });
  const del = useAction(withErrors(tf(t), (id: string) => api.del(`${path}/${id}`)), inv);

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const { items, heat, reserve } = q.data;
  const proposed = items.filter((r) => r.status === 'proposed');
  const register = items
    .filter((r) => r.status !== 'proposed' && (showClosed || (r.status !== 'closed' && r.status !== 'rejected')))
    .filter((r) => !cell || (r.probability === cell.p && r.impactLevel === cell.i && (r.status === 'open' || r.status === 'mitigating')))
    .sort((a, b) => b.score - a.score);
  const cur = p.project.currency;

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={t('subtitle')}
        actions={
          canEdit && (
            <>
              <Button variant="secondary" icon={<Sparkles className="size-4" />} loading={suggest.isPending} onClick={() => suggest.mutate()}>{t('suggest')}</Button>
              <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>{t('add')}</Button>
            </>
          )
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="grid grid-cols-1 content-start gap-3 sm:grid-cols-3">
          <Stat label={t('reserveMoney')} value={<Money value={reserve.money} currency={cur} compact />} sub={t('reserveHint')} />
          <Stat label={t('reserveDays')} value={`${fmtNum(reserve.days, 0)} ${t('common:common.days')}`} sub={t('reserveHint')} />
          <Stat label={t('active')} value={reserve.count} sub={t('activeHint')} />
        </div>
        <Card title={t('heat')} actions={cell && <Button size="sm" variant="ghost" onClick={() => setCell(null)}>{t('clearFilter')}</Button>} bodyClassName="p-3">
          <HeatMap heat={heat} selected={cell} onSelect={(c) => setCell(cell && cell.p === c.p && cell.i === c.i ? null : c)} />
        </Card>
      </div>

      {proposed.length > 0 && (
        <Card className="mb-4 ring-violet-200" title={<span className="flex items-center gap-2 text-violet-800"><Sparkles className="size-4" />{t('proposed')}</span>}>
          <p className="mb-3 text-xs text-slate-500">{t('proposedHint')}</p>
          <ul className="divide-y divide-slate-100">
            {proposed.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start gap-3 py-2.5">
                <div className="min-w-56 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                    {r.source === 'ai' && <Badge tone="purple">{t('ai')}</Badge>}
                    {r.title}
                  </div>
                  {r.description && <p className="mt-0.5 text-xs text-slate-500">{r.description}</p>}
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-600">
                    <span>{t('p')}={r.probability}</span>
                    <span><Money value={r.impactMoney} currency={cur} compact /></span>
                    <span>{r.impactDays} {t('common:common.days')}</span>
                    {r.responseType && <span>{t(`responseTypes.${r.responseType}`)}: {r.response}</span>}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(r)} />
                    <Button size="sm" variant="secondary" icon={<X className="size-3.5" />} onClick={() => act.mutate({ id: r.id, action: 'reject' })}>{t('reject')}</Button>
                    <Button size="sm" variant="success" icon={<Check className="size-3.5" />} onClick={() => act.mutate({ id: r.id, action: 'approve' })}>{t('approve')}</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card
        title={<span className="flex items-center gap-2">{t('register')}{cell && <Badge tone="blue">{t('filtered', { p: cell.p, i: cell.i })}</Badge>}</span>}
        actions={<Checkbox label={t('showClosed')} checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />}
        bodyClassName="p-0"
      >
        {register.length === 0 ? (
          <Empty>{t('empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('code')}</th>
                  <th>{t('titleField')}</th>
                  <th className="num">{t('p')}</th>
                  <th className="num">{t('impactMoney')}</th>
                  <th className="num">{t('impactDays')}</th>
                  <th className="num">{t('score')}</th>
                  <th>{t('owner')}</th>
                  <th>{t('response')}</th>
                  <th>{t('common:common.status')}</th>
                  <th>{t('task')}</th>
                  {canEdit && <th />}
                </tr>
              </thead>
              <tbody>
                {register.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap font-medium">{r.code}</td>
                    <td className="min-w-56">
                      {r.title}
                      <div className="text-xs text-slate-400">
                        {r.category ? t(`categories.${r.category}`, { defaultValue: r.category }) : ''}
                        {r.source === 'ai' && <Badge tone="purple" className="ml-1">{t('ai')}</Badge>}
                      </div>
                    </td>
                    <td className="num">{r.probability}</td>
                    <td className="num"><Money value={r.impactMoney} currency={cur} /></td>
                    <td className="num">{r.impactDays}</td>
                    <td className="num"><Badge tone={scoreTone(r.score)}>{r.score} · {r.impactLevel}</Badge></td>
                    <td className="whitespace-nowrap">{r.ownerName ?? '—'}</td>
                    <td className="min-w-56 text-xs">
                      {r.responseType && <Badge tone="blue" className="mr-1">{t(`responseTypes.${r.responseType}`)}</Badge>}
                      {r.response ?? '—'}
                    </td>
                    <td><Badge tone={STATUS_TONE[r.status] ?? 'slate'}>{t(`statuses.${r.status}`, { defaultValue: r.status })}</Badge></td>
                    <td className="whitespace-nowrap">
                      {r.task ? (
                        <Link to={`/p/${p.project.id}/tasks`} className="inline-flex items-center gap-1 hover:underline">
                          <StatusBadge status={r.task.status} /> <span className="text-xs text-slate-500">{fmtDate(r.task.dueDate)}</span>
                        </Link>
                      ) : canEdit && (r.status === 'open' || r.status === 'mitigating') ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<ListPlus className="size-3.5" />}
                          onClick={() => (r.response ? act.mutate({ id: r.id, action: 'task' }, { onSuccess: () => toast.success(t('taskCreated')) }) : toast.error(t('needResponse')))}
                        >
                          {t('makeTask')}
                        </Button>
                      ) : (
                        '—'
                      )}
                    </td>
                    {canEdit && (
                      <td className="whitespace-nowrap text-right">
                        <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(r)} />
                        <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => confirm(t('confirmDelete')) && del.mutate(r.id)} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {editing && <RiskModal risk={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** 5×5: rows probability 5 → 1, columns impact 1 → 5; colour by p × i. */
function HeatMap({ heat, selected, onSelect }: { heat: number[][]; selected: { p: number; i: number } | null; onSelect: (c: { p: number; i: number }) => void }) {
  const { t } = useTranslation('risks');
  return (
    <div className="flex gap-2">
      <div className="flex items-center">
        <span className="-rotate-180 text-[10px] font-medium uppercase tracking-wide text-slate-400 [writing-mode:vertical-rl]">{t('probability')} →</span>
      </div>
      <div className="flex-1">
        <div className="grid grid-cols-[1.25rem_repeat(5,1fr)] gap-1">
          {[5, 4, 3, 2, 1].map((pr) => (
            <div key={pr} className="contents">
              <div className="flex items-center justify-center text-xs text-slate-400">{pr}</div>
              {[1, 2, 3, 4, 5].map((im) => {
                const n = heat[pr - 1]?.[im - 1] ?? 0;
                const sel = selected?.p === pr && selected?.i === im;
                return (
                  <button
                    key={im}
                    onClick={() => onSelect({ p: pr, i: im })}
                    className={cx('flex aspect-square items-center justify-center rounded-md text-sm font-semibold transition hover:opacity-90', cellCls[scoreTone(pr * im)], n === 0 && 'opacity-35', sel && 'ring-2 ring-slate-900 ring-offset-1')}
                  >
                    {n || ''}
                  </button>
                );
              })}
            </div>
          ))}
          <div />
          {[1, 2, 3, 4, 5].map((im) => (
            <div key={im} className="text-center text-xs text-slate-400">{im}</div>
          ))}
        </div>
        <div className="mt-1 text-center text-[10px] font-medium uppercase tracking-wide text-slate-400">{t('impact')} →</div>
      </div>
    </div>
  );
}

function RiskModal({ risk, onClose }: { risk: Risk | null; onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('risks');
  const tc = useTranslation().t;
  const [f, setF] = useState({
    title: risk?.title ?? '',
    description: risk?.description ?? '',
    category: risk?.category ?? '',
    probability: String(risk?.probability ?? 3),
    impactMoney: risk?.impactMoney != null ? String(risk.impactMoney) : '0',
    impactDays: String(risk?.impactDays ?? 0),
    ownerId: risk?.ownerId ?? '',
    responseType: risk?.responseType ?? 'mitigate',
    response: risk?.response ?? '',
    status: risk?.status ?? 'open',
  });
  const save = useAction(
    withErrors(tf(t), () => {
      const body = {
        title: f.title,
        description: f.description || null,
        category: f.category || null,
        probability: Number(f.probability),
        ...(p.access.prices.contract ? { impactMoney: Number(f.impactMoney || 0) } : {}),
        impactDays: Number(f.impactDays || 0),
        ownerId: f.ownerId || null,
        responseType: f.responseType || null,
        response: f.response || null,
        ...(risk?.status === 'proposed' ? {} : { status: f.status }),
      };
      return risk ? api.patch(`${p.base}/risks/${risk.id}`, body) : api.post(`${p.base}/risks`, body);
    }),
    { invalidate: [`${p.base}/risks`], success: tc('common.saved'), onSuccess: onClose },
  );
  const cats = Object.keys((t('categories', { returnObjects: true }) as Record<string, string>) ?? {});
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={risk ? `${risk.code} — ${t('edit')}` : t('add')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button disabled={f.title.trim().length < 2} loading={save.isPending} onClick={() => save.mutate()}>{tc('actions.save')}</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
        <Field label={t('titleField')} className="sm:col-span-4"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label={t('category')} className="sm:col-span-2">
          <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="—" options={cats.map((c) => ({ value: c, label: t(`categories.${c}`) }))} />
        </Field>
        <Field label={t('description')} className="sm:col-span-6"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label={t('probability')} hint={t('pHint')} className="sm:col-span-2">
          <Select value={f.probability} onChange={(e) => setF({ ...f, probability: e.target.value })} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }))} />
        </Field>
        {p.access.prices.contract && (
          <Field label={`${t('impactMoney')}, ${p.project.currency}`} className="sm:col-span-2">
            <Input type="number" min={0} inputMode="decimal" value={f.impactMoney} onChange={(e) => setF({ ...f, impactMoney: e.target.value })} />
          </Field>
        )}
        <Field label={t('impactDays')} className="sm:col-span-2">
          <Input type="number" min={0} inputMode="numeric" value={f.impactDays} onChange={(e) => setF({ ...f, impactDays: e.target.value })} />
        </Field>
        <Field label={t('owner')} className="sm:col-span-3"><MemberSelect value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v ?? '' })} /></Field>
        {risk?.status !== 'proposed' && (
          <Field label={tc('common.status')} className="sm:col-span-3">
            <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} options={['open', 'mitigating', 'closed'].map((s) => ({ value: s, label: t(`statuses.${s}`) }))} />
          </Field>
        )}
        <Field label={t('responseType')} className="sm:col-span-2">
          <Select value={f.responseType} onChange={(e) => setF({ ...f, responseType: e.target.value })} options={RESPONSE_TYPES.map((r) => ({ value: r, label: t(`responseTypes.${r}`) }))} />
        </Field>
        <Field label={t('responseAction')} className="sm:col-span-4"><Textarea rows={2} value={f.response} onChange={(e) => setF({ ...f, response: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
