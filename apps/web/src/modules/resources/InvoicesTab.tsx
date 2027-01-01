/** Ֆ-20 … Ֆ-23 supplier invoices: three-way comparison (ordered / received / invoiced) and non-blocking warnings at payment. */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Plus, Wallet } from 'lucide-react';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Money, Select, StatusBadge, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { WarningList } from './PurchasingTab';
import type { InvoiceDetail, InvoiceRow, Meta, OrderDetail, OrderListRow, Warning } from './types';
import { useModAction } from '@/lib/hooks';

export function InvoicesTab({ meta }: { meta: Meta }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const q = useApi<InvoiceRow[]>(`${p.base}/resources/invoices`);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const canEdit = p.can('resources', 'edit');
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  return (
    <>
      <Card
        title={t('tabs.invoices')}
        actions={canEdit && <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>{t('inv.new')}</Button>}
        bodyClassName="p-0"
      >
        <p className="px-4 pt-3 text-xs text-slate-500">{t('inv.compareHint')}</p>
        {!q.data?.length ? (
          <Empty>{t('inv.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl mt-2">
              <thead>
                <tr>
                  <th>{t('inv.no')}</th>
                  <th>{t('po.supplier')}</th>
                  <th>{t('inv.po')}</th>
                  <th>{t('inv.date')}</th>
                  <th className="num">{t('inv.amount')}</th>
                  <th>{t('common:common.status')}</th>
                  <th>{t('inv.warnings')}</th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((i) => (
                  <tr key={i.id} className="cursor-pointer" onClick={() => setOpenId(i.id)}>
                    <td className="font-medium text-brand-700">{i.no}</td>
                    <td>{i.supplier}</td>
                    <td className="text-slate-500">{i.poNo ?? '—'}</td>
                    <td className="whitespace-nowrap">{fmtDate(i.date)}</td>
                    <td className="num"><Money value={i.amount} currency={i.currency} /></td>
                    <td>
                      <StatusBadge status={i.status} />
                      {i.paidAt && <span className="ml-1 text-xs text-slate-400">{fmtDate(i.paidAt)}</span>}
                    </td>
                    <td>
                      {i.warningCount > 0 ? (
                        <span className="flex flex-wrap gap-1">
                          {i.warningCodes.map((c) => (
                            <Badge key={c} tone={c.startsWith('invoiced') ? 'red' : 'yellow'}>
                              <AlertTriangle className="size-3" /> {t(`warnShort.${c}`, { defaultValue: c })}
                            </Badge>
                          ))}
                        </span>
                      ) : (
                        <CheckCircle2 className="size-4 text-emerald-500" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {creating && <NewInvoiceModal meta={meta} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); setOpenId(id); }} />}
      {openId && <InvoiceModal id={openId} meta={meta} onClose={() => setOpenId(null)} />}
    </>
  );
}

function ComparisonTable({ rows, currency }: { rows: InvoiceDetail['comparison']; currency: string }) {
  const { t } = useTranslation('resources');
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>{t('po.material')}</th>
            <th className="num">{t('po.ordered')}</th>
            <th className="num">{t('po.received')}</th>
            <th className="num">{t('po.invoiced')}</th>
            <th className="num">{t('inv.thisInvoice')}</th>
            <th className="num">{t('inv.poPrice')}</th>
            <th className="num">{t('inv.invoicePrice')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.poLineId} className={cx(!r.ok && 'bg-rose-50/60')}>
              <td>{r.materialName}</td>
              <td className="num">{fmtNum(r.ordered)}</td>
              <td className={cx('num', r.received < r.ordered && 'text-amber-700')}>{fmtNum(r.received)}</td>
              <td className={cx('num font-semibold', r.invoiced > r.received && 'text-rose-600')}>{fmtNum(r.invoiced)}</td>
              <td className="num">{r.thisInvoice ? fmtNum(r.thisInvoice) : ''}</td>
              <td className="num"><Money value={r.poPrice} currency={currency} /></td>
              <td className={cx('num', r.invoicePrice != null && r.poPrice != null && r.invoicePrice !== r.poPrice && 'text-rose-600')}>{r.thisInvoice ? <Money value={r.invoicePrice} currency={currency} /> : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InvoiceModal({ id, meta, onClose }: { id: string; meta: Meta; onClose: () => void }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const q = useApi<InvoiceDetail>(`${p.base}/resources/invoices/${id}`);
  const [paidAt, setPaidAt] = useState(meta.dataDate);
  const pay = useModAction('resources', () => api.post<{ warnings: Warning[] }>(`${p.base}/resources/invoices/${id}/pay`, { paidAt }), {
    invalidate: [`${p.base}/resources`],
    onSuccess: (r) => {
      // Ֆ-21: the overrun is not an extra approval step — paid, with the warnings shown once more
      if (r.warnings.length) toast.warning(`${t('inv.paid')} · ${t('inv.warnings')}: ${r.warnings.length}`);
      else toast.success(t('inv.paid'));
    },
  });
  const inv = q.data;
  const canEdit = p.can('resources', 'edit');
  return (
    <Modal open wide onClose={onClose} title={inv ? `${inv.no} · ${inv.supplier}` : '…'}>
      {!inv ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <StatusBadge status={inv.status} />
            <span>{t('inv.date')}: {fmtDate(inv.date)}</span>
            {inv.paidAt && <span>· {t('inv.paidAt')}: {fmtDate(inv.paidAt)}</span>}
            <span className="ml-auto font-semibold">{t('inv.amount')}: <Money value={inv.amount} currency={inv.currency} /></span>
          </div>
          <h4 className="text-sm font-semibold text-slate-700">{t('inv.compare')}</h4>
          <ComparisonTable rows={inv.comparison} currency={inv.currency} />
          {inv.warnings.length ? <WarningList warnings={inv.warnings} meta={meta} /> : <p className="flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircle2 className="size-4" /> {t('inv.payOk')}</p>}
          {canEdit && inv.status !== 'paid' && (
            <div className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-3">
              {inv.warnings.length > 0 && <p className="w-full text-xs text-amber-800">{t('inv.payWarn')}</p>}
              <Field label={t('inv.paidAt')}>
                <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
              </Field>
              <Button variant={inv.warnings.length ? 'secondary' : 'success'} icon={<Wallet className="size-4" />} loading={pay.isPending} onClick={() => pay.mutate()}>
                {t('inv.pay')}
              </Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function NewInvoiceModal({ meta, onClose, onCreated }: { meta: Meta; onClose: () => void; onCreated: (id: string) => void }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const orders = useApi<OrderListRow[]>(`${p.base}/resources/orders`);
  const [poId, setPoId] = useState('');
  const order = useApi<OrderDetail>(poId ? `${p.base}/resources/orders/${poId}` : null);
  const [no, setNo] = useState('');
  const [date, setDate] = useState(meta.dataDate);
  const [lines, setLines] = useState<Record<string, { qty: string; unitPrice: string }>>({});
  useEffect(() => {
    if (!order.data) return;
    setLines(Object.fromEntries(order.data.lines.map((l) => [l.id, { qty: String(Math.max(0, Math.round((l.receivedQty - l.invoicedQty) * 100) / 100)), unitPrice: l.unitPrice != null ? String(l.unitPrice) : '' }])));
  }, [order.data]);
  const create = useModAction(
    'resources',
    () =>
      api.post<InvoiceDetail>(`${p.base}/resources/invoices`, {
        poId,
        no,
        date,
        lines: Object.entries(lines)
          .filter(([, v]) => Number(v.qty) > 0)
          .map(([poLineId, v]) => ({ poLineId, qty: Number(v.qty), unitPrice: Number(v.unitPrice) || 0 })),
      }),
    { invalidate: [`${p.base}/resources`], success: t('inv.created'), onSuccess: (r) => onCreated(r.id) },
  );
  const valid = poId && no.trim() && Object.values(lines).some((v) => Number(v.qty) > 0);
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t('inv.new')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button disabled={!valid} loading={create.isPending} onClick={() => create.mutate()}>{t('common:actions.save')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label={t('inv.po')}>
            <Select value={poId} onChange={(e) => setPoId(e.target.value)} placeholder={t('inv.pickPo')} options={(orders.data ?? []).filter((o) => o.status !== 'cancelled').map((o) => ({ value: o.id, label: `${o.no} · ${o.supplier}` }))} />
          </Field>
          <Field label={t('inv.no')}>
            <Input value={no} onChange={(e) => setNo(e.target.value)} />
          </Field>
          <Field label={t('inv.date')}>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {order.data && (
          <div className="space-y-2">
            {order.data.lines.map((l) => {
              const v = lines[l.id] ?? { qty: '', unitPrice: '' };
              const over = Number(v.qty) + l.invoicedQty > l.receivedQty + 1e-6;
              return (
                <div key={l.id} className="grid grid-cols-2 items-center gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[2fr_1.4fr_1fr_1fr]">
                  <div className="col-span-2 text-sm sm:col-span-1">{l.materialName}</div>
                  <div className="col-span-2 text-xs text-slate-500 sm:col-span-1">
                    {t('po.ordered')} {fmtNum(l.qty)} · {t('po.received')} {fmtNum(l.receivedQty)} · {t('po.invoiced')} {fmtNum(l.invoicedQty)}
                  </div>
                  <Input type="number" step="any" min="0" className={cx(over && 'ring-rose-400')} value={v.qty} onChange={(e) => setLines({ ...lines, [l.id]: { ...v, qty: e.target.value } })} />
                  <Input type="number" step="any" min="0" placeholder={t('inv.invoicePrice')} value={v.unitPrice} onChange={(e) => setLines({ ...lines, [l.id]: { ...v, unitPrice: e.target.value } })} />
                  {over && <p className="col-span-2 text-xs text-rose-600 sm:col-span-4">{t('warn.invoiced_above_received')}</p>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
