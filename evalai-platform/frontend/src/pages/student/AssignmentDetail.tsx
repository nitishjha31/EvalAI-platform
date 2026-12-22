import { AlertTriangle, ArrowLeft, CalendarClock, ClipboardPaste, FileUp, Github, Send, UploadCloud } from 'lucide-react';
import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, geminiKeyStore } from '../../api/client';
import type { Assignment, SubmissionSummary } from '../../api/types';
import StatusTimeline from '../../components/StatusTimeline';
import { Button, Card, CardHeader, DomainBadge, ErrorBanner, Spinner, StatusBadge, Tabs, TimingBadge, cx } from '../../components/ui';
import { deadlineLabel, fmtDateTime, fmtMarks } from '../../lib/format';
import { useApi } from '../../lib/useApi';

type Mode = 'file' | 'paste' | 'github';
const ACCEPT = '.py,.ipynb,.sql,.js,.jsx,.ts,.tsx,.zip';

export default function AssignmentDetail() {
  const { id } = useParams();
  const { data: a, error, loading, reload } = useApi<Assignment>(`/assignments/${id}`, {
    pollMs: 2500,
    shouldPoll: (d) => !!d.my_submission && ['submitted', 'evaluating'].includes(d.my_submission.status),
  });
  const [resubmitting, setResubmitting] = useState(false);

  if (loading && !a) return <Spinner />;
  if (error && !a) return <ErrorBanner message={error} onRetry={() => reload()} />;
  if (!a) return null;

  const dl = deadlineLabel(a.deadline);
  const sub = a.my_submission;
  const showForm = !sub || (resubmitting && sub.status !== 'released');

  return (
    <>
      <Link to="/student/assignments" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy">
        <ArrowLeft className="h-4 w-4" /> My assignments
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <DomainBadge domain={a.domain} />
            <span className="text-xs text-slate-500">
              {a.domain_name} · Batch {a.batch} · {a.created_by}
            </span>
          </div>
          <h1 className="font-serif text-2xl font-semibold text-navy">{a.title}</h1>
        </div>
        <div
          className={cx(
            'rounded-lg border px-4 py-2.5 text-right',
            dl.tone === 'closed' ? 'border-slate-200 bg-slate-50' : dl.tone === 'soon' ? 'border-rust-100 bg-rust-50' : 'border-slate-200 bg-white',
          )}
        >
          <div className="flex items-center justify-end gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <CalendarClock className="h-3.5 w-3.5" /> Deadline
          </div>
          <div className="text-sm font-semibold text-navy">{fmtDateTime(a.deadline)}</div>
          <div className={cx('text-xs', dl.tone === 'soon' ? 'font-semibold text-rust' : 'text-slate-500')}>{dl.text}</div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Problem statement" />
            <div className="whitespace-pre-line px-5 py-4 text-sm leading-relaxed text-slate-700">{a.problem_statement}</div>
          </Card>
          <Card>
            <CardHeader title="Marking rubric" subtitle={`${a.criteria.length} criteria · ${fmtMarks(a.max_total)} marks in total`} />
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Criterion</th>
                  <th className="th">What earns marks</th>
                  <th className="th text-right">Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {a.criteria.map((c) => (
                  <tr key={c.id}>
                    <td className="td font-semibold text-navy">{c.name}</td>
                    <td className="td text-slate-600">{c.description}</td>
                    <td className="td text-right font-semibold tabular-nums">{fmtMarks(c.max_marks)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>

        <div className="space-y-6">
          {sub && (
            <Card>
              <CardHeader
                title="Your submission"
                subtitle={`Submitted ${fmtDateTime(sub.submitted_at)} via ${sub.kind === 'github' ? 'GitHub link' : sub.kind === 'paste' ? 'pasted code' : sub.filename}`}
                action={
                  <div className="flex items-center gap-2">
                    <TimingBadge late={sub.is_late} />
                    <StatusBadge status={sub.status} />
                  </div>
                }
              />
              <div className="px-5 py-5">
                <StatusTimeline status={sub.status} events={sub.events} />
                <p className="mt-5 text-sm text-slate-600">
                  {sub.status === 'released' && 'Your results are ready.'}
                  {['submitted', 'evaluating'].includes(sub.status) && 'Your work is being checked against the rubric. This usually takes a few seconds.'}
                  {['ai_draft_ready', 'under_review'].includes(sub.status) && 'The AI draft is with your faculty for review. You will see your marks once they are released.'}
                  {sub.status === 'failed' && 'We could not evaluate this submission. Your faculty has been notified; you can also resubmit.'}
                </p>
                <div className="mt-4 flex gap-2">
                  {sub.status === 'released' && (
                    <Link to={`/student/results/${sub.id}`}>
                      <Button variant="teal">View marks & feedback</Button>
                    </Link>
                  )}
                  {sub.status !== 'released' && !resubmitting && (
                    <Button variant="secondary" onClick={() => setResubmitting(true)}>
                      Resubmit
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )}
          {showForm && (
            <SubmitForm
              assignment={a}
              isResubmission={!!sub}
              onCancel={sub ? () => setResubmitting(false) : undefined}
              onDone={() => {
                setResubmitting(false);
                reload();
              }}
            />
          )}
        </div>
      </div>
    </>
  );
}

function SubmitForm({ assignment, isResubmission, onDone, onCancel }: { assignment: Assignment; isResubmission: boolean; onDone: () => void; onCancel?: () => void }) {
  const [mode, setMode] = useState<Mode>('file');
  const [file, setFile] = useState<File | null>(null);
  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('python');
  const [repo, setRepo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const late = new Date(assignment.deadline) < new Date();

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDrag(false);
    if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const form = new FormData();
    form.append('kind', mode);
    if (mode === 'file') {
      if (!file) return setError('Choose a file to upload.');
      form.append('file', file);
    } else if (mode === 'paste') {
      form.append('code', code);
      form.append('language', language);
    } else {
      form.append('github_url', repo.trim());
    }
    setBusy(true);
    try {
      await api<SubmissionSummary>(`/assignments/${assignment.id}/submissions`, { form, withGeminiKey: true });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setBusy(false);
    }
  }

  const ready = mode === 'file' ? !!file : mode === 'paste' ? code.trim().length > 4 : repo.trim().length > 10;

  return (
    <Card>
      <CardHeader title={isResubmission ? 'Resubmit your work' : 'Submit your work'} subtitle="Upload a file, paste code, or share a public GitHub repository." />
      <form onSubmit={submit} className="space-y-4 px-5 py-5">
        <Tabs
          value={mode}
          onChange={setMode}
          items={[
            { value: 'file', label: <><FileUp className="h-4 w-4" /> Upload file</> },
            { value: 'paste', label: <><ClipboardPaste className="h-4 w-4" /> Paste code</> },
            { value: 'github', label: <><Github className="h-4 w-4" /> GitHub link</> },
          ]}
        />

        {mode === 'file' && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            className={cx(
              'flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition',
              drag ? 'border-navy-600 bg-navy-50' : 'border-slate-300 hover:border-navy-600/50 hover:bg-slate-50',
            )}
          >
            <UploadCloud className="mb-2 h-8 w-8 text-slate-400" />
            {file ? (
              <>
                <div className="text-sm font-semibold text-navy">{file.name}</div>
                <div className="text-xs text-slate-500">{(file.size / 1024).toFixed(1)} KB · click to change</div>
              </>
            ) : (
              <>
                <div className="text-sm font-medium text-navy">Drop a file here or click to browse</div>
                <div className="mt-1 text-xs text-slate-500">.py · .ipynb · .sql · .js · .ts · .zip (projects) — max 10 MB</div>
              </>
            )}
            <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
        )}

        {mode === 'paste' && (
          <div className="space-y-2">
            <select className="input w-48" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="python">Python</option>
              <option value="sql">SQL</option>
              <option value="javascript">JavaScript</option>
              <option value="typescript">TypeScript</option>
            </select>
            <textarea
              className="input h-64 resize-y font-mono text-[12.5px] leading-relaxed"
              placeholder="Paste your code here…"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
            />
          </div>
        )}

        {mode === 'github' && (
          <div>
            <input className="input font-mono" placeholder="https://github.com/username/repository" value={repo} onChange={(e) => setRepo(e.target.value)} />
            <p className="mt-1.5 text-xs text-slate-500">The repository must be public. EvalAI downloads it and reads the source files.</p>
          </div>
        )}

        {late && (
          <div className="flex items-start gap-2 rounded-md bg-rust-50 px-3 py-2.5 text-xs text-rust">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> The deadline has passed. You can still submit, but it will be flagged as late.
          </div>
        )}
        {error && <ErrorBanner message={error} />}

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-slate-500">
            Evaluation engine: {geminiKeyStore.get() ? 'Gemini (your key)' : 'server default'}
          </span>
          <div className="flex gap-2">
            {onCancel && (
              <Button type="button" variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button type="submit" loading={busy} disabled={!ready}>
              <Send className="h-4 w-4" /> Submit
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
