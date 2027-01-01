/** Variance explanations (Վ-10): deviations above the threshold need a cause and a corrective action. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info, Plus, Trash2 } from 'lucide-react';
import type { Traffic } from '@exact/shared';
import { Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Select, Textarea, TrafficBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtMonth, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { tf } from './tf';
import { withErrors } from '@/modules/registers/common';

interface Variance {
  id: string;
  period: string;
  metric: 'cost' | 'schedule';
  deviationPct: number;
  cause: string;
  action: string;
  createdByName: string | null;
}

/** Վ-14 colours: up to 5% green, 5–10% yellow, above — red (the project threshold replaces 10%). */
const trafficOf = (pct: number, threshold: number): Traffic => (Math.abs(pct) <= 5 ? 'green' : Math.abs(pct) <= threshold ? 'yellow' : 'red');

export function VariancesTab() {
  const p = useProject();
  const { t } = useTranslation('governance');
  const path = `${p.base}/governance/variances`;
  const q = useApi<{ thresholdPct: number; items: Variance[] }>(path);
  const [open, setOpen] = useState(false);
  const del = useAction(withErrors(tf(t), (id: string) => api.del(`${path}/${id}`)), { invalidate: [path] });
  const canEdit = p.can('governance', 'edit');
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const { thresholdPct, items } = q.data;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 size-3.5 shrink-0" />{t('var.threshold', { pct: thresholdPct })}</p>
        {canEdit && <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>{t('var.add')}</Button>}
      </div>
      <Card bodyClassName="p-0">
        {items.length === 0 ? (
          <Empty>{t('var.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('var.period')}</th>
                  <th>{t('var.metric')}</th>
                  <th className="num">{t('var.deviation')}</th>
                  <th>{t('var.cause')}</th>
                  <th>{t('var.action')}</th>
                  <th>{t('var.author')}</th>
                  {canEdit && <th />}
                </tr>
              </thead>
              <tbody>
                {items.map((v) => (
                  <tr key={v.id}>
                    <td className="whitespace-nowrap">{fmtMonth(v.period)}</td>
                    <td>{t(`var.metrics.${v.metric}`)}</td>
                    <td className="num"><TrafficBadge traffic={trafficOf(Number(v.deviationPct), thresholdPct)}>{Number(v.deviationPct) > 0 ? '+' : ''}{fmtNum(Number(v.deviationPct), 1)}%</TrafficBadge></td>
                    <td className="min-w-48 whitespace-pre-wrap">{v.cause}</td>
                    <td className="min-w-48 whitespace-pre-wrap">{v.action}</td>
                    <td className="whitespace-nowrap text-slate-500">{v.createdByName ?? '—'}</td>
                    {canEdit && (
                      <td className="text-right">
                        <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => confirm(t('var.confirmDelete')) && del.mutate(v.id)} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {open && <VarianceModal onClose={() => setOpen(false)} />}
    </>
  );
}

function VarianceModal({ onClose }: { onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('governance');
  const tc = useTranslation().t;
  const [f, setF] = useState({ period: p.dataDate.slice(0, 7), metric: 'schedule', deviationPct: '', cause: '', action: '' });
  const save = useAction(withErrors(tf(t), () => api.post(`${p.base}/governance/variances`, { ...f, deviationPct: Number(f.deviationPct) })), {
    invalidate: [`${p.base}/governance/variances`],
    success: tc('common.saved'),
    onSuccess: onClose,
  });
  const ok = f.period && f.deviationPct !== '' && f.cause.trim().length >= 3 && f.action.trim().length >= 3;
  return (
    <Modal
      open
      onClose={onClose}
      title={t('var.add')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button disabled={!ok} loading={save.isPending} onClick={() => save.mutate()}>{tc('actions.save')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label={t('var.period')}><Input type="month" value={f.period} onChange={(e) => setF({ ...f, period: e.target.value })} /></Field>
          <Field label={t('var.metric')}>
            <Select value={f.metric} onChange={(e) => setF({ ...f, metric: e.target.value })} options={(['cost', 'schedule'] as const).map((m) => ({ value: m, label: t(`var.metrics.${m}`) }))} />
          </Field>
          <Field label={t('var.deviation')}><Input type="number" step="0.1" inputMode="decimal" value={f.deviationPct} onChange={(e) => setF({ ...f, deviationPct: e.target.value })} /></Field>
        </div>
        <Field label={t('var.cause')}><Textarea value={f.cause} onChange={(e) => setF({ ...f, cause: e.target.value })} /></Field>
        <Field label={t('var.action')}><Textarea value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
