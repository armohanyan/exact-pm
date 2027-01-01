/** Ռ-3 … Ռ-6, Ռ-8: warehouses, stock balance, issues to work packages with approval, norm write-off. */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Check, Info, Minus, Plus, Warehouse as WarehouseIcon, Wand2, X } from 'lucide-react';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Money, Select, StatusBadge, Tabs, Textarea, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { WarningList } from './PurchasingTab';
import type { Meta, MoveRow, StockRow, Warning } from './types';
import { useModAction } from '@/lib/hooks';

export function WarehouseTab({ meta }: { meta: Meta }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const R = `${p.base}/resources`;
  const [wh, setWh] = useState('');
  const [view, setView] = useState<'stock' | 'issues' | 'moves'>('stock');
  const [issueOpen, setIssueOpen] = useState(false);
  const [woOpen, setWoOpen] = useState(false);
  const [whOpen, setWhOpen] = useState(false);
  const stock = useApi<{ rows: StockRow[]; totalValue: number | null }>(`${R}/stock${wh ? `?warehouseId=${wh}` : ''}`);
  const moves = useApi<MoveRow[]>(`${R}/moves${wh ? `?warehouseId=${wh}` : ''}`);
  const canEdit = p.can('resources', 'edit');
  const pending = (moves.data ?? []).filter((m) => m.type === 'out' && m.status === 'pending');
  const whName = (id: string) => meta.warehouses.find((w) => w.id === id)?.name ?? '';
  const cur = meta.currency;
  const unit = (u: string) => t(`common:units.${u}`, { defaultValue: u });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select className="w-auto" value={wh} onChange={(e) => setWh(e.target.value)} placeholder={t('wh.all')} options={meta.warehouses.map((w) => ({ value: w.id, label: w.name }))} />
        {canEdit && (
          <>
            <Button size="sm" icon={<Minus className="size-4" />} onClick={() => setIssueOpen(true)}>{t('wh.newIssue')}</Button>
            <Button size="sm" variant="secondary" icon={<Wand2 className="size-4" />} onClick={() => setWoOpen(true)}>{t('wh.writeOff')}</Button>
            <Button size="sm" variant="ghost" icon={<WarehouseIcon className="size-4" />} onClick={() => setWhOpen(true)}>{t('wh.add')}</Button>
          </>
        )}
        {stock.data && stock.data.totalValue !== null && (
          <span className="ml-auto text-sm text-slate-600">
            {t('wh.totalValue')}: <Money className="font-semibold" value={stock.data.totalValue} currency={cur} />
          </span>
        )}
      </div>
      {meta.autoWriteOff && (
        <p className="flex items-center gap-1.5 rounded-lg bg-brand-50 p-2 text-xs text-brand-800"><Info className="size-4" /> {t('wh.autoMode')}</p>
      )}

      {pending.length > 0 && (
        <Card title={<span className="flex items-center gap-2">{t('wh.pendingIssues')} <Badge tone="yellow">{pending.length}</Badge></span>} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="tbl">
              <tbody>
                {pending.map((m) => (
                  <PendingRow key={m.id} m={m} canApprove={meta.canApproveIssue} />
                ))}
              </tbody>
            </table>
          </div>
          {!meta.canApproveIssue && <p className="px-4 py-2 text-xs text-slate-400">{t('wh.noApproval')}</p>}
        </Card>
      )}

      <Tabs
        value={view}
        onChange={setView}
        tabs={[
          { value: 'stock', label: t('wh.stock') },
          { value: 'issues', label: t('wh.issues') },
          { value: 'moves', label: t('wh.moves') },
        ]}
      />
      {view === 'stock' &&
        (stock.isLoading ? (
          <Loading />
        ) : stock.error ? (
          <ErrorBox error={stock.error} />
        ) : (
          <Card bodyClassName="p-0">
            {!stock.data?.rows.length ? (
              <Empty />
            ) : (
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t('wh.material')}</th>
                      {!wh && <th>{t('wh.warehouse')}</th>}
                      <th className="num">{t('wh.inQty')}</th>
                      <th className="num">{t('wh.outQty')}</th>
                      <th className="num">{t('wh.balance')}</th>
                      <th className="num">{t('wh.reserved')}</th>
                      <th className="num">{t('wh.available')}</th>
                      <th className="num">{t('wh.avgPrice')}</th>
                      <th className="num">{t('wh.value')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stock.data.rows.map((s) => (
                      <tr key={`${s.warehouseId}${s.materialId}`}>
                        <td>
                          {s.materialName} <span className="text-xs text-slate-400">{unit(s.unit)}</span>
                        </td>
                        {!wh && <td className="text-slate-500">{whName(s.warehouseId)}</td>}
                        <td className="num">{fmtNum(s.inQty)}</td>
                        <td className="num">{fmtNum(s.outQty)}</td>
                        <td className="num font-semibold">{fmtNum(s.balance)}</td>
                        <td className="num text-amber-700">{s.pendingOut ? fmtNum(s.pendingOut) : ''}</td>
                        <td className={cx('num', s.available <= 0 && 'text-rose-600')}>{fmtNum(s.available)}</td>
                        <td className={cx('num', s.avgPrice != null && s.basePrice != null && s.avgPrice > s.basePrice && 'text-rose-600')}><Money value={s.avgPrice} currency={cur} /></td>
                        <td className="num"><Money value={s.value} currency={cur} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        ))}
      {view !== 'stock' && (moves.isLoading ? <Loading /> : <MovesTable rows={(moves.data ?? []).filter((m) => view === 'moves' || m.type === 'out')} />)}

      {issueOpen && <IssueModal meta={meta} defaultWh={wh} stock={stock.data?.rows ?? []} onClose={() => setIssueOpen(false)} />}
      {woOpen && <WriteOffModal meta={meta} onClose={() => setWoOpen(false)} />}
      {whOpen && <WarehouseModal meta={meta} onClose={() => setWhOpen(false)} />}
    </div>
  );
}

function PendingRow({ m, canApprove }: { m: MoveRow; canApprove: boolean }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const inv = { invalidate: [`${p.base}/resources`] };
  const approve = useModAction('resources', () => api.post(`${p.base}/resources/issues/${m.id}/approve`), { ...inv, success: t('wh.approved') });
  const reject = useModAction('resources', () => api.post(`${p.base}/resources/issues/${m.id}/reject`, {}), { ...inv, success: t('wh.rejected') });
  return (
    <tr>
      <td className="whitespace-nowrap">{fmtDate(m.date)}</td>
      <td>
        <div className="font-medium">{m.materialName}</div>
        <div className="text-xs text-slate-400">{m.warehouseName}</div>
      </td>
      <td className="num font-semibold">{fmtNum(m.qty)} {t(`common:units.${m.unit}`, { defaultValue: m.unit })}</td>
      <td>
        <div>{m.packageCode} {m.packageName}</div>
        {m.boqCode && <div className="text-xs text-slate-400">{m.boqCode} {m.boqName}</div>}
      </td>
      <td className="text-xs text-slate-500">{m.createdByName}{m.note ? ` · ${m.note}` : ''}</td>
      <td className="whitespace-nowrap text-right">
        {canApprove && (
          <>
            <Button size="sm" variant="success" icon={<Check className="size-4" />} loading={approve.isPending} onClick={() => approve.mutate()}>{t('common:actions.approve')}</Button>{' '}
            <Button size="sm" variant="ghost" icon={<X className="size-4" />} loading={reject.isPending} onClick={() => reject.mutate()}>{t('common:actions.reject')}</Button>
          </>
        )}
      </td>
    </tr>
  );
}

function MovesTable({ rows }: { rows: MoveRow[] }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  if (!rows.length) return <Card><Empty /></Card>;
  return (
    <Card bodyClassName="p-0">
      <div className="max-h-[65vh] overflow-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>{t('common:common.date')}</th>
              <th>{t('common:common.type')}</th>
              <th>{t('wh.material')}</th>
              <th className="num">{t('common:common.qty')}</th>
              <th>{t('po.package')}</th>
              <th>{t('wh.warehouse')}</th>
              <th className="num">{t('wh.value')}</th>
              <th>{t('common:common.status')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className={cx(m.status === 'rejected' && 'text-slate-400 line-through')}>
                <td className="whitespace-nowrap">{fmtDate(m.date)}</td>
                <td>
                  <Badge tone={m.type === 'in' ? 'green' : m.type === 'out' ? 'blue' : 'slate'}>{t(`wh.type.${m.type}`)}</Badge>
                  {m.auto && <Badge tone="purple" className="ml-1">{t('wh.auto')}</Badge>}
                </td>
                <td>{m.materialName}</td>
                <td className="num">{m.type === 'out' ? '−' : '+'}{fmtNum(m.qty)} {t(`common:units.${m.unit}`, { defaultValue: m.unit })}</td>
                <td className="text-slate-600">
                  {m.packageCode ?? '—'}
                  {m.boqCode && <span className="text-xs text-slate-400"> · {m.boqCode}</span>}
                </td>
                <td className="text-slate-500">{m.warehouseName}</td>
                <td className="num"><Money value={m.value} currency={p.project.currency} /></td>
                <td><StatusBadge status={m.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function IssueModal({ meta, defaultWh, stock, onClose }: { meta: Meta; defaultWh: string; stock: StockRow[]; onClose: () => void }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const [warehouseId, setWarehouseId] = useState(defaultWh || meta.warehouses[0]?.id || '');
  const [materialId, setMaterialId] = useState('');
  const [qty, setQty] = useState('');
  const [packageId, setPackageId] = useState('');
  const [boqItemId, setBoqItemId] = useState('');
  const [date, setDate] = useState(meta.dataDate);
  const [note, setNote] = useState('');
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const all = useApi<{ rows: StockRow[] }>(`${p.base}/resources/stock`);
  const rows = all.data?.rows ?? stock;
  const inWh = rows.filter((s) => s.warehouseId === warehouseId && s.balance > 0);
  const bal = rows.find((s) => s.warehouseId === warehouseId && s.materialId === materialId);
  const items = useMemo(() => meta.items.filter((i) => i.packageId === packageId), [meta.items, packageId]);
  const create = useModAction(
    'resources',
    () => api.post<{ warnings: Warning[] }>(`${p.base}/resources/issues`, { warehouseId, materialId, qty: Number(qty), packageId, boqItemId: boqItemId || null, date, note: note || null }),
    {
      invalidate: [`${p.base}/resources`],
      onSuccess: (r) => {
        toast.success(t('wh.created'));
        if (r.warnings.length) setWarnings(r.warnings);
        else onClose();
      },
    },
  );
  const valid = warehouseId && materialId && Number(qty) > 0 && packageId && date;
  return (
    <Modal
      open
      onClose={onClose}
      title={t('wh.issueTitle')}
      footer={
        warnings.length ? (
          <Button onClick={onClose}>{t('common:actions.close')}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
            <Button disabled={!valid} loading={create.isPending} onClick={() => create.mutate()}>{t('common:actions.save')}</Button>
          </>
        )
      }
    >
      {warnings.length ? (
        <WarningList warnings={warnings} />
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">{t('wh.issueHint')}</p>
          <Field label={t('wh.warehouse')}>
            <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={meta.warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          </Field>
          <Field label={t('wh.material')} hint={bal ? t('wh.availableHint', { qty: fmtNum(bal.available), unit: t(`common:units.${bal.unit}`, { defaultValue: bal.unit }) }) : undefined}>
            <Select value={materialId} onChange={(e) => setMaterialId(e.target.value)} placeholder={t('common:common.select')} options={inWh.map((s) => ({ value: s.materialId, label: `${s.materialName} (${fmtNum(s.available)})` }))} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('common:common.qty')} error={bal && Number(qty) > bal.available ? t('errors.insufficient_stock', { available: fmtNum(bal.available), requested: qty }) : undefined}>
              <Input type="number" step="any" min="0" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
            </Field>
            <Field label={t('common:common.date')}>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
          <Field label={`${t('po.package')} *`}>
            <Select value={packageId} onChange={(e) => { setPackageId(e.target.value); setBoqItemId(''); }} placeholder={t('common:common.select')} options={meta.packages.filter((x) => x.active).map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }))} />
          </Field>
          <Field label={t('wh.boqLine')}>
            <Select value={boqItemId} disabled={!packageId} onChange={(e) => setBoqItemId(e.target.value)} placeholder="—" options={items.map((i) => ({ value: i.id, label: `${i.code} ${i.name}` }))} />
          </Field>
          <Field label={t('common:common.note')}>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  );
}

function WriteOffModal({ meta, onClose }: { meta: Meta; onClose: () => void }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const [boqItemId, setBoqItemId] = useState('');
  const [date, setDate] = useState(meta.dataDate);
  const [warehouseId, setWarehouseId] = useState('');
  const own = new Set(meta.packages.filter((x) => x.active).map((x) => x.id));
  const run = useModAction(
    'resources',
    () => api.post<{ created: number; shortfalls: { materialId: string; qty: number }[] }>(`${p.base}/resources/write-off`, { boqItemId, date, warehouseId: warehouseId || null }),
    {
      invalidate: [`${p.base}/resources`],
      onSuccess: (r) => {
        toast.success(t('wh.writeOffDone', { count: r.created }));
        if (r.shortfalls.length) toast.warning(t('wh.shortfall', { list: r.shortfalls.map((s) => `${meta.materials.find((m) => m.id === s.materialId)?.name ?? ''} ${fmtNum(s.qty)}`).join(', ') }));
        onClose();
      },
    },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={t('wh.writeOff')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button disabled={!boqItemId} loading={run.isPending} onClick={() => run.mutate()}>{t('wh.writeOff')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-slate-500">{t('wh.writeOffHint')}</p>
        <Field label={t('wh.boqLine')}>
          <Select value={boqItemId} onChange={(e) => setBoqItemId(e.target.value)} placeholder={t('common:common.select')} options={meta.items.filter((i) => i.rateId && own.has(i.packageId)).map((i) => ({ value: i.id, label: `${i.code} ${i.name}` }))} />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('common:common.date')}>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={t('wh.warehouse')}>
            <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} placeholder={t('wh.all')} options={meta.warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function WarehouseModal({ meta, onClose }: { meta: Meta; onClose: () => void }) {
  const { t } = useTranslation('resources');
  const p = useProject();
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const save = useModAction('resources', () => api.post(`${p.base}/resources/warehouses`, { name, location: location || null }), { invalidate: [`${p.base}/resources`], onSuccess: onClose });
  const locked = !meta.multiWarehouse && meta.warehouses.length >= 1;
  return (
    <Modal
      open
      onClose={onClose}
      title={t('wh.add')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button disabled={!name.trim() || locked} icon={<Plus className="size-4" />} loading={save.isPending} onClick={() => save.mutate()}>{t('common:actions.add')}</Button>
        </>
      }
    >
      {locked ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{t('wh.oneOnly')} · {t('common:plan.upgrade')}</p>
      ) : (
        <div className="space-y-3">
          <Field label={t('wh.name')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t('wh.location')}>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  );
}
