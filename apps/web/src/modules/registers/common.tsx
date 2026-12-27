/**
 * Small helpers shared by the control modules (quality, registers, governance, risks, stakeholders).
 */
import { Camera, Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Role } from '@exact/shared';
import { Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useProject } from '@/project/ProjectContext';

export interface Member {
  id: string;
  userId: string;
  partyId: string | null;
  side: string;
  roles: Role[];
  approvals: string[];
  user: { id: string; name: string; email: string; title: string | null; orgId: string };
}

/** Project members (for owner / assignee pickers). */
export function useMembers() {
  const p = useProject();
  const q = useApi<Member[]>(`${p.base}/members`);
  return q.data ?? [];
}

export function MemberSelect({ value, onChange, placeholder, roles, className, required }: { value: string | null | undefined; onChange: (v: string | null) => void; placeholder?: string; roles?: Role[]; className?: string; required?: boolean }) {
  const { t } = useTranslation();
  const members = useMembers();
  const list = roles ? members.filter((m) => m.roles.some((r) => roles.includes(r))) : members;
  return (
    <Select
      className={className}
      required={required}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
      placeholder={placeholder ?? t('common.select')}
      options={list.map((m) => ({ value: m.userId, label: `${m.user.name} · ${m.roles.map((r) => t(`roles.${r}`)).join(', ')}` }))}
    />
  );
}

export interface Attachment {
  id: string;
  fileName: string;
  mime: string;
  size: number;
}

/** Camera-first file picker (accept images; on phones opens the camera). Uploads via the files API. */
export function PhotoButton({ entity, entityId, onUploaded, label, accept = 'image/*', capture = true, className }: { entity: string; entityId?: string; onUploaded: (a: Attachment) => void; label?: string; accept?: string; capture?: boolean; className?: string }) {
  const p = useProject();
  const { t } = useTranslation();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={accept}
        {...(capture ? { capture: 'environment' as const } : {})}
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          try {
            const a = await api.upload<Attachment>(`${p.base}/files?entity=${entity}${entityId ? `&entityId=${entityId}` : ''}`, f);
            onUploaded(a);
          } finally {
            setBusy(false);
          }
        }}
      />
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className={className ?? 'inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50'}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
        {label ?? t('actions.upload')}
      </button>
    </>
  );
}

/**
 * Wrap an API call so module-specific error codes (`errors.<code>` in the module namespace) become the toast text.
 * useAction's toast falls back to the error message when the common namespace has no such code.
 */
export function withErrors<A, R>(t: unknown, fn: (a: A) => Promise<R>) {
  const tr = t as (k: string, o: { defaultValue: string }) => string;
  return async (a: A) => {
    try {
      return await fn(a);
    } catch (e) {
      if (e instanceof ApiError) e.message = String(tr(`errors.${e.code}`, { defaultValue: e.message }));
      throw e;
    }
  };
}

/** URL of an uploaded file (served inline). */
export const fileUrl = (base: string, id: string) => `/api${base}/files/${id}`;

/** Recurrence / priority / issue-kind tone helpers. */
export const PRIORITY_TONE: Record<string, 'slate' | 'blue' | 'yellow' | 'red'> = { low: 'slate', normal: 'blue', high: 'yellow', urgent: 'red' };
export const ISSUE_KIND_TONE: Record<string, 'slate' | 'blue' | 'yellow' | 'red' | 'purple'> = { defect: 'yellow', question: 'blue', rfi: 'purple', safety_violation: 'red', incident: 'red' };
