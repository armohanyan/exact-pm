import { ArrowLeft, Check, Lock, Minus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Gate } from '@/components/Gate';
import { Badge, Button, Card, cx, ErrorBox, Field, Input, Loading, Modal, Progress, Select, StatusBadge, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import { useProject } from '@/project/ProjectContext';
import { fileUrl, ISSUE_KIND_TONE, MemberSelect, PhotoButton, withErrors } from '@/modules/registers/common';

type Answer = 'ok' | 'fail' | 'na';
interface Resp {
  text: string;
  answer: Answer | null;
  note?: string;
  attachmentId?: string;
  issueId?: string;
}
interface Detail {
  id: string;
  kind: string;
  name: string;
  isGate: boolean;
  date: string;
  status: string;
  floor: string | null;
  section: string | null;
  responses: Resp[];
  package: { id: string; code: string; name: string } | null;
  boqItem: { id: string; code: string; name: string; floor: string | null } | null;
  issues: { id: string; no: number; kind: string; title: string; status: string; severity: string; dueDate: string | null; ownerName: string | null }[];
  history: { action: string; summary: string | null; at: string; userName: string | null }[];
  filledByName: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  canEdit: boolean;
  canApprove: boolean;
}

export function ChecklistFillPage() {
  return (
    <Gate module="execution" feature="quality">
      <Inner />
    </Gate>
  );
}

function Inner() {
  const { id } = useParams();
  const p = useProject();
  const { t } = useTranslation('quality');
  const path = `${p.base}/checklists/${id}`;
  const q = useApi<Detail>(path);
  const [failIdx, setFailIdx] = useState<number | null>(null);
  const [returning, setReturning] = useState(false);
  const inv = { invalidate: [`${p.base}/checklists`, `${p.base}/issues`] };
  const answer = useAction(withErrors(t, (a: { idx: number; body: Record<string, unknown> }) => api.put(`${path}/items/${a.idx}`, a.body)), { ...inv, onSuccess: () => setFailIdx(null) });
  const submit = useAction(withErrors(t, () => api.post(`${path}/submit`)), { ...inv, success: t('common.saved') });
  const approve = useAction(withErrors(t, () => api.post(`${path}/approve`)), { ...inv, success: t('status.approved') });

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const c = q.data;
  const safety = c.kind !== 'quality';
  const answered = c.responses.filter((r) => r.answer).length;
  const allAnswered = answered === c.responses.length;
  const busyIdx = answer.isPending ? answer.variables?.idx : undefined;

  return (
    <div className="mx-auto max-w-3xl pb-28">
      <Link to={`/p/${p.project.id}/execution/checklists`} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> {t('title')}
      </Link>
      <Card className="mb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">{c.name}</h1>
            <div className="mt-1 text-sm text-slate-500">
              {c.boqItem ? `${c.boqItem.code} ${c.boqItem.name}` : c.package ? `${c.package.code} ${c.package.name}` : t(`kinds.${c.kind}`)}
            </div>
            <div className="text-xs text-slate-400">
              {fmtDate(c.date)}
              {[c.floor, c.section].filter(Boolean).length > 0 && ` · ${[c.floor, c.section].filter(Boolean).join(', ')}`}
              {c.filledByName && ` · ${t('filledBy')}: ${c.filledByName}`}
              {c.approvedByName && ` · ${t('approvedBy')}: ${c.approvedByName}`}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {c.isGate && (
              <Badge tone="yellow">
                <Lock className="size-3" /> {t('gate')}
              </Badge>
            )}
            <StatusBadge status={c.status} />
          </div>
        </div>
        {c.isGate && c.status !== 'approved' && <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 ring-1 ring-amber-200">🔒 {t('gateHint')}</p>}
        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1">
            <Progress value={c.responses.length ? answered / c.responses.length : 0} tone={c.responses.some((r) => r.answer === 'fail') ? 'yellow' : 'green'} />
          </div>
          <span className="text-xs text-slate-500 tabular-nums">{t('progress', { done: answered, total: c.responses.length })}</span>
        </div>
        {!c.canEdit && <p className="mt-2 text-xs text-slate-400">{c.status === 'submitted' && c.kind === 'quality' ? t('waitingApproval') : t('readOnly')}</p>}
      </Card>

      <ol className="space-y-3">
        {c.responses.map((r, i) => (
          <li key={i} className={cx('rounded-xl bg-white p-3 shadow-sm ring-1', r.answer === 'fail' ? 'ring-rose-300' : r.answer === 'ok' ? 'ring-emerald-200' : 'ring-slate-200')}>
            <div className="flex gap-2">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{i + 1}</span>
              <p className="text-sm leading-snug text-slate-800">{r.text}</p>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <AnswerBtn
                active={r.answer === 'ok'}
                tone="ok"
                disabled={!c.canEdit || busyIdx === i}
                onClick={() => answer.mutate({ idx: i, body: { answer: 'ok' } })}
                icon={<Check className="size-5" />}
                label={t('answers.ok')}
              />
              <AnswerBtn active={r.answer === 'fail'} tone="fail" disabled={!c.canEdit || busyIdx === i} onClick={() => setFailIdx(i)} icon={<X className="size-5" />} label={t('answers.fail')} />
              <AnswerBtn
                active={r.answer === 'na'}
                tone="na"
                disabled={!c.canEdit || busyIdx === i}
                onClick={() => answer.mutate({ idx: i, body: { answer: 'na' } })}
                icon={<Minus className="size-5" />}
                label={t('answers.na')}
              />
            </div>
            {r.answer === 'fail' && failIdx !== i && (
              <div className="mt-2 flex items-start gap-3 rounded-lg bg-rose-50 p-2">
                {r.attachmentId && (
                  <a href={fileUrl(p.base, r.attachmentId)} target="_blank" rel="noreferrer">
                    <img src={fileUrl(p.base, r.attachmentId)} alt="" className="size-16 rounded-md object-cover ring-1 ring-rose-200" />
                  </a>
                )}
                <div className="text-xs text-rose-800">
                  {r.note && <p>{r.note}</p>}
                  {r.issueId && (
                    <Link className="font-medium underline" to={`/p/${p.project.id}/issues?id=${r.issueId}`}>
                      {safety ? t('violation') : t('defect')} #{c.issues.find((x) => x.id === r.issueId)?.no ?? ''}
                    </Link>
                  )}
                </div>
              </div>
            )}
            {failIdx === i && <FailPanel r={r} safety={safety} checklistId={c.id} busy={answer.isPending} onCancel={() => setFailIdx(null)} onSave={(body) => answer.mutate({ idx: i, body: { answer: 'fail', ...body } })} />}
          </li>
        ))}
      </ol>

      {c.issues.length > 0 && (
        <Card title={t('linkedIssues')} className="mt-4" bodyClassName="p-0">
          <ul className="divide-y divide-slate-100">
            {c.issues.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
                <Badge tone={ISSUE_KIND_TONE[x.kind] ?? 'slate'}>#{x.no}</Badge>
                {x.severity === 'critical' && <Badge tone="red">⛔ {t('severities.critical')}</Badge>}
                <Link to={`/p/${p.project.id}/issues?id=${x.id}`} className="flex-1 text-brand-700 hover:underline">
                  {x.title}
                </Link>
                <span className="text-xs text-slate-500">
                  {x.ownerName ?? '—'} · {fmtDate(x.dueDate)}
                </span>
                <StatusBadge status={x.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {c.history.length > 0 && (
        <Card title={t('history')} className="mt-4">
          <ul className="space-y-1.5 text-xs text-slate-600">
            {c.history.map((h, k) => (
              <li key={k}>
                <span className="text-slate-400">{fmtDateTime(h.at)}</span> · <b>{h.userName}</b> · {t(`historyActions.${h.action}`, { defaultValue: h.action })}
                {h.action === 'return' && h.summary && <span className="text-rose-700"> — {h.summary}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(c.canEdit || c.canApprove) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-3 backdrop-blur no-print lg:left-64">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-end gap-2">
            {c.canEdit && (
              <>
                {!allAnswered && <span className="mr-auto text-xs text-slate-500">{t('allAnswered')}</span>}
                <Button className="min-w-40" disabled={!allAnswered} loading={submit.isPending} onClick={() => submit.mutate()}>
                  {safety ? t('submitSafety') : t('submit')}
                </Button>
              </>
            )}
            {c.canApprove && (
              <>
                <Button variant="secondary" onClick={() => setReturning(true)}>
                  {t('return')}
                </Button>
                <Button variant="success" loading={approve.isPending} onClick={() => approve.mutate()}>
                  {t('approve')}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      {returning && <ReturnModal path={path} onClose={() => setReturning(false)} />}
    </div>
  );
}

function AnswerBtn({ active, tone, label, icon, onClick, disabled }: { active: boolean; tone: 'ok' | 'fail' | 'na'; label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  const on = { ok: 'bg-emerald-600 text-white ring-emerald-600', fail: 'bg-rose-600 text-white ring-rose-600', na: 'bg-slate-600 text-white ring-slate-600' }[tone];
  const off = { ok: 'text-emerald-700 ring-emerald-200 hover:bg-emerald-50', fail: 'text-rose-700 ring-rose-200 hover:bg-rose-50', na: 'text-slate-600 ring-slate-200 hover:bg-slate-50' }[tone];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cx('flex min-w-0 min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-2 text-[11px] font-medium leading-tight ring-1 transition disabled:cursor-not-allowed disabled:opacity-60 sm:text-xs', active ? on : `bg-white ${off}`)}
    >
      {icon}
      <span className="text-center [overflow-wrap:anywhere]">{label}</span>
    </button>
  );
}

function FailPanel({ r, safety, checklistId, busy, onCancel, onSave }: { r: Resp; safety: boolean; checklistId: string; busy: boolean; onCancel: () => void; onSave: (b: Record<string, unknown>) => void }) {
  const p = useProject();
  const { t } = useTranslation('quality');
  const [attachmentId, setAttachmentId] = useState(r.attachmentId ?? '');
  const [note, setNote] = useState(r.note ?? '');
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState('');
  const [severity, setSeverity] = useState(safety ? 'high' : 'normal');
  return (
    <div className="mt-3 space-y-3 rounded-lg bg-rose-50 p-3 ring-1 ring-rose-200">
      <div className="text-sm font-semibold text-rose-800">{safety ? t('failPanelSafety') : t('failPanel')}</div>
      <div className="flex items-center gap-3">
        {attachmentId ? <img src={fileUrl(p.base, attachmentId)} alt="" className="size-20 rounded-md object-cover ring-1 ring-rose-200" /> : <span className="text-xs font-medium text-rose-700">📷 {t('photoRequired')}</span>}
        <PhotoButton entity="checklist" entityId={checklistId} label={attachmentId ? t('changePhoto') : t('takePhoto')} onUploaded={(a) => setAttachmentId(a.id)} />
      </div>
      <Field label={t('common.note')}>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label={t('common.owner')}>
          <MemberSelect value={ownerId} onChange={setOwnerId} />
        </Field>
        <Field label={t('common.due')}>
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field label={t('severity')}>
          <Select value={severity} onChange={(e) => setSeverity(e.target.value)} options={(['normal', 'high', 'critical'] as const).map((s) => ({ value: s, label: t(`severities.${s}`) }))} />
        </Field>
      </div>
      {(severity === 'critical' || safety) && <p className={cx('text-xs', severity === 'critical' ? 'font-semibold text-rose-700' : 'text-slate-500')}>⛔ {t('criticalHint')}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
        <Button variant="danger" disabled={!attachmentId} loading={busy} onClick={() => onSave({ attachmentId, note: note || null, ownerId, dueDate: dueDate || null, severity })}>
          {t('saveFail')}
        </Button>
      </div>
    </div>
  );
}

function ReturnModal({ path, onClose }: { path: string; onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('quality');
  const [comment, setComment] = useState('');
  const ret = useAction(withErrors(t, () => api.post(`${path}/return`, { comment })), { invalidate: [`${p.base}/checklists`], onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={t('return')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button variant="danger" disabled={!comment.trim()} loading={ret.isPending} onClick={() => ret.mutate()}>
            {t('return')}
          </Button>
        </>
      }
    >
      <Field label={t('returnComment')}>
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
    </Modal>
  );
}
