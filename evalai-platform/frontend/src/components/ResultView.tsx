import { Lightbulb, MessageSquareQuote, ThumbsUp } from 'lucide-react';
import type { Evaluation } from '../api/types';
import { fmtDateTime, fmtMarks, pct, scoreTone } from '../lib/format';
import { Card, ProgressBar, cx } from './ui';

/** Student-facing result: total, criterion-wise marks with reasons, strengths, next steps, faculty remarks. */
export default function ResultView({ evaluation }: { evaluation: Evaluation }) {
  const p = pct(evaluation.final_total, evaluation.max_total);
  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-8 bg-navy px-6 py-5 text-white">
          <div>
            <div className="text-[11px] uppercase tracking-[0.16em] text-slate-400">Total score</div>
            <div className="mt-1 font-serif text-4xl font-semibold">
              {fmtMarks(evaluation.final_total)}
              <span className="text-xl text-slate-400"> / {fmtMarks(evaluation.max_total)}</span>
            </div>
          </div>
          <div className="w-40">
            <div className="text-[11px] uppercase tracking-[0.16em] text-slate-400">Percentage</div>
            <div className="mt-1 text-2xl font-semibold">{p}%</div>
          </div>
          <div className="ml-auto text-right text-xs text-slate-400">
            Reviewed by <span className="text-slate-200">{evaluation.reviewed_by ?? 'faculty'}</span>
            <br />
            Released {fmtDateTime(evaluation.released_at)}
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {evaluation.scores.map((s) => {
            const sp = pct(s.final_marks, s.max_marks);
            return (
              <div key={s.criterion_id} className="grid gap-3 px-6 py-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold text-navy">{s.name}</span>
                    <span className={cx('text-sm font-semibold tabular-nums', scoreTone(sp))}>
                      {fmtMarks(s.final_marks)} / {fmtMarks(s.max_marks)}
                    </span>
                  </div>
                  <div className="mt-2">
                    <ProgressBar value={s.final_marks} max={s.max_marks} tone="auto" />
                  </div>
                </div>
                <div className="text-sm text-slate-600">
                  {s.justification}
                  {s.faculty_note && (
                    <div className="mt-1.5 border-l-2 border-gold pl-2.5 text-xs text-slate-700">
                      <span className="font-semibold text-[#7A5F2C]">Faculty note: </span>
                      {s.faculty_note}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-teal-700">
            <ThumbsUp className="h-4 w-4" /> What was done well
          </div>
          <ul className="space-y-2 text-sm text-slate-700">
            {evaluation.strengths.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal" />
                {s}
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-rust">
            <Lightbulb className="h-4 w-4" /> Areas to improve
          </div>
          <ul className="space-y-2 text-sm text-slate-700">
            {evaluation.improvements.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-0.5 shrink-0 text-xs font-semibold text-rust">{i + 1}.</span>
                {s}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {evaluation.faculty_remarks && (
        <Card className="border-gold/40 bg-gold-50 p-5">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#7A5F2C]">
            <MessageSquareQuote className="h-4 w-4" /> Faculty remarks
          </div>
          <p className="text-sm text-slate-700">{evaluation.faculty_remarks}</p>
        </Card>
      )}
    </div>
  );
}
