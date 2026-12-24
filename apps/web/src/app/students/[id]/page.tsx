'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  RefreshCw,
  Trophy,
  Code2,
  ExternalLink,
  Award,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Tag,
  CheckCircle2,
  Printer,
  BrainCircuit,
  Target,
  Flame,
  Send,
  Activity,
  Clock,
  Timer,
  AlertTriangle,
  ArrowUpRight,
  Compass,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
} from 'recharts';
import { fetchApi, getAuthHeaders } from '@/lib/api';
import {
  getRankColor,
  getRankBadgeClass,
  getVerdictBadge,
  getDifficultyBadgeClass,
} from '@/lib/cf-utils';
import {
  AppleGlassCard,
  AppleMetricTile,
  AppleTable,
  AppleTableHeader,
  AppleTableBody,
  AppleTableRow,
} from '@/components/apple';
import type {
  StudentDetailResponse,
  AICoachStudentDiagnostic,
  AICoachProblemRecommendation,
} from '@cf-hub/types';

const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40' width='40' height='40'><rect width='40' height='40' rx='12' fill='%231e293b'/><circle cx='20' cy='15' r='6' fill='%2364748b'/><path d='M10 32c0-5 4.5-8 10-8s10 3 10 8' fill='%2364748b'/></svg>";

const APPLE_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'rgba(16, 20, 30, 0.92)',
  backdropFilter: 'blur(20px)',
  WebkitBackdropFilter: 'blur(20px)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  borderRadius: '14px',
  boxShadow: '0 8px 28px rgba(0, 0, 0, 0.45)',
  fontVariantNumeric: 'tabular-nums',
};

function getTrendBadge(trend?: AICoachStudentDiagnostic['performanceTrend']) {
  switch (trend) {
    case 'improving':
      return {
        label: 'Improving Trajectory',
        icon: TrendingUp,
        className: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25',
      };
    case 'declining':
      return {
        label: 'Needs Momentum Reset',
        icon: TrendingDown,
        className: 'bg-rose-500/12 text-rose-300 border-rose-500/25',
      };
    case 'unrated_active':
      return {
        label: 'Unrated · Active Solver',
        icon: Code2,
        className: 'bg-cyan-500/12 text-cyan-300 border-cyan-500/25',
      };
    case 'inactive':
      return {
        label: 'Inactive Recent Window',
        icon: Clock,
        className: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
      };
    case 'stable':
    default:
      return {
        label: 'Steady Progression',
        icon: Activity,
        className: 'bg-blue-500/12 text-blue-300 border-blue-500/25',
      };
  }
}

function getTierMeta(tier: AICoachProblemRecommendation['difficultyTier']) {
  switch (tier) {
    case 'warmup':
      return {
        label: 'Warmup · Confidence',
        accent: 'border-emerald-500/25 bg-emerald-500/[0.04]',
        pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
      };
    case 'stretch':
      return {
        label: 'Stretch · Growth Ceiling',
        accent: 'border-purple-500/25 bg-purple-500/[0.04]',
        pill: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
      };
    case 'target':
    default:
      return {
        label: 'Target · Optimal ZPD',
        accent: 'border-blue-500/25 bg-blue-500/[0.05]',
        pill: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
      };
  }
}

export default function StudentDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const shouldReduceMotion = useReducedMotion();

  const [data, setData] = useState<StudentDetailResponse | null>(null);
  const [diagnostic, setDiagnostic] = useState<AICoachStudentDiagnostic | null>(null);
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  // Interactive AI Coach Q&A state
  const [coachQuestion, setCoachQuestion] = useState('');
  const [askingCoach, setAskingCoach] = useState(false);
  const [coachAnswer, setCoachAnswer] = useState<string | null>(null);
  const [lastAskedPrompt, setLastAskedPrompt] = useState<string | null>(null);
  const [coachError, setCoachError] = useState<string | null>(null);

  async function loadStudent() {
    try {
      setLoading(true);
      setError(null);
      const [res, settingsData] = await Promise.all([
        fetchApi<StudentDetailResponse>(`/api/students/${id}`),
        fetch('/api/settings', { headers: getAuthHeaders() })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setData(res);
      if (settingsData?.settings) {
        setSettings(settingsData.settings);
      }

      if (res.aiDiagnostic) {
        setDiagnostic(res.aiDiagnostic);
      } else {
        // Defensive fallback if endpoint returned student without embedded diagnostic
        fetch(`/api/ai/coach?studentId=${encodeURIComponent(id)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((coachJson) => {
            if (coachJson?.diagnostic) {
              setDiagnostic(coachJson.diagnostic);
            }
          })
          .catch(() => {});
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load student details');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) loadStudent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleSync() {
    try {
      setSyncing(true);
      setSyncMsg(null);
      await fetchApi(`/api/students/${id}/sync`, { method: 'POST' });
      await loadStudent();
      setSyncMsg('Codeforces profile, submissions, and AI diagnostics synchronized.');
      setTimeout(() => setSyncMsg(null), 4000);
    } catch (err: any) {
      alert(`Sync failed: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  }

  async function submitCoachQuestion(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || !data?.student || askingCoach) return;

    try {
      setAskingCoach(true);
      setCoachError(null);
      setLastAskedPrompt(trimmed);

      const response = await fetch('/api/ai/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: data.student.id,
          question: trimmed,
          useLLM: true,
        }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error || 'Unable to reach AI Coach right now.');
      }

      if (payload.diagnostic) {
        setDiagnostic(payload.diagnostic);
      }
      setCoachAnswer(payload.answer || payload.diagnostic?.coachingFeedback || null);
      setCoachQuestion('');
    } catch (err: any) {
      setCoachError(err.message || 'Failed to get AI Coach response.');
    } finally {
      setAskingCoach(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-zinc-400">
        <AppleGlassCard padding="sm" className="w-12 h-12 flex items-center justify-center rounded-2xl">
          <RefreshCw className="w-5 h-5 animate-spin text-blue-400" />
        </AppleGlassCard>
        <p className="text-xs font-medium">Loading student telemetry & AI Coach...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <AppleGlassCard padding="lg" className="max-w-md mx-auto my-16 text-center space-y-4 border-rose-500/20">
        <div className="w-10 h-10 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mx-auto text-rose-400">
          <AlertCircle className="w-5 h-5" />
        </div>
        <p className="text-rose-300 text-sm">{error || 'Student not found.'}</p>
        <Link
          href="/students"
          className="inline-flex items-center gap-1.5 px-4 py-2 glass-pill text-white rounded-[11px] text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Students Roster</span>
        </Link>
      </AppleGlassCard>
    );
  }

  const {
    student,
    stats,
    ratingHistory = [],
    recentSubmissions = [],
    tagDistribution = [],
    difficultyDistribution = [],
  } = data;

  const activeDiagnostic: AICoachStudentDiagnostic = diagnostic ||
    data.aiDiagnostic || {
      studentId: student.id,
      handle: student.codeforcesHandle,
      name: student.name,
      currentRating: stats?.rating || 0,
      performanceTrend: (stats?.rating || 0) > 0 ? 'stable' : recentSubmissions.length > 0 ? 'unrated_active' : 'inactive',
      accuracyRate:
        recentSubmissions.length > 0
          ? Math.round(
              (recentSubmissions.filter((s) => s.verdict === 'OK').length /
                recentSubmissions.length) *
                100
            )
          : 0,
      weaknesses: [],
      strengths: tagDistribution.slice(0, 3).map((t) => t.tag),
      recommendations: [],
      coachingFeedback:
        recentSubmissions.length > 0
          ? `Consistent practice on @${student.codeforcesHandle} will sharpen contest speed and topic depth. Sync profile to refresh personalized recommendations.`
          : `No submissions recorded yet for @${student.codeforcesHandle}. Sync the Codeforces profile to generate Bayesian topic diagnostics and ZPD recommendations.`,
      generatedAt: new Date().toISOString(),
    };

  const momentum = activeDiagnostic.momentum;
  const trendBadge = getTrendBadge(activeDiagnostic.performanceTrend);
  const TrendIcon = trendBadge.icon;

  const chartData = ratingHistory.map((r) => ({
    contest: r.contestName.length > 22 ? r.contestName.substring(0, 20) + '…' : r.contestName,
    rating: r.newRating,
    change: r.newRating - r.oldRating,
  }));

  const quickPrompts = [
    `What should @${student.codeforcesHandle} focus on this week?`,
    `Analyze @${student.codeforcesHandle}'s main error bottlenecks`,
    `Build a 7-day contest prep plan for @${student.codeforcesHandle}`,
  ];

  // Order recommendations Warmup -> Target -> Stretch
  const tierOrder: Record<string, number> = { warmup: 0, target: 1, stretch: 2 };
  const orderedRecommendations = (activeDiagnostic.recommendations || [])
    .slice()
    .sort((a, b) => (tierOrder[a.difficultyTier] ?? 1) - (tierOrder[b.difficultyTier] ?? 1));

  return (
    <>
      <div className="space-y-6 print:hidden pb-12">
        {/* Top Wayfinding Bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Link
            href="/students"
            className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white glass-pill px-3 py-1.5 rounded-[11px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Students Roster</span>
          </Link>

          {syncMsg && (
            <div className="inline-flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{syncMsg}</span>
            </div>
          )}
        </div>

        {/* Profile Hero Card */}
        <AppleGlassCard elevation="elevated" padding="lg">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-5 min-w-0">
              <img
                src={
                  stats?.avatar
                    ? stats.avatar.startsWith('//')
                      ? `https:${stats.avatar}`
                      : stats.avatar
                    : DEFAULT_AVATAR
                }
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLImageElement).onerror = null;
                  (e.target as HTMLImageElement).src = DEFAULT_AVATAR;
                }}
                alt={student.codeforcesHandle}
                className="w-18 h-18 sm:w-20 sm:h-20 rounded-[18px] border border-white/15 object-cover bg-black/50 shrink-0"
              />

              <div className="min-w-0 space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight truncate">
                    {student.name}
                  </h1>
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full border uppercase font-semibold tracking-wide ${getRankBadgeClass(
                      stats?.rank
                    )}`}
                  >
                    {stats?.rank || 'unrated'}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap text-xs text-zinc-400 tabular-nums">
                  <a
                    href={`https://codeforces.com/profile/${student.codeforcesHandle}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`font-mono font-medium hover:underline inline-flex items-center gap-1 ${getRankColor(
                      stats?.rank
                    )}`}
                  >
                    @{student.codeforcesHandle}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <span className="text-zinc-600">&middot;</span>
                  <span>{student.className || 'General Cohort'}</span>
                  {student.age && (
                    <>
                      <span className="text-zinc-600">&middot;</span>
                      <span>{student.age} years old</span>
                    </>
                  )}
                  {student.group && (
                    <>
                      <span className="text-zinc-600">&middot;</span>
                      <span>{student.group}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 glass-pill text-zinc-200 hover:text-white rounded-[12px] text-xs font-medium"
              >
                <Printer className="w-3.5 h-3.5 text-zinc-400" />
                <span>Print Report Card</span>
              </button>

              <button
                type="button"
                onClick={handleSync}
                disabled={syncing}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-[12px] text-xs font-semibold shadow-sm shadow-blue-950/40 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Syncing...' : 'Sync CF Profile'}</span>
              </button>
            </div>
          </div>
        </AppleGlassCard>

        {/* 4 Core KPI Metric Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AppleMetricTile
            label="Current Rating"
            value={
              <span className={getRankColor(stats?.rank)}>{stats?.rating || 'Unrated'}</span>
            }
            icon={<TrendingUp className="w-4 h-4" />}
            accentColor="blue"
            trend={
              momentum && momentum.ratingDeltaLast5 !== 0
                ? {
                    value:
                      momentum.ratingDeltaLast5 > 0
                        ? `+${momentum.ratingDeltaLast5}`
                        : `${momentum.ratingDeltaLast5}`,
                    direction: momentum.ratingDeltaLast5 > 0 ? 'up' : 'down',
                  }
                : undefined
            }
            sublabel={
              stats?.rank ? `Official rank: ${stats.rank}` : 'Complete a rated round to calibrate'
            }
          />

          <AppleMetricTile
            label="Peak Rating"
            value={
              <span className={getRankColor(stats?.maxRank)}>{stats?.maxRating || '—'}</span>
            }
            icon={<Award className="w-4 h-4" />}
            accentColor="purple"
            sublabel={stats?.maxRank ? `All-time peak: ${stats.maxRank}` : 'Historical ceiling'}
          />

          <AppleMetricTile
            label="Problems Solved"
            value={stats?.solvedCount || 0}
            icon={<Code2 className="w-4 h-4" />}
            accentColor="emerald"
            sublabel={
              momentum
                ? `${momentum.solved7d} in 7d · ${momentum.solved30d} in 30d`
                : 'Accepted unique problems'
            }
          />

          <AppleMetricTile
            label="Rated Contests"
            value={stats?.contestCount || 0}
            icon={<Trophy className="w-4 h-4" />}
            accentColor="amber"
            sublabel={`${activeDiagnostic.accuracyRate}% recent submission accuracy`}
          />
        </div>

        {/* ===================================================================== */}
        {/* M2 INTERACTIVE AI COACH DIAGNOSTIC & ZPD PRACTICE CARD                */}
        {/* ===================================================================== */}
        <AppleGlassCard elevation="elevated" padding="lg" className="space-y-6">
          {/* Card Header + Performance Trend & Error Mode Badges */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/[0.07]">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-[13px] bg-blue-500/12 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
                <BrainCircuit className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-lg font-semibold text-white tracking-tight">
                    AI Coach Diagnostic & ZPD Practice Plan
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${trendBadge.className}`}
                  >
                    <TrendIcon className="w-3 h-3" />
                    <span>{trendBadge.label}</span>
                  </span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Bayesian difficulty-adjusted skill estimation and Zone of Proximal Development problem targeting for{' '}
                  <span className="font-mono text-zinc-200">@{student.codeforcesHandle}</span>.
                </p>
              </div>
            </div>

            {/* Error Mode Badge if TLE-heavy or WA-early */}
            {momentum &&
              (momentum.primaryErrorMode === 'tle_heavy' ||
                momentum.primaryErrorMode === 'wa_early') && (
                <div
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[12px] border text-xs font-medium tabular-nums shrink-0 ${
                    momentum.primaryErrorMode === 'tle_heavy'
                      ? 'bg-amber-500/10 border-amber-500/25 text-amber-300'
                      : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                  }`}
                >
                  {momentum.primaryErrorMode === 'tle_heavy' ? (
                    <>
                      <Timer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>
                        TLE-Heavy Bottleneck ({Math.round(momentum.tleRate * 100)}% TLE)
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>
                        Early WA Pattern ({Math.round(momentum.waRate * 100)}% WA)
                      </span>
                    </>
                  )}
                </div>
              )}
          </div>

          {/* Momentum Telemetry Strip */}
          {momentum && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              <div className="p-3.5 rounded-[14px] bg-white/[0.025] border border-white/[0.06]">
                <span className="caption-label text-[10px] text-zinc-500 block">
                  Solve Velocity (7d / 14d / 30d)
                </span>
                <div className="text-base font-semibold text-white mt-1">
                  {momentum.solved7d}{' '}
                  <span className="text-zinc-500 font-normal">/</span> {momentum.solved14d}{' '}
                  <span className="text-zinc-500 font-normal">/</span> {momentum.solved30d}
                </div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-white/[0.025] border border-white/[0.06]">
                <span className="caption-label text-[10px] text-zinc-500 block">
                  Last 5 Contests Delta
                </span>
                <div
                  className={`text-base font-semibold mt-1 ${
                    momentum.ratingDeltaLast5 > 0
                      ? 'text-emerald-400'
                      : momentum.ratingDeltaLast5 < 0
                      ? 'text-rose-400'
                      : 'text-zinc-200'
                  }`}
                >
                  {momentum.ratingDeltaLast5 > 0
                    ? `+${momentum.ratingDeltaLast5}`
                    : momentum.ratingDeltaLast5}{' '}
                  <span className="text-xs text-zinc-500 font-normal">
                    ({momentum.ratingSlopePerContest >= 0 ? '+' : ''}
                    {Math.round(momentum.ratingSlopePerContest)}/round)
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-white/[0.025] border border-white/[0.06]">
                <span className="caption-label text-[10px] text-zinc-500 block">
                  Submission Accuracy
                </span>
                <div className="text-base font-semibold text-white mt-1">
                  {activeDiagnostic.accuracyRate}%
                </div>
              </div>

              <div className="p-3.5 rounded-[14px] bg-white/[0.025] border border-white/[0.06]">
                <span className="caption-label text-[10px] text-zinc-500 block">
                  WA / TLE Split
                </span>
                <div className="text-base font-semibold text-zinc-200 mt-1">
                  {Math.round(momentum.waRate * 100)}% WA{' '}
                  <span className="text-zinc-500 font-normal">&middot;</span>{' '}
                  {Math.round(momentum.tleRate * 100)}% TLE
                </div>
              </div>
            </div>
          )}

          {/* Coaching Synthesis + Weaknesses & Strengths Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Coaching Summary + Strengths */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-4 p-4 sm:p-5 rounded-[16px] bg-white/[0.025] border border-white/[0.07]">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-blue-400" />
                  <span className="caption-label text-[10px] text-zinc-400">
                    Instructor Synthesis
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] text-zinc-200 leading-relaxed max-w-prose">
                  {activeDiagnostic.coachingFeedback}
                </p>
              </div>

              <div className="space-y-2 pt-3 border-t border-white/[0.06]">
                <span className="caption-label text-[10px] text-zinc-400 block">
                  Verified Topic Strengths
                </span>
                {activeDiagnostic.strengths && activeDiagnostic.strengths.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activeDiagnostic.strengths.map((topic) => (
                      <span
                        key={topic}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 font-medium"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        <span>{topic}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">
                    Solve additional tagged problems to unlock verified topic strengths.
                  </p>
                )}
              </div>
            </div>

            {/* Right: Bayesian Difficulty-Adjusted Weaknesses */}
            <div className="lg:col-span-7 p-4 sm:p-5 rounded-[16px] bg-white/[0.025] border border-white/[0.07] space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-rose-400" />
                  <span className="caption-label text-[10px] text-zinc-400">
                    Bayesian Difficulty-Adjusted Weaknesses
                  </span>
                </div>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  {activeDiagnostic.weaknesses.length} priority areas
                </span>
              </div>

              {activeDiagnostic.weaknesses.length > 0 ? (
                <div className="space-y-3">
                  {activeDiagnostic.weaknesses.slice(0, 4).map((w) => {
                    const pct = Math.max(0, Math.min(100, Math.round(w.successRate)));
                    const severityStyle =
                      w.severity === 'critical'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        : w.severity === 'moderate'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : 'bg-white/[0.06] text-zinc-300 border-white/[0.12]';
                    const barColor =
                      w.severity === 'critical'
                        ? 'bg-rose-500'
                        : w.severity === 'moderate'
                        ? 'bg-amber-500'
                        : 'bg-blue-500';

                    return (
                      <div key={w.topic} className="space-y-1.5 tabular-nums">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-zinc-100 capitalize truncate">
                              {w.topic}
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full border uppercase font-semibold tracking-wide shrink-0 ${severityStyle}`}
                            >
                              {w.severity}
                            </span>
                          </div>
                          <span className="text-zinc-400 text-[11px] shrink-0">
                            {w.solvedCount}/{w.totalAttempts} AC ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${Math.max(6, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-zinc-500">
                  No significant topic bottlenecks detected across recent submissions.
                </div>
              )}
            </div>
          </div>

          {/* 3-Tier ZPD Practice Recommendations */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-white tracking-tight">
                  3-Tier ZPD Practice Recommendations
                </h3>
              </div>
              <span className="text-[11px] text-zinc-500">
                Calibrated to current rating & weakness profile
              </span>
            </div>

            {orderedRecommendations.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {orderedRecommendations.map((rec) => {
                  const meta = getTierMeta(rec.difficultyTier);
                  return (
                    <a
                      key={rec.problemId}
                      href={rec.url}
                      target="_blank"
                      rel="noreferrer"
                      className={`group p-4 rounded-[16px] border ${meta.accent} hover:border-white/20 flex flex-col justify-between gap-3 button-interactive`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold uppercase tracking-wide ${meta.pill}`}
                          >
                            {meta.label}
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-[7px] border tabular-nums ${getDifficultyBadgeClass(
                              rec.rating
                            )}`}
                          >
                            {rec.rating}
                          </span>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono text-zinc-400">
                              {rec.problemId}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-white transition-colors" />
                          </div>
                          <h4 className="text-sm font-semibold text-white group-hover:text-blue-300 transition-colors mt-0.5 leading-snug">
                            {rec.name}
                          </h4>
                        </div>

                        {rec.tags && rec.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {rec.tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="text-[10px] px-1.5 py-0.5 rounded-[6px] bg-white/[0.05] border border-white/[0.07] text-zinc-300"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <p className="text-[11px] text-zinc-400 leading-relaxed pt-2.5 border-t border-white/[0.06]">
                        {rec.reason}
                      </p>
                    </a>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 rounded-[16px] bg-white/[0.02] border border-white/[0.06] text-center text-xs text-zinc-500">
                Sync Codeforces submissions to generate personalized Warmup, Target, and Stretch problems.
              </div>
            )}
          </div>

          {/* Interactive Ask AI Coach Bar + Quick-Prompt Chips */}
          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="caption-label text-[10px] text-zinc-400 mr-1">
                Quick Prompts
              </span>
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={askingCoach}
                  onClick={() => submitCoachQuestion(prompt)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-300 hover:text-white disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitCoachQuestion(coachQuestion);
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
            >
              <input
                type="text"
                value={coachQuestion}
                onChange={(e) => setCoachQuestion(e.target.value)}
                disabled={askingCoach}
                placeholder={`Ask AI Coach about @${student.codeforcesHandle}...`}
                className="flex-1 glass-input rounded-[12px] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={askingCoach || !coachQuestion.trim()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-[12px] text-xs font-semibold disabled:opacity-50 shrink-0"
              >
                {askingCoach ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Analyzing Telemetry...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Ask AI Coach</span>
                  </>
                )}
              </button>
            </form>

            {coachError && (
              <div className="p-3 rounded-[12px] bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{coachError}</span>
              </div>
            )}

            <AnimatePresence initial={false}>
              {coachAnswer && (
                <motion.div
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                  className="p-4 rounded-[15px] bg-blue-500/[0.07] border border-blue-500/25 space-y-2"
                >
                  {lastAskedPrompt && (
                    <div className="text-[11px] text-blue-300 font-medium">
                      Q: &ldquo;{lastAskedPrompt}&rdquo;
                    </div>
                  )}
                  <p className="text-xs sm:text-[13px] text-zinc-100 leading-relaxed whitespace-pre-line max-w-prose">
                    {coachAnswer}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </AppleGlassCard>

        {/* Rating Trajectory Chart */}
        <AppleGlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-white tracking-tight">
                Rating Trajectory
              </h2>
              <p className="text-xs text-zinc-400">
                Official Codeforces rating progression across contest rounds
              </p>
            </div>
            <span className="text-xs text-zinc-400 tabular-nums">
              {ratingHistory.length} rated contests
            </span>
          </div>

          <div className="h-64 w-full pt-2">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis
                    dataKey="contest"
                    stroke="#71717a"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#71717a"
                    fontSize={11}
                    domain={['dataMin - 80', 'dataMax + 80']}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={APPLE_TOOLTIP_STYLE}
                    labelStyle={{ color: '#F5F5F7', fontSize: '12px', fontWeight: 600 }}
                    itemStyle={{ color: '#60a5fa', fontSize: '12px' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="rating"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    dot={{ fill: '#3b82f6', r: 3.5, strokeWidth: 0 }}
                    activeDot={{ r: 6, stroke: '#93c5fd', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                No rated contest history recorded yet for @{student.codeforcesHandle}.
              </div>
            )}
          </div>
        </AppleGlassCard>

        {/* Difficulty Distribution & Top Solved Topics */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <AppleGlassCard className="space-y-4">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-white tracking-tight">
                Difficulty Distribution
              </h2>
              <p className="text-xs text-zinc-400">Accepted problems grouped by rating bracket</p>
            </div>

            <div className="h-56 w-full pt-2">
              {difficultyDistribution.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={difficultyDistribution}>
                    <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                    <XAxis
                      dataKey="range"
                      stroke="#71717a"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                      contentStyle={APPLE_TOOLTIP_STYLE}
                      labelStyle={{ color: '#F5F5F7', fontSize: '12px', fontWeight: 600 }}
                      itemStyle={{ color: '#a78bfa', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                  No rated problem solves available.
                </div>
              )}
            </div>
          </AppleGlassCard>

          <AppleGlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-white tracking-tight">
                  Top Solved Topics
                </h2>
                <p className="text-xs text-zinc-400">Algorithmic breadth across accepted problems</p>
              </div>
              <Tag className="w-4 h-4 text-emerald-400" />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {tagDistribution.map((t) => (
                <span
                  key={t.tag}
                  className="px-3 py-1.5 rounded-[11px] bg-white/[0.035] border border-white/[0.08] text-xs text-zinc-200 inline-flex items-center gap-2 tabular-nums"
                >
                  <span>{t.tag}</span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded-[6px] bg-blue-500/15 text-blue-300 font-semibold">
                    {t.count}
                  </span>
                </span>
              ))}
              {tagDistribution.length === 0 && (
                <p className="text-xs text-zinc-500 py-8">No topic tags recorded yet.</p>
              )}
            </div>
          </AppleGlassCard>
        </div>

        {/* Recent Submissions Telemetry */}
        <AppleGlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-white tracking-tight">
                Recent Submissions
              </h2>
              <p className="text-xs text-zinc-400">Latest 25 Codeforces judge evaluations</p>
            </div>
            <span className="text-xs text-zinc-500 tabular-nums">
              {recentSubmissions.length} total cached
            </span>
          </div>

          <AppleTable
            isEmpty={recentSubmissions.length === 0}
            emptyState={
              <p className="text-xs text-zinc-500">
                No submissions synchronized yet. Click &ldquo;Sync CF Profile&rdquo; above.
              </p>
            }
          >
            <AppleTableHeader>
              <tr>
                <th className="py-3 px-4">Problem</th>
                <th className="py-3 px-4">Verdict</th>
                <th className="py-3 px-4 text-right">Difficulty</th>
                <th className="py-3 px-4">Language</th>
                <th className="py-3 px-4 text-right">Submitted</th>
              </tr>
            </AppleTableHeader>
            <AppleTableBody>
              {recentSubmissions.slice(0, 25).map((sub) => {
                const verdict = getVerdictBadge(sub.verdict);
                const problemCode = `${sub.contestId || ''}${sub.problemIndex}`;
                return (
                  <AppleTableRow key={sub.id}>
                    <td className="py-3.5 px-4">
                      <a
                        href={
                          sub.contestId
                            ? `https://codeforces.com/contest/${sub.contestId}/problem/${sub.problemIndex}`
                            : `https://codeforces.com/problemset/problem/${sub.contestId}/${sub.problemIndex}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-zinc-100 hover:text-blue-400 transition-colors inline-flex items-center gap-2 text-xs"
                      >
                        <span className="px-1.5 py-0.5 rounded-[6px] bg-white/[0.06] border border-white/10 text-[10px] font-mono text-zinc-300">
                          {problemCode}
                        </span>
                        <span>{sub.problemName}</span>
                        <ExternalLink className="w-3 h-3 text-zinc-500 shrink-0" />
                      </a>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`text-[11px] px-2.5 py-0.5 rounded-full border ${verdict.className}`}
                      >
                        {verdict.label}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right tabular-nums">
                      {sub.problemRating ? (
                        <span
                          className={`text-xs px-2 py-0.5 rounded-[7px] border ${getDifficultyBadgeClass(
                            sub.problemRating
                          )}`}
                        >
                          {sub.problemRating}
                        </span>
                      ) : (
                        <span className="text-zinc-600 text-xs">—</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-xs text-zinc-400">{sub.language}</td>

                    <td className="py-3.5 px-4 text-right text-xs text-zinc-500 tabular-nums">
                      {new Date(sub.submittedAt).toLocaleDateString()}
                    </td>
                  </AppleTableRow>
                );
              })}
            </AppleTableBody>
          </AppleTable>
        </AppleGlassCard>
      </div>

      {/* ========================================================================= */}
      {/* OFFICIAL PRINTABLE ACADEMIC REPORT CARD (VISIBLE ONLY IN PRINT / PDF)    */}
      {/* ========================================================================= */}
      <div className="hidden print:block text-black bg-white p-8 max-w-4xl mx-auto font-sans leading-normal">
        {/* Letterhead Header */}
        <div className="border-b-2 border-black pb-4 mb-6 flex justify-between items-start">
          <div>
            <div className="text-[10px] uppercase tracking-widest font-bold text-gray-500">
              Official Certification & Audit
            </div>
            <h1 className="text-2xl font-black tracking-tight text-black uppercase">
              {settings?.academyName || 'Codeforces Classroom Hub'}
            </h1>
            <p className="text-xs font-semibold text-gray-700">
              {settings?.academyTagline ||
                'Algorithms & Competitive Programming Academic Batch 2026'}
            </p>
            <p className="text-[11px] text-gray-500">
              Mentored by {settings?.teacherName || 'Lead Coach Abubakr Juraev'} (@
              {settings?.teacherHandle || 'AbubakrJ'})
            </p>
          </div>
          <div className="text-right text-xs text-gray-600 tabular-nums">
            <p className="font-bold text-black uppercase">Official Student Report</p>
            <p>
              Date:{' '}
              {new Date().toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </p>
            <p className="font-mono text-[10px] text-gray-500">
              ID: CF-HUB-{student.id.slice(0, 8).toUpperCase()}
            </p>
          </div>
        </div>

        {/* Student Demographics Box */}
        <div className="border border-gray-300 rounded-lg p-4 mb-6 bg-gray-50/50 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-gray-500 block uppercase text-[10px] font-semibold">
              Student Name
            </span>
            <span className="font-bold text-sm text-black">{student.name}</span>
          </div>
          <div>
            <span className="text-gray-500 block uppercase text-[10px] font-semibold">
              Codeforces Handle
            </span>
            <span className="font-mono font-bold text-sm text-black">
              @{student.codeforcesHandle}
            </span>
          </div>
          <div>
            <span className="text-gray-500 block uppercase text-[10px] font-semibold">
              Class Cohort / Age
            </span>
            <span className="font-semibold text-black tabular-nums">
              {student.className || 'Algorithms 2026'} {student.age ? `(${student.age} yo)` : ''}
            </span>
          </div>
          <div>
            <span className="text-gray-500 block uppercase text-[10px] font-semibold">
              Current Rank
            </span>
            <span className="font-bold uppercase text-black">{stats?.rank || 'Unrated'}</span>
          </div>
        </div>

        {/* Core CP Metrics Table */}
        <div className="mb-6">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600 mb-2 border-b border-gray-200 pb-1">
            Competitive Programming Telemetry
          </h2>
          <table className="w-full text-xs text-left border-collapse border border-gray-300 tabular-nums">
            <thead>
              <tr className="bg-gray-100 text-gray-700">
                <th className="border border-gray-300 p-2 font-bold">Metric</th>
                <th className="border border-gray-300 p-2 font-bold">Recorded Value</th>
                <th className="border border-gray-300 p-2 font-bold">Olympiad Benchmark</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-gray-300 p-2 font-medium">Live Codeforces Rating</td>
                <td className="border border-gray-300 p-2 font-bold">
                  {stats?.rating || 'Unrated'}
                </td>
                <td className="border border-gray-300 p-2 text-gray-600">
                  Div. 2/3 Benchmark standard
                </td>
              </tr>
              <tr className="bg-gray-50/50">
                <td className="border border-gray-300 p-2 font-medium">Peak Historic Rating</td>
                <td className="border border-gray-300 p-2 font-bold">
                  {stats?.maxRating || 'N/A'}
                </td>
                <td className="border border-gray-300 p-2 text-gray-600">
                  All-time Codeforces maximum
                </td>
              </tr>
              <tr>
                <td className="border border-gray-300 p-2 font-medium">Total Solved Problems</td>
                <td className="border border-gray-300 p-2 font-bold">{stats?.solvedCount || 0}</td>
                <td className="border border-gray-300 p-2 text-gray-600">
                  Unique accepted solutions verified
                </td>
              </tr>
              <tr className="bg-gray-50/50">
                <td className="border border-gray-300 p-2 font-medium">
                  Official Contests Attended
                </td>
                <td className="border border-gray-300 p-2 font-bold">
                  {stats?.contestCount || 0}
                </td>
                <td className="border border-gray-300 p-2 text-gray-600">
                  Rated competition rounds
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Topic Mastery Distribution */}
        {tagDistribution && tagDistribution.length > 0 && (
          <div className="mb-6">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600 mb-2 border-b border-gray-200 pb-1">
              Topic Mastery & Solve Breakdown
            </h2>
            <div className="grid grid-cols-4 gap-2 text-[11px] tabular-nums">
              {tagDistribution.slice(0, 8).map((t) => (
                <div key={t.tag} className="border border-gray-200 p-2 rounded bg-gray-50">
                  <div className="font-semibold text-gray-700 capitalize">{t.tag}</div>
                  <div className="font-bold text-black">{t.count} solved</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Verified Submissions */}
        <div className="mb-8">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600 mb-2 border-b border-gray-200 pb-1">
            Recent Verified Codeforces Submissions
          </h2>
          <table className="w-full text-[11px] text-left border-collapse border border-gray-300 tabular-nums">
            <thead>
              <tr className="bg-gray-100 text-gray-700">
                <th className="border border-gray-300 p-1.5 font-bold">Problem</th>
                <th className="border border-gray-300 p-1.5 font-bold">Difficulty</th>
                <th className="border border-gray-300 p-1.5 font-bold">Verdict</th>
                <th className="border border-gray-300 p-1.5 font-bold">Date</th>
              </tr>
            </thead>
            <tbody>
              {recentSubmissions.slice(0, 6).map((sub) => (
                <tr key={sub.id}>
                  <td className="border border-gray-300 p-1.5 font-medium">
                    <span className="font-mono">
                      {sub.contestId}
                      {sub.problemIndex}
                    </span>{' '}
                    — {sub.problemName}
                  </td>
                  <td className="border border-gray-300 p-1.5">
                    {sub.problemRating ? `${sub.problemRating}` : '—'}
                  </td>
                  <td className="border border-gray-300 p-1.5 font-bold text-green-700">
                    {sub.verdict === 'OK' ? 'Accepted (OK)' : sub.verdict}
                  </td>
                  <td className="border border-gray-300 p-1.5 text-gray-600">
                    {new Date(sub.submittedAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Sign-off & Coach Endorsement */}
        <div className="border-t-2 border-black pt-4 flex justify-between items-end text-xs">
          <div>
            <p className="font-bold text-black uppercase">
              {settings?.teacherName || 'ABUBAKR JURAEV'}
            </p>
            <p className="text-gray-600">
              {settings?.reportCardIssuer ||
                settings?.teacherTitle ||
                'Lead Algorithms & CP Coach'}
            </p>
            <p className="text-gray-500 font-mono text-[10px]">
              Codeforces: @{settings?.teacherHandle || 'AbubakrJ'}{' '}
              {settings?.acmpId ? `| ACMP.ru: #${settings.acmpId}` : ''}
            </p>
          </div>
          {settings?.reportCardShowSignature !== false && (
            <div className="text-right space-y-1">
              <div className="w-48 border-b border-black mb-1" />
              <p className="text-[10px] text-gray-500">Instructor Endorsement Signature</p>
              <p className="text-[9px] text-gray-400 font-semibold">
                {settings?.reportCardAccreditation || 'Classroom Hub Verified Authenticity'}
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
