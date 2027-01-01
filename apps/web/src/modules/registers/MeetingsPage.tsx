import { Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Gate } from '@/components/Gate';
import { Badge, Button, Card, Checkbox, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import { useProject } from '@/project/ProjectContext';
import { ISSUE_KIND_TONE, useMembers, withErrors } from './common';

interface MeetingRow {
  id: string;
  no: number;
  title: string;
  kind: string;
  date: string;
  location: string | null;
  status: string;
  attendees: string[];
  agendaCount: number;
  decisionsCount: number;
}
export interface AgendaPreview {
  previousMeetingDate: string | null;
  items: { text: string; issueId: string; source: 'new' | 'carried'; kind: string }[];
}
export const MEETING_KINDS = ['weekly', 'site', 'client', 'design', 'safety', 'other'] as const;

export function MeetingsPage() {
  return (
    <Gate module="meetings" feature="registers">
      <Inner />
    </Gate>
  );
}

function Inner() {
  const p = useProject();
  const { t } = useTranslation('registers');
  const q = useApi<MeetingRow[]>(`${p.base}/meetings`);
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader
        title={t('meetings.title')}
        subtitle={t('meetings.subtitle')}
        actions={
          p.can('meetings', 'edit') && (
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              {t('meetings.new')}
            </Button>
          )
        }
      />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : !q.data?.length ? (
        <Card>
          <Empty icon={<Users className="size-8" />}>{t('meetings.noMeetings')}</Empty>
        </Card>
      ) : (
        <Card bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{t('common.date')}</th>
                  <th>{t('common.name')}</th>
                  <th>{t('meetings.kind')}</th>
                  <th className="num">{t('meetings.attendees')}</th>
                  <th className="num">{t('meetings.agenda')}</th>
                  <th className="num">{t('meetings.decisions')}</th>
                  <th>{t('common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((m) => (
                  <tr key={m.id}>
                    <td className="text-slate-400">{m.no}</td>
                    <td className="whitespace-nowrap">{fmtDate(m.date)}</td>
                    <td>
                      <Link to={m.id} className="font-medium text-brand-700 hover:underline">
                        {m.title}
                      </Link>
                      {m.location && <div className="text-xs text-slate-400">{m.location}</div>}
                    </td>
                    <td>
                      <Badge>{t(`meetings.kinds.${m.kind}`, { defaultValue: m.kind })}</Badge>
                    </td>
                    <td className="num">{m.attendees.length}</td>
                    <td className="num">{m.agendaCount}</td>
                    <td className="num">{m.decisionsCount}</td>
                    <td>
                      <StatusBadge status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {creating && <NewMeetingModal onClose={() => setCreating(false)} />}
    </>
  );
}

function NewMeetingModal({ onClose }: { onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('registers');
  const nav = useNavigate();
  const members = useMembers();
  const [f, setF] = useState({ title: '', kind: 'weekly', date: p.dataDate, location: '', autoAgenda: true });
  const [attendees, setAttendees] = useState<string[]>([]);
  const preview = useApi<AgendaPreview>(f.autoAgenda && f.date ? `${p.base}/meetings/agenda-preview?date=${f.date}` : null);
  const save = useAction(
    withErrors(t, () => api.post<{ id: string }>(`${p.base}/meetings`, { ...f, location: f.location || null, attendees })),
    { invalidate: [`${p.base}/meetings`, `${p.base}/issues`], onSuccess: (r) => nav(`/p/${p.project.id}/meetings/${r.id}`) },
  );
  const toggle = (id: string) => setAttendees(attendees.includes(id) ? attendees.filter((x) => x !== id) : [...attendees, id]);
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t('meetings.new')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button loading={save.isPending} disabled={f.title.trim().length < 2} onClick={() => save.mutate()}>
            {t('actions.create')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <Field label={t('common.name')}>
            <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={t('meetings.kinds.weekly')} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('meetings.kind')}>
              <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} options={MEETING_KINDS.map((k) => ({ value: k, label: t(`meetings.kinds.${k}`) }))} />
            </Field>
            <Field label={t('common.date')}>
              <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </Field>
          </div>
          <Field label={t('meetings.location')}>
            <Input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
          </Field>
          <Field label={t('meetings.attendees')}>
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg p-2 ring-1 ring-slate-200">
              {members.map((m) => (
                <div key={m.userId}>
                  <Checkbox
                    checked={attendees.includes(m.userId)}
                    onChange={() => toggle(m.userId)}
                    label={
                      <span>
                        {m.user.name} <span className="text-xs text-slate-400">· {m.roles.map((r) => t(`roles.${r}`)).join(', ')}</span>
                      </span>
                    }
                  />
                </div>
              ))}
            </div>
          </Field>
        </div>
        <div className="space-y-2">
          <Checkbox label={t('meetings.autoAgenda')} checked={f.autoAgenda} onChange={(e) => setF({ ...f, autoAgenda: e.target.checked })} />
          {f.autoAgenda && (
            <div className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
              <div className="mb-2 text-xs font-semibold uppercase text-slate-500">{t('meetings.agendaPreview')}</div>
              <div className="mb-2 text-xs text-slate-400">
                {preview.data?.previousMeetingDate ? t('meetings.previousMeeting', { date: fmtDate(preview.data.previousMeetingDate) }) : t('meetings.noPrevious')}
              </div>
              {preview.isLoading ? (
                <Loading />
              ) : !preview.data?.items.length ? (
                <p className="text-sm text-slate-400">{t('meetings.emptyAgenda')}</p>
              ) : (
                <ol className="max-h-72 list-decimal space-y-1 overflow-y-auto pl-5 text-sm">
                  {preview.data.items.map((a) => (
                    <li key={a.issueId}>
                      <Badge tone={a.source === 'new' ? 'blue' : 'slate'}>{a.source === 'new' ? t('meetings.newItem') : t('meetings.carried')}</Badge>{' '}
                      <Badge tone={ISSUE_KIND_TONE[a.kind] ?? 'slate'}>{t(`issues.kindsShort.${a.kind}`)}</Badge> {a.text}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
