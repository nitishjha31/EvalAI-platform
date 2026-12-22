import { BookOpenCheck, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Assignment } from '../../api/types';
import { Button, Card, DomainBadge, EmptyState, ErrorBanner, PageHeader, Spinner, cx } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { deadlineLabel, fmtDateTime, fmtMarks } from '../../lib/format';
import { useApi } from '../../lib/useApi';

export default function AssignmentsList() {
  const { user } = useAuth();
  const isHead = user?.role === 'head';
  const [domain, setDomain] = useState('');
  const { data, error, loading, reload } = useApi<Assignment[]>(`/assignments${domain ? `?domain=${domain}` : ''}`);
  const base = isHead ? '/head' : '/faculty';

  return (
    <>
      <PageHeader
        eyebrow={isHead ? 'Organization-wide' : 'My assignments'}
        title="Assignments"
        subtitle="Every assignment carries its problem statement, deadline and written rubric, so all submissions are marked against the same standard."
        actions={
          <>
            <select className="input w-44" value={domain} onChange={(e) => setDomain(e.target.value)}>
              <option value="">All domains</option>
              <option value="DA">Data Analytics</option>
              <option value="DS">Data Science</option>
              <option value="FSD">Full Stack Dev</option>
              <option value="GenAI">Generative AI</option>
            </select>
            {!isHead && (
              <Link to="/faculty/assignments/new">
                <Button>
                  <Plus className="h-4 w-4" /> New assignment
                </Button>
              </Link>
            )}
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => reload()} />}
      {loading && <Spinner />}
      {data && data.length === 0 && (
        <Card>
          <EmptyState
            icon={<BookOpenCheck className="h-10 w-10" />}
            title="No assignments yet"
            text="Create an assignment with a rubric to start receiving submissions."
            action={!isHead ? <Link to="/faculty/assignments/new"><Button>Create assignment</Button></Link> : undefined}
          />
        </Card>
      )}
      {data && data.length > 0 && (
        <Card className="overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Assignment</th>
                <th className="th">Batch</th>
                <th className="th">Deadline</th>
                <th className="th">Rubric</th>
                <th className="th">Submitted</th>
                <th className="th">Late</th>
                <th className="th">Pending review</th>
                <th className="th">Released</th>
                <th className="th" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((a) => {
                const dl = deadlineLabel(a.deadline);
                const st = a.stats;
                return (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="td">
                      <div className="flex items-center gap-2">
                        <DomainBadge domain={a.domain} />
                        <span className="font-semibold text-navy">{a.title}</span>
                      </div>
                      {isHead && <div className="mt-0.5 text-xs text-slate-400">{a.created_by}</div>}
                    </td>
                    <td className="td text-slate-600">{a.batch}</td>
                    <td className="td">
                      <div className="text-slate-700">{fmtDateTime(a.deadline)}</div>
                      <div className={cx('text-xs', dl.tone === 'closed' ? 'text-slate-400' : dl.tone === 'soon' ? 'font-semibold text-rust' : 'text-teal-700')}>{dl.text}</div>
                    </td>
                    <td className="td text-slate-600">
                      {a.criteria.length} criteria · {fmtMarks(a.max_total)}
                    </td>
                    <td className="td tabular-nums">
                      {st?.submitted ?? 0}
                      <span className="text-slate-400"> / {st?.students ?? 0}</span>
                    </td>
                    <td className={cx('td tabular-nums', (st?.late ?? 0) > 0 && 'text-rust')}>{st?.late ?? 0}</td>
                    <td className="td tabular-nums">
                      {(st?.pending_review ?? 0) > 0 ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">{st?.pending_review}</span>
                      ) : (
                        0
                      )}
                    </td>
                    <td className="td tabular-nums">{st?.released ?? 0}</td>
                    <td className="td text-right">
                      <Link to={`${base}/submissions?assignment=${a.id}`} className="text-xs font-semibold text-navy-600 hover:underline">
                        Submissions →
                      </Link>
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
