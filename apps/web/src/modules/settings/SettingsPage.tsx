import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { APPROVALS, MODULES, ROLE_MATRIX, ROLES, SIDES, type Approval, type Role, type Side } from '@exact/shared';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Gate } from '@/components/Gate';
import { Badge, Button, Card, Checkbox, cx, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { useProject, type Project, type ProjectSettings } from '@/project/ProjectContext';
import type { Me } from '@/auth/AuthContext';

type Tab = 'general' | 'finance' | 'structure' | 'parties' | 'members';

function General() {
  const { t } = useTranslation('settings');
  const p = useProject();
  const qc = useQueryClient();
  const [f, setF] = useState<Partial<Project>>(p.project);
  const save = useAction(() => api.patch(p.base, { name: f.name, code: f.code, address: f.address, region: f.region, buildingType: f.buildingType, description: f.description, plannedStart: f.plannedStart, plannedFinish: f.plannedFinish, statusDate: f.statusDate || null, status: f.status }), {
    invalidate: [p.base, '/projects', '/portfolio'],
    success: t('common:common.saved'),
  });
  const primary = useAction(() => api.patch('/auth/me', { primaryProjectId: p.project.id }), { success: t('common:common.saved'), onSuccess: () => qc.invalidateQueries({ queryKey: ['auth/me'] }) });
  const edit = p.can('settings', 'edit');
  return (
    <Card>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('common:common.code')}>
          <Input value={f.code ?? ''} disabled={!edit} onChange={(e) => setF({ ...f, code: e.target.value })} />
        </Field>
        <Field label={t('common:common.name')}>
          <Input value={f.name ?? ''} disabled={!edit} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={t('common:common.start')}>
          <Input type="date" value={f.plannedStart ?? ''} disabled={!edit} onChange={(e) => setF({ ...f, plannedStart: e.target.value })} />
        </Field>
        <Field label={t('common:common.finish')}>
          <Input type="date" value={f.plannedFinish ?? ''} disabled={!edit} onChange={(e) => setF({ ...f, plannedFinish: e.target.value })} />
        </Field>
        <Field label={t('general.statusDate')} hint={t('general.statusDateHint')}>
          <Input type="date" value={f.statusDate ?? ''} disabled={!edit} onChange={(e) => setF({ ...f, statusDate: e.target.value || null })} />
        </Field>
        <Field label={t('common:common.status')}>
          <Select value={f.status ?? 'active'} disabled={!edit} onChange={(e) => setF({ ...f, status: e.target.value })} options={['planning', 'active', 'closed'].map((s) => ({ value: s, label: t(`common:status.${s}`) }))} />
        </Field>
        <Field label={t('general.address')}>
          <Input value={f.address ?? ''} disabled={!edit} onChange={(e) => setF({ ...f, address: e.target.value })} />
        </Field>
        <Field label={t('general.region')}>
          <Input value={f.region ?? ''} disabled={!edit} onChange={(e) => setF({ ...f, region: e.target.value })} />
        </Field>
        <Field label={t('general.buildingType')} className="sm:col-span-2">
          <Input value={f.buildingType ?? ''} disabled={!edit} onChange={(e) => setF({ ...f, buildingType: e.target.value })} />
        </Field>
        <Field label={t('common:common.description')} className="sm:col-span-2">
          <Textarea value={f.description ?? ''} disabled={!edit} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
      </div>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <Button variant="secondary" onClick={() => primary.mutate()} loading={primary.isPending}>
          {t('general.primary')}
        </Button>
        {edit && (
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            {t('common:actions.save')}
          </Button>
        )}
      </div>
    </Card>
  );
}

function FinanceSettings() {
  const { t } = useTranslation('settings');
  const p = useProject();
  const [s, setS] = useState<ProjectSettings>(p.project.settings);
  const save = useAction(() => api.patch(p.base, { settings: s }), { invalidate: [p.base], success: t('common:common.saved') });
  const edit = p.can('settings', 'edit');
  const num = (k: keyof ProjectSettings, step = '0.1') => (
    <Field label={t(`fin.${k}`)} hint={k === 'materialFactor' ? t('fin.materialFactorHint') : undefined}>
      <Input type="number" step={step} value={String(s[k])} disabled={!edit} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} />
    </Field>
  );
  const days = t('fin.days', { returnObjects: true }) as string[];
  return (
    <Card>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {num('materialFactor', '0.01')}
        {num('overheadPct')}
        {num('profitPct')}
        {num('contingencyPct')}
        {num('vatPct')}
        {num('paymentDelayDays', '1')}
        {num('retentionPct')}
        {num('advanceRecoveryPct')}
        {num('varianceThresholdPct')}
      </div>
      <p className="mt-2 text-xs text-slate-500">{t('fin.chainHint')}</p>
      <div className="mt-4 space-y-3">
        <Checkbox label={t('fin.autoWriteOff')} checked={s.autoWriteOff} disabled={!edit} onChange={(e) => setS({ ...s, autoWriteOff: e.target.checked })} />
        <div>
          <div className="mb-1 text-xs font-medium text-slate-600">{t('fin.workdays')}</div>
          <div className="flex flex-wrap gap-1">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button
                key={d}
                disabled={!edit}
                onClick={() => setS({ ...s, workdays: s.workdays.includes(d) ? s.workdays.filter((x) => x !== d) : [...s.workdays, d] })}
                className={cx('rounded-lg px-3 py-1.5 text-xs font-medium ring-1', s.workdays.includes(d) ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-500 ring-slate-200')}
              >
                {days[d]}
              </button>
            ))}
          </div>
        </div>
      </div>
      {edit && (
        <div className="mt-4 flex justify-end">
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            {t('common:actions.save')}
          </Button>
        </div>
      )}
    </Card>
  );
}

interface Structure {
  buildings: { id: string; code: string; name: string; sortOrder: number }[];
  parties: { id: string; name: string; side: Side; orgId: string | null; inviteStatus: 'none' | 'invited' | 'accepted'; inviteEmail: string | null }[];
}

function Buildings() {
  const { t } = useTranslation('settings');
  const p = useProject();
  const q = useApi<Structure>(`${p.base}/structure`);
  const [f, setF] = useState({ code: '', name: '' });
  const add = useAction(() => api.post(`${p.base}/buildings`, { ...f, sortOrder: q.data?.buildings.length ?? 0 }), { invalidate: [`${p.base}/structure`], onSuccess: () => setF({ code: '', name: '' }) });
  if (q.isLoading) return <Loading />;
  return (
    <Card>
      <p className="mb-3 text-sm text-slate-500">{t('structure.hint')}</p>
      <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>{t('common:common.code')}</th>
            <th>{t('common:common.name')}</th>
          </tr>
        </thead>
        <tbody>
          {q.data?.buildings.map((b) => (
            <tr key={b.id}>
              <td className="font-mono">{b.code}</td>
              <td>{b.name}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {p.can('scope', 'edit') && (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <Field label={t('common:common.code')}>
            <Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} className="w-24" />
          </Field>
          <Field label={t('common:common.name')} className="flex-1">
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Button icon={<Plus className="size-4" />} disabled={!f.code || !f.name} loading={add.isPending} onClick={() => add.mutate()}>
            {t('structure.add')}
          </Button>
        </div>
      )}
    </Card>
  );
}

function Parties() {
  const { t } = useTranslation('settings');
  const p = useProject();
  const q = useApi<Structure>(`${p.base}/structure`);
  const [f, setF] = useState({ name: '', side: 'contractor' as Side, inviteEmail: '' });
  const [link, setLink] = useState<string | null>(null);
  const add = useAction(() => api.post<{ inviteLink: string | null }>(`${p.base}/parties`, { ...f, inviteEmail: f.inviteEmail || null }), {
    invalidate: [`${p.base}/structure`],
    onSuccess: (r) => {
      setLink(r.inviteLink ? `${window.location.origin}${r.inviteLink}` : null);
      setF({ name: '', side: 'contractor', inviteEmail: '' });
    },
  });
  if (q.isLoading) return <Loading />;
  return (
    <Card>
      <p className="mb-3 text-sm text-slate-500">{t('parties.hint')}</p>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>{t('common:common.name')}</th>
              <th>{t('members.side')}</th>
              <th>{t('common:common.status')}</th>
            </tr>
          </thead>
          <tbody>
            {q.data?.parties.map((x) => (
              <tr key={x.id}>
                <td>{x.name}</td>
                <td>{t(`common:sides.${x.side}`)}</td>
                <td>
                  <Badge tone={x.inviteStatus === 'accepted' ? 'green' : x.inviteStatus === 'invited' ? 'yellow' : 'slate'}>{t(`parties.status.${x.inviteStatus}`)}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {p.can('settings', 'edit') && (
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-4 sm:items-end">
          <Field label={t('common:common.name')}>
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label={t('members.side')}>
            <Select value={f.side} onChange={(e) => setF({ ...f, side: e.target.value as Side })} options={SIDES.map((s) => ({ value: s, label: t(`common:sides.${s}`) }))} />
          </Field>
          <Field label={t('parties.inviteEmail')}>
            <Input type="email" value={f.inviteEmail} onChange={(e) => setF({ ...f, inviteEmail: e.target.value })} />
          </Field>
          <Button icon={<Plus className="size-4" />} disabled={!f.name} loading={add.isPending} onClick={() => add.mutate()}>
            {t('parties.add')}
          </Button>
        </div>
      )}
      {link && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-200">
          <span className="font-medium">{t('parties.link')}:</span>
          <code className="flex-1 truncate">{link}</code>
          <Button
            size="sm"
            variant="secondary"
            icon={<Copy className="size-3" />}
            onClick={() => {
              void navigator.clipboard.writeText(link);
              toast.success('✓');
            }}
          >
            {t('parties.copy')}
          </Button>
        </div>
      )}
    </Card>
  );
}

interface Member {
  id: string;
  userId: string;
  partyId: string | null;
  side: Side;
  roles: Role[];
  approvals: Approval[];
  canSeePrices: boolean | null;
  user: { id: string; name: string; email: string; title: string | null };
}

function MemberModal({ member, onClose, parties }: { member: Partial<Member> | null; onClose: () => void; parties: Structure['parties'] }) {
  const { t } = useTranslation('settings');
  const p = useProject();
  const users = useApi<Me[]>('/org/users');
  const [f, setF] = useState<Partial<Member>>({});
  useEffect(() => setF(member ?? {}), [member]);
  const save = useAction(
    () =>
      api.post(`${p.base}/members`, {
        userId: f.userId,
        partyId: f.partyId || null,
        side: f.side ?? 'contractor',
        roles: f.roles ?? [],
        approvals: f.approvals ?? [],
        canSeePrices: f.canSeePrices ?? null,
      }),
    { invalidate: [`${p.base}/members`], onSuccess: onClose },
  );
  const toggle = <T extends string>(arr: T[] | undefined, v: T) => (arr?.includes(v) ? arr.filter((x) => x !== v) : [...(arr ?? []), v]);
  const userOptions = member?.user ? [{ value: member.user.id, label: member.user.name }] : (users.data ?? []).map((u) => ({ value: u.id, label: `${u.name} · ${u.email}` }));
  return (
    <Modal
      open={!!member}
      onClose={onClose}
      title={member?.user?.name ?? t('members.add')}
      wide
      footer={
        <Button loading={save.isPending} disabled={!f.userId || !(f.roles?.length)} onClick={() => save.mutate()}>
          {t('common:actions.save')}
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label={t('members.user')}>
          <Select value={f.userId ?? ''} disabled={!!member?.user} onChange={(e) => setF({ ...f, userId: e.target.value })} placeholder={t('common:common.select')} options={userOptions} />
        </Field>
        <Field label={t('members.party')}>
          <Select
            value={f.partyId ?? ''}
            onChange={(e) => {
              const party = parties.find((x) => x.id === e.target.value);
              setF({ ...f, partyId: e.target.value || null, side: party?.side ?? f.side });
            }}
            placeholder="—"
            options={parties.map((x) => ({ value: x.id, label: x.name }))}
          />
        </Field>
        <Field label={t('members.side')}>
          <Select value={f.side ?? 'contractor'} onChange={(e) => setF({ ...f, side: e.target.value as Side })} options={SIDES.map((s) => ({ value: s, label: t(`common:sides.${s}`) }))} />
        </Field>
      </div>
      <p className="mt-4 text-xs text-slate-500">{t('members.hint')}</p>
      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-1 text-xs font-medium text-slate-600">{t('members.roles')}</div>
          <div className="grid grid-cols-1 gap-1.5">
            {ROLES.map((r) => (
              <Checkbox key={r} label={t(`common:roles.${r}`)} checked={!!f.roles?.includes(r)} onChange={() => setF({ ...f, roles: toggle(f.roles, r) })} />
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <div className="mb-1 text-xs font-medium text-slate-600">{t('members.approvals')}</div>
            <div className="grid grid-cols-1 gap-1.5">
              {APPROVALS.map((a) => (
                <Checkbox key={a} label={t(`members.approvalNames.${a}`)} checked={!!f.approvals?.includes(a)} onChange={() => setF({ ...f, approvals: toggle(f.approvals, a) })} />
              ))}
            </div>
          </div>
          <Field label={t('members.prices')}>
            <Select
              value={f.canSeePrices == null ? '' : f.canSeePrices ? 'yes' : 'no'}
              onChange={(e) => setF({ ...f, canSeePrices: e.target.value === '' ? null : e.target.value === 'yes' })}
              options={[
                { value: '', label: t('members.pricesDefault') },
                { value: 'yes', label: t('members.pricesYes') },
                { value: 'no', label: t('members.pricesNo') },
              ]}
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function Members() {
  const { t } = useTranslation('settings');
  const p = useProject();
  const q = useApi<Member[]>(`${p.base}/members`);
  const s = useApi<Structure>(`${p.base}/structure`);
  const [edit, setEdit] = useState<Partial<Member> | null>(null);
  const remove = useAction((id: string) => api.del(`${p.base}/members/${id}`), { invalidate: [`${p.base}/members`] });
  const canEdit = p.can('settings', 'edit');
  if (q.isLoading) return <Loading />;
  const partyName = (id: string | null) => s.data?.parties.find((x) => x.id === id)?.name ?? '—';
  return (
    <>
      <Card
        title={t('tabs.members')}
        actions={
          canEdit && (
            <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit({ side: 'contractor', roles: [], approvals: [] })}>
              {t('members.add')}
            </Button>
          )
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('members.user')}</th>
                <th>{t('members.party')}</th>
                <th>{t('members.roles')}</th>
                <th>{t('members.approvals')}</th>
                <th>{t('members.prices')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {q.data?.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="font-medium">{m.user.name}</div>
                    <div className="text-xs text-slate-400">{m.user.email}</div>
                  </td>
                  <td>
                    <div className="text-sm">{partyName(m.partyId)}</div>
                    <div className="text-xs text-slate-400">{t(`common:sides.${m.side}`)}</div>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {m.roles.map((r) => (
                        <Badge key={r} tone="blue">
                          {t(`common:roles.${r}`)}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="text-xs text-slate-600">{m.approvals.map((a) => t(`members.approvalNames.${a}`)).join(', ') || '—'}</td>
                  <td className="text-xs">{m.canSeePrices == null ? t('members.pricesDefault') : m.canSeePrices ? t('members.pricesYes') : t('members.pricesNo')}</td>
                  <td className="whitespace-nowrap text-right">
                    {canEdit && (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => setEdit(m)}>
                          {t('common:actions.edit')}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => confirm(t('common:actions.confirm')) && remove.mutate(m.id)}>
                          <Trash2 className="size-4 text-rose-500" />
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title={t('members.matrix')} className="mt-4" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="tbl text-xs">
            <thead>
              <tr>
                <th />
                {MODULES.map((m) => (
                  <th key={m} className="text-center">
                    {t(`common:menu.${m === 'settings' ? 'settings' : m}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROLES.map((r) => (
                <tr key={r}>
                  <td className="whitespace-nowrap font-medium">{t(`common:roles.${r}`)}</td>
                  {MODULES.map((m) => {
                    const l = ROLE_MATRIX[r][m] ?? 'none';
                    return (
                      <td key={m} className="text-center">
                        <span className={cx('inline-block rounded px-1.5 py-0.5', l === 'edit' ? 'bg-emerald-100 text-emerald-700' : l === 'view' ? 'bg-sky-50 text-sky-700' : 'text-slate-300')}>{t(`levels.${l}`)}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <MemberModal member={edit} onClose={() => setEdit(null)} parties={s.data?.parties ?? []} />
    </>
  );
}

export function SettingsPage() {
  const { t } = useTranslation('settings');
  const [tab, setTab] = useState<Tab>('general');
  return (
    <Gate module="settings">
      <PageHeader title={t('title')} />
      <Tabs value={tab} onChange={setTab} tabs={(['general', 'finance', 'structure', 'parties', 'members'] as Tab[]).map((v) => ({ value: v, label: t(`tabs.${v}`) }))} />
      {tab === 'general' && <General />}
      {tab === 'finance' && <FinanceSettings />}
      {tab === 'structure' && <Buildings />}
      {tab === 'parties' && <Parties />}
      {tab === 'members' && <Members />}
    </Gate>
  );
}
