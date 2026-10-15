'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { User, Lock, Mail, UserPlus, Sparkles, AlertCircle, Shield, GraduationCap, Code } from 'lucide-react';
import Link from 'next/link';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [codeforcesHandle, setCodeforcesHandle] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('http://localhost:4000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, role, codeforcesHandle }),
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem('token', data.token);
        if (data.user.role === 'TEACHER') {
          router.push('/');
        } else {
          router.push('/dashboard');
        }
      } else {
        setError(data.error || 'Registration failed');
      }
    } catch (err: any) {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel p-8 rounded-3xl max-w-md w-full border border-white/10 shadow-2xl relative overflow-hidden"
      >
        <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full blur-3xl pointer-events-none opacity-20 bg-emerald-500" />
        
        <div className="text-center space-y-2 mb-8 relative">
          <div className="w-12 h-12 bg-emerald-500/10 text-emerald-400 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-emerald-500/20">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Create Account</h1>
          <p className="text-sm text-zinc-400">Join the Codeforces Classroom Hub</p>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 relative">
          
          <div className="flex gap-3 mb-4">
            <button
              type="button"
              onClick={() => setRole('STUDENT')}
              className={`flex-1 py-3 px-4 rounded-xl border flex flex-col items-center gap-1 transition ${
                role === 'STUDENT'
                  ? 'bg-blue-500/20 border-blue-500/50 text-white'
                  : 'bg-white/[0.02] border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              <GraduationCap className={`w-5 h-5 ${role === 'STUDENT' ? 'text-blue-400' : 'text-zinc-500'}`} />
              <span className="text-xs font-semibold">Student</span>
            </button>
            <button
              type="button"
              onClick={() => setRole('TEACHER')}
              className={`flex-1 py-3 px-4 rounded-xl border flex flex-col items-center gap-1 transition ${
                role === 'TEACHER'
                  ? 'bg-purple-500/20 border-purple-500/50 text-white'
                  : 'bg-white/[0.02] border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              <Shield className={`w-5 h-5 ${role === 'TEACHER' ? 'text-purple-400' : 'text-zinc-500'}`} />
              <span className="text-xs font-semibold">Teacher</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-300">Full Name</label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="glass-input w-full pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 transition"
                placeholder="John Doe"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-300">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="glass-input w-full pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 transition"
                placeholder="you@academy.com"
              />
            </div>
          </div>

          {role === 'STUDENT' && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300">Codeforces Handle</label>
              <div className="relative">
                <Code className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <input
                  type="text"
                  required={role === 'STUDENT'}
                  value={codeforcesHandle}
                  onChange={(e) => setCodeforcesHandle(e.target.value)}
                  className="glass-input w-full pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 transition"
                  placeholder="tourist"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-300">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="glass-input w-full pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 transition"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full mt-4 py-2.5 rounded-xl font-semibold text-sm transition flex items-center justify-center gap-2 disabled:opacity-50 text-white
              ${role === 'TEACHER' ? 'bg-purple-600 hover:bg-purple-500' : 'bg-emerald-600 hover:bg-emerald-500'}
            `}
          >
            {loading ? 'Creating account...' : 'Create Account'}
            {!loading && <UserPlus className="w-4 h-4" />}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-zinc-400 relative">
          Already have an account?{' '}
          <Link href="/login" className="text-blue-400 hover:text-blue-300 font-semibold transition">
            Sign in
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
