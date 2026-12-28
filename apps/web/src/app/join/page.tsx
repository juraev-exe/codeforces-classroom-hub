'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Users } from 'lucide-react';
import { AppleGlassCard } from '@/components/apple';
import { useSession } from '@/components/SessionProvider';
import { fetchApi } from '@/lib/api';

const INPUT = 'glass-input form-input';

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
    <AppleGlassCard elevation="elevated" padding="lg" className="max-w-md mx-auto my-8 sm:my-16 space-y-6">
      <div className="text-center space-y-1.5">
        <Users className="w-9 h-9 text-blue-400 mx-auto" />
        <h1 className="text-2xl font-medium text-white tracking-tight">Join your class</h1>
        <p className="text-sm text-zinc-400">Your teacher follows your Codeforces progress and answers your questions.</p>
      </div>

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

      <p className="text-center text-xs text-zinc-400">
        Joined before?{' '}
        <Link href="/login" className="text-blue-400 hover:text-blue-300 font-semibold">Sign in</Link>
      </p>
    </AppleGlassCard>
  );
}

export default function JoinPage() {
  return (
    <Suspense fallback={null}>
      <JoinForm />
    </Suspense>
  );
}
