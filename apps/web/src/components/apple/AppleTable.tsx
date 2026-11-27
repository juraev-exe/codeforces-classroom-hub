'use client';

import React from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface AppleTableProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  emptyState?: React.ReactNode;
  isEmpty?: boolean;
  tableClassName?: string;
}

export function AppleTable({
  children,
  emptyState,
  isEmpty = false,
  className,
  tableClassName,
  ...rest
}: AppleTableProps) {
  if (isEmpty && emptyState) {
    return (
      <div
        className={cn(
          'rounded-[18px] border border-white/[0.07] bg-white/[0.015] p-12 text-center',
          className
        )}
        {...rest}
      >
        {emptyState}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'overflow-x-auto rounded-[18px] border border-white/[0.07] bg-black/20',
        className
      )}
      {...rest}
    >
      <table className={cn('w-full text-left text-sm border-collapse tabular-nums', tableClassName)}>
        {children}
      </table>
    </div>
  );
}

export function AppleTableHeader({
  children,
  className,
  ...rest
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        'sticky top-0 z-10 backdrop-blur-md bg-white/[0.025] border-b border-white/[0.07] text-[11px] font-semibold uppercase tracking-[0.045em] text-zinc-400 select-none',
        className
      )}
      {...rest}
    >
      {children}
    </thead>
  );
}

export function AppleTableBody({
  children,
  className,
  ...rest
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody className={cn('divide-y divide-white/[0.05]', className)} {...rest}>
      {children}
    </tbody>
  );
}

export interface AppleTableRowProps extends Omit<HTMLMotionProps<'tr'>, 'children'> {
  children: React.ReactNode;
  layoutAnimation?: boolean;
}

export function AppleTableRow({
  children,
  layoutAnimation = false,
  className,
  ...rest
}: AppleTableRowProps) {
  const shouldReduceMotion = useReducedMotion();

  if (layoutAnimation && !shouldReduceMotion) {
    return (
      <motion.tr
        layout="position"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
        className={cn('hover:bg-white/[0.025] transition-colors duration-150 group', className)}
        {...rest}
      >
        {children}
      </motion.tr>
    );
  }

  return (
    <tr
      className={cn('hover:bg-white/[0.025] transition-colors duration-150 group', className)}
      {...(rest as React.HTMLAttributes<HTMLTableRowElement>)}
    >
      {children}
    </tr>
  );
}
