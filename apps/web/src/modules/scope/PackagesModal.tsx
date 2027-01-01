import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Field, Input, Modal, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useProject } from '@/project/ProjectContext';
import type { Pkg, ScopeData } from './types';

/** Work packages are the sections of the BOQ (Ծ-2); buildings only when the project has several (Ծ-6). */
export function PackagesModal({ data, onClose }: { data: ScopeData; onClose: () => void }) {
  const { t } = useTranslation('scope');
  const p = useProject();
  const [edit, setEdit] = useState<Partial<Pkg> | null>(null);
  const [newBuilding, setNewBuilding] = useState<{ code: string; name: string } | null>(null);
  const inv = [`${p.base}/scope`, `${p.base}/structure`, `${p.base}/finance`, `${p.base}/schedule`];
  const save = useAction(
    (x: Partial<Pkg>) => {
      const body = { code: x.code, name: x.name, buildingId: x.buildingId, partyId: x.partyId || null, sortOrder: x.sortOrder ?? data.packages.length };
      return x.id ? api.patch(`${p.base}/packages/${x.id}`, body) : api.post(`${p.base}/packages`, body);
    },
    { invalidate: inv, success: t('common.saved'), onSuccess: () => setEdit(null) },
  );
  const del = useAction((id: string) => api.del(`${p.base}/packages/${id}`), { invalidate: inv });
  const addB = useAction((b: { code: string; name: string }) => api.post(`${p.base}/buildings`, { ...b, sortOrder: data.buildings.length }), { invalidate: inv, onSuccess: () => setNewBuilding(null) });
  const contractors = data.parties.filter((x) => x.side === 'contractor');
  const bName = (id: string) => data.buildings.find((b) => b.id === id)?.name ?? '';
  return (
    <Modal open wide onClose={onClose} title={t('pkg.title')}>
      {data.singleBuilding && <p className="mb-3 text-xs text-slate-500">{t('pkg.singleBuilding')}</p>}
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>{t('pkg.code')}</th>
              <th>{t('pkg.name')}</th>
              {!data.singleBuilding && <th>{t('pkg.building')}</th>}
              <th>{t('pkg.party')}</th>
              <th className="num">{t('pkg.lines')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.packages.map((x) => (
              <tr key={x.id}>
                <td className="font-mono text-xs">{x.code}</td>
                <td>{x.name}</td>
                {!data.singleBuilding && <td>{bName(x.buildingId)}</td>}
                <td className="text-slate-500">{x.partyName ?? t('pkg.noParty')}</td>
                <td className="num">{data.items.filter((i) => i.packageId === x.id).length}</td>
                <td className="whitespace-nowrap text-right">
                  <button className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={() => setEdit(x)}>
                    <Pencil className="size-4" />
                  </button>
                  <button className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" onClick={() => confirm(t('pkg.deleteConfirm')) && del.mutate(x.id)}>
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEdit({ buildingId: data.buildings[0]?.id, code: '', name: '' })}>
          {t('pkg.add')}
        </Button>
        <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setNewBuilding({ code: `B${data.buildings.length + 1}`, name: '' })}>
          {t('pkg.addBuilding')}
        </Button>
      </div>
      {newBuilding && (
        <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-4">
          <Field label={t('pkg.code')}>
            <Input value={newBuilding.code} onChange={(e) => setNewBuilding({ ...newBuilding, code: e.target.value })} />
          </Field>
          <Field label={t('pkg.name')} className="sm:col-span-2">
            <Input value={newBuilding.name} onChange={(e) => setNewBuilding({ ...newBuilding, name: e.target.value })} />
          </Field>
          <div className="flex items-end">
            <Button onClick={() => addB.mutate(newBuilding)} loading={addB.isPending} disabled={!newBuilding.code || !newBuilding.name}>
              {t('actions.save')}
            </Button>
          </div>
        </div>
      )}
      {edit && (
        <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-6">
          <Field label={t('pkg.code')} className="sm:col-span-1">
            <Input value={edit.code ?? ''} onChange={(e) => setEdit({ ...edit, code: e.target.value })} placeholder="WP-11" />
          </Field>
          <Field label={t('pkg.name')} className="sm:col-span-3">
            <Input value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          </Field>
          <Field label={t('pkg.party')} className="sm:col-span-2">
            <Select value={edit.partyId ?? ''} onChange={(e) => setEdit({ ...edit, partyId: e.target.value || null })} options={contractors.map((c) => ({ value: c.id, label: c.name }))} placeholder={t('pkg.noParty')} />
          </Field>
          {!data.singleBuilding && (
            <Field label={t('pkg.building')} className="sm:col-span-3">
              <Select value={edit.buildingId ?? ''} onChange={(e) => setEdit({ ...edit, buildingId: e.target.value })} options={data.buildings.map((b) => ({ value: b.id, label: `${b.code} · ${b.name}` }))} />
            </Field>
          )}
          <div className="flex items-end gap-2 sm:col-span-3">
            <Button variant="secondary" onClick={() => setEdit(null)}>
              {t('actions.cancel')}
            </Button>
            <Button onClick={() => save.mutate(edit)} loading={save.isPending} disabled={!edit.code || !edit.name || !edit.buildingId}>
              {t('actions.save')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
