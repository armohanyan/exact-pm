import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Banknote,
  Bell,
  BookOpen,
  Briefcase,
  CalendarRange,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileSignature,
  FolderKanban,
  Gauge,
  Layers,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  NotebookPen,
  Package,
  Settings,
  ShieldAlert,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import type { Feature, Module } from '@exact/shared';
import { useAuth } from '@/auth/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDateTime } from '@/lib/format';
import { cx } from '@/components/ui';
import { ProjectProvider, useProject, type Project } from '@/project/ProjectContext';

interface Program {
  id: string;
  code: string;
  name: string;
}

function LanguageSwitch() {
  const { i18n } = useTranslation();
  return (
    <div className="flex overflow-hidden rounded-lg ring-1 ring-slate-200">
      {(['hy', 'ru', 'en'] as const).map((l) => (
        <button
          key={l}
          onClick={() => {
            void i18n.changeLanguage(l);
            void api.patch('/auth/me', { locale: l }).catch(() => {});
          }}
          className={cx('px-2 py-1 text-xs font-semibold uppercase', i18n.language === l ? 'bg-brand-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50')}
        >
          {l === 'hy' ? 'Հայ' : l}
        </button>
      ))}
    </div>
  );
}

function Notifications() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const q = useApi<{ id: string; text: string; link: string | null; read: boolean; createdAt: string }[]>('/notifications', { refetchInterval: 60_000 });
  const readAll = useAction(() => api.post('/notifications/read-all'), { invalidate: ['/notifications'] });
  const unread = q.data?.filter((n) => !n.read).length ?? 0;
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={t('common.notifications')}>
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-xl bg-white shadow-lg ring-1 ring-slate-200">
          <div className="flex items-center justify-between border-b px-4 py-2 text-sm font-semibold">
            {t('common.notifications')}
            {unread > 0 && (
              <button className="text-xs font-normal text-brand-600" onClick={() => readAll.mutate()}>
                {t('common.markAllRead')}
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {(q.data ?? []).length === 0 && <p className="p-4 text-sm text-slate-400">{t('common.noNotifications')}</p>}
            {q.data?.map((n) => (
              <Link key={n.id} to={n.link ?? '#'} onClick={() => setOpen(false)} className={cx('block border-b border-slate-50 px-4 py-2.5 text-sm hover:bg-slate-50', !n.read && 'bg-brand-50/50')}>
                <div>{n.text}</div>
                <div className="mt-0.5 text-xs text-slate-400">{fmtDateTime(n.createdAt)}</div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Մ-2: the level is always visible at the very top — Portfolio › Program › Project. */
function Breadcrumb() {
  const { t } = useTranslation();
  const { projectId, programId } = useParams();
  const { org } = useAuth();
  const navigate = useNavigate();
  const projects = useApi<Project[]>('/projects');
  const programs = useApi<Program[]>('/programs');
  const project = projects.data?.find((p) => p.id === projectId);
  const program = programs.data?.find((p) => p.id === (programId ?? project?.programId));
  const multi = (org?.plan ?? 1) >= 3;
  return (
    <nav className="flex min-w-0 items-center gap-1 text-sm">
      {multi && (
        <>
          <Link to="/" className={cx('rounded px-1.5 py-0.5 hover:bg-slate-100', !program && !project ? 'font-semibold text-slate-900' : 'text-slate-500')}>
            <span className="hidden text-[10px] uppercase tracking-wide text-slate-400 sm:block">{t('levels.portfolio')}</span>
            {org?.name}
          </Link>
          {program && (
            <>
              <ChevronRight className="size-4 shrink-0 text-slate-300" />
              <Link to={`/programs/${program.id}`} className={cx('truncate rounded px-1.5 py-0.5 hover:bg-slate-100', !project ? 'font-semibold text-slate-900' : 'text-slate-500')}>
                <span className="hidden text-[10px] uppercase tracking-wide text-slate-400 sm:block">{t('levels.program')}</span>
                {program.code}
              </Link>
            </>
          )}
        </>
      )}
      {projectId && (
        <>
          {multi && <ChevronRight className="size-4 shrink-0 text-slate-300" />}
          <div className="min-w-0 px-1.5">
            <span className="hidden text-[10px] uppercase tracking-wide text-slate-400 sm:block">{t('levels.project')}</span>
            <select
              value={projectId}
              onChange={(e) => navigate(`/p/${e.target.value}`)}
              className="max-w-[60vw] truncate border-0 bg-transparent p-0 pr-6 text-sm font-semibold text-slate-900 focus:ring-0 sm:max-w-xs"
            >
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
    </nav>
  );
}

function TopBar({ onMenu }: { onMenu?: () => void }) {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/95 px-3 backdrop-blur no-print sm:px-4">
      {onMenu && (
        <button onClick={onMenu} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden">
          <Menu className="size-5" />
        </button>
      )}
      <Link to="/" className="flex shrink-0 items-center gap-2">
        <img src="/favicon.svg" className="size-7" alt="" />
        <span className="hidden font-semibold text-brand-900 md:inline">Exact PM</span>
      </Link>
      <div className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
      <div className="min-w-0 flex-1">
        <Breadcrumb />
      </div>
      <div className="hidden sm:block">
        <LanguageSwitch />
      </div>
      <Notifications />
      <Link to="/org" className="hidden items-center gap-2 rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 md:flex" title={t('menu.orgSettings')}>
        <span className="flex size-7 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{user?.name.slice(0, 1)}</span>
        <span className="max-w-32 truncate">{user?.name}</span>
      </Link>
      <button onClick={() => void logout()} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title={t('actions.logout')}>
        <LogOut className="size-5" />
      </button>
    </header>
  );
}

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  module: Module;
  feature?: Feature;
  alt?: Module[];
}

/** Menu built around the PM's work (section "Հիմնական մենյու"): Dashboard, 7 domains in spec order, execution, meetings, tasks, issues. */
function useNav(): { title?: string; items: NavItem[] }[] {
  const { t } = useTranslation();
  const i = (to: string, label: string, icon: ReactNode, module: Module, feature?: Feature, alt?: Module[]): NavItem => ({ to, label: t(label), icon, module, feature, alt });
  const s = 'size-4';
  return [
    { items: [i('', 'menu.dashboard', <Gauge className={s} />, 'dashboard')] },
    {
      title: t('menu.domains'),
      items: [
        i('scope', 'menu.scope', <Layers className={s} />, 'scope'),
        i('finance', 'menu.finance', <Banknote className={s} />, 'finance'),
        i('schedule', 'menu.schedule', <CalendarRange className={s} />, 'schedule'),
        i('resources', 'menu.resources', <Package className={s} />, 'resources'),
        i('risks', 'menu.risks', <ShieldAlert className={s} />, 'risks', 'risks'),
        i('stakeholders', 'menu.stakeholders', <UsersRound className={s} />, 'stakeholders', 'stakeholders'),
        i('governance', 'menu.governance', <Briefcase className={s} />, 'governance', 'changeRequests'),
      ],
    },
    {
      title: t('menu.execution'),
      items: [
        i('execution/daily-log', 'menu.dailyLog', <NotebookPen className={s} />, 'execution', 'actuals'),
        i('execution/checklists', 'menu.checklists', <ClipboardCheck className={s} />, 'execution', 'quality'),
        i('execution/acts', 'menu.acts', <FileSignature className={s} />, 'execution', 'acts', ['finance']),
      ],
    },
    {
      items: [
        i('meetings', 'menu.meetings', <Users className={s} />, 'meetings', 'registers'),
        i('tasks', 'menu.tasks', <ListChecks className={s} />, 'tasks', 'registers'),
        i('issues', 'menu.issues', <AlertTriangle className={s} />, 'issues', 'registers'),
      ],
    },
    { items: [i('settings', 'menu.settings', <Settings className={s} />, 'settings')] },
  ];
}

function ProjectSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const p = useProject();
  const groups = useNav();
  const { t } = useTranslation();
  return (
    <nav className="flex h-full flex-col gap-4 overflow-y-auto p-3">
      <div className="rounded-xl bg-gradient-to-br from-brand-900 to-brand-700 p-3 text-white">
        <div className="text-[11px] uppercase tracking-wide text-brand-200">{t(`kinds.${p.project.kind}`)} · {t(`sides.${p.access.side}`)}</div>
        <div className="mt-0.5 font-semibold leading-tight">{p.project.name}</div>
        <div className="mt-1 flex flex-wrap gap-1">
          {p.access.roles.map((r) => (
            <span key={r} className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">
              {t(`roles.${r}`)}
            </span>
          ))}
        </div>
      </div>
      {groups.map((g, gi) => {
        const items = g.items.filter((it) => p.can(it.module) || it.alt?.some((m) => p.can(m)));
        if (items.length === 0) return null;
        return (
          <div key={gi}>
            {g.title && <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{g.title}</div>}
            <ul className="space-y-0.5">
              {items.map((it) => {
                const locked = it.feature && !p.has(it.feature);
                return (
                  <li key={it.to}>
                    <NavLink
                      end={it.to === ''}
                      to={`/p/${p.project.id}${it.to ? `/${it.to}` : ''}`}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cx(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition',
                          isActive ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                          locked && 'opacity-60',
                        )
                      }
                    >
                      {it.icon}
                      <span className="flex-1 truncate">{it.label}</span>
                      {locked && <Lock className="size-3.5 text-slate-400" />}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <div className="mt-auto border-t border-slate-100 pt-3 text-xs text-slate-400">
        <div>{p.org.name}</div>
        <div>{t(`plan.${p.org.plan}`)}</div>
      </div>
    </nav>
  );
}

export function ProjectLayout() {
  const [open, setOpen] = useState(false);
  return (
    <ProjectProvider>
      <div className="flex min-h-full flex-col">
        <TopBar onMenu={() => setOpen(true)} />
        <div className="flex flex-1">
          <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-64 shrink-0 border-r border-slate-200 bg-white lg:block no-print">
            <ProjectSidebar />
          </aside>
          {open && (
            <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)}>
              <aside className="h-full w-72 bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-end p-2">
                  <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                    <X className="size-5" />
                  </button>
                </div>
                <ProjectSidebar onNavigate={() => setOpen(false)} />
              </aside>
            </div>
          )}
          <main className="min-w-0 flex-1 p-3 sm:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </ProjectProvider>
  );
}

export function OrgLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <div className="flex min-h-full flex-col">
      <TopBar />
      <div className="border-b border-slate-200 bg-white no-print">
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4">
          {[
            ['/', 'menu.portfolio', <FolderKanban key="a" className="size-4" />],
            ['/norm-base', 'menu.normBase', <BookOpen key="b" className="size-4" />],
            ['/checklist-templates', 'menu.checklists', <ClipboardList key="c" className="size-4" />],
            ...(user?.isOrgAdmin ? [['/org', 'menu.orgSettings', <Settings key="d" className="size-4" />]] : []),
          ].map(([to, label, icon]) => (
            <NavLink
              key={to as string}
              to={to as string}
              end
              className={({ isActive }) => cx('-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm', isActive ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}
            >
              {icon}
              {t(label as string)}
            </NavLink>
          ))}
        </div>
      </div>
      <main className="mx-auto w-full max-w-7xl flex-1 p-3 sm:p-6">
        <Outlet />
      </main>
    </div>
  );
}
