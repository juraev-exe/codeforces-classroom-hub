'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, AlertTriangle, CheckCircle2, MessageCircleQuestion, Moon, RefreshCw } from 'lucide-react';
import { AppleGlassCard, AppleMetricTile } from '@/components/apple';
import { fetchApi } from '@/lib/api';
import type { StudentActivity } from '@/lib/activity';

const STATUS = {
  stuck: { label: 'Stuck', hint: '3 or more wrong tries on a problem in the last 2 weeks', className: 'bg-rose-500/10 text-rose-400 border-rose-500/20', Icon: AlertTriangle },
  inactive: { label: 'Not working', hint: 'No submission in the last 3 days', className: 'bg-amber-500/10 text-amber-400 border-amber-500/20', Icon: Moon },
  working: { label: 'Working', hint: 'Submitted in the last 3 days', className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20', Icon: CheckCircle2 },
} as const;

function ago(iso: string | null): string {
  if (!iso) return 'never';
  const hours = Math.floor((Date.now() - Date.parse(iso)) / 3600000);
  return hours < 1 ? 'less than an hour ago' : hours < 24 ? `${hours} h ago` : `${Math.floor(hours / 24)} days ago`;
}

const readable = (verdict: string) => verdict.toLowerCase().replace(/_/g, ' ');

export default function ActivityPage() {
  const [students, setStudents] = useState<StudentActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<number | null>(null);

  async function load() {
    try {
      setError(null);
      setStudents(await fetchApi<StudentActivity[]>('/api/activity'));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  /** One at a time: Codeforces limits how fast it may be asked. */
  async function checkAll() {
    const failed: string[] = [];
    for (let i = 0; i < students.length; i++) {
      setChecked(i);
      try {
        await fetchApi(`/api/students/${students[i].studentId}/sync`, { method: 'POST' });
      } catch {
        failed.push(students[i].handle);
      }
    }
    setChecked(null);
    await load();
    if (failed.length > 0) setError(`Codeforces could not be checked for: ${failed.join(', ')}`);
  }

  const count = (status: StudentActivity['status']) => students.filter((s) => s.status === status).length;

  return (
    <div className="space-y-6">
      <AppleGlassCard elevation="elevated" padding="lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-medium text-white tracking-tight flex items-center gap-2.5">
              <Activity className="w-6 h-6 text-zinc-400" strokeWidth={1.5} />
              Class Activity
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">Who is working, who is stuck, and what they get wrong. Who needs help comes first.</p>
          </div>
          <button type="button" onClick={checkAll} disabled={loading || checked !== null || students.length === 0} className="shrink-0 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${checked !== null ? 'animate-spin' : ''}`} />
            {checked !== null ? `Checking ${checked + 1} of ${students.length}` : 'Check Codeforces now'}
          </button>
        </div>
      </AppleGlassCard>

      {error && <p role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <AppleMetricTile label="Stuck" value={count('stuck')} sublabel={STATUS.stuck.hint} accentColor="rose" icon={<AlertTriangle className="w-4 h-4" />} />
        <AppleMetricTile label="Not working" value={count('inactive')} sublabel={STATUS.inactive.hint} accentColor="amber" icon={<Moon className="w-4 h-4" />} />
        <AppleMetricTile label="Working" value={count('working')} sublabel={STATUS.working.hint} accentColor="emerald" icon={<CheckCircle2 className="w-4 h-4" />} />
      </div>

      {loading ? (
        <div role="status" aria-label="Loading" className="py-16 flex justify-center"><RefreshCw className="w-6 h-6 animate-spin text-blue-400" /></div>
      ) : students.length === 0 && !error ? (
        <p className="py-10 text-center text-sm text-zinc-400">
          No students yet. <Link href="/classes" className="text-blue-400 hover:text-blue-300 font-semibold">Invite your class</Link>
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {students.map((s) => {
            const { label, className, Icon } = STATUS[s.status];
            return (
              <AppleGlassCard key={s.studentId} as="article" padding="md" className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/students/${s.studentId}`} className="font-semibold text-white hover:text-blue-400 block truncate">{s.name}</Link>
                    <p className="text-xs text-zinc-400 truncate"><span className="font-mono">@{s.handle}</span> · {s.className}</p>
                  </div>
                  <span className={`shrink-0 inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full border ${className}`}>
                    <Icon className="w-3.5 h-3.5" /> {label}
                  </span>
                </div>

                <dl className="grid grid-cols-3 gap-2 text-xs">
                  <div><dt className="text-zinc-500">Last try</dt><dd className="text-zinc-200">{ago(s.lastSubmissionAt)}</dd></div>
                  <div><dt className="text-zinc-500">Solved, 7 days</dt><dd className="text-zinc-200 tabular-nums">{s.solvedThisWeek}</dd></div>
                  <div><dt className="text-zinc-500">Homework</dt><dd className="text-zinc-200 tabular-nums">{s.homework.solved}/{s.homework.total}</dd></div>
                </dl>

                {s.unsolved.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-zinc-400">Tried but not solved</p>
                    <ul className="space-y-1">
                      {s.unsolved.slice(0, 4).map((p) => (
                        <li key={p.problemId} className="flex items-center justify-between gap-3 text-xs">
                          {p.url ? (
                            <a href={p.url} target="_blank" rel="noreferrer" className="text-blue-400 hover:text-blue-300 truncate">{p.problemId} {p.problemName}</a>
                          ) : (
                            <span className="text-zinc-300 truncate">{p.problemName}</span>
                          )}
                          <span className="text-zinc-400 shrink-0 tabular-nums">{p.attempts} wrong · {readable(p.lastVerdict)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 text-[11px] text-zinc-500">
                  <span>Checked {ago(s.lastSyncedAt)}</span>
                  {s.openQuestions > 0 && (
                    <Link href="/questions" className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-semibold">
                      <MessageCircleQuestion className="w-3.5 h-3.5" /> {s.openQuestions} waiting for an answer
                    </Link>
                  )}
                </div>
              </AppleGlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
