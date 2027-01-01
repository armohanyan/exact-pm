import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Plus } from 'lucide-react';
import { CURRENCIES } from '@exact/shared';
import { useAuth, type Me } from '@/auth/AuthContext';
import { Badge, Button, Card, Checkbox, cx, Field, Input, Loading, Modal, PageHeader, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, fmtNum, today } from '@/lib/format';

/** Organization: tier (Հ-1, Հ-8), employees, programs, exchange rates (Ֆ-27), own profile. */
export function OrgSettingsPage() {
  const { t } = useTranslation('settings');
  const { user, org, refresh } = useAuth();
  const admin = !!user?.isOrgAdmin;
  const users = useApi<Me[]>('/org/users');
  const programs = useApi<{ id: string; code: string; name: string }[]>('/programs');
  const fx = useApi<{ id: string; date: string; currency: string; rate: number }[]>('/fx-rates');
  const [userModal, setUserModal] = useState(false);
  const [nu, setNu] = useState({ name: '', email: '', title: '', password: '', isOrgAdmin: false });
  const [rate, setRate] = useState({ date: today(), currency: 'USD', rate: '' });
  const [pwd, setPwd] = useState('');
  const [curPwd, setCurPwd] = useState('');
  const setPlan = useAction((plan: number) => api.patch('/org', { plan }), { invalidate: ['/'], onSuccess: () => void refresh() });
  const setBase = useAction((baseCurrency: string) => api.patch('/org', { baseCurrency }), { onSuccess: () => void refresh() });
  const addUser = useAction(() => api.post('/org/users', nu), {
    invalidate: ['/org/users'],
    onSuccess: () => {
      setUserModal(false);
      setNu({ name: '', email: '', title: '', password: '', isOrgAdmin: false });
    },
  });
  const addRate = useAction(() => api.post('/fx-rates', { ...rate, rate: Number(rate.rate) }), { invalidate: ['/fx-rates'], onSuccess: () => setRate({ ...rate, rate: '' }) });
  const changePwd = useAction(() => api.patch('/auth/me', { password: pwd, currentPassword: curPwd }), {
    success: '✓',
    onSuccess: () => {
      setPwd('');
      setCurPwd('');
    },
  });
  if (!org) return <Loading />;
  return (
    <>
      <PageHeader title={`${t('org.title')} · ${org.name}`} />
      <Card title={t('org.plan')} actions={<span className="text-xs text-slate-400">{t('org.planHint')}</span>}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className={cx('flex flex-col rounded-xl p-4 ring-1', org.plan === n ? 'bg-brand-50 ring-brand-400' : 'bg-white ring-slate-200')}>
              <div className="font-semibold text-slate-900">{t(`common:plan.${n}`)}</div>
              <p className="mt-1 flex-1 text-sm text-slate-600">{t(`org.planFeatures.${n}`)}</p>
              {org.plan === n ? (
                <Badge tone="blue" className="mt-3 self-start">
                  <Check className="size-3" /> {t('org.current')}
                </Badge>
              ) : (
                admin && (
                  <Button size="sm" variant="secondary" className="mt-3 self-start" loading={setPlan.isPending} onClick={() => setPlan.mutate(n)}>
                    {t('org.choose')}
                  </Button>
                )
              )}
            </div>
          ))}
        </div>
        <div className="mt-4 max-w-xs">
          <Field label={t('org.baseCurrency')}>
            <Select value={org.baseCurrency} disabled={!admin} onChange={(e) => setBase.mutate(e.target.value)} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
          </Field>
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card
          title={t('org.users')}
          actions={
            admin && (
              <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setUserModal(true)}>
                {t('org.addUser')}
              </Button>
            )
          }
          bodyClassName="p-0"
        >
          <div className="tbl-wrap">
          <table className="tbl">
            <tbody>
              {users.data?.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="font-medium">{u.name}</div>
                    <div className="text-xs text-slate-400">{u.email}</div>
                  </td>
                  <td className="text-xs text-slate-500">{u.title}</td>
                  <td>{u.isOrgAdmin && <Badge tone="purple">{t('org.admin')}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </Card>
        <div className="space-y-4">
          <Card title={t('org.fx')} bodyClassName="p-0">
            <div className="flex flex-wrap items-end gap-2 border-b border-slate-100 p-3">
              <Input type="date" value={rate.date} onChange={(e) => setRate({ ...rate, date: e.target.value })} className="w-40" />
              <Select value={rate.currency} onChange={(e) => setRate({ ...rate, currency: e.target.value })} options={['USD', 'EUR', 'RUB'].map((c) => ({ value: c, label: c }))} className="w-24" />
              <Input type="number" step="0.0001" placeholder={t('org.rate')} value={rate.rate} onChange={(e) => setRate({ ...rate, rate: e.target.value })} className="w-32" />
              <Button size="sm" disabled={!rate.rate} loading={addRate.isPending} onClick={() => addRate.mutate()}>
                {t('org.addRate')}
              </Button>
            </div>
            <div className="max-h-64 overflow-y-auto">
              <table className="tbl">
                <tbody>
                  {fx.data?.map((r) => (
                    <tr key={r.id}>
                      <td>{fmtDate(r.date)}</td>
                      <td>{r.currency}</td>
                      <td className="num">{fmtNum(r.rate, 4)} ֏</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          {(org.plan ?? 1) >= 3 && (
            <Card title={t('org.programs')} bodyClassName="p-0">
              <div className="tbl-wrap">
              <table className="tbl">
                <tbody>
                  {programs.data?.map((p) => (
                    <tr key={p.id}>
                      <td className="font-mono">{p.code}</td>
                      <td>{p.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </Card>
          )}
          <Card title={t('org.profile')}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Field label={t('org.currentPassword')} className="flex-1">
                <Input type="password" autoComplete="current-password" value={curPwd} onChange={(e) => setCurPwd(e.target.value)} />
              </Field>
              <Field label={t('org.newPassword')} hint={t('org.passwordHint')} className="flex-1">
                <Input type="password" autoComplete="new-password" value={pwd} onChange={(e) => setPwd(e.target.value)} minLength={8} />
              </Field>
              <Button disabled={pwd.length < 8 || !curPwd} loading={changePwd.isPending} onClick={() => changePwd.mutate()}>
                {t('common:actions.save')}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={userModal}
        onClose={() => setUserModal(false)}
        title={t('org.addUser')}
        footer={
          <Button loading={addUser.isPending} disabled={!nu.name || !nu.email || nu.password.length < 8} onClick={() => addUser.mutate()}>
            {t('common:actions.create')}
          </Button>
        }
      >
        <div className="grid gap-3">
          <Field label={t('common:auth.name')}>
            <Input value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} />
          </Field>
          <Field label={t('common:auth.email')}>
            <Input type="email" value={nu.email} onChange={(e) => setNu({ ...nu, email: e.target.value })} />
          </Field>
          <Field label={t('org.title2')}>
            <Input value={nu.title} onChange={(e) => setNu({ ...nu, title: e.target.value })} />
          </Field>
          <Field label={t('org.password')}>
            <Input type="text" value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value })} />
          </Field>
          <Checkbox label={t('org.admin')} checked={nu.isOrgAdmin} onChange={(e) => setNu({ ...nu, isOrgAdmin: e.target.checked })} />
        </div>
      </Modal>
    </>
  );
}
