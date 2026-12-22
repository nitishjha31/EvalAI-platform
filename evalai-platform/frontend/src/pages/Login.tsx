import { ArrowRight, BarChart3, GraduationCap, Loader2, Presentation } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import type { Role } from '../api/types';
import { ErrorBanner } from '../components/ui';
import { homePath, useAuth } from '../context/AuthContext';

const PERSONAS: { role: Role; title: string; name: string; text: string; icon: typeof GraduationCap }[] = [
  { role: 'student', title: 'Student', name: 'Aarav Mehta · DS-07', text: 'View tasks and rubrics, submit work, read feedback.', icon: GraduationCap },
  { role: 'faculty', title: 'Faculty', name: 'Prof. Neha Kulkarni', text: 'Create rubrics, review AI drafts, override and release.', icon: Presentation },
  { role: 'head', title: 'Academic / Domain Head', name: 'Dr. Rajesh Iyer', text: 'Organization-wide KPIs, weak concepts, at-risk batches.', icon: BarChart3 },
];

export default function Login() {
  const { user, login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (user) return <Navigate to={homePath(user.role)} replace />;

  async function run(key: string, fn: () => Promise<{ role: Role }>) {
    setBusy(key);
    setError(null);
    try {
      const u = await fn();
      navigate(homePath(u.role), { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setBusy(null);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    run('form', () => login(email, password));
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-navy px-14 py-12 text-white lg:flex">
        <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-40" aria-hidden>
          <defs>
            <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1.2" fill="#2A4672" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dots)" />
        </svg>
        <div className="relative flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-slate-400">
          NIRMAN · Staff Hackathon 2026 <span className="text-slate-600">|</span> Skills and IOI
        </div>
        <div className="relative">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">AI-assisted assessment</div>
          <h1 className="mt-4 font-serif text-6xl font-semibold text-white">EvalAI</h1>
          <p className="mt-4 max-w-md font-serif text-xl italic leading-snug text-slate-300">
            One place to submit, evaluate and track technical assignments.
          </p>
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-white/10 pt-6">
            {[
              ['AI drafts', 'Every submission scored against the rubric'],
              ['Faculty decide', 'Nothing is released without review'],
              ['Everyone sees progress', 'Feedback for students, insight for heads'],
            ].map(([h, t]) => (
              <div key={h}>
                <div className="font-serif text-base font-semibold text-white">{h}</div>
                <div className="mt-1 text-xs leading-relaxed text-slate-400">{t}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative text-xs text-slate-500">Data Analytics · Data Science · Full Stack Development · Generative AI</div>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <h2 className="font-serif text-2xl font-semibold text-navy">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use your EvalAI account, or explore with a demo persona.</p>

          {error && (
            <div className="mt-5">
              <ErrorBanner message={error} />
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" required className="input" placeholder="name@evalai.demo" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" type="password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button
              type="submit"
              disabled={!!busy}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-navy py-2.5 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-60"
            >
              {busy === 'form' && <Loader2 className="h-4 w-4 animate-spin" />} Sign in
            </button>
          </form>

          <div className="my-7 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            <span className="h-px flex-1 bg-slate-200" /> Demo personas <span className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="space-y-2.5">
            {PERSONAS.map(({ role, title, name, text, icon: Icon }) => (
              <button
                key={role}
                onClick={() => run(role, () => demoLogin(role))}
                disabled={!!busy}
                className="group flex w-full items-center gap-4 rounded-lg border border-slate-200 bg-white px-4 py-3 text-left shadow-card transition hover:border-navy-600 hover:shadow-md disabled:opacity-60"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-navy-50 text-navy-700">
                  {busy === role ? <Loader2 className="h-5 w-5 animate-spin" /> : <Icon className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-navy">{title}</span>
                    <span className="truncate text-xs text-slate-400">{name}</span>
                  </div>
                  <div className="text-xs text-slate-500">{text}</div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-navy" />
              </button>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-slate-400">
            Demo accounts: student@evalai.demo · faculty@evalai.demo · head@evalai.demo — password <span className="font-mono">demo123</span>
          </p>
        </div>
      </section>
    </div>
  );
}
