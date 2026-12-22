import {
  BarChart3,
  BookOpenCheck,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Cpu,
  FilePlus2,
  GraduationCap,
  Inbox,
  LogOut,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { geminiKeyStore } from '../api/client';
import type { Role } from '../api/types';
import { useAuth } from '../context/AuthContext';
import AIKeyModal from './AIKeyModal';
import { cx } from './ui';

const NAV: Record<Role, { to: string; label: string; icon: LucideIcon }[]> = {
  student: [
    { to: '/student/assignments', label: 'My assignments', icon: ClipboardList },
    { to: '/student/results', label: 'Results & feedback', icon: GraduationCap },
  ],
  faculty: [
    { to: '/faculty/dashboard', label: 'Command center', icon: BarChart3 },
    { to: '/faculty/submissions', label: 'Review queue', icon: Inbox },
    { to: '/faculty/assignments', label: 'Assignments', icon: BookOpenCheck },
    { to: '/faculty/assignments/new', label: 'New assignment', icon: FilePlus2 },
  ],
  head: [
    { to: '/head/dashboard', label: 'Command center', icon: BarChart3 },
    { to: '/head/submissions', label: 'All submissions', icon: Inbox },
    { to: '/head/assignments', label: 'Assignments', icon: BookOpenCheck },
  ],
};

const ROLE_LABEL: Record<Role, string> = { student: 'Student', faculty: 'Faculty', head: 'Academic Head' };

export default function Layout() {
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('evalai.sidebar') === 'collapsed');
  const [aiOpen, setAiOpen] = useState(false);
  const [hasKey, setHasKey] = useState(() => !!geminiKeyStore.get());
  if (!user) return null;

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem('evalai.sidebar', c ? 'open' : 'collapsed');
      return !c;
    });
  };

  return (
    <div className="flex min-h-screen">
      <aside
        className={cx(
          'sticky top-0 flex h-screen shrink-0 flex-col bg-navy text-slate-300 transition-[width] duration-200',
          collapsed ? 'w-[68px]' : 'w-64',
        )}
      >
        <div className={cx('flex h-16 items-center border-b border-white/10', collapsed ? 'justify-center' : 'gap-2.5 px-5')}>
          <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0">
            <rect width="32" height="32" rx="7" fill="#16325A" />
            <path d="M9 21.5 14 11l3 6 2-3.5 4 8" fill="none" stroke="#B8924A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {!collapsed && (
            <div>
              <div className="font-serif text-lg font-semibold leading-none text-white">EvalAI</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.14em] text-slate-400">{ROLE_LABEL[user.role]} workspace</div>
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV[user.role].map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition',
                  isActive ? 'bg-white/10 text-white' : 'hover:bg-white/5 hover:text-white',
                  collapsed && 'justify-center px-0',
                )
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && label}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-1 border-t border-white/10 px-3 py-3">
          <button
            onClick={() => setAiOpen(true)}
            title="AI configuration"
            className={cx('flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-white/5 hover:text-white', collapsed && 'justify-center px-0')}
          >
            <span className="relative">
              <Cpu className="h-[18px] w-[18px]" />
              <span className={cx('absolute -right-1 -top-1 h-2 w-2 rounded-full ring-2 ring-navy', hasKey ? 'bg-emerald-400' : 'bg-gold')} />
            </span>
            {!collapsed && (
              <span className="flex flex-1 items-center justify-between">
                AI configuration
                <span className="text-[10px] font-normal text-slate-400">{hasKey ? 'Gemini' : 'Heuristic'}</span>
              </span>
            )}
          </button>
          <button
            onClick={toggle}
            className={cx('flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-white/5 hover:text-white', collapsed && 'justify-center px-0')}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronsRight className="h-[18px] w-[18px]" /> : <ChevronsLeft className="h-[18px] w-[18px]" />}
            {!collapsed && 'Collapse'}
          </button>
        </div>

        <div className={cx('flex items-center gap-3 border-t border-white/10 py-3', collapsed ? 'flex-col px-2' : 'px-4')}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/20 text-sm font-semibold text-gold">
            {user.name
              .split(' ')
              .filter((p) => !p.endsWith('.'))
              .map((p) => p[0])
              .slice(0, 2)
              .join('')}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-white">{user.name}</div>
              <div className="truncate text-[11px] text-slate-400">{user.title ?? user.email}</div>
            </div>
          )}
          <button onClick={logout} className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" title="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1400px] px-8 py-8">
          <Outlet />
        </div>
      </main>

      <AIKeyModal open={aiOpen} onClose={() => setAiOpen(false)} onChange={() => setHasKey(!!geminiKeyStore.get())} />
    </div>
  );
}
