import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, ClipboardList, Siren, FileWarning, Activity, Loader2,
  Users, ListChecks, Clock, AlertTriangle, Plus, RefreshCw, CheckCircle2, Eye,
} from 'lucide-react';
import type { ActivityEntry, AppUser, EmergencyAlert, IssueReport, Task } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { timeAgo } from '@/lib/activity';
import { createTask, updateAlertStatus, updateIssueStatus, updateTaskStatus } from '@/lib/actions';
import { StatCard, SectionCard, EmptyState } from '@/components/Cards';
import { StatusBadge } from '@/components/Badge';
import { DashboardLayout } from '@/components/DashboardLayout';
import { ToastStack, makeToastApi } from '@/components/Toast';
import type { Toast } from '@/components/Toast';

const NAV: { id: NavId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', icon: ClipboardList },
  { id: 'alerts', label: 'Emergency Alerts', icon: Siren },
  { id: 'reports', label: 'Issue Reports', icon: FileWarning },
  { id: 'activity', label: 'Recent Activity', icon: Activity },
];

type TaskWithUser = Task & { assignee?: { name: string } | null };
type NavId = 'overview' | 'tasks' | 'alerts' | 'reports' | 'activity';

export function AdminDashboard({ user, onSignOut }: { user: AppUser; onSignOut: () => void }) {
  const [active, setActive] = useState<NavId>('overview');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = makeToastApi(setToasts);

  const [tasks, setTasks] = useState<TaskWithUser[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [reports, setReports] = useState<IssueReport[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [workers, setWorkers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDomain, setTaskDomain] = useState('hospital');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [creating, setCreating] = useState(false);

  const loadAll = useCallback(async () => {
    const [t, a, r, act, u] = await Promise.all([
      supabase.from('tasks').select('*, assignee:app_users!tasks_assigned_to_fkey(name)').order('created_at', { ascending: false }).limit(50),
      supabase.from('emergency_alerts').select('*').order('created_at', { ascending: false }).limit(30),
      supabase.from('issue_reports').select('*').order('created_at', { ascending: false }).limit(30),
      supabase.from('activity_log').select('*').order('created_at', { ascending: false }).limit(15),
      supabase.from('app_users').select('*').in('role', ['user', 'child']).order('name'),
    ]);
    if (t.data) setTasks(t.data as TaskWithUser[]);
    if (a.data) setAlerts(a.data as EmergencyAlert[]);
    if (r.data) setReports(r.data as IssueReport[]);
    if (act.data) setActivity(act.data as ActivityEntry[]);
    if (u.data) {
      const list = u.data as AppUser[];
      setWorkers(list);
      setTaskAssignee((prev) => (prev && list.some((w) => w.id === prev) ? prev : list[0]?.id ?? ''));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
    const channel = supabase
      .channel('admin-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'emergency_alerts' }, () => {
        loadAll();
        toast.push('warning', 'New emergency alert received');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'issue_reports' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_log' }, () => loadAll())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadAll]);

  const stats = useMemo(() => {
    const activeAlerts = alerts.filter((a) => a.status === 'active').length;
    return {
      totalUsers: workers.length + 1,
      totalTasks: tasks.length,
      pendingTasks: tasks.filter((t) => t.status !== 'completed').length,
      activeAlerts,
    };
  }, [tasks, alerts, workers]);

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskAssignee) {
      toast.push('error', 'Select a user to assign the task to.');
      return;
    }
    setCreating(true);
    try {
      await createTask(user, {
        title: taskTitle,
        description: taskDesc,
        domain: taskDomain as Task['domain'],
        assignedTo: taskAssignee,
      });
      setTaskTitle('');
      setTaskDesc('');
      setShowTaskForm(false);
      toast.push('success', 'Task created and assigned.');
      loadAll();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could not create the task.');
    } finally {
      setCreating(false);
    }
  }

  async function handleAlertAction(alert: EmergencyAlert, status: 'acknowledged' | 'resolved') {
    try {
      await updateAlertStatus(alert.id, status);
      toast.push('success', `Alert ${status}.`);
      loadAll();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could not update the alert.');
    }
  }

  async function handleIssueStatus(issue: IssueReport, status: IssueReport['status']) {
    try {
      await updateIssueStatus(issue.id, status);
      toast.push('success', `Report marked ${status}.`);
      loadAll();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could not update the report.');
    }
  }

  async function handleTaskStatus(task: Task, status: Task['status']) {
    try {
      await updateTaskStatus(task.id, status);
      loadAll();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could not update the task.');
    }
  }

  const content = {
    overview: (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={Users} label="Total Users" value={stats.totalUsers} accent="bg-sky-600/20 text-sky-400" />
          <StatCard icon={ListChecks} label="Assigned Tasks" value={stats.totalTasks} accent="bg-indigo-500/20 text-indigo-300" hint="All time" />
          <StatCard icon={Clock} label="Pending Tasks" value={stats.pendingTasks} accent="bg-amber-500/20 text-amber-400" hint="Not yet completed" />
          <StatCard icon={AlertTriangle} label="Active Alerts" value={stats.activeAlerts} accent="bg-red-500/20 text-red-400" hint="Awaiting response" />
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <SectionCard title="Latest Emergency Alerts" icon={Siren} action={<button onClick={() => setActive('alerts')} className="text-xs text-sky-400 hover:text-sky-300">View all</button>}>
            {alerts.length === 0 ? (
              <EmptyState icon={CheckCircle2} text="No alerts — all quiet." />
            ) : (
              <ul className="space-y-3">
                {alerts.slice(0, 4).map((a) => (
                  <li key={a.id} className={`rounded-lg border p-3 ${a.status === 'active' ? 'border-red-500/40 bg-red-500/5' : 'border-navy-600 bg-navy-800/50'}`}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-semibold text-white">{a.user_name}</span>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="text-xs text-slate-400">{a.message} · {a.location} · {timeAgo(a.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
          <SectionCard title="Recent Activity" icon={Activity} action={<button onClick={() => setActive('activity')} className="text-xs text-sky-400 hover:text-sky-300">View all</button>}>
            {activity.length === 0 ? (
              <EmptyState icon={Activity} text="No activity yet." />
            ) : (
              <ul className="space-y-2.5">
                {activity.slice(0, 6).map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3 text-sm">
                    <div className="w-1.5 h-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0" />
                    <div>
                      <p className="text-slate-200"><span className="font-medium text-white">{entry.actor}</span> — {entry.action}</p>
                      {entry.detail && <p className="text-xs text-slate-500">{entry.detail}</p>}
                    </div>
                    <span className="ml-auto text-xs text-slate-600 shrink-0">{timeAgo(entry.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>
    ),
    tasks: (
      <SectionCard
        title="Task Assignment"
        icon={ClipboardList}
        action={
          <button className="btn-primary !py-2 !px-3 text-xs" onClick={() => setShowTaskForm((v) => !v)}>
            <Plus size={14} /> New Task
          </button>
        }
      >
        {showTaskForm && (
          <form onSubmit={handleCreateTask} className="mb-5 grid sm:grid-cols-2 gap-3 bg-navy-800/60 border border-navy-600 rounded-xl p-4 animate-fade-up">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1">Task title</label>
              <input className="input-field" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="e.g. Inspect assembly line 2" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Domain</label>
              <select className="input-field" value={taskDomain} onChange={(e) => setTaskDomain(e.target.value)}>
                <option value="hospital">Hospital</option>
                <option value="industry">Industry</option>
                <option value="construction">Construction</option>
                <option value="family">Family</option>
                <option value="personal">Personal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Assign to</label>
              <select className="input-field" value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)}>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>{w.name} ({w.role})</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1">Description</label>
              <textarea className="input-field min-h-20" value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} placeholder="Details the assignee should know" />
            </div>
            <div className="sm:col-span-2 flex gap-2 justify-end">
              <button type="button" className="btn-secondary" onClick={() => setShowTaskForm(false)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={creating}>
                {creating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Assign Task
              </button>
            </div>
          </form>
        )}
        {loading ? (
          <EmptyState icon={Loader2} text="Loading tasks…" />
        ) : tasks.length === 0 ? (
          <EmptyState icon={ClipboardList} text="No tasks yet. Create one to get started." />
        ) : (
          <ul className="space-y-3">
            {tasks.map((task) => (
              <li key={task.id} className="rounded-xl border border-navy-600 bg-navy-800/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-white">{task.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {task.assignee?.name ?? 'Unknown'} · {task.domain} · {timeAgo(task.created_at)}
                    </p>
                    {task.description && <p className="text-sm text-slate-400 mt-1.5">{task.description}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={task.status} />
                    {task.status !== 'completed' && (
                      <button className="btn-secondary !py-1.5 !px-2.5 text-xs" onClick={() => handleTaskStatus(task, 'completed')}>
                        <CheckCircle2 size={13} /> Complete
                      </button>
                    )}
                    {task.status === 'pending' && (
                      <button className="btn-secondary !py-1.5 !px-2.5 text-xs" onClick={() => handleTaskStatus(task, 'in_progress')}>
                        <Eye size={13} /> Start
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    ),
    alerts: (
      <SectionCard title="Emergency Alerts" icon={Siren} action={<button onClick={loadAll} className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1"><RefreshCw size={12} /> Refresh</button>}>
        {alerts.length === 0 ? (
          <EmptyState icon={CheckCircle2} text="No emergency alerts. Everything is calm." />
        ) : (
          <ul className="space-y-3">
            {alerts.map((a) => (
              <li key={a.id} className={`rounded-xl border p-4 ${a.status === 'active' ? 'border-red-500/50 bg-red-500/10' : 'border-navy-600 bg-navy-800/50'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-white">{a.user_name} <span className="font-normal text-slate-400 text-xs">· {timeAgo(a.created_at)}</span></p>
                    <p className="text-sm text-slate-300 mt-0.5">{a.message}</p>
                    <p className="text-xs text-slate-500 mt-0.5">Location: {a.location}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={a.status} />
                    {a.status === 'active' && (
                      <button className="btn-secondary !py-1.5 !px-2.5 text-xs" onClick={() => handleAlertAction(a, 'acknowledged')}>Acknowledge</button>
                    )}
                    {a.status !== 'resolved' && (
                      <button className="btn-primary !py-1.5 !px-2.5 text-xs" onClick={() => handleAlertAction(a, 'resolved')}>Resolve</button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    ),
    reports: (
      <SectionCard title="Industrial & Construction Reports" icon={FileWarning}>
        {reports.length === 0 ? (
          <EmptyState icon={FileWarning} text="No issue reports yet." />
        ) : (
          <ul className="space-y-3">
            {reports.map((r) => (
              <li key={r.id} className="rounded-xl border border-navy-600 bg-navy-800/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-semibold text-white capitalize">{r.category.replace('_', ' ')}</span>
                      <StatusBadge status={r.severity} />
                      <span className="text-xs text-slate-500">{r.domain}</span>
                    </div>
                    <p className="text-sm text-slate-300">{r.description}</p>
                    <p className="text-xs text-slate-500 mt-1">{r.user_name} · {timeAgo(r.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.status} />
                    {r.status === 'open' && (
                      <button className="btn-secondary !py-1.5 !px-2.5 text-xs" onClick={() => handleIssueStatus(r, 'investigating')}>Investigate</button>
                    )}
                    {r.status !== 'resolved' && (
                      <button className="btn-primary !py-1.5 !px-2.5 text-xs" onClick={() => handleIssueStatus(r, 'resolved')}>Resolve</button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    ),
    activity: (
      <SectionCard title="Recent Activity" icon={Activity} action={<button onClick={loadAll} className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1"><RefreshCw size={12} /> Refresh</button>}>
        {activity.length === 0 ? (
          <EmptyState icon={Activity} text="No activity recorded yet." />
        ) : (
          <ul className="space-y-2.5">
            {activity.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 text-sm">
                <div className="w-1.5 h-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0" />
                <div>
                  <p className="text-slate-200"><span className="font-medium text-white">{entry.actor}</span> — {entry.action}</p>
                  {entry.detail && <p className="text-xs text-slate-500">{entry.detail}</p>}
                </div>
                <span className="ml-auto text-xs text-slate-600 shrink-0">{timeAgo(entry.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    ),
  };

  const activeItem = NAV.find((n) => n.id === active);

  return (
    <DashboardLayout user={user} navItems={NAV} activeId={active} onNavigate={setActive} onSignOut={onSignOut}>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold text-white">{activeItem?.label}</h1>
        <p className="text-sm text-slate-400 mt-0.5">Command center — live updates across all domains</p>
      </div>
      {content[active]}
      <ToastStack toasts={toasts} dismiss={toast.dismiss} />
    </DashboardLayout>
  );
}
