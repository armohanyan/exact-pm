/** Ռ-2 purchasing: orders with lines, live price warning (Ֆ-22), currency with the rate of the day (Ֆ-27), goods receipt. */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, PackagePlus, Plus, Trash2, Truck } from 'lucide-react';
import { CURRENCIES } from '@exact/shared';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Money, Progress, Select, StatusBadge, Textarea, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import type { Meta, OrderDetail, OrderListRow, Warning } from './types';
import { useModAction } from '@/lib/hooks';

export function WarningList({ warnings, meta }: { warnings: Warning[]; meta?: Meta }) {
  const { t } = useTranslation('resources');
  if (!warnings.length) return null;
  const matName = (id?: string) => meta?.materials.find((m) => m.id === id)?.name ?? '';
  return (
    <div className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
      {warnings.map((w, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <span>
            {w.code === 'price_above_estimate' && w.unitPrice != null
              ? t('warn.price_above_estimate_full', { material: w.materialName ?? matName(w.materialId), price: fmtNum(w.unitPrice), base: fmtNum(w.basePrice ?? 0), pct: fmtNum(w.pct ?? 0, 1) })
              : t(`warn.${w.code}`, { ...w, pct: fmtNum(w.pct ?? 0, 1), defaultValue: w.code })}
            {w.materialName && w.code !== 'price_above_estimate' ? ` — ${w.materialName}` : ''}
          </span>
        </div>
      ))}
    </div>
  );
}

export function PurchasingTab({ meta }: { meta: Meta }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const q = useApi<OrderListRow[]>(`${p.base}/resources/orders`);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const canEdit = p.can('resources', 'edit');
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  return (
    <>
      <Card
        title={t('tabs.purchasing')}
        actions={canEdit && <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>{t('po.new')}</Button>}
        bodyClassName="p-0"
      >
        {!q.data?.length ? (
          <Empty>{t('po.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('po.no')}</th>
                  <th>{t('po.supplier')}</th>
                  <th>{t('po.orderDate')}</th>
                  <th>{t('po.status')}</th>
                  <th className="num">{t('po.total')}</th>
                  <th className="min-w-28">{t('po.receivedPct')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {q.data.map((o) => (
                  <tr key={o.id} className="cursor-pointer" onClick={() => setOpenId(o.id)}>
                    <td className="whitespace-nowrap font-medium text-brand-700">{o.no}</td>
                    <td>{o.supplier}</td>
                    <td className="whitespace-nowrap">{fmtDate(o.orderDate)}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td className="num"><Money value={o.total} currency={o.currency} /></td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Progress value={o.receivedPct} tone={o.receivedPct >= 1 ? 'green' : 'blue'} />
                        <span className="w-10 text-right text-xs tabular-nums">{Math.round(o.receivedPct * 100)}%</span>
                      </div>
                    </td>
                    <td className="space-x-1 whitespace-nowrap">
                      {o.currency !== meta.currency && <Badge tone="purple">{o.currency}</Badge>}
                      {o.mismatch && <Badge tone="red">{t('po.mismatch')}</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {creating && <NewOrderModal meta={meta} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); setOpenId(id); }} />}
      {openId && <OrderModal id={openId} meta={meta} onClose={() => setOpenId(null)} />}
    </>
  );
}

interface LineDraft {
  materialId: string;
  packageId: string;
  qty: string;
  unitPrice: string;
}

function NewOrderModal({ meta, onClose, onCreated }: { meta: Meta; onClose: () => void; onCreated: (id: string) => void }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const [supplier, setSupplier] = useState('');
  const [orderDate, setOrderDate] = useState(meta.dataDate);
  const [expectedDate, setExpectedDate] = useState('');
  const [warehouseId, setWarehouseId] = useState(meta.warehouses[0]?.id ?? '');
  const [currency, setCurrency] = useState(meta.currency);
  const [fxRate, setFxRate] = useState('1');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([{ materialId: '', packageId: '', qty: '', unitPrice: '' }]);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const ownPkgs = meta.packages.filter((x) => x.active);

  // Ֆ-27: rate of the day for the chosen currency
  useEffect(() => {
    if (currency === 'AMD') return setFxRate('1');
    let cancel = false;
    api
      .get<{ rate: number | null }>(`/fx-rates/lookup?date=${orderDate}&currency=${currency}`)
      .then((r) => !cancel && r.rate && setFxRate(String(r.rate)))
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, [currency, orderDate]);

  // Ֆ-22: live price check while negotiating (debounced, warning only)
  const priced = useMemo(() => lines.filter((l) => l.materialId && Number(l.unitPrice) > 0).map((l) => ({ materialId: l.materialId, unitPrice: Number(l.unitPrice) })), [lines]);
  useEffect(() => {
    if (!priced.length) return setWarnings([]);
    const h = setTimeout(() => {
      api
        .post<{ warnings: Warning[] }>(`${p.base}/resources/orders/price-check`, { date: orderDate, currency, fxRate: Number(fxRate) || 1, lines: priced })
        .then((r) => setWarnings(r.warnings))
        .catch(() => {});
    }, 400);
    return () => clearTimeout(h);
  }, [priced, orderDate, currency, fxRate, p.base]);

  const create = useModAction(
    'resources',
    () =>
      api.post<OrderDetail>(`${p.base}/resources/orders`, {
        supplier,
        orderDate,
        expectedDate: expectedDate || null,
        warehouseId: warehouseId || null,
        currency,
        fxRate: Number(fxRate) || 1,
        note: note || null,
        lines: lines.filter((l) => l.materialId && Number(l.qty) > 0).map((l) => ({ materialId: l.materialId, packageId: l.packageId || null, qty: Number(l.qty), unitPrice: Number(l.unitPrice) || 0 })),
      }),
    { invalidate: [`${p.base}/resources`], success: t('po.created'), onSuccess: (r) => onCreated(r.id) },
  );
  const valid = supplier.trim() && lines.some((l) => l.materialId && Number(l.qty) > 0);
  const total = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0);
  const setLine = (i: number, patch: Partial<LineDraft>) => setLines(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t('po.new')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button disabled={!valid} loading={create.isPending} onClick={() => create.mutate()}>{t('common:actions.save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('po.supplier')}>
            <Input list="po-suppliers" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
            <datalist id="po-suppliers">{meta.suppliers.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <Field label={t('po.warehouse')}>
            <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={meta.warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          </Field>
          <Field label={t('po.orderDate')}>
            <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
          </Field>
          <Field label={t('po.expectedDate')}>
            <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
          </Field>
          <Field label={t('po.currency')}>
            <Select value={currency} onChange={(e) => setCurrency(e.target.value)} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
          </Field>
          {currency !== 'AMD' && (
            <Field label={t('po.fxRate')} hint={t('po.fxHint')}>
              <Input type="number" step="any" value={fxRate} onChange={(e) => setFxRate(e.target.value)} />
            </Field>
          )}
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-slate-600">{t('po.lines')}</div>
          <div className="space-y-2">
            {lines.map((l, i) => {
              const m = meta.materials.find((x) => x.id === l.materialId);
              return (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[2fr_1.5fr_1fr_1fr_32px] sm:bg-transparent sm:p-0">
                  <Select className="col-span-2 sm:col-span-1" value={l.materialId} onChange={(e) => setLine(i, { materialId: e.target.value })} placeholder={t('po.material')} options={meta.materials.map((x) => ({ value: x.id, label: `${x.name} (${t(`common:units.${x.unit}`, { defaultValue: x.unit })})` }))} />
                  <Select className="col-span-2 sm:col-span-1" value={l.packageId} onChange={(e) => setLine(i, { packageId: e.target.value })} placeholder={t('po.package')} options={meta.packages.filter((x) => x.active).map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }))} />
                  <Input type="number" step="any" min="0" placeholder={t('po.qty')} value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} />
                  <Input type="number" step="any" min="0" placeholder={m?.price != null ? `${t('po.basePrice')}: ${fmtNum(m.price)}` : t('po.unitPrice')} value={l.unitPrice} onChange={(e) => setLine(i, { unitPrice: e.target.value })} />
                  <button disabled={lines.length <= 1} onClick={() => setLines(lines.filter((_, k) => k !== i))} className="rounded p-1.5 text-slate-400 hover:text-rose-600 disabled:opacity-30">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setLines([...lines, { materialId: '', packageId: ownPkgs[0]?.id ?? '', qty: '', unitPrice: '' }])}>
              {t('po.addLine')}
            </Button>
            <span className="text-sm font-semibold">{t('po.total')}: <Money value={total} currency={currency} /></span>
          </div>
        </div>
        {warnings.length > 0 && (
          <div>
            <WarningList warnings={warnings} meta={meta} />
            <p className="mt-1 text-xs text-slate-500">{t('warn.priceNote')}</p>
          </div>
        )}
        <Field label={t('po.note')}>
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function OrderModal({ id, meta, onClose }: { id: string; meta: Meta; onClose: () => void }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const q = useApi<OrderDetail>(`${p.base}/resources/orders/${id}`);
  const [receiving, setReceiving] = useState(false);
  const cancel = useModAction('resources', () => api.patch(`${p.base}/resources/orders/${id}`, { status: 'cancelled' }), { invalidate: [`${p.base}/resources`] });
  const canEdit = p.can('resources', 'edit');
  const o = q.data;
  const pkgCode = (pid: string | null) => meta.packages.find((x) => x.id === pid)?.code ?? '—';
  return (
    <Modal open wide onClose={onClose} title={o ? `${o.no} · ${o.supplier}` : '…'}>
      {q.isLoading || !o ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <StatusBadge status={o.status} />
            <span>{t('po.orderDate')}: {fmtDate(o.orderDate)}</span>
            {o.expectedDate && <span>· {t('po.expectedDate')}: {fmtDate(o.expectedDate)}</span>}
            {o.currency !== meta.currency && <Badge tone="purple">{o.currency} · {fmtNum(o.fxRate, 4)} ֏</Badge>}
          </div>
          {o.note && <p className="text-sm italic text-slate-500">{o.note}</p>}
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('po.material')}</th>
                  <th>{t('po.package')}</th>
                  <th className="num">{t('po.ordered')}</th>
                  <th className="num">{t('po.received')}</th>
                  <th className="num">{t('po.invoiced')}</th>
                  <th className="num">{t('po.unitPrice')}</th>
                  <th className="num">{t('po.basePrice')}</th>
                  <th className="num">{t('po.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {o.lines.map((l) => {
                  const warn = o.warnings.find((w) => w.poLineId === l.id);
                  return (
                    <tr key={l.id}>
                      <td>{l.materialName} <span className="text-xs text-slate-400">{t(`common:units.${l.unit}`, { defaultValue: l.unit })}</span></td>
                      <td className="text-slate-500">{pkgCode(l.packageId)}</td>
                      <td className="num">{fmtNum(l.qty)}</td>
                      <td className={cx('num', l.receivedQty < l.qty && 'text-amber-700')}>{fmtNum(l.receivedQty)}</td>
                      <td className={cx('num', l.invoicedQty > l.receivedQty && 'font-semibold text-rose-600')}>{fmtNum(l.invoicedQty)}</td>
                      <td className={cx('num', warn && 'text-rose-600')}>
                        <Money value={l.unitPrice} currency={o.currency} />
                        {warn && <div className="text-[11px]">+{fmtNum(warn.pct ?? 0, 1)}%</div>}
                      </td>
                      <td className="num text-slate-500"><Money value={l.basePrice} currency={meta.currency} /></td>
                      <td className="num"><Money value={l.amount} currency={o.currency} /></td>
                    </tr>
                  );
                })}
                <tr className="group-row">
                  <td colSpan={7}>{t('po.total')}</td>
                  <td className="num"><Money value={o.total} currency={o.currency} /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <WarningList warnings={o.warnings} meta={meta} />
          {canEdit && !['received', 'cancelled'].includes(o.status) && (
            <div className="flex flex-wrap gap-2">
              <Button icon={<Truck className="size-4" />} onClick={() => setReceiving(true)}>{t('po.receive')}</Button>
              {o.receipts.length === 0 && <Button variant="ghost" loading={cancel.isPending} onClick={() => cancel.mutate()}>{t('po.cancel')}</Button>}
            </div>
          )}
          {receiving && <ReceiveForm order={o} meta={meta} onDone={() => setReceiving(false)} />}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase text-slate-500">{t('po.receipts')}</h4>
              {o.receipts.length === 0 ? <div className="text-sm text-slate-400">—</div> : (
                <div className="tbl-wrap">
                <table className="tbl">
                  <tbody>
                    {o.receipts.map((r) => (
                      <tr key={r.id}>
                        <td>{fmtDate(r.date)}</td>
                        <td>{o.lines.find((l) => l.id === r.poLineId)?.materialName}</td>
                        <td className="num">{fmtNum(r.qty)}</td>
                        <td className="text-slate-500">{r.warehouseName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
            </div>
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase text-slate-500">{t('po.invoices')}</h4>
              {o.invoices.length === 0 ? <div className="text-sm text-slate-400">—</div> : (
                <div className="tbl-wrap">
                <table className="tbl">
                  <tbody>
                    {o.invoices.map((i) => (
                      <tr key={i.id}>
                        <td>{i.no}</td>
                        <td>{fmtDate(i.date)}</td>
                        <td className="num"><Money value={i.amount} currency={o.currency} /></td>
                        <td><StatusBadge status={i.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function ReceiveForm({ order, meta, onDone }: { order: OrderDetail; meta: Meta; onDone: () => void }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const [date, setDate] = useState(meta.dataDate);
  const [warehouseId, setWarehouseId] = useState(order.warehouseId ?? meta.warehouses[0]?.id ?? '');
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(order.lines.map((l) => [l.id, String(Math.max(0, Math.round((l.qty - l.receivedQty) * 100) / 100))])));
  const receive = useModAction(
    'resources',
    () => api.post<{ warnings: Warning[] }>(`${p.base}/resources/orders/${order.id}/receive`, { warehouseId, date, lines: order.lines.filter((l) => Number(qty[l.id]) > 0).map((l) => ({ poLineId: l.id, qty: Number(qty[l.id]) })) }),
    { invalidate: [`${p.base}/resources`], success: t('po.received_ok'), onSuccess: onDone },
  );
  return (
    <div className="rounded-lg p-3 ring-1 ring-brand-200">
      <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><PackagePlus className="size-4" /> {t('po.receiveTitle')}</h4>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field label={t('po.warehouse')}>
          <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={meta.warehouses.map((w) => ({ value: w.id, label: w.name }))} />
        </Field>
        <Field label={t('common:common.date')}>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <div className="mt-2 space-y-1.5">
        {order.lines.map((l) => (
          <div key={l.id} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{l.materialName}</span>
            <span className="text-xs text-slate-400">{fmtNum(l.receivedQty)} / {fmtNum(l.qty)}</span>
            <Input className="!w-28" type="number" step="any" min="0" value={qty[l.id] ?? ''} onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common:actions.cancel')}</Button>
        <Button loading={receive.isPending} disabled={!warehouseId || !Object.values(qty).some((v) => Number(v) > 0)} onClick={() => receive.mutate()}>
          {t('po.receive')}
        </Button>
      </div>
    </div>
  );
}
