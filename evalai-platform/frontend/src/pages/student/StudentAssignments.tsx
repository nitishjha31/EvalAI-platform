import { CalendarClock, ChevronRight, ClipboardList } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Assignment } from '../../api/types';
import { Card, DomainBadge, EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge, Tabs, TimingBadge, cx } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { deadlineLabel, fmtDateTime, fmtMarks } from '../../lib/format';
import { useApi } from '../../lib/useApi';

type Filter = 'all' | 'todo' | 'submitted' | 'released';

export default function StudentAssignments() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<Assignment[]>('/assignments');
  const [filter, setFilter] = useState<Filter>('all');

  const items = useMemo(() => {
    const list = data ?? [];
    return list.filter((a) => {
      const s = a.my_submission;
      if (filter === 'todo') return !s && new Date(a.deadline) > new Date();
      if (filter === 'submitted') return !!s && s.status !== 'released';
      if (filter === 'released') return s?.status === 'released';
      return true;
    });
  }, [data, filter]);

  const counts = useMemo(() => {
    const list = data ?? [];
    return {
      todo: list.filter((a) => !a.my_submission && new Date(a.deadline) > new Date()).length,
      submitted: list.filter((a) => a.my_submission && a.my_submission.status !== 'released').length,
      released: list.filter((a) => a.my_submission?.status === 'released').length,
    };
  }, [data]);

  return (
    <>
      <PageHeader
        eyebrow={`Batch ${user?.batch ?? ''}`}
        title="My assignments"
        subtitle="Read the problem statement and marking rubric before you submit. Every submission is timestamped and checked against the deadline."
      />
      <div className="mb-4">
        <Tabs
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'all', label: 'All' },
            { value: 'todo', label: <>To do <Count n={counts.todo} /></> },
            { value: 'submitted', label: <>In review <Count n={counts.submitted} /></> },
            { value: 'released', label: <>Results <Count n={counts.released} /></> },
          ]}
        />
      </div>
      {error && <ErrorBanner message={error} onRetry={() => reload()} />}
      {loading && <Spinner />}
      {!loading && data && items.length === 0 && (
        <Card>
          <EmptyState icon={<ClipboardList className="h-10 w-10" />} title="Nothing here" text="No assignments match this filter." />
        </Card>
      )}
      <div className="grid gap-3">
        {items.map((a) => {
          const dl = deadlineLabel(a.deadline);
          const s = a.my_submission;
          return (
            <Link key={a.id} to={`/student/assignments/${a.id}`}>
              <Card className="group flex items-center gap-5 px-5 py-4 transition hover:border-navy-600/40 hover:shadow-md">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <DomainBadge domain={a.domain} />
                    <span className="truncate text-[15px] font-semibold text-navy">{a.title}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className={cx('inline-flex items-center gap-1', dl.tone === 'soon' && 'font-semibold text-rust', dl.tone === 'closed' && 'text-slate-400')}>
                      <CalendarClock className="h-3.5 w-3.5" /> {dl.text} · {fmtDateTime(a.deadline)}
                    </span>
                    <span>{a.criteria.length} rubric criteria · {fmtMarks(a.max_total)} marks</span>
                    <span>by {a.created_by}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {s ? (
                    <>
                      {s.status === 'released' && s.final_total !== null && s.final_total !== undefined && (
                        <span className="text-sm font-semibold text-navy">
                          {fmtMarks(s.final_total)} / {fmtMarks(a.max_total)}
                        </span>
                      )}
                      <TimingBadge late={s.is_late} />
                      <StatusBadge status={s.status} />
                    </>
                  ) : dl.tone === 'closed' ? (
                    <span className="text-xs font-semibold text-rust">Not submitted</span>
                  ) : (
                    <span className="rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white">Submit</span>
                  )}
                  <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-navy" />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </>
  );
}

function Count({ n }: { n: number }) {
  return n ? <span className="rounded-full bg-navy-100 px-1.5 text-[11px] font-semibold text-navy-700">{n}</span> : null;
}
