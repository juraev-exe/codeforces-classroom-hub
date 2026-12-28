'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, Home, ArrowLeft } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled app error:', error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center py-12 px-4">
      <div className="w-full max-w-lg glass-panel rounded-2xl p-8 sm:p-10 border border-rose-500/20 text-center space-y-6">
        <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto text-rose-400">
          <AlertTriangle className="w-6 h-6" strokeWidth={1.5} />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center px-2.5 py-1 rounded-md bg-rose-500/10 text-rose-400 text-xs font-medium border border-rose-500/20">
            System diagnostics
          </div>
          <h2 className="text-xl sm:text-2xl font-medium text-white tracking-tight">
            Something went wrong
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
            {error.message || 'An unexpected error occurred while rendering this view. Your data is safe.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => reset()}
            className="btn-primary px-5 py-2.5"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Try again</span>
          </button>

          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1a1e28] hover:bg-[#222734] text-zinc-200 hover:text-white rounded-lg text-xs font-medium border border-white/10 transition-colors"
          >
            <Home className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Return to dashboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
