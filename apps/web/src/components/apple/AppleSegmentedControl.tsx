'use client';

import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface AppleSegmentedOption<T extends string = string> {
  value: T;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
}

export interface AppleSegmentedControlProps<T extends string = string> {
  options: Array<AppleSegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  layoutId?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function AppleSegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  layoutId,
  size = 'sm',
  className,
}: AppleSegmentedControlProps<T>) {
  const generatedId = useId();
  const resolvedLayoutId = layoutId || `apple-seg-${generatedId}`;
  const shouldReduceMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-orientation="horizontal"
      className={cn(
        'inline-flex items-center p-1 rounded-[13px] bg-white/[0.04] border border-white/[0.08] backdrop-blur-xl select-none',
        className
      )}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative z-10 inline-flex items-center justify-center gap-1.5 rounded-[9px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-[13px]',
              isActive
                ? 'text-white font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            )}
          >
            {isActive && (
              <motion.div
                layoutId={resolvedLayoutId}
                transition={
                  shouldReduceMotion
                    ? { duration: 0.12 }
                    : { type: 'spring', stiffness: 360, damping: 32, mass: 0.8 }
                }
                className="absolute inset-0 -z-10 rounded-[9px] bg-white/[0.11] border border-white/[0.14] border-t-white/[0.24] shadow-[0_1px_3px_rgba(0,0,0,0.35)]"
              />
            )}
            {option.icon && <span className="shrink-0">{option.icon}</span>}
            <span>{option.label}</span>
            {option.badge !== undefined && (
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-full text-[10px] leading-none tabular-nums',
                  isActive
                    ? 'bg-white/[0.16] text-white font-semibold'
                    : 'bg-white/[0.06] text-zinc-400'
                )}
              >
                {option.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
