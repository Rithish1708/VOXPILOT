import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export function StatCard({
  icon: Icon,
  label,
  value,
  accent,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string;
  accent: string;
  hint?: string;
}) {
  return (
    <div className="card card-hover p-5 animate-fade-up">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-400 font-medium">{label}</p>
          <p className="mt-1.5 font-display text-3xl font-bold text-white">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        <div className={`p-3 rounded-xl ${accent}`}>
          <Icon size={22} />
        </div>
      </div>
    </div>
  );
}

export function SectionCard({
  title,
  icon: Icon,
  action,
  children,
  className = '',
}: {
  title: string;
  icon: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card p-5 animate-fade-up ${className}`}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
          {Icon && <Icon size={18} className="text-sky-400" />}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <Icon size={28} className="text-slate-600 mb-2" />
      <p className="text-sm text-slate-500">{text}</p>
    </div>
  );
}
