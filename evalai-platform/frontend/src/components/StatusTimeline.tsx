import { Check } from 'lucide-react';
import type { Status, SubmissionEvent } from '../api/types';
import { LIFECYCLE, STATUS_META, fmtDateTime } from '../lib/format';
import { cx } from './ui';

/** Submitted → Evaluating → AI draft ready → Under review → Released */
export default function StatusTimeline({ status, events = [], compact }: { status: Status; events?: SubmissionEvent[]; compact?: boolean }) {
  const current = STATUS_META[status]?.step ?? 0;
  const lastAt = (s: Status) => [...events].reverse().find((e) => e.status === s)?.at;
  return (
    <ol className={cx('grid grid-cols-5', compact ? 'gap-1' : 'gap-2')}>
      {LIFECYCLE.map((s, i) => {
        const done = i < current || (i === current && s === 'released');
        const active = i === current && s !== 'released';
        const failed = status === 'failed' && i === 1;
        return (
          <li key={s} className="min-w-0">
            <div
              className={cx(
                'h-1.5 rounded-full',
                failed ? 'bg-rust' : done ? 'bg-teal' : active ? 'bg-gold' : 'bg-slate-200',
              )}
            />
            <div className="mt-2 flex items-center gap-1">
              {done && <Check className="h-3 w-3 shrink-0 text-teal" />}
              <span className={cx('truncate text-xs font-medium', done || active ? 'text-navy' : 'text-slate-400')}>
                {failed ? 'Failed' : STATUS_META[s].label}
              </span>
            </div>
            {!compact && (done || active) && lastAt(s) && <div className="mt-0.5 text-[11px] text-slate-400">{fmtDateTime(lastAt(s))}</div>}
          </li>
        );
      })}
    </ol>
  );
}
