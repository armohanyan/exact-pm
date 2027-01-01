import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, Trash2 } from 'lucide-react';
import { evalQtyFormula } from '@exact/shared';
import { Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtMoney, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { NumInput, unitOptions } from '@/modules/finance/shared';
import type { BoqItem, RateOption, ScopeData } from './types';

/** Create / edit a BOQ line (Ծ-3, Ծ-7, Ծ-8, Ֆ-2, Ֆ-5). */
export function ItemModal({ data, item, onClose, defaultPackageId }: { data: ScopeData; item: BoqItem | null; onClose: () => void; defaultPackageId?: string }) {
  const { t } = useTranslation('scope');
  const p = useProject();
  const rates = useApi<RateOption[]>(`${p.base}/scope/rates`);
  const locked = item?.status === 'approved';
  const [f, setF] = useState({
    packageId: item?.packageId ?? defaultPackageId ?? data.packages[0]?.id ?? '',
    code: item?.code ?? '',
    name: item?.name ?? '',
    unit: item?.unit ?? 'm3',
    qty: item?.qty ?? 0,
    qtyFormula: item?.qtyFormula ?? '',
    floor: item?.floor ?? '',
    location: item?.location ?? '',
    rateId: item?.rateId ?? '',
    contractUnitPrice: item?.contractUnitPrice ?? null,
    costLabor: item?.costLabor ?? null,
    costMaterial: item?.costMaterial ?? null,
    costMachine: item?.costMachine ?? null,
    note: item?.note ?? '',
  });
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const formulaVal = useMemo(() => (f.qtyFormula.trim() ? evalQtyFormula(f.qtyFormula) : null), [f.qtyFormula]);
  const rate = rates.data?.find((r) => r.id === f.rateId);
  const inv = [`${p.base}/scope`, `${p.base}/finance`, `${p.base}/schedule`];
  const save = useAction(
    () => {
      const body: Record<string, unknown> = {
        packageId: f.packageId,
        code: f.code,
        name: f.name,
        unit: f.unit,
        floor: f.floor || null,
        location: f.location || null,
        note: f.note || null,
      };
      if (!locked) {
        body.qtyFormula = f.qtyFormula.trim() || null;
        if (!f.qtyFormula.trim()) body.qty = f.qty ?? 0;
        body.rateId = f.rateId || null;
        if (!f.rateId) {
          if (p.access.prices.contract) body.contractUnitPrice = f.contractUnitPrice;
          if (p.access.prices.cost) Object.assign(body, { costLabor: f.costLabor, costMaterial: f.costMaterial, costMachine: f.costMachine });
        }
      }
      return item ? api.patch(`${p.base}/scope/items/${item.id}`, body) : api.post(`${p.base}/scope/items`, body);
    },
    { invalidate: inv, success: item ? t('common.saved') : t('item.created'), onSuccess: onClose },
  );
  const del = useAction(() => api.del(`${p.base}/scope/items/${item!.id}`), { invalidate: inv, onSuccess: onClose });
  const pkgOptions = data.packages.map((x) => ({ value: x.id, label: `${x.code} · ${x.name}` }));
  const rateOptions = (rates.data ?? []).filter((r) => r.unit === f.unit || r.id === f.rateId).map((r) => ({ value: r.id, label: `${r.code} · ${r.name}${r.projectId ? ' ★' : ''}${r.incomplete ? ' ⚠' : ''}` }));
  const cur = p.project.currency;
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={item ? `${t('item.editTitle')} — ${item.code}` : t('item.newTitle')}
      footer={
        <>
          {item && item.status === 'draft' && (
            <Button variant="ghost" className="mr-auto text-rose-600" icon={<Trash2 className="size-4" />} onClick={() => confirm(t('item.deleteConfirm')) && del.mutate()} loading={del.isPending}>
              {t('actions.delete')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.packageId || !f.code || !f.name || (!!f.qtyFormula.trim() && formulaVal == null)}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      {locked && (
        <div className="mb-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-200">
          <Lock className="mt-0.5 size-4 shrink-0" /> {t('item.approvedLocked')}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
        <Field label={t('item.package')} className="sm:col-span-6">
          <Select value={f.packageId} onChange={(e) => set('packageId', e.target.value)} options={pkgOptions} />
        </Field>
        <Field label={t('cols.code')} className="sm:col-span-2">
          <Input value={f.code} onChange={(e) => set('code', e.target.value)} placeholder="03.001" />
        </Field>
        <Field label={t('cols.name')} className="sm:col-span-4">
          <Input value={f.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label={t('cols.unit')} className="sm:col-span-2">
          <Select value={f.unit} onChange={(e) => set('unit', e.target.value)} options={unitOptions(t)} disabled={locked} />
        </Field>
        <Field label={t('item.formula')} className="sm:col-span-2" error={f.qtyFormula.trim() && formulaVal == null ? t('item.formulaBad') : undefined} hint={formulaVal != null ? t('item.formulaResult', { v: fmtNum(formulaVal, 4) }) : undefined}>
          <Input value={f.qtyFormula} onChange={(e) => set('qtyFormula', e.target.value)} placeholder="217×1.1" disabled={locked} />
        </Field>
        <Field label={t('cols.qty')} className="sm:col-span-2">
          <NumInput value={formulaVal ?? f.qty} onChange={(v) => set('qty', v ?? 0)} disabled={locked || formulaVal != null} />
        </Field>
        <Field label={t('cols.floor')} className="sm:col-span-2">
          <Input value={f.floor} onChange={(e) => set('floor', e.target.value)} placeholder="1–6" />
        </Field>
        <Field label={t('cols.location')} className="sm:col-span-4">
          <Input value={f.location} onChange={(e) => set('location', e.target.value)} />
        </Field>
        <Field label={t('item.rate')} className="sm:col-span-6" hint={t('item.frozen')}>
          <Select value={f.rateId} onChange={(e) => set('rateId', e.target.value)} options={rateOptions} placeholder={t('item.noRate')} disabled={locked} />
        </Field>
        {rate && (
          <div className="rounded-lg bg-slate-50 p-2 text-xs text-slate-600 sm:col-span-6">
            {t('item.ratePrices', {
              c: rate.contractPrice != null ? fmtMoney(rate.contractPrice, cur) : '•••',
              k: rate.costLabor != null ? fmtMoney((rate.costLabor ?? 0) + (rate.costMaterial ?? 0) + (rate.costMachine ?? 0), cur) : '•••',
            })}
          </div>
        )}
        {!f.rateId && !locked && (p.access.prices.contract || p.access.prices.cost) && (
          <>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400 sm:col-span-6">{t('item.manual')}</div>
            {p.access.prices.contract && (
              <Field label={t('item.contractPrice')} className="sm:col-span-6">
                <NumInput value={f.contractUnitPrice} onChange={(v) => set('contractUnitPrice', v)} />
              </Field>
            )}
            {p.access.prices.cost && (
              <>
                <Field label={t('item.costLabor')} className="sm:col-span-2">
                  <NumInput value={f.costLabor} onChange={(v) => set('costLabor', v)} />
                </Field>
                <Field label={t('item.costMaterial')} className="sm:col-span-2">
                  <NumInput value={f.costMaterial} onChange={(v) => set('costMaterial', v)} />
                </Field>
                <Field label={t('item.costMachine')} className="sm:col-span-2">
                  <NumInput value={f.costMachine} onChange={(v) => set('costMachine', v)} />
                </Field>
              </>
            )}
          </>
        )}
        <Field label={t('common.note')} className="sm:col-span-6">
          <Textarea rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
