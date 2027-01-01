/** One day of the daily log (Վ-5): mobile-first form — weather, notes, obstacles, labour, machinery, quantities, photos. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Cloud, CloudRain, HardHat, Plus, Snowflake, Sun, ThermometerSnowflake, ThermometerSun, Trash2, Truck, Wind, Ruler } from 'lucide-react';
import { Button, Field, Input, Loading, Modal, Money, Select, Spinner, Textarea, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { useModAction } from '@/lib/hooks';

export const WEATHER_ICON: Record<string, ReactNode> = {
  sunny: <Sun className="size-4 text-amber-500" />,
  cloudy: <Cloud className="size-4 text-slate-500" />,
  rain: <CloudRain className="size-4 text-sky-600" />,
  snow: <Snowflake className="size-4 text-sky-400" />,
  wind: <Wind className="size-4 text-teal-600" />,
  frost: <ThermometerSnowflake className="size-4 text-indigo-500" />,
  heat: <ThermometerSun className="size-4 text-rose-500" />,
};

export interface LogMeta {
  packages: { id: string; code: string; name: string }[];
  items: { id: string; code: string; name: string; unit: string; packageId: string }[];
  weather: string[];
  dataDate: string;
  currency: string;
  pricesCost: boolean;
  canEdit: boolean;
}
interface Entry {
  id?: string | null;
  kind: 'labor' | 'machine' | 'work';
  packageId: string;
  boqItemId?: string | null;
  description?: string | null;
  count?: number | null;
  hours?: number | null;
  cost?: number | null;
  qty?: number | null;
}
interface DayData {
  log: { id: string; date: string; weather: string | null; temperature: number | null; notes: string | null; obstacles: string | null; createdByName: string | null } | null;
  entries: (Entry & { id: string })[];
}
interface FileRow {
  id: string;
  fileName: string;
  mime: string;
}

const num = (v: string) => (v === '' ? null : Number(v));

export function DayEditor({ date, meta, onClose }: { date: string; meta: LogMeta; onClose: () => void }) {
  const { t } = useTranslation('dailylog');
  const p = useProject();
  const D = `${p.base}/daily-log`;
  const q = useApi<DayData>(`${D}/by-date/${date}`);
  const [weather, setWeather] = useState<string | null>(null);
  const [temperature, setTemperature] = useState('');
  const [notes, setNotes] = useState('');
  const [obstacles, setObstacles] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [logId, setLogId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const ro = !meta.canEdit;

  useEffect(() => {
    if (!q.data || loaded) return;
    const l = q.data.log;
    setWeather(l?.weather ?? null);
    setTemperature(l?.temperature != null ? String(l.temperature) : '');
    setNotes(l?.notes ?? '');
    setObstacles(l?.obstacles ?? '');
    setEntries(q.data.entries.map((e) => ({ ...e })));
    setLogId(l?.id ?? null);
    setLoaded(true);
  }, [q.data, loaded]);

  const save = useModAction(
    'dailylog',
    () =>
      api.put<{ id: string }>(`${D}/by-date/${date}`, {
        weather,
        temperature: temperature === '' ? null : Math.round(Number(temperature)),
        notes: notes || null,
        obstacles: obstacles || null,
        entries: entries
          .filter((e) => e.packageId && (e.kind !== 'work' || (e.boqItemId && (e.qty ?? 0) > 0)))
          .map((e) => ({ ...e, cost: meta.pricesCost ? (e.cost ?? null) : null })),
      }),
    {
      invalidate: [D, `${p.base}/finance`, `${p.base}/dashboard`],
      success: t('saved'),
      onSuccess: (r) => {
        setLogId(r.id);
        setLoaded(false); // reload entries with server ids / estimated costs
      },
    },
  );
  const del = useModAction('dailylog', () => api.del(`${D}/logs/${logId}`), { invalidate: [D], success: t('deleted'), onSuccess: onClose });

  const add = (kind: Entry['kind']) => setEntries([...entries, { kind, packageId: entries.at(-1)?.packageId ?? meta.packages[0]?.id ?? '', count: kind === 'labor' ? 1 : null, hours: kind === 'work' ? null : 8, qty: null }]);
  const upd = (i: number, patch: Partial<Entry>) => setEntries(entries.map((e, k) => (k === i ? { ...e, ...patch } : e)));
  const rm = (i: number) => setEntries(entries.filter((_, k) => k !== i));
  const pkgOptions = meta.packages.map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }));

  const section = (kind: Entry['kind'], icon: ReactNode, title: string) => {
    const rows = entries.map((e, i) => ({ e, i })).filter((x) => x.e.kind === kind);
    return (
      <section className="rounded-xl bg-slate-50 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">{icon} {title}</h4>
          {!ro && (
            <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => add(kind)}>
              {t('add')}
            </Button>
          )}
        </div>
        {kind === 'work' && <p className="mb-2 text-xs text-slate-400">{t('workHint')}</p>}
        <div className="space-y-2">
          {rows.map(({ e, i }) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-lg bg-white p-2 ring-1 ring-slate-200 sm:grid-cols-12">
              <Select className="col-span-2 sm:col-span-4" disabled={ro} value={e.packageId} onChange={(ev) => upd(i, { packageId: ev.target.value, boqItemId: null })} options={pkgOptions} />
              {kind === 'work' ? (
                <>
                  <Select className="col-span-2 sm:col-span-5" disabled={ro} value={e.boqItemId ?? ''} placeholder={t('boqLine')} onChange={(ev) => upd(i, { boqItemId: ev.target.value || null })} options={meta.items.filter((x) => x.packageId === e.packageId).map((x) => ({ value: x.id, label: `${x.code} ${x.name} (${t(`common:units.${x.unit}`, { defaultValue: x.unit })})` }))} />
                  <Input className="sm:col-span-2" type="number" inputMode="decimal" step="any" min="0" disabled={ro} placeholder={t('qty')} value={e.qty ?? ''} onChange={(ev) => upd(i, { qty: num(ev.target.value) })} />
                </>
              ) : (
                <>
                  <Input className="col-span-2 sm:col-span-3" disabled={ro} placeholder={kind === 'labor' ? t('crewPh') : t('descriptionPh')} value={e.description ?? ''} onChange={(ev) => upd(i, { description: ev.target.value })} />
                  {kind === 'labor' ? (
                    <Input className="sm:col-span-1" type="number" inputMode="numeric" min="0" disabled={ro} title={t('workers')} placeholder={t('workers')} value={e.count ?? ''} onChange={(ev) => upd(i, { count: num(ev.target.value), hours: ev.target.value ? Number(ev.target.value) * 8 : e.hours })} />
                  ) : null}
                  <Input className={kind === 'labor' ? 'sm:col-span-1' : 'sm:col-span-2'} type="number" inputMode="decimal" step="any" min="0" disabled={ro} title={t('hours')} placeholder={t('hours')} value={e.hours ?? ''} onChange={(ev) => upd(i, { hours: num(ev.target.value) })} />
                  {meta.pricesCost ? (
                    <Input className="sm:col-span-2" type="number" inputMode="decimal" step="any" min="0" disabled={ro} title={t('cost')} placeholder={t('cost')} value={e.cost ?? ''} onChange={(ev) => upd(i, { cost: num(ev.target.value) })} />
                  ) : (
                    <span className="hidden sm:col-span-2 sm:block" />
                  )}
                </>
              )}
              {!ro && (
                <button onClick={() => rm(i)} className="justify-self-end rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:col-span-1">
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          ))}
        </div>
        {kind !== 'work' && !meta.pricesCost && rows.length > 0 && <p className="mt-1 text-xs text-slate-400">{t('costAuto')}</p>}
      </section>
    );
  };

  const laborCost = entries.filter((e) => e.kind === 'labor').reduce((a, e) => a + (e.cost ?? 0), 0);
  const machineCost = entries.filter((e) => e.kind === 'machine').reduce((a, e) => a + (e.cost ?? 0), 0);

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t('logFor', { date: fmtDate(date) })}
      footer={
        <>
          {logId && !ro && (
            <Button variant="ghost" className="mr-auto text-rose-600" loading={del.isPending} onClick={() => window.confirm(t('deleteConfirm')) && del.mutate()}>
              {t('common:actions.delete')}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>{t('common:actions.close')}</Button>
          {!ro && <Button loading={save.isPending} onClick={() => save.mutate()}>{t('common:actions.save')}</Button>}
        </>
      }
    >
      {q.isLoading || !loaded ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          {q.data?.log?.createdByName && <p className="text-xs text-slate-400">{t('author')}: {q.data.log.createdByName}</p>}
          <div>
            <div className="mb-1 text-xs font-medium text-slate-600">{t('weather.label')}</div>
            <div className="flex flex-wrap gap-1.5">
              {meta.weather.map((w) => (
                <button
                  key={w}
                  disabled={ro}
                  onClick={() => setWeather(weather === w ? null : w)}
                  className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ring-1 transition', weather === w ? 'bg-brand-50 font-medium text-brand-700 ring-brand-400' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}
                >
                  {WEATHER_ICON[w]} {t(`weather.${w}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[140px_1fr]">
            <Field label={t('temperature')}>
              <Input type="number" inputMode="numeric" disabled={ro} value={temperature} onChange={(e) => setTemperature(e.target.value)} />
            </Field>
            <Field label={t('notes')}>
              <Textarea rows={2} disabled={ro} placeholder={t('notesPh')} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
          <Field label={t('obstacles')}>
            <Textarea rows={2} disabled={ro} placeholder={t('obstaclesPh')} value={obstacles} onChange={(e) => setObstacles(e.target.value)} className={obstacles ? 'ring-amber-300' : ''} />
          </Field>
          {section('labor', <HardHat className="size-4" />, t('labor'))}
          {section('machine', <Truck className="size-4" />, t('machine'))}
          {section('work', <Ruler className="size-4" />, t('work'))}
          {meta.pricesCost && (laborCost > 0 || machineCost > 0) && (
            <div className="flex flex-wrap justify-end gap-4 text-sm text-slate-600">
              <span>{t('labor')}: <Money value={laborCost} currency={meta.currency} /></span>
              <span>{t('machine')}: <Money value={machineCost} currency={meta.currency} /></span>
            </div>
          )}
          <Photos logId={logId} readOnly={ro} />
        </div>
      )}
    </Modal>
  );
}

function Photos({ logId, readOnly }: { logId: string | null; readOnly: boolean }) {
  const { t } = useTranslation('dailylog');
  const p = useProject();
  const path = logId ? `${p.base}/files?entity=daily_log&entityId=${logId}` : null;
  const files = useApi<FileRow[]>(path);
  const input = useRef<HTMLInputElement>(null);
  const upload = useModAction('dailylog', (f: File) => api.upload(`${p.base}/files?entity=daily_log&entityId=${logId}`, f), { invalidate: [`${p.base}/files`, `${p.base}/daily-log`], success: t('uploaded') });
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Camera className="size-4" /> {t('photos')}</h4>
        {logId && !readOnly && (
          <>
            <input
              ref={input}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload.mutate(f);
                e.target.value = '';
              }}
            />
            <Button size="sm" variant="secondary" icon={upload.isPending ? <Spinner className="size-4" /> : <Camera className="size-4" />} onClick={() => input.current?.click()}>
              {t('addPhoto')}
            </Button>
          </>
        )}
      </div>
      {!logId ? (
        <p className="text-xs text-slate-400">{t('photosAfterSave')}</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {(files.data ?? []).map((f) => (
            <a key={f.id} href={`/api${p.base}/files/${f.id}`} target="_blank" rel="noreferrer" className="block aspect-[4/3] overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200">
              {f.mime.startsWith('image/') ? <img src={`/api${p.base}/files/${f.id}`} alt={f.fileName} loading="lazy" className="size-full object-cover" /> : <span className="p-2 text-xs">{f.fileName}</span>}
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
