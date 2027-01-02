'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AppleModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl';
}

const MAX_WIDTH_MAP: Record<NonNullable<AppleModalSheetProps['maxWidth']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export function AppleModalSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 'md',
}: AppleModalSheetProps) {
  const shouldReduceMotion = useReducedMotion();
  const sheet = useRef<HTMLDivElement>(null);

  // Move the keyboard into the popup, and back to where it was on close.
  // Depends on `open` alone: running again on each render would pull focus out of a field being typed in.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    if (!sheet.current?.contains(before)) sheet.current?.focus();
    return () => before?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      // Tab stays inside the popup
      if (e.key !== 'Tab' || !sheet.current) return;
      const items = sheet.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
      );
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement;
      if (!first) return;
      if (e.shiftKey && (at === first || at === sheet.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !sheet.current.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto print:static print:p-0 print:block"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {/* Dimmed Backdrop Scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm print:hidden"
          />

          {/* Modal Sheet Surface */}
          <motion.div
            ref={sheet}
            tabIndex={-1}
            initial={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={
              shouldReduceMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0.15 }
                : { type: 'spring', stiffness: 380, damping: 34, mass: 0.85 }
            }
            className={cn(
              'relative z-10 w-full outline-none rounded-[24px] glass-panel-elevated border border-white/[0.12] border-t-white/[0.2] overflow-hidden flex flex-col max-h-[88vh] print:max-h-none print:shadow-none',
              MAX_WIDTH_MAP[maxWidth]
            )}
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-white/[0.08] flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1 min-w-0">
                <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-400 hover:text-white flex items-center justify-center shrink-0 print:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-5 overflow-y-auto flex-1 custom-scrollbar">
              {children}
            </div>

            {/* Optional Footer */}
            {footer && (
              <div className="px-6 py-4 border-t border-white/[0.08] bg-black/20 shrink-0 print:hidden">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
