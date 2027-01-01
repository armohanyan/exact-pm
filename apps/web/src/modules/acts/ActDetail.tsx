import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeft, Check, CheckCheck, Download, Lock, Printer, Save, Send, Trash2, Undo2 } from 'lucide-react';
import { Badge, Button, Card, Checkbox, ErrorBox, Field, Loading, Modal, Money, StatusBadge, Textarea, cx } from '@/components/ui';
import { api, download } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDateTime, fmtMoney, fmtMonth, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { NumInput, useFinanceErrors } from '@/modules/finance/shared';
import { ActsAccess } from './ActsPage';

interface Row {
  boqItemId: string;
  code: string;
  name: string;
  unit: string;
  building: string;
  workPackage: string;
  contractQty: number;
  unitPrice: number | null;
  prevQty: number;
  currentQty: number;
  contractTotal: number | null;
  currentTotal: number | null;
  cumQty: number;
  cumTotal: number | null;
  remainQty: number;
  remainTotal: number | null;
  overContract: boolean;
  priced: boolean;
  blocked: boolean;
  warning: string | null;
}
type Totals = Record<'direct' | 'overhead' | 'profit' | 'contingency' | 'beforeVat' | 'vat' | 'total' | 'advance' | 'retention' | 'otherDeductions' | 'deductions' | 'payable', number>;
interface Step {
  step: 'submit' | 'check' | 'approve' | 'reject';
  role: string;
  userId: string;
  userName: string | null;
  at: string;
  comment?: string;
}
interface ActView {
  act: { id: string; no: number; period: string; status: string; otherDeductions: number; note: string | null; approvedAt: string | null };
  contract: { id: string; no: string; title: string; counterparty: string; currency: string; signedAt: string | null } | null;
  party: { id: string; name: string; side: string; onPlatform: boolean } | null;
  project: { code: string; name: string; currency: string; address: string | null };
  rows: Row[];
  grouped: { building: string; subtotal: number | null; packages: { workPackage: string; subtotal: number | null; rowIds: string[] }[] }[];
  totals: Totals | null;
  deductions: { advanceRecoveryPct: number; retentionPct: number; advanceRemaining: number | null };
  markups: { overheadPct: number; profitPct: number; contingencyPct: number; vatPct: number };
  steps: Step[];
  createdByName: string | null;
  workflow: { multiStep: boolean; qualityGate: boolean; checkedBy: string[]; can: Record<'edit' | 'submit' | 'check' | 'approve' | 'reject' | 'delete', boolean>; viaDelegation: boolean };
  prices: { contract: boolean; cost: boolean };
}

const PRINT_CSS = `
@media print {
  @page { size: A4 landscape; margin: 8mm; }
  body * { visibility: hidden; }
  .act-print, .act-print * { visibility: visible; }
  .act-print { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; }
  .act-print .overflow-x-auto, .act-print .overflow-auto { overflow: visible !important; max-height: none !important; }
  .act-print table { font-size: 8.5px; }
  .act-print th, .act-print td { padding: 2px 4px !important; position: static !important; }
  .act-print tr { break-inside: avoid; }
  .act-print .sign-block { break-inside: avoid; }
}`;

export function ActDetailPage() {
  return (
    <ActsAccess>
      <ActDetail />
    </ActsAccess>
  );
}

/** "Կատարողականի ձևը": contract / current month / since start / remainder, grouped by building & package (Վ-15, Վ-16, Հ-7, Կղ-10). */
function ActDetail() {
  useFinanceErrors();
  const { t } = useTranslation('acts');
  const p = useProject();
  const nav = useNavigate();
  const { actId } = useParams();
  const path = `${p.base}/acts/${actId}`;
  const q = useApi<ActView>(path);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [other, setOther] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [onlyFilled, setOnlyFilled] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const v = q.data;
  useEffect(() => {
    if (!v) return;
    setQty(Object.fromEntries(v.rows.map((r) => [r.boqItemId, r.currentQty])));
    setOther(v.act.otherDeductions ?? 0);
    setDirty(false);
    setOnlyFilled(v.act.status !== 'draft' && v.act.status !== 'rejected');
  }, [v]);
  const inv = [`${p.base}/acts`, `${p.base}/scope`, `${p.base}/finance`, '/notifications'];
  const save = useAction(() => api.put<ActView>(`${path}/lines`, { lines: Object.entries(qty).map(([boqItemId, q2]) => ({ boqItemId, qty: q2 || 0 })), ...(v?.prices.contract ? { otherDeductions: other ?? 0 } : {}) }), {
    invalidate: inv,
    success: t('msg.saved'),
  });
  const submit = useAction(
    async () => {
      if (dirty) await api.put(`${path}/lines`, { lines: Object.entries(qty).map(([boqItemId, q2]) => ({ boqItemId, qty: q2 || 0 })), ...(v?.prices.contract ? { otherDeductions: other ?? 0 } : {}) });
      return api.post(`${path}/submit`);
    },
    { invalidate: inv, success: t('msg.submitted') },
  );
  const check = useAction(() => api.post(`${path}/check`), { invalidate: inv, success: t('msg.checked') });
  const approve = useAction(() => api.post(`${path}/approve`), { invalidate: inv, success: t('msg.approved') });
  const del = useAction(() => api.del(path), { invalidate: [`${p.base}/acts`], onSuccess: () => nav('..', { relative: 'path' }) });

  const rowById = useMemo(() => new Map((v?.rows ?? []).map((r) => [r.boqItemId, r])), [v]);
  if (q.isLoading) return <Loading />;
  if (q.error || !v) return <ErrorBox error={q.error} />;
  const cur = v.project.currency;
  const money = v.prices.contract;
  const editable = v.workflow.can.edit;
  const live = (r: Row) => {
    const c = qty[r.boqItemId] ?? 0;
    const cum = r.prevQty + c;
    return { c, cum, remain: r.contractQty - cum, over: cum > r.contractQty + 1e-9, ct: r.unitPrice != null ? c * r.unitPrice : null, cumT: r.unitPrice != null ? cum * r.unitPrice : null, remT: r.unitPrice != null ? (r.contractQty - cum) * r.unitPrice : null };
  };
  const visible = (r: Row) => !onlyFilled || (qty[r.boqItemId] ?? 0) > 0 || r.prevQty > 0;
  const stepName = (s: Step['step'], role?: string) => v.steps.filter((x) => x.step === s && (!role || x.role === role)).at(-1);
  const waiting = ['chief_engineer', 'tech_supervisor'].filter((c) => !v.workflow.checkedBy.includes(c)).map((c) => t(`capacity.${c}`));
  const status = v.act.status;
  const wfText =
    status === 'approved'
      ? t('wf.approved')
      : status === 'rejected'
        ? t('wf.rejected')
        : status === 'draft'
          ? t('wf.draft')
          : status === 'submitted' && v.workflow.multiStep
            ? t('wf.waitChecks', { who: waiting.join(', ') })
            : t('wf.waitApprove');
  const groupCols = money ? 3 : 1;

  return (
    <>
      <style>{PRINT_CSS}</style>
      <div className="no-print mb-3">
        <Link to=".." relative="path" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft className="size-4" /> {t('act.back')}
        </Link>
      </div>
      <div className="no-print mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-slate-900 sm:text-2xl">
            {t('title')} #{v.act.no} · {fmtMonth(v.act.period)} <StatusBadge status={status} />
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {v.party?.name ?? '—'}
            {v.contract && ` · ${v.contract.no} ${v.contract.title}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && (
            <Button variant="secondary" icon={<Save className="size-4" />} loading={save.isPending} onClick={() => save.mutate()} disabled={!dirty}>
              {t('act.save')}
            </Button>
          )}
          {v.workflow.can.submit && (
            <Button icon={<Send className="size-4" />} loading={submit.isPending} onClick={() => submit.mutate()}>
              {t('act.submit')}
            </Button>
          )}
          {v.workflow.can.check && (
            <Button variant="secondary" icon={<Check className="size-4" />} loading={check.isPending} onClick={() => check.mutate()}>
              {t('act.check')}
            </Button>
          )}
          {v.workflow.can.approve && (
            <Button variant="success" icon={<CheckCheck className="size-4" />} loading={approve.isPending} onClick={() => approve.mutate()}>
              {t('act.approve')}
            </Button>
          )}
          {v.workflow.can.reject && (
            <Button variant="secondary" icon={<Undo2 className="size-4" />} onClick={() => setRejectOpen(true)}>
              {t('act.reject')}
            </Button>
          )}
          <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>
            {t('act.print')}
          </Button>
          <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => void download(`${path}/export.xlsx`, `Act_${v.act.no}.xlsx`)}>
            {t('act.excel')}
          </Button>
          {v.workflow.can.delete && (
            <Button variant="ghost" className="text-rose-600" icon={<Trash2 className="size-4" />} onClick={() => confirm(t('msg.deleteConfirm')) && del.mutate()} />
          )}
        </div>
      </div>

      <Card className="no-print mb-4" title={t('wf.title')}>
        <p className="text-sm text-slate-700">{wfText}</p>
        <p className="mt-1 text-xs text-slate-400">{v.workflow.multiStep ? t('wf.multi') : t('wf.single')}</p>
        {v.workflow.viaDelegation && v.workflow.can.approve && <p className="mt-1 text-xs text-violet-700">{t('wf.viaDelegation')}</p>}
        {v.steps.length > 0 && (
          <ol className="mt-3 space-y-1.5 border-l-2 border-slate-200 pl-4 text-sm">
            {v.steps.map((s, i) => (
              <li key={i} className="relative">
                <span className={cx('absolute -left-[21px] top-1.5 size-2.5 rounded-full', s.step === 'reject' ? 'bg-rose-500' : s.step === 'approve' ? 'bg-emerald-500' : 'bg-brand-500')} />
                <span className="font-medium">{t(`steps.${s.step}`)}</span> · {s.userName ?? '—'} <span className="text-slate-400">({t(`capacity.${s.role}`, { defaultValue: t(`roles.${s.role}`, { defaultValue: s.role }) })})</span>{' '}
                <span className="text-xs text-slate-400">{fmtDateTime(s.at)}</span>
                {s.comment && <div className="text-xs italic text-slate-500">“{s.comment}”</div>}
              </li>
            ))}
          </ol>
        )}
        {v.workflow.qualityGate && <p className="mt-3 text-xs text-amber-700">{t('wf.gate')}</p>}
      </Card>

      <section className="act-print rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <header className="mb-3 text-center">
          <div className="text-xs text-slate-500">
            {v.project.code} · {v.project.name}
            {v.project.address ? ` · ${v.project.address}` : ''}
          </div>
          <h2 className="mt-1 text-base font-bold tracking-wide">{t('form.heading', { no: v.act.no })}</h2>
          <div className="text-sm">{t('form.period', { p: fmtMonth(v.act.period) })}</div>
        </header>
        <div className="mb-3 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
          <div>
            <span className="text-slate-500">{t('form.contractor')}:</span> {v.party?.name ?? '—'}
          </div>
          <div>
            <span className="text-slate-500">{t('form.contract')}:</span> {v.contract ? `${v.contract.no} — ${v.contract.title}` : '—'}
          </div>
        </div>
        {editable && <p className="no-print mb-2 text-xs text-brand-700">{t('form.enterOnly')}</p>}
        {!money && <p className="no-print mb-2 text-xs text-slate-500">{t('msg.hiddenPrices')}</p>}
        <div className="no-print mb-2 flex items-center justify-between gap-2">
          <Checkbox label={t('form.onlyFilled')} checked={onlyFilled} onChange={(e) => setOnlyFilled(e.target.checked)} />
          {dirty && <Badge tone="yellow">{t('form.unsaved')}</Badge>}
        </div>
        <div className="max-h-[70vh] overflow-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th rowSpan={2}>{t('form.code')}</th>
                <th rowSpan={2} className="min-w-[200px]">
                  {t('form.name')}
                </th>
                <th rowSpan={2}>{t('form.unit')}</th>
                <th colSpan={groupCols} className="text-center">
                  {t('form.contractGroup')}
                </th>
                <th colSpan={money ? 2 : 1} className="text-center !bg-brand-50">
                  {t('form.currentGroup')}
                </th>
                <th colSpan={money ? 2 : 1} className="text-center">
                  {t('form.cumGroup')}
                </th>
                <th colSpan={money ? 2 : 1} className="text-center">
                  {t('form.remainGroup')}
                </th>
              </tr>
              <tr>
                <th className="num">{t('form.qty')}</th>
                {money && <th className="num">{t('form.unitPrice')}</th>}
                {money && <th className="num">{t('form.total')}</th>}
                <th className="num !bg-brand-50">{t('form.qty')}</th>
                {money && <th className="num !bg-brand-50">{t('form.total')}</th>}
                <th className="num">{t('form.qty')}</th>
                {money && <th className="num">{t('form.total')}</th>}
                <th className="num">{t('form.qty')}</th>
                {money && <th className="num">{t('form.total')}</th>}
              </tr>
            </thead>
            <tbody>
              {v.grouped.map((g) => (
                <Fragment key={g.building}>
                  <tr className="group-row">
                    <td colSpan={3 + groupCols + (money ? 6 : 3)} className="!bg-slate-200/70 uppercase">
                      {g.building}
                    </td>
                  </tr>
                  {g.packages.map((pk) => {
                    const rows = pk.rowIds.map((id) => rowById.get(id)!).filter(Boolean).filter(visible);
                    if (!rows.length) return null;
                    const sub = rows.reduce((a, r) => a + (live(r).ct ?? 0), 0);
                    return (
                      <Fragment key={pk.workPackage}>
                        <tr className="group-row">
                          <td colSpan={3 + groupCols + (money ? 6 : 3)}>{pk.workPackage}</td>
                        </tr>
                        {rows.map((r) => {
                          const l = live(r);
                          return (
                            <tr key={r.boqItemId} className={cx(l.over && 'bg-rose-50', r.blocked && 'text-slate-400')}>
                              <td className="whitespace-nowrap font-mono text-xs">{r.code}</td>
                              <td>
                                {r.name}
                                <div className="no-print flex flex-wrap gap-1">
                                  {r.blocked && (
                                    <Badge tone="yellow">
                                      <Lock className="size-3" /> {t('msg.blocked')}
                                    </Badge>
                                  )}
                                  {r.warning && l.c > 0 && (
                                    <Badge tone="yellow">
                                      <AlertTriangle className="size-3" /> {t('msg.noChecklist')}
                                    </Badge>
                                  )}
                                  {l.over && <Badge tone="red">{t('msg.over')}</Badge>}
                                  {money && !r.priced && <Badge tone="red">{t('msg.notPriced')}</Badge>}
                                </div>
                              </td>
                              <td>{t(`units.${r.unit}`, { defaultValue: r.unit })}</td>
                              <td className="num">{fmtNum(r.contractQty, 3)}</td>
                              {money && <td className="num">{fmtNum(r.unitPrice)}</td>}
                              {money && <td className="num">{fmtNum(r.contractTotal, 0)}</td>}
                              <td className="num !bg-brand-50/50">
                                {editable && !r.blocked ? (
                                  <NumInput
                                    value={qty[r.boqItemId] ?? 0}
                                    onChange={(x) => {
                                      setQty((s) => ({ ...s, [r.boqItemId]: x ?? 0 }));
                                      setDirty(true);
                                    }}
                                    className={cx('w-24 rounded-md border-0 px-2 py-1 text-right text-sm ring-1 ring-inset focus:ring-2 focus:ring-brand-500', l.over ? 'ring-rose-400' : 'ring-slate-300')}
                                  />
                                ) : (
                                  <span className="font-medium">{fmtNum(l.c, 3)}</span>
                                )}
                              </td>
                              {money && <td className="num !bg-brand-50/50 font-medium">{fmtNum(l.ct, 0)}</td>}
                              <td className="num">{fmtNum(l.cum, 3)}</td>
                              {money && <td className="num">{fmtNum(l.cumT, 0)}</td>}
                              <td className={cx('num', l.remain < -1e-9 && 'text-rose-600')}>{fmtNum(l.remain, 3)}</td>
                              {money && <td className="num">{fmtNum(l.remT, 0)}</td>}
                            </tr>
                          );
                        })}
                        {money && (
                          <tr>
                            <td />
                            <td colSpan={2 + groupCols} className="text-right text-xs italic text-slate-500">
                              {t('form.subtotalPkg')}
                            </td>
                            <td />
                            <td className="num font-semibold">{fmtNum(sub, 0)}</td>
                            <td colSpan={4} />
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        {money && v.totals && (
          <div className="mt-4 flex justify-end">
            <dl className="w-full max-w-md space-y-1 text-sm">
              {(
                [
                  ['direct', null],
                  ['overhead', v.markups.overheadPct],
                  ['profit', v.markups.profitPct],
                  ['contingency', v.markups.contingencyPct],
                  ['vat', v.markups.vatPct],
                  ['total', null],
                  ['advance', v.deductions.advanceRecoveryPct],
                  ['retention', v.deductions.retentionPct],
                ] as const
              ).map(([k, pct]) => (
                <div key={k} className={cx('flex justify-between gap-3', k === 'total' && 'border-t border-slate-200 pt-1 font-semibold')}>
                  <dt className="text-slate-600">{t(`totals.${k}`, { p: pct })}</dt>
                  <dd className="tabular-nums">{k === 'advance' || k === 'retention' ? `− ${fmtMoney(v.totals![k], cur)}` : fmtMoney(v.totals![k], cur)}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">{t('totals.other')}</dt>
                <dd className="tabular-nums">
                  {editable ? (
                    <NumInput
                      value={other}
                      onChange={(x) => {
                        setOther(x);
                        setDirty(true);
                      }}
                      className="w-36 rounded-md border-0 px-2 py-1 text-right text-sm ring-1 ring-inset ring-slate-300"
                    />
                  ) : (
                    `− ${fmtMoney(v.totals.otherDeductions, cur)}`
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-3 text-slate-600">
                <dt>{t('totals.deductions')}</dt>
                <dd className="tabular-nums">− {fmtMoney(v.totals.deductions, cur)}</dd>
              </div>
              <div className="flex justify-between gap-3 rounded-lg bg-emerald-50 px-2 py-1.5 text-base font-bold text-emerald-800">
                <dt>{t('totals.payable')}</dt>
                <dd className="tabular-nums">
                  <Money value={v.totals.payable} currency={cur} />
                </dd>
              </div>
              {v.deductions.advanceRemaining != null && v.deductions.advanceRemaining > 0 && <p className="no-print text-right text-xs text-slate-400">{t('totals.advanceLeft', { v: fmtMoney(v.deductions.advanceRemaining, cur) })}</p>}
            </dl>
          </div>
        )}

        <div className="sign-block mt-6 grid grid-cols-2 gap-6 text-xs lg:grid-cols-4">
          {(
            [
              ['client', stepName('approve')],
              ['techSupervisor', stepName('check', 'tech_supervisor')],
              ['chiefEngineer', stepName('check', 'chief_engineer')],
              ['director', undefined],
            ] as const
          ).map(([k, s]) => (
            <div key={k}>
              <div className="font-semibold">{t(`sign.${k}`)}</div>
              <div className="mt-1 text-slate-600">{s?.userName ?? ' '}</div>
              <div className="mt-6 border-b border-slate-400" />
              <div className="mt-1 flex justify-between text-slate-400">
                <span>{t('sign.signature')}</span>
                <span>
                  {t('sign.date')}: {s ? fmtDateTime(s.at).slice(0, 10) : '____________'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {rejectOpen && <RejectModal path={path} onClose={() => setRejectOpen(false)} />}
    </>
  );
}

function RejectModal({ path, onClose }: { path: string; onClose: () => void }) {
  const { t } = useTranslation('acts');
  const p = useProject();
  const [comment, setComment] = useState('');
  const go = useAction(() => api.post(`${path}/reject`, { comment }), { invalidate: [`${p.base}/acts`, '/notifications'], success: t('msg.rejected'), onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={t('msg.rejectTitle')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button variant="danger" onClick={() => go.mutate()} loading={go.isPending} disabled={!comment.trim()}>
            {t('act.reject')}
          </Button>
        </>
      }
    >
      <Field label={t('msg.rejectComment')}>
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} autoFocus />
      </Field>
    </Modal>
  );
}
