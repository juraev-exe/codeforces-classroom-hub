'use client';

import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppleGlassCard } from './AppleGlassCard';

export interface AppleMetricTileProps {
  label: string;
  value: React.ReactNode;
  sublabel?: React.ReactNode;
  trend?: {
    value: string;
    direction: 'up' | 'down' | 'neutral';
  };
  icon?: React.ReactNode;
  accentColor?: 'blue' | 'emerald' | 'purple' | 'amber' | 'rose' | 'slate';
  className?: string;
}

const ACCENT_ICON_STYLES: Record<NonNullable<AppleMetricTileProps['accentColor']>, string> = {
  blue: 'bg-white/[0.04] text-zinc-400 border-white/[0.08]',
  emerald: 'bg-white/[0.04] text-zinc-400 border-white/[0.08]',
  purple: 'bg-white/[0.04] text-zinc-400 border-white/[0.08]',
  amber: 'bg-white/[0.04] text-zinc-400 border-white/[0.08]',
  rose: 'bg-white/[0.04] text-zinc-400 border-white/[0.08]',
  slate: 'bg-white/[0.04] text-zinc-400 border-white/[0.08]',
};

export function AppleMetricTile({
  label,
  value,
  sublabel,
  trend,
  icon,
  accentColor = 'blue',
  className,
}: AppleMetricTileProps) {
  return (
    <AppleGlassCard
      elevation="flat"
      padding="md"
      className={cn('flex flex-col justify-between gap-3', className)}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-zinc-400 select-none">
          {label}
        </span>
        {icon && (
          <div
            className={cn(
              'w-8 h-8 rounded-lg border flex items-center justify-center shrink-0',
              ACCENT_ICON_STYLES[accentColor]
            )}
          >
            {icon}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-[28px] sm:text-[32px] font-medium text-white tracking-tight leading-none tabular-nums">
            {value}
          </div>

          {trend && (
            <span
              className={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums shrink-0',
                trend.direction === 'up'
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : trend.direction === 'down'
                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                  : 'bg-white/[0.05] text-zinc-400 border-white/[0.08]'
              )}
            >
              {trend.direction === 'up' && <TrendingUp className="w-3 h-3" />}
              {trend.direction === 'down' && <TrendingDown className="w-3 h-3" />}
              {trend.direction === 'neutral' && <Minus className="w-3 h-3" />}
              <span>{trend.value}</span>
            </span>
          )}
        </div>

        {sublabel && (
          <div className="text-xs text-zinc-400 pt-2 border-t border-white/[0.05] tabular-nums">
            {sublabel}
          </div>
        )}
      </div>
    </AppleGlassCard>
  );
}
