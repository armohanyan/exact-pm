/** Stakeholders (Շ-1 … Շ-4): register, influence/interest grid, reporting obligations → recurring tasks. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, Info, Pencil, Phone, Plus, Repeat, Trash2 } from 'lucide-react';
import { RECURRENCE, STAKEHOLDER_TYPES } from '@exact/shared';
import { Badge, Button, Card, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, StatusBadge, Textarea, type Tone } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { MemberSelect, withErrors } from '@/modules/registers/common';
import { tf } from '@/modules/governance/tf';

interface Report {
  id: string;
  stakeholderId: string;
  title: string;
  frequency: string;
  ownerId: string | null;
  ownerName: string | null;
  nextDue: string;
  taskId: string | null;
  task: { id: string; status: string; dueDate: string | null } | null;
}
interface Stakeholder {
  id: string;
  name: string;
  type: string;
  organization: string | null;
  contact: string | null;
  relationship: string | null;
  influence: number;
  interest: number;
  notes: string | null;
  reports: Report[];
}

const FREQS = RECURRENCE.filter((r) => r !== 'none');
const TYPE_TONE: Record<string, Tone> = { client: 'blue', contractor: 'green', designer: 'purple', authority: 'red', tech_supervisor: 'yellow', subcontractor: 'green', bank: 'slate' };

export function StakeholdersPage() {
  const p = useProject();
  const { t } = useTranslation('stakeholders');
  const path = `${p.base}/stakeholders`;
  const q = useApi<Stakeholder[]>(path);
  const [editing, setEditing] = useState<Stakeholder | 'new' | null>(null);
  const [report, setReport] = useState<{ sh: Stakeholder; r: Report | null } | null>(null);
  const canEdit = p.can('stakeholders', 'edit');
  const inv = { invalidate: [path, `${p.base}/tasks`] };
  const del = useAction(withErrors(tf(t), (id: string) => api.del(`${path}/${id}`)), inv);
  const delRep = useAction(withErrors(tf(t), (id: string) => api.del(`${path}/reports/${id}`)), inv);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const list = q.data;
  const typeLabel = (x: string) => t(`types.${x}`, { defaultValue: x });

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={canEdit && <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>{t('add')}</Button>} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[24rem_1fr]">
        <Card title={t('grid')} bodyClassName="p-3">
          <Grid list={list} />
        </Card>
        <div className="space-y-3">
          <p className="flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 size-3.5 shrink-0" />{t('reportHint')}</p>
          {list.length === 0 && <Card><Empty>{t('empty')}</Empty></Card>}
          {list.map((s) => (
            <Card
              key={s.id}
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {s.name}
                  <Badge tone={TYPE_TONE[s.type] ?? 'slate'}>{typeLabel(s.type)}</Badge>
                  <span className="text-xs font-normal text-slate-400">{t('influence')} {s.influence} · {t('interest')} {s.interest}</span>
                </span>
              }
              actions={
                canEdit && (
                  <>
                    <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(s)} />
                    <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => confirm(t('confirmDelete')) && del.mutate(s.id)} />
                  </>
                )
              }
            >
              <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                {s.organization && <div className="flex items-center gap-1.5 text-slate-600"><Building2 className="size-3.5 text-slate-400" />{s.organization}</div>}
                {s.contact && <div className="flex items-center gap-1.5 text-slate-600"><Phone className="size-3.5 text-slate-400" />{s.contact}</div>}
                {s.relationship && (
                  <div className="sm:col-span-2">
                    <span className="text-xs text-slate-400">{t('relationship')}: </span>
                    {s.relationship}
                  </div>
                )}
                {s.notes && <div className="text-xs text-slate-500 sm:col-span-2">{s.notes}</div>}
              </div>
              <div className="mt-3 border-t border-slate-100 pt-2">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t('reports')}</span>
                  {canEdit && <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setReport({ sh: s, r: null })}>{t('addReport')}</Button>}
                </div>
                {s.reports.length === 0 ? (
                  <p className="text-xs text-slate-400">{t('noReports')}</p>
                ) : (
                  <ul className="divide-y divide-slate-50">
                    {s.reports.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm">
                        <Repeat className="size-3.5 text-brand-500" />
                        <span className="min-w-40 flex-1 font-medium">{r.title}</span>
                        <Badge tone="blue">{t(`frequencies.${r.frequency}`, { defaultValue: r.frequency })}</Badge>
                        <span className="text-xs text-slate-500">{r.ownerName ?? '—'}</span>
                        <span className={cx('text-xs', r.nextDue < p.dataDate ? 'font-semibold text-rose-600' : 'text-slate-500')}>{fmtDate(r.nextDue)}</span>
                        {r.task && (
                          <Link to={`/p/${p.project.id}/tasks`} title={t('task')}>
                            <StatusBadge status={r.task.status} />
                          </Link>
                        )}
                        {canEdit && (
                          <span className="ml-auto flex">
                            <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setReport({ sh: s, r })} />
                            <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => confirm(t('confirmDeleteReport')) && delRep.mutate(r.id)} />
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          ))}
        </div>
      </div>
      {editing && <StakeholderModal sh={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {report && <ReportModal sh={report.sh} report={report.r} onClose={() => setReport(null)} />}
    </>
  );
}

/** Influence (y) × interest (x) grid, 1–5, split into the four classic quadrants. */
function Grid({ list }: { list: Stakeholder[] }) {
  const { t } = useTranslation('stakeholders');
  const quad = (key: 'manage' | 'satisfy' | 'inform' | 'monitor', cls: string, filter: (s: Stakeholder) => boolean) => (
    <div className={cx('min-h-32 min-w-0 rounded-lg p-2', cls)}>
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide opacity-70">{t(`quadrants.${key}`)}</div>
      <div className="flex flex-wrap gap-1">
        {list.filter(filter).sort((a, b) => b.influence + b.interest - (a.influence + a.interest)).map((s) => (
          <span key={s.id} title={`${t('influence')} ${s.influence} · ${t('interest')} ${s.interest}`} className="rounded-md bg-white/85 px-1.5 py-0.5 text-xs font-medium text-slate-700 shadow-sm">
            {s.name} <span className="text-slate-400">{s.influence}/{s.interest}</span>
          </span>
        ))}
      </div>
    </div>
  );
  const hiInf = (s: Stakeholder) => s.influence >= 3;
  const hiInt = (s: Stakeholder) => s.interest >= 3;
  return (
    <div className="flex gap-2">
      <div className="flex items-center">
        <span className="-rotate-180 text-[10px] font-medium uppercase tracking-wide text-slate-400 [writing-mode:vertical-rl]">{t('influence')} →</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="grid grid-cols-2 gap-1.5">
          {quad('satisfy', 'bg-amber-50 text-amber-900', (s) => hiInf(s) && !hiInt(s))}
          {quad('manage', 'bg-rose-50 text-rose-900', (s) => hiInf(s) && hiInt(s))}
          {quad('monitor', 'bg-slate-100 text-slate-700', (s) => !hiInf(s) && !hiInt(s))}
          {quad('inform', 'bg-brand-50 text-brand-900', (s) => !hiInf(s) && hiInt(s))}
        </div>
        <div className="mt-1 text-center text-[10px] font-medium uppercase tracking-wide text-slate-400">{t('interest')} →</div>
      </div>
    </div>
  );
}

function StakeholderModal({ sh, onClose }: { sh: Stakeholder | null; onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('stakeholders');
  const tc = useTranslation().t;
  const known = (STAKEHOLDER_TYPES as readonly string[]).includes(sh?.type ?? 'client');
  const [f, setF] = useState({
    name: sh?.name ?? '',
    type: known ? (sh?.type ?? 'client') : '__custom',
    customType: known ? '' : (sh?.type ?? ''),
    organization: sh?.organization ?? '',
    contact: sh?.contact ?? '',
    relationship: sh?.relationship ?? '',
    influence: String(sh?.influence ?? 3),
    interest: String(sh?.interest ?? 3),
    notes: sh?.notes ?? '',
  });
  const type = f.type === '__custom' ? f.customType.trim() : f.type;
  const save = useAction(
    withErrors(tf(t), () => {
      const body = {
        name: f.name, type, organization: f.organization || null, contact: f.contact || null, relationship: f.relationship || null,
        influence: Number(f.influence), interest: Number(f.interest), notes: f.notes || null,
      };
      return sh ? api.patch(`${p.base}/stakeholders/${sh.id}`, body) : api.post(`${p.base}/stakeholders`, body);
    }),
    { invalidate: [`${p.base}/stakeholders`], success: tc('common.saved'), onSuccess: onClose },
  );
  const scale = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }));
  return (
    <Modal
      open
      onClose={onClose}
      title={sh ? t('edit') : t('add')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button disabled={f.name.trim().length < 2 || type.length < 2} loading={save.isPending} onClick={() => save.mutate()}>{tc('actions.save')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t('name')}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('type')}>
            <Select
              value={f.type}
              onChange={(e) => setF({ ...f, type: e.target.value })}
              options={[...STAKEHOLDER_TYPES.map((x) => ({ value: x, label: t(`types.${x}`) })), { value: '__custom', label: t('customType') }]}
            />
          </Field>
          {f.type === '__custom' && <Field label={t('customTypeName')}><Input value={f.customType} onChange={(e) => setF({ ...f, customType: e.target.value })} /></Field>}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('organization')}><Input value={f.organization} onChange={(e) => setF({ ...f, organization: e.target.value })} /></Field>
          <Field label={t('contact')}><Input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></Field>
        </div>
        <Field label={t('relationship')} hint={t('relationshipHint')}><Textarea rows={2} value={f.relationship} onChange={(e) => setF({ ...f, relationship: e.target.value })} /></Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('influence')}><Select value={f.influence} onChange={(e) => setF({ ...f, influence: e.target.value })} options={scale} /></Field>
          <Field label={t('interest')}><Select value={f.interest} onChange={(e) => setF({ ...f, interest: e.target.value })} options={scale} /></Field>
        </div>
        <Field label={t('notes')}><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function ReportModal({ sh, report, onClose }: { sh: Stakeholder; report: Report | null; onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('stakeholders');
  const tc = useTranslation().t;
  const [f, setF] = useState({ title: report?.title ?? '', frequency: report?.frequency ?? 'monthly', ownerId: report?.ownerId ?? '', nextDue: report?.nextDue ?? p.dataDate });
  const save = useAction(
    withErrors(tf(t), () => {
      const body = { title: f.title, frequency: f.frequency, ownerId: f.ownerId || null, nextDue: f.nextDue };
      return report ? api.patch(`${p.base}/stakeholders/reports/${report.id}`, body) : api.post(`${p.base}/stakeholders/${sh.id}/reports`, body);
    }),
    { invalidate: [`${p.base}/stakeholders`, `${p.base}/tasks`], success: tc('common.saved'), onSuccess: onClose },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={`${report ? t('editReport') : t('addReport')} — ${sh.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button disabled={f.title.trim().length < 2 || !f.nextDue} loading={save.isPending} onClick={() => save.mutate()}>{tc('actions.save')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t('reportTitle')}><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('frequency')}>
            <Select value={f.frequency} onChange={(e) => setF({ ...f, frequency: e.target.value })} options={FREQS.map((x) => ({ value: x, label: t(`frequencies.${x}`) }))} />
          </Field>
          <Field label={t('nextDue')}><Input type="date" value={f.nextDue} onChange={(e) => setF({ ...f, nextDue: e.target.value })} /></Field>
        </div>
        <Field label={t('owner')}><MemberSelect value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v ?? '' })} /></Field>
        <p className="text-xs text-slate-500">{t('reportHint')}</p>
      </div>
    </Modal>
  );
}
