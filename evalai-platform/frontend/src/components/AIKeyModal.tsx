import { CheckCircle2, Cpu, KeyRound, ShieldCheck, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, geminiKeyStore } from '../api/client';
import type { AiStatus } from '../api/types';
import { Button, Modal } from './ui';

interface VerifyResult {
  valid: boolean;
  message: string;
  model: string | null;
}

export default function AIKeyModal({ open, onClose, onChange }: { open: boolean; onClose: () => void; onChange: () => void }) {
  const [key, setKey] = useState('');
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = geminiKeyStore.get();

  useEffect(() => {
    if (!open) return;
    setKey(geminiKeyStore.get());
    setResult(null);
    setError(null);
    api<AiStatus>('/ai/status').then(setStatus).catch(() => setStatus(null));
  }, [open]);

  async function verify() {
    setVerifying(true);
    setError(null);
    setResult(null);
    try {
      setResult(await api<VerifyResult>('/ai/verify', { method: 'POST', withGeminiKey: key.trim() }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification failed');
    } finally {
      setVerifying(false);
    }
  }

  function save() {
    geminiKeyStore.set(key.trim());
    onChange();
    onClose();
  }

  function remove() {
    geminiKeyStore.clear();
    setKey('');
    setResult(null);
    onChange();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Cpu className="h-5 w-5 text-teal" /> AI configuration
        </span>
      }
      footer={
        <>
          {saved && (
            <Button variant="ghost" onClick={remove} className="mr-auto text-rust">
              Remove key
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!key.trim() || (result !== null && !result.valid)}>
            Save key
          </Button>
        </>
      }
    >
      <div className="space-y-5 px-5 py-5">
        <p className="text-sm text-slate-600">
          EvalAI evaluates submissions with <b>Google Gemini</b> using your own API key. The key stays in this browser and is
          sent only with evaluation requests in the <code className="rounded bg-slate-100 px-1 text-xs">X-Gemini-Api-Key</code> header. It is
          never stored on the server.
        </p>

        <div>
          <label className="label" htmlFor="gemini-key">Gemini API key</label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="gemini-key"
                type="password"
                autoComplete="off"
                className="input pl-9 font-mono"
                placeholder="AIza…"
                value={key}
                onChange={(e) => {
                  setKey(e.target.value);
                  setResult(null);
                }}
              />
            </div>
            <Button variant="secondary" onClick={verify} loading={verifying} disabled={!key.trim()}>
              Verify
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Get a free key from Google AI Studio (aistudio.google.com) → Get API key.
          </p>
        </div>

        {result && (
          <div className={`flex items-start gap-2 rounded-md px-3 py-2.5 text-sm ${result.valid ? 'bg-teal-50 text-teal-700' : 'bg-rust-50 text-rust'}`}>
            {result.valid ? <CheckCircle2 className="mt-0.5 h-4 w-4" /> : <XCircle className="mt-0.5 h-4 w-4" />}
            <div>
              {result.message}
              {result.model && <div className="text-xs opacity-80">Model used for evaluation: {result.model}</div>}
            </div>
          </div>
        )}
        {error && <div className="rounded-md bg-rust-50 px-3 py-2.5 text-sm text-rust">{error}</div>}

        <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-navy">
            <ShieldCheck className="h-4 w-4 text-teal" /> Always available
          </div>
          {status?.server_key_configured
            ? 'A server-wide Gemini key is configured, so evaluation works even without your own key.'
            : 'Without a key, EvalAI uses its built-in domain-aware heuristic engine, so evaluation keeps working offline and during demos.'}
        </div>
      </div>
    </Modal>
  );
}
