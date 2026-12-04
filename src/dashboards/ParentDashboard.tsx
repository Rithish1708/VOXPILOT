import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard, MonitorSmartphone, ClipboardList, Check, X, MonitorSpeaker,
  ShieldCheck, Clock, CheckCircle2, Loader2, XCircle,
} from 'lucide-react';
import type { ActionRequest, AppUser, DeviceCommand, Task } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { timeAgo } from '@/lib/activity';
import { decideActionRequest } from '@/lib/actions';
import { StatCard, SectionCard, EmptyState } from '@/components/Cards';
import { StatusBadge } from '@/components/Badge';
import { DashboardLayout } from '@/components/DashboardLayout';
import { ToastStack, makeToastApi } from '@/components/Toast';
import type { Toast } from '@/components/Toast';

type NavId = 'overview' | 'requests' | 'device';

const NAV: { id: NavId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'requests', label: 'Action Requests', icon: ClipboardList },
  { id: 'device', label: 'Device Status', icon: MonitorSmartphone },
];

const ACTION_LABELS: Record<ActionRequest['action'], string> = {
  extra_screen_time: 'Extra screen time',
  new_app_install: 'Install a new app',
  later_bedtime: 'Later bedtime',
  device_unmute: 'Unmute device',
};

export function ParentDashboard({ user, onSignOut }: { user: AppUser; onSignOut: () => void }) {
  const [active, setActive] = useState<NavId>('overview');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = makeToastApi(setToasts);

  const [requests, setRequests] = useState<ActionRequest[]>([]);
  const [childTasks, setChildTasks] = useState<Task[]>([]);
  const [commands, setCommands] = useState<DeviceCommand[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    const [r, t, c] = await Promise.all([
      supabase.from('action_requests').select('*').order('created_at', { ascending: false }).limit(30),
      supabase.from('tasks').select('*').eq('domain', 'family').order('created_at', { ascending: false }).limit(20),
      supabase.from('device_commands').select('*').order('created_at', { ascending: false }).limit(15),
    ]);
    if (r.data) setRequests(r.data as ActionRequest[]);
    if (t.data) setChildTasks(t.data as Task[]);
    if (c.data) setCommands(c.data as DeviceCommand[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
    const channel = supabase
      .channel('parent-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'action_requests' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'device_commands' }, () => loadAll())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadAll]);

  async function decide(request: ActionRequest, status: 'approved' | 'denied') {
    try {
      await decideActionRequest(request.id, status);
      toast.push('success', `Request ${status}.`);
      loadAll();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could not update the request.');
    }
  }

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const lastCommand = commands[0];
  const deviceOnline = lastCommand ? Date.now() - new Date(lastCommand.created_at).getTime() < 30 * 60 * 1000 : false;

  const content = {
    overview: (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={ClipboardList} label="Pending Requests" value={pendingCount} accent="bg-amber-500/20 text-amber-400" hint="Waiting for your decision" />
          <StatCard icon={CheckCircle2} label="Approved" value={requests.filter((r) => r.status === 'approved').length} accent="bg-emerald-500/20 text-emerald-400" />
          <StatCard icon={MonitorSmartphone} label="Child Device" value={deviceOnline ? 'Active' : 'Idle'} accent="bg-sky-600/20 text-sky-400" hint="Based on recent command activity" />
          <StatCard icon={ShieldCheck} label="Safety Mode" value="On" accent="bg-emerald-500/20 text-emerald-400" hint="Volume control only" />
        </div>
        <SectionCard title="Child Activities" icon={ClipboardList}>
          {loading ? (
            <EmptyState icon={Loader2} text="Loading…" />
          ) : childTasks.length === 0 ? (
            <EmptyState icon={ClipboardList} text="No family activities assigned yet." />
          ) : (
            <ul className="space-y-2.5">
              {childTasks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 rounded-lg border border-navy-600 bg-navy-800/50 p-3">
                  <div>
                    <p className="text-sm font-medium text-white">{t.title}</p>
                    <p className="text-xs text-slate-500">{timeAgo(t.created_at)}</p>
                  </div>
                  <StatusBadge status={t.status} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    ),
    requests: (
      <SectionCard title="Authorized-Action Requests" icon={ClipboardList}>
        <p className="text-sm text-slate-400 mb-4">
          Requests your child submitted from their device. Approving or denying only changes the
          request status — no hidden device actions are performed.
        </p>
        {loading ? (
          <EmptyState icon={Loader2} text="Loading…" />
        ) : requests.length === 0 ? (
          <EmptyState icon={ClipboardList} text="No requests from your child yet." />
        ) : (
          <ul className="space-y-3">
            {requests.map((r) => (
              <li key={r.id} className="rounded-xl border border-navy-600 bg-navy-800/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {ACTION_LABELS[r.action] ?? r.action}
                      <span className="ml-2 text-xs font-normal text-slate-500">{r.child_name} · {timeAgo(r.created_at)}</span>
                    </p>
                    {r.reason && <p className="text-sm text-slate-400 mt-1">“{r.reason}”</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.status} />
                    {r.status === 'pending' && (
                      <>
                        <button className="btn-primary !py-1.5 !px-2.5 text-xs" onClick={() => decide(r, 'approved')}>
                          <Check size={13} /> Approve
                        </button>
                        <button className="btn-secondary !py-1.5 !px-2.5 text-xs" onClick={() => decide(r, 'denied')}>
                          <X size={13} /> Deny
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    ),
    device: (
      <div className="space-y-6">
        <SectionCard title="Child Device Status" icon={MonitorSmartphone}>
          <div className="flex items-center gap-4 rounded-xl border border-navy-600 bg-navy-800/50 p-4">
            <div className={`p-3 rounded-xl ${deviceOnline ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-500/15 text-slate-400'}`}>
              <MonitorSpeaker size={24} />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Registered device — voxact-laptop-01</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {deviceOnline ? 'Recently active (command activity seen)' : 'No recent activity'}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1.5">
            <ShieldCheck size={12} className="text-emerald-400" />
            Parental safety mode: only explicit volume up/down commands can reach this device. No other
            remote actions are permitted.
          </p>
        </SectionCard>
        <SectionCard title="Device Command History" icon={Clock}>
          {commands.length === 0 ? (
            <EmptyState icon={Clock} text="No device commands yet." />
          ) : (
            <ul className="space-y-2.5">
              {commands.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-navy-600 bg-navy-800/50 p-3">
                  <div className="flex items-center gap-2.5">
                    {c.status === 'completed' ? (
                      <CheckCircle2 size={15} className="text-emerald-400" />
                    ) : c.status === 'failed' ? (
                      <XCircle size={15} className="text-red-400" />
                    ) : (
                      <Clock size={15} className="text-slate-500" />
                    )}
                    <div>
                      <p className="text-sm text-white">{c.command_type.replace('_', ' ').toLowerCase()}</p>
                      <p className="text-xs text-slate-500">{timeAgo(c.created_at)}{c.result_note ? ` · ${c.result_note}` : ''}</p>
                    </div>
                  </div>
                  <StatusBadge status={c.status} />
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
        <p className="text-sm text-slate-400 mt-0.5">Family safety, with full transparency</p>
      </div>
      {content[active]}
      <ToastStack toasts={toasts} dismiss={toast.dismiss} />
    </DashboardLayout>
  );
}
