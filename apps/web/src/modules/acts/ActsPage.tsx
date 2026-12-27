import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, ShieldOff } from 'lucide-react';
import { Gate } from '@/components/Gate';
import { Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Money, PageHeader, Select, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, fmtMonth } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { useFinanceErrors } from '@/modules/finance/shared';

export interface ActListRow {
  id: string;
  no: number;
  period: string;
  status: string;
  partyId: string | null;
  partyName: string | null;
  contractId: string | null;
  contractNo: string | null;
  approvedAt: string | null;
  total: number | null;
  payable: number | null;
  lastStep: { step: string; role: string; at: string } | null;
}
interface Options {
  parties: { id: string; name: string; onPlatform: boolean }[];
  contracts: { id: string; no: string; title: string; partyId: string | null; counterparty: string }[];
}

/** The act page is reachable with execution OR finance access (menu: execution/acts, alt finance). */
export function ActsAccess({ children }: { children: React.ReactNode }) {
  const p = useProject();
  const { t } = useTranslation();
  if (!p.can('execution') && !p.can('finance'))
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
        <ShieldOff className="mx-auto mb-3 size-8 text-slate-400" />
        <p className="text-sm text-slate-600">{t('common.forbidden')}</p>
      </div>
    );
  return <Gate feature="acts">{children}</Gate>;
}

export function ActsPage() {
  return (
    <ActsAccess>
      <ActsList />
    </ActsAccess>
  );
}

function ActsList() {
  useFinanceErrors();
  const { t } = useTranslation('acts');
  const p = useProject();
  const nav = useNavigate();
  const q = useApi<ActListRow[]>(`${p.base}/acts`);
  const [party, setParty] = useState('');
  const [open, setOpen] = useState(false);
  const canEdit = p.can('execution', 'edit') || p.can('finance', 'edit');
  const cur = p.project.currency;
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  const parties = [...new Map((q.data ?? []).filter((a) => a.partyId).map((a) => [a.partyId!, a.partyName ?? ''])).entries()];
  const rows = (q.data ?? []).filter((a) => !party || a.partyId === party);
  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={t('subtitle')}
        actions={
          canEdit && (
            <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>
              {t('list.new')}
            </Button>
          )
        }
      />
      <Card
        bodyClassName="p-0"
        title={t('title')}
        actions={parties.length > 1 && <Select className="w-auto" value={party} onChange={(e) => setParty(e.target.value)} options={parties.map(([id, n]) => ({ value: id, label: n }))} placeholder={t('list.all')} />}
      >
        {!rows.length ? (
          <Empty>{t('list.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('list.no')}</th>
                  <th>{t('list.period')}</th>
                  <th>{t('list.party')}</th>
                  <th>{t('list.contract')}</th>
                  <th>{t('list.status')}</th>
                  <th className="num">{t('list.total')}</th>
                  <th className="num">{t('list.payable')}</th>
                  <th>{t('list.lastStep')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="cursor-pointer" onClick={() => nav(a.id)}>
                    <td className="font-medium">#{a.no}</td>
                    <td className="whitespace-nowrap">{fmtMonth(a.period)}</td>
                    <td>{a.partyName ?? '—'}</td>
                    <td className="font-mono text-xs">{a.contractNo ?? '—'}</td>
                    <td>
                      <StatusBadge status={a.status} />
                    </td>
                    <td className="num">
                      <Money value={a.total} currency={cur} />
                    </td>
                    <td className="num font-medium">
                      <Money value={a.payable} currency={cur} />
                    </td>
                    <td className="whitespace-nowrap text-xs text-slate-500">{a.lastStep ? `${t(`steps.${a.lastStep.step}`)} · ${fmtDate(a.lastStep.at)}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {open && <NewActModal onClose={() => setOpen(false)} />}
    </>
  );
}

function NewActModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('acts');
  const p = useProject();
  const nav = useNavigate();
  const opts = useApi<Options>(`${p.base}/acts/options`);
  const [period, setPeriod] = useState(p.dataDate.slice(0, 7));
  const [contractId, setContractId] = useState('');
  const [partyId, setPartyId] = useState('');
  const create = useAction(() => api.post<{ id: string }>(`${p.base}/acts`, { period, contractId: contractId || null, partyId: partyId || null }), {
    invalidate: [`${p.base}/acts`],
    onSuccess: (a) => nav(a.id),
  });
  const contract = opts.data?.contracts.find((c) => c.id === contractId);
  const offPlatform = opts.data?.parties.find((x) => x.id === (contract?.partyId ?? partyId) && !x.onPlatform);
  return (
    <Modal
      open
      onClose={onClose}
      title={t('create.title')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={() => create.mutate()} loading={create.isPending} disabled={!/^\d{4}-\d{2}$/.test(period)}>
            {t('create.create')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t('create.period')}>
          <Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
        </Field>
        <Field label={t('create.contract')}>
          <Select
            value={contractId}
            onChange={(e) => {
              setContractId(e.target.value);
              const c = opts.data?.contracts.find((x) => x.id === e.target.value);
              if (c?.partyId) setPartyId(c.partyId);
            }}
            options={(opts.data?.contracts ?? []).map((c) => ({ value: c.id, label: `${c.no} · ${c.counterparty}` }))}
            placeholder={t('create.noContract')}
          />
        </Field>
        <Field label={t('create.party')}>
          <Select
            value={contract?.partyId ?? partyId}
            disabled={!!contract?.partyId}
            onChange={(e) => setPartyId(e.target.value)}
            options={(opts.data?.parties ?? []).map((x) => ({ value: x.id, label: `${x.name}${x.onPlatform ? '' : ` (${t('create.offPlatform')})`}` }))}
            placeholder="—"
          />
        </Field>
        {offPlatform && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{t('create.offPlatformHint')}</p>}
      </div>
    </Modal>
  );
}
