import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard, ClipboardList, Plus, Send, Loader2, CheckCircle2, Clock,
  XCircle, ShieldCheck, Mic, Volume2, Volume1,
} from 'lucide-react';
import type { ActionRequest, AppUser, Task } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { timeAgo } from '@/lib/activity';
import { createActionRequest } from '@/lib/actions';
import { StatCard, SectionCard, EmptyState } from '@/components/Cards';
import { StatusBadge } from '@/components/Badge';
import { DashboardLayout } from '@/components/DashboardLayout';
import { ToastStack, makeToastApi } from '@/components/Toast';
import type { Toast } from '@/components/Toast';

type NavId = 'overview' | 'activities' | 'requests';

const NAV: { id: NavId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'activities', label: 'My Activities', icon: ClipboardList },
  { id: 'requests', label: 'Ask Permission', icon: Send },
];

const ACTION_OPTIONS: { value: ActionRequest['action']; label: string }[] = [
  { value: 'extra_screen_time', label: 'Extra screen time' },
  { value: 'new_app_install', label: 'Install a new app' },
  { value: 'later_bedtime', label: 'Later bedtime' },
  { value: 'device_unmute', label: 'Unmute device' },
];

export function ChildDashboard({ user, onSignOut }: { user: AppUser; onSignOut: () => void }) {
  const [active, setActive] = useState<NavId>('overview');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = makeToastApi(setToasts);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [requests, setRequests] = useState<ActionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<ActionRequest['action']>('extra_screen_time');
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);

  const loadAll = useCallback(async () => {
    const [t, r] = await Promise.all([
      supabase.from('tasks').select('*').or(`assigned_to.eq.${user.id},domain.eq.family`).order('created_at', { ascending: false }).limit(20),
      supabase.from('action_requests').select('*').eq('child_id', user.id).order('created_at', { ascending: false }).limit(20),
    ]);
    if (t.data) setTasks(t.data as Task[]);
    if (r.data) setRequests(r.data as ActionRequest[]);
    setLoading(false);
  }, [user.id]);

  useEffect(() => {
    loadAll();
    const channel = supabase
      .channel('child-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'action_requests' }, () => loadAll())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadAll]);

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      await createActionRequest(user, action, reason);
      setReason('');
      toast.push('success', 'Request sent to your parent.');
      loadAll();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could not send the request.');
    } finally {
      setSending(false);
    }
  }

  const pending = requests.filter((r) => r.status === 'pending').length;

  const content = {
    overview: (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={ClipboardList} label="Activities" value={tasks.length} accent="bg-sky-600/20 text-sky-400" />
          <StatCard icon={Clock} label="Waiting" value={pending} accent="bg-amber-500/20 text-amber-400" hint="Parent deciding" />
          <StatCard icon={CheckCircle2} label="Approved" value={requests.filter((r) => r.status === 'approved').length} accent="bg-emerald-500/20 text-emerald-400" />
          <StatCard icon={XCircle} label="Denied" value={requests.filter((r) => r.status === 'denied').length} accent="bg-red-500/20 text-red-400" />
        </div>
        <SectionCard title="Safe Voice Control" icon={Mic}>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-secondary !py-4 flex-col gap-1.5 opacity-60 cursor-not-allowed" disabled>
              <Volume2 size={22} className="text-sky-400" /> Volume Up
            </button>
            <button className="btn-secondary !py-4 flex-col gap-1.5 opacity-60 cursor-not-allowed" disabled>
              <Volume1 size={22} className="text-sky-400" /> Volume Down
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1.5">
            <ShieldCheck size={12} className="text-emerald-400" />
            Volume controls work through the voice assistant when enabled by your parent. No other
            device actions are allowed.
          </p>
        </SectionCard>
      </div>
    ),
    activities: (
      <SectionCard title="My Activities" icon={ClipboardList}>
        {loading ? (
          <EmptyState icon={Loader2} text="Loading…" />
        ) : tasks.length === 0 ? (
          <EmptyState icon={ClipboardList} text="No activities assigned yet." />
        ) : (
          <ul className="space-y-3">
            {tasks.map((t) => (
              <li key={t.id} className="rounded-xl border border-navy-600 bg-navy-800/50 p-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">{t.title}</p>
                  {t.description && <p className="text-sm text-slate-400 mt-1">{t.description}</p>}
                  <p className="text-xs text-slate-500 mt-0.5">assigned {timeAgo(t.created_at)}</p>
                </div>
                <StatusBadge status={t.status} />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    ),
    requests: (
      <div className="space-y-6">
        <SectionCard title="Ask Your Parent" icon={Send}>
          <form onSubmit={submitRequest} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">What do you need?</label>
              <select className="input-field" value={action} onChange={(e) => setAction(e.target.value as ActionRequest['action'])}>
                {ACTION_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Why? (your parent sees this)</label>
              <textarea
                className="input-field min-h-20"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Finished my homework, want to watch a video"
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" className="btn-primary" disabled={sending}>
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Send Request
              </button>
            </div>
          </form>
        </SectionCard>
        <SectionCard title="My Requests" icon={Clock}>
          {requests.length === 0 ? (
            <EmptyState icon={Clock} text="No requests yet." />
          ) : (
            <ul className="space-y-2.5">
              {requests.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-navy-600 bg-navy-800/50 p-3">
                  <div>
                    <p className="text-sm text-white">{ACTION_OPTIONS.find((o) => o.value === r.action)?.label ?? r.action}</p>
                    <p className="text-xs text-slate-500">{timeAgo(r.created_at)}</p>
                  </div>
                  <StatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    ),
  };

  const activeItem = NAV.find((n) => n.id === active);

  return (
    <DashboardLayout user={user} navItems={NAV} activeId={active} onNavigate={setActive} onSignOut={onSignOut}>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold text-white">{activeItem?.label}</h1>
        <p className="text-sm text-slate-400 mt-0.5">Ask, wait, and see the answer — always transparent</p>
      </div>
      {content[active]}
      <ToastStack toasts={toasts} dismiss={toast.dismiss} />
      <div className="h-10" />
    </DashboardLayout>
  );
}
