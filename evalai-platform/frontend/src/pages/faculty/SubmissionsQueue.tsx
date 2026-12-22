import { Inbox, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Assignment, SubmissionSummary } from '../../api/types';
import ReviewDrawer from '../../components/ReviewDrawer';
import { Card, DomainBadge, EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge, TimingBadge } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { fmtDateTime, fmtMarks, pct, scoreTone } from '../../lib/format';
import { useApi } from '../../lib/useApi';

const STATUS_FILTERS = [
  { value: 'ai_draft_ready,under_review', label: 'Needs review' },
  { value: 'submitted,evaluating', label: 'Evaluating' },
  { value: 'released', label: 'Released' },
  { value: 'failed', label: 'Failed' },
  { value: '', label: 'All statuses' },
];

export default function SubmissionsQueue() {
  const { user } = useAuth();
  const isHead = user?.role === 'head';
  const [params, setParams] = useSearchParams();
  const assignment = params.get('assignment') ?? '';
  const status = params.get('status') ?? (isHead ? '' : 'ai_draft_ready,under_review');
  const openId = params.get('open');
  const [search, setSearch] = useState('');
  const [lateOnly, setLateOnly] = useState(false);

  const query = new URLSearchParams();
  if (assignment) query.set('assignment_id', assignment);
  if (status) query.set('status', status);
  const { data, error, loading, reload } = useApi<SubmissionSummary[]>(`/submissions?${query.toString()}`, {
    pollMs: 4000,
    shouldPoll: (d) => d.some((s) => ['submitted', 'evaluating'].includes(s.status)),
  });
  const { data: assignments } = useApi<Assignment[]>('/assignments');

  const rows = useMemo(
    () =>
      (data ?? []).filter(
        (s) => (!lateOnly || s.is_late) && (!search || s.student.name.toLowerCase().includes(search.toLowerCase())),
      ),
    [data, search, lateOnly],
  );

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  return (
    <>
      <PageHeader
        eyebrow={isHead ? 'Organization-wide' : 'Human-in-the-loop'}
        title={isHead ? 'All submissions' : 'Review queue'}
        subtitle={
          isHead
            ? 'Every submission across domains and batches, with its current status.'
            : 'AI drafts wait here for you. Inspect the code, adjust any criterion mark, add notes and release results to the student.'
        }
      />
      <Card className="mb-4 flex flex-wrap items-center gap-3 px-4 py-3">
        <select className="input w-64" value={assignment} onChange={(e) => setParam('assignment', e.target.value || null)}>
          <option value="">All assignments</option>
          {(assignments ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.title} · {a.batch}
            </option>
          ))}
        </select>
        <select className="input w-44" value={status} onChange={(e) => setParam('status', e.target.value)}>
          {STATUS_FILTERS.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <div className="relative w-56">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input className="input pl-9" placeholder="Search student" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={lateOnly} onChange={(e) => setLateOnly(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          Late only
        </label>
        <span className="ml-auto text-xs text-slate-500">{rows.length} submissions</span>
      </Card>

      {error && <ErrorBanner message={error} onRetry={() => reload()} />}
      {loading && <Spinner />}
      {!loading && data && rows.length === 0 && (
        <Card>
          <EmptyState icon={<Inbox className="h-10 w-10" />} title="Queue is clear" text="No submissions match these filters." />
        </Card>
      )}
      {rows.length > 0 && (
        <Card className="overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Student</th>
                <th className="th">Assignment</th>
                <th className="th">Submitted</th>
                <th className="th">Status</th>
                <th className="th text-right">AI draft</th>
                <th className="th text-right">Final</th>
                <th className="th" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((s) => {
                const p = pct(s.final_total, s.max_total);
                return (
                  <tr key={s.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setParam('open', String(s.id))}>
                    <td className="td">
                      <div className="font-semibold text-navy">{s.student.name}</div>
                      <div className="text-xs text-slate-400">{s.batch}</div>
                    </td>
                    <td className="td">
                      <div className="flex items-center gap-2">
                        <DomainBadge domain={s.domain} />
                        <span className="text-slate-700">{s.assignment_title}</span>
                      </div>
                    </td>
                    <td className="td">
                      <div className="flex items-center gap-2 text-slate-600">
                        {fmtDateTime(s.submitted_at)} <TimingBadge late={s.is_late} />
                      </div>
                    </td>
                    <td className="td">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="td text-right tabular-nums text-slate-500">{s.ai_total !== null ? `${fmtMarks(s.ai_total)} / ${fmtMarks(s.max_total)}` : '—'}</td>
                    <td className={`td text-right font-semibold tabular-nums ${scoreTone(p)}`}>
                      {s.final_total !== null ? `${fmtMarks(s.final_total)} / ${fmtMarks(s.max_total)}` : '—'}
                    </td>
                    <td className="td text-right">
                      <span className="text-xs font-semibold text-navy-600">{isHead ? 'View' : 'Review'} →</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {openId && (
        <ReviewDrawer
          key={openId}
          submissionId={Number(openId)}
          readOnly={isHead}
          onClose={() => setParam('open', null)}
          onChanged={() => reload(true)}
        />
      )}
    </>
  );
}
