import { useState } from 'react';
import { Radio, ShieldAlert, HardHat, Users, Baby, ArrowRight, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { AppUser } from '@/lib/types';
import { ToastStack, makeToastApi } from '@/components/Toast';
import type { Toast } from '@/components/Toast';

const DEMO_USERS: { role: string; label: string; name: string; email: string; icon: typeof Users; blurb: string }[] = [
  { role: 'admin', label: 'Admin', name: 'Dr. Sarah Admin', email: 'admin@voxact.demo', icon: ShieldAlert, blurb: 'Oversee alerts, reports and task assignment across every domain' },
  { role: 'user', label: 'User', name: 'Alex Worker', email: 'user@voxact.demo', icon: HardHat, blurb: 'View assigned tasks, raise emergencies and report issues by voice' },
  { role: 'parent', label: 'Parent', name: 'Priya Parent', email: 'parent@voxact.demo', icon: Users, blurb: 'Review child device status and decide access requests' },
  { role: 'child', label: 'Child', name: 'Sam Child', email: 'child@voxact.demo', icon: Baby, blurb: 'See assigned activities and request permissions safely' },
];

export function LoginScreen({ onSignedIn }: { onSignedIn: (user: AppUser) => void }) {
  const [loadingEmail, setLoadingEmail] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = makeToastApi(setToasts);

  async function signInDemo(email: string) {
    setLoadingEmail(email);
    const { data, error } = await supabase.from('app_users').select('*').eq('email', email).maybeSingle();
    setLoadingEmail(null);
    if (error || !data) {
      toast.push('error', 'Could not load the demo account. Check your connection and try again.');
      return;
    }
    onSignedIn(data as AppUser);
  }

  return (
    <div className="min-h-screen bg-navy-950 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Ambient background accents */}
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-sky-600/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-sky-500/10 blur-3xl" />

      <div className="w-full max-w-3xl relative">
        <div className="text-center mb-10 animate-fade-up">
          <div className="inline-flex items-center gap-3 mb-4 p-3 rounded-2xl bg-sky-600/15 border border-sky-500/30">
            <Radio size={28} className="text-sky-400" />
            <span className="font-display text-4xl font-extrabold tracking-tight text-white">
              VOX<span className="text-sky-400">ACT</span>
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mb-2">Voice to Action</h1>
          <p className="text-slate-400 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
            Speak, and the platform acts. Emergency alerts, safety reports, task assignment and
            device control — powered by your voice.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {DEMO_USERS.map((demo, index) => {
            const Icon = demo.icon;
            return (
              <button
                key={demo.email}
                onClick={() => signInDemo(demo.email)}
                disabled={loadingEmail !== null}
                style={{ animationDelay: `${index * 70}ms` }}
                className="card card-hover text-left p-5 group disabled:opacity-60 animate-fade-up"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 rounded-xl bg-sky-600/15 border border-sky-500/30">
                    <Icon size={20} className="text-sky-400" />
                  </div>
                  {loadingEmail === demo.email ? (
                    <Loader2 size={18} className="text-sky-400 animate-spin" />
                  ) : (
                    <ArrowRight size={18} className="text-slate-600 group-hover:text-sky-400 group-hover:translate-x-1 transition-all" />
                  )}
                </div>
                <p className="font-display font-semibold text-white">{demo.label}</p>
                <p className="text-xs text-slate-500 mb-2">{demo.name}</p>
                <p className="text-sm text-slate-400 leading-relaxed">{demo.blurb}</p>
              </button>
            );
          })}
        </div>

        <div className="mt-8 flex items-start gap-2.5 text-xs text-slate-500 justify-center animate-fade-up">
          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-500/70" />
          <p className="max-w-lg leading-relaxed">
            Demo environment: these are one-click demo accounts, not real passwords. Device control
            is limited to volume up/down on a registered Windows device running the VOXACT agent.
          </p>
        </div>
      </div>

      <ToastStack toasts={toasts} dismiss={makeToastApi(setToasts).dismiss} />
    </div>
  );
}
