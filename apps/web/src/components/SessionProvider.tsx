'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { AppleGlassCard } from '@/components/apple';
import { getAuthHeaders } from '@/lib/api';
import { pageAllowed, type Role } from '@/lib/page-access';

interface Session {
  role: Role;
  student?: { id: string; name: string; codeforcesHandle: string; classId: string; className: string };
  googleClientId?: string | null;
}

interface SessionContextType {
  /** Null while it is still being checked. */
  session: Session | null;
  signIn: (token: string) => Promise<void>;
  signOut: () => void;
  error: string | null;
  reload: () => Promise<void>;
}

const SessionContext = createContext<SessionContextType>({
  session: null,
  signIn: async () => {},
  signOut: () => {},
  error: null,
  reload: async () => {},
});

export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/auth/session', { headers: getAuthHeaders(), cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSession(data);
    } catch (err: any) {
      setError(err?.message || 'Could not connect. Please check your internet.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const value = useMemo(
    () => ({
      session,
      signIn: async (token: string) => {
        localStorage.setItem('cf_hub_token', token);
        await load();
      },
      signOut: () => {
        localStorage.removeItem('cf_hub_token');
        window.location.href = '/login';
      },
      error,
      reload: load,
    }),
    [session, error, load]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Shows a page only to those it is for, and sends everyone else to theirs. */
export function PageGate({ children }: { children: React.ReactNode }) {
  const { session, error, reload } = useSession();
  const pathname = usePathname();
  const router = useRouter();

  const role = session?.role ?? null;
  const allowed = pageAllowed(pathname, role);
  // Someone who is signed in has no use for the sign-in page
  const home = role === 'teacher' ? '/' : '/leaderboard';
  const redirectTo = !session ? null : !allowed ? (role ? home : '/login') : role && pathname === '/login' ? home : null;

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  if (error && !allowed) {
    return (
      <AppleGlassCard padding="lg" className="max-w-md mx-auto my-16 text-center space-y-4">
        <p role="alert" className="text-sm text-zinc-300">{error}</p>
        <button type="button" onClick={reload} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold">
          Try again
        </button>
      </AppleGlassCard>
    );
  }
  if (!allowed || redirectTo) {
    return (
      <div role="status" aria-label="Loading" className="py-24 flex justify-center">
        <RefreshCw className="w-6 h-6 animate-spin text-blue-400" />
      </div>
    );
  }

  return <>{children}</>;
}
