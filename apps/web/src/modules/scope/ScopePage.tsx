import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, BadgeCheck, BookOpen, Download, FileSpreadsheet, FolderTree, Plus, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Gate } from '@/components/Gate';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Money, PageHeader, Progress, Select, Stat, StatusBadge, Textarea, cx } from '@/components/ui';
import { api, download } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { useFinanceErrors } from '@/modules/finance/shared';
import { ImportModal } from './ImportModal';
import { ItemModal } from './ItemModal';
import { PackagesModal } from './PackagesModal';
import type { BoqItem, ScopeData } from './types';

export function ScopePage() {
  return (
    <Gate module="scope">
      <Scope />
    </Gate>
  );
}

/** BOQ grid: Building › Work package › line with package subtotals (Ծ-1 … Ծ-9, Ֆ-3). */
function Scope() {
  useFinanceErrors();
  const { t } = useTranslation('scope');
  const p = useProject();
  const q = useApi<ScopeData>(`${p.base}/scope`);
  const [search, setSearch] = useState('');
  const [pkgFilter, setPkgFilter] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<BoqItem | 'new' | null>(null);
  const [pkgModal, setPkgModal] = useState(false);
  const [importModal, setImportModal] = useState(false);
  const [approveModal, setApproveModal] = useState(false);
  const canEdit = p.can('scope', 'edit');
  const cur = p.project.currency;
  const reprice = useAction(() => api.post<{ repriced: number }>(`${p.base}/scope/reprice`), {
    invalidate: [`${p.base}/scope`, `${p.base}/finance`],
    onSuccess: (r) => toast.success(t('reprice.done', { n: r.repriced })),
  });

  const filtered = useMemo(() => {
    const d = q.data;
    if (!d) return [];
    const s = search.trim().toLowerCase();
    return d.items.filter(
      (i) =>
        (!s || i.code.toLowerCase().includes(s) || i.name.toLowerCase().includes(s) || (i.location ?? '').toLowerCase().includes(s)) &&
        (!pkgFilter || i.packageId === pkgFilter) &&
        (!status || (status === 'unpriced' ? !i.priced : status === 'incomplete' ? i.rateIncomplete : i.status === status)),
    );
  }, [q.data, search, pkgFilter, status]);

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const d = q.data;
  const showContract = d.prices.contract;
  const showCost = d.prices.cost;
  const cols = 6 + (showContract ? 2 : 0) + (showCost ? 4 : 0) + 2;

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={t('subtitle')}
        actions={
          <>
            <Link to="/norm-base" className="hidden sm:block">
              <Button variant="ghost" size="sm" icon={<BookOpen className="size-4" />}>
                {t('actions.normBase')}
              </Button>
            </Link>
            <Button variant="secondary" size="sm" icon={<Download className="size-4" />} onClick={() => void download(`${p.base}/scope/export.xlsx`, `BOQ_${p.project.code}.xlsx`)}>
              {t('actions.export')}
            </Button>
            {canEdit && (
              <>
                <Button variant="secondary" size="sm" icon={<FileSpreadsheet className="size-4" />} onClick={() => setImportModal(true)}>
                  {t('actions.import')}
                </Button>
                <Button variant="secondary" size="sm" icon={<FolderTree className="size-4" />} onClick={() => setPkgModal(true)}>
                  {t('actions.packages')}
                </Button>
                {d.summary.draft > 0 && (
                  <Button variant="secondary" size="sm" icon={<RefreshCw className="size-4" />} loading={reprice.isPending} onClick={() => confirm(t('reprice.confirm')) && reprice.mutate()}>
                    {t('actions.reprice')}
                  </Button>
                )}
              </>
            )}
            {p.canApprove('estimate') && d.summary.draft > 0 && (
              <Button variant="success" size="sm" icon={<BadgeCheck className="size-4" />} onClick={() => setApproveModal(true)}>
                {t('actions.approve')}
              </Button>
            )}
            {canEdit && (
              <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing('new')} disabled={d.packages.length === 0}>
                {t('actions.addLine')}
              </Button>
            )}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('stats.lines')} value={fmtNum(d.summary.count)} sub={d.summary.draft ? `${t('stats.drafts')}: ${d.summary.draft}` : undefined} />
        {showContract && <Stat label={t('stats.contractDirect')} value={<Money value={d.summary.contractDirect} currency={cur} compact />} />}
        {showCost && <Stat label={t('stats.costTotal')} value={<Money value={d.summary.costTotal} currency={cur} compact />} />}
        <Stat label={t('stats.unpriced')} value={d.summary.unpriced} traffic={d.summary.unpriced ? 'red' : 'green'} icon={d.summary.unpriced ? <AlertTriangle className="size-4 text-rose-500" /> : undefined} />
      </div>

      <Card bodyClassName="p-0">
        <div className="flex flex-wrap items-end gap-2 border-b border-slate-100 p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-2.5 top-2.5 size-4 text-slate-400" />
            <Input className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('filters.search')} />
          </div>
          <Select className="w-auto min-w-[180px]" value={pkgFilter} onChange={(e) => setPkgFilter(e.target.value)} options={d.packages.map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }))} placeholder={t('filters.allPackages')} />
          <Select
            className="w-auto"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            placeholder={t('filters.allStatuses')}
            options={['draft', 'approved', 'unpriced', 'incomplete'].map((s) => ({ value: s, label: t(`filters.${s}`) }))}
          />
        </div>
        {d.items.length === 0 ? (
          <Empty>{t('empty')}</Empty>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('cols.code')}</th>
                  <th className="min-w-[220px]">{t('cols.name')}</th>
                  <th>{t('cols.unit')}</th>
                  <th className="num">{t('cols.qty')}</th>
                  <th>{t('cols.rate')}</th>
                  {showContract && (
                    <>
                      <th className="num">{t('cols.unitPrice')}</th>
                      <th className="num">{t('cols.amount')}</th>
                    </>
                  )}
                  {showCost && (
                    <>
                      <th className="num">{t('cols.labor')}</th>
                      <th className="num">{t('cols.material')}</th>
                      <th className="num">{t('cols.machine')}</th>
                      <th className="num">{t('cols.costAmount')}</th>
                    </>
                  )}
                  <th className="min-w-[90px]">{t('cols.done')}</th>
                  <th>{t('cols.status')}</th>
                </tr>
              </thead>
              <tbody>
                {d.buildings.map((b) => {
                  const pkgs = d.packages.filter((x) => x.buildingId === b.id && filtered.some((i) => i.packageId === x.id));
                  if (!pkgs.length) return null;
                  return (
                    <Fragment key={b.id}>
                      {!d.singleBuilding && (
                        <tr className="group-row">
                          <td colSpan={cols} className="!bg-slate-200/70 uppercase tracking-wide">
                            {b.code} · {b.name}
                          </td>
                        </tr>
                      )}
                      {pkgs.map((pk) => {
                        const lines = filtered.filter((i) => i.packageId === pk.id);
                        const sum = (k: keyof BoqItem) => lines.reduce((a, i) => a + ((i[k] as number | null) ?? 0), 0);
                        return (
                          <Fragment key={pk.id}>
                            <tr className="group-row">
                              <td className="font-mono text-xs">{pk.code}</td>
                              <td colSpan={4}>
                                {pk.name}
                                {pk.partyName && <span className="ml-2 text-xs font-normal text-slate-500">· {pk.partyName}</span>}
                              </td>
                              {showContract && (
                                <>
                                  <td />
                                  <td className="num">
                                    <Money value={sum('contractAmount')} currency={cur} />
                                  </td>
                                </>
                              )}
                              {showCost && (
                                <>
                                  <td colSpan={3} />
                                  <td className="num">
                                    <Money value={sum('costAmount')} currency={cur} />
                                  </td>
                                </>
                              )}
                              <td colSpan={2} />
                            </tr>
                            {lines.map((i) => (
                              <tr key={i.id} className={cx(canEdit && 'cursor-pointer')} onClick={() => canEdit && setEditing(i)}>
                                <td className="font-mono text-xs">{i.code}</td>
                                <td>
                                  <div>{i.name}</div>
                                  {(i.floor || i.location || i.note) && (
                                    <div className="text-xs text-slate-400">{[i.floor && `${t('cols.floor')}: ${i.floor}`, i.location, i.note].filter(Boolean).join(' · ')}</div>
                                  )}
                                </td>
                                <td>{t(`units.${i.unit}`, { defaultValue: i.unit })}</td>
                                <td className="num">
                                  <div>{fmtNum(i.qty, 3)}</div>
                                  {i.qtyFormula && (
                                    <div className="text-[11px] text-slate-400" title={t('badges.formula')}>
                                      = {i.qtyFormula}
                                    </div>
                                  )}
                                </td>
                                <td className="whitespace-nowrap text-xs">
                                  {i.rateCode ?? '—'} {i.rateIncomplete && <Badge tone="yellow">{t('badges.incomplete')}</Badge>}
                                </td>
                                {showContract && (
                                  <>
                                    <td className="num">
                                      <Money value={i.contractUnitPrice} currency={cur} />
                                    </td>
                                    <td className="num">
                                      <Money value={i.contractAmount} currency={cur} />
                                    </td>
                                  </>
                                )}
                                {showCost && (
                                  <>
                                    <td className="num text-slate-600">{fmtNum(i.costLabor)}</td>
                                    <td className="num text-slate-600">{fmtNum(i.costMaterial)}</td>
                                    <td className="num text-slate-600">{fmtNum(i.costMachine)}</td>
                                    <td className="num">
                                      <Money value={i.costAmount} currency={cur} />
                                    </td>
                                  </>
                                )}
                                <td>
                                  <Progress value={i.qty ? i.doneQty / i.qty : 0} tone={i.qty && i.doneQty >= i.qty ? 'green' : 'blue'} />
                                  <div className="mt-0.5 text-[11px] text-slate-400">{i.qty ? `${Math.round((i.doneQty / i.qty) * 100)}%` : '—'}</div>
                                </td>
                                <td>
                                  <div className="flex flex-col items-start gap-1">
                                    <StatusBadge status={i.status} />
                                    {!i.priced && <Badge tone="red">{t('badges.unpriced')}</Badge>}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </Fragment>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && <ItemModal data={d} item={editing === 'new' ? null : editing} defaultPackageId={pkgFilter || undefined} onClose={() => setEditing(null)} />}
      {pkgModal && <PackagesModal data={d} onClose={() => setPkgModal(false)} />}
      {importModal && <ImportModal onClose={() => setImportModal(false)} />}
      {approveModal && <ApproveModal drafts={d.summary.draft} onClose={() => setApproveModal(false)} />}
    </>
  );
}

/** Կ-9: approving the estimate saves a version snapshot. */
function ApproveModal({ drafts, onClose }: { drafts: number; onClose: () => void }) {
  const { t } = useTranslation('scope');
  const p = useProject();
  const [label, setLabel] = useState('');
  const [reason, setReason] = useState('');
  const go = useAction(() => api.post(`${p.base}/scope/approve`, { label: label || null, reason: reason || null }), {
    invalidate: [`${p.base}/scope`, `${p.base}/finance`],
    success: t('approve.done'),
    onSuccess: onClose,
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={t('approve.title')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button variant="success" onClick={() => go.mutate()} loading={go.isPending}>
            {t('actions.approve')}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600">{t('approve.text', { n: drafts })}</p>
      <div className="space-y-3">
        <Field label={t('approve.label')}>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="v3" />
        </Field>
        <Field label={t('approve.reason')}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
