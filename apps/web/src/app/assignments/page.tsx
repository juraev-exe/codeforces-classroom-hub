'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  BookOpen,
  Plus,
  CheckCircle2,
  Clock,
  ExternalLink,
  Users,
  Trash2,
  Check,
  ChevronDown,
  AlertCircle,
  RefreshCw,
  Share2,
  Layers,
  Award,
  MessageCircleQuestion,
} from 'lucide-react';
import { useSession } from '@/components/SessionProvider';
import { fetchApi } from '@/lib/api';
import {
  AppleGlassCard,
  AppleMetricTile,
  AppleModalSheet,
  AppleSegmentedControl,
} from '@/components/apple';
import type { AssignmentWithProgress, Classroom } from '@cf-hub/types';

const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40' width='40' height='40'><rect width='40' height='40' rx='10' fill='%231e293b'/><circle cx='20' cy='15' r='6' fill='%2364748b'/><path d='M10 32c0-5 4.5-8 10-8s10 3 10 8' fill='%2364748b'/></svg>";

export default function AssignmentsPage() {
  const { session } = useSession();
  const isTeacher = session?.role === 'teacher';
  const shouldReduceMotion = useReducedMotion();
  const [assignments, setAssignments] = useState<AssignmentWithProgress[]>([]);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [classInput, setClassInput] = useState('');
  const [problemInput, setProblemInput] = useState('');
  const [dueDaysInput, setDueDaysInput] = useState('7');
  const [notifyTelegramInput, setNotifyTelegramInput] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Status feedback
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  function triggerStatus(type: 'success' | 'error', text: string) {
    setStatusMsg({ type, text });
    setTimeout(() => setStatusMsg(null), 3500);
  }

  async function loadData() {
    try {
      setLoading(true);
      const [assignRes, classRes] = await Promise.all([
        fetchApi<AssignmentWithProgress[]>('/api/assignments'),
        isTeacher ? fetchApi<Classroom[]>('/api/classes') : [],
      ]);
      setAssignments(Array.isArray(assignRes) ? assignRes : []);
      setClasses(Array.isArray(classRes) ? classRes : []);
      if (Array.isArray(classRes) && classRes.length > 0 && !classInput) {
        setClassInput(classRes[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load assignments:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Students: ask Codeforces for new solutions first, so a problem solved just now shows. */
  async function handleRefresh() {
    if (session?.student) {
      setLoading(true);
      try {
        await fetchApi(`/api/students/${session.student.id}/sync`, { method: 'POST' });
      } catch (err: any) {
        triggerStatus('error', err.message || 'Codeforces could not be checked');
      }
    }
    await loadData();
  }

  const filteredAssignments = useMemo(() => {
    if (selectedClass === 'all') return assignments;
    return assignments.filter((a) => a.classId === selectedClass);
  }, [assignments, selectedClass]);

  const stats = useMemo(() => {
    const total = assignments.length;
    const totalProblems = assignments.reduce((acc, a) => acc + a.problems.length, 0);
    const avgCompletion =
      total > 0
        ? Math.round(assignments.reduce((acc, a) => acc + a.completionRate, 0) / total)
        : 0;
    return { total, totalProblems, avgCompletion };
  }, [assignments]);

  async function handleCreateAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!titleInput.trim() || !classInput || !problemInput.trim()) {
      triggerStatus('error', 'Please fill in Title, Classroom, and Problems.');
      return;
    }

    try {
      setSubmitting(true);
      const dueDate = new Date(Date.now() + parseInt(dueDaysInput, 10) * 24 * 3600 * 1000).toISOString();
      await fetchApi('/api/assignments', {
        method: 'POST',
        body: JSON.stringify({
          title: titleInput.trim(),
          description: descInput.trim() || undefined,
          classId: classInput,
          problemInput: problemInput.trim(),
          dueDate,
          notifyTelegram: notifyTelegramInput,
        }),
      });

      triggerStatus('success', 'Assignment published');
      setTitleInput('');
      setDescInput('');
      setProblemInput('');
      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      triggerStatus('error', err.message || 'Failed to create assignment');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this problem set?')) return;
    try {
      await fetchApi(`/api/assignments?id=${id}`, { method: 'DELETE' });
      setAssignments((prev) => prev.filter((a) => a.id !== id));
      triggerStatus('success', 'Problem set deleted.');
    } catch (err: any) {
      triggerStatus('error', err.message || 'Failed to delete');
    }
  }

  function copyTelegramAnnouncement(assign: AssignmentWithProgress, e: React.MouseEvent) {
    e.stopPropagation();
    const problemList = assign.problems.map((p, idx) => `${idx + 1}. [${p.id} - ${p.name}](${p.url})`).join('\n');
    const text = `📚 *New Homework Assignment: ${assign.title}*\n\n` +
      `${assign.description ? `_${assign.description}_\n\n` : ''}` +
      `🎯 *Problems to Solve:*\n${problemList}\n\n` +
      `⏰ *Due Date:* ${new Date(assign.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}\n` +
      `📊 Track your status on the classroom leaderboard!`;

    navigator.clipboard.writeText(text);
    setCopiedId(assign.id);
    triggerStatus('success', 'Telegram announcement copied');
    setTimeout(() => setCopiedId(null), 2500);
  }

  const classOptions = useMemo(() => {
    return [
      { value: 'all', label: 'All Classrooms', badge: assignments.length },
      ...classes.map((c) => ({
        value: c.id,
        label: c.name,
        badge: assignments.filter((a) => a.classId === c.id).length,
      })),
    ];
  }, [assignments, classes]);

  return (
    <div className="space-y-7">
      {/* Toast Notification */}
      <AnimatePresence>
        {statusMsg && (
          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.97 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.97 }}
            transition={{ duration: shouldReduceMotion ? 0.14 : 0.2, ease: [0.23, 1, 0.32, 1] }}
            className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl flex items-center gap-2.5 text-xs font-medium border ${
              statusMsg.type === 'success'
                ? 'bg-[#0f1f18] border-emerald-500/30 text-emerald-300'
                : 'bg-[#211114] border-rose-500/30 text-rose-300'
            }`}
          >
            {statusMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} /> : <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />}
            <span>{statusMsg.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hero Header */}
      <AppleGlassCard elevation="elevated" padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="caption-label inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <BookOpen className="w-3 h-3 text-blue-400" />
                Curriculum &amp; Homework
              </span>
              <span className="text-xs text-emerald-400 font-semibold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                Auto Solved-Sync Active
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-medium text-white tracking-tight">
              Classroom Problem Sets
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-xl leading-relaxed">
              {isTeacher
                ? 'Assign targeted Codeforces problems by topic or rating. The system automatically cross-references student AC submissions in real-time.'
                : 'Solve these on Codeforces, then press refresh to see your progress.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {isTeacher && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Create Problem Set</span>
            </button>
            )}
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300"
              title="Refresh problem sets"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </AppleGlassCard>

      {/* Quick Metrics Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <AppleMetricTile
          label="Active Assignments"
          value={stats.total}
          icon={<BookOpen className="w-4 h-4" />}
          accentColor="blue"
          sublabel="Synced problem sets"
        />
        <AppleMetricTile
          label="Assigned Problems"
          value={stats.totalProblems}
          icon={<Layers className="w-4 h-4" />}
          accentColor="purple"
          sublabel="Total Codeforces tasks"
        />
        <AppleMetricTile
          label="Avg Completion Rate"
          value={`${stats.avgCompletion}%`}
          icon={<Award className="w-4 h-4" />}
          accentColor="emerald"
          sublabel={isTeacher ? 'Across enrolled cohorts' : 'Your own progress'}
        />
      </div>

      {/* Classroom Filter Bar */}
      {isTeacher && (
      <div className="overflow-x-auto pb-1">
        <AppleSegmentedControl
          layoutId="assignments-class-filter"
          size="sm"
          value={selectedClass}
          onChange={setSelectedClass}
          options={classOptions}
        />
      </div>
      )}

      {/* Assignments Grid */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <AppleGlassCard key={i} padding="md" className="h-40">
              <div className="h-4 w-48 bg-white/[0.06] rounded" />
            </AppleGlassCard>
          ))}
        </div>
      ) : filteredAssignments.length === 0 ? (
        <AppleGlassCard padding="lg" className="p-12 text-center space-y-4 max-w-md mx-auto my-8">
          <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mx-auto text-blue-400">
            <BookOpen className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-white">No problem sets found</h3>
            <p className="text-xs text-zinc-400">{isTeacher ? 'Create your first assignment to start tracking student solutions automatically.' : 'Your teacher has not given any homework yet.'}</p>
          </div>
          {isTeacher && (
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl shadow-sm"
          >
            Create Assignment
          </button>
          )}
        </AppleGlassCard>
      ) : (
        <div className="space-y-4">
          {filteredAssignments.map((assign) => {
            const isExpanded = expandedId === assign.id;
            const daysLeft = Math.ceil((new Date(assign.dueDate).getTime() - Date.now()) / (1000 * 3600 * 24));
            const isPastDue = daysLeft < 0;

            return (
              <AppleGlassCard
                key={assign.id}
                elevation="regular"
                padding="none"
                className="overflow-hidden"
              >
                {/* Header Card */}
                <div
                  onClick={() => setExpandedId(isExpanded ? null : assign.id)}
                  className="p-5 sm:p-6 cursor-pointer hover:bg-white/[0.015] transition space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-semibold">
                          {assign.className || 'Classroom'}
                        </span>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-semibold tabular-nums ${
                            isPastDue
                              ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                              : daysLeft <= 2
                              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              : 'bg-zinc-500/10 text-zinc-400 border border-zinc-500/20'
                          }`}
                        >
                          <Clock className="w-3 h-3 inline mr-1" />
                          {isPastDue ? 'Past Due' : `${daysLeft} days left`}
                        </span>
                      </div>
                      <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight truncate">
                        {assign.title}
                      </h2>
                      {assign.description && (
                        <p className="text-xs text-zinc-400 line-clamp-1">{assign.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isTeacher ? (
                        <>
                      <button
                        onClick={(e) => copyTelegramAnnouncement(assign, e)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 text-xs font-medium flex items-center gap-1.5"
                        title="Copy announcement for Telegram"
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          {copiedId === assign.id ? (
                            <motion.span
                              key="check"
                              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                              transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
                              className="inline-flex"
                            >
                              <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.5} />
                            </motion.span>
                          ) : (
                            <motion.span
                              key="share"
                              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                              transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
                              className="inline-flex"
                            >
                              <Share2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                            </motion.span>
                          )}
                        </AnimatePresence>
                        <span className="hidden sm:inline">{copiedId === assign.id ? 'Copied' : 'Telegram Post'}</span>
                      </button>

                      <button
                        onClick={(e) => handleDelete(assign.id, e)}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10"
                        title="Delete assignment"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                        </>
                      ) : (
                        <Link
                          href={`/questions?problem=${encodeURIComponent(assign.title)}`}
                          onClick={(e) => e.stopPropagation()}
                          className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 text-xs font-medium flex items-center gap-1.5"
                        >
                          <MessageCircleQuestion className="w-3.5 h-3.5" strokeWidth={1.5} /> Ask
                        </Link>
                      )}

                      <div className="p-1.5 text-zinc-400">
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 [transition-timing-function:var(--ease-apple-out)] ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                          strokeWidth={1.5}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Progress & Problems Chips */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-zinc-400">{isTeacher ? 'Classroom Progress' : 'Your Progress'}</span>
                      <span className="text-white font-semibold">{assign.completionRate}% Completed</span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full w-full rounded-full bg-emerald-500 origin-left transition-transform duration-300 [transition-timing-function:var(--ease-apple-out)]"
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, assign.completionRate / 100))})` }}
                      />
                    </div>
                  </div>

                  {/* Problems List */}
                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    <span className="caption-label text-[10px] text-zinc-500">Problems:</span>
                    {assign.problems.map((p) => (
                      <a
                        key={p.id}
                        href={p.url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-mono text-zinc-300 hover:text-blue-400 transition"
                      >
                        <span className="font-bold text-white">{p.id}</span>
                        {p.rating && <span className="text-[10px] font-sans tabular-nums text-amber-400">({p.rating})</span>}
                        <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                      </a>
                    ))}
                  </div>
                </div>

                {/* Expanded Student Solver Roster */}
                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: shouldReduceMotion ? 0.12 : 0.18, ease: [0.23, 1, 0.32, 1] }}
                      className="border-t border-white/[0.08] bg-[#0d1018] p-5 sm:p-6 space-y-4"
                    >
                    <div className="flex items-center justify-between">
                      <h4 className="caption-label text-xs text-zinc-400 flex items-center gap-2 tabular-nums">
                        <Users className="w-3.5 h-3.5 text-blue-400" />
                        {isTeacher ? `Student Completion Breakdown (${assign.studentProgress.length} students)` : 'Your solved problems'}
                      </h4>
                    </div>

                    {assign.studentProgress.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-3 text-center">No students currently enrolled in this classroom.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {assign.studentProgress.map((sp) => (
                          <div
                            key={sp.studentId}
                            className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.02] border border-white/[0.05] hover:bg-white/[0.05] transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={sp.avatar || DEFAULT_AVATAR}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).onerror = null;
                                  (e.target as HTMLImageElement).src = DEFAULT_AVATAR;
                                }}
                                alt=""
                                className="w-8 h-8 rounded-xl object-cover border border-white/10 shrink-0"
                              />
                              <div className="min-w-0">
                                <Link
                                  href={isTeacher ? `/students/${sp.studentId}` : '/assignments'}
                                  className="text-xs font-semibold text-white hover:text-blue-400 transition block truncate"
                                >
                                  {sp.studentName}
                                </Link>
                                <span className="text-[10px] text-zinc-500 font-mono">@{sp.handle}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <div className="flex items-center gap-1">
                                {assign.problems.map((prob) => {
                                  const solved = sp.solvedProblemIds.includes(prob.id);
                                  return (
                                    <span
                                      key={prob.id}
                                      title={`${prob.id}: ${solved ? 'Solved' : 'Not solved yet'}`}
                                      className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-mono font-bold ${
                                        solved
                                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                          : 'bg-white/[0.03] text-zinc-600 border border-white/[0.05]'
                                      }`}
                                    >
                                      {prob.index}
                                    </span>
                                  );
                                })}
                              </div>

                              <span
                                className={`text-[11px] tabular-nums px-2 py-0.5 rounded-lg font-semibold ${
                                  sp.completed
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                    : 'bg-zinc-500/10 text-zinc-400 border border-white/[0.06]'
                                }`}
                              >
                                {sp.solvedCount}/{sp.totalCount}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </AppleGlassCard>
            );
          })}
        </div>
      )}

      {/* Modal: Create Problem Set */}
      <AppleModalSheet
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create Problem Set"
        subtitle="Assign Codeforces problems for automatic AC submission tracking."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateAssignment} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-300">Assignment Title *</label>
            <input aria-label="Assignment title"
              type="text"
              required
              placeholder="e.g. Week 3: Binary Search on Monotonic Predicates"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-input text-xs text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-300">Target Classroom *</label>
            <select aria-label="Target classroom"
              required
              value={classInput}
              onChange={(e) => setClassInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-input text-xs text-white"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id} className="bg-zinc-900 text-white">
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-300">
              Problems * <span className="text-zinc-500 font-normal">(IDs like 706B, 455A or full URLs)</span>
            </label>
            <textarea aria-label="Problems"
              required
              rows={3}
              placeholder={`706B\nhttps://codeforces.com/problemset/problem/455/A\n189A`}
              value={problemInput}
              onChange={(e) => setProblemInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-input text-xs text-white font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300">Due In (Days)</label>
              <select aria-label="Due in days"
                value={dueDaysInput}
                onChange={(e) => setDueDaysInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-input text-xs text-white"
              >
                <option value="3" className="bg-zinc-900">3 Days</option>
                <option value="7" className="bg-zinc-900">7 Days (1 Week)</option>
                <option value="14" className="bg-zinc-900">14 Days (2 Weeks)</option>
                <option value="30" className="bg-zinc-900">30 Days (1 Month)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-300">Short Description</label>
              <input aria-label="Short description"
                type="text"
                placeholder="Optional focus note"
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-input text-xs text-white"
              />
            </div>
          </div>

          <div className="pt-1">
            <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={notifyTelegramInput}
                onChange={(e) => setNotifyTelegramInput(e.target.checked)}
                className="rounded border-white/20 bg-black/40 text-blue-600 focus:ring-blue-500/40"
              />
              <span>Announce to Telegram channel immediately via @CodeForcesStudents_Bot</span>
            </label>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Assignment'}
            </button>
          </div>
        </form>
      </AppleModalSheet>
    </div>
  );
}
