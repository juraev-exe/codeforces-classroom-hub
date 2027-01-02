'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Trophy,
  Users,
  Code2,
  Calendar,
  Flame,
  ArrowUpRight,
  TrendingUp,
  RefreshCw,
  Clock,
  CheckCircle2,
  ExternalLink,
  Search,
  UserPlus,
  AlertCircle,
  Layers,
  Award,
  Check,
  Copy,
  Target,
  Tag,
  XCircle,
  X,
  Timer,
  AlertTriangle,
  Crown,
  Medal,
  Bot,
  CheckCheck,
  LineChart as LineChartIcon,
  BadgeCheck,
  User,
  GraduationCap,
  TrendingDown,
  Activity,
  Hourglass,
  Link2,
  ListFilter,
  BarChart3,
} from 'lucide-react';
import { fetchApi } from '@/lib/api';
import {
  getRankColor,
  getRankBadgeClass,
  getVerdictBadge,
  getDifficultyBadgeClass,
  formatDuration,
} from '@/lib/cf-utils';
import {
  AppleGlassCard,
  AppleMetricTile,
  AppleSegmentedControl,
  AppleTable,
  AppleTableHeader,
  AppleTableBody,
  AppleTableRow,
  AppleModalSheet,
} from '@/components/apple';
import type { TeacherDashboardResponse, Classroom } from '@cf-hub/types';

const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40' width='40' height='40'><rect width='40' height='40' rx='10' fill='%231e293b'/><circle cx='20' cy='15' r='6' fill='%2364748b'/><path d='M10 32c0-5 4.5-8 10-8s10 3 10 8' fill='%2364748b'/></svg>";
const TEACHER_AVATAR =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40' width='40' height='40'><rect width='40' height='40' rx='12' fill='%232563eb'/><text x='50%25' y='55%25' dominant-baseline='middle' text-anchor='middle' fill='%23ffffff' font-family='sans-serif' font-weight='bold' font-size='14'>AJ</text></svg>";

function renderVerdictIcon(type: string) {
  switch (type) {
    case 'ok':
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case 'wa':
      return <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
    case 'tle':
      return <Timer className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    case 'mle':
      return <Timer className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    case 're':
      return <AlertTriangle className="w-3.5 h-3.5 text-purple-400 shrink-0" />;
    case 'ce':
      return <AlertCircle className="w-3.5 h-3.5 text-orange-400 shrink-0" />;
    default:
      return <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
  }
}

function formatSafeDate(dateStr?: string | number | null, options?: Intl.DateTimeFormatOptions) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(
      'en-US',
      options || {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }
    );
  } catch {
    return '—';
  }
}

export default function DashboardPage() {
  const [data, setData] = useState<TeacherDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  // Filters for student solved questions
  const [problemSearch, setProblemSearch] = useState('');
  const [verdictFilter, setVerdictFilter] = useState<'all' | 'solved' | 'failed' | 'tle' | 'wa'>('all');
  const [selectedStudentFilter, setSelectedStudentFilter] = useState<string>('all');
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>('all');
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [copiedProblemKey, setCopiedProblemKey] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'feed' | 'grouped'>('feed');
  const shouldReduceMotion = useReducedMotion();

  // Add student modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addHandle, setAddHandle] = useState('');
  const [addClassId, setAddClassId] = useState('');
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  function copyProblemCode(contestId?: number | null, index?: string) {
    if (!contestId || !index) return;
    const code = `${contestId}${index}`;
    navigator.clipboard.writeText(code);
    setCopiedProblemKey(code);
    setTimeout(() => setCopiedProblemKey(null), 2000);
  }

  async function loadDashboard() {
    try {
      setLoading(true);
      setError(null);
      const [res, classesRes] = await Promise.all([
        fetchApi<TeacherDashboardResponse>('/api/me'),
        fetchApi<Classroom[]>('/api/classes'),
      ]);
      setData(res);
      setClasses(classesRes);
      if (classesRes.length > 0 && !addClassId) {
        setAddClassId(classesRes[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard data. Ensure backend API is active.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSyncAll() {
    try {
      setSyncing(true);
      setSyncMsg(null);
      const [res] = await Promise.all([
        fetchApi<{ syncedStudentsCount: number; totalStudents?: number }>('/api/sync/students', {
          method: 'POST',
        }),
        fetchApi('/api/sync/contests', { method: 'POST' }),
      ]);
      setSyncMsg(
        `Synchronized ${res.syncedStudentsCount}${
          res.totalStudents !== undefined ? ` of ${res.totalStudents}` : ''
        } students with Codeforces.`
      );
      await loadDashboard();
      setTimeout(() => setSyncMsg(null), 5000);
    } catch (err: any) {
      alert(`Sync failed: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!addName.trim() || !addHandle.trim() || !addClassId) {
      setAddError('Please fill in name, handle, and classroom.');
      return;
    }

    try {
      setAddSubmitting(true);
      setAddError(null);
      await fetchApi('/api/students', {
        method: 'POST',
        body: JSON.stringify({
          name: addName.trim(),
          codeforcesHandle: addHandle.trim(),
          classId: addClassId,
        }),
      });

      // Save to local vault
      if (typeof window !== 'undefined') {
        try {
          const vault: any[] = JSON.parse(localStorage.getItem('cf_roster_vault') || '[]');
          if (!vault.some((v) => v.handle.toLowerCase() === addHandle.trim().toLowerCase())) {
            vault.push({ name: addName.trim(), handle: addHandle.trim(), classId: addClassId });
            localStorage.setItem('cf_roster_vault', JSON.stringify(vault));
          }
        } catch {}
      }

      setAddName('');
      setAddHandle('');
      setIsAddModalOpen(false);
      await loadDashboard();
    } catch (err: any) {
      setAddError(err.message || 'Failed to add student. Please check handle.');
    } finally {
      setAddSubmitting(false);
    }
  }

  const teacher = data?.teacher || ({} as any);
  const classSummary = data?.classSummary || {
    totalStudents: 0,
    activeStudents: 0,
    averageRating: 0,
    medianRating: 0,
    highestRating: 0,
    lowestRating: 0,
    totalSolvedProblems: 0,
    averageSolvedProblems: 0,
    totalContestsParticipated: 0,
    ratingDistribution: [],
    mostImprovedStudents: [],
    recentActivity: [],
  };
  const leaderboard = Array.isArray(data?.leaderboard) ? data.leaderboard : [];
  const upcomingContests = Array.isArray(data?.upcomingContests) ? data.upcomingContests : [];

  const allSubmissions = useMemo(() => classSummary.recentActivity || [], [classSummary.recentActivity]);

  // Compute tag frequency
  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allSubmissions.forEach((s) => {
      (s.tags || []).forEach((t: string) => {
        counts[t] = (counts[t] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
  }, [allSubmissions]);

  // Submission metrics
  const totalSubmissionsCount = allSubmissions.length;
  const totalSolvedCount = allSubmissions.filter((s) => s.verdict === 'OK').length;
  const totalFailedCount = totalSubmissionsCount - totalSolvedCount;
  const accuracyPct =
    totalSubmissionsCount > 0 ? Math.round((totalSolvedCount / totalSubmissionsCount) * 100) : 0;

  const hardestProblemAttempted = useMemo(() => {
    let maxRating = 0;
    let target: any = null;
    allSubmissions.forEach((s) => {
      if (s.problemRating && s.problemRating > maxRating) {
        maxRating = s.problemRating;
        target = s;
      }
    });
    return target;
  }, [allSubmissions]);

  const filteredSubmissions = useMemo(() => {
    return allSubmissions.filter((sub) => {
      const searchLower = problemSearch.toLowerCase();
      const matchesSearch =
        (sub.problemName || '').toLowerCase().includes(searchLower) ||
        (sub.problemIndex || '').toLowerCase().includes(searchLower) ||
        (sub.studentName || '').toLowerCase().includes(searchLower) ||
        (sub.studentHandle || '').toLowerCase().includes(searchLower) ||
        (sub.tags || []).some((t: string) => t.toLowerCase().includes(searchLower));

      let matchesVerdict = true;
      if (verdictFilter === 'solved') matchesVerdict = sub.verdict === 'OK';
      else if (verdictFilter === 'failed') matchesVerdict = sub.verdict !== 'OK';
      else if (verdictFilter === 'tle') matchesVerdict = sub.verdict === 'TIME_LIMIT_EXCEEDED';
      else if (verdictFilter === 'wa') matchesVerdict = sub.verdict === 'WRONG_ANSWER';

      const matchesStudent =
        selectedStudentFilter === 'all' ? true : sub.studentHandle === selectedStudentFilter;

      const matchesTag =
        selectedTagFilter === 'all' ? true : (sub.tags || []).includes(selectedTagFilter);

      let matchesRating = true;
      const r = sub.problemRating;
      if (ratingFilter === '<1000') matchesRating = !!r && r < 1000;
      else if (ratingFilter === '1000-1399') matchesRating = !!r && r >= 1000 && r <= 1399;
      else if (ratingFilter === '1400-1799') matchesRating = !!r && r >= 1400 && r <= 1799;
      else if (ratingFilter === '1800+') matchesRating = !!r && r >= 1800;

      return matchesSearch && matchesVerdict && matchesStudent && matchesTag && matchesRating;
    });
  }, [
    allSubmissions,
    problemSearch,
    verdictFilter,
    selectedStudentFilter,
    selectedTagFilter,
    ratingFilter,
  ]);

  // Grouped problem cards view
  const groupedProblems = useMemo(() => {
    const map = new Map<
      string,
      {
        problemKey: string;
        contestId?: number | null;
        index: string;
        name: string;
        rating: number | null | undefined;
        tags: string[];
        solvers: Array<{ name: string; handle: string; verdict: string; submittedAt: string }>;
        totalAttempts: number;
        solvedAttempts: number;
      }
    >();

    filteredSubmissions.forEach((sub) => {
      const key = `${sub.contestId}-${sub.problemIndex}`;
      if (!map.has(key)) {
        map.set(key, {
          problemKey: key,
          contestId: sub.contestId,
          index: sub.problemIndex,
          name: sub.problemName,
          rating: sub.problemRating ?? null,
          tags: sub.tags || [],
          solvers: [],
          totalAttempts: 0,
          solvedAttempts: 0,
        });
      }
      const entry = map.get(key)!;
      entry.totalAttempts += 1;
      if (sub.verdict === 'OK') entry.solvedAttempts += 1;
      entry.solvers.push({
        name: sub.studentName || 'Student',
        handle: sub.studentHandle || 'unknown',
        verdict: sub.verdict,
        submittedAt: sub.submittedAt,
      });
    });

    return Array.from(map.values());
  }, [filteredSubmissions]);

  const nextContest = upcomingContests[0];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[65vh] gap-4 text-zinc-400">
        <AppleGlassCard padding="sm" className="w-12 h-12 flex items-center justify-center rounded-2xl">
          <RefreshCw className="w-5 h-5 animate-spin text-blue-400" />
        </AppleGlassCard>
        <div className="text-center space-y-1">
          <p className="text-sm font-semibold text-white tracking-tight">Loading Classroom Overview</p>
          <p className="text-xs text-zinc-400">Synchronizing live ratings, contests, and submissions...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <AppleGlassCard padding="lg" className="max-w-md mx-auto my-16 text-center space-y-4 border-rose-500/20">
        <div className="w-11 h-11 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto text-rose-400">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-white tracking-tight">Telemetry Unavailable</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">{error}</p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-[11px] text-xs font-semibold shadow-sm"
        >
          Retry Connection
        </button>
      </AppleGlassCard>
    );
  }

  return (
    <div className="space-y-6">
      {/* Restraint Apple Hero Header Card */}
      <AppleGlassCard elevation="elevated" padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Live Codeforces Sync</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                Classroom Overview
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-xl leading-relaxed">
                Real-time student submissions, problem difficulty progression, and official contest standings across every enrolled cohort.
              </p>
            </div>

            {/* Teacher Profile Banner */}
            {teacher && (
              <div className="inline-flex items-center gap-3.5 p-3 rounded-[16px] bg-white/[0.035] border border-white/[0.08]">
                <div className="relative shrink-0">
                  <img
                    src={
                      teacher.avatar
                        ? teacher.avatar.startsWith('//')
                          ? `https:${teacher.avatar}`
                          : teacher.avatar
                        : TEACHER_AVATAR
                    }
                    referrerPolicy="no-referrer"
                    alt={teacher.handle || 'Teacher'}
                    className="w-11 h-11 rounded-[12px] object-cover border border-white/15 bg-black/40"
                    onError={(e) => {
                      (e.target as HTMLImageElement).onerror = null;
                      (e.target as HTMLImageElement).src = TEACHER_AVATAR;
                    }}
                  />
                  <span className="absolute -bottom-1 -right-1 bg-blue-600 rounded-full p-0.5 text-white ring-2 ring-[#090B10]">
                    <BadgeCheck className="w-3 h-3" />
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-white tracking-tight">
                      {teacher.name || teacher.handle}
                    </span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-md border ${getRankBadgeClass(
                        teacher.rank
                      )} font-medium`}
                    >
                      {teacher.rank}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400 tabular-nums">
                    <a
                      href={`https://codeforces.com/profile/${teacher.handle}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`hover:underline inline-flex items-center gap-1 font-mono font-medium ${getRankColor(
                        teacher.rank
                      )}`}
                    >
                      @{teacher.handle}
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    <span className="text-zinc-600">&middot;</span>
                    <span>
                      Rating <strong className="text-white font-semibold">{teacher.rating}</strong>
                    </span>
                    <span className="text-zinc-600">&middot;</span>
                    <span>
                      Solved <strong className="text-white font-semibold">{teacher.totalSolved}</strong>
                    </span>
                    <span className="text-zinc-600 hidden sm:inline">&middot;</span>
                    <a
                      href="https://acmp.ru/index.asp?main=user&id=515125"
                      target="_blank"
                      rel="noreferrer"
                      className="hover:underline inline-flex items-center gap-1 text-amber-400 font-medium"
                    >
                      ACMP #515125 (984 &middot; 79 AC)
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Primary CTA + Secondary Glass Controls */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/classes"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 glass-pill text-zinc-200 hover:text-white rounded-[12px] text-xs font-medium"
              title="Each class has its own invite link and code"
            >
              <Link2 className="w-3.5 h-3.5 text-zinc-400" />
              <span>Invite Students</span>
            </Link>

            <button
              type="button"
              onClick={handleSyncAll}
              disabled={syncing}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 glass-pill text-zinc-200 hover:text-white rounded-[12px] text-xs font-medium disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-zinc-300 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync Telemetry'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAddError(null);
                setIsAddModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-[12px] text-xs font-semibold shadow-sm shadow-blue-950/40"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Student</span>
            </button>
          </div>
        </div>
      </AppleGlassCard>

      <AnimatePresence>
        {syncMsg && (
          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: shouldReduceMotion ? 0.12 : 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="px-4 py-3 rounded-xl bg-[#0f1f18] border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
            <span>{syncMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4 Hero KPI Metric Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AppleMetricTile
          label="Students Enrolled"
          value={classSummary.totalStudents}
          icon={<Users className="w-4 h-4" />}
          accentColor="blue"
          sublabel={
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>{classSummary.activeStudents} active in classroom</span>
            </span>
          }
        />

        <AppleMetricTile
          label="Problems Solved"
          value={classSummary.totalSolvedProblems}
          icon={<CheckCheck className="w-4 h-4" />}
          accentColor="purple"
          sublabel={
            <span>Avg {classSummary.averageSolvedProblems} solves per student</span>
          }
        />

        <AppleMetricTile
          label="Average Rating"
          value={classSummary.averageRating}
          icon={<LineChartIcon className="w-4 h-4" />}
          accentColor="emerald"
          sublabel={
            <span>
              Median <strong className="text-zinc-200 font-semibold">{classSummary.medianRating}</strong>
            </span>
          }
        />

        <AppleMetricTile
          label="Contest Rounds"
          value={classSummary.totalContestsParticipated}
          icon={<Trophy className="w-4 h-4" />}
          accentColor="amber"
          sublabel={
            <span>
              Peak <strong className="text-zinc-200 font-semibold">{classSummary.highestRating}</strong> &middot; Low{' '}
              <strong className="text-zinc-200 font-semibold">{classSummary.lowestRating}</strong>
            </span>
          }
        />
      </div>

      {/* SECTION 1: LEADERBOARD & UPCOMING CONTESTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <AppleGlassCard className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-white tracking-tight">
                Classroom Standings
              </h2>
              <p className="text-xs text-zinc-400">
                Ranked by official Codeforces contest rating and recent performance delta.
              </p>
            </div>
            <Link
              href="/leaderboard"
              className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 font-medium shrink-0"
            >
              <span>All Standings</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <AppleTable
            isEmpty={leaderboard.length === 0}
            emptyState={
              <div className="space-y-1 text-zinc-400">
                <p className="text-xs font-medium text-zinc-300">No students ranked yet</p>
                <p className="text-[11px] text-zinc-500">Add a student handle to populate standings.</p>
              </div>
            }
          >
            <AppleTableHeader>
              <tr>
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4 text-right">Rating</th>
                <th className="py-3 px-4 text-right">Solved</th>
                <th className="py-3 px-4 text-right">Contests</th>
                <th className="py-3 px-4 text-right">Delta</th>
              </tr>
            </AppleTableHeader>
            <AppleTableBody>
              {leaderboard.map((item) => (
                <AppleTableRow key={item.studentId}>
                  <td className="py-3.5 px-4 text-xs font-semibold tabular-nums">
                    {item.rank === 1 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 bg-amber-500/12 border border-amber-500/25 px-2 py-0.5 rounded-[8px]">
                        <Crown className="w-3 h-3 text-amber-400" /> 1
                      </span>
                    ) : item.rank === 2 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 bg-slate-400/12 border border-slate-400/25 px-2 py-0.5 rounded-[8px]">
                        <Medal className="w-3 h-3 text-slate-300" /> 2
                      </span>
                    ) : item.rank === 3 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 bg-amber-700/15 border border-amber-600/25 px-2 py-0.5 rounded-[8px]">
                        <Award className="w-3 h-3 text-amber-500" /> 3
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-zinc-400 px-1.5">{item.rank}</span>
                    )}
                  </td>

                  <td className="py-3.5 px-4">
                    <Link
                      href={`/students/${item.studentId}`}
                      className="group/st flex items-center gap-2.5"
                    >
                      <img
                        src={
                          item.avatar
                            ? item.avatar.startsWith('//')
                              ? `https:${item.avatar}`
                              : item.avatar
                            : DEFAULT_AVATAR
                        }
                        referrerPolicy="no-referrer"
                        alt={item.handle}
                        className="w-7 h-7 rounded-[9px] object-cover border border-white/10 bg-black/40 shrink-0"
                        onError={(e) => {
                          (e.target as HTMLImageElement).onerror = null;
                          (e.target as HTMLImageElement).src = DEFAULT_AVATAR;
                        }}
                      />
                      <div className="min-w-0">
                        <span className="font-medium text-xs text-zinc-100 group-hover/st:text-blue-400 transition-colors block truncate">
                          {item.name}
                        </span>
                        <span
                          className={`text-[11px] ${getRankColor(item.rankTitle)} font-mono block truncate`}
                        >
                          @{item.handle}
                        </span>
                      </div>
                    </Link>
                  </td>

                  <td className="py-3.5 px-4 text-right tabular-nums">
                    <span className={`font-semibold text-xs ${getRankColor(item.rankTitle)}`}>
                      {item.rating || '—'}
                    </span>
                  </td>

                  <td className="py-3.5 px-4 text-right font-semibold text-xs text-zinc-200 tabular-nums">
                    {item.solvedCount}
                  </td>

                  <td className="py-3.5 px-4 text-right text-xs text-zinc-400 tabular-nums">
                    {item.contestCount}
                  </td>

                  <td className="py-3.5 px-4 text-right tabular-nums">
                    {item.recentRatingChange !== 0 ? (
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-[7px] inline-flex items-center gap-1 ${
                          item.recentRatingChange > 0
                            ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25'
                            : 'bg-rose-500/12 text-rose-300 border border-rose-500/25'
                        }`}
                      >
                        {item.recentRatingChange > 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {item.recentRatingChange > 0
                          ? `+${item.recentRatingChange}`
                          : item.recentRatingChange}
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-600">—</span>
                    )}
                  </td>
                </AppleTableRow>
              ))}
            </AppleTableBody>
          </AppleTable>
        </AppleGlassCard>

        {/* Upcoming Contests Sidecard */}
        <AppleGlassCard className="flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-white tracking-tight">
                  Upcoming Contests
                </h2>
                <p className="text-xs text-zinc-400">Official Codeforces schedule</p>
              </div>
              <Link
                href="/contests"
                className="text-xs text-blue-400 hover:text-blue-300 font-medium"
              >
                All Rounds
              </Link>
            </div>

            {nextContest ? (
              <div className="p-4 rounded-[16px] bg-blue-500/[0.07] border border-blue-500/20 space-y-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="caption-label text-[10px] text-blue-400">Next Official Round</span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 text-[10px] font-medium border border-blue-500/25">
                    Scheduled
                  </span>
                </div>

                <div className="font-semibold text-sm text-white leading-snug tracking-tight">
                  {nextContest.name}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.06] text-xs tabular-nums">
                  <div className="flex items-center gap-1.5 text-zinc-300">
                    <Calendar className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span>{formatSafeDate(nextContest.startTime, { month: 'short', day: 'numeric' })}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-300">
                    <Hourglass className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>{formatDuration(nextContest.durationSeconds)}</span>
                  </div>
                </div>

                <a
                  href={`https://codeforces.com/contestRegistration/${
                    nextContest.codeforcesContestId || nextContest.id
                  }`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full flex items-center justify-center gap-1.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-[11px] text-xs font-semibold button-interactive"
                >
                  <span>Register on Codeforces</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ) : (
              <div className="p-6 text-center text-zinc-500 text-xs rounded-[16px] border border-white/[0.05] bg-white/[0.015]">
                <Calendar className="w-5 h-5 text-zinc-600 mx-auto mb-1.5" />
                No upcoming contests scheduled.
              </div>
            )}

            {upcomingContests.length > 1 && (
              <div className="space-y-2 pt-1">
                <span className="caption-label text-[10px] text-zinc-500 block">
                  Later This Month
                </span>
                {upcomingContests.slice(1, 4).map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-[12px] bg-white/[0.025] border border-white/[0.06] flex items-center justify-between text-xs hover:border-white/12 transition-colors"
                  >
                    <div className="truncate pr-2">
                      <span className="text-zinc-200 font-medium block truncate text-xs">
                        {c.name}
                      </span>
                      <span className="text-[11px] text-zinc-500 tabular-nums">
                        {formatSafeDate(c.startTime, { month: 'short', day: 'numeric' })} &middot;{' '}
                        {formatDuration(c.durationSeconds)}
                      </span>
                    </div>
                    <a
                      href={`https://codeforces.com/contestRegistration/${
                        c.codeforcesContestId || c.id
                      }`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-[8px] text-zinc-400 hover:text-white hover:bg-white/10 shrink-0"
                      title="Register on Codeforces"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-emerald-400" />
              <span>Telegram Reminders</span>
            </span>
            <a
              href="https://t.me/CodeForcesStudents_Bot"
              target="_blank"
              rel="noreferrer"
              className="text-blue-400 hover:underline font-mono text-[11px]"
            >
              @CodeForcesStudents_Bot
            </a>
          </div>
        </AppleGlassCard>
      </div>

      {/* SECTION 2: SOLVER TELEMETRY & LIVE RADAR */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <AppleGlassCard className="lg:col-span-2 space-y-5">
          {/* Header & View Mode Segmented Control */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight">
                  Student Submissions & Problem Feed
                </h2>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.09] text-zinc-300 font-medium tabular-nums">
                  {filteredSubmissions.length} / {totalSubmissionsCount}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Inspect live verdicts, algorithm topics, and classroom sticking points.
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <AppleSegmentedControl
                layoutId="dashboard-view-mode"
                value={viewMode}
                onChange={setViewMode}
                options={[
                  {
                    value: 'feed',
                    label: 'Live Feed',
                    icon: <ListFilter className="w-3.5 h-3.5" />,
                  },
                  {
                    value: 'grouped',
                    label: 'Problem Cards',
                    badge: groupedProblems.length,
                    icon: <Layers className="w-3.5 h-3.5" />,
                  },
                ]}
              />

              <Link
                href="/analytics"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[11px] glass-pill text-zinc-200 hover:text-white text-xs font-medium"
              >
                <BarChart3 className="w-3.5 h-3.5 text-blue-400" />
                <span>AI Analytics</span>
                <ArrowUpRight className="w-3 h-3 text-zinc-400" />
              </Link>
            </div>
          </div>

          {/* Compact Telemetry Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-[14px] bg-white/[0.025] border border-white/[0.06]">
              <div className="flex items-center justify-between text-zinc-400 text-[11px] mb-1">
                <span>Total Attempts</span>
                <Activity className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <div className="text-xl font-semibold text-white tabular-nums">
                {totalSubmissionsCount}
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">Recorded events</div>
            </div>

            <div className="p-3.5 rounded-[14px] bg-white/[0.025] border border-white/[0.06]">
              <div className="flex items-center justify-between text-zinc-400 text-[11px] mb-1">
                <span>Class Accuracy</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span
                  className={`text-xl font-semibold ${
                    accuracyPct >= 60 ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {accuracyPct}%
                </span>
                <span className="text-[11px] text-zinc-500">({totalSolvedCount} AC)</span>
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">Accepted rate</div>
            </div>

            <div className="p-3.5 rounded-[14px] bg-white/[0.025] border border-white/[0.06]">
              <div className="flex items-center justify-between text-zinc-400 text-[11px] mb-1">
                <span>Unsolved / WA</span>
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              </div>
              <div className="text-xl font-semibold text-rose-300 tabular-nums">
                {totalFailedCount}
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">Review candidates</div>
            </div>

            <div className="p-3.5 rounded-[14px] bg-white/[0.025] border border-white/[0.06]">
              <div className="flex items-center justify-between text-zinc-400 text-[11px] mb-1">
                <span>Peak Difficulty</span>
                <Target className="w-3.5 h-3.5 text-amber-400" />
              </div>
              {hardestProblemAttempted ? (
                <div>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <span className="text-xl font-semibold text-amber-400">
                      {hardestProblemAttempted.problemRating}
                    </span>
                    <span
                      className="text-[11px] font-mono text-zinc-400 truncate"
                      title={hardestProblemAttempted.problemName}
                    >
                      {hardestProblemAttempted.contestId}
                      {hardestProblemAttempted.problemIndex}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 font-mono truncate mt-0.5">
                    @{hardestProblemAttempted.studentHandle}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-xl font-semibold text-zinc-500">—</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">No rated solves</div>
                </div>
              )}
            </div>
          </div>

          {/* Topic Filter Pills */}
          {tagCounts.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="caption-label text-[10px] text-zinc-500">Algorithm Topics</span>
                {selectedTagFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedTagFilter('all')}
                    className="text-blue-400 hover:underline text-xs"
                  >
                    Clear topic
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar flex-wrap sm:flex-nowrap">
                <button
                  type="button"
                  onClick={() => setSelectedTagFilter('all')}
                  className={`text-xs px-2.5 py-1 rounded-[9px] whitespace-nowrap font-medium tabular-nums ${
                    selectedTagFilter === 'all'
                      ? 'bg-white/[0.12] text-white border border-white/[0.18]'
                      : 'bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-white/[0.06]'
                  }`}
                >
                  All ({allSubmissions.length})
                </button>
                {tagCounts.map(([tag, count]) => {
                  const isActive = selectedTagFilter === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTagFilter(isActive ? 'all' : tag)}
                      className={`text-xs px-2.5 py-1 rounded-[9px] whitespace-nowrap inline-flex items-center gap-1.5 font-medium tabular-nums ${
                        isActive
                          ? 'bg-blue-500/20 text-blue-200 border border-blue-500/35'
                          : 'bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-white/[0.06]'
                      }`}
                    >
                      <span>{tag}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full leading-none ${
                          isActive ? 'bg-blue-400/25 text-blue-100' : 'bg-white/[0.06] text-zinc-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filter Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-zinc-500" />
              <input aria-label="Search submissions"
                type="text"
                placeholder="Search problem, tag, code, or @handle..."
                value={problemSearch}
                onChange={(e) => setProblemSearch(e.target.value)}
                className="w-full glass-input rounded-[11px] pl-8 pr-7 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500"
              />
              {problemSearch && (
                <button
                  type="button"
                  onClick={() => setProblemSearch('')}
                  className="absolute right-2.5 top-2 text-zinc-500 hover:text-zinc-200"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              )}
            </div>

            <AppleSegmentedControl
              layoutId="dashboard-verdict-filter"
              value={verdictFilter}
              onChange={setVerdictFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'solved', label: 'Accepted' },
                { value: 'failed', label: 'Failed' },
                { value: 'tle', label: 'TLE' },
                { value: 'wa', label: 'WA' },
              ]}
            />

            <select aria-label="Filter by rating"
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="glass-input rounded-[11px] px-3 py-1.5 text-xs text-zinc-200 cursor-pointer font-medium tabular-nums"
            >
              <option value="all" className="bg-zinc-900">All Ratings</option>
              <option value="<1000" className="bg-zinc-900">&lt; 1000</option>
              <option value="1000-1399" className="bg-zinc-900">1000 – 1399</option>
              <option value="1400-1799" className="bg-zinc-900">1400 – 1799</option>
              <option value="1800+" className="bg-zinc-900">1800+</option>
            </select>

            <select aria-label="Filter by student"
              value={selectedStudentFilter}
              onChange={(e) => setSelectedStudentFilter(e.target.value)}
              className="glass-input rounded-[11px] px-3 py-1.5 text-xs text-zinc-200 cursor-pointer font-medium"
            >
              <option value="all" className="bg-zinc-900">
                All Students ({leaderboard.length})
              </option>
              {leaderboard.map((s) => (
                <option key={s.studentId} value={s.handle} className="bg-zinc-900">
                  {s.name} (@{s.handle})
                </option>
              ))}
            </select>

            {(problemSearch ||
              verdictFilter !== 'all' ||
              selectedStudentFilter !== 'all' ||
              selectedTagFilter !== 'all' ||
              ratingFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setProblemSearch('');
                  setVerdictFilter('all');
                  setSelectedStudentFilter('all');
                  setSelectedTagFilter('all');
                  setRatingFilter('all');
                }}
                className="text-xs text-zinc-400 hover:text-white px-2.5 py-1.5 rounded-[10px] glass-pill"
              >
                Reset
              </button>
            )}
          </div>

          {/* Feed vs Problem Cards */}
          {viewMode === 'feed' ? (
            <AppleTable
              isEmpty={filteredSubmissions.length === 0}
              emptyState={
                <div className="space-y-1.5 text-zinc-400">
                  <Code2 className="w-7 h-7 text-zinc-600 mx-auto" />
                  <p className="text-xs font-semibold text-zinc-200">No submissions match current filters</p>
                  <p className="text-[11px] text-zinc-500 max-w-sm mx-auto">
                    Adjust your search, verdict filter, or sync telemetry to pull recent Codeforces activity.
                  </p>
                </div>
              }
            >
              <AppleTableHeader>
                <tr>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Problem</th>
                  <th className="py-3 px-4">Topics</th>
                  <th className="py-3 px-4 text-right">Rating</th>
                  <th className="py-3 px-4">Verdict</th>
                  <th className="py-3 px-4">Language</th>
                  <th className="py-3 px-4 text-right">Submitted</th>
                </tr>
              </AppleTableHeader>
              <AppleTableBody>
                <AnimatePresence initial={false}>
                  {filteredSubmissions.slice(0, 35).map((sub) => {
                    const verdict = getVerdictBadge(sub.verdict);
                    const cfProblemUrl = `https://codeforces.com/contest/${sub.contestId}/problem/${sub.problemIndex}`;
                    const problemCode = `${sub.contestId}${sub.problemIndex}`;
                    const isCopied = copiedProblemKey === problemCode;

                    return (
                      <AppleTableRow key={`${sub.studentId}-${sub.id}`} layoutAnimation>
                        <td className="py-3.5 px-4">
                          <Link
                            href={`/students/${sub.studentId}`}
                            className="group/s flex items-center gap-2.5"
                          >
                            <div className="w-7 h-7 rounded-[8px] bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 text-xs font-semibold shrink-0">
                              {sub.studentName?.charAt(0) || 'S'}
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs font-medium text-zinc-100 group-hover/s:text-blue-400 transition-colors block truncate">
                                {sub.studentName}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-500 block truncate">
                                @{sub.studentHandle}
                              </span>
                            </div>
                          </Link>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <a
                              href={cfProblemUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="group/link inline-flex items-center gap-2 text-xs font-medium text-zinc-100 hover:text-blue-400 transition-colors"
                            >
                              <span className="px-1.5 py-0.5 rounded-[6px] bg-white/[0.06] border border-white/10 text-[10px] font-mono font-medium text-zinc-300">
                                {sub.contestId}
                                {sub.problemIndex}
                              </span>
                              <span className="max-w-[170px] sm:max-w-[230px] truncate">
                                {sub.problemName}
                              </span>
                              <ExternalLink className="w-3 h-3 opacity-0 group-hover/link:opacity-100 transition-opacity text-zinc-400 shrink-0" />
                            </a>
                            <button
                              type="button"
                              onClick={() => copyProblemCode(sub.contestId, sub.problemIndex)}
                              title={`Copy ${problemCode}`}
                              className="opacity-0 group-hover:opacity-100 p-1 text-zinc-500 hover:text-white transition-opacity"
                            >
                              <AnimatePresence mode="wait" initial={false}>
                                {isCopied ? (
                                  <motion.span
                                    key="check"
                                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                                    animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                                    transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
                                    className="inline-flex"
                                  >
                                    <Check className="w-3 h-3 text-emerald-400" strokeWidth={1.5} />
                                  </motion.span>
                                ) : (
                                  <motion.span
                                    key="copy"
                                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                                    animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                                    transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
                                    className="inline-flex"
                                  >
                                    <Copy className="w-3 h-3" strokeWidth={1.5} />
                                  </motion.span>
                                )}
                              </AnimatePresence>
                            </button>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1 flex-wrap max-w-[200px]">
                            {(sub.tags || []).slice(0, 2).map((tag: string) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setSelectedTagFilter(tag)}
                                className="text-[10px] px-2 py-0.5 rounded-[6px] bg-white/[0.04] text-zinc-400 hover:text-white hover:bg-white/[0.09] border border-white/[0.06] font-medium"
                                title={`Filter by ${tag}`}
                              >
                                {tag}
                              </button>
                            ))}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right tabular-nums">
                          {sub.problemRating ? (
                            <span
                              className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-[7px] border tabular-nums ${getDifficultyBadgeClass(
                                sub.problemRating
                              )}`}
                            >
                              {sub.problemRating}
                            </span>
                          ) : (
                            <span className="text-xs text-zinc-600">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full border ${verdict.className}`}
                          >
                            {renderVerdictIcon(verdict.type)}
                            <span>{verdict.label}</span>
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-xs text-zinc-400">
                          <span className="px-2 py-0.5 rounded-[6px] bg-white/[0.03] border border-white/[0.06] text-[11px]">
                            {sub.language}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right text-xs text-zinc-500 tabular-nums whitespace-nowrap">
                          {formatSafeDate(sub.submittedAt)}
                        </td>
                      </AppleTableRow>
                    );
                  })}
                </AnimatePresence>
              </AppleTableBody>
            </AppleTable>
          ) : (
            <div className="space-y-3.5">
              {groupedProblems.length === 0 ? (
                <div className="py-12 text-center text-zinc-500 text-xs rounded-[18px] border border-white/[0.06] bg-white/[0.015]">
                  <Layers className="w-7 h-7 text-zinc-600 mx-auto mb-2" />
                  <p className="font-semibold text-zinc-300">No grouped problems match filter</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {groupedProblems.map((prob) => {
                    const cfProblemUrl = prob.contestId
                      ? `https://codeforces.com/contest/${prob.contestId}/problem/${prob.index}`
                      : `https://codeforces.com/problemset/problem/${prob.index}`;
                    const solveRatio =
                      prob.totalAttempts > 0 ? prob.solvedAttempts / prob.totalAttempts : 0;
                    const solvePct = Math.round(solveRatio * 100);
                    const isStickingPoint = prob.totalAttempts >= 2 && solveRatio < 0.5;
                    const isMastered =
                      prob.solvedAttempts > 0 && prob.solvedAttempts === prob.totalAttempts;

                    const successfulSolvers = prob.solvers.filter((s) => s.verdict === 'OK');
                    const strugglingSolvers = prob.solvers.filter((s) => s.verdict !== 'OK');

                    return (
                      <div
                        key={prob.problemKey}
                        className={`p-4 rounded-[16px] border flex flex-col justify-between transition-colors ${
                          isStickingPoint
                            ? 'bg-rose-500/[0.04] border-rose-500/25'
                            : isMastered
                            ? 'bg-emerald-500/[0.04] border-emerald-500/25'
                            : 'bg-white/[0.025] border-white/[0.08]'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded-[6px] bg-white/[0.06] border border-white/10 text-[10px] font-mono font-medium text-zinc-300">
                                  {prob.contestId}
                                  {prob.index}
                                </span>
                                {prob.rating ? (
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded-[6px] border tabular-nums ${getDifficultyBadgeClass(
                                      prob.rating
                                    )}`}
                                  >
                                    {prob.rating}
                                  </span>
                                ) : null}
                                {isStickingPoint && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/25 font-medium">
                                    Sticking Point
                                  </span>
                                )}
                                {isMastered && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 font-medium">
                                    Solved
                                  </span>
                                )}
                              </div>
                              <h4
                                className="text-sm font-semibold text-white mt-1.5 truncate"
                                title={prob.name}
                              >
                                {prob.name}
                              </h4>
                            </div>

                            <a
                              href={cfProblemUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-[8px] bg-white/[0.05] hover:bg-white/10 text-zinc-400 hover:text-white shrink-0"
                              title="Open on Codeforces"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>

                          {prob.tags.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap">
                              {prob.tags.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="text-[10px] px-2 py-0.5 rounded-[6px] bg-white/[0.04] text-zinc-400 border border-white/[0.06]"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="space-y-1 pt-1 tabular-nums">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-zinc-400">Pass Rate</span>
                              <span className="font-semibold text-zinc-200">
                                {prob.solvedAttempts}/{prob.totalAttempts} ({solvePct}%)
                              </span>
                            </div>
                            <div className="w-full bg-white/[0.06] rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-full ${
                                  solvePct >= 60
                                    ? 'bg-emerald-500'
                                    : solvePct > 0
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500'
                                }`}
                                style={{ width: `${solvePct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="mt-3.5 pt-3 border-t border-white/[0.06] space-y-2 text-xs">
                          {successfulSolvers.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="caption-label text-[10px] text-emerald-400">
                                Solved
                              </span>
                              {successfulSolvers.map((s, idx) => (
                                <span
                                  key={`${s.handle}-${idx}`}
                                  className="text-[10px] px-2 py-0.5 rounded-[6px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono"
                                >
                                  @{s.handle}
                                </span>
                              ))}
                            </div>
                          )}

                          {strugglingSolvers.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="caption-label text-[10px] text-rose-400">
                                Struggling
                              </span>
                              {strugglingSolvers.map((s, idx) => {
                                const vBadge = getVerdictBadge(s.verdict);
                                return (
                                  <span
                                    key={`${s.handle}-${idx}`}
                                    className="text-[10px] px-2 py-0.5 rounded-[6px] bg-rose-500/10 text-rose-300 border border-rose-500/20 inline-flex items-center gap-1"
                                    title={`Verdict: ${vBadge.label}`}
                                  >
                                    <span className="font-mono">@{s.handle}</span>
                                    <span className="text-zinc-400 text-[9px] uppercase">
                                      {vBadge.type}
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </AppleGlassCard>

        {/* Live Radar Panel */}
        <AppleGlassCard className="flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <h3 className="text-base font-semibold text-white tracking-tight">Live Activity</h3>
              <p className="text-xs text-zinc-400">Students active on Codeforces today</p>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
          </div>

          <div className="space-y-2.5 flex-1">
            {((classSummary as any).liveStudents || []).length > 0 ? (
              ((classSummary as any).liveStudents || []).map((student: any) => (
                <div
                  key={student.studentId}
                  className="flex items-center gap-3 p-3 rounded-[14px] bg-white/[0.03] border border-white/[0.06] hover:bg-white/[0.05] transition-colors"
                >
                  <div className="relative shrink-0">
                    <img
                      src={
                        student.avatar
                          ? student.avatar.startsWith('//')
                            ? `https:${student.avatar}`
                            : student.avatar
                          : DEFAULT_AVATAR
                      }
                      referrerPolicy="no-referrer"
                      alt={student.handle}
                      className="w-9 h-9 rounded-[10px] object-cover border border-white/10"
                      onError={(e) => {
                        (e.target as HTMLImageElement).onerror = null;
                        (e.target as HTMLImageElement).src = DEFAULT_AVATAR;
                      }}
                    />
                    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 bg-emerald-500 border-2 border-[#090B10] rounded-full" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">
                        {student.name}
                      </span>
                      <span className="text-[11px] text-zinc-500 tabular-nums shrink-0">
                        {Math.max(
                          0,
                          Math.floor((Date.now() / 1000 - student.lastOnlineTimeSeconds) / 60)
                        )}
                        m ago
                      </span>
                    </div>
                    {student.currentProblem ? (
                      <a
                        href={student.currentProblemUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-blue-400 hover:underline truncate block mt-0.5"
                        title={student.currentProblem}
                      >
                        {student.isSolving ? 'Working on ' : 'Solved '}
                        {student.currentProblem}
                      </a>
                    ) : (
                      <span className="text-[11px] text-zinc-500 block mt-0.5">Online</span>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center h-full gap-2 text-zinc-500 py-10">
                <Users className="w-7 h-7 opacity-25" />
                <span className="text-xs">No students currently online</span>
              </div>
            )}
          </div>
        </AppleGlassCard>
      </div>

      {/* SECTION 3: COACHING ATTENTION & PROGRESS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AppleGlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <h3 className="text-base font-semibold text-white tracking-tight">
                At-Risk Students
              </h3>
              <p className="text-xs text-zinc-400">No Codeforces submissions in 7+ days</p>
            </div>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>

          <div className="space-y-2">
            {((classSummary as any).atRiskStudents || []).length > 0 ? (
              ((classSummary as any).atRiskStudents || []).map((s: any) => (
                <Link
                  key={s.studentId}
                  href={`/students/${s.studentId}`}
                  className="flex items-center justify-between p-3 rounded-[13px] bg-white/[0.025] border border-white/[0.06] hover:bg-white/[0.05] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={
                        s.avatar
                          ? s.avatar.startsWith('//')
                            ? `https:${s.avatar}`
                            : s.avatar
                          : DEFAULT_AVATAR
                      }
                      referrerPolicy="no-referrer"
                      alt={s.handle}
                      className="w-8 h-8 rounded-[9px] object-cover border border-white/10 shrink-0"
                      onError={(e) => {
                        (e.target as HTMLImageElement).onerror = null;
                        (e.target as HTMLImageElement).src = DEFAULT_AVATAR;
                      }}
                    />
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-zinc-100 block truncate">
                        {s.name}
                      </span>
                      <span className="text-[11px] text-zinc-500 font-mono block truncate">
                        @{s.handle}
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/12 text-rose-400 border border-rose-500/20 tabular-nums shrink-0">
                    {s.daysSinceLastSubmission}d idle
                  </span>
                </Link>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 text-zinc-500 py-8">
                <CheckCircle2 className="w-6 h-6 text-emerald-500/50" />
                <span className="text-xs">Every student submitted within the past week</span>
              </div>
            )}
          </div>
        </AppleGlassCard>

        <AppleGlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <h3 className="text-base font-semibold text-white tracking-tight">
                Volume Leaders
              </h3>
              <p className="text-xs text-zinc-400">Cumulative problems solved & rated contests</p>
            </div>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>

          <div className="space-y-2">
            {((classSummary as any).studentProgress || []).slice(0, 6).map((s: any, idx: number) => (
              <Link
                key={s.studentId}
                href={`/students/${s.studentId}`}
                className="flex items-center justify-between p-3 rounded-[13px] bg-white/[0.025] border border-white/[0.06] hover:bg-white/[0.05] transition-colors tabular-nums"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-[7px] bg-white/[0.05] text-xs font-semibold text-zinc-400 flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <span className="text-xs font-medium text-zinc-100 block truncate">
                      {s.name}
                    </span>
                    <span className="text-[11px] text-zinc-500 block truncate">
                      Rating {s.rating || '—'} &middot; {s.contestCount} contests
                    </span>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-400 border border-emerald-500/20 shrink-0">
                  {s.solvedCount} solved
                </span>
              </Link>
            ))}
          </div>
        </AppleGlassCard>
      </div>

      {/* Add Student Apple Modal Sheet */}
      <AppleModalSheet
        open={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add Student to Roster"
        subtitle="Verify a Codeforces handle and enroll the student into a classroom cohort."
        maxWidth="md"
      >
        <form onSubmit={handleAddStudent} className="space-y-4 text-xs">
          {addError && (
            <div className="p-3 rounded-[12px] bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{addError}</span>
            </div>
          )}

          <div>
            <label className="block text-zinc-300 font-medium mb-1.5 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-zinc-400" /> Full Name
            </label>
            <input aria-label="Full name"
              type="text"
              required
              placeholder="e.g. Gennady Korotkevich"
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              className="w-full glass-input rounded-[12px] px-3.5 py-2.5 text-zinc-100 placeholder:text-zinc-500 text-xs"
            />
          </div>

          <div>
            <label className="block text-zinc-300 font-medium mb-1.5 flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-zinc-400" /> Codeforces Handle
            </label>
            <input aria-label="Codeforces handle"
              type="text"
              required
              placeholder="e.g. tourist"
              value={addHandle}
              onChange={(e) => setAddHandle(e.target.value)}
              className="w-full glass-input rounded-[12px] px-3.5 py-2.5 text-zinc-100 placeholder:text-zinc-500 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-zinc-300 font-medium mb-1.5 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-zinc-400" /> Classroom
            </label>
            <select aria-label="Classroom"
              value={addClassId}
              onChange={(e) => setAddClassId(e.target.value)}
              className="w-full glass-input rounded-[12px] px-3.5 py-2.5 text-zinc-100 text-xs"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id} className="bg-zinc-900">
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="px-4 py-2 rounded-[11px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addSubmitting}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-[11px] font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {addSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>{addSubmitting ? 'Validating Handle...' : 'Add & Sync Student'}</span>
            </button>
          </div>
        </form>
      </AppleModalSheet>
    </div>
  );
}
