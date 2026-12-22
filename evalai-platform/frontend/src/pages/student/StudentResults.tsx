import { ArrowLeft, GraduationCap } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { SubmissionDetail, SubmissionSummary } from '../../api/types';
import ResultView from '../../components/ResultView';
import StatusTimeline from '../../components/StatusTimeline';
import { Card, DomainBadge, EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge, TimingBadge } from '../../components/ui';
import { fmtDateTime, fmtMarks, pct, scoreTone } from '../../lib/format';
import { useApi } from '../../lib/useApi';

export function StudentResultsList() {
  const { data, error, loading, reload } = useApi<SubmissionSummary[]>('/submissions');
  return (
    <>
      <PageHeader title="Results & feedback" subtitle="Marks appear here once your faculty has reviewed and released them." />
      {error && <ErrorBanner message={error} onRetry={() => reload()} />}
      {loading && <Spinner />}
      {data && data.length === 0 && (
        <Card>
          <EmptyState icon={<GraduationCap className="h-10 w-10" />} title="No submissions yet" text="Submit an assignment to see its progress here." />
        </Card>
      )}
      {data && data.length > 0 && (
        <Card className="overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Assignment</th>
                <th className="th">Submitted</th>
                <th className="th">Status</th>
                <th className="th text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((s) => {
                const p = pct(s.final_total, s.max_total);
                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="td">
                      <Link to={`/student/results/${s.id}`} className="flex items-center gap-2 font-semibold text-navy hover:underline">
                        <DomainBadge domain={s.domain} /> {s.assignment_title}
                      </Link>
                    </td>
                    <td className="td text-slate-600">
                      <div className="flex items-center gap-2">
                        {fmtDateTime(s.submitted_at)} <TimingBadge late={s.is_late} />
                      </div>
                    </td>
                    <td className="td">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="td text-right">
                      {s.status === 'released' ? (
                        <span className={`font-semibold tabular-nums ${scoreTone(p)}`}>
                          {fmtMarks(s.final_total)} / {fmtMarks(s.max_total)}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Awaiting release</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}

export function StudentResultDetail() {
  const { id } = useParams();
  const { data: s, error, loading, reload } = useApi<SubmissionDetail>(`/submissions/${id}`, {
    pollMs: 3000,
    shouldPoll: (d) => ['submitted', 'evaluating'].includes(d.status),
  });
  if (loading && !s) return <Spinner />;
  if (error && !s) return <ErrorBanner message={error} onRetry={() => reload()} />;
  if (!s) return null;
  return (
    <>
      <Link to="/student/results" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy">
        <ArrowLeft className="h-4 w-4" /> Results & feedback
      </Link>
      <PageHeader
        eyebrow={`${s.assignment.domain_name} · ${s.batch}`}
        title={s.assignment_title}
        subtitle={`Submitted ${fmtDateTime(s.submitted_at)}${s.is_late ? ' (late)' : ''}`}
        actions={<StatusBadge status={s.status} />}
      />
      {s.evaluation ? (
        <ResultView evaluation={s.evaluation} />
      ) : (
        <Card className="px-6 py-6">
          <StatusTimeline status={s.status} events={s.events} />
          <p className="mt-5 text-sm text-slate-600">
            Your marks and feedback will appear here as soon as your faculty releases them.
          </p>
        </Card>
      )}
    </>
  );
}
