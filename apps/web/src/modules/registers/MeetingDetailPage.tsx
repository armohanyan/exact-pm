import { ArrowLeft, Plus, Printer, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Gate } from '@/components/Gate';
import { Badge, Button, Card, ErrorBox, Field, Input, Loading, PageHeader, Select, StatusBadge, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import { useProject } from '@/project/ProjectContext';
import { ISSUE_KIND_TONE, MemberSelect, withErrors } from './common';

interface Meeting {
  id: string;
  no: number;
  title: string;
  kind: string;
  date: string;
  location: string | null;
  status: 'planned' | 'held';
  minutes: string | null;
  createdByName: string | null;
  attendeesInfo: { id: string; name: string; title: string | null }[];
  agenda: { text: string; issueId?: string; source?: string; issue: { id: string; no: number; kind: string; status: string; severity: string; dueDate: string | null; ownerName: string | null } | null }[];
  decisions: { text: string; taskId?: string; ownerId?: string; dueDate?: string; ownerName: string | null; task: { id: string; status: string; dueDate: string | null } | null }[];
}

export function MeetingDetailPage() {
  return (
    <Gate module="meetings" feature="registers">
      <Inner />
    </Gate>
  );
}

function Inner() {
  const { id } = useParams();
  const p = useProject();
  const { t } = useTranslation('registers');
  const path = `${p.base}/meetings/${id}`;
  const q = useApi<Meeting>(path);
  const editor = p.can('meetings', 'edit');
  const inv = { invalidate: [`${p.base}/meetings`, `${p.base}/tasks`, `${p.base}/issues`] };
  const [minutes, setMinutes] = useState('');
  const [manual, setManual] = useState('');
  const [d, setD] = useState({ text: '', ownerId: null as string | null, dueDate: '', group: 'office' });
  useEffect(() => setMinutes(q.data?.minutes ?? ''), [q.data?.minutes]);
  const patch = useAction(withErrors(t, (body: Record<string, unknown>) => api.patch(path, body)), { ...inv, success: t('common.saved') });
  const refresh = useAction(() => api.post(`${path}/refresh-agenda`), inv);
  const addDecision = useAction(withErrors(t, () => api.post(`${path}/decisions`, { ...d, dueDate: d.dueDate || null })), {
    ...inv,
    onSuccess: () => setD({ text: '', ownerId: null, dueDate: '', group: d.group }),
  });
  const delDecision = useAction((idx: number) => api.del(`${path}/decisions/${idx}`), inv);

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const m = q.data;
  const base = `/p/${p.project.id}`;

  return (
    <div className="mx-auto max-w-4xl">
      <Link to={`${base}/meetings`} className="no-print mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> {t('meetings.title')}
      </Link>
      <PageHeader
        title={`#${m.no} ${m.title}`}
        subtitle={`${fmtDate(m.date)} · ${t(`meetings.kinds.${m.kind}`, { defaultValue: m.kind })}${m.location ? ` · ${m.location}` : ''}`}
        actions={
          <>
            {editor && m.status === 'planned' && (
              <Button variant="success" onClick={() => patch.mutate({ status: 'held' })}>
                {t('meetings.markHeld')}
              </Button>
            )}
            <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>
              {t('actions.print')}
            </Button>
          </>
        }
      />
      <div className="print-area space-y-4">
        <div className="hidden print:block">
          <div className="text-sm text-slate-500">
            {p.project.code} · {p.project.name}
          </div>
          <h2 className="text-lg font-semibold">{t('meetings.protocol')} #{m.no}</h2>
        </div>
        <Card title={t('meetings.attendees')} actions={<StatusBadge status={m.status} />}>
          {m.attendeesInfo.length ? (
            <ul className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
              {m.attendeesInfo.map((a) => (
                <li key={a.id}>
                  {a.name} {a.title && <span className="text-xs text-slate-400">· {a.title}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-sm text-slate-400">—</span>
          )}
        </Card>

        <Card
          title={t('meetings.agenda')}
          actions={
            editor && (
              <Button size="sm" variant="secondary" className="no-print" icon={<RefreshCw className="size-3.5" />} loading={refresh.isPending} onClick={() => refresh.mutate()}>
                {t('meetings.refreshAgenda')}
              </Button>
            )
          }
        >
          {!m.agenda.length ? (
            <p className="text-sm text-slate-400">{t('meetings.emptyAgenda')}</p>
          ) : (
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              {m.agenda.map((a, i) => (
                <li key={i}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {a.source && a.issueId && <Badge tone={a.source === 'new' ? 'blue' : 'slate'}>{a.source === 'new' ? t('meetings.newItem') : t('meetings.carried')}</Badge>}
                    {a.issue && <Badge tone={ISSUE_KIND_TONE[a.issue.kind] ?? 'slate'}>{t(`issues.kindsShort.${a.issue.kind}`)}</Badge>}
                    {a.issue?.severity === 'critical' && <Badge tone="red">⛔</Badge>}
                    {a.issue ? (
                      <Link to={`${base}/issues?id=${a.issue.id}`} className="text-brand-700 hover:underline">
                        {a.text}
                      </Link>
                    ) : (
                      <span>{a.text}</span>
                    )}
                  </div>
                  {a.issue && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <StatusBadge status={a.issue.status} />
                      <span>{t('common.owner')}: {a.issue.ownerName ?? '—'}</span>
                      <span>{t('common.due')}: {fmtDate(a.issue.dueDate)}</span>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {editor && (
            <div className="no-print mt-3 flex gap-2">
              <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder={t('meetings.manualItem')} />
              <Button
                variant="secondary"
                icon={<Plus className="size-4" />}
                disabled={!manual.trim()}
                onClick={() => {
                  patch.mutate({ agenda: [...m.agenda.map(({ text, issueId, source }) => ({ text, issueId, source })), { text: manual.trim(), source: 'manual' }] });
                  setManual('');
                }}
              />
            </div>
          )}
        </Card>

        <Card title={t('meetings.minutes')}>
          {editor ? (
            <div className="space-y-2">
              <Textarea rows={8} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="print:hidden" />
              <div className="hidden whitespace-pre-wrap text-sm print:block">{minutes}</div>
              <div className="no-print flex justify-end">
                <Button size="sm" loading={patch.isPending} disabled={minutes === (m.minutes ?? '')} onClick={() => patch.mutate({ minutes })}>
                  {t('meetings.saveMinutes')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="whitespace-pre-wrap text-sm text-slate-700">{m.minutes || '—'}</div>
          )}
        </Card>

        <Card title={t('meetings.decisions')} bodyClassName="p-0">
          {m.decisions.length > 0 && (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t('meetings.decisionText')}</th>
                    <th>{t('common.owner')}</th>
                    <th>{t('common.due')}</th>
                    <th>{t('common.status')}</th>
                    {editor && <th className="no-print" />}
                  </tr>
                </thead>
                <tbody>
                  {m.decisions.map((x, i) => (
                    <tr key={i}>
                      <td className="text-slate-400">{i + 1}</td>
                      <td>{x.text}</td>
                      <td className="text-xs">{x.ownerName ?? '—'}</td>
                      <td className="whitespace-nowrap text-xs">{fmtDate(x.task?.dueDate ?? x.dueDate)}</td>
                      <td>{x.task ? <Link to={`${base}/tasks`}><StatusBadge status={x.task.status} /></Link> : '—'}</td>
                      {editor && (
                        <td className="no-print">
                          <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5 text-rose-600" />} onClick={() => confirm(t('meetings.confirmDelete')) && delDecision.mutate(i)} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {editor && (
            <div className="no-print space-y-2 border-t border-slate-100 p-4">
              <div className="text-xs font-semibold uppercase text-slate-500">{t('meetings.addDecision')}</div>
              <Field hint={t('meetings.decisionHint')}>
                <Textarea rows={2} value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} placeholder={t('meetings.decisionText')} />
              </Field>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <MemberSelect className="sm:col-span-2" value={d.ownerId} onChange={(v) => setD({ ...d, ownerId: v })} placeholder={t('common.owner')} />
                <Input type="date" value={d.dueDate} onChange={(e) => setD({ ...d, dueDate: e.target.value })} />
                <Select value={d.group} onChange={(e) => setD({ ...d, group: e.target.value })} options={(['site', 'office'] as const).map((g) => ({ value: g, label: t(`tasks.groups.${g}`) }))} />
              </div>
              <div className="flex justify-end">
                <Button icon={<Plus className="size-4" />} disabled={d.text.trim().length < 2} loading={addDecision.isPending} onClick={() => addDecision.mutate()}>
                  {t('meetings.addDecision')}
                </Button>
              </div>
            </div>
          )}
        </Card>

        <div className="hidden pt-8 print:block">
          <div className="mb-4 text-sm font-semibold">{t('meetings.signatures')}</div>
          <div className="grid grid-cols-1 gap-6 text-sm sm:grid-cols-2 sm:gap-8">
            {m.attendeesInfo.map((a) => (
              <div key={a.id} className="border-b border-slate-400 pb-1">
                {a.name}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
