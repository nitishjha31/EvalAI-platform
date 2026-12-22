import type { Status } from '../api/types';

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function relative(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  const hours = Math.round(abs / 3600000);
  const days = Math.round(abs / 86400000);
  const span = mins < 60 ? `${mins} min` : hours < 48 ? `${hours} h` : `${days} days`;
  return diff >= 0 ? `in ${span}` : `${span} ago`;
}

export function deadlineLabel(iso: string): { text: string; tone: 'open' | 'soon' | 'closed' } {
  const diff = new Date(iso).getTime() - Date.now();
  if (diff < 0) return { text: `Closed ${relative(iso)}`, tone: 'closed' };
  if (diff < 2 * 86400000) return { text: `Due ${relative(iso)}`, tone: 'soon' };
  return { text: `Due ${relative(iso)}`, tone: 'open' };
}

export function pct(value: number | null | undefined, max: number): number | null {
  if (value === null || value === undefined || !max) return null;
  return Math.round((value / max) * 1000) / 10;
}

export function fmtMarks(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export const STATUS_META: Record<Status, { label: string; className: string; step: number }> = {
  submitted: { label: 'Submitted', className: 'bg-slate-100 text-slate-700 ring-slate-200', step: 0 },
  evaluating: { label: 'Evaluating', className: 'bg-sky-50 text-sky-700 ring-sky-200', step: 1 },
  ai_draft_ready: { label: 'AI draft ready', className: 'bg-amber-50 text-amber-800 ring-amber-200', step: 2 },
  under_review: { label: 'Under review', className: 'bg-violet-50 text-violet-700 ring-violet-200', step: 3 },
  released: { label: 'Released', className: 'bg-teal-50 text-teal-700 ring-teal-100', step: 4 },
  failed: { label: 'Failed', className: 'bg-rust-50 text-rust ring-rust-100', step: 1 },
};

export const LIFECYCLE: Status[] = ['submitted', 'evaluating', 'ai_draft_ready', 'under_review', 'released'];

export const DOMAIN_COLORS: Record<string, string> = {
  DA: '#1F4A80',
  DS: '#0D6661',
  FSD: '#B8924A',
  GenAI: '#7C3AED',
};

export function scoreTone(p: number | null): string {
  if (p === null) return 'text-slate-400';
  if (p >= 75) return 'text-teal-700';
  if (p >= 55) return 'text-amber-700';
  return 'text-rust';
}

export function heatColor(p: number | null): { bg: string; fg: string } {
  if (p === null) return { bg: '#F1F5F9', fg: '#94A3B8' };
  if (p >= 80) return { bg: '#0D6661', fg: '#FFFFFF' };
  if (p >= 70) return { bg: '#5FA39E', fg: '#FFFFFF' };
  if (p >= 60) return { bg: '#E9D9A8', fg: '#5C4A1C' };
  if (p >= 50) return { bg: '#EDB48F', fg: '#5B2A12' };
  return { bg: '#A8461F', fg: '#FFFFFF' };
}
