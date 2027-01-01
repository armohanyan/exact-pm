import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CASH_SOURCES, type CashFlowRow } from '@exact/shared';
import { Badge, Button, Card, Checkbox, Empty, ErrorBox, Field, Input, Loading, Modal, Select, Textarea, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, fmtMoney, fmtMonth, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { currencyOptions, NumInput, useFxRate } from './shared';

interface CashflowData {
  mode: 'developer' | 'contractor';
  currency: string;
  from: string;
  to: string;
  paymentDelayDays: number;
  retentionPct: number;
  rows: CashFlowRow[];
  sources: { month: string; source: string; direction: 'in' | 'out'; planned: boolean; amount: number }[];
  ownerOrg: boolean;
}
interface CashEntry {
  id: string;
  date: string;
  direction: 'in' | 'out';
  source: string;
  amount: number;
  currency: string;
  fxRate: number;
  planned: boolean;
  note: string | null;
  amountBase: number;
}

const C = { pIn: '#a7f3d0', aIn: '#059669', pOut: '#fecdd3', aOut: '#e11d48', pCum: '#3b66f5', aCum: '#0f172a' };

/** Cash flow (Ֆ-19, Ֆ-24, Ֆ-25, Կղ-8): planned vs actual in/out per month and the cumulative balance. */
export function CashflowTab() {
  const { t } = useTranslation('finance');
  const p = useProject();
  const q = useApi<CashflowData>(`${p.base}/finance/cashflow`);
  const [activeOnly, setActiveOnly] = useState(true);
  const cur = p.project.currency;
  const chart = useMemo(
    () =>
      (q.data?.rows ?? []).map((r) => ({
        month: fmtMonth(r.month),
        plannedIn: r.plannedIn,
        actualIn: r.actualIn,
        plannedOut: -r.plannedOut,
        actualOut: -r.actualOut,
        plannedCum: r.plannedCum,
        actualCum: r.month <= p.dataDate.slice(0, 7) ? r.actualCum : null,
      })),
    [q.data, p.dataDate],
  );
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const d = q.data;
  const rows = activeOnly ? d.rows.filter((r) => r.plannedIn || r.plannedOut || r.actualIn || r.actualOut) : d.rows;
  const compact = (v: number) => fmtMoney(v, cur, { compact: true });
  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-brand-50 p-3 text-sm text-brand-900 ring-1 ring-brand-100">
        {t(`cashflow.mode.${d.mode}`)}
        <div className="mt-1 text-xs text-brand-700">{t('cashflow.params', { d: d.paymentDelayDays, r: d.retentionPct })}</div>
      </div>
      <Card title={t('cashflow.chart')}>
        <div className="h-80 w-full">
          <ResponsiveContainer>
            <ComposedChart data={chart} stackOffset="sign" margin={{ left: 8, right: 8, top: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis tickFormatter={(v: number) => fmtNum(v / 1e6, 0)} tick={{ fontSize: 11 }} width={56} label={{ value: `M ${cur}`, angle: -90, position: 'insideLeft', fontSize: 11 }} />
              <Tooltip formatter={(v) => (typeof v === 'number' ? fmtMoney(Math.abs(v), cur) : String(v))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <ReferenceLine y={0} stroke="#94a3b8" />
              <Bar isAnimationActive={false} dataKey="plannedIn" name={t('cashflow.plannedIn')} fill={C.pIn} />
              <Bar isAnimationActive={false} dataKey="actualIn" name={t('cashflow.actualIn')} fill={C.aIn} />
              <Bar isAnimationActive={false} dataKey="plannedOut" name={t('cashflow.plannedOut')} fill={C.pOut} />
              <Bar isAnimationActive={false} dataKey="actualOut" name={t('cashflow.actualOut')} fill={C.aOut} />
              <Line isAnimationActive={false} type="monotone" dataKey="plannedCum" name={t('cashflow.plannedCum')} stroke={C.pCum} strokeDasharray="5 4" dot={false} strokeWidth={2} />
              <Line isAnimationActive={false} type="monotone" dataKey="actualCum" name={t('cashflow.actualCum')} stroke={C.aCum} dot={false} strokeWidth={2} connectNulls={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title={t('cashflow.table')} bodyClassName="p-0" actions={<Checkbox label={t('cashflow.onlyActive')} checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} />}>
        <div className="max-h-[60vh] overflow-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('cashflow.month')}</th>
                <th className="num">{t('cashflow.plannedIn')}</th>
                <th className="num">{t('cashflow.plannedOut')}</th>
                <th className="num">{t('cashflow.plannedNet')}</th>
                <th className="num">{t('cashflow.plannedCum')}</th>
                <th className="num">{t('cashflow.actualIn')}</th>
                <th className="num">{t('cashflow.actualOut')}</th>
                <th className="num">{t('cashflow.actualNet')}</th>
                <th className="num">{t('cashflow.actualCum')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.month} className={cx(r.month === p.dataDate.slice(0, 7) && 'bg-amber-50/60')}>
                  <td className="whitespace-nowrap">{fmtMonth(r.month)}</td>
                  <td className="num">{compact(r.plannedIn)}</td>
                  <td className="num">{compact(r.plannedOut)}</td>
                  <td className={cx('num', r.plannedNet < 0 && 'text-rose-600')}>{compact(r.plannedNet)}</td>
                  <td className={cx('num font-medium', r.plannedCum < 0 && 'text-rose-600')}>{compact(r.plannedCum)}</td>
                  <td className="num">{compact(r.actualIn)}</td>
                  <td className="num">{compact(r.actualOut)}</td>
                  <td className={cx('num', r.actualNet < 0 && 'text-rose-600')}>{compact(r.actualNet)}</td>
                  <td className={cx('num font-medium', r.actualCum < 0 && 'text-rose-600')}>{compact(r.actualCum)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <BySource d={d} />
      {d.ownerOrg && <CashEntries />}
    </div>
  );
}

function BySource({ d }: { d: CashflowData }) {
  const { t } = useTranslation('finance');
  const p = useProject();
  const agg = new Map<string, { source: string; direction: string; amount: number }>();
  for (const s of d.sources.filter((x) => !x.planned)) {
    const k = `${s.direction}:${s.source}`;
    const cur = agg.get(k) ?? { source: s.source, direction: s.direction, amount: 0 };
    cur.amount += s.amount;
    agg.set(k, cur);
  }
  const list = [...agg.values()].sort((a, b) => (a.direction === b.direction ? b.amount - a.amount : a.direction === 'in' ? -1 : 1));
  if (!list.length) return null;
  return (
    <Card title={t('cashflow.bySource')}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((s) => (
          <div key={`${s.direction}${s.source}`} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <span>
              <Badge tone={s.direction === 'in' ? 'green' : 'red'}>{t(`dir.${s.direction}`)}</Badge> {t(`cashflow.sources.${s.source}`, { defaultValue: s.source })}
            </span>
            <span className="font-medium tabular-nums">{fmtMoney(s.amount, p.project.currency, { compact: true })}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Ֆ-25: loans, sales, equity and other inflows/outflows — planned or actual, any currency. */
function CashEntries() {
  const { t } = useTranslation('finance');
  const p = useProject();
  const q = useApi<CashEntry[]>(`${p.base}/finance/cash-entries`);
  const [edit, setEdit] = useState<CashEntry | 'new' | null>(null);
  const canEdit = p.can('finance', 'edit');
  return (
    <Card
      title={t('cashflow.entries')}
      bodyClassName="p-0"
      actions={
        canEdit && (
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit('new')}>
            {t('cashflow.newEntry')}
          </Button>
        )
      }
    >
      {!q.data?.length ? (
        <Empty>{t('cashflow.empty')}</Empty>
      ) : (
        <div className="max-h-[50vh] overflow-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('common.date')}</th>
                <th>{t('cashflow.source')}</th>
                <th />
                <th className="num">{t('payments.amount')}</th>
                <th className="num">{t('payments.amountBase', { c: p.project.currency })}</th>
                <th>{t('common.note')}</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((e) => (
                <tr key={e.id} className={canEdit ? 'cursor-pointer' : undefined} onClick={() => canEdit && setEdit(e)}>
                  <td className="whitespace-nowrap">{fmtDate(e.date)}</td>
                  <td>{t(`cashflow.sources.${e.source}`, { defaultValue: e.source })}</td>
                  <td className="whitespace-nowrap">
                    <Badge tone={e.direction === 'in' ? 'green' : 'red'}>{t(`dir.${e.direction}`)}</Badge> <Badge tone={e.planned ? 'blue' : 'slate'}>{t(e.planned ? 'cashflow.planned' : 'cashflow.actual')}</Badge>
                  </td>
                  <td className="num">{fmtMoney(e.amount, e.currency)}</td>
                  <td className="num">{fmtMoney(e.amountBase, p.project.currency)}</td>
                  <td className="text-xs text-slate-500">{e.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <EntryModal entry={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function EntryModal({ entry, onClose }: { entry: CashEntry | null; onClose: () => void }) {
  const { t } = useTranslation('finance');
  const p = useProject();
  const [f, setF] = useState({
    date: entry?.date ?? p.dataDate,
    direction: entry?.direction ?? 'in',
    source: entry?.source ?? 'sales',
    amount: entry?.amount ?? (0 as number | null),
    currency: entry?.currency ?? p.project.currency,
    fxRate: entry?.fxRate ?? (1 as number | null),
    planned: entry?.planned ?? false,
    note: entry?.note ?? '',
  });
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const [touched, setTouched] = useState(!!entry);
  useFxRate(f.currency, f.date, (r) => !touched && set('fxRate', r));
  const inv = [`${p.base}/finance`];
  const save = useAction(
    () => {
      const body = { ...f, fxRate: f.currency === 'AMD' ? 1 : f.fxRate, note: f.note || null };
      return entry ? api.patch(`${p.base}/finance/cash-entries/${entry.id}`, body) : api.post(`${p.base}/finance/cash-entries`, body);
    },
    { invalidate: inv, success: t('common.saved'), onSuccess: onClose },
  );
  const del = useAction(() => api.del(`${p.base}/finance/cash-entries/${entry!.id}`), { invalidate: inv, onSuccess: onClose });
  const inSources = ['client_payment', 'loan', 'sales', 'equity', 'other_in'];
  return (
    <Modal
      open
      onClose={onClose}
      title={entry ? t('actions.edit') : t('cashflow.newEntry')}
      footer={
        <>
          {entry && (
            <Button variant="ghost" className="mr-auto text-rose-600" icon={<Trash2 className="size-4" />} onClick={() => confirm(t('cashflow.deleteConfirm')) && del.mutate()}>
              {t('actions.delete')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.amount || (f.currency !== 'AMD' && !f.fxRate)}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t('common.date')}>
          <Input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
        </Field>
        <Field label={t('cashflow.source')}>
          <Select
            value={f.source}
            onChange={(e) => {
              set('source', e.target.value);
              set('direction', inSources.includes(e.target.value) ? 'in' : 'out');
            }}
            options={CASH_SOURCES.map((s) => ({ value: s, label: `${t(`cashflow.sources.${s}`)} (${t(`dir.${inSources.includes(s) ? 'in' : 'out'}`)})` }))}
          />
        </Field>
        <Field label={t('payments.amount')}>
          <NumInput value={f.amount} onChange={(v) => set('amount', v)} />
        </Field>
        <Field label={t('contracts.currency')}>
          <Select value={f.currency} onChange={(e) => set('currency', e.target.value)} options={currencyOptions} />
        </Field>
        <Field label={t('payments.rate')} hint={t('payments.rateHint')}>
          <NumInput
            value={f.currency === 'AMD' ? 1 : f.fxRate}
            disabled={f.currency === 'AMD'}
            onChange={(v) => {
              setTouched(true);
              set('fxRate', v);
            }}
          />
        </Field>
        <div className="flex items-end pb-2">
          <Checkbox label={t('cashflow.planned')} checked={f.planned} onChange={(e) => set('planned', e.target.checked)} />
        </div>
        <Field label={t('common.note')} className="sm:col-span-2">
          <Textarea rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
