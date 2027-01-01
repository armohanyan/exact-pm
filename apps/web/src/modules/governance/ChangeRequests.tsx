/**
 * Change requests (Կ-1 … Կ-10): list, form with live impact preview (Կ-6), detail with decision (Կ-2, Կ-8),
 * date re-confirmation (Կ-7) and close check (Կ-5).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, Info, Plus, Send, Trash2, X } from 'lucide-react';
import { CR_TYPES, UNITS, type CrType } from '@exact/shared';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Money, Select, Textarea, type Tone } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, fmtDateTime, fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { tf } from './tf';
import { withErrors } from '@/modules/registers/common';

/* ── Types (mirror apps/api/src/routes/governance.ts) ── */
interface CrListRow {
  id: string;
  no: number;
  title: string;
  type: CrType;
  status: string;
  impactMoney: number | null;
  impactDays: number;
  requestedByName: string | null;
  linesCount: number;
  canDecide: boolean;
  createdAt: string;
}
interface LineImpact {
  boqItemId: string | null;
  isNew: boolean;
  code: string | null;
  name: string | null;
  unit: string | null;
  oldQty: number;
  newQty: number;
  deltaQty: number;
  unitPrice: number | null;
  unitCost: number | null;
  money: number | null;
  cost: number | null;
  days: number;
}
interface ImpactRes {
  money: number | null;
  cost: number | null;
  days: number;
  lines: LineImpact[];
}
interface ScopeLines {
  items: { id: string; packageId: string; code: string; name: string; unit: string; qty: number; contractUnitPrice: number | null; status: string }[];
  packages: { id: string; code: string; name: string }[];
  rates: { id: string; code: string; name: string; unit: string; contractPrice: number | null }[];
}
interface CrLine {
  id: string;
  boqItemId: string | null;
  packageId: string | null;
  code: string | null;
  name: string | null;
  unit: string | null;
  newQty: number;
  unitPrice: number | null;
  rateId: string | null;
  applied: boolean;
  packageCode: string | null;
  impact: LineImpact | null;
  segments: { id: string; label: string | null; start: string | null; finish: string | null; qty: number }[];
  needsReschedule: boolean | null;
}
interface CrDetail extends Omit<CrListRow, 'linesCount' | 'canDecide'> {
  reason: string | null;
  decidedAt: string | null;
  decisionComment: string | null;
  closedAt: string | null;
  requestedBy: string | null;
  decidedByName: string | null;
  lines: CrLine[];
  impact: { money: number | null; cost: number | null; days: number } | null;
  canDecide: boolean;
  decideBlockedReason: string | null;
  viaDelegation: boolean;
  delegationId: string | null;
  closeCheck: { canClose: boolean; missing: { boqItemId: string; code: string; name: string; reason: string }[] } | null;
  estimateVersion: { id: string; no: number; label: string; createdAt: string } | null;
}

const TYPE_TONE: Record<string, Tone> = { cost_only: 'slate', contract_budget: 'blue', both: 'purple', reserve: 'yellow' };
const CR_STATUS_TONE: Record<string, Tone> = { draft: 'slate', submitted: 'blue', approved: 'green', rejected: 'red', in_progress: 'yellow', closed: 'green' };

export function CrStatus({ status }: { status: string }) {
  const { t } = useTranslation('governance');
  return <Badge tone={CR_STATUS_TONE[status] ?? 'slate'}>{t(`crStatus.${status}`, { defaultValue: status })}</Badge>;
}
const Days = ({ d }: { d: number | null | undefined }) => {
  const { t } = useTranslation();
  if (d == null) return <>—</>;
  return <span className={d > 0 ? 'text-rose-600' : d < 0 ? 'text-emerald-600' : ''}>{d > 0 ? '+' : ''}{d} {t('common.days')}</span>;
};
const Signed = ({ v }: { v: number }) => <span className={v > 0 ? 'text-rose-600' : v < 0 ? 'text-emerald-600' : ''}>{v > 0 ? '+' : ''}{fmtNum(v)}</span>;

/* ───────────── List ───────────── */

export function ChangeRequestList() {
  const p = useProject();
  const { t } = useTranslation('governance');
  const nav = useNavigate();
  const q = useApi<CrListRow[]>(`${p.base}/governance/change-requests`);
  const [open, setOpen] = useState(false);
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  const rows = q.data ?? [];
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 size-3.5 shrink-0" />{t('cr.k7')}</p>
        {p.can('governance', 'edit') && <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>{t('cr.new')}</Button>}
      </div>
      <Card bodyClassName="p-0">
        {rows.length === 0 ? (
          <Empty>{t('cr.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('cr.no')}</th>
                  <th>{t('cr.titleField')}</th>
                  <th>{t('cr.type')}</th>
                  <th>{t('common:common.status')}</th>
                  <th className="num">{t('cr.impactMoney')}</th>
                  <th className="num">{t('cr.impactDays')}</th>
                  <th className="num">{t('cr.linesCount')}</th>
                  <th>{t('cr.requestedBy')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="cursor-pointer" onClick={() => nav(`/p/${p.project.id}/governance/change-requests/${r.id}`)}>
                    <td className="whitespace-nowrap font-medium text-brand-700">CR-{r.no}</td>
                    <td>
                      {r.title}
                      {r.canDecide && <Badge tone="red" className="ml-2">{t('cr.waiting')}</Badge>}
                    </td>
                    <td><Badge tone={TYPE_TONE[r.type]}>{t(`crTypes.${r.type}`)}</Badge></td>
                    <td><CrStatus status={r.status} /></td>
                    <td className="num"><Money value={r.impactMoney} currency={p.project.currency} /></td>
                    <td className="num"><Days d={r.impactDays} /></td>
                    <td className="num">{r.linesCount}</td>
                    <td className="whitespace-nowrap text-slate-500">{r.requestedByName ?? '—'}<div className="text-xs">{fmtDate(r.createdAt)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {open && <CrFormModal onClose={() => setOpen(false)} onSaved={(id) => nav(`/p/${p.project.id}/governance/change-requests/${id}`)} />}
    </>
  );
}

/* ───────────── Form (create / edit) ───────────── */

interface DraftLine {
  key: number;
  kind: 'existing' | 'new';
  boqItemId: string;
  packageId: string;
  code: string;
  name: string;
  unit: string;
  newQty: string;
  unitPrice: string;
  rateId: string;
}
let lineKey = 1;
const emptyLine = (kind: 'existing' | 'new'): DraftLine => ({ key: lineKey++, kind, boqItemId: '', packageId: '', code: '', name: '', unit: 'm2', newQty: '', unitPrice: '', rateId: '' });

function toPayload(l: DraftLine) {
  if (l.kind === 'existing') return { boqItemId: l.boqItemId, newQty: Number(l.newQty) };
  return {
    packageId: l.packageId,
    code: l.code.trim(),
    name: l.name.trim(),
    unit: l.unit,
    newQty: Number(l.newQty),
    unitPrice: l.unitPrice !== '' ? Number(l.unitPrice) : null,
    rateId: l.rateId || null,
  };
}
const lineValid = (l: DraftLine) =>
  l.newQty !== '' && !Number.isNaN(Number(l.newQty)) && Number(l.newQty) >= 0 &&
  (l.kind === 'existing' ? !!l.boqItemId : !!l.packageId && !!l.code.trim() && !!l.name.trim() && !!l.unit && (l.unitPrice !== '' || !!l.rateId));

function BoqLinePicker({ scope, value, onChange }: { scope: ScopeLines; value: string; onChange: (id: string) => void }) {
  const { t } = useTranslation('governance');
  const [qText, setQ] = useState('');
  const pk = new Map(scope.packages.map((x) => [x.id, x.code]));
  const s = qText.trim().toLowerCase();
  const list = scope.items.filter((i) => i.id === value || !s || `${i.code} ${i.name} ${pk.get(i.packageId) ?? ''}`.toLowerCase().includes(s)).slice(0, 300);
  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[10rem_1fr]">
      <Input placeholder={t('cr.searchLine')} value={qText} onChange={(e) => setQ(e.target.value)} />
      <Select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('cr.boqLine')}
        options={list.map((i) => ({ value: i.id, label: `${i.code} · ${i.name}${i.status === 'draft' ? ' (draft)' : ''}` }))}
      />
    </div>
  );
}

export function CrFormModal({ onClose, onSaved, initial }: { onClose: () => void; onSaved: (id: string) => void; initial?: CrDetail }) {
  const p = useProject();
  const { t } = useTranslation('governance');
  const tc = useTranslation().t;
  const scopeQ = useApi<ScopeLines>(`${p.base}/governance/scope-lines`);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [reason, setReason] = useState(initial?.reason ?? '');
  const [type, setType] = useState<CrType>(initial?.type ?? 'both');
  const [lines, setLines] = useState<DraftLine[]>(() =>
    initial
      ? initial.lines.map((l) => ({
          key: lineKey++,
          kind: l.boqItemId && !l.applied ? 'existing' : l.boqItemId ? 'existing' : 'new',
          boqItemId: l.boqItemId ?? '',
          packageId: l.packageId ?? '',
          code: l.code ?? '',
          name: l.name ?? '',
          unit: l.unit ?? 'm2',
          newQty: String(l.newQty),
          unitPrice: l.unitPrice != null ? String(l.unitPrice) : '',
          rateId: l.rateId ?? '',
        }))
      : [emptyLine('existing')],
  );
  const [impact, setImpact] = useState<ImpactRes | null>(null);
  const valid = lines.filter(lineValid);
  const payloadKey = JSON.stringify({ type, lines: valid.map(toPayload) });

  // Կ-6: live (debounced) impact preview
  useEffect(() => {
    if (valid.length === 0) {
      setImpact(null);
      return;
    }
    const h = setTimeout(() => {
      api.post<ImpactRes>(`${p.base}/governance/change-requests/impact`, JSON.parse(payloadKey)).then(setImpact).catch(() => setImpact(null));
    }, 400);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payloadKey, p.base]);

  const save = useAction(
    withErrors(tf(t), () => {
      const body = { title, reason: reason || null, type, lines: valid.map(toPayload) };
      return initial ? api.patch<{ id: string }>(`${p.base}/governance/change-requests/${initial.id}`, body) : api.post<{ id: string }>(`${p.base}/governance/change-requests`, body);
    }),
    { invalidate: [`${p.base}/governance`], success: tc('common.saved'), onSuccess: (r) => { onClose(); onSaved(r.id); } },
  );

  const upd = (key: number, patch: Partial<DraftLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const scope = scopeQ.data;
  const itemById = new Map(scope?.items.map((i) => [i.id, i]) ?? []);
  const impactFor = (l: DraftLine) => {
    const idx = valid.indexOf(l);
    return idx >= 0 ? impact?.lines[idx] : undefined;
  };
  const canSave = title.trim().length >= 2 && valid.length > 0 && valid.length === lines.length;

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={initial ? `CR-${initial.no}` : t('cr.new')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button disabled={!canSave} loading={save.isPending} onClick={() => save.mutate()}>{t('cr.saveDraft')}</Button>
        </>
      }
    >
      {!scope ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_14rem]">
            <Field label={t('cr.titleField')}><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label={t('cr.type')}>
              <Select value={type} onChange={(e) => setType(e.target.value as CrType)} options={CR_TYPES.map((x) => ({ value: x, label: t(`crTypes.${x}`) }))} />
            </Field>
          </div>
          <Field label={t('cr.reason')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('cr.lines')}</div>
            <div className="space-y-3">
              {lines.map((l) => {
                const it = itemById.get(l.boqItemId);
                const im = impactFor(l);
                return (
                  <div key={l.key} className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <Badge tone={l.kind === 'existing' ? 'blue' : 'green'}>{l.kind === 'existing' ? t('cr.existing') : t('cr.newLine')}</Badge>
                      <button className="rounded p-1 text-slate-400 hover:bg-white hover:text-rose-600" title={t('cr.removeLine')} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                        <X className="size-4" />
                      </button>
                    </div>
                    {l.kind === 'existing' ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_9rem]">
                        <Field label={t('cr.boqLine')}>
                          <BoqLinePicker scope={scope} value={l.boqItemId} onChange={(id) => upd(l.key, { boqItemId: id, newQty: l.newQty || String(itemById.get(id)?.qty ?? '') })} />
                        </Field>
                        <Field label={t('cr.newQty')} hint={it ? `${t('cr.currentQty')}: ${fmtNum(it.qty)} ${tc(`units.${it.unit}`, { defaultValue: it.unit })}` : undefined}>
                          <Input type="number" inputMode="decimal" min={0} step="any" value={l.newQty} onChange={(e) => upd(l.key, { newQty: e.target.value })} />
                        </Field>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-6">
                        <Field label={tc('common.package')} className="sm:col-span-2">
                          <Select value={l.packageId} onChange={(e) => upd(l.key, { packageId: e.target.value })} placeholder={tc('common.select')} options={scope.packages.map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }))} />
                        </Field>
                        <Field label={tc('common.code')}><Input value={l.code} onChange={(e) => upd(l.key, { code: e.target.value })} placeholder="02.005" /></Field>
                        <Field label={tc('common.name')} className="sm:col-span-3"><Input value={l.name} onChange={(e) => upd(l.key, { name: e.target.value })} /></Field>
                        <Field label={t('cr.rate')} className="sm:col-span-3">
                          <Select
                            value={l.rateId}
                            onChange={(e) => {
                              const r = scope.rates.find((x) => x.id === e.target.value);
                              upd(l.key, { rateId: e.target.value, ...(r ? { unit: r.unit, unitPrice: r.contractPrice != null ? String(r.contractPrice) : l.unitPrice, name: l.name || r.name } : {}) });
                            }}
                            placeholder={t('cr.noRate')}
                            options={scope.rates.map((r) => ({ value: r.id, label: `${r.code} · ${r.name}` }))}
                          />
                        </Field>
                        <Field label={tc('common.unit')}>
                          <Select value={l.unit} onChange={(e) => upd(l.key, { unit: e.target.value })} options={UNITS.map((u) => ({ value: u, label: tc(`units.${u}`) }))} />
                        </Field>
                        <Field label={tc('common.qty')}>
                          <Input type="number" inputMode="decimal" min={0} step="any" value={l.newQty} onChange={(e) => upd(l.key, { newQty: e.target.value })} />
                        </Field>
                        {p.access.prices.contract && (
                          <Field label={t('cr.unitPrice')}>
                            <Input type="number" inputMode="decimal" min={0} step="any" value={l.unitPrice} onChange={(e) => upd(l.key, { unitPrice: e.target.value })} />
                          </Field>
                        )}
                      </div>
                    )}
                    {im && (
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>{t('cr.deltaQty')}: <Signed v={im.deltaQty} /></span>
                        <span>{t('cr.deltaMoney')}: <Money value={im.money} currency={p.project.currency} /></span>
                        {p.access.prices.cost && <span>{t('cr.deltaCost')}: <Money value={im.cost} currency={p.project.currency} /></span>}
                        <span>{t('cr.days')}: <Days d={im.days} /></span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => setLines((ls) => [...ls, emptyLine('existing')])}>{t('cr.addExisting')}</Button>
              <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => setLines((ls) => [...ls, emptyLine('new')])}>{t('cr.addNew')}</Button>
            </div>
          </div>

          <ImpactPanel impact={impact} />
        </div>
      )}
    </Modal>
  );
}

function ImpactPanel({ impact }: { impact: { money: number | null; cost: number | null; days: number } | null }) {
  const p = useProject();
  const { t } = useTranslation('governance');
  return (
    <div className="rounded-xl bg-brand-50/60 p-3 ring-1 ring-brand-100">
      <div className="text-xs font-semibold uppercase tracking-wide text-brand-800">{t('cr.preview')}</div>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <div className="text-xs text-slate-500">{t('cr.deltaMoney')}</div>
          <div className="text-lg font-semibold"><Money value={impact ? impact.money : 0} currency={p.project.currency} /></div>
        </div>
        {p.access.prices.cost && (
          <div>
            <div className="text-xs text-slate-500">{t('cr.deltaCost')}</div>
            <div className="text-lg font-semibold"><Money value={impact ? impact.cost : 0} currency={p.project.currency} /></div>
          </div>
        )}
        <div>
          <div className="text-xs text-slate-500">{t('cr.impactDays')}</div>
          <div className="text-lg font-semibold"><Days d={impact?.days ?? 0} /></div>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">{t('cr.previewHint')}</p>
    </div>
  );
}

/* ───────────── Detail ───────────── */

export function ChangeRequestDetail() {
  const p = useProject();
  const { crId } = useParams();
  const { t } = useTranslation('governance');
  const tc = useTranslation().t;
  const nav = useNavigate();
  const path = `${p.base}/governance/change-requests/${crId}`;
  const q = useApi<CrDetail>(path);
  const [edit, setEdit] = useState(false);
  const [decision, setDecision] = useState<'approve' | 'reject' | null>(null);
  const [comment, setComment] = useState('');
  const inv = { invalidate: [`${p.base}/governance`, `${p.base}/tasks`] };
  const submit = useAction(withErrors(tf(t), () => api.post(`${path}/submit`)), { ...inv, success: tc('common.saved') });
  const del = useAction(withErrors(tf(t), () => api.del(path)), { ...inv, onSuccess: () => nav(`/p/${p.project.id}/governance/change-requests`) });
  const decide = useAction(withErrors(tf(t), (kind: 'approve' | 'reject') => api.post(`${path}/${kind}`, { comment: comment || null })), {
    ...inv,
    success: tc('common.saved'),
    onSuccess: () => { setDecision(null); setComment(''); },
  });
  const close = useAction(withErrors(tf(t), () => api.post(`${path}/close`)), { ...inv, success: tc('common.saved') });

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const cr = q.data;
  const editable = (cr.status === 'draft' || cr.status === 'rejected') && p.can('governance', 'edit');
  const cur = p.project.currency;

  return (
    <div className="space-y-4">
      <Link to={`/p/${p.project.id}/governance/change-requests`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> {tc('actions.back')}
      </Link>

      <Card
        title={<span className="flex flex-wrap items-center gap-2">CR-{cr.no} · {cr.title} <CrStatus status={cr.status} /> <Badge tone={TYPE_TONE[cr.type]}>{t(`crTypes.${cr.type}`)}</Badge></span>}
        actions={
          <>
            {editable && <Button size="sm" variant="secondary" onClick={() => setEdit(true)}>{tc('actions.edit')}</Button>}
            {editable && <Button size="sm" icon={<Send className="size-3.5" />} loading={submit.isPending} onClick={() => submit.mutate()}>{t('cr.submit')}</Button>}
            {cr.status === 'draft' && p.can('governance', 'edit') && (
              <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => confirm(t('cr.confirmDelete')) && del.mutate()} />
            )}
          </>
        }
      >
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <div className="sm:col-span-3">
            <dt className="text-xs text-slate-500">{t('cr.reason')}</dt>
            <dd className="whitespace-pre-wrap">{cr.reason || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t('cr.requestedBy')}</dt>
            <dd>{cr.requestedByName ?? '—'} <span className="text-slate-400">{fmtDate(cr.createdAt)}</span></dd>
          </div>
          {cr.decidedByName && (
            <div>
              <dt className="text-xs text-slate-500">{t('cr.decidedBy')}</dt>
              <dd>
                {cr.decidedByName} <span className="text-slate-400">{fmtDateTime(cr.decidedAt)}</span>
                {cr.delegationId && <Badge tone="purple" className="ml-1">{t('cr.viaDelegation')}</Badge>}
              </dd>
            </div>
          )}
          {cr.decisionComment && (
            <div>
              <dt className="text-xs text-slate-500">{t('cr.decision')}</dt>
              <dd className="whitespace-pre-wrap">{cr.decisionComment}</dd>
            </div>
          )}
          {cr.estimateVersion && (
            <div>
              <dt className="text-xs text-slate-500">{t('cr.estimateVersion')}</dt>
              <dd><Badge tone="green">v{cr.estimateVersion.no} · {cr.estimateVersion.label}</Badge> <span className="text-slate-400">{fmtDate(cr.estimateVersion.createdAt)}</span></dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-slate-500">{t('cr.impactMoney')}</dt>
            <dd className="font-semibold"><Money value={cr.impactMoney} currency={cur} /></dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t('cr.impactDays')}</dt>
            <dd className="font-semibold"><Days d={cr.impactDays} /></dd>
          </div>
        </dl>
      </Card>

      {/* Decision (Կ-2, Կ-8) */}
      {cr.status === 'submitted' && (
        <Card>
          {cr.canDecide ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-medium text-slate-700">
                {t('cr.waiting')}
                {cr.viaDelegation && <Badge tone="purple" className="ml-2">{t('cr.viaDelegation')}</Badge>}
              </div>
              <div className="flex gap-2">
                <Button variant="danger" icon={<X className="size-4" />} onClick={() => setDecision('reject')}>{t('cr.reject')}</Button>
                <Button variant="success" icon={<Check className="size-4" />} onClick={() => setDecision('approve')}>{t('cr.approve')}</Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">{t(`cr.blocked.${cr.decideBlockedReason ?? 'no_approval_right'}`, { defaultValue: t('cr.blocked.no_approval_right') })}</p>
          )}
        </Card>
      )}

      <Card title={t('cr.lines')} bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{tc('common.code')}</th>
                <th>{tc('common.name')}</th>
                <th>{tc('common.unit')}</th>
                <th className="num">{t('cr.oldQty')}</th>
                <th className="num">{t('cr.newQty')}</th>
                <th className="num">{t('cr.deltaQty')}</th>
                <th className="num">{t('cr.deltaMoney')}</th>
                {p.access.prices.cost && <th className="num">{t('cr.deltaCost')}</th>}
                <th className="num">{t('cr.days')}</th>
              </tr>
            </thead>
            <tbody>
              {cr.lines.map((l) => {
                const im = l.impact;
                return (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap">
                      {im?.code ?? l.code ?? '—'}
                      {!l.boqItemId || im?.isNew ? <Badge tone="green" className="ml-1">{t('cr.newLineSchedule')}</Badge> : null}
                      {l.applied && <Badge tone="slate" className="ml-1">{t('cr.applied')}</Badge>}
                    </td>
                    <td>{im?.name ?? l.name ?? '—'}{l.packageCode && <div className="text-xs text-slate-400">{l.packageCode}</div>}</td>
                    <td>{tc(`units.${im?.unit ?? l.unit}`, { defaultValue: im?.unit ?? l.unit ?? '' })}</td>
                    <td className="num">{im ? fmtNum(im.oldQty) : '—'}</td>
                    <td className="num font-medium">{fmtNum(l.newQty)}</td>
                    <td className="num">{im ? <Signed v={im.deltaQty} /> : '—'}</td>
                    <td className="num">{im ? <Money value={im.money} currency={cur} /> : '—'}</td>
                    {p.access.prices.cost && <td className="num">{im ? <Money value={im.cost} currency={cur} /> : '—'}</td>}
                    <td className="num">{im ? <Days d={im.days} /> : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {cr.impact && <div className="border-t border-slate-100 p-3"><ImpactPanel impact={cr.impact} /></div>}
      </Card>

      {cr.closeCheck && <CloseCheckPanel cr={cr} path={path} onClose={() => close.mutate()} closing={close.isPending} />}

      <p className="flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 size-3.5 shrink-0" />{t('cr.k7')}</p>

      {edit && <CrFormModal initial={cr} onClose={() => setEdit(false)} onSaved={() => q.refetch()} />}
      <Modal
        open={!!decision}
        onClose={() => setDecision(null)}
        title={decision === 'approve' ? t('cr.approve') : t('cr.reject')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDecision(null)}>{tc('actions.cancel')}</Button>
            <Button
              variant={decision === 'approve' ? 'success' : 'danger'}
              loading={decide.isPending}
              disabled={decision === 'reject' && !comment.trim()}
              onClick={() => decision && decide.mutate(decision)}
            >
              {decision === 'approve' ? t('cr.approve') : t('cr.reject')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {cr.impact && <ImpactPanel impact={cr.impact} />}
          <Field label={decision === 'approve' ? t('cr.approveComment') : t('cr.rejectComment')}>
            <Textarea value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
          {decision === 'approve' && <p className="text-xs text-slate-500">{t('cr.k7')}</p>}
        </div>
      </Modal>
    </div>
  );
}

/** Կ-5 / Կ-7: what still blocks closing, with inline date re-confirmation. */
function CloseCheckPanel({ cr, path, onClose, closing }: { cr: CrDetail; path: string; onClose: () => void; closing: boolean }) {
  const p = useProject();
  const { t } = useTranslation('governance');
  const tc = useTranslation().t;
  const check = cr.closeCheck!;
  const initial = useMemo(() => {
    const m: Record<string, { start: string; finish: string }> = {};
    for (const l of cr.lines) if (l.boqItemId) m[l.boqItemId] = { start: l.segments[0]?.start ?? '', finish: l.segments[0]?.finish ?? '' };
    return m;
  }, [cr.lines]);
  const [dates, setDates] = useState(initial);
  useEffect(() => setDates(initial), [initial]);
  const confirmDates = useAction(
    withErrors(tf(t), (boqItemId: string) => api.post(`${path}/confirm-dates`, { lines: [{ boqItemId, start: dates[boqItemId]?.start || null, finish: dates[boqItemId]?.finish || null }] })),
    { invalidate: [`${p.base}/governance`, `${p.base}/schedule`, `${p.base}/scope`], success: tc('common.saved') },
  );
  const canSchedule = p.can('schedule', 'edit');
  return (
    <Card
      title={t('cr.closeCheck')}
      actions={
        <>
          <Link to={`/p/${p.project.id}/tasks`} className="text-xs text-brand-700 hover:underline">{t('cr.pmTask')} →</Link>
          {p.can('governance', 'edit') && cr.status !== 'closed' && (
            <Button size="sm" variant="success" disabled={!check.canClose} loading={closing} onClick={onClose}>{t('cr.close')}</Button>
          )}
        </>
      }
    >
      {check.missing.length === 0 ? (
        <p className="text-sm text-emerald-700">{t('cr.readyToClose')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {check.missing.map((m) => {
            const line = cr.lines.find((l) => l.boqItemId === m.boqItemId);
            const single = (line?.segments.length ?? 0) <= 1;
            const d = dates[m.boqItemId] ?? { start: '', finish: '' };
            return (
              <li key={m.boqItemId + m.reason} className="flex flex-wrap items-end gap-3 py-2.5">
                <div className="min-w-48 flex-1">
                  <div className="text-sm font-medium">{m.code} · {m.name}</div>
                  <Badge tone={m.reason === 'no_dates' ? 'red' : 'yellow'}>{t(`cr.missing.${m.reason}`)}</Badge>
                </div>
                {canSchedule && m.reason !== 'not_applied' && (
                  single ? (
                    <>
                      <Field label={tc('common.start')}>
                        <Input type="date" value={d.start} onChange={(e) => setDates({ ...dates, [m.boqItemId]: { ...d, start: e.target.value } })} />
                      </Field>
                      <Field label={tc('common.finish')}>
                        <Input type="date" value={d.finish} onChange={(e) => setDates({ ...dates, [m.boqItemId]: { ...d, finish: e.target.value } })} />
                      </Field>
                      <Button size="sm" disabled={!d.start || !d.finish} loading={confirmDates.isPending} onClick={() => confirmDates.mutate(m.boqItemId)}>{t('cr.confirmDates')}</Button>
                    </>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">{t('cr.confirmDatesHint')}</span>
                      <Button size="sm" variant="secondary" loading={confirmDates.isPending} onClick={() => confirmDates.mutate(m.boqItemId)}>{t('cr.confirmDates')}</Button>
                    </div>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
