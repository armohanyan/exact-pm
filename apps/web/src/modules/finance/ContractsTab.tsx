import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { CONTRACT_DIRECTIONS } from '@exact/shared';
import { Badge, Button, Card, Checkbox, Empty, ErrorBox, Field, Input, Loading, Modal, Money, Progress, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, fmtMoney, fmtNum } from '@/lib/format';
import { useAuth } from '@/auth/AuthContext';
import { useProject } from '@/project/ProjectContext';
import { currencyOptions, DirectionBadge, NumInput, useFxRate } from './shared';

export interface Contract {
  id: string;
  orgId: string;
  projectId: string | null;
  partyId: string | null;
  partyName: string | null;
  no: string;
  title: string;
  counterparty: string;
  direction: 'income' | 'expense';
  viewDirection: 'income' | 'expense';
  level: 'project' | 'program';
  value: number;
  currency: string;
  fxRate: number;
  signedAt: string | null;
  advanceAmount: number;
  advanceRecoveryPct: number;
  retentionPct: number;
  paymentDelayDays: number;
  packageIds: string[];
  status: string;
  valueBase: number;
  approvedActs: number;
  approvedTotal: number;
  approvedPayable: number;
  advanceRecovered: number;
  retentionHeld: number;
  advancePaid: number;
  paid: number;
  outstanding: number;
  progress: number;
}
interface Structure {
  packages: { id: string; code: string; name: string; partyId: string | null }[];
  parties: { id: string; name: string; side: string }[];
}

/** Contracts (Ֆ-11, Ֆ-13) with acts / paid / outstanding / advance per contract (Ֆ-12). */
export function ContractsTab() {
  const { t } = useTranslation('finance');
  const p = useProject();
  const q = useApi<Contract[]>(`${p.base}/finance/contracts`);
  const [edit, setEdit] = useState<Contract | 'new' | null>(null);
  const canEdit = p.can('finance', 'edit');
  const { user } = useAuth();
  const cur = p.project.currency;
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  return (
    <Card
      title={t('tabs.contracts')}
      bodyClassName="p-0"
      actions={
        canEdit && (
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit('new')}>
            {t('contracts.new')}
          </Button>
        )
      }
    >
      {!q.data?.length ? (
        <Empty>{t('contracts.empty')}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('contracts.no')}</th>
                <th className="min-w-[200px]">{t('contracts.title')}</th>
                <th>{t('contracts.direction')}</th>
                <th className="num">{t('contracts.value')}</th>
                <th className="num">{t('contracts.approved')}</th>
                <th className="num">{t('contracts.paid')}</th>
                <th className="num">{t('contracts.outstanding')}</th>
                <th className="num">{t('contracts.advance')}</th>
                <th className="num">{t('contracts.retentionHeld')}</th>
                <th className="min-w-[110px]">{t('contracts.progress')}</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((c) => (
                <tr key={c.id} className={canEdit && c.orgId === user?.orgId ? 'cursor-pointer' : undefined} onClick={() => canEdit && c.orgId === user?.orgId && setEdit(c)}>
                  <td className="whitespace-nowrap font-mono text-xs">{c.no}</td>
                  <td>
                    <div className="font-medium">{c.title}</div>
                    <div className="text-xs text-slate-500">
                      {c.counterparty}
                      {c.partyName && c.partyName !== c.counterparty ? ` · ${c.partyName}` : ''} {c.level === 'program' && <Badge tone="purple">{t('contracts.levels.program')}</Badge>}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {fmtDate(c.signedAt)} · {t('contracts.recovery')} {fmtNum(c.advanceRecoveryPct)} · {t('contracts.retention')} {fmtNum(c.retentionPct)} · {t('contracts.delay')} {c.paymentDelayDays}
                    </div>
                  </td>
                  <td>
                    <DirectionBadge dir={c.viewDirection} />
                  </td>
                  <td className="num">
                    <div>{fmtMoney(c.value, c.currency)}</div>
                    {c.currency !== cur && <div className="text-[11px] text-slate-400">{fmtMoney(c.valueBase, cur)}</div>}
                  </td>
                  <td className="num">
                    <Money value={c.approvedTotal} currency={cur} />
                    <div className="text-[11px] text-slate-400">
                      {c.approvedActs} {t('contracts.acts')}
                    </div>
                  </td>
                  <td className="num">
                    <Money value={c.paid} currency={cur} />
                  </td>
                  <td className="num font-medium">
                    <Money value={c.outstanding} currency={cur} className={c.outstanding > 0 ? 'text-amber-700' : undefined} />
                  </td>
                  <td className="num text-xs">
                    <div>
                      <Money value={c.advancePaid} currency={cur} />
                    </div>
                    <div className="text-slate-400">
                      {t('contracts.advanceRecovered')}: {fmtNum(c.advanceRecovered, 0)}
                    </div>
                  </td>
                  <td className="num">
                    <Money value={c.retentionHeld} currency={cur} />
                  </td>
                  <td>
                    <Progress value={c.progress} tone="green" />
                    <div className="mt-0.5 text-[11px] text-slate-400">{Math.round(c.progress * 100)}%</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <ContractModal contract={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function ContractModal({ contract, onClose }: { contract: Contract | null; onClose: () => void }) {
  const { t } = useTranslation('finance');
  const p = useProject();
  const st = useApi<Structure>(`${p.base}/structure`);
  const [f, setF] = useState({
    level: contract?.level ?? 'project',
    partyId: contract?.partyId ?? '',
    no: contract?.no ?? '',
    title: contract?.title ?? '',
    counterparty: contract?.counterparty ?? '',
    direction: contract?.direction ?? (p.project.kind === 'development' ? 'expense' : 'income'),
    value: contract?.value ?? 0,
    currency: contract?.currency ?? p.project.currency,
    fxRate: contract?.fxRate ?? 1,
    signedAt: contract?.signedAt ?? p.dataDate,
    advanceAmount: contract?.advanceAmount ?? 0,
    advanceRecoveryPct: contract?.advanceRecoveryPct ?? p.project.settings.advanceRecoveryPct,
    retentionPct: contract?.retentionPct ?? p.project.settings.retentionPct,
    paymentDelayDays: contract?.paymentDelayDays ?? p.project.settings.paymentDelayDays,
    packageIds: contract?.packageIds ?? ([] as string[]),
    status: contract?.status ?? 'active',
  });
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const [rateTouched, setRateTouched] = useState(!!contract);
  useFxRate(f.currency, f.signedAt, (r) => !rateTouched && r && set('fxRate', r));
  const inv = [`${p.base}/finance`, `${p.base}/acts`];
  const save = useAction(
    () => {
      const body = { ...f, partyId: f.partyId || null, signedAt: f.signedAt || null, fxRate: f.currency === 'AMD' ? 1 : f.fxRate };
      return contract ? api.patch(`${p.base}/finance/contracts/${contract.id}`, body) : api.post(`${p.base}/finance/contracts`, body);
    },
    { invalidate: inv, success: t('common.saved'), onSuccess: onClose },
  );
  const del = useAction(() => api.del(`${p.base}/finance/contracts/${contract!.id}`), { invalidate: inv, onSuccess: onClose });
  const parties = (st.data?.parties ?? []).filter((x) => x.side !== 'developer');
  const toggle = (id: string) => set('packageIds', f.packageIds.includes(id) ? f.packageIds.filter((x) => x !== id) : [...f.packageIds, id]);
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={contract ? `${t('contracts.edit')} — ${contract.no}` : t('contracts.new')}
      footer={
        <>
          {contract && (
            <Button variant="ghost" className="mr-auto text-rose-600" icon={<Trash2 className="size-4" />} onClick={() => confirm(t('contracts.deleteConfirm')) && del.mutate()}>
              {t('actions.delete')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.no || !f.title || !f.counterparty}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
        <Field label={t('contracts.no')} className="sm:col-span-2">
          <Input value={f.no} onChange={(e) => set('no', e.target.value)} />
        </Field>
        <Field label={t('contracts.title')} className="sm:col-span-4">
          <Input value={f.title} onChange={(e) => set('title', e.target.value)} />
        </Field>
        <Field label={t('contracts.counterparty')} className="sm:col-span-3">
          <Input value={f.counterparty} onChange={(e) => set('counterparty', e.target.value)} />
        </Field>
        <Field label={t('contracts.party')} className="sm:col-span-3">
          <Select
            value={f.partyId}
            onChange={(e) => {
              set('partyId', e.target.value);
              const party = parties.find((x) => x.id === e.target.value);
              if (party && !f.counterparty) set('counterparty', party.name);
            }}
            options={parties.map((x) => ({ value: x.id, label: `${x.name} (${t(`sides.${x.side}`)})` }))}
            placeholder={t('contracts.noParty')}
          />
        </Field>
        <Field label={t('contracts.direction')} className="sm:col-span-2">
          <Select value={f.direction} onChange={(e) => set('direction', e.target.value)} options={CONTRACT_DIRECTIONS.map((d) => ({ value: d, label: t(`dir.${d}`) }))} />
        </Field>
        <Field label={t('contracts.level')} className="sm:col-span-2">
          <Select
            value={f.level}
            onChange={(e) => set('level', e.target.value)}
            options={[{ value: 'project', label: t('contracts.levels.project') }, ...(p.project.programId && p.has('programs') ? [{ value: 'program', label: t('contracts.levels.program') }] : [])]}
          />
        </Field>
        <Field label={t('contracts.signedAt')} className="sm:col-span-2">
          <Input type="date" value={f.signedAt ?? ''} onChange={(e) => set('signedAt', e.target.value)} />
        </Field>
        <Field label={t('contracts.value')} className="sm:col-span-2">
          <NumInput value={f.value} onChange={(v) => set('value', v ?? 0)} />
        </Field>
        <Field label={t('contracts.currency')} className="sm:col-span-2">
          <Select value={f.currency} onChange={(e) => set('currency', e.target.value)} options={currencyOptions} />
        </Field>
        <Field label={t('contracts.fxRate')} className="sm:col-span-2">
          <NumInput
            value={f.currency === 'AMD' ? 1 : f.fxRate}
            disabled={f.currency === 'AMD'}
            onChange={(v) => {
              setRateTouched(true);
              set('fxRate', v ?? 1);
            }}
          />
        </Field>
        <Field label={t('contracts.advance')} className="sm:col-span-2">
          <NumInput value={f.advanceAmount} onChange={(v) => set('advanceAmount', v ?? 0)} />
        </Field>
        <Field label={t('contracts.recovery')} className="sm:col-span-2">
          <NumInput value={f.advanceRecoveryPct} onChange={(v) => set('advanceRecoveryPct', v ?? 0)} />
        </Field>
        <Field label={t('contracts.retention')} className="sm:col-span-2">
          <NumInput value={f.retentionPct} onChange={(v) => set('retentionPct', v ?? 0)} />
        </Field>
        <Field label={t('contracts.delay')} className="sm:col-span-2">
          <NumInput value={f.paymentDelayDays} onChange={(v) => set('paymentDelayDays', Math.round(v ?? 0))} />
        </Field>
        <Field label={t('contracts.status')} className="sm:col-span-2">
          <Select value={f.status} onChange={(e) => set('status', e.target.value)} options={['active', 'closed'].map((s) => ({ value: s, label: t(`contracts.statuses.${s}`) }))} />
        </Field>
      </div>
      <div className="mt-4">
        <div className="mb-1 text-xs font-medium text-slate-600">{t('contracts.packages')}</div>
        <p className="mb-2 text-xs text-slate-400">{f.packageIds.length === 0 && t('contracts.allPackages')}</p>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {(st.data?.packages ?? []).map((pk) => (
            <Checkbox key={pk.id} checked={f.packageIds.includes(pk.id)} onChange={() => toggle(pk.id)} label={`${pk.code} · ${pk.name}`} />
          ))}
        </div>
      </div>
    </Modal>
  );
}
