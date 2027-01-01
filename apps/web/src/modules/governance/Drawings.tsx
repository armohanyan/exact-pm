/** Drawings register (Վ-7): on site only the current revision is shown; older ones stay in the archive. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, ExternalLink, FilePlus2, Info, Plus } from 'lucide-react';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Select, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { tf } from './tf';
import { fileUrl, PhotoButton, withErrors, type Attachment } from '@/modules/registers/common';

interface Revision {
  id: string;
  rev: string;
  attachmentId: string | null;
  isCurrent: boolean;
  note: string | null;
  uploadedByName: string | null;
  createdAt: string;
}
interface Drawing {
  id: string;
  code: string;
  title: string;
  discipline: string | null;
  current: Revision | null;
  archive: Revision[];
}

const DISCIPLINES = ['AR', 'KR', 'OV', 'VK', 'EL', 'GP'];

export function DrawingsTab() {
  const p = useProject();
  const { t } = useTranslation('governance');
  const q = useApi<{ canEdit: boolean; items: Drawing[] }>(`${p.base}/governance/drawings`);
  const [showArchive, setShowArchive] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [revFor, setRevFor] = useState<Drawing | null>(null);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorBox error={q.error} />;
  const { canEdit, items } = q.data;
  const disc = (d: string | null) => (d ? t(`dwg.disciplines.${d}`, { defaultValue: d }) : '—');
  const fileLink = (r: Revision) =>
    r.attachmentId ? (
      <a href={fileUrl(p.base, r.attachmentId)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
        <ExternalLink className="size-3.5" /> {t('dwg.open')}
      </a>
    ) : (
      <span className="text-xs text-slate-400">{t('dwg.noFile')}</span>
    );
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 size-3.5 shrink-0" />{t('dwg.hint')}</p>
        <div className="flex gap-2">
          <Button variant="secondary" icon={<Archive className="size-4" />} onClick={() => setShowArchive((x) => !x)}>{showArchive ? t('dwg.hideArchive') : t('dwg.showArchive')}</Button>
          {canEdit && <Button icon={<Plus className="size-4" />} onClick={() => setAddOpen(true)}>{t('dwg.add')}</Button>}
        </div>
      </div>
      {items.length === 0 ? (
        <Card><Empty>{t('dwg.empty')}</Empty></Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((d) => (
            <Card key={d.id} bodyClassName="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-slate-400">{d.code} · {disc(d.discipline)}</div>
                  <div className="font-semibold text-slate-800">{d.title}</div>
                </div>
                {d.current ? <Badge tone="green">{t('dwg.rev')} {d.current.rev}</Badge> : <Badge>{t('dwg.noCurrent')}</Badge>}
              </div>
              {d.current && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-slate-500">{fmtDate(d.current.createdAt)}{d.current.uploadedByName ? ` · ${d.current.uploadedByName}` : ''}</span>
                  {fileLink(d.current)}
                </div>
              )}
              {d.current?.note && <p className="mt-1 text-xs text-slate-500">{d.current.note}</p>}
              {showArchive && d.archive.length > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-2">
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t('dwg.archive')}</div>
                  <ul className="space-y-1">
                    {d.archive.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span className="line-through">{t('dwg.rev')} {r.rev} · {fmtDate(r.createdAt)}{r.note ? ` · ${r.note}` : ''}</span>
                        {fileLink(r)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {canEdit && (
                <div className="mt-3">
                  <Button size="sm" variant="secondary" icon={<FilePlus2 className="size-3.5" />} onClick={() => setRevFor(d)}>{t('dwg.addRev')}</Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {addOpen && <AddDrawingModal onClose={() => setAddOpen(false)} />}
      {revFor && <AddRevisionModal drawing={revFor} onClose={() => setRevFor(null)} />}
    </>
  );
}

function AddDrawingModal({ onClose }: { onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('governance');
  const tc = useTranslation().t;
  const [f, setF] = useState({ code: '', title: '', discipline: 'AR' });
  const save = useAction(withErrors(tf(t), () => api.post(`${p.base}/governance/drawings`, f)), { invalidate: [`${p.base}/governance/drawings`], success: tc('common.saved'), onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={t('dwg.add')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button disabled={!f.code.trim() || !f.title.trim()} loading={save.isPending} onClick={() => save.mutate()}>{tc('actions.save')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('dwg.code')}><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="KR-07" /></Field>
          <Field label={t('dwg.discipline')}>
            <Select value={f.discipline} onChange={(e) => setF({ ...f, discipline: e.target.value })} options={DISCIPLINES.map((d) => ({ value: d, label: `${d} · ${t(`dwg.disciplines.${d}`)}` }))} />
          </Field>
        </div>
        <Field label={t('dwg.titleField')}><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function AddRevisionModal({ drawing, onClose }: { drawing: Drawing; onClose: () => void }) {
  const p = useProject();
  const { t } = useTranslation('governance');
  const tc = useTranslation().t;
  const [rev, setRev] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<Attachment | null>(null);
  const save = useAction(withErrors(tf(t), () => api.post(`${p.base}/governance/drawings/${drawing.id}/revisions`, { rev, note: note || null, attachmentId: file?.id ?? null })), {
    invalidate: [`${p.base}/governance/drawings`],
    success: tc('common.saved'),
    onSuccess: onClose,
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={`${t('dwg.addRev')} — ${drawing.code}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button disabled={!rev.trim()} loading={save.isPending} onClick={() => save.mutate()}>{tc('actions.save')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t('dwg.rev')}><Input value={rev} onChange={(e) => setRev(e.target.value)} placeholder={drawing.current ? `${drawing.current.rev}+1` : 'A'} /></Field>
        <Field label={t('dwg.note')}><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Field label={t('dwg.file')}>
          <div className="flex flex-wrap items-center gap-2">
            <PhotoButton entity="drawing" entityId={drawing.id} accept="application/pdf,image/*" capture={false} label={t('dwg.attach')} onUploaded={setFile} />
            {file && <Badge tone="green">{t('dwg.attached')}: {file.fileName}</Badge>}
          </div>
        </Field>
      </div>
    </Modal>
  );
}
