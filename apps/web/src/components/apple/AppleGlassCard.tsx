'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface AppleGlassCardProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  className?: string;
  elevation?: 'flat' | 'regular' | 'elevated';
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: 'div' | 'section' | 'article';
}

const PADDING_MAP: Record<NonNullable<AppleGlassCardProps['padding']>, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function AppleGlassCard({
  children,
  className,
  elevation = 'regular',
  interactive = false,
  padding = 'md',
  as: Component = 'div',
  ...rest
}: AppleGlassCardProps) {
  const materialClass = interactive
    ? 'glass-card-interactive cursor-pointer active:scale-[0.99]'
    : elevation === 'elevated'
    ? 'glass-panel-elevated'
    : elevation === 'flat'
    ? 'glass-card'
    : 'glass-panel';

  return (
    <Component
      className={cn(
        'relative rounded-[22px] border border-white/[0.08] border-t-white/[0.16]',
        materialClass,
        PADDING_MAP[padding],
        className
      )}
      {...rest}
    >
      {children}
    </Component>
  );
}
