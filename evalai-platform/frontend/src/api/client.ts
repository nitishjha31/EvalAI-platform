export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const TOKEN_KEY = 'evalai.token';
const GEMINI_KEY = 'evalai.geminiKey';

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export const tokenStore = {
  get: () => safeStorage()?.getItem(TOKEN_KEY) ?? null,
  set: (t: string) => safeStorage()?.setItem(TOKEN_KEY, t),
  clear: () => safeStorage()?.removeItem(TOKEN_KEY),
};

/** The user's own Gemini key lives only in their browser and is sent per request in a header. */
export const geminiKeyStore = {
  get: () => safeStorage()?.getItem(GEMINI_KEY) ?? '',
  set: (k: string) => safeStorage()?.setItem(GEMINI_KEY, k),
  clear: () => safeStorage()?.removeItem(GEMINI_KEY),
};

interface Options {
  method?: string;
  body?: unknown;
  form?: FormData;
  /** Attach the stored Gemini key (or a specific key) as X-Gemini-Api-Key. */
  withGeminiKey?: boolean | string;
}

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.withGeminiKey) {
    const key = typeof opts.withGeminiKey === 'string' ? opts.withGeminiKey : geminiKeyStore.get();
    if (key) headers['X-Gemini-Api-Key'] = key;
  }
  let body: BodyInit | undefined;
  if (opts.form) {
    body = opts.form;
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body });
  } catch {
    throw new ApiError(0, 'Cannot reach the EvalAI server. Make sure the backend is running on port 8000.');
  }

  if (res.status === 401 && !path.startsWith('/auth/')) {
    tokenStore.clear();
    window.dispatchEvent(new Event('evalai:unauthorized'));
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    let message = res.statusText || 'Request failed';
    if (res.status >= 500 && typeof data === 'string' && data.includes('ECONNREFUSED')) {
      message = 'Cannot reach the EvalAI server. Make sure the backend is running on port 8000.';
    }
    if (data && typeof data === 'object' && 'detail' in data) {
      const detail = (data as { detail: unknown }).detail;
      if (typeof detail === 'string') message = detail;
      else if (Array.isArray(detail)) {
        message = detail
          .map((d: { msg?: string; loc?: (string | number)[] }) => {
            const field = (d.loc ?? []).slice(1).join('.');
            return field ? `${field}: ${d.msg}` : d.msg;
          })
          .join('; ');
      }
    }
    throw new ApiError(res.status, message);
  }
  return data as T;
}
