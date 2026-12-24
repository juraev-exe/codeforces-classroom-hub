'use client';

import { useState, useEffect } from 'react';
import {
  Bot,
  Send,
  Terminal,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Bell,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  CloudLightning,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getAuthHeaders } from '@/lib/api';
import {
  AppleGlassCard,
  AppleTable,
  AppleTableHeader,
  AppleTableBody,
  AppleTableRow,
} from '@/components/apple';

export default function TelegramBotPage() {
  const [webhookInfo, setWebhookInfo] = useState<any>(null);
  const [cronHealth, setCronHealth] = useState<any>(null);
  const [metaStats, setMetaStats] = useState<{ linkedGroupsCount: number; adminIdsCount: number }>({
    linkedGroupsCount: 0,
    adminIdsCount: 0,
  });
  const [testingPing, setTestingPing] = useState(false);
  const [scanningAlerts, setScanningAlerts] = useState(false);
  const [syncingWebhook, setSyncingWebhook] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  function triggerStatus(type: 'success' | 'error' | 'info', text: string) {
    setStatusMessage({ type, text });
    setTimeout(() => {
      setStatusMessage(null);
    }, 4500);
  }

  useEffect(() => {
    fetchWebhookInfo();
  }, []);

  async function fetchWebhookInfo() {
    try {
      const res = await fetch('/api/telegram/webhook?action=info', {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.ok && data.result) {
        setWebhookInfo(data.result);
      }
      if (data.cronHealth !== undefined) {
        setCronHealth(data.cronHealth);
      }
      setMetaStats({
        linkedGroupsCount: Number(data.linkedGroupsCount || 0),
        adminIdsCount: Number(data.adminIdsCount || 0),
      });
    } catch {}
  }

  async function handleTestPing() {
    try {
      setTestingPing(true);
      const res = await fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ type: 'test' }),
      });
      const data = await res.json();
      if (data.success) {
        triggerStatus('success', 'Ping notification dispatched successfully to Telegram!');
      } else {
        triggerStatus('error', data.error || 'Failed to dispatch test notification');
      }
    } catch {
      triggerStatus('error', 'Network error during Telegram ping');
    } finally {
      setTestingPing(false);
    }
  }

  async function handleRunAlertScan() {
    try {
      setScanningAlerts(true);
      const res = await fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ type: 'contest_check' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const alertCount = data.alerted?.length || 0;
        const digestCount = data.ratingDigests?.sent?.length || 0;
        triggerStatus(
          'success',
          `Scan completed: ${alertCount} contest alert(s), ${digestCount} rating digest(s) sent.`
        );
      } else {
        triggerStatus('error', data.error || 'Contest alert scan failed');
      }
    } catch {
      triggerStatus('error', 'Network error during alert scan');
    } finally {
      setScanningAlerts(false);
    }
  }

  async function handleSyncWebhook() {
    try {
      setSyncingWebhook(true);
      const res = await fetch('/api/telegram/webhook?action=set', {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        triggerStatus(
          'success',
          '24/7 Cloud Webhook & bot commands synced on Vercel! Works even with your PC turned off.'
        );
        fetchWebhookInfo();
      } else {
        triggerStatus('error', data.error || data.telegram?.description || 'Failed to link webhook with Telegram');
      }
    } catch {
      triggerStatus('error', 'Error syncing webhook');
    } finally {
      setSyncingWebhook(false);
    }
  }

  const isWebhookConnected = Boolean(webhookInfo?.url);

  const commands = [
    { command: '/start', desc: 'Role-aware menu (Coach Cockpit, Student Stats, or Guest Welcome)' },
    { command: '/me', desc: 'Personal stats, POTD streak, weak tags, and 3-tier ZPD practice' },
    { command: '/coach [handle]', desc: 'Full AI Coach diagnostic: momentum, Bayesian weaknesses, and coaching plan' },
    { command: '/recommend [handle]', desc: '3-tier Zone of Proximal Development (Warmup, Target, Stretch) problem drills' },
    { command: '/progress [handle]', desc: 'Recent contest rating deltas & weakness analysis' },
    { command: '/potd', desc: 'Daily Problem of the Day with live Codeforces solve verifier' },
    { command: '/hint <problem>', desc: 'Progressive 3-stage problem hints (Intuition -> Algorithm -> Approach)' },
    { command: '/homework', desc: 'Active classroom problem sets and due dates' },
    { command: '/leaderboard', desc: 'Display current ranked classroom leaderboard' },
    { command: '/next', desc: 'Show countdown and start time for the next Codeforces contest' },
    { command: '/contests', desc: 'View upcoming Codeforces contest schedule' },
    { command: '/students', desc: 'List registered students and their current Codeforces ratings' },
    { command: '/class', desc: 'Display classroom analytics, active count, and average rating' },
    { command: '/my', desc: "Show teacher's Codeforces live statistics and rating" },
    { command: '/rating <handle>', desc: "Look up any Codeforces user's rating & tier" },
    { command: '/problems <handle>', desc: 'Solved problem count and classroom profile lookup' },
    { command: '/join <handle> [name] [age]', desc: 'Enroll a student (or interactive wizard via /join)' },
    { command: '/ai <prompt>', desc: 'Ask the AI teaching assistant any algorithm or classroom question' },
    { command: '/broadcast <message>', desc: '[Teacher] Announce message to linked groups & enrolled students' },
    { command: '/sync', desc: '[Teacher] Force refresh all student Codeforces telemetry' },
    { command: '/linkgroup', desc: '[Teacher] Connect the current Telegram group for automated alerts' },
    { command: '/myid', desc: 'Show your Telegram user & chat ID' },
    { command: '/help', desc: 'List all commands and usage guide' },
  ];

  return (
    <div className="space-y-7 max-w-4xl mx-auto pb-16">
      {/* Toast Alert Feedback */}
      <AnimatePresence>
        {statusMessage && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className={`fixed top-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl border text-xs font-semibold flex items-center gap-3 backdrop-blur-xl ${
              statusMessage.type === 'success'
                ? 'bg-emerald-950/90 text-emerald-200 border-emerald-500/30'
                : statusMessage.type === 'error'
                ? 'bg-rose-950/90 text-rose-200 border-rose-500/30'
                : 'bg-blue-950/90 text-blue-200 border-blue-500/30'
            }`}
          >
            {statusMessage.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            {statusMessage.type === 'error' && (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Header Card */}
      <AppleGlassCard elevation="elevated" padding="lg">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="caption-label px-2.5 py-0.5 rounded-full text-[11px] bg-blue-500/10 text-blue-400 border border-blue-500/20">
              Integrations &amp; Bots
            </span>
            <span className="text-xs text-zinc-400">24/7 Cloud Webhook &amp; Automation</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Bot className="w-7 h-7 text-blue-400" />
            Telegram Notification &amp; Tracker Bot
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Connected to your Codeforces Classroom Hub backend for instant contest reminders,
            post-contest rating digests, daily POTD streaks, and AI coaching.
          </p>
        </div>
      </AppleGlassCard>

      {/* 24/7 Cloud Architecture & Webhook Live Card */}
      <AppleGlassCard elevation="regular" padding="md" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center border shrink-0 ${
                isWebhookConnected
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              }`}
            >
              <CloudLightning className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isWebhookConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                <h2 className="text-base font-semibold text-white tracking-tight">
                  {isWebhookConnected ? '24/7 Cloud Webhook Active' : 'Webhook Not Linked (Offline)'}
                </h2>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                {isWebhookConnected
                  ? 'The bot runs continuously on Vercel Serverless Functions with durable Supabase state.'
                  : 'Click Sync Webhook below to register your 24/7 Vercel webhook endpoint with Telegram.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="https://t.me/CodeForcesStudents_Bot"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-sm transition flex items-center gap-1.5"
            >
              <Bot className="w-4 h-4" />
              <span>Open @CodeForcesStudents_Bot</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              onClick={handleSyncWebhook}
              disabled={syncingWebhook}
              className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-50 text-zinc-300 font-semibold text-xs border border-white/10 flex items-center gap-1.5"
              title="Re-verify webhook URL and command list with Telegram API"
            >
              {syncingWebhook ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
              )}
              <span>Sync Webhook</span>
            </button>

            <button
              onClick={handleTestPing}
              disabled={testingPing}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 text-emerald-200 font-semibold text-xs border border-emerald-500/30 flex items-center gap-1.5"
              title="Send a live test message to configured Telegram admin IDs"
            >
              {testingPing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>Send Test Ping</span>
            </button>
          </div>
        </div>

        {webhookInfo && (
          <div className="p-3.5 rounded-2xl bg-black/35 border border-white/[0.08] space-y-2 text-xs text-zinc-300">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-zinc-500">Destination:</span>
                <span className="font-mono text-blue-400 truncate max-w-sm">
                  {webhookInfo.url || 'No webhook set'}
                </span>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-zinc-400 tabular-nums">
                <span>
                  Pending: <strong className="text-white">{webhookInfo.pending_update_count || 0}</strong>
                </span>
                <span>
                  Admins: <strong className="text-white">{metaStats.adminIdsCount}</strong>
                </span>
                <span>
                  Groups: <strong className="text-white">{metaStats.linkedGroupsCount}</strong>
                </span>
              </div>
            </div>
            {webhookInfo.last_error_message && (
              <div className="text-[11px] text-rose-300 bg-rose-950/40 border border-rose-500/30 px-2.5 py-1.5 rounded-lg">
                Last Telegram error: {webhookInfo.last_error_message}
              </div>
            )}
          </div>
        )}
      </AppleGlassCard>

      {/* 24/7 Automated Contest Alerts Scheduler Card */}
      <AppleGlassCard elevation="regular" padding="md" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/20 shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <h2 className="text-base font-semibold text-white tracking-tight">
                  24/7 Automated Classroom Scheduler
                </h2>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-purple-500/15 text-purple-300 border border-purple-500/25">
                  Vercel Schedules (*/30 * * * *)
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Runs every 30 minutes in the cloud: contest alerts (2h &amp; 30m), post-contest
                rating digests, daily 09:00 POTD, 24h homework reminders, and Sunday coach digest.
              </p>
            </div>
          </div>

          <button
            onClick={handleRunAlertScan}
            disabled={scanningAlerts}
            className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 hover:text-white font-semibold text-xs flex items-center gap-2 disabled:opacity-50 shrink-0"
          >
            {scanningAlerts ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Zap className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>Run Alert Scan Now</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs tabular-nums">
          <div className="p-3.5 rounded-2xl bg-black/35 border border-white/[0.08] space-y-1">
            <span className="caption-label text-[10px] text-zinc-500 block">Cadence</span>
            <span className="text-purple-300 font-semibold block">Every 30 Minutes</span>
            <span className="text-[10px] text-zinc-400 block">
              Vercel Schedules (Zero PC Power)
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-black/35 border border-white/[0.08] space-y-1">
            <span className="caption-label text-[10px] text-zinc-500 block">
              Last Scheduler Run
            </span>
            <span className="text-emerald-300 font-semibold truncate block">
              {cronHealth?.lastRunAt
                ? new Date(cronHealth.lastRunAt).toLocaleString()
                : 'Awaiting first run'}
            </span>
            <span className="text-[10px] text-zinc-400 block">
              Failures: {cronHealth?.consecutiveFailures ?? 0}
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-black/35 border border-white/[0.08] space-y-1">
            <span className="caption-label text-[10px] text-zinc-500 block">
              Endpoint Health
            </span>
            <span className="font-mono text-cyan-300 font-semibold block">/api/telegram/cron</span>
            <span className="text-[10px] text-zinc-400 block">
              {cronHealth?.lastError ? `Last error: ${cronHealth.lastError}` : 'Protected & Ready'}
            </span>
          </div>
        </div>
      </AppleGlassCard>

      {/* Available Commands */}
      <AppleGlassCard elevation="regular" padding="md" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white flex items-center gap-2 tracking-tight">
            <Terminal className="w-4 h-4 text-emerald-400" />
            Supported Telegram Commands
          </h2>
          <span className="text-xs text-zinc-400 tabular-nums">{commands.length} commands</span>
        </div>

        <AppleTable>
          <AppleTableHeader>
            <tr>
              <th className="py-2.5 px-4">Command</th>
              <th className="py-2.5 px-4">Description</th>
            </tr>
          </AppleTableHeader>
          <AppleTableBody>
            {commands.map((cmd) => (
              <AppleTableRow key={cmd.command}>
                <td className="py-2.5 px-4 whitespace-nowrap">
                  <span className="font-mono text-xs font-semibold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-lg border border-blue-500/20 inline-block">
                    {cmd.command}
                  </span>
                </td>
                <td className="py-2.5 px-4 text-xs text-zinc-300">{cmd.desc}</td>
              </AppleTableRow>
            ))}
          </AppleTableBody>
        </AppleTable>
      </AppleGlassCard>

      {/* Automated Notifications */}
      <AppleGlassCard elevation="regular" padding="md" className="space-y-4">
        <h2 className="text-base font-semibold text-white flex items-center gap-2 tracking-tight">
          <Bell className="w-4 h-4 text-purple-400" />
          Automated Cloud Notifications
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-zinc-300">
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06] space-y-2">
            <h3 className="font-semibold text-white flex items-center gap-1.5 text-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Contest Reminders (2h &amp; 30m)
            </h3>
            <p className="text-zinc-400 leading-relaxed">
              Automatically scans Codeforces upcoming rounds and notifies admins, linked class
              groups, and enrolled students with direct registration links.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06] space-y-2">
            <h3 className="font-semibold text-white flex items-center gap-1.5 text-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Post-Round Rating Digest &amp; Daily POTD
            </h3>
            <p className="text-zinc-400 leading-relaxed">
              Broadcasts podium rating changes after Codeforces publishes contest updates, plus
              daily 09:00 POTD challenges, 24h homework nudges, and Sunday coach digests.
            </p>
          </div>
        </div>
      </AppleGlassCard>
    </div>
  );
}
