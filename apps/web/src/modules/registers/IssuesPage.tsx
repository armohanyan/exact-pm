import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Gate } from '@/components/Gate';
import { Badge, Button, Card, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, StatusBadge, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import { useAuth } from '@/auth/AuthContext';
import { useProject } from '@/project/ProjectContext';
import { fileUrl, ISSUE_KIND_TONE, MemberSelect, PhotoButton, withErrors, type Attachment } from './common';

const KINDS = ['defect', 'question', 'rfi', 'safety_violation', 'incident'] as const;
const SEVERITIES = ['normal', 'high', 'critical'] as const;

interface Issue {
  id: string;
  no: number;
  kind: string;
  title: string;
  description: string | null;
  floor: string | null;
  location: string | null;
  packageId: string | null;
  packageCode: string | null;
  packageName: string | null;
  checklistId: string | null;
  ownerId: string | null;
  ownerName: string | null;
  raisedBy: string | null;
  raisedByName: string | null;
  dueDate: string | null;
  severity: string;
  status: string;
  answer: string | null;
  answeredByName: string | null;
  answeredAt: string | null;
  cause: string | null;
  prevention: string | null;
  taskId: string | null;
  createdAt: string;
  overdue: boolean;
}

function usePackages() {
  const p = useProject();
  const q = useApi<{ packages: { id: string; code: string; name: string }[] }>(p.has('quality') && p.can('execution') ? `${p.base}/checklists/targets` : `${p.base}/structure`);
  return q.data?.packages ?? [];
}

export function IssuesPage() {
  return (
    <Gate module="issues" feature="registers">
      <Inner />
    </Gate>
  );
}

function Inner() {
  const p = useProject();
  const { t } = useTranslation('registers');
  const [sp, setSp] = useSearchParams();
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('open');
  const [packageId, setPackageId] = useState('');
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const qs = new URLSearchParams();
  if (kind) qs.set('kind', kind);
  if (status === 'open') qs.set('open', '1');
  else if (status) qs.set('status', status);
  if (packageId) qs.set('packageId', packageId);
  if (ownerId) qs.set('ownerId', ownerId);
  const q = useApi<{ items: Issue[] }>(`${p.base}/issues?${qs.toString()}`);
  const openId = sp.get('id');
  const single = useApi<{ items: Issue[] }>(openId ? `${p.base}/issues` : null);
  const opened = openId ? (q.data?.items.find((x) => x.id === openId) ?? single.data?.items.find((x) => x.id === openId)) : null;
  const packages = usePackages();
  const canWrite = p.can('issues', 'edit') || p.can('execution', 'edit');

  return (
    <>
      <PageHeader
        title={t('issues.title')}
        subtitle={t('issues.subtitle')}
        actions={
          canWrite && (
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              {t('issues.new')}
            </Button>
          )
        }
      />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {['', ...KINDS].map((k) => (
          <button
            key={k || 'all'}
            onClick={() => setKind(k)}
            className={cx('rounded-full px-3 py-1 text-xs font-medium ring-1', kind === k ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50')}
          >
            {k ? t(`issues.kinds.${k}`) : t('actions.all')}
          </button>
        ))}
      </div>
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: 'open', label: `${t('status.open')} + ${t('status.answered')}` },
            { value: 'answered', label: t('status.answered') },
            { value: 'closed', label: t('status.closed') },
            { value: '', label: t('issues.allStatuses') },
          ]}
        />
        <Select value={packageId} onChange={(e) => setPackageId(e.target.value)} placeholder={`${t('common.package')}: ${t('actions.all')}`} options={packages.map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }))} />
        <MemberSelect value={ownerId} onChange={setOwnerId} placeholder={`${t('common.owner')}: ${t('actions.all')}`} />
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : !q.data?.items.length ? (
        <Card>
          <Empty>{t('issues.noIssues')}</Empty>
        </Card>
      ) : (
        <Card bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{t('common.type')}</th>
                  <th>{t('common.name')}</th>
                  <th>{t('common.package')}</th>
                  <th>{t('issues.location')}</th>
                  <th>{t('common.owner')}</th>
                  <th>{t('common.due')}</th>
                  <th>{t('common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((x) => (
                  <tr key={x.id} className={cx('cursor-pointer', x.severity === 'critical' && x.status !== 'closed' && 'bg-rose-50')} onClick={() => setSp({ id: x.id })}>
                    <td className="text-slate-400">{x.no}</td>
                    <td>
                      <Badge tone={ISSUE_KIND_TONE[x.kind] ?? 'slate'}>{t(`issues.kindsShort.${x.kind}`)}</Badge>
                    </td>
                    <td className="min-w-56">
                      <div className="font-medium text-slate-800">
                        {x.severity === 'critical' && <span className="mr-1 text-rose-600">⛔</span>}
                        {x.title}
                      </div>
                      {x.severity === 'high' && <span className="text-xs text-amber-700">{t('issues.severities.high')}</span>}
                    </td>
                    <td className="text-xs">{x.packageCode ? `${x.packageCode}` : '—'}</td>
                    <td className="text-xs">{[x.floor, x.location].filter(Boolean).join(', ') || '—'}</td>
                    <td className="text-xs">{x.ownerName ?? '—'}</td>
                    <td className={cx('whitespace-nowrap text-xs', x.overdue && 'font-semibold text-rose-700')}>
                      {fmtDate(x.dueDate)}
                      {x.overdue && ' ⚠'}
                    </td>
                    <td>
                      <StatusBadge status={x.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {opened && <IssueModal issue={opened} onClose={() => setSp({})} />}
      {creating && <NewIssueModal onClose={() => setCreating(false)} />}
    </>
  );
}

function IssueModal({ issue, onClose }: { issue: Issue; onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('registers');
  const files = useApi<Attachment[]>(`${p.base}/files?entity=issue&entityId=${issue.id}`);
  const [answer, setAnswer] = useState('');
  const inv = { invalidate: [`${p.base}/issues`, `${p.base}/checklists`, `${p.base}/files`] };
  const doAnswer = useAction(withErrors(t, () => api.post(`${p.base}/issues/${issue.id}/answer`, { answer })), { ...inv, onSuccess: () => setAnswer('') });
  const close = useAction(() => api.post(`${p.base}/issues/${issue.id}/close`, answer.trim() ? { comment: answer } : {}), { ...inv, onSuccess: onClose });
  const reopen = useAction(() => api.post(`${p.base}/issues/${issue.id}/reopen`), inv);
  const mkTask = useAction(() => api.post(`${p.base}/issues/${issue.id}/task`), { ...inv, invalidate: [...inv.invalidate, `${p.base}/tasks`], success: t('issues.taskCreated') });
  const canWrite = p.can('issues', 'edit') || p.can('execution', 'edit');
  const myId = useAuth().user?.id;
  const canAnswer = canWrite || (!!myId && issue.ownerId === myId);
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={ISSUE_KIND_TONE[issue.kind] ?? 'slate'}>{t(`issues.kinds.${issue.kind}`)}</Badge>#{issue.no} {issue.title}
        </span>
      }
      footer={
        <>
          {canWrite && issue.status !== 'closed' && p.can('tasks', 'edit') && !issue.taskId && (
            <Button variant="ghost" className="mr-auto" loading={mkTask.isPending} onClick={() => mkTask.mutate()}>
              {t('issues.makeTask')}
            </Button>
          )}
          {issue.status === 'closed' ? (
            canWrite && (
              <Button variant="secondary" loading={reopen.isPending} onClick={() => reopen.mutate()}>
                {t('issues.reopen')}
              </Button>
            )
          ) : (
            canWrite && (
              <Button variant="success" loading={close.isPending} onClick={() => close.mutate()}>
                {t('issues.closeAction')}
              </Button>
            )
          )}
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {issue.severity === 'critical' && issue.status !== 'closed' && <div className="rounded-lg bg-rose-600 p-3 font-semibold text-white">⛔ {t('issues.stopWork')}</div>}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Info label={t('common.status')}>
            <StatusBadge status={issue.status} />
          </Info>
          <Info label={t('common.owner')}>{issue.ownerName ?? '—'}</Info>
          <Info label={t('common.due')}>
            <span className={cx(issue.overdue && 'font-semibold text-rose-700')}>{fmtDate(issue.dueDate)}</span>
          </Info>
          <Info label={t('issues.severity')}>{t(`issues.severities.${issue.severity}`)}</Info>
          <Info label={t('common.package')}>{issue.packageCode ? `${issue.packageCode} ${issue.packageName}` : '—'}</Info>
          <Info label={t('issues.location')}>{[issue.floor, issue.location].filter(Boolean).join(', ') || '—'}</Info>
          <Info label={t('issues.raisedBy')}>
            {issue.raisedByName ?? '—'} · {fmtDate(issue.createdAt)}
          </Info>
          {issue.checklistId && (
            <Info label={t('issues.fromChecklist')}>
              <Link className="text-brand-700 hover:underline" to={`/p/${p.project.id}/execution/checklists/${issue.checklistId}`}>
                ↗
              </Link>
            </Info>
          )}
        </div>
        {issue.description && <p className="whitespace-pre-wrap text-slate-700">{issue.description}</p>}
        {(issue.cause || issue.prevention) && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {issue.cause && <Info label={t('issues.cause')}>{issue.cause}</Info>}
            {issue.prevention && <Info label={t('issues.prevention')}>{issue.prevention}</Info>}
          </div>
        )}
        <div>
          <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            {t('issues.photos')}
            {canWrite && <PhotoButton entity="issue" entityId={issue.id} label={t('issues.addPhoto')} onUploaded={() => void files.refetch()} />}
          </div>
          <div className="flex flex-wrap gap-2">
            {(files.data ?? []).map((f) =>
              f.mime.startsWith('image/') ? (
                <a key={f.id} href={fileUrl(p.base, f.id)} target="_blank" rel="noreferrer">
                  <img src={fileUrl(p.base, f.id)} alt={f.fileName} className="size-24 rounded-lg object-cover ring-1 ring-slate-200" />
                </a>
              ) : (
                <a key={f.id} href={fileUrl(p.base, f.id)} target="_blank" rel="noreferrer" className="text-xs text-brand-700 underline">
                  {f.fileName}
                </a>
              ),
            )}
            {!files.data?.length && <span className="text-xs text-slate-400">—</span>}
          </div>
        </div>
        {issue.answer && (
          <div className="rounded-lg bg-violet-50 p-3 ring-1 ring-violet-200">
            <div className="text-xs font-semibold uppercase text-violet-700">
              {t('issues.answer')} · {issue.answeredByName} · {fmtDateTime(issue.answeredAt)}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-slate-800">{issue.answer}</p>
          </div>
        )}
        {issue.status !== 'closed' && canAnswer && (
          <div className="space-y-2">
            <Field label={t('issues.answer')}>
              <Textarea value={answer} onChange={(e) => setAnswer(e.target.value)} />
            </Field>
            <div className="flex justify-end">
              <Button variant="secondary" disabled={!answer.trim()} loading={doAnswer.isPending} onClick={() => doAnswer.mutate()}>
                {t('issues.answerAction')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-slate-400">{label}</div>
      <div className="text-slate-800">{children}</div>
    </div>
  );
}

function NewIssueModal({ onClose }: { onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('registers');
  const packages = usePackages();
  const [f, setF] = useState({
    kind: 'defect' as (typeof KINDS)[number],
    title: '',
    description: '',
    packageId: '',
    floor: '',
    location: '',
    ownerId: null as string | null,
    dueDate: '',
    severity: 'normal' as (typeof SEVERITIES)[number],
    cause: '',
    prevention: '',
    time: '',
  });
  const save = useAction(
    withErrors(t, () =>
      api.post(`${p.base}/issues`, {
        ...f,
        description: f.description || null,
        packageId: f.packageId || null,
        floor: f.floor || null,
        location: f.location || null,
        dueDate: f.dueDate || null,
        cause: f.cause || null,
        prevention: f.prevention || null,
        time: f.time || null,
        date: incident ? f.dueDate || null : null,
      }),
    ),
    { invalidate: [`${p.base}/issues`, `${p.base}/checklists`], onSuccess: () => { toast.success(t('common.saved')); onClose(); } },
  );
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const incident = f.kind === 'incident';
  return (
    <Modal
      open
      onClose={onClose}
      title={t('issues.new')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button loading={save.isPending} disabled={f.title.trim().length < 2} onClick={() => save.mutate()}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t('common.type')}>
          <Select value={f.kind} onChange={set('kind')} options={KINDS.map((k) => ({ value: k, label: t(`issues.kinds.${k}`) }))} />
        </Field>
        {f.kind === 'rfi' && <p className="text-xs text-violet-700">{t('issues.rfiHint')}</p>}
        <Field label={t('common.name')}>
          <Input value={f.title} onChange={set('title')} />
        </Field>
        <Field label={t('common.description')}>
          <Textarea value={f.description} onChange={set('description')} />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('common.package')} className="col-span-2">
            <Select value={f.packageId} onChange={set('packageId')} placeholder="—" options={packages.map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }))} />
          </Field>
          <Field label={t('common.floor')}>
            <Input value={f.floor} onChange={set('floor')} />
          </Field>
          <Field label={t('issues.location')}>
            <Input value={f.location} onChange={set('location')} />
          </Field>
          <Field label={t('common.owner')}>
            <MemberSelect value={f.ownerId} onChange={(v) => setF({ ...f, ownerId: v })} roles={f.kind === 'rfi' ? ['designer'] : undefined} />
          </Field>
          <Field label={incident ? t('common.date') : t('common.due')}>
            <Input type="date" value={f.dueDate} onChange={set('dueDate')} />
          </Field>
          <Field label={t('issues.severity')}>
            <Select value={f.severity} onChange={set('severity')} options={SEVERITIES.map((s) => ({ value: s, label: t(`issues.severities.${s}`) }))} />
          </Field>
          {incident && (
            <Field label={t('issues.time')}>
              <Input type="time" value={f.time} onChange={set('time')} />
            </Field>
          )}
        </div>
        {incident && (
          <>
            <Field label={t('issues.cause')}>
              <Textarea rows={2} value={f.cause} onChange={set('cause')} />
            </Field>
            <Field label={t('issues.prevention')}>
              <Textarea rows={2} value={f.prevention} onChange={set('prevention')} />
            </Field>
          </>
        )}
      </div>
    </Modal>
  );
}
