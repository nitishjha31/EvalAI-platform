import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock, FileCheck2, Gauge, Hourglass, Users } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Overview } from '../api/types';
import { Card, CardHeader, DomainBadge, EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge, Tabs, TimingBadge, cx } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { DOMAIN_COLORS, fmtDateTime, heatColor, scoreTone } from '../lib/format';
import { useApi } from '../lib/useApi';

const AXIS = { fontSize: 11, fill: '#64748B' };

export default function CommandCenter() {
  const { user } = useAuth();
  const isHead = user?.role === 'head';
  const [domain, setDomain] = useState('');
  const { data, error, loading, reload } = useApi<Overview>(`/analytics/overview${domain ? `?domain=${domain}` : ''}`);
  const [heatDomain, setHeatDomain] = useState('');
  const reviewBase = isHead ? '/head/submissions' : '/faculty/submissions';

  useEffect(() => {
    if (data && !data.heatmap[heatDomain]) setHeatDomain(Object.keys(data.heatmap)[0] ?? '');
  }, [data, heatDomain]);

  return (
    <>
      <PageHeader
        eyebrow={isHead ? 'Academic / Domain Head · Organization-wide' : 'Faculty · My assignments'}
        title="Command center"
        subtitle="Submission flow, review workload, performance across domains, weak rubric concepts and batches that need early intervention."
        actions={
          <select className="input w-48" value={domain} onChange={(e) => setDomain(e.target.value)}>
            <option value="">All domains</option>
            <option value="DA">Data Analytics</option>
            <option value="DS">Data Science</option>
            <option value="FSD">Full Stack Development</option>
            <option value="GenAI">Generative AI</option>
          </select>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => reload()} />}
      {loading && <Spinner label="Crunching the numbers…" />}
      {data && !loading && (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <Kpi icon={<FileCheck2 />} label="Submissions" value={data.kpis.submissions} sub={`${data.kpis.assignments} assignments · ${data.kpis.open_assignments} open`} />
            <Kpi icon={<Hourglass />} label="Pending review" value={data.kpis.pending_review} sub={`${data.kpis.in_progress} evaluating now`} tone={data.kpis.pending_review > 0 ? 'gold' : undefined} />
            <Kpi icon={<CheckCircle2 />} label="Released" value={data.kpis.released} sub="results with students" />
            <Kpi icon={<Clock />} label="Late submissions" value={data.kpis.late} sub={`${data.kpis.late_rate}% of all submissions`} tone={data.kpis.late_rate > 15 ? 'rust' : undefined} />
            <Kpi icon={<Users />} label="Missing" value={data.kpis.missing} sub={`${data.kpis.missing_rate}% of expected · ${data.kpis.students} students`} tone={data.kpis.missing_rate > 15 ? 'rust' : undefined} />
            <Kpi icon={<Gauge />} label="Average score" value={data.kpis.avg_score !== null ? `${data.kpis.avg_score}%` : '—'} sub="final marks, all evaluated work" />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title="Cross-domain performance" subtitle="Average final score and late rate by domain" />
              <div className="h-64 px-3 pb-3 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.domains} margin={{ left: -10, right: 10 }}>
                    <CartesianGrid vertical={false} stroke="#EEF2F6" />
                    <XAxis dataKey="name" tick={AXIS} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={AXIS} axisLine={false} tickLine={false} unit="%" />
                    <Tooltip
                      cursor={{ fill: '#F1F5F9' }}
                      formatter={(v, name) => [`${v}%`, name === 'avg_score' ? 'Average score' : 'Late rate']}
                    />
                    <Bar dataKey="avg_score" radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false}>
                      {data.domains.map((d) => (
                        <Cell key={d.domain} fill={DOMAIN_COLORS[d.domain] ?? '#1F4A80'} />
                      ))}
                    </Bar>
                    <Bar dataKey="late_rate" fill="#E2C9BC" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-px border-t border-slate-100 bg-slate-100 md:grid-cols-4">
                {data.domains.map((d) => (
                  <div key={d.domain} className="bg-white px-4 py-2.5">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <span className="h-2 w-2 rounded-full" style={{ background: DOMAIN_COLORS[d.domain] }} /> {d.domain}
                    </div>
                    <div className="text-xs text-slate-600">
                      {d.submissions} subs · <span className={cx('whitespace-nowrap', d.pending_review ? 'font-semibold text-amber-700' : '')}>{d.pending_review} pending</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Score distribution" subtitle="Final score (%) across all evaluated submissions" />
              <div className="h-[19rem] px-3 pb-3 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.distribution} margin={{ left: -20, right: 10 }}>
                    <CartesianGrid vertical={false} stroke="#EEF2F6" />
                    <XAxis dataKey="range" tick={AXIS} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: '#F1F5F9' }} formatter={(v) => [v, 'Submissions']} labelFormatter={(l) => `${l}%`} />
                    <Bar dataKey="count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                      {data.distribution.map((b, i) => (
                        <Cell key={b.range} fill={i < 5 ? '#C98A6B' : i < 7 ? '#C9A866' : '#0D6661'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader title="Performance trend" subtitle="Average final score per assignment, in deadline order" />
              <div className="h-80 px-3 pb-3 pt-4">
                {data.trend.length < 2 ? (
                  <EmptyState title="Not enough data yet" text="The trend appears once two assignments have evaluated submissions." />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.trend} margin={{ left: 12, right: 20, bottom: 8 }}>
                      <CartesianGrid vertical={false} stroke="#EEF2F6" />
                      <XAxis dataKey="assignment" tick={{ ...AXIS, fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(t: string) => (t.length > 16 ? `${t.slice(0, 15)}…` : t)} interval={0} angle={-30} textAnchor="end" height={78} />
                      <YAxis domain={[0, 100]} tick={AXIS} axisLine={false} tickLine={false} unit="%" />
                      <Tooltip formatter={(v) => [`${v}%`, 'Average score']} />
                      <Line type="monotone" dataKey="avg_score" stroke="#0B1F3A" strokeWidth={2.2} dot={{ r: 4, fill: '#B8924A', stroke: '#B8924A' }} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Weakest rubric criteria" subtitle="Lowest average final score across cohorts" />
              <div className="divide-y divide-slate-100">
                {data.weakest_criteria.length === 0 && <EmptyState title="No evaluated work yet" />}
                {data.weakest_criteria.map((w) => (
                  <div key={w.domain + w.criterion} className="flex items-center gap-3 px-5 py-3">
                    <DomainBadge domain={w.domain} />
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{w.criterion}</span>
                    <span className={cx('text-sm font-semibold tabular-nums', scoreTone(w.avg))}>{w.avg}%</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Rubric criteria weakness heatmap"
              subtitle="Average final score per criterion and batch: red cells are concepts a cohort is struggling with"
              action={
                Object.keys(data.heatmap).length > 1 ? (
                  <Tabs value={heatDomain} onChange={setHeatDomain} items={Object.keys(data.heatmap).map((d) => ({ value: d, label: d }))} />
                ) : undefined
              }
            />
            {data.heatmap[heatDomain] ? (
              <div className="overflow-x-auto px-5 py-4">
                <table className="w-full border-separate border-spacing-1">
                  <thead>
                    <tr>
                      <th className="px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">Criterion</th>
                      {data.heatmap[heatDomain].batches.map((b) => (
                        <th key={b} className="px-2 py-1 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          {b}
                        </th>
                      ))}
                      <th className="px-2 py-1 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">Avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.heatmap[heatDomain].rows.map((r) => (
                      <tr key={r.criterion}>
                        <td className="whitespace-nowrap px-2 py-1 text-sm text-slate-700">{r.criterion}</td>
                        {r.cells.map((c, i) => {
                          const col = heatColor(c);
                          return (
                            <td key={i} className="rounded px-2 py-2 text-center text-sm font-semibold tabular-nums" style={{ background: col.bg, color: col.fg, minWidth: 84 }}>
                              {c === null ? '—' : `${Math.round(c)}%`}
                            </td>
                          );
                        })}
                        <td className={cx('px-2 py-2 text-center text-sm font-semibold tabular-nums', scoreTone(r.avg))}>{r.avg !== null ? `${Math.round(r.avg)}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-500">
                  {[45, 55, 65, 75, 85].map((v, i) => (
                    <span key={v} className="flex items-center gap-1">
                      <span className="h-3 w-5 rounded-sm" style={{ background: heatColor(v).bg }} /> {['<50%', '50–59', '60–69', '70–79', '80%+'][i]}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState title="No evaluated work yet" />
            )}
          </Card>

          <Card>
            <CardHeader title="Early intervention: at-risk batches" subtitle="Flagged when average score is below 60%, more than 25% of work is late, or more than 20% is missing" />
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Batch</th>
                  <th className="th">Risk</th>
                  <th className="th text-right">Avg score</th>
                  <th className="th text-right">Late</th>
                  <th className="th text-right">Missing</th>
                  <th className="th">Weakest criterion</th>
                  <th className="th">Why flagged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.at_risk.map((r) => (
                  <tr key={r.batch} className={r.risk === 'high' ? 'bg-rust-50/40' : undefined}>
                    <td className="td">
                      <div className="flex items-center gap-2">
                        <DomainBadge domain={r.domain} />
                        <span className="font-semibold text-navy">{r.batch}</span>
                      </div>
                      <div className="text-xs text-slate-400">
                        {r.students} students · {r.submissions} submissions
                      </div>
                    </td>
                    <td className="td">
                      <RiskBadge risk={r.risk} />
                    </td>
                    <td className={cx('td text-right font-semibold tabular-nums', scoreTone(r.avg_score))}>{r.avg_score !== null ? `${r.avg_score}%` : '—'}</td>
                    <td className={cx('td text-right tabular-nums', r.late_rate > 25 && 'font-semibold text-rust')}>{r.late_rate}%</td>
                    <td className={cx('td text-right tabular-nums', r.missing_rate > 20 && 'font-semibold text-rust')}>{r.missing_rate}%</td>
                    <td className="td text-slate-600">{r.weakest ? `${r.weakest.criterion} (${Math.round(r.weakest.avg)}%)` : '—'}</td>
                    <td className="td text-xs text-slate-600">{r.reasons.length ? r.reasons.join(' · ') : <span className="text-slate-400">On track</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            <MiniList
              title="Oldest pending reviews"
              empty="No drafts waiting for review."
              items={data.pending}
              linkBase={reviewBase}
              icon={<Hourglass className="h-4 w-4 text-amber-600" />}
            />
            <MiniList title="Recent late submissions" empty="No late submissions." items={data.late} linkBase={reviewBase} icon={<AlertTriangle className="h-4 w-4 text-rust" />} />
          </div>
        </div>
      )}
    </>
  );
}

function Kpi({ icon, label, value, sub, tone }: { icon: ReactNode; label: string; value: ReactNode; sub: string; tone?: 'gold' | 'rust' }) {
  return (
    <Card className="px-4 py-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span className={cx('[&>svg]:h-4 [&>svg]:w-4', tone === 'rust' ? 'text-rust' : tone === 'gold' ? 'text-gold' : 'text-slate-300')}>{icon}</span>
      </div>
      <div className={cx('mt-2 font-serif text-3xl font-semibold tabular-nums', tone === 'rust' ? 'text-rust' : 'text-navy')}>{value}</div>
      <div className="mt-1 truncate text-[11px] text-slate-500">{sub}</div>
    </Card>
  );
}

function RiskBadge({ risk }: { risk: 'high' | 'medium' | 'low' }) {
  const map = {
    high: 'bg-rust text-white',
    medium: 'bg-amber-100 text-amber-800',
    low: 'bg-teal-50 text-teal-700',
  };
  return <span className={cx('rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide', map[risk])}>{risk}</span>;
}

function MiniList({ title, items, empty, linkBase, icon }: { title: string; items: Overview['pending']; empty: string; linkBase: string; icon: ReactNode }) {
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2">{icon} {title}</span>} />
      {items.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((s) => (
            <Link key={s.id} to={`${linkBase}?status=&open=${s.id}`} className="group flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-navy">
                  {s.student} <span className="font-normal text-slate-400">· {s.batch}</span>
                </div>
                <div className="truncate text-xs text-slate-500">
                  {s.assignment} · {fmtDateTime(s.submitted_at)}
                </div>
              </div>
              {s.is_late && <TimingBadge late />}
              <StatusBadge status={s.status} />
              <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-navy" />
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}
