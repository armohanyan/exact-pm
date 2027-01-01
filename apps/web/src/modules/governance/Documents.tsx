/** Optional documents (PMBOK templates) — may stay empty without affecting anything. */
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Eye, FileText, Pencil } from 'lucide-react';
import { OPTIONAL_DOC_TYPES } from '@exact/shared';
import { Button, Card, cx, ErrorBox, Loading, Select, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDateTime } from '@/lib/format';
import { useProject } from '@/project/ProjectContext';
import { tf } from './tf';
import { withErrors } from '@/modules/registers/common';

interface Doc {
  type: string;
  content: string;
  updatedAt: string | null;
  updatedByName: string | null;
}

/** Inline **bold** → React nodes (text is rendered as text, never as HTML). */
function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>));
}

/** Tiny, safe markdown: #/##/### headings, "-"/"*" bullets, "1." numbered lists, **bold**, paragraphs. */
export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) out.push(<p key={out.length} className="my-2 leading-relaxed">{inline(para.join(' '))}</p>);
    para = [];
  };
  const flushList = () => {
    if (list) {
      const items = list.items.map((x, i) => <li key={i}>{inline(x)}</li>);
      out.push(list.ordered ? <ol key={out.length} className="my-2 list-decimal space-y-1 pl-6">{items}</ol> : <ul key={out.length} className="my-2 list-disc space-y-1 pl-6">{items}</ul>);
    }
    list = null;
  };
  for (const raw of lines) {
    const l = raw.trimEnd();
    const h = /^(#{1,3})\s+(.*)$/.exec(l);
    const b = /^\s*[-*]\s+(.*)$/.exec(l);
    const n = /^\s*\d+[.)]\s+(.*)$/.exec(l);
    if (h) {
      flushPara();
      flushList();
      const cls = h[1].length === 1 ? 'mt-4 mb-2 text-lg font-semibold' : h[1].length === 2 ? 'mt-3 mb-1.5 text-base font-semibold' : 'mt-3 mb-1 text-sm font-semibold';
      out.push(<div key={out.length} className={cls}>{inline(h[2])}</div>);
    } else if (b || n) {
      flushPara();
      const ordered = !b;
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push((b ?? n)![1]);
    } else if (!l.trim()) {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(l.trim());
    }
  }
  flushPara();
  flushList();
  return <div className="text-sm text-slate-700">{out}</div>;
}

export function DocumentsTab() {
  const p = useProject();
  const { t } = useTranslation('governance');
  const tc = useTranslation().t;
  const path = `${p.base}/governance/documents`;
  const q = useApi<Doc[]>(path);
  const [type, setType] = useState<string>(OPTIONAL_DOC_TYPES[0]);
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [text, setText] = useState('');
  const doc = q.data?.find((d) => d.type === type);
  useEffect(() => {
    setText(doc?.content ?? '');
    setMode(doc?.content ? 'view' : 'edit');
  }, [type, doc?.content]);
  const save = useAction(withErrors(tf(t), () => api.put(`${path}/${type}`, { content: text })), { invalidate: [path], success: tc('common.saved'), onSuccess: () => setMode('view') });
  const canEdit = p.can('governance', 'edit');
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  const docs = q.data ?? [];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[16rem_1fr]">
      <div className="lg:hidden">
        <Select value={type} onChange={(e) => setType(e.target.value)} options={OPTIONAL_DOC_TYPES.map((x) => ({ value: x, label: t(`docs.types.${x}`) }))} />
      </div>
      <nav className="hidden space-y-0.5 lg:block">
        {OPTIONAL_DOC_TYPES.map((x) => {
          const filled = !!docs.find((d) => d.type === x)?.content.trim();
          return (
            <button
              key={x}
              onClick={() => setType(x)}
              className={cx('flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm', type === x ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-600 hover:bg-slate-100')}
            >
              {filled ? <CheckCircle2 className="size-4 shrink-0 text-emerald-500" /> : <FileText className="size-4 shrink-0 text-slate-300" />}
              <span className="truncate">{t(`docs.types.${x}`)}</span>
            </button>
          );
        })}
      </nav>
      <Card
        title={t(`docs.types.${type}`)}
        actions={
          canEdit && (
            <div className="flex gap-1">
              <Button size="sm" variant={mode === 'edit' ? 'primary' : 'secondary'} icon={<Pencil className="size-3.5" />} onClick={() => setMode('edit')}>{t('docs.edit')}</Button>
              <Button size="sm" variant={mode === 'view' ? 'primary' : 'secondary'} icon={<Eye className="size-3.5" />} onClick={() => setMode('view')}>{t('docs.preview')}</Button>
            </div>
          )
        }
      >
        <p className="mb-1 text-sm text-slate-600">{t(`docs.guide.${type}`)}</p>
        <p className="mb-3 text-xs text-slate-400">{t('docs.optional')}</p>
        {mode === 'edit' && canEdit ? (
          <>
            <Textarea rows={16} className="font-mono text-[13px]" value={text} onChange={(e) => setText(e.target.value)} placeholder={`# ${t(`docs.types.${type}`)}\n\n- …`} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-400">{t('docs.markdownHint')}</span>
              <Button loading={save.isPending} disabled={text === (doc?.content ?? '')} onClick={() => save.mutate()}>{tc('actions.save')}</Button>
            </div>
          </>
        ) : text.trim() ? (
          <Markdown text={text} />
        ) : (
          <p className="py-6 text-center text-sm text-slate-400">{t('docs.empty')}</p>
        )}
        {doc?.updatedAt && doc.content && (
          <p className="mt-4 border-t border-slate-100 pt-2 text-xs text-slate-400">
            {t('docs.updated')}: {fmtDateTime(doc.updatedAt)}{doc.updatedByName ? ` · ${doc.updatedByName}` : ''}
          </p>
        )}
      </Card>
    </div>
  );
}
