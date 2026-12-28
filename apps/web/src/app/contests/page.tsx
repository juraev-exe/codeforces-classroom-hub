'use client';

import { useEffect, useState } from 'react';
import {
  Calendar,
  ExternalLink,
  RefreshCw,
  Bell,
  CheckCircle2,
  Trophy,
  Hourglass,
  Zap,
} from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { formatDuration } from '@/lib/cf-utils';
import { AppleGlassCard, AppleSegmentedControl } from '@/components/apple';
import type { ContestRecord } from '@cf-hub/types';

function formatSafeDate(dateStr?: string | number | null) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export default function ContestsPage() {
  const [upcoming, setUpcoming] = useState<ContestRecord[]>([]);
  const [pastContests, setPastContests] = useState<ContestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'recent'>('upcoming');
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  async function loadContests() {
    try {
      setLoading(true);
      const [upData, pastData] = await Promise.all([
        fetchApi<ContestRecord[]>('/api/contests/upcoming').catch(() => []),
        fetchApi<ContestRecord[]>('/api/contests?phase=past&limit=40').catch(() => []),
      ]);
      setUpcoming(Array.isArray(upData) ? upData : []);
      setPastContests(Array.isArray(pastData) ? pastData : []);
    } catch (err: any) {
      console.error('Error loading contests:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadContests();
  }, []);

  async function handleSyncContests() {
    try {
      setSyncing(true);
      setSyncMsg(null);
      const res = await fetchApi<{ count: number }>('/api/sync/contests', { method: 'POST' });
      await loadContests();
      setSyncMsg(`Successfully refreshed ${res.count} contests from Codeforces.`);
      setTimeout(() => setSyncMsg(null), 4000);
    } catch (err: any) {
      alert(`Sync failed: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  }

  const displayedContests = activeTab === 'upcoming' ? upcoming : pastContests;

  return (
    <div className="space-y-7">
      {/* Top Header Card */}
      <AppleGlassCard elevation="elevated" padding="lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="caption-label px-2.5 py-0.5 rounded-full text-[11px] bg-blue-500/10 text-blue-400 border border-blue-500/20">
                Official Schedule
              </span>
              <span className="text-xs text-zinc-400">
                Codeforces Calendar Telemetry
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight flex items-center gap-2.5">
              <Calendar className="w-7 h-7 text-blue-400" />
              Contest Calendar &amp; Tracker
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-xl">
              Track upcoming Div. 1, Div. 2, Div. 3, Educational and Global rounds with automated alerts for students.
            </p>
          </div>

          <button
            onClick={handleSyncContests}
            disabled={syncing}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-sm disabled:opacity-50 w-fit"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Contests'}
          </button>
        </div>
      </AppleGlassCard>

      {syncMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{syncMsg}</span>
        </div>
      )}

      {/* Apple Segmented Filter Bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <AppleSegmentedControl
          layoutId="contests-tab"
          size="md"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: 'upcoming',
              label: 'Upcoming Rounds',
              badge: upcoming.length,
              icon: <Calendar className="w-3.5 h-3.5 text-blue-400" />,
            },
            {
              value: 'recent',
              label: 'Past Contest History',
              badge: pastContests.length,
              icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />,
            },
          ]}
        />
      </div>

      {/* Contest Cards Grid */}
      {loading ? (
        <div className="p-16 text-center text-zinc-400 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400" />
          <p className="text-xs font-medium">Fetching official contest schedule...</p>
        </div>
      ) : displayedContests.length === 0 ? (
        <AppleGlassCard padding="lg" className="py-16 text-center text-zinc-400 space-y-2">
          <Calendar className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-300">No contests found for this view.</p>
          <p className="text-xs text-zinc-500">Click &quot;Sync Contests&quot; above to refresh from Codeforces API.</p>
        </AppleGlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {displayedContests.map((c) => {
            const isUpcoming = c.phase === 'BEFORE';
            const isLive = c.phase === 'CODING';

            return (
              <AppleGlassCard
                key={c.id}
                elevation="flat"
                padding="md"
                className="flex flex-col justify-between space-y-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`text-xs font-medium px-2.5 py-0.5 rounded-md border ${
                        isLive
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30 flex items-center gap-1.5'
                          : isUpcoming
                          ? 'bg-blue-500/15 text-blue-300 border-blue-500/30 flex items-center gap-1'
                          : 'bg-white/[0.04] text-zinc-400 border-white/[0.06] flex items-center gap-1'
                      }`}
                    >
                      {isLive && <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />}
                      {isUpcoming && <Zap className="w-3 h-3 text-blue-400" strokeWidth={1.5} />}
                      {!isLive && !isUpcoming && <CheckCircle2 className="w-3 h-3 text-zinc-500" strokeWidth={1.5} />}
                      <span>{isLive ? 'Live now' : isUpcoming ? 'Upcoming' : 'Finished'}</span>
                    </span>

                    <span className="text-[11px] text-zinc-400 tabular-nums flex items-center gap-1 font-medium">
                      <Trophy className="w-3 h-3 text-zinc-500" />
                      Round #{c.codeforcesContestId || c.id}
                      {typeof c.participatingStudentsCount === 'number' && c.participatingStudentsCount > 0 && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-white/[0.05] text-zinc-300">
                          {c.participatingStudentsCount} entered
                        </span>
                      )}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-white mt-3 leading-snug tracking-tight">
                    {c.name}
                  </h3>

                  <div className="space-y-2 mt-4 text-xs text-zinc-400 tabular-nums">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>{formatSafeDate(c.startTime)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Hourglass className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <span>Duration: {formatDuration(c.durationSeconds)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-3">
                  <a
                    href={
                      isUpcoming
                        ? `https://codeforces.com/contestRegistration/${c.codeforcesContestId || c.id}`
                        : `https://codeforces.com/contest/${c.codeforcesContestId || c.id}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 font-semibold transition"
                  >
                    <span>{isUpcoming ? 'Register on Codeforces' : 'View Problems & Standings'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  {isUpcoming && (
                    <span className="text-[11px] text-zinc-400 flex items-center gap-1 font-medium">
                      <Bell className="w-3 h-3 text-amber-400" /> Telegram alert enabled
                    </span>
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
