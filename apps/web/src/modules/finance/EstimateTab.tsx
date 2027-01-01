import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ChevronDown, ChevronRight, Download, GitCompare } from 'lucide-react';
import { Badge, Button, Card, Empty, ErrorBox, Loading, Money, Select, Stat, StatusBadge, cx } from '@/components/ui';
import { download } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDateTime, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';

interface Parts {
  labor: number;
  material: number;
  machine: number;
  total: number;
}
interface EstLine {
  id: string;
  code: string;
  name: string;
  unit: string;
  qty: number;
  status: string;
  priced: boolean;
  contractUnitPrice: number | null;
  contractAmount: number | null;
  cost: Parts | null;
}
interface EstPackage {
  id: string;
  code: string;
  name: string;
  buildingName: string;
  contract: number | null;
  cost: Parts | null;
  actual: Parts | null;
  unpriced: number;
  lines: EstLine[];
}
type Markup = { direct: number; overhead: number; profit: number; contingency: number; beforeVat: number; vat: number; total: number };
interface Estimate {
  currency: string;
  markups: { materialFactor: number; overheadPct: number; profitPct: number; contingencyPct: number; vatPct: number };
  packages: EstPackage[];
  unpriced: number;
  contract: Markup | null;
  cost: Parts | null;
  actual: Parts | null;
}
interface Version {
  id: string;
  no: number;
  label: string;
  reason: string | null;
  createdAt: string;
  createdByName: string | null;
  totals: { contractDirect: number | null; contractTotal: number | null; costTotal: number | null; unpriced: number; lines: number };
}
interface DiffLine {
  id: string;
  code: string;
  name: string;
  unit: string;
  packageCode: string;
  qty: number;
  qtyA?: number;
  qtyB?: number;
  priceA?: number | null;
  priceB?: number | null;
  amountA: number | null;
  amountB: number | null;
  costA: number | null;
  costB: number | null;
  fields?: string[];
}
interface Diff {
  a: { label: string; totals: Version['totals'] };
  b: { label: string; totals: Version['totals'] };
  delta: { contractDirect: number | null; contractTotal: number | null; costTotal: number | null; lines: number };
  added: DiffLine[];
  removed: DiffLine[];
  changed: DiffLine[];
}

/** Estimate (Ֆ-2 … Ֆ-9), plan vs actual by package (Ֆ-4), versions & diff (Կ-9). */
export function EstimateTab() {
  const { t } = useTranslation('finance');
  const p = useProject();
  const q = useApi<Estimate>(`${p.base}/finance/estimate`);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const e = q.data;
  const cur = e.currency;
  const m = e.markups;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('estimate.contractTotal')} value={<Money value={e.contract?.total ?? null} currency={cur} compact />} />
        <Stat label={t('estimate.direct')} value={<Money value={e.contract?.direct ?? null} currency={cur} compact />} />
        {e.cost && <Stat label={t('estimate.cost')} value={<Money value={e.cost.total} currency={cur} compact />} />}
        <Stat label={t('estimate.unpriced')} value={e.unpriced} traffic={e.unpriced ? 'red' : 'green'} sub={e.unpriced ? t('estimate.unpricedHint') : undefined} icon={e.unpriced ? <AlertTriangle className="size-4 text-rose-500" /> : undefined} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title={t('estimate.byPackage')}
          bodyClassName="p-0"
          actions={
            <Button size="sm" variant="secondary" icon={<Download className="size-4" />} onClick={() => void download(`${p.base}/finance/estimate/export.xlsx`, `Estimate_${p.project.code}.xlsx`)}>
              {t('estimate.export')}
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('estimate.package')}</th>
                  <th className="num">{t('estimate.contract')}</th>
                  {e.cost && (
                    <>
                      <th className="num">{t('estimate.labor')}</th>
                      <th className="num">{t('estimate.material')}</th>
                      <th className="num">{t('estimate.machine')}</th>
                      <th className="num">{t('estimate.costTotal')}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {e.packages.map((pk) => (
                  <Fragment key={pk.id}>
                    <tr className="cursor-pointer" onClick={() => setOpen({ ...open, [pk.id]: !open[pk.id] })}>
                      <td className="font-medium">
                        <span className="inline-flex items-center gap-1">
                          {open[pk.id] ? <ChevronDown className="size-4 text-slate-400" /> : <ChevronRight className="size-4 text-slate-400" />}
                          <span className="font-mono text-xs text-slate-500">{pk.code}</span> {pk.name}
                        </span>
                        {pk.unpriced > 0 && (
                          <Badge tone="red" className="ml-2">
                            {t('estimate.unpriced')}: {pk.unpriced}
                          </Badge>
                        )}
                      </td>
                      <td className="num">
                        <Money value={pk.contract} currency={cur} />
                      </td>
                      {pk.cost && (
                        <>
                          <td className="num">{fmtNum(pk.cost.labor, 0)}</td>
                          <td className="num">{fmtNum(pk.cost.material, 0)}</td>
                          <td className="num">{fmtNum(pk.cost.machine, 0)}</td>
                          <td className="num font-medium">
                            <Money value={pk.cost.total} currency={cur} />
                          </td>
                        </>
                      )}
                    </tr>
                    {open[pk.id] &&
                      pk.lines.map((l) => (
                        <tr key={l.id} className="bg-slate-50/50 text-xs">
                          <td className="pl-9">
                            <span className="font-mono text-slate-500">{l.code}</span> {l.name}
                            <span className="ml-1 text-slate-400">
                              · {fmtNum(l.qty, 3)} {t(`units.${l.unit}`)} × {l.contractUnitPrice != null ? fmtNum(l.contractUnitPrice) : '—'}
                            </span>
                            {!l.priced && (
                              <Badge tone="red" className="ml-1">
                                {t('estimate.unpriced')}
                              </Badge>
                            )}
                            {l.status === 'draft' && (
                              <span className="ml-1">
                                <StatusBadge status="draft" />
                              </span>
                            )}
                          </td>
                          <td className="num">
                            <Money value={l.contractAmount} currency={cur} />
                          </td>
                          {l.cost && (
                            <>
                              <td className="num">{fmtNum(l.cost.labor, 0)}</td>
                              <td className="num">{fmtNum(l.cost.material, 0)}</td>
                              <td className="num">{fmtNum(l.cost.machine, 0)}</td>
                              <td className="num">{fmtNum(l.cost.total, 0)}</td>
                            </>
                          )}
                        </tr>
                      ))}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="group-row">
                  <td>{t('common.total')}</td>
                  <td className="num">
                    <Money value={e.contract?.direct ?? null} currency={cur} />
                  </td>
                  {e.cost && (
                    <>
                      <td className="num">{fmtNum(e.cost.labor, 0)}</td>
                      <td className="num">{fmtNum(e.cost.material, 0)}</td>
                      <td className="num">{fmtNum(e.cost.machine, 0)}</td>
                      <td className="num">
                        <Money value={e.cost.total} currency={cur} />
                      </td>
                    </>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

        <Card title={t('estimate.markups')}>
          <p className="mb-3 text-xs text-slate-500">{t('estimate.markupsHint')}</p>
          {e.contract ? (
            <dl className="space-y-1.5 text-sm">
              {(
                [
                  ['direct', null],
                  ['overhead', m.overheadPct],
                  ['profit', m.profitPct],
                  ['contingency', m.contingencyPct],
                  ['beforeVat', null],
                  ['vat', m.vatPct],
                  ['total', null],
                ] as const
              ).map(([k, pctv]) => (
                <div key={k} className={cx('flex justify-between gap-2', (k === 'total' || k === 'beforeVat') && 'border-t border-slate-100 pt-1.5 font-semibold')}>
                  <dt className="text-slate-600">
                    {t(`estimate.rows.${k}`)} {pctv != null && <span className="text-xs text-slate-400">({pctv}%)</span>}
                  </dt>
                  <dd className="tabular-nums">
                    <Money value={e.contract![k]} currency={cur} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <Money value={null} />
          )}
          <p className="mt-3 text-xs text-slate-400">{t('estimate.materialFactor', { f: m.materialFactor })}</p>
        </Card>
      </div>

      {e.actual && <PlanVsActual e={e} />}
      <Versions />
    </div>
  );
}

function PlanVsActual({ e }: { e: Estimate }) {
  const { t } = useTranslation('finance');
  const parts = ['labor', 'material', 'machine'] as const;
  const variance = (plan: number, act: number) => {
    const d = act - plan;
    return <span className={cx('tabular-nums', d > 0 ? 'text-rose-600' : 'text-emerald-600')}>{d > 0 ? '+' : ''}{fmtNum(d, 0)}</span>;
  };
  return (
    <Card title={t('estimate.planVsActual')} bodyClassName="p-0">
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th rowSpan={2}>{t('estimate.package')}</th>
              {parts.map((k) => (
                <th key={k} colSpan={3} className="text-center">
                  {t(`estimate.${k}`)}
                </th>
              ))}
            </tr>
            <tr>
              {parts.map((k) => (
                <Fragment key={k}>
                  <th className="num">{t('estimate.planned')}</th>
                  <th className="num">{t('estimate.actual')}</th>
                  <th className="num">{t('estimate.variance')}</th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {e.packages.map((pk) => (
              <tr key={pk.id}>
                <td className="whitespace-nowrap">
                  <span className="font-mono text-xs text-slate-500">{pk.code}</span> {pk.name}
                </td>
                {parts.map((k) => (
                  <Fragment key={k}>
                    <td className="num">{fmtNum(pk.cost?.[k] ?? 0, 0)}</td>
                    <td className="num">{fmtNum(pk.actual?.[k] ?? 0, 0)}</td>
                    <td className="num">{variance(pk.cost?.[k] ?? 0, pk.actual?.[k] ?? 0)}</td>
                  </Fragment>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Versions() {
  const { t } = useTranslation('finance');
  const p = useProject();
  const cur = p.project.currency;
  const vs = useApi<Version[]>(`${p.base}/finance/versions`);
  const [a, setA] = useState('');
  const [b, setB] = useState('current');
  const [cmp, setCmp] = useState<{ a: string; b: string } | null>(null);
  const diff = useApi<Diff>(cmp ? `${p.base}/finance/versions/diff?a=${cmp.a}&b=${cmp.b}` : null);
  const opts = [...(vs.data ?? []).map((v) => ({ value: v.id, label: `${v.label} · ${fmtDateTime(v.createdAt)}` })), { value: 'current', label: t('estimate.current') }];
  return (
    <Card title={t('estimate.versions')}>
      {!vs.data?.length ? (
        <Empty>{t('estimate.noVersions')}</Empty>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{t('common.name')}</th>
                  <th>{t('estimate.reason')}</th>
                  <th>{t('common.date')}</th>
                  <th>{t('estimate.by')}</th>
                  <th className="num">{t('estimate.contractTotal')}</th>
                  <th className="num">{t('estimate.lines')}</th>
                </tr>
              </thead>
              <tbody>
                {vs.data.map((v) => (
                  <tr key={v.id}>
                    <td>{v.no}</td>
                    <td className="font-medium">{v.label}</td>
                    <td className="text-slate-500">{v.reason ?? '—'}</td>
                    <td className="whitespace-nowrap">{fmtDateTime(v.createdAt)}</td>
                    <td>{v.createdByName ?? '—'}</td>
                    <td className="num">
                      <Money value={v.totals.contractTotal} currency={cur} />
                    </td>
                    <td className="num">{v.totals.lines}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <Select className="w-auto min-w-[200px]" value={a} onChange={(e) => setA(e.target.value)} options={opts} placeholder={t('estimate.from')} />
            <span className="pb-2 text-slate-400">→</span>
            <Select className="w-auto min-w-[200px]" value={b} onChange={(e) => setB(e.target.value)} options={opts} />
            <Button variant="secondary" icon={<GitCompare className="size-4" />} disabled={!a || a === b} onClick={() => setCmp({ a, b })}>
              {t('estimate.compare')}
            </Button>
          </div>
          {cmp && (diff.isLoading ? <Loading /> : diff.data ? <DiffView d={diff.data} /> : <ErrorBox error={diff.error} />)}
        </>
      )}
    </Card>
  );
}

function DiffView({ d }: { d: Diff }) {
  const { t } = useTranslation('finance');
  const p = useProject();
  const cur = p.project.currency;
  const total = d.added.length + d.removed.length + d.changed.length;
  const deltaCls = (n: number | null) => (n == null ? '' : n > 0 ? 'text-rose-600' : n < 0 ? 'text-emerald-600' : '');
  const section = (title: string, rows: DiffLine[], tone: 'green' | 'red' | 'yellow') =>
    rows.length > 0 && (
      <div className="mt-3">
        <h4 className="mb-1 text-sm font-semibold">
          <Badge tone={tone}>{rows.length}</Badge> {title}
        </h4>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('common.code')}</th>
                <th>{t('common.name')}</th>
                <th className="num">{t('estimate.qtyChange')}</th>
                <th className="num">{t('estimate.priceChange')}</th>
                <th className="num">{t('estimate.contract')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap font-mono text-xs">
                    {l.packageCode} / {l.code}
                  </td>
                  <td>{l.name}</td>
                  <td className="num">{l.qtyA != null ? `${fmtNum(l.qtyA, 3)} → ${fmtNum(l.qtyB, 3)}` : fmtNum(l.qty, 3)}</td>
                  <td className="num">{l.fields?.includes('contractUnitPrice') ? `${fmtNum(l.priceA)} → ${fmtNum(l.priceB)}` : '—'}</td>
                  <td className="num">
                    {l.amountA == null ? (
                      <Money value={null} />
                    ) : (
                      <span className={deltaCls((l.amountB ?? 0) - (l.amountA ?? 0))}>
                        {fmtNum(l.amountA, 0)} → {fmtNum(l.amountB, 0)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  return (
    <div className="mt-4 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
        <div>
          <div className="text-xs text-slate-500">{d.a.label === 'current' ? t('estimate.current') : d.a.label}</div>
          <Money value={d.a.totals.contractTotal} currency={cur} className="font-semibold" />
        </div>
        <div>
          <div className="text-xs text-slate-500">{d.b.label === 'current' ? t('estimate.current') : d.b.label}</div>
          <Money value={d.b.totals.contractTotal} currency={cur} className="font-semibold" />
        </div>
        <div>
          <div className="text-xs text-slate-500">{t('estimate.delta')}</div>
          <span className={cx('font-semibold', deltaCls(d.delta.contractTotal))}>
            {d.delta.contractTotal != null && d.delta.contractTotal > 0 ? '+' : ''}
            <Money value={d.delta.contractTotal} currency={cur} />
          </span>
          {d.delta.costTotal != null && (
            <div className="text-xs text-slate-500">
              {t('estimate.costChange')}: <Money value={d.delta.costTotal} currency={cur} />
            </div>
          )}
        </div>
      </div>
      {total === 0 && <p className="mt-3 text-sm text-slate-500">{t('estimate.noChanges')}</p>}
      {section(t('estimate.added'), d.added, 'green')}
      {section(t('estimate.removed'), d.removed, 'red')}
      {section(t('estimate.changed'), d.changed, 'yellow')}
    </div>
  );
}
