/** Delegations (Կ-2, Կ-8): who, to whom, until when, up to what amount. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Money, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { tf } from './tf';
import { MemberSelect, withErrors } from '@/modules/registers/common';

interface Delegation {
  id: string;
  fromUserId: string;
  toUserId: string;
  fromName: string | null;
  toName: string | null;
  scope: 'change_request' | 'act_approve';
  validUntil: string;
  maxAmount: number | null;
  active: boolean;
  createdAt: string;
}

export function DelegationsTab() {
  const p = useProject();
  const { t } = useTranslation('governance');
  const tc = useTranslation().t;
  const path = `${p.base}/governance/delegations`;
  const q = useApi<Delegation[]>(path);
  const [open, setOpen] = useState(false);
  const del = useAction(withErrors(tf(t), (id: string) => api.del(`${path}/${id}`)), { invalidate: [`${p.base}/governance`] });
  const canEdit = p.can('governance', 'edit');
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  const rows = q.data ?? [];
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 size-3.5 shrink-0" />{t('del.hint')}</p>
        {canEdit && <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>{t('del.add')}</Button>}
      </div>
      <Card bodyClassName="p-0">
        {rows.length === 0 ? (
          <Empty>{t('del.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('del.from')}</th>
                  <th>{t('del.to')}</th>
                  <th>{t('del.scope')}</th>
                  <th>{t('del.validUntil')}</th>
                  <th className="num">{t('del.maxAmount')}</th>
                  <th>{tc('common.status')}</th>
                  {canEdit && <th />}
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id}>
                    <td>{d.fromName ?? '—'}</td>
                    <td className="font-medium">{d.toName ?? '—'}</td>
                    <td>{t(`del.scopes.${d.scope}`)}</td>
                    <td className="whitespace-nowrap">{fmtDate(d.validUntil)}</td>
                    <td className="num">{d.maxAmount == null && p.access.prices.contract ? t('del.unlimited') : <Money value={d.maxAmount} currency={p.project.currency} />}</td>
                    <td><Badge tone={d.active ? 'green' : 'slate'}>{d.active ? t('del.active') : t('del.expired')}</Badge></td>
                    {canEdit && (
                      <td className="text-right">
                        <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => confirm(t('del.confirmDelete')) && del.mutate(d.id)} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {open && <DelegationModal onClose={() => setOpen(false)} />}
    </>
  );
}

function DelegationModal({ onClose }: { onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('governance');
  const tc = useTranslation().t;
  const onBehalf = p.access.roles.includes('pm') || p.access.roles.includes('coordinator');
  const [f, setF] = useState({ fromUserId: '', toUserId: '', scope: 'change_request', validUntil: '', maxAmount: '' });
  const save = useAction(
    withErrors(tf(t), () =>
      api.post(`${p.base}/governance/delegations`, {
        fromUserId: f.fromUserId || undefined,
        toUserId: f.toUserId,
        scope: f.scope,
        validUntil: f.validUntil,
        maxAmount: f.maxAmount === '' ? null : Number(f.maxAmount),
      }),
    ),
    { invalidate: [`${p.base}/governance`], success: tc('common.saved'), onSuccess: onClose },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={t('del.add')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button disabled={!f.toUserId || !f.validUntil} loading={save.isPending} onClick={() => save.mutate()}>{tc('actions.save')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        {onBehalf && (
          <Field label={t('del.from')}>
            <MemberSelect value={f.fromUserId} onChange={(v) => setF({ ...f, fromUserId: v ?? '' })} placeholder={tc('common.select')} />
          </Field>
        )}
        <Field label={t('del.to')}>
          <MemberSelect value={f.toUserId} onChange={(v) => setF({ ...f, toUserId: v ?? '' })} />
        </Field>
        <Field label={t('del.scope')}>
          <Select value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })} options={(['change_request', 'act_approve'] as const).map((s) => ({ value: s, label: t(`del.scopes.${s}`) }))} />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('del.validUntil')}>
            <Input type="date" value={f.validUntil} onChange={(e) => setF({ ...f, validUntil: e.target.value })} />
          </Field>
          <Field label={`${t('del.maxAmount')}, ${p.project.currency}`} hint={t('del.unlimited')}>
            <Input type="number" min={0} inputMode="decimal" value={f.maxAmount} onChange={(e) => setF({ ...f, maxAmount: e.target.value })} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
