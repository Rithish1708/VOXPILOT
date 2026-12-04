import type { ReactNode } from 'react';

const toneMap = {
  green: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  red: 'bg-red-500/15 text-red-400 border-red-500/30',
  amber: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  blue: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  gray: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
} as const;

export type BadgeTone = keyof typeof toneMap;

export function Badge({ tone = 'gray', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${toneMap[tone]}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, BadgeTone> = {
    active: 'red',
    acknowledged: 'amber',
    resolved: 'green',
    completed: 'green',
    pending: 'amber',
    in_progress: 'blue',
    open: 'red',
    investigating: 'amber',
    approved: 'green',
    denied: 'gray',
    delivered: 'blue',
    failed: 'red',
    expired: 'gray',
    low: 'gray',
    medium: 'amber',
    high: 'red',
    critical: 'red',
  };
  return <Badge tone={map[status] ?? 'gray'}>{status.replace('_', ' ')}</Badge>;
}
