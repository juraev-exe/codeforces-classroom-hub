'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock, MessageCircleQuestion, RefreshCw } from 'lucide-react';
import { AppleGlassCard, AppleSegmentedControl } from '@/components/apple';
import { useSession } from '@/components/SessionProvider';
import { fetchApi } from '@/lib/api';
import type { StudentQuestion } from '@/lib/server-store';

type Filter = 'open' | 'answered';

const INPUT = 'glass-input form-input';
const BUTTON = 'btn-primary';

function QuestionsContent() {
  const isTeacher = useSession().session?.role === 'teacher';
  const [questions, setQuestions] = useState<StudentQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('open');
  const [problem, setProblem] = useState(useSearchParams().get('problem') || '');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setQuestions(await fetchApi<StudentQuestion[]>('/api/questions'));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const asked = await fetchApi<StudentQuestion>('/api/questions', { method: 'POST', body: JSON.stringify({ problem, text }) });
      setQuestions((prev) => [asked, ...prev]);
      setProblem('');
      setText('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const open = questions.filter((q) => !q.reply);
  const answered = questions.filter((q) => q.reply);
  const shown = !isTeacher ? questions : filter === 'open' ? open : answered;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <AppleGlassCard elevation="elevated" padding="lg">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-medium text-white tracking-tight flex items-center gap-2.5">
              <MessageCircleQuestion className="w-6 h-6 text-zinc-400" strokeWidth={1.5} />
              Questions
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">
              {isTeacher ? 'What your students did not understand. Only you and the student see each question.' : 'Did you not understand something? Ask. Only your teacher sees it.'}
            </p>
          </div>
          <button type="button" onClick={load} disabled={loading} aria-label="Refresh" className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {isTeacher ? (
          <div className="mt-5">
            <AppleSegmentedControl<Filter>
              layoutId="questions-filter"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'open', label: 'Waiting', badge: open.length },
                { value: 'answered', label: 'Answered', badge: answered.length },
              ]}
            />
          </div>
        ) : (
          <form onSubmit={handleAsk} className="mt-5 pt-5 border-t border-white/[0.08] space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-zinc-300">Problem (optional)</span>
              <input value={problem} onChange={(e) => setProblem(e.target.value)} maxLength={100} className={INPUT} placeholder="706B or a link" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-zinc-300">Your question</span>
              <textarea required rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} className={INPUT} placeholder="What did you try, and where are you stuck?" />
            </label>
            <button type="submit" disabled={sending} className={BUTTON}>{sending ? 'Sending...' : 'Ask the teacher'}</button>
          </form>
        )}
      </AppleGlassCard>

      {error && <p role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</p>}

      {!loading && !error && shown.length === 0 && (
        <p className="py-10 text-center text-sm text-zinc-400">
          {isTeacher ? (filter === 'open' ? 'No questions are waiting.' : 'No answered questions yet.') : 'You have not asked anything yet.'}
        </p>
      )}

      {shown.map((q) => (
        <QuestionCard key={q.id} question={q} isTeacher={isTeacher} onAnswered={(a) => setQuestions((prev) => prev.map((x) => (x.id === a.id ? a : x)))} />
      ))}
    </div>
  );
}

function QuestionCard({ question: q, isTeacher, onAnswered }: { question: StudentQuestion; isTeacher: boolean; onAnswered: (q: StudentQuestion) => void }) {
  const [reply, setReply] = useState(q.reply || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleReply(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      onAnswered(await fetchApi<StudentQuestion>('/api/questions', { method: 'PATCH', body: JSON.stringify({ id: q.id, reply }) }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppleGlassCard padding="md" as="article" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <span>
          {isTeacher && <span className="font-semibold text-white">{q.studentName} <span className="font-mono text-zinc-400">@{q.handle}</span> · </span>}
          {new Date(q.createdAt).toLocaleString()}
        </span>
        {q.reply ? (
          <span className="inline-flex items-center gap-1 text-emerald-400"><CheckCircle2 className="w-3.5 h-3.5" /> Answered</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-amber-400"><Clock className="w-3.5 h-3.5" /> Waiting</span>
        )}
      </div>
      {q.problem && <p className="text-xs font-mono text-blue-400 break-all">{q.problem}</p>}
      <p className="text-sm text-zinc-100 whitespace-pre-wrap break-words">{q.text}</p>
      {isTeacher ? (
        <form onSubmit={handleReply} className="space-y-2 pt-3 border-t border-white/[0.06]">
          <textarea required rows={3} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} aria-label={`Answer to ${q.studentName}`} className={INPUT} placeholder="Your answer" />
          {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
          <button type="submit" disabled={saving || reply.trim() === (q.reply || '')} className={BUTTON}>
            {saving ? 'Saving...' : q.reply ? 'Change answer' : 'Send answer'}
          </button>
        </form>
      ) : (
        q.reply && (
          <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
            <p className="text-[11px] font-semibold text-blue-300 mb-1">Your teacher</p>
            <p className="text-sm text-zinc-100 whitespace-pre-wrap break-words">{q.reply}</p>
          </div>
        )
      )}
    </AppleGlassCard>
  );
}

export default function QuestionsPage() {
  return (
    <Suspense fallback={null}>
      <QuestionsContent />
    </Suspense>
  );
}
