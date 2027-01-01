import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Checkbox, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, fmtMoney, fmtNum } from '@/lib/format';
import { qs } from '@/lib/api';
import { currencyOptions, NumInput, unitOptions, useFinanceErrors } from '@/modules/finance/shared';

interface Material {
  id: string;
  code: string;
  name: string;
  unit: string;
  price: number;
  currency: string;
  updatedAt: string;
}
interface Rate {
  id: string;
  code: string;
  name: string;
  unit: string;
  projectId: string | null;
  laborCost: number;
  machineCost: number;
  materialCostOverride: number | null;
  contractPrice: number | null;
  laborHours: number | null;
  machineHours: number | null;
  incomplete: boolean;
  source: string | null;
  materials: { materialId: string; norm: number; code: string; name: string; unit: string; price: number }[];
  materialCost: number;
  costTotal: number;
  usedIn: number;
}
interface ProjectLite {
  id: string;
  code: string;
  name: string;
}

/** Organization norm base (Մ-7, Ֆ-1, Ֆ-7, Ֆ-10, Ֆ-17). */
export function NormBasePage() {
  useFinanceErrors();
  const { t } = useTranslation('normbase');
  const [tab, setTab] = useState<'rates' | 'materials'>('rates');
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'rates', label: t('tabs.rates') }, { value: 'materials', label: t('tabs.materials') }]} />
      {tab === 'rates' ? <Rates /> : <Materials />}
    </>
  );
}

function Rates() {
  const { t } = useTranslation('normbase');
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('');
  const [projectId, setProjectId] = useState('');
  const [incomplete, setIncomplete] = useState(false);
  const projects = useApi<ProjectLite[]>('/norm-base/projects');
  const rates = useApi<Rate[]>(`/norm-base/rates${qs({ q, scope: projectId ? undefined : scope, projectId, incomplete: incomplete || undefined })}`, { placeholderData: (x) => x });
  const [edit, setEdit] = useState<Rate | 'new' | null>(null);
  const pName = (id: string | null) => projects.data?.find((p) => p.id === id)?.code ?? '';
  return (
    <Card bodyClassName="p-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-2.5 size-4 text-slate-400" />
          <Input className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('filters.search')} />
        </div>
        <Select className="w-auto" value={scope} onChange={(e) => setScope(e.target.value)} placeholder={t('filters.allScopes')} options={[{ value: 'org', label: t('filters.org') }, { value: 'project', label: t('filters.project') }]} />
        <Select className="w-auto" value={projectId} onChange={(e) => setProjectId(e.target.value)} placeholder={t('rate.orgBase')} options={(projects.data ?? []).map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }))} />
        <Checkbox label={t('filters.incomplete')} checked={incomplete} onChange={(e) => setIncomplete(e.target.checked)} />
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit('new')}>
          {t('rate.new')}
        </Button>
      </div>
      {rates.isLoading ? (
        <Loading />
      ) : rates.error ? (
        <ErrorBox error={rates.error} />
      ) : !rates.data?.length ? (
        <Empty>{t('empty')}</Empty>
      ) : (
        <div className="max-h-[70vh] overflow-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('cols.code')}</th>
                <th className="min-w-[200px]">{t('cols.name')}</th>
                <th>{t('cols.unit')}</th>
                <th className="num">{t('cols.labor')}</th>
                <th className="num">{t('cols.material')}</th>
                <th className="num">{t('cols.machine')}</th>
                <th className="num">{t('cols.cost')}</th>
                <th className="num">{t('cols.contract')}</th>
                <th className="num">{t('cols.laborHours')}</th>
                <th className="num">{t('cols.machineHours')}</th>
                <th className="num">{t('cols.used')}</th>
                <th>{t('cols.source')}</th>
              </tr>
            </thead>
            <tbody>
              {rates.data.map((r) => (
                <tr key={r.id} className="cursor-pointer" onClick={() => setEdit(r)}>
                  <td className="whitespace-nowrap font-mono text-xs">{r.code}</td>
                  <td>
                    {r.name}
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {r.incomplete && <Badge tone="yellow">{t('badges.incomplete')}</Badge>}
                      {r.projectId && <Badge tone="purple">{`${t('badges.project')}: ${pName(r.projectId)}`}</Badge>}
                    </div>
                  </td>
                  <td>{t(`units.${r.unit}`, { defaultValue: r.unit })}</td>
                  <td className="num">{fmtNum(r.laborCost)}</td>
                  <td className="num" title={r.materials.map((m) => `${m.code} × ${m.norm}`).join(', ')}>
                    {fmtNum(r.materialCost)}
                  </td>
                  <td className="num">{fmtNum(r.machineCost)}</td>
                  <td className="num font-medium">{fmtNum(r.costTotal)}</td>
                  <td className="num">{fmtNum(r.contractPrice)}</td>
                  <td className="num">{fmtNum(r.laborHours, 3)}</td>
                  <td className="num">{fmtNum(r.machineHours, 3)}</td>
                  <td className="num">{r.usedIn}</td>
                  <td className="max-w-[180px] truncate text-xs text-slate-400">{r.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <RateModal rate={edit === 'new' ? null : edit} projects={projects.data ?? []} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function RateModal({ rate, projects, onClose }: { rate: Rate | null; projects: ProjectLite[]; onClose: () => void }) {
  const { t } = useTranslation('normbase');
  const mats = useApi<Material[]>('/norm-base/materials');
  const [f, setF] = useState({
    code: rate?.code ?? '',
    name: rate?.name ?? '',
    unit: rate?.unit ?? 'm3',
    projectId: rate?.projectId ?? '',
    laborCost: rate?.laborCost ?? 0,
    machineCost: rate?.machineCost ?? 0,
    materialCostOverride: rate?.materialCostOverride ?? null,
    contractPrice: rate?.contractPrice ?? null,
    laborHours: rate?.laborHours ?? null,
    machineHours: rate?.machineHours ?? null,
    materials: rate?.materials.map((m) => ({ materialId: m.materialId, norm: m.norm })) ?? ([] as { materialId: string; norm: number }[]),
  });
  const [overrideProject, setOverrideProject] = useState('');
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const matCost = useMemo(() => f.materials.reduce((a, m) => a + m.norm * (mats.data?.find((x) => x.id === m.materialId)?.price ?? 0), 0), [f.materials, mats.data]);
  const total = (f.laborCost ?? 0) + (f.machineCost ?? 0) + (f.materials.length ? matCost : (f.materialCostOverride ?? 0));
  const save = useAction(
    () => {
      const body = { ...f, projectId: f.projectId || null, materials: f.materials.filter((m) => m.materialId && m.norm > 0) };
      return rate ? api.patch(`/norm-base/rates/${rate.id}`, body) : api.post('/norm-base/rates', body);
    },
    { invalidate: ['/norm-base'], success: t('common.saved'), onSuccess: onClose },
  );
  const del = useAction(() => api.del(`/norm-base/rates/${rate!.id}`), { invalidate: ['/norm-base'], onSuccess: onClose });
  const override = useAction(() => api.post(`/norm-base/rates/${rate!.id}/override`, { projectId: overrideProject }), {
    invalidate: ['/norm-base'],
    onSuccess: () => {
      toast.success(t('common.saved'));
      onClose();
    },
  });
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={rate ? `${t('rate.edit')} — ${rate.code}` : t('rate.new')}
      footer={
        <>
          {rate && rate.usedIn === 0 && (
            <Button variant="ghost" className="mr-auto text-rose-600" icon={<Trash2 className="size-4" />} onClick={() => confirm(t('rate.deleteConfirm')) && del.mutate()}>
              {t('actions.delete')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.code || !f.name}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      {rate && <p className="mb-3 rounded-lg bg-slate-50 p-2 text-xs text-slate-500">{t('rate.frozenHint')}</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
        <Field label={t('cols.code')} className="sm:col-span-2">
          <Input value={f.code} onChange={(e) => set('code', e.target.value)} />
        </Field>
        <Field label={t('cols.name')} className="sm:col-span-4">
          <Input value={f.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label={t('cols.unit')} className="sm:col-span-2">
          <Select value={f.unit} onChange={(e) => set('unit', e.target.value)} options={unitOptions(t)} />
        </Field>
        <Field label={t('rate.project')} className="sm:col-span-4">
          <Select value={f.projectId} onChange={(e) => set('projectId', e.target.value)} options={projects.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }))} placeholder={t('rate.orgBase')} />
        </Field>
        <Field label={t('rate.laborCost')} className="sm:col-span-2">
          <NumInput value={f.laborCost} onChange={(v) => set('laborCost', v ?? 0)} />
        </Field>
        <Field label={t('rate.machineCost')} className="sm:col-span-2">
          <NumInput value={f.machineCost} onChange={(v) => set('machineCost', v ?? 0)} />
        </Field>
        <Field label={t('rate.contractPrice')} className="sm:col-span-2">
          <NumInput value={f.contractPrice} onChange={(v) => set('contractPrice', v)} />
        </Field>
        <Field label={t('rate.laborHours')} className="sm:col-span-2" hint={f.laborHours == null ? t('rate.incompleteHint') : undefined}>
          <NumInput value={f.laborHours} onChange={(v) => set('laborHours', v)} />
        </Field>
        <Field label={t('rate.machineHours')} className="sm:col-span-2">
          <NumInput value={f.machineHours} onChange={(v) => set('machineHours', v)} />
        </Field>
        {f.materials.length === 0 && (
          <Field label={t('rate.materialOverride')} className="sm:col-span-2">
            <NumInput value={f.materialCostOverride} onChange={(v) => set('materialCostOverride', v)} />
          </Field>
        )}
      </div>
      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-700">{t('rate.norms')}</h4>
          <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => set('materials', [...f.materials, { materialId: '', norm: 1 }])}>
            {t('rate.addNorm')}
          </Button>
        </div>
        {f.materials.map((m, i) => {
          const mat = mats.data?.find((x) => x.id === m.materialId);
          return (
            <div key={i} className="mb-2 grid grid-cols-12 items-center gap-2">
              <Select
                className="col-span-7"
                value={m.materialId}
                onChange={(e) => set('materials', f.materials.map((x, k) => (k === i ? { ...x, materialId: e.target.value } : x)))}
                options={(mats.data ?? []).map((x) => ({ value: x.id, label: `${x.code} · ${x.name} (${fmtNum(x.price)}/${t(`units.${x.unit}`)})` }))}
                placeholder={t('rate.material')}
              />
              <div className="col-span-2">
                <NumInput value={m.norm} onChange={(v) => set('materials', f.materials.map((x, k) => (k === i ? { ...x, norm: v ?? 0 } : x)))} />
              </div>
              <div className="col-span-2 text-right text-xs tabular-nums text-slate-500">{mat ? fmtNum(m.norm * mat.price) : ''}</div>
              <button className="col-span-1 rounded p-1 text-slate-400 hover:text-rose-600" onClick={() => set('materials', f.materials.filter((_, k) => k !== i))}>
                <Trash2 className="size-4" />
              </button>
            </div>
          );
        })}
        <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sm">
          <div className="text-xs text-slate-500">{t('rate.materialCost')}</div>
          <div className="mt-1 flex justify-between font-medium">
            <span>{t('rate.total')}</span>
            <span className="tabular-nums">{fmtMoney(total)}</span>
          </div>
        </div>
      </div>
      {rate && !rate.projectId && (
        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
          <Field label={t('rate.overrideFor')} className="min-w-[220px] flex-1">
            <Select value={overrideProject} onChange={(e) => setOverrideProject(e.target.value)} options={projects.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }))} placeholder={t('common.select')} />
          </Field>
          <Button variant="secondary" disabled={!overrideProject} loading={override.isPending} onClick={() => override.mutate()}>
            {t('rate.override')}
          </Button>
        </div>
      )}
    </Modal>
  );
}

function Materials() {
  const { t } = useTranslation('normbase');
  const [q, setQ] = useState('');
  const mats = useApi<Material[]>(`/norm-base/materials${qs({ q })}`, { placeholderData: (x) => x });
  const [edit, setEdit] = useState<Material | 'new' | null>(null);
  return (
    <Card bodyClassName="p-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-2.5 size-4 text-slate-400" />
          <Input className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('filters.search')} />
        </div>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit('new')}>
          {t('material.new')}
        </Button>
      </div>
      <p className="px-3 pt-2 text-xs text-slate-400">{t('material.single')}</p>
      {mats.isLoading ? (
        <Loading />
      ) : !mats.data?.length ? (
        <Empty>{t('empty')}</Empty>
      ) : (
        <div className="max-h-[70vh] overflow-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('cols.code')}</th>
                <th>{t('cols.name')}</th>
                <th>{t('cols.unit')}</th>
                <th className="num">{t('cols.price')}</th>
                <th>{t('cols.updated')}</th>
              </tr>
            </thead>
            <tbody>
              {mats.data.map((m) => (
                <tr key={m.id} className="cursor-pointer" onClick={() => setEdit(m)}>
                  <td className="font-mono text-xs">{m.code}</td>
                  <td>{m.name}</td>
                  <td>{t(`units.${m.unit}`, { defaultValue: m.unit })}</td>
                  <td className="num">{fmtMoney(m.price, m.currency)}</td>
                  <td className="text-xs text-slate-400">{fmtDate(m.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <MaterialModal material={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function MaterialModal({ material, onClose }: { material: Material | null; onClose: () => void }) {
  const { t } = useTranslation('normbase');
  const [f, setF] = useState({ code: material?.code ?? '', name: material?.name ?? '', unit: material?.unit ?? 'pcs', price: material?.price ?? 0, currency: material?.currency ?? 'AMD' });
  const save = useAction(() => (material ? api.patch(`/norm-base/materials/${material.id}`, f) : api.post('/norm-base/materials', f)), { invalidate: ['/norm-base'], success: t('common.saved'), onSuccess: onClose });
  const del = useAction(() => api.del(`/norm-base/materials/${material!.id}`), { invalidate: ['/norm-base'], onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={material ? t('material.edit') : t('material.new')}
      footer={
        <>
          {material && (
            <Button variant="ghost" className="mr-auto text-rose-600" icon={<Trash2 className="size-4" />} onClick={() => confirm(t('material.deleteConfirm')) && del.mutate()}>
              {t('actions.delete')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!f.code || !f.name}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t('cols.code')}>
          <Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
        </Field>
        <Field label={t('cols.unit')}>
          <Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} options={unitOptions(t)} />
        </Field>
        <Field label={t('cols.name')} className="sm:col-span-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={t('cols.price')}>
          <NumInput value={f.price} onChange={(v) => setF({ ...f, price: v ?? 0 })} />
        </Field>
        <Field label={t('cols.currency')}>
          <Select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })} options={currencyOptions} />
        </Field>
      </div>
    </Modal>
  );
}
