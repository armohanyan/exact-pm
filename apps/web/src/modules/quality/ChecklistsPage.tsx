import { AlertOctagon, FileStack, Lock, Plus, Siren } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Gate } from '@/components/Gate';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, StatusBadge, Tabs, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import { useProject } from '@/project/ProjectContext';
import { MemberSelect, PhotoButton, withErrors } from '@/modules/registers/common';

export interface Template {
  id: string;
  kind: 'quality' | 'safety_daily' | 'safety_weekly';
  name: string;
  isGate: boolean;
  items: string[];
  sortOrder: number;
}
interface ChecklistRow {
  id: string;
  kind: string;
  name: string;
  isGate: boolean;
  date: string;
  status: string;
  floor: string | null;
  section: string | null;
  packageCode: string | null;
  packageName: string | null;
  boqCode: string | null;
  boqName: string | null;
  filledByName: string | null;
  counts: { total: number; ok: number; fail: number; na: number; unanswered: number };
}
interface ListRes {
  items: ChecklistRow[];
  openGates: { id: string; name: string; status: string; floor: string | null; section: string | null; date: string }[];
  stopWork: { id: string; no: number; title: string; kind: string; location: string | null; floor: string | null; dueDate: string | null }[];
}
export interface Targets {
  packages: { id: string; code: string; name: string }[];
  items: { id: string; packageId: string; code: string; name: string; floor: string | null; unit: string }[];
}

export function ChecklistsPage() {
  return (
    <Gate module="execution" feature="quality">
      <Inner />
    </Gate>
  );
}

function Inner() {
  const p = useProject();
  const { t } = useTranslation('quality');
  const [tab, setTab] = useState<'quality' | 'safety'>('quality');
  const [creating, setCreating] = useState(false);
  const [incident, setIncident] = useState(false);
  const q = useApi<ListRes>(`${p.base}/checklists?kind=${tab}`);
  const canEdit = p.can('execution', 'edit');
  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={t('subtitle')}
        actions={
          <>
            {(p.can('governance') || p.can('execution')) && (
              <Link to={`/p/${p.project.id}/governance/drawings`}>
                <Button variant="secondary" icon={<FileStack className="size-4" />}>
                  {t('drawings')}
                </Button>
              </Link>
            )}
            {canEdit && (
              <Button variant="danger" icon={<Siren className="size-4" />} onClick={() => setIncident(true)}>
                {t('incident')}
              </Button>
            )}
            {canEdit && (
              <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
                {t('newChecklist')}
              </Button>
            )}
          </>
        }
      />
      {q.data && q.data.stopWork.length > 0 && (
        <div className="mb-4 rounded-xl bg-rose-600 p-4 text-white shadow-lg ring-4 ring-rose-200">
          <div className="flex items-center gap-2 text-lg font-bold">
            <AlertOctagon className="size-6" /> ⛔ {t('stopWork')}
          </div>
          <p className="mt-1 text-sm text-rose-50">{t('stopWorkText')}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {q.data.stopWork.map((s) => (
              <li key={s.id}>
                <Link className="font-semibold underline" to={`/p/${p.project.id}/issues?id=${s.id}`}>
                  #{s.no} {s.title}
                </Link>
                {(s.floor || s.location) && <span className="text-rose-100"> · {[s.floor, s.location].filter(Boolean).join(', ')}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {q.data && q.data.openGates.length > 0 && (
        <div className="mb-4 rounded-xl bg-amber-50 p-4 ring-1 ring-amber-300">
          <div className="flex items-center gap-2 font-semibold text-amber-800">
            <Lock className="size-4" /> {t('openGates')}
          </div>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {q.data.openGates.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-2">
                <Link className="font-medium underline" to={`/p/${p.project.id}/execution/checklists/${g.id}`}>
                  {g.name}
                </Link>
                {(g.floor || g.section) && <span>· {[g.floor, g.section].filter(Boolean).join(', ')}</span>}
                <StatusBadge status={g.status} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'quality', label: t('tabs.quality') }, { value: 'safety', label: t('tabs.safety') }]} />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : !q.data?.items.length ? (
        <Card>
          <Empty>{t('noChecklists')}</Empty>
        </Card>
      ) : (
        <>
          {/* phone: cards */}
          <div className="space-y-2 md:hidden">
            {q.data.items.map((c) => (
              <Link key={c.id} to={c.id} className="block rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-slate-800">{c.name}</div>
                  <StatusBadge status={c.status} />
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {fmtDate(c.date)} · {c.boqCode ? `${c.boqCode} ${c.boqName}` : c.packageCode ? `${c.packageCode} ${c.packageName}` : ''} {[c.floor, c.section].filter(Boolean).join(', ')}
                </div>
                <div className="mt-2 flex items-center gap-2 text-xs">
                  {c.isGate && <Badge tone="yellow">{t('gate')}</Badge>}
                  <Counts c={c.counts} />
                </div>
              </Link>
            ))}
          </div>
          <Card bodyClassName="p-0" className="hidden md:block">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{t('common.date')}</th>
                    <th>{t('common.name')}</th>
                    <th>{t('common.package')}</th>
                    <th>{t('common.floor')}</th>
                    <th>{t('common.status')}</th>
                    <th>{t('counts')}</th>
                    <th>{t('filledBy')}</th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.items.map((c) => (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap">{fmtDate(c.date)}</td>
                      <td>
                        <Link to={c.id} className="font-medium text-brand-700 hover:underline">
                          {c.name}
                        </Link>
                        <div className="mt-0.5 flex gap-1">
                          {c.isGate && <Badge tone="yellow">{t('gate')}</Badge>}
                          {c.kind !== 'quality' && <Badge>{t(`kinds.${c.kind}`)}</Badge>}
                        </div>
                      </td>
                      <td className="text-xs">
                        {c.boqCode ? (
                          <>
                            <span className="font-mono">{c.boqCode}</span> {c.boqName}
                          </>
                        ) : c.packageCode ? (
                          <>
                            <span className="font-mono">{c.packageCode}</span> {c.packageName}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="text-xs">{[c.floor, c.section].filter(Boolean).join(', ') || '—'}</td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                      <td>
                        <Counts c={c.counts} />
                      </td>
                      <td className="text-xs">{c.filledByName ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
      {creating && <NewChecklistModal kind={tab} onClose={() => setCreating(false)} />}
      {incident && <IncidentModal onClose={() => setIncident(false)} />}
    </>
  );
}

function Counts({ c }: { c: ChecklistRow['counts'] }) {
  return (
    <span className="inline-flex gap-2 text-xs tabular-nums">
      <span className="text-emerald-700">✓ {c.ok}</span>
      <span className={c.fail ? 'font-semibold text-rose-700' : 'text-slate-400'}>✗ {c.fail}</span>
      <span className="text-slate-500">— {c.na}</span>
      {c.unanswered > 0 && <span className="text-slate-400">? {c.unanswered}</span>}
    </span>
  );
}

function NewChecklistModal({ kind, onClose }: { kind: 'quality' | 'safety'; onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('quality');
  const nav = useNavigate();
  const tpl = useApi<Template[]>(`${p.base}/checklists/templates`);
  const targets = useApi<Targets>(`${p.base}/checklists/targets`);
  const list = (tpl.data ?? []).filter((x) => (kind === 'quality' ? x.kind === 'quality' : x.kind !== 'quality'));
  const [templateId, setTemplateId] = useState('');
  const [mode, setMode] = useState<'package' | 'line'>('line');
  const [packageId, setPackageId] = useState('');
  const [boqItemId, setBoqItemId] = useState('');
  const [floor, setFloor] = useState('');
  const [section, setSection] = useState('');
  const [date, setDate] = useState(p.dataDate);
  const create = useAction(
    withErrors(t, () =>
      api.post<{ id: string }>(`${p.base}/checklists`, {
        templateId,
        packageId: mode === 'package' ? packageId || null : null,
        boqItemId: mode === 'line' ? boqItemId || null : null,
        floor: floor || null,
        section: section || null,
        date,
      }),
    ),
    { invalidate: [`${p.base}/checklists`], onSuccess: (r) => nav(`/p/${p.project.id}/execution/checklists/${r.id}`) },
  );
  const items = (targets.data?.items ?? []).filter((i) => !packageId || i.packageId === packageId);
  return (
    <Modal
      open
      onClose={onClose}
      title={t('newChecklist')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button loading={create.isPending} disabled={!templateId} onClick={() => create.mutate()}>
            {t('actions.create')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t('template')}>
          <Select
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            placeholder={t('common.select')}
            options={list.map((x) => ({ value: x.id, label: `${x.isGate ? '🔒 ' : ''}${x.name}` }))}
          />
        </Field>
        <Field label={t('linkTo')}>
          <div className="flex gap-2">
            {(['line', 'package'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex-1 rounded-lg px-3 py-2 text-sm ring-1 ${mode === m ? 'bg-brand-50 font-semibold text-brand-700 ring-brand-300' : 'bg-white text-slate-600 ring-slate-300'}`}
              >
                {m === 'line' ? t('linkLine') : t('linkPackage')}
              </button>
            ))}
          </div>
        </Field>
        <Field label={t('common.package')}>
          <Select value={packageId} onChange={(e) => { setPackageId(e.target.value); setBoqItemId(''); }} placeholder={t('common.select')} options={(targets.data?.packages ?? []).map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }))} />
        </Field>
        {mode === 'line' && (
          <Field label={t('boqLine')}>
            <Select
              value={boqItemId}
              onChange={(e) => {
                setBoqItemId(e.target.value);
                const it = targets.data?.items.find((x) => x.id === e.target.value);
                if (it?.floor && !floor) setFloor(it.floor);
              }}
              placeholder={t('common.select')}
              options={items.map((x) => ({ value: x.id, label: `${x.code} ${x.name}${x.floor ? ` (${x.floor})` : ''}` }))}
            />
          </Field>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('common.floor')}>
            <Input value={floor} onChange={(e) => setFloor(e.target.value)} />
          </Field>
          <Field label={t('section')}>
            <Input value={section} onChange={(e) => setSection(e.target.value)} />
          </Field>
        </div>
        <Field label={t('common.date')}>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export function IncidentModal({ onClose }: { onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('quality');
  const [f, setF] = useState({ title: '', date: p.dataDate, time: new Date().toTimeString().slice(0, 5), location: '', description: '', cause: '', prevention: '', ownerId: null as string | null });
  const [created, setCreated] = useState<{ id: string; no: number } | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const save = useAction(
    withErrors(t, () => api.post<{ id: string; no: number }>(`${p.base}/issues`, { kind: 'incident', severity: 'high', ...f })),
    {
      invalidate: [`${p.base}/issues`, `${p.base}/checklists`],
      onSuccess: (r) => {
        setCreated(r);
        toast.success(t('incidentForm.saved'));
      },
    },
  );
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal
      open
      onClose={onClose}
      title={t('incidentForm.title')}
      footer={
        created ? (
          <Button onClick={onClose}>{t('actions.close')}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              {t('actions.cancel')}
            </Button>
            <Button variant="danger" loading={save.isPending} disabled={!f.title || !f.location || !f.cause || !f.prevention || !f.ownerId} onClick={() => save.mutate()}>
              {t('actions.save')}
            </Button>
          </>
        )
      }
    >
      {created ? (
        <div className="space-y-3">
          <p className="text-sm text-emerald-700">
            ✓ {t('incidentForm.saved')} — #{created.no}
          </p>
          <Field label={t('incidentForm.photo')}>
            <PhotoButton entity="issue" entityId={created.id} label={t('incidentForm.addPhoto')} onUploaded={(a) => setPhotos([...photos, a.fileName])} />
          </Field>
          {photos.length > 0 && <ul className="text-xs text-slate-500">{photos.map((x, i) => <li key={i}>📷 {x}</li>)}</ul>}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">{t('incidentForm.hint')}</p>
          <Field label={t('incidentForm.what')}>
            <Input value={f.title} onChange={set('title')} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('common.date')}>
              <Input type="date" value={f.date} onChange={set('date')} />
            </Field>
            <Field label={t('incidentForm.time')}>
              <Input type="time" value={f.time} onChange={set('time')} />
            </Field>
          </div>
          <Field label={t('incidentForm.place')}>
            <Input value={f.location} onChange={set('location')} />
          </Field>
          <Field label={t('common.description')}>
            <Textarea value={f.description} onChange={set('description')} />
          </Field>
          <Field label={t('incidentForm.cause')}>
            <Textarea rows={2} value={f.cause} onChange={set('cause')} />
          </Field>
          <Field label={t('incidentForm.prevention')}>
            <Textarea rows={2} value={f.prevention} onChange={set('prevention')} />
          </Field>
          <Field label={t('common.owner')}>
            <MemberSelect value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v })} />
          </Field>
        </div>
      )}
    </Modal>
  );
}
