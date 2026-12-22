import { ArrowLeft, GripVertical, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import type { Assignment, Meta } from '../../api/types';
import { Button, Card, CardHeader, ErrorBanner, PageHeader, Spinner } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { fmtMarks } from '../../lib/format';
import { useApi } from '../../lib/useApi';

interface Row {
  key: number;
  name: string;
  description: string;
  max_marks: string;
}

const SUGGESTED: Record<string, [string, string, number][]> = {
  DA: [
    ['Query correctness', 'Every business question is answered with correct results.', 10],
    ['CTE usage', 'Complex logic is broken into readable common table expressions.', 10],
    ['Window functions', 'Rankings, running totals and period comparisons use window functions.', 10],
    ['Indexing & performance', 'Suitable indexes; queries avoid unnecessary full scans.', 10],
    ['Readability & comments', 'Consistent formatting, meaningful aliases and comments.', 10],
  ],
  DS: [
    ['EDA & data understanding', 'Explores distributions, missing values, class balance and relationships.', 10],
    ['Data leakage prevention', 'Splits before fitting preprocessing; uses pipelines correctly.', 10],
    ['Model validation (cross-validation)', 'Uses (stratified) K-fold cross-validation.', 10],
    ['Metrics & ROC-AUC', 'Reports ROC-AUC and suitable metrics, with interpretation.', 10],
    ['Code quality & documentation', 'Readable notebook with markdown explanations.', 10],
  ],
  FSD: [
    ['REST API design', 'Resource-oriented routes, correct HTTP methods and status codes.', 10],
    ['JWT & security', 'Password hashing, signed JWTs, protected routes, secrets from environment.', 10],
    ['Error handling', 'Consistent error responses; failures caught and reported.', 10],
    ['Input validation', 'Request bodies validated with a schema.', 10],
    ['Project structure', 'Routes, models, services and config are separated.', 10],
  ],
  GenAI: [
    ['RAG chunking strategy', 'Sensible chunk size and overlap; embeddings in a vector store.', 10],
    ['Prompt guardrails', 'Answers restricted to context; refuses when unsure; output validated.', 10],
    ['Prompt-injection defense', 'Untrusted input delimited; override attempts detected.', 10],
    ['LLM integration & error handling', 'Timeouts, retries and graceful failures around model calls.', 10],
    ['Documentation', 'README explaining design choices and limitations.', 10],
  ],
};

let nextKey = 1;
const newRow = (name = '', description = '', marks: number | string = 10): Row => ({ key: nextKey++, name, description, max_marks: String(marks) });

function defaultDeadline(): string {
  const d = new Date(Date.now() + 7 * 86400000);
  d.setHours(23, 59, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function CreateAssignment() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: meta, loading } = useApi<Meta>('/meta');
  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState(user?.domain ?? 'DS');
  const [batch, setBatch] = useState('');
  const [deadline, setDeadline] = useState(defaultDeadline);
  const [problem, setProblem] = useState('');
  const [rows, setRows] = useState<Row[]>(() => [newRow()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const batches = useMemo(() => meta?.batches[domain] ?? [], [meta, domain]);
  useEffect(() => {
    if (batches.length && !batches.includes(batch)) setBatch(batches[0]);
  }, [batches, batch]);

  const total = rows.reduce((s, r) => s + (parseFloat(r.max_marks) || 0), 0);

  function update(key: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function loadSuggested() {
    setRows((SUGGESTED[domain] ?? []).map(([n, d, m]) => newRow(n, d, m)));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const criteria = rows
      .filter((r) => r.name.trim())
      .map((r) => ({ name: r.name.trim(), description: r.description.trim(), max_marks: parseFloat(r.max_marks) }));
    if (!criteria.length) return setError('Add at least one rubric criterion.');
    if (criteria.some((c) => !(c.max_marks > 0))) return setError('Every criterion needs max marks greater than 0.');
    setBusy(true);
    try {
      await api<Assignment>('/assignments', {
        body: { title, domain, batch, problem_statement: problem, deadline: new Date(deadline).toISOString(), criteria },
      });
      navigate('/faculty/assignments');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the assignment');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner />;

  return (
    <>
      <Link to="/faculty/assignments" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy">
        <ArrowLeft className="h-4 w-4" /> Assignments
      </Link>
      <PageHeader title="New assignment" subtitle="Define the task, the deadline and the rubric. EvalAI evaluates every submission against these exact criteria." />
      <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Card>
          <CardHeader title="Assignment details" />
          <div className="space-y-4 px-5 py-5">
            <div>
              <label className="label">Title</label>
              <input className="input" required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Customer Churn Prediction" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Domain</label>
                <select className="input" value={domain} onChange={(e) => setDomain(e.target.value)}>
                  {(meta?.domains ?? []).map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Batch</label>
                <select className="input" value={batch} onChange={(e) => setBatch(e.target.value)} required>
                  {batches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="label">Deadline</label>
              <input type="datetime-local" className="input" required value={deadline} onChange={(e) => setDeadline(e.target.value)} />
              <p className="mt-1 text-xs text-slate-500">Submissions after this time are automatically flagged as late.</p>
            </div>
            <div>
              <label className="label">Problem statement</label>
              <textarea
                className="input h-56 resize-y leading-relaxed"
                required
                minLength={10}
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                placeholder="Describe the task, the dataset or starter code, and what a complete solution must include."
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Marking rubric"
            subtitle={`${rows.length} criteria · ${fmtMarks(total)} marks in total`}
            action={
              <Button type="button" variant="secondary" size="sm" onClick={loadSuggested}>
                <Sparkles className="h-3.5 w-3.5" /> Suggested for {domain}
              </Button>
            }
          />
          <div className="space-y-3 px-5 py-5">
            {rows.map((r, i) => (
              <div key={r.key} className="grid grid-cols-[18px_minmax(0,1fr)_90px_32px] items-start gap-2 rounded-md border border-slate-200 bg-slate-50/60 p-3">
                <GripVertical className="mt-2.5 h-4 w-4 text-slate-300" />
                <div className="space-y-2">
                  <input className="input" placeholder={`Criterion ${i + 1} name`} value={r.name} onChange={(e) => update(r.key, { name: e.target.value })} />
                  <textarea
                    className="input h-16 resize-y text-[13px]"
                    placeholder="What earns full marks for this criterion?"
                    value={r.description}
                    onChange={(e) => update(r.key, { description: e.target.value })}
                  />
                </div>
                <div>
                  <input type="number" min="0.5" step="0.5" className="input text-right" value={r.max_marks} onChange={(e) => update(r.key, { max_marks: e.target.value })} />
                  <div className="mt-1 text-center text-[10px] uppercase tracking-wide text-slate-400">Max marks</div>
                </div>
                <button
                  type="button"
                  onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs))}
                  className="mt-1.5 rounded p-1.5 text-slate-400 hover:bg-rust-50 hover:text-rust"
                  title="Remove criterion"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <Button type="button" variant="ghost" onClick={() => setRows((rs) => [...rs, newRow()])}>
              <Plus className="h-4 w-4" /> Add criterion
            </Button>
          </div>
          <div className="border-t border-slate-100 px-5 py-4">
            {error && (
              <div className="mb-3">
                <ErrorBanner message={error} />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Link to="/faculty/assignments">
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" loading={busy}>
                Publish assignment
              </Button>
            </div>
          </div>
        </Card>
      </form>
    </>
  );
}
