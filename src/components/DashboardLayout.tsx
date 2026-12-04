import { useState } from 'react';
import { Menu, Mic, MicOff, LogOut, Radio } from 'lucide-react';
import type { AppUser } from '@/lib/types';
import { speechSupported } from '@/lib/useVoice';
import { ToastStack, makeToastApi } from '@/components/Toast';
import type { Toast } from '@/components/Toast';

export function DashboardLayout({
  user,
  navItems,
  activeId,
  onNavigate,
  onSignOut,
  children,
}: {
  user: AppUser;
  navItems: { id: string; label: string; icon: typeof Mic }[];
  activeId: string;
  onNavigate: (id: string) => void;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = makeToastApi(setToasts);
  const voiceAvailable = speechSupported();

  const nav = (
    <nav className="flex flex-col gap-1 p-3">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = activeId === item.id;
        return (
          <button
            key={item.id}
            onClick={() => {
              onNavigate(item.id);
              setSidebarOpen(false);
            }}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
              active
                ? 'bg-sky-600/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-100 hover:bg-navy-800 border border-transparent'
            }`}
          >
            <Icon size={18} className={active ? 'text-sky-400' : ''} />
            {item.label}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-navy-950">
      {/* Top bar */}
      <header className="fixed top-0 inset-x-0 z-40 h-16 bg-navy-900/90 backdrop-blur border-b border-navy-700/60 flex items-center justify-between px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <button
            className="lg:hidden p-2 text-slate-300 hover:text-white"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            <Menu size={22} />
          </button>
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40">
              <Radio size={18} className="text-sky-400" />
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-white">VOXACT</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div
            className="hidden sm:flex items-center gap-2 text-xs"
            title={voiceAvailable ? 'Voice recognition available' : 'Voice recognition not supported in this browser'}
          >
            {voiceAvailable ? (
              <Mic size={14} className="text-emerald-400" />
            ) : (
              <MicOff size={14} className="text-slate-500" />
            )}
            <span className={voiceAvailable ? 'text-emerald-400' : 'text-slate-500'}>
              {voiceAvailable ? 'Voice ready' : 'Voice unavailable'}
            </span>
          </div>
          <div className="flex items-center gap-2 bg-navy-800 border border-navy-600 rounded-full pl-1 pr-3 py-1">
            <div className="w-7 h-7 rounded-full bg-sky-600 flex items-center justify-center text-xs font-bold text-white">
              {user.name.charAt(0)}
            </div>
            <div className="leading-tight">
              <p className="text-xs font-semibold text-white">{user.name}</p>
              <p className="text-[10px] uppercase tracking-wide text-sky-400">{user.role}</p>
            </div>
          </div>
          <button
            onClick={onSignOut}
            className="p-2 text-slate-400 hover:text-white transition-colors"
            title="Sign out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={`fixed z-30 top-16 bottom-0 left-0 w-60 bg-navy-900 border-r border-navy-700/60 transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {nav}
      </aside>
      {sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Content */}
      <main className="pt-16 lg:pl-60">
        <div className="p-4 lg:p-8 max-w-6xl mx-auto">{children}</div>
      </main>

      <ToastStack toasts={toasts} dismiss={toast.dismiss} />
    </div>
  );
}
