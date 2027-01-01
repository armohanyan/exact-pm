import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Money, Select, Stat, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, fmtMoney, fmtMonth, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import type { Contract } from './ContractsTab';
import { currencyOptions, DirectionBadge, NumInput, useFxRate } from './shared';

interface Payment {
  id: string;
  contractId: string;
  actId: string | null;
  date: string;
  amount: number;
  currency: string;
  fxRate: number;
  kind: string;
  note: string | null;
  viewDirection: 'in' | 'out';
  contractNo: string;
  counterparty: string;
  actNo: number | null;
  actPeriod: string | null;
  amountBase: number;
}
interface ActLite {
  id: string;
  no: number;
  period: string;
  status: string;
  contractId: string | null;
  payable: number | null;
}

/** Payments (Ֆ-12, Ֆ-14, Ֆ-27): every payment is linked to a contract and — except the advance — to an approved act. */
export function PaymentsTab() {
  const { t } = useTranslation('finance');
  const p = useProject();
  const q = useApi<Payment[]>(`${p.base}/finance/payments`);
  const [open, setOpen] = useState(false);
  const cur = p.project.currency;
  const canPay = p.can('finance', 'edit') && p.canApprove('payment');
  const del = useAction((id: string) => api.del(`${p.base}/finance/payments/${id}`), { invalidate: [`${p.base}/finance`] });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  const rows = q.data ?? [];
  const tin = rows.filter((r) => r.viewDirection === 'in').reduce((a, r) => a + r.amountBase, 0);
  const tout = rows.filter((r) => r.viewDirection === 'out').reduce((a, r) => a + r.amountBase, 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('payments.totalIn')} value={<Money value={tin} currency={cur} compact />} />
        <Stat label={t('payments.totalOut')} value={<Money value={tout} currency={cur} compact />} />
      </div>
      <Card
        title={t('tabs.payments')}
        bodyClassName="p-0"
        actions={
          canPay && (
            <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>
              {t('payments.new')}
            </Button>
          )
        }
      >
        <p className="px-4 pt-3 text-xs text-slate-400">{t('payments.linkHint')}</p>
        {!rows.length ? (
          <Empty>{t('payments.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('payments.date')}</th>
                  <th>{t('payments.contract')}</th>
                  <th>{t('payments.kind')}</th>
                  <th>{t('payments.act')}</th>
                  <th />
                  <th className="num">{t('payments.amount')}</th>
                  <th className="num">{t('payments.rate')}</th>
                  <th className="num">{t('payments.amountBase', { c: cur })}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap">{fmtDate(r.date)}</td>
                    <td>
                      <div className="font-mono text-xs">{r.contractNo}</div>
                      <div className="text-xs text-slate-500">{r.counterparty}</div>
                    </td>
                    <td>
                      <Badge tone={r.kind === 'advance' ? 'purple' : 'slate'}>{t(`payments.kinds.${r.kind}`)}</Badge>
                    </td>
                    <td className="whitespace-nowrap text-xs">{r.actNo ? `#${r.actNo} · ${fmtMonth(r.actPeriod!)}` : '—'}</td>
                    <td>
                      <DirectionBadge dir={r.viewDirection} />
                    </td>
                    <td className="num">{fmtMoney(r.amount, r.currency)}</td>
                    <td className="num text-xs text-slate-500">{r.currency === 'AMD' ? '—' : fmtNum(r.fxRate, 4)}</td>
                    <td className="num font-medium">{fmtMoney(r.amountBase, cur)}</td>
                    <td className="text-right">
                      {canPay && (
                        <button className="rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => confirm(t('payments.deleteConfirm')) && del.mutate(r.id)}>
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {open && <PaymentModal onClose={() => setOpen(false)} />}
    </div>
  );
}

function PaymentModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('finance');
  const p = useProject();
  const contracts = useApi<Contract[]>(`${p.base}/finance/contracts`);
  const acts = useApi<ActLite[]>(p.has('acts') ? `${p.base}/acts` : null);
  const [f, setF] = useState({ contractId: '', kind: 'act', actId: '', date: p.dataDate, amount: 0 as number | null, currency: p.project.currency, fxRate: 1 as number | null, note: '' });
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  useFxRate(f.currency, f.date, (r) => set('fxRate', r));
  const contract = contracts.data?.find((c) => c.id === f.contractId);
  const actOptions = (acts.data ?? []).filter((a) => a.status === 'approved' && a.contractId === f.contractId);
  const save = useAction(
    () =>
      api.post(`${p.base}/finance/payments`, {
        contractId: f.contractId,
        kind: f.kind,
        actId: f.actId || null,
        date: f.date,
        amount: f.amount,
        currency: f.currency,
        fxRate: f.currency === 'AMD' ? 1 : f.fxRate,
        note: f.note || null,
      }),
    { invalidate: [`${p.base}/finance`], success: t('common.saved'), onSuccess: onClose },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={t('payments.new')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.contractId || !f.amount || (f.kind !== 'advance' && !f.actId) || (f.currency !== 'AMD' && !f.fxRate)}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t('payments.contract')} className="sm:col-span-2">
          <Select
            value={f.contractId}
            onChange={(e) => {
              const c = contracts.data?.find((x) => x.id === e.target.value);
              setF((x) => ({ ...x, contractId: e.target.value, actId: '', currency: c?.currency ?? x.currency }));
            }}
            options={(contracts.data ?? []).map((c) => ({ value: c.id, label: `${c.no} · ${c.counterparty}` }))}
            placeholder={t('common.select')}
          />
        </Field>
        <Field label={t('payments.kind')}>
          <Select value={f.kind} onChange={(e) => set('kind', e.target.value)} options={['advance', 'act', 'retention', 'other'].map((k) => ({ value: k, label: t(`payments.kinds.${k}`) }))} />
        </Field>
        <Field label={t('payments.act')}>
          <Select
            value={f.actId}
            onChange={(e) => {
              set('actId', e.target.value);
              const a = actOptions.find((x) => x.id === e.target.value);
              if (a?.payable && f.kind === 'act' && f.currency === p.project.currency) set('amount', a.payable);
            }}
            options={actOptions.map((a) => ({ value: a.id, label: `#${a.no} · ${fmtMonth(a.period)}${a.payable != null ? ` · ${t('payments.payable', { v: fmtMoney(a.payable, p.project.currency) })}` : ''}` }))}
            placeholder={f.kind === 'advance' ? '—' : t('common.select')}
            disabled={!f.contractId}
          />
        </Field>
        <Field label={t('payments.date')}>
          <Input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
        </Field>
        <Field label={t('payments.amount')}>
          <NumInput value={f.amount} onChange={(v) => set('amount', v)} />
        </Field>
        <Field label={t('contracts.currency')}>
          <Select value={f.currency} onChange={(e) => set('currency', e.target.value)} options={currencyOptions} />
        </Field>
        <Field label={t('payments.rate')} hint={t('payments.rateHint')}>
          <NumInput value={f.currency === 'AMD' ? 1 : f.fxRate} disabled={f.currency === 'AMD'} onChange={(v) => set('fxRate', v)} />
        </Field>
        {contract && (
          <div className="rounded-lg bg-slate-50 p-2 text-xs text-slate-600 sm:col-span-2">
            {t('contracts.outstanding')}: {fmtMoney(contract.outstanding, p.project.currency)} · {t('contracts.paid')}: {fmtMoney(contract.paid, p.project.currency)}
          </div>
        )}
        <Field label={t('payments.note')} className="sm:col-span-2">
          <Textarea rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
