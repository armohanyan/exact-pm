import { HardHat, KanbanSquare, List, Pencil, Plus, Repeat, Briefcase } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Gate } from '@/components/Gate';
import { Badge, Button, Card, Checkbox, cx, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, StatusBadge, Tabs, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import { useAuth } from '@/auth/AuthContext';
import { useProject } from '@/project/ProjectContext';
import { MemberSelect, PRIORITY_TONE, withErrors } from './common';

export interface Task {
  id: string;
  group: 'site' | 'office';
  title: string;
  description: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  partyName: string | null;
  dueDate: string | null;
  status: string;
  priority: string;
  source: string;
  sourceId: string | null;
  sourceLink: string | null;
  recurrence: string;
  overdue: boolean;
}

const STATUSES = ['todo', 'in_progress', 'done', 'cancelled'] as const;
const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
const RECURRENCES = ['none', 'daily', 'weekly', 'biweekly', 'monthly', 'quarterly'] as const;

export function TasksPage() {
  return (
    <Gate module="tasks" feature="registers">
      <Inner />
    </Gate>
  );
}

function Inner() {
  const p = useProject();
  const { t } = useTranslation('registers');
  const [group, setGroup] = useState<'site' | 'office'>('site');
  const [view, setView] = useState<'list' | 'kanban'>(() => (localStorage.getItem('tasks.view') as 'list' | 'kanban') ?? 'list');
  const [mine, setMine] = useState(false);
  const [edit, setEdit] = useState<Partial<Task> | null>(null);
  const q = useApi<{ dataDate: string; items: Task[] }>(`${p.base}/tasks?group=${group}${mine ? '&mine=1' : ''}`);
  const all = useApi<{ items: Task[] }>(`${p.base}/tasks`);
  const editor = p.can('tasks', 'edit');
  const me = useAuth().user?.id ?? '';
  const setStatus = useAction(
    withErrors(t, (a: { id: string; status: string }) => api.patch<Task & { next: Task | null }>(`${p.base}/tasks/${a.id}`, { status: a.status })),
    {
      invalidate: [`${p.base}/tasks`],
      onSuccess: (r) => {
        if (r.next) toast.success(t('tasks.nextCreated', { date: fmtDate(r.next.dueDate) }));
      },
    },
  );
  const canChange = (x: Task) => editor || x.assigneeId === me;
  const count = (g: string) => (all.data?.items ?? []).filter((x) => x.group === g && (x.status === 'todo' || x.status === 'in_progress')).length;

  return (
    <>
      <PageHeader
        title={t('tasks.title')}
        subtitle={t('tasks.subtitle')}
        actions={
          editor && (
            <Button icon={<Plus className="size-4" />} onClick={() => setEdit({ group, priority: 'normal', recurrence: 'none' })}>
              {t('tasks.new')}
            </Button>
          )
        }
      />
      <Tabs
        value={group}
        onChange={setGroup}
        tabs={[
          { value: 'site', label: <span className="inline-flex items-center gap-1.5"><HardHat className="size-4" />{t('tasks.groupsLong.site')}</span>, count: count('site') },
          { value: 'office', label: <span className="inline-flex items-center gap-1.5"><Briefcase className="size-4" />{t('tasks.groupsLong.office')}</span>, count: count('office') },
        ]}
      />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg bg-white p-0.5 ring-1 ring-slate-200">
          {(['list', 'kanban'] as const).map((v) => (
            <button
              key={v}
              onClick={() => {
                setView(v);
                try {
                  localStorage.setItem('tasks.view', v);
                } catch {
                  /* ignore */
                }
              }}
              className={cx('inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-sm', view === v ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-500')}
            >
              {v === 'list' ? <List className="size-4" /> : <KanbanSquare className="size-4" />}
              {t(`tasks.${v}`)}
            </button>
          ))}
        </div>
        <Checkbox label={t('tasks.mine')} checked={mine} onChange={(e) => setMine(e.target.checked)} />
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : !q.data?.items.length ? (
        <Card>
          <Empty>{t('tasks.noTasks')}</Empty>
        </Card>
      ) : view === 'list' ? (
        <Card bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('common.name')}</th>
                  <th>{t('tasks.assignee')}</th>
                  <th>{t('common.due')}</th>
                  <th>{t('tasks.priority')}</th>
                  <th>{t('tasks.source')}</th>
                  <th>{t('common.status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((x) => (
                  <tr key={x.id} className={cx(x.overdue && 'bg-rose-50/60')}>
                    <td className="min-w-60">
                      <div className={cx('font-medium', x.status === 'done' && 'text-slate-400 line-through')}>{x.title}</div>
                      {x.description && <div className="line-clamp-2 text-xs text-slate-500">{x.description}</div>}
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {x.recurrence !== 'none' && (
                          <Badge tone="purple">
                            <Repeat className="size-3" /> {t(`tasks.recurrences.${x.recurrence}`)}
                          </Badge>
                        )}
                        {x.partyName && <Badge>{x.partyName}</Badge>}
                      </div>
                    </td>
                    <td className="text-xs">{x.assigneeName ?? '—'}</td>
                    <td className={cx('whitespace-nowrap text-xs', x.overdue && 'font-semibold text-rose-700')}>
                      {fmtDate(x.dueDate)}
                      {x.overdue && <div>⚠ {t('tasks.overdue')}</div>}
                    </td>
                    <td>
                      <Badge tone={PRIORITY_TONE[x.priority] ?? 'slate'}>{t(`tasks.priorities.${x.priority}`)}</Badge>
                    </td>
                    <td className="text-xs">
                      {x.sourceLink ? (
                        <Link to={x.sourceLink} className="text-brand-700 hover:underline">
                          {t(`tasks.sources.${x.source}`, { defaultValue: x.source })}
                        </Link>
                      ) : (
                        t(`tasks.sources.${x.source}`, { defaultValue: x.source })
                      )}
                    </td>
                    <td>
                      {canChange(x) ? (
                        <Select
                          className="!w-36 !py-1 text-xs"
                          value={x.status}
                          disabled={setStatus.isPending}
                          onChange={(e) => setStatus.mutate({ id: x.id, status: e.target.value })}
                          options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
                        />
                      ) : (
                        <StatusBadge status={x.status} />
                      )}
                    </td>
                    <td>{editor && <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEdit(x)} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {(['todo', 'in_progress', 'done'] as const).map((col) => {
            const items = q.data!.items.filter((x) => x.status === col);
            return (
              <div key={col} className="rounded-xl bg-slate-100/70 p-2">
                <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {t(`status.${col}`)}
                  <span className="rounded-full bg-white px-2 text-slate-600">{items.length}</span>
                </div>
                <div className="space-y-2">
                  {items.map((x) => (
                    <div key={x.id} className={cx('rounded-lg bg-white p-3 shadow-sm ring-1', x.overdue ? 'ring-rose-300' : 'ring-slate-200')}>
                      <div className="flex items-start justify-between gap-2">
                        <div className={cx('text-sm font-medium', col === 'done' && 'text-slate-400 line-through')}>{x.title}</div>
                        {editor && (
                          <button onClick={() => setEdit(x)} className="text-slate-400 hover:text-slate-700">
                            <Pencil className="size-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-slate-500">
                        <Badge tone={PRIORITY_TONE[x.priority] ?? 'slate'}>{t(`tasks.priorities.${x.priority}`)}</Badge>
                        {x.recurrence !== 'none' && <Repeat className="size-3 text-violet-600" />}
                        <span>{x.assigneeName ?? '—'}</span>
                        <span className={cx(x.overdue && 'font-semibold text-rose-700')}>· {fmtDate(x.dueDate)}{x.overdue && ` ⚠ ${t('tasks.overdue')}`}</span>
                      </div>
                      {x.sourceLink && (
                        <Link to={x.sourceLink} className="mt-1 block text-xs text-brand-700 hover:underline">
                          ↗ {t(`tasks.sources.${x.source}`, { defaultValue: x.source })}
                        </Link>
                      )}
                      {canChange(x) && (
                        <div className="mt-2 flex gap-1">
                          {STATUSES.filter((s) => s !== col && s !== 'cancelled').map((s) => (
                            <Button key={s} size="sm" variant={s === 'done' ? 'success' : 'secondary'} disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: x.id, status: s })}>
                              {t(`status.${s}`)}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {edit && <TaskModal task={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

export function TaskModal({ task, onClose }: { task: Partial<Task>; onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('registers');
  const [f, setF] = useState({
    title: task.title ?? '',
    description: task.description ?? '',
    group: task.group ?? 'office',
    assigneeId: task.assigneeId ?? null,
    dueDate: task.dueDate ?? '',
    priority: task.priority ?? 'normal',
    recurrence: task.recurrence ?? 'none',
  });
  const save = useAction(
    withErrors(t, () => {
      const body = { ...f, description: f.description || null, dueDate: f.dueDate || null };
      return task.id ? api.patch(`${p.base}/tasks/${task.id}`, body) : api.post(`${p.base}/tasks`, body);
    }),
    { invalidate: [`${p.base}/tasks`], onSuccess: onClose, success: t('common.saved') },
  );
  const del = useAction(() => api.del(`${p.base}/tasks/${task.id}`), { invalidate: [`${p.base}/tasks`], onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={task.id ? t('tasks.edit') : t('tasks.new')}
      footer={
        <>
          {task.id && (
            <Button variant="ghost" className="mr-auto text-rose-600" onClick={() => confirm(t('actions.confirm')) && del.mutate()}>
              {t('actions.delete')}
            </Button>
          )}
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
        <Field label={t('common.name')}>
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label={t('common.description')}>
          <Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('common.type')}>
            <Select value={f.group} onChange={(e) => setF({ ...f, group: e.target.value as 'site' | 'office' })} options={(['site', 'office'] as const).map((g) => ({ value: g, label: t(`tasks.groupsLong.${g}`) }))} />
          </Field>
          <Field label={t('tasks.assignee')}>
            <MemberSelect value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v })} />
          </Field>
          <Field label={t('common.due')}>
            <Input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} />
          </Field>
          <Field label={t('tasks.priority')}>
            <Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} options={PRIORITIES.map((x) => ({ value: x, label: t(`tasks.priorities.${x}`) }))} />
          </Field>
        </div>
        <Field label={t('tasks.recurrence')}>
          <Select value={f.recurrence} onChange={(e) => setF({ ...f, recurrence: e.target.value })} options={RECURRENCES.map((x) => ({ value: x, label: t(`tasks.recurrences.${x}`) }))} />
        </Field>
      </div>
    </Modal>
  );
}
