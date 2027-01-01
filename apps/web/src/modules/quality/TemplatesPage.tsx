import { Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthContext';
import { Badge, Button, Card, Checkbox, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import type { Template } from './ChecklistsPage';

const KINDS = ['quality', 'safety_daily', 'safety_weekly'] as const;

/** Organization-level checklist templates (apply to every project of the organization). */
export function TemplatesPage() {
  const { t } = useTranslation('quality');
  const { user } = useAuth();
  const admin = !!user?.isOrgAdmin;
  const q = useApi<Template[]>('/checklist-templates');
  const [edit, setEdit] = useState<Partial<Template> | null>(null);
  const del = useAction((id: string) => api.del(`/checklist-templates/${id}`), { invalidate: ['/checklist-templates'] });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  return (
    <>
      <PageHeader
        title={t('templates.title')}
        subtitle={t('templates.subtitle')}
        actions={
          admin && (
            <Button icon={<Plus className="size-4" />} onClick={() => setEdit({ kind: 'quality', name: '', items: [], isGate: false })}>
              {t('templates.add')}
            </Button>
          )
        }
      />
      {!admin && <p className="mb-4 text-sm text-slate-500">🔒 {t('templates.readOnly')}</p>}
      {KINDS.map((k) => {
        const list = (q.data ?? []).filter((x) => x.kind === k);
        if (!list.length) return null;
        return (
          <section key={k} className="mb-6">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{t(`kinds.${k}`)}</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {list.map((tpl) => (
                <Card
                  key={tpl.id}
                  title={
                    <span className="flex flex-wrap items-center gap-2">
                      {tpl.name}
                      {tpl.isGate && (
                        <Badge tone="yellow">
                          <Lock className="size-3" /> {t('gate')}
                        </Badge>
                      )}
                    </span>
                  }
                  actions={
                    admin && (
                      <>
                        <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEdit(tpl)} />
                        <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5 text-rose-600" />} onClick={() => confirm(t('templates.confirmDelete')) && del.mutate(tpl.id)} />
                      </>
                    )
                  }
                >
                  <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
                    {tpl.items.map((it, i) => (
                      <li key={i}>{it}</li>
                    ))}
                  </ol>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
      {edit && <EditModal tpl={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function EditModal({ tpl, onClose }: { tpl: Partial<Template>; onClose: () => void }) {
  const { t } = useTranslation('quality');
  const [kind, setKind] = useState(tpl.kind ?? 'quality');
  const [name, setName] = useState(tpl.name ?? '');
  const [isGate, setIsGate] = useState(!!tpl.isGate);
  const [items, setItems] = useState((tpl.items ?? []).join('\n'));
  const save = useAction(
    () => {
      const body = { kind, name, isGate, items: items.split('\n').map((x) => x.trim()).filter(Boolean) };
      return tpl.id ? api.patch(`/checklist-templates/${tpl.id}`, body) : api.post('/checklist-templates', body);
    },
    { invalidate: ['/checklist-templates'], onSuccess: onClose, success: t('common.saved') },
  );
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={tpl.id ? tpl.name : t('templates.add')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button loading={save.isPending} disabled={!name.trim() || !items.trim()} onClick={() => save.mutate()}>
            {t('actions.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label={t('common.type')}>
            <Select value={kind} onChange={(e) => setKind(e.target.value as Template['kind'])} options={KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
          </Field>
          <Field label={t('common.name')} className="sm:col-span-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>
        <Checkbox label={t('templates.isGate')} checked={isGate} onChange={(e) => setIsGate(e.target.checked)} />
        <Field label={t('templates.items')} hint={t('templates.itemsHint')}>
          <Textarea rows={10} value={items} onChange={(e) => setItems(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
