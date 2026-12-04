import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard, ClipboardList, Siren, FileWarning, Mic, MicOff, Volume2, Volume1,
  Loader2, CheckCircle2, Send, AlertTriangle, MonitorSpeaker, ListChecks, Clock,
  Keyboard, Radio,
} from 'lucide-react';
import type { AppUser, CommandType, Domain, IssueCategory, IssueSeverity, Task } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { timeAgo } from '@/lib/activity';
import { useVoice, speechSupported } from '@/lib/useVoice';
import { parseCommand, approvedPhrases } from '@/lib/commands';
import { raiseEmergencyAlert, reportIssue, sendVolumeCommand, updateTaskStatus } from '@/lib/actions';
import { StatCard, SectionCard, EmptyState } from '@/components/Cards';
import { StatusBadge } from '@/components/Badge';
import { DashboardLayout } from '@/components/DashboardLayout';
import { ToastStack, makeToastApi } from '@/components/Toast';
import type { Toast } from '@/components/Toast';

const NAV: { id: NavId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tasks', label: 'My Tasks', icon: ClipboardList },
  { id: 'voice', label: 'Voice Control', icon: Mic },
  { id: 'reports', label: 'Report Issue', icon: FileWarning },
];

const DEVICE_ID = 'voxact-laptop-01'; // registered Windows device running the agent

interface CommandRecord {
  id: number;
  heard: string;
  label: string;
  status: 'sent' | 'failed' | 'unknown';
  detail: string;
  time: string;
}

type NavId = 'overview' | 'tasks' | 'voice' | 'reports';

export function UserDashboard({ user, onSignOut }: { user: AppUser; onSignOut: () => void }) {
  const [active, setActive] = useState<NavId>('overview');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = makeToastApi(setToasts);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [sosLocation, setSosLocation] = useState('');
  const [sosSending, setSosSending] = useState(false);

  const [category, setCategory] = useState<IssueCategory>('machine_failure');
  const [severity, setSeverity] = useState<IssueSeverity>('medium');
  const [domain, setDomain] = useState<Domain>(user.domain);
  const [description, setDescription] = useState('');
  const [reportSending, setReportSending] = useState(false);

  const [textCommand, setTextCommand] = useState('');
  const [commandLog, setCommandLog] = useState<CommandRecord[]>([]);

  const executeIntent = useCallback(
    async (heard: string) => {
      const parsed = parseCommand(heard);
      const record: CommandRecord = {
        id: Date.now() + Math.random(),
        heard,
        label: parsed.label,
        status: 'unknown',
        detail: '',
        time: new Date().toISOString(),
      };
      try {
        if (parsed.intent === 'help') {
          record.status = 'sent';
          record.detail = 'Emergency alert raised';
          await raiseEmergencyAlert(user, 'Voice command — current location', heard);
          toast.push('warning', parsed.reply);
        } else if (parsed.intent === 'machine_failure') {
          record.status = 'sent';
          record.detail = 'Issue report filed';
          await reportIssue(user, {
            category: 'machine_failure',
            domain: user.domain === 'construction' ? 'construction' : 'industry',
            description: 'Machine failure reported via voice command.',
            severity: 'high',
          });
          toast.push('success', parsed.reply);
        } else if (parsed.intent === 'construction_hazard') {
          record.status = 'sent';
          record.detail = 'Issue report filed';
          await reportIssue(user, {
            category: 'safety_hazard',
            domain: 'construction',
            description: 'Workplace hazard reported via voice command.',
            severity: 'high',
          });
          toast.push('success', parsed.reply);
        } else if (parsed.commandType) {
          record.status = 'sent';
          record.detail = `Sent to ${DEVICE_ID}`;
          await sendVolumeCommand(user, parsed.commandType, DEVICE_ID);
          toast.push('info', parsed.reply);
        } else {
          record.status = 'failed';
          record.detail = 'Not an approved command';
          toast.push('error', parsed.reply);
        }
      } catch (err) {
        record.status = 'failed';
        record.detail = err instanceof Error ? err.message : 'Command failed';
        toast.push('error', record.detail);
      }
      setCommandLog((prev) => [record, ...prev].slice(0, 20));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user],
  );

  const voice = useVoice({ onFinalTranscript: executeIntent });

  const loadTasks = useCallback(async () => {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('assigned_to', user.id)
      .order('created_at', { ascending: false });
    if (!error && data) setTasks(data as Task[]);
    setLoading(false);
  }, [user.id]);

  useEffect(() => {
    loadTasks();
    const channel = supabase
      .channel('user-tasks')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => loadTasks())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadTasks]);

  async function handleSos(e: React.FormEvent) {
    e.preventDefault();
    setSosSending(true);
    try {
      await raiseEmergencyAlert(user, sosLocation, 'Emergency help requested');
      setSosLocation('');
      toast.push('warning', 'Emergency alert sent. The admin has been notified.');
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could not send the alert.');
    } finally {
      setSosSending(false);
    }
  }

  async function handleReport(e: React.FormEvent) {
    e.preventDefault();
    setReportSending(true);
    try {
      await reportIssue(user, { category, domain, description, severity });
      setDescription('');
      toast.push('success', 'Issue report submitted.');
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could not submit the report.');
    } finally {
      setReportSending(false);
    }
  }

  async function handleTextCommand(e: React.FormEvent) {
    e.preventDefault();
    const text = textCommand.trim();
    if (!text) return;
    setTextCommand('');
    await executeIntent(text);
  }

  async function handleVolume(commandType: CommandType) {
    try {
      await sendVolumeCommand(user, commandType, DEVICE_ID);
      toast.push('info', `${commandType === 'VOLUME_UP' ? 'Volume up' : 'Volume down'} command sent to ${DEVICE_ID}.`);
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could not send the command.');
    }
  }

  const pendingCount = tasks.filter((t) => t.status !== 'completed').length;
  const completedCount = tasks.length - pendingCount;

  const voicePanel = (
    <div className="space-y-6">
      <SectionCard title="Voice Control" icon={Mic}>
        {!speechSupported() && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 mb-4">
            <AlertTriangle size={16} className="text-amber-400 mt-0.5 shrink-0" />
            <p className="text-sm text-amber-200 leading-relaxed">
              This browser does not support the Web Speech API. Use Chrome or Edge on desktop, or use
              the text fallback below — every command works either way.
            </p>
          </div>
        )}
        <div className="flex flex-col items-center py-6">
          <button
            onClick={voice.listening ? voice.stop : voice.start}
            disabled={!speechSupported()}
            className={`w-28 h-28 rounded-full flex items-center justify-center transition-all duration-300 ${
              voice.listening
                ? 'bg-red-600 animate-pulse-ring'
                : 'bg-sky-600 hover:bg-sky-500 hover:scale-105 disabled:opacity-40 disabled:hover:scale-100'
            }`}
            aria-label={voice.listening ? 'Stop listening' : 'Start listening'}
          >
            {voice.listening ? <MicOff size={36} className="text-white" /> : <Mic size={36} className="text-white" />}
          </button>
          <p className="mt-4 text-sm font-medium text-white">
            {voice.listening ? 'Listening… speak a command' : 'Tap to start voice control'}
          </p>
          {voice.listening && voice.interim && (
            <p className="mt-2 text-sm text-sky-300 italic animate-listening">“{voice.interim}”</p>
          )}
          {voice.error && <p className="mt-2 text-xs text-red-400">{voice.error}</p>}
        </div>
        <div className="border-t border-navy-700/60 pt-4">
          <p className="text-xs uppercase tracking-wider text-slate-500 font-medium mb-2">Approved commands</p>
          <div className="flex flex-wrap gap-2">
            {approvedPhrases.map((p: string) => (
              <span key={p} className="text-xs bg-navy-800 border border-navy-600 rounded-full px-3 py-1 text-slate-300">
                “{p}”
              </span>
            ))}
          </div>
        </div>
        <form onSubmit={handleTextCommand} className="mt-4 flex gap-2">
          <input
            className="input-field flex-1"
            value={textCommand}
            onChange={(e) => setTextCommand(e.target.value)}
            placeholder='Text fallback — type a command, e.g. "volume up"'
          />
          <button type="submit" className="btn-primary" disabled={!textCommand.trim()}>
            <Send size={15} /> Run
          </button>
        </form>
      </SectionCard>

      <SectionCard title="Recognized Commands" icon={Keyboard}>
        {commandLog.length === 0 ? (
          <EmptyState icon={Mic} text="No commands yet — speak or type one above." />
        ) : (
          <ul className="space-y-2.5">
            {commandLog.map((c) => (
              <li key={c.id} className="flex items-start gap-3 rounded-lg border border-navy-600 bg-navy-800/50 p-3">
                {c.status === 'sent' ? (
                  <CheckCircle2 size={16} className="text-emerald-400 mt-0.5 shrink-0" />
                ) : c.status === 'failed' ? (
                  <AlertTriangle size={16} className="text-red-400 mt-0.5 shrink-0" />
                ) : (
                  <Radio size={16} className="text-slate-500 mt-0.5 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm text-white truncate">“{c.heard}”</p>
                  <p className="text-xs text-slate-500">{c.label}{c.detail && ` · ${c.detail}`}</p>
                </div>
                <span className="ml-auto text-xs text-slate-600 shrink-0">{timeAgo(c.time)}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Device Volume" icon={MonitorSpeaker}>
        <p className="text-sm text-slate-400 mb-4">
          Sends a volume command to your registered Windows device. The Python agent on that device
          picks it up within seconds and adjusts the system volume. Only volume up/down is allowed.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <button className="btn-secondary !py-4 flex-col gap-1.5" onClick={() => handleVolume('VOLUME_UP')}>
            <Volume2 size={22} className="text-sky-400" /> Volume Up
          </button>
          <button className="btn-secondary !py-4 flex-col gap-1.5" onClick={() => handleVolume('VOLUME_DOWN')}>
            <Volume1 size={22} className="text-sky-400" /> Volume Down
          </button>
        </div>
        <p className="text-xs text-slate-600 mt-3 flex items-center gap-1.5">
          <MonitorSpeaker size={12} /> Target device: {DEVICE_ID} — commands expire after 2 minutes if not picked up.
        </p>
      </SectionCard>
    </div>
  );

  const content = {
    overview: (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={ListChecks} label="My Tasks" value={tasks.length} accent="bg-sky-600/20 text-sky-400" />
          <StatCard icon={Clock} label="Pending" value={pendingCount} accent="bg-amber-500/20 text-amber-400" />
          <StatCard icon={CheckCircle2} label="Completed" value={completedCount} accent="bg-emerald-500/20 text-emerald-400" />
          <StatCard icon={Siren} label="Emergency" value="SOS" accent="bg-red-500/20 text-red-400" hint="Available 24/7" />
        </div>
        <SectionCard title="Quick Emergency" icon={Siren}>
          <form onSubmit={handleSos} className="flex flex-col sm:flex-row gap-3">
            <input
              className="input-field flex-1"
              value={sosLocation}
              onChange={(e) => setSosLocation(e.target.value)}
              placeholder="Your location (e.g. Ward 3, Assembly line 2, Site B)"
            />
            <button type="submit" className="btn-danger !px-6" disabled={sosSending}>
              {sosSending ? <Loader2 size={16} className="animate-spin" /> : <Siren size={16} />}
              Send SOS
            </button>
          </form>
          <p className="text-xs text-slate-500 mt-2">The admin is alerted immediately and can acknowledge and resolve your alert.</p>
        </SectionCard>
      </div>
    ),
    tasks: (
      <SectionCard title="My Assigned Tasks" icon={ClipboardList}>
        {loading ? (
          <EmptyState icon={Loader2} text="Loading tasks…" />
        ) : tasks.length === 0 ? (
          <EmptyState icon={ClipboardList} text="No tasks assigned yet. Your admin can assign tasks to you." />
        ) : (
          <ul className="space-y-3">
            {tasks.map((task) => (
              <li key={task.id} className="rounded-xl border border-navy-600 bg-navy-800/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-white">{task.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{task.domain} · assigned {timeAgo(task.created_at)}</p>
                    {task.description && <p className="text-sm text-slate-400 mt-1.5">{task.description}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={task.status} />
                    {task.status === 'pending' && (
                      <button className="btn-secondary !py-1.5 !px-2.5 text-xs" onClick={() => updateTaskStatus(task.id, 'in_progress').then(loadTasks)}>
                        Start
                      </button>
                    )}
                    {task.status !== 'completed' && (
                      <button className="btn-primary !py-1.5 !px-2.5 text-xs" onClick={() => updateTaskStatus(task.id, 'completed').then(loadTasks)}>
                        <CheckCircle2 size={13} /> Mark Done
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
    voice: voicePanel,
    reports: (
      <SectionCard title="Report an Issue" icon={FileWarning}>
        <form onSubmit={handleReport} className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Category</label>
            <select className="input-field" value={category} onChange={(e) => setCategory(e.target.value as IssueCategory)}>
              <option value="machine_failure">Machine failure</option>
              <option value="safety_hazard">Safety hazard</option>
              <option value="accident">Accident</option>
              <option value="equipment">Equipment issue</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Domain</label>
            <select className="input-field" value={domain} onChange={(e) => setDomain(e.target.value as Domain)}>
              <option value="industry">Industry</option>
              <option value="construction">Construction</option>
              <option value="hospital">Hospital</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Severity</label>
            <select className="input-field" value={severity} onChange={(e) => setSeverity(e.target.value as IssueSeverity)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-400 mb-1">What happened?</label>
            <textarea
              className="input-field min-h-24"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the machine failure, hazard or accident…"
              required
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="btn-primary" disabled={reportSending}>
              {reportSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Submit Report
            </button>
          </div>
        </form>
      </SectionCard>
    ),
  };

  const activeItem = NAV.find((n) => n.id === active);

  return (
    <DashboardLayout user={user} navItems={NAV} activeId={active} onNavigate={setActive} onSignOut={onSignOut}>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold text-white">{activeItem?.label}</h1>
        <p className="text-sm text-slate-400 mt-0.5">Speak or type — VOXACT turns it into action</p>
      </div>
      {content[active]}
      <ToastStack toasts={toasts} dismiss={toast.dismiss} />
    </DashboardLayout>
  );
}
