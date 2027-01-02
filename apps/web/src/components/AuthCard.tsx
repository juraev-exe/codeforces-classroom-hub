'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, GraduationCap, KeyRound, LogIn, User, UserPlus, Users } from 'lucide-react';
import { AppleGlassCard, AppleSegmentedControl } from '@/components/apple';
import { AuthHeader } from '@/components/AuthHeader';
import { useSession } from '@/components/SessionProvider';
import { fetchApi } from '@/lib/api';

type Who = 'student' | 'teacher' | 'join';

const INPUT = 'glass-input form-input';
const BUTTON = 'btn-primary w-full text-sm';

/** One card for getting in: student, teacher, or a new student joining a class. */
export function AuthCard({ initial }: { initial: Who }) {
  const { session, signIn } = useSession();
  const [who, setWho] = useState<Who>(initial);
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
    <AppleGlassCard elevation="elevated" padding="lg" className="liquid-rim liquid-rise !rounded-[32px] max-w-md mx-auto my-8 sm:my-14 space-y-6">
      {who === 'join' ? (
        <AuthHeader icon={Users} title="Join your class" subtitle="Your teacher follows your Codeforces progress and answers your questions." />
      ) : (
        <AuthHeader icon={GraduationCap} title="Welcome back" subtitle="Your online class for competitive programming" />
      )}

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
            { value: 'join', label: 'Join class', icon: <UserPlus className="w-3.5 h-3.5" /> },
          ]}
        />
      </div>

      {error && (
        <p role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {who === 'join' ? (
        <Suspense fallback={null}>
          <JoinForm />
        </Suspense>
      ) : who === 'student' ? (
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

function JoinForm() {
  const { signIn } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const [form, setForm] = useState({
    classCode: params.get('code') || '',
    name: '',
    codeforcesHandle: params.get('handle') || '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = (key: keyof typeof form) => ({
    required: true,
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((prev) => ({ ...prev, [key]: e.target.value })),
    className: INPUT,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { token } = await fetchApi<{ token: string }>('/api/auth/student', { method: 'POST', body: JSON.stringify(form) });
      await signIn(token);
      router.push('/leaderboard');
    } catch (err: any) {
      setError(err?.message || 'Could not join. Please try again.');
      setLoading(false);
    }
  }

  return (
    <>
      {error && (
        <p role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-zinc-300">Class code or personal code</span>
          <input {...field('classCode')} maxLength={20} autoComplete="off" placeholder="From your teacher" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-zinc-300">Your name</span>
          <input {...field('name')} maxLength={80} autoComplete="name" placeholder="First and last name" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-zinc-300">Codeforces handle</span>
          <input {...field('codeforcesHandle')} maxLength={50} autoComplete="username" placeholder="tourist" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-zinc-300">Choose a password</span>
          <input {...field('password')} type="password" minLength={6} maxLength={100} autoComplete="new-password" placeholder="At least 6 characters" />
          <span className="block text-[11px] text-zinc-500">Do not use your Codeforces password here.</span>
        </label>
        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full text-sm"
        >
          {loading ? 'Checking your Codeforces handle...' : 'Join class'}
        </button>
      </form>
    </>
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
