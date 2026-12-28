'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, GraduationCap, KeyRound, LogIn, User } from 'lucide-react';
import { AppleGlassCard, AppleSegmentedControl } from '@/components/apple';
import { useSession } from '@/components/SessionProvider';
import { fetchApi } from '@/lib/api';

type Who = 'student' | 'teacher';

const INPUT = 'glass-input form-input';
const BUTTON = 'btn-primary w-full text-sm';

export default function LoginPage() {
  const { session, signIn } = useSession();
  const [who, setWho] = useState<Who>('student');
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [teacherKey, setTeacherKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(path: string, body: object) {
    setLoading(true);
    setError(null);
    try {
      const { token } = await fetchApi<{ token: string }>(path, { method: 'POST', body: JSON.stringify(body) });
      await signIn(token);
    } catch (err: any) {
      setError(err?.message || 'Could not sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppleGlassCard elevation="elevated" padding="lg" className="max-w-md mx-auto my-8 sm:my-16 space-y-6">
      <div className="text-center space-y-1.5">
        <GraduationCap className="w-9 h-9 text-blue-400 mx-auto" />
        <h1 className="text-2xl font-medium text-white tracking-tight">Sign in</h1>
        <p className="text-sm text-zinc-400">Your online class for competitive programming</p>
      </div>

      <div className="flex justify-center">
        <AppleSegmentedControl<Who>
          layoutId="login-who"
          value={who}
          onChange={(value) => {
            setWho(value);
            setError(null);
          }}
          options={[
            { value: 'student', label: 'Student', icon: <User className="w-3.5 h-3.5" /> },
            { value: 'teacher', label: 'Teacher', icon: <KeyRound className="w-3.5 h-3.5" /> },
          ]}
        />
      </div>

      {error && (
        <p role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {who === 'student' ? (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit('/api/auth/student', { codeforcesHandle: handle, password });
            }}
            className="space-y-4"
          >
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-zinc-300">Codeforces handle</span>
              <input required autoComplete="username" value={handle} onChange={(e) => setHandle(e.target.value)} className={INPUT} placeholder="tourist" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-zinc-300">Password</span>
              <input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />
            </label>
            <button type="submit" disabled={loading} className={BUTTON}>
              <LogIn className="w-4 h-4" />
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
          <p className="text-center text-xs text-zinc-400">
            First time here?{' '}
            <Link href="/join" className="text-blue-400 hover:text-blue-300 font-semibold">Join your class</Link>
          </p>
        </>
      ) : (
        <div className="space-y-5">
          {session?.googleClientId && (
            <>
              <GoogleButton clientId={session.googleClientId} onCredential={(credential) => submit('/api/auth/session', { credential })} />
              <p className="text-center text-xs text-zinc-500">or use the teacher key</p>
            </>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit('/api/auth/session', { key: teacherKey });
            }}
            className="space-y-4"
          >
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-zinc-300">Teacher key</span>
              <input
                required
                type="password"
                autoComplete="current-password"
                value={teacherKey}
                onChange={(e) => setTeacherKey(e.target.value)}
                className={INPUT}
                placeholder="The ADMIN_API_KEY set on the server"
              />
            </label>
            <button type="submit" disabled={loading} className={BUTTON}>
              <KeyRound className="w-4 h-4" />
              {loading ? 'Signing in...' : 'Sign in with key'}
            </button>
          </form>
        </div>
      )}
    </AppleGlassCard>
  );
}

/** Google's own button: https://developers.google.com/identity/gsi/web/guides/display-button */
function GoogleButton({ clientId, onCredential }: { clientId: string; onCredential: (credential: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const render = () => {
      const google = (window as any).google;
      if (!google || !container.current) return;
      google.accounts.id.initialize({ client_id: clientId, callback: (res: any) => callback.current(res.credential) });
      google.accounts.id.renderButton(container.current, { type: 'standard', theme: 'outline', size: 'large', width: 300 });
    };
    if ((window as any).google) return render();
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = render;
    script.onerror = () => setFailed(true);
    document.head.appendChild(script);
  }, [clientId]);

  return failed ? (
    <p className="text-center text-xs text-amber-400">Google sign-in could not load. Please check your connection.</p>
  ) : (
    <div ref={container} className="flex justify-center min-h-[44px]" />
  );
}
