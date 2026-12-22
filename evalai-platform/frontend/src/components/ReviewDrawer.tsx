import { Bot, Code2, Cpu, FileSearch, Loader2, RefreshCw, Send, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import type { SubmissionDetail } from '../api/types';
import { fmtDateTime, fmtMarks, pct, scoreTone } from '../lib/format';
import { useApi } from '../lib/useApi';
import CodePreview from './CodePreview';
import StatusTimeline from './StatusTimeline';
import { Button, DomainBadge, ErrorBanner, Modal, Spinner, StatusBadge, TimingBadge, cx } from './ui';

interface Draft {
  marks: Record<number, string>;
  notes: Record<number, string>;
  remarks: string;
  strengths: string;
  improvements: string;
}

export default function ReviewDrawer({ submissionId, onClose, onChanged, readOnly }: {
  submissionId: number;
  onClose: () => void;
  onChanged: () => void;
  readOnly?: boolean;
}) {
  const { data: s, error, reload, setData } = useApi<SubmissionDetail>(`/submissions/${submissionId}`, {
    pollMs: 2000,
    shouldPoll: (d) => ['submitted', 'evaluating'].includes(d.status),
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [confirmRelease, setConfirmRelease] = useState(false);

  const ev = s?.evaluation ?? null;
  useEffect(() => {
    if (!ev) {
      setDraft(null);
      return;
    }
    setDraft({
      marks: Object.fromEntries(ev.scores.map((x) => [x.criterion_id, String(x.final_marks)])),
      notes: Object.fromEntries(ev.scores.map((x) => [x.criterion_id, x.faculty_note ?? ''])),
      remarks: ev.faculty_remarks ?? '',
      strengths: ev.strengths.join('\n'),
      improvements: ev.improvements.join('\n'),
    });
  }, [ev?.id, ev?.reviewed_at, s?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !showCode && !confirmRelease && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, showCode, confirmRelease]);

  const finalTotal = useMemo(() => {
    if (!draft || !ev) return 0;
    return ev.scores.reduce((sum, x) => sum + (parseFloat(draft.marks[x.criterion_id]) || 0), 0);
  }, [draft, ev]);

  const editable = !readOnly && !!ev && ['ai_draft_ready', 'under_review', 'released'].includes(s?.status ?? '');
  const canRelease = !readOnly && !!ev && ['ai_draft_ready', 'under_review'].includes(s?.status ?? '');

  function validate(): string | null {
    if (!draft || !ev) return 'Nothing to save yet.';
    for (const x of ev.scores) {
      const v = parseFloat(draft.marks[x.criterion_id]);
      if (Number.isNaN(v) || v < 0 || v > x.max_marks) return `Marks for "${x.name}" must be between 0 and ${x.max_marks}.`;
    }
    return null;
  }

  async function save(): Promise<boolean> {
    const problem = validate();
    if (problem) {
      setActionError(problem);
      return false;
    }
    if (!draft || !ev) return false;
    const updated = await api<SubmissionDetail>(`/submissions/${submissionId}/review`, {
      method: 'PUT',
      body: {
        scores: ev.scores.map((x) => ({
          criterion_id: x.criterion_id,
          final_marks: parseFloat(draft.marks[x.criterion_id]),
          faculty_note: draft.notes[x.criterion_id] || null,
        })),
        faculty_remarks: draft.remarks,
        strengths: draft.strengths.split('\n'),
        improvements: draft.improvements.split('\n'),
      },
    });
    setData(updated);
    return true;
  }

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name);
    setActionError(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(null);
    }
  }

  const onSave = () => run('save', async () => void (await save()));
  const onRelease = () =>
    run('release', async () => {
      if (!(await save())) return;
      setData(await api<SubmissionDetail>(`/submissions/${submissionId}/release`, { method: 'POST' }));
      setConfirmRelease(false);
    });
  const onReevaluate = () =>
    run('reeval', async () => {
      await api(`/submissions/${submissionId}/reevaluate`, { method: 'POST', withGeminiKey: true });
      await reload(true);
    });

  const p = ev ? pct(finalTotal, ev.max_total) : null;
  const ps = s?.parse_summary;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-navy/40" onMouseDown={onClose}>
      <div className="flex h-full w-full max-w-[980px] flex-col bg-navy-50 shadow-drawer" onMouseDown={(e) => e.stopPropagation()}>
        {/* header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          {s ? (
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <DomainBadge domain={s.domain} /> {s.assignment_title} · {s.batch}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-navy">{s.student.name}</h2>
                <StatusBadge status={s.status} />
                <TimingBadge late={s.is_late} />
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                Submitted {fmtDateTime(s.submitted_at)} · deadline {fmtDateTime(s.deadline)} ·{' '}
                {s.kind === 'github' ? s.github_url : s.kind === 'paste' ? 'pasted code' : s.filename}
              </div>
            </div>
          ) : (
            <div />
          )}
          <div className="flex shrink-0 items-center gap-2">
            {s && (
              <Button variant="secondary" size="sm" onClick={() => setShowCode(true)}>
                <Code2 className="h-4 w-4" /> View code
              </Button>
            )}
            <button onClick={onClose} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && !s && <ErrorBanner message={error} onRetry={() => reload()} />}
          {!s && !error && <Spinner />}
          {s && (
            <div className="space-y-5">
              <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
                <StatusTimeline status={s.status} events={s.events} />
              </div>

              {s.error && <ErrorBanner message={s.error} />}

              {['submitted', 'evaluating'].includes(s.status) && (
                <div className="flex items-center gap-3 rounded-lg border border-sky-200 bg-sky-50 px-5 py-4 text-sm text-sky-800">
                  <Loader2 className="h-5 w-5 animate-spin" /> Parsing the submission and scoring each rubric criterion…
                </div>
              )}

              {ev && draft && (
                <>
                  <div className="flex flex-wrap items-center gap-6 rounded-lg border border-slate-200 bg-white px-5 py-4">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">AI draft</div>
                      <div className="text-xl font-semibold tabular-nums text-slate-600">
                        {fmtMarks(ev.ai_total)} <span className="text-sm text-slate-400">/ {fmtMarks(ev.max_total)}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Final (faculty)</div>
                      <div className={cx('text-xl font-semibold tabular-nums', scoreTone(p))}>
                        {fmtMarks(finalTotal)} <span className="text-sm text-slate-400">/ {fmtMarks(ev.max_total)} · {p}%</span>
                      </div>
                    </div>
                    <div className="ml-auto max-w-sm text-right text-xs text-slate-500">
                      <div className="flex items-center justify-end gap-1.5 font-semibold text-navy">
                        {ev.engine === 'gemini' ? <Bot className="h-4 w-4 text-teal" /> : <Cpu className="h-4 w-4 text-gold" />}
                        {ev.engine === 'gemini' ? `Gemini · ${ev.model}` : 'Heuristic engine'}
                      </div>
                      {ev.engine_note && <div className="mt-0.5">{ev.engine_note}</div>}
                    </div>
                  </div>
                  {ev.summary && <p className="text-sm italic text-slate-600">{ev.summary}</p>}

                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <div className="grid grid-cols-[minmax(0,1fr)_88px_120px] gap-4 border-b border-slate-100 bg-slate-50 px-5 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <span>Criterion · AI justification</span>
                      <span className="text-right">AI marks</span>
                      <span className="text-right">Final marks</span>
                    </div>
                    {ev.scores.map((x) => {
                      const changed = parseFloat(draft.marks[x.criterion_id]) !== x.ai_marks;
                      return (
                        <div key={x.criterion_id} className="border-b border-slate-100 px-5 py-4 last:border-0">
                          <div className="grid grid-cols-[minmax(0,1fr)_88px_120px] items-start gap-4">
                            <div>
                              <div className="text-sm font-semibold text-navy">{x.name}</div>
                              <div className="mt-1 text-[13px] leading-relaxed text-slate-600">{x.justification}</div>
                            </div>
                            <div className="pt-0.5 text-right text-sm tabular-nums text-slate-500">
                              {fmtMarks(x.ai_marks)} / {fmtMarks(x.max_marks)}
                            </div>
                            <div className="flex items-center justify-end gap-1.5">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                max={x.max_marks}
                                disabled={!editable}
                                className={cx('input w-20 text-right tabular-nums', changed && 'border-gold bg-gold-50 font-semibold')}
                                value={draft.marks[x.criterion_id]}
                                onChange={(e) => setDraft({ ...draft, marks: { ...draft.marks, [x.criterion_id]: e.target.value } })}
                              />
                              <span className="text-xs text-slate-400">/ {fmtMarks(x.max_marks)}</span>
                            </div>
                          </div>
                          {(editable || draft.notes[x.criterion_id]) && (
                            <input
                              className="input mt-2 text-[13px]"
                              disabled={!editable}
                              placeholder="Criterion note for the student (optional)"
                              value={draft.notes[x.criterion_id]}
                              onChange={(e) => setDraft({ ...draft, notes: { ...draft.notes, [x.criterion_id]: e.target.value } })}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="label text-teal-700">What was done well (one per line)</label>
                      <textarea
                        className="input h-28 text-[13px]"
                        disabled={!editable}
                        value={draft.strengths}
                        onChange={(e) => setDraft({ ...draft, strengths: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="label text-rust">Areas to improve (one per line)</label>
                      <textarea
                        className="input h-28 text-[13px]"
                        disabled={!editable}
                        value={draft.improvements}
                        onChange={(e) => setDraft({ ...draft, improvements: e.target.value })}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="label">Overall faculty remarks / mentorship note</label>
                    <textarea
                      className="input h-20 text-[13px]"
                      disabled={!editable}
                      placeholder="Shown to the student with the result"
                      value={draft.remarks}
                      onChange={(e) => setDraft({ ...draft, remarks: e.target.value })}
                    />
                  </div>
                </>
              )}

              {ps && (
                <details className="rounded-lg border border-slate-200 bg-white">
                  <summary className="flex cursor-pointer items-center gap-2 px-5 py-3 text-sm font-semibold text-navy">
                    <FileSearch className="h-4 w-4 text-slate-400" /> What the parser found
                  </summary>
                  <div className="grid gap-x-8 gap-y-2 border-t border-slate-100 px-5 py-4 text-xs text-slate-600 md:grid-cols-2">
                    <Fact k="Files / lines" v={`${ps.file_count} files · ${ps.total_lines} lines (${ps.languages.join(', ')})`} />
                    <Fact k="Functions / classes" v={`${ps.functions.length} / ${ps.classes.length}`} />
                    <Fact k="Error handling blocks" v={String(ps.error_handling)} />
                    <Fact k="Comment ratio" v={`${Math.round(ps.comment_ratio * 100)}% · ${ps.docstrings} docstrings`} />
                    {ps.notebook && <Fact k="Notebook cells" v={`${ps.notebook.code_cells} code · ${ps.notebook.markdown_cells} markdown`} />}
                    {ps.sql.queries > 0 && (
                      <Fact k="SQL features" v={`${ps.sql.ctes} CTEs · ${ps.sql.window_functions} window fns · ${ps.sql.joins} joins · ${ps.sql.indexes} indexes`} />
                    )}
                    {ps.routes.length > 0 && <Fact k="API routes" v={ps.routes.slice(0, 6).join(', ')} />}
                    {ps.imports.length > 0 && <Fact k="Imports" v={ps.imports.slice(0, 10).join(', ')} />}
                    {ps.syntax_errors.length > 0 && <Fact k="Syntax errors" v={ps.syntax_errors.join('; ')} />}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>

        {/* footer */}
        {s && !readOnly && (
          <div className="border-t border-slate-200 bg-white px-6 py-3">
            {actionError && (
              <div className="mb-2">
                <ErrorBanner message={actionError} />
              </div>
            )}
            <div className="flex items-center gap-2">
              {s.status !== 'released' && (
                <Button
                  variant="ghost"
                  onClick={onReevaluate}
                  loading={busy === 'reeval'}
                  disabled={!!busy || ['submitted', 'evaluating'].includes(s.status)}
                  title="Run the AI evaluation again (uses your Gemini key if set)"
                >
                  <RefreshCw className="h-4 w-4" /> Re-evaluate
                </Button>
              )}
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" onClick={onSave} loading={busy === 'save'} disabled={!editable || !!busy}>
                  Save review
                </Button>
                {canRelease && (
                  <Button variant="teal" onClick={() => setConfirmRelease(true)} disabled={!!busy}>
                    <Send className="h-4 w-4" /> Release results to student
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {s && <CodePreview open={showCode} onClose={() => setShowCode(false)} files={s.files} title={`${s.student.name} — ${s.assignment_title}`} />}
      <Modal
        open={confirmRelease}
        onClose={() => setConfirmRelease(false)}
        title="Release results?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRelease(false)}>
              Cancel
            </Button>
            <Button variant="teal" onClick={onRelease} loading={busy === 'release'}>
              Release {fmtMarks(finalTotal)} / {fmtMarks(ev?.max_total)}
            </Button>
          </>
        }
      >
        <p className="px-5 py-5 text-sm text-slate-600">
          {s?.student.name} will see the final marks, criterion notes, strengths, areas to improve and your remarks. You can still adjust marks later.
        </p>
      </Modal>
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-2">
      <span className="w-36 shrink-0 font-semibold text-slate-500">{k}</span>
      <span className="min-w-0 break-words text-slate-700">{v}</span>
    </div>
  );
}
