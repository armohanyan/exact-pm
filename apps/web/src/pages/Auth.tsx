import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/auth/AuthContext';
import { Button, Field, Input } from '@/components/ui';

function Shell({ title, children }: { title: string; children: ReactNode }) {
  const { i18n } = useTranslation();
  return (
    <div className="grid grid-cols-1 min-h-full lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-900 via-brand-800 to-brand-600 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" className="size-10" alt="" />
          <span className="text-xl font-semibold">Exact PM</span>
        </div>
        <div>
          <h2 className="text-3xl font-semibold leading-tight">Ծավալից՝ պլան, պլանից՝ փաստ։</h2>
          <p className="mt-3 max-w-md text-brand-100">Scope → estimate → schedule → resources → cash flow. One platform for the construction project manager.</p>
        </div>
        <div className="grid grid-cols-7 gap-1 opacity-70">
          {['Ծավալ', 'Ֆինանսներ', 'Ժամանակացույց', 'Ռեսուրսներ', 'Ռիսկեր', 'Շահակիցներ', 'Կառավարում'].map((d) => (
            <div key={d} className="truncate rounded bg-white/10 px-1 py-2 text-center text-[10px]">
              {d}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col items-center justify-center p-6">
        <div className="mb-6 flex gap-2 text-xs">
          {(['hy', 'ru', 'en'] as const).map((l) => (
            <button key={l} onClick={() => void i18n.changeLanguage(l)} className={i18n.language === l ? 'font-bold text-brand-700' : 'text-slate-400'}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="w-full max-w-sm">
          <h1 className="mb-6 text-2xl font-semibold text-slate-900">{title}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}

const DEMO = [
  ['anna@exact.am', 'Org admin · Exact (portfolio)'],
  ['lilit@exact.am', 'PM · Exact (developer)'],
  ['aram@exact.am', 'Client / director · Exact'],
  ['ruben@norma.am', 'PM · Norma (contractor)'],
  ['tigran@norma.am', 'Site engineer · Norma'],
  ['edgar@techcontrol.am', 'Technical supervisor'],
  ['levon@varpet.am', 'Tier 2 · small contractor'],
  ['davit@renovate.am', 'Tier 1 · free'],
];

export function LoginPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e?: FormEvent, override?: [string, string]) => {
    e?.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api.post('/auth/login', { email: override?.[0] ?? email, password: override?.[1] ?? password });
      await qc.invalidateQueries();
      nav('/');
    } catch (x) {
      setErr(x instanceof ApiError && x.status === 401 ? t('auth.invalid') : t('errors.generic'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={t('auth.title')}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('auth.email')}>
          <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label={t('auth.password')}>
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <Button type="submit" className="w-full" loading={busy}>
          {t('actions.login')}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-500">
        {t('auth.noAccount')}{' '}
        <Link to="/register" className="font-medium text-brand-600">
          {t('actions.register')}
        </Link>
      </p>
      <div className="mt-8 rounded-xl bg-slate-100 p-3">
        <div className="mb-2 text-xs font-semibold text-slate-500">{t('auth.demo')}</div>
        <div className="grid gap-1">
          {DEMO.map(([e, label]) => (
            <button key={e} onClick={() => void submit(undefined, [e, 'Demo1234!'])} className="flex justify-between rounded-lg bg-white px-3 py-1.5 text-left text-xs hover:ring-1 hover:ring-brand-300">
              <span className="font-medium text-slate-700">{e}</span>
              <span className="text-slate-400">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </Shell>
  );
}

export function RegisterPage() {
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [f, setF] = useState({ orgName: '', name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/register', { ...f, locale: i18n.language });
      await qc.invalidateQueries();
      nav('/');
    } catch (x) {
      setErr(x instanceof ApiError ? t(`errors.${x.code}`, { defaultValue: x.message }) : t('errors.generic'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={t('auth.registerTitle')}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('auth.orgName')}>
          <Input value={f.orgName} onChange={(e) => setF({ ...f, orgName: e.target.value })} required minLength={2} />
        </Field>
        <Field label={t('auth.name')}>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} />
        </Field>
        <Field label={t('auth.email')}>
          <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        </Field>
        <Field label={t('auth.password')} hint="≥ 8">
          <Input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={8} />
        </Field>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <Button type="submit" className="w-full" loading={busy}>
          {t('actions.register')}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-500">
        {t('auth.haveAccount')}{' '}
        <Link to="/login" className="font-medium text-brand-600">
          {t('actions.login')}
        </Link>
      </p>
    </Shell>
  );
}

/** Կղ-9: synchronization starts only with both sides' consent — the invited party accepts. */
export function InvitePage() {
  const { token } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!user) {
    return (
      <Shell title={t('auth.inviteTitle')}>
        <p className="text-sm text-slate-600">
          <Link className="text-brand-600" to={`/login?next=/invite/${token}`}>{t('actions.login')}</Link> / <Link className="text-brand-600" to="/register">{t('actions.register')}</Link>
        </p>
      </Shell>
    );
  }
  return (
    <Shell title={t('auth.inviteTitle')}>
      <Button
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await api.post<{ projectId: string }>('/auth/accept-invite', { token });
            nav(`/p/${r.projectId}`);
          } catch {
            setErr(t('errors.generic'));
          } finally {
            setBusy(false);
          }
        }}
      >
        {t('auth.acceptInvite')}
      </Button>
      {err && <p className="mt-3 text-sm text-rose-600">{err}</p>}
    </Shell>
  );
}
