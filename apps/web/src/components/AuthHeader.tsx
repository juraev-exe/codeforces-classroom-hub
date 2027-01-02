import type { LucideIcon } from 'lucide-react';

export function AuthHeader({ icon: Icon, title, subtitle }: { icon: LucideIcon; title: string; subtitle: string }) {
  return (
    <div className="text-center space-y-2">
      <div className="liquid-badge w-16 h-16 mx-auto mb-4 rounded-[22px] flex items-center justify-center">
        <Icon className="w-8 h-8 text-white" strokeWidth={1.75} />
      </div>
      <h1 className="liquid-title text-3xl font-semibold tracking-tight pb-0.5">{title}</h1>
      <p className="text-sm text-zinc-400">{subtitle}</p>
    </div>
  );
}
