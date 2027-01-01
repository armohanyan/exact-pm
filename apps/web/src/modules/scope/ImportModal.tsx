import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Download, FileSpreadsheet } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Modal, Stat } from '@/components/ui';
import { api, download } from '@/lib/api';
import { errorText, useAction } from '@/lib/hooks';
import { fmtNum } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';

interface ImportRow {
  row: number;
  packageCode: string;
  packageName: string | null;
  code: string;
  name: string;
  unit: string;
  qty: number;
  qtyFormula: string | null;
  rateCode: string;
  newPackage?: boolean;
  incomplete?: boolean;
  warnings?: string[];
  [k: string]: unknown;
}
interface Preview {
  fileName: string;
  rows: ImportRow[];
  errors: { row: number; column: string | null; code: string; value?: string | null }[];
  conflicts: { row: number; rateCode: string; existing: Record<string, unknown>; incoming: Record<string, unknown>; fields: string[] }[];
  materialConflicts: { row: number; code: string; existingPrice: number; incomingPrice: number }[];
  summary: { rows: number; valid: number; invalid: number; conflicts: number; newPackages: string[] };
}

/** Ծ-4, Ֆ-16 … Ֆ-18: Excel import with a preview, per-row errors and keep/replace decisions for rate differences. */
export function ImportModal({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation('scope');
  const p = useProject();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, 'keep' | 'replace'>>({});
  const upload = async (file: File) => {
    setBusy(true);
    try {
      const r = await api.upload<Preview>(`${p.base}/scope/import/preview`, file);
      setPreview(r);
      setDecisions({});
    } catch (e) {
      toast.error(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };
  const bad = new Set(preview?.errors.map((e) => e.row) ?? []);
  const commit = useAction(
    () =>
      api.post<{ lines: number; ratesCreated: number; ratesReplaced: number; materialsCreated: number }>(`${p.base}/scope/import/commit`, {
        fileName: preview!.fileName,
        rows: preview!.rows.filter((r) => !bad.has(r.row)).map(({ newPackage: _n, incomplete: _i, warnings: _w, ...r }) => r),
        decisions,
      }),
    {
      invalidate: [`${p.base}/scope`, `${p.base}/finance`, `${p.base}/schedule`, '/norm-base'],
      onSuccess: (r) => {
        toast.success(t('import.result', r));
        onClose();
      },
    },
  );
  const fieldLabel = (k: string) => t(`import.fields.${k}`, { defaultValue: k });
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t('import.title')}
      footer={
        preview && (
          <>
            <Button variant="secondary" onClick={() => setPreview(null)}>
              {t('actions.back')}
            </Button>
            <Button onClick={() => commit.mutate()} loading={commit.isPending} disabled={preview.summary.valid === 0}>
              {t('import.commit', { n: preview.summary.valid })}
            </Button>
          </>
        )
      }
    >
      {!preview ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{t('import.intro')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => void download(`${p.base}/scope/import/template.xlsx?lang=${i18n.language}`, 'BOQ_import_template.xlsx')}>
              {t('actions.template')}
            </Button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700">
              <FileSpreadsheet className="size-4" />
              {busy ? t('common.loading') : t('import.choose')}
              <input type="file" accept=".xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
            </label>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="text-sm text-slate-500">{preview.fileName}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label={t('import.rows')} value={preview.summary.rows} />
            <Stat label={t('import.valid')} value={preview.summary.valid} traffic="green" />
            <Stat label={t('import.invalid')} value={preview.summary.invalid} traffic={preview.summary.invalid ? 'red' : undefined} />
            <Stat label={t('import.conflicts')} value={preview.summary.conflicts} traffic={preview.summary.conflicts ? 'yellow' : undefined} />
          </div>
          {preview.summary.newPackages.length > 0 && (
            <div className="text-xs text-slate-600">
              {t('import.newPackages')}: {preview.summary.newPackages.join(', ')}
            </div>
          )}
          {preview.errors.length > 0 && (
            <div>
              <h4 className="mb-1 flex items-center gap-1 text-sm font-semibold text-rose-700">
                <AlertTriangle className="size-4" /> {t('import.errors')} · <span className="font-normal">{t('import.willSkip')}</span>
              </h4>
              <div className="max-h-40 overflow-y-auto rounded-lg ring-1 ring-rose-200">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t('import.row')}</th>
                      <th>{t('import.column')}</th>
                      <th>{t('common.error')}</th>
                      <th>{t('import.value')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.errors.map((e, i) => (
                      <tr key={i}>
                        <td className="num">{e.row}</td>
                        <td>{e.column ?? '—'}</td>
                        <td className="text-rose-700">{t(`import.codes.${e.code}`, { defaultValue: e.code })}</td>
                        <td className="text-slate-500">{e.value ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {(preview.conflicts.length > 0 || preview.materialConflicts.length > 0) && (
            <div>
              <h4 className="mb-1 text-sm font-semibold text-amber-700">{t('import.conflictTitle')}</h4>
              <div className="space-y-2">
                {preview.conflicts.map((c) => (
                  <div key={c.row} className="rounded-lg bg-amber-50 p-3 text-xs ring-1 ring-amber-200">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {t('import.row')} {c.row} · {c.rateCode}
                      </span>
                      <span className="flex gap-3">
                        {(['keep', 'replace'] as const).map((d) => (
                          <label key={d} className="inline-flex items-center gap-1">
                            <input type="radio" name={`d${c.row}`} checked={(decisions[String(c.row)] ?? 'keep') === d} onChange={() => setDecisions({ ...decisions, [String(c.row)]: d })} />
                            {t(`import.${d}`)}
                          </label>
                        ))}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="text-slate-500">
                          <td />
                          {c.fields.map((f) => (
                            <td key={f} className="px-1">
                              {fieldLabel(f)}
                            </td>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(['existing', 'incoming'] as const).map((side) => (
                          <tr key={side}>
                            <td className="pr-2 text-slate-500">{t(`import.${side}`)}</td>
                            {c.fields.map((f) => (
                              <td key={f} className="px-1 tabular-nums">
                                {typeof c[side][f] === 'number' ? fmtNum(c[side][f] as number) : String(c[side][f] ?? '—')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                  </div>
                ))}
                {preview.materialConflicts.map((m, i) => (
                  <div key={i} className="text-xs text-amber-800">
                    {t('import.row')} {m.row}: {t('import.materialConflict', { code: m.code, a: fmtNum(m.existingPrice), b: fmtNum(m.incomingPrice) })}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="max-h-72 overflow-auto rounded-lg ring-1 ring-slate-200">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('import.row')}</th>
                  <th>{t('cols.code')}</th>
                  <th>{t('cols.name')}</th>
                  <th>{t('common.package')}</th>
                  <th>{t('cols.unit')}</th>
                  <th className="num">{t('cols.qty')}</th>
                  <th>{t('import.status')}</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row} className={bad.has(r.row) ? 'bg-rose-50/60' : undefined}>
                    <td className="num">{r.row}</td>
                    <td className="font-mono text-xs">{r.code}</td>
                    <td>{r.name}</td>
                    <td className="whitespace-nowrap">
                      {r.packageCode} {r.newPackage && <Badge tone="blue">{t('import.newPackage')}</Badge>}
                    </td>
                    <td>{t(`units.${r.unit}`, { defaultValue: r.unit })}</td>
                    <td className="num">{fmtNum(r.qty, 4)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {bad.has(r.row) ? <Badge tone="red">{t('import.hasError')}</Badge> : <Badge tone="green">{t('import.ok')}</Badge>}
                        {r.warnings?.map((w) => (
                          <Badge key={w} tone="yellow">
                            {t(`import.warnings.${w}`, { defaultValue: w })}
                          </Badge>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
