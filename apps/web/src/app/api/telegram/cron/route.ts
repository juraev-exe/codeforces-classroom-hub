import { NextResponse } from 'next/server';
import { requireAuth, secretsMatch } from '@/lib/auth';
import { sendTelegramNotification, serverStore } from '@/lib/server-store';
import { escapeHtml } from '@/lib/telegram-utils';

export const dynamic = 'force-dynamic';

async function runAutomation(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    const authError = requireAuth(req);
    if (authError) return authError;
  } else if (!secretsMatch(req.headers.get('authorization'), `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: 'Unauthorized cron trigger' }, { status: 401 });
  }

  const prevHealth = (await serverStore.getBotState<any>('cron_health')) || {
    consecutiveFailures: 0,
  };

  try {
    await serverStore.syncFromSupabase();

    const safeRun = async <T>(name: string, fn: () => Promise<T>): Promise<T | { error: string }> => {
      try {
        return await fn();
      } catch (e: any) {
        const msg = e?.message || String(e);
        console.error(`[Cron:${name}] Error:`, msg);
        return { error: msg };
      }
    };

    // First, so the alerts and the class activity page use fresh submissions. A handle that fails is
    // logged only: one renamed Codeforces account must not raise a cron alarm every half hour.
    const refreshed = await serverStore.syncStalestStudents(5);
    // One at a time: each task rewrites the shared sent_alerts list, so parallel runs lose entries
    // and send duplicates. Digests go last because they re-sync every student.
    const contestAlerts = await safeRun('contestAlerts', () => serverStore.checkContestAlerts());
    const potdPush = await safeRun('potdPush', () => serverStore.checkDailyPotdPush());
    const homeworkReminders = await safeRun('homeworkReminders', () => serverStore.checkHomeworkDeadlines());
    const weeklyDigest = await safeRun('weeklyDigest', () => serverStore.checkWeeklyCoachDigest());
    const ratingDigests = await safeRun('ratingDigests', () => serverStore.checkPostContestDigests());

    const taskErrors = [
      contestAlerts,
      ratingDigests,
      potdPush,
      homeworkReminders,
      weeklyDigest,
    ]
      .filter((r: any) => r && typeof r === 'object' && 'error' in r)
      .map((r: any) => r.error);

    const nowIso = new Date().toISOString();
    if (taskErrors.length > 0) {
      const consecutiveFailures = (prevHealth.consecutiveFailures || 0) + 1;
      const errSummary = taskErrors.join('; ');
      await serverStore.setBotState('cron_health', {
        lastRunAt: nowIso,
        lastSuccessAt: prevHealth.lastSuccessAt || null,
        consecutiveFailures,
        lastError: errSummary,
      });

      if (consecutiveFailures >= 3) {
        await sendTelegramNotification(
          `⚠️ <b>Telegram Cron Health Alert</b>\n\n` +
            `Consecutive failures: <b>${consecutiveFailures}</b>\n` +
            `Error: <code>${escapeHtml(errSummary)}</code>`
        );
      }
    } else {
      await serverStore.setBotState('cron_health', {
        lastRunAt: nowIso,
        lastSuccessAt: nowIso,
        consecutiveFailures: 0,
        lastError: null,
      });
    }

    return NextResponse.json({
      ok: true,
      timestamp: nowIso,
      alerted: (contestAlerts as any)?.alerted || [],
      skippedCount: (contestAlerts as any)?.skipped?.length || 0,
      refreshed,
      contestAlerts,
      ratingDigests,
      potdPush,
      homeworkReminders,
      weeklyDigest,
    });
  } catch (err: any) {
    const nowIso = new Date().toISOString();
    const consecutiveFailures = (prevHealth.consecutiveFailures || 0) + 1;
    const msg = err?.message || 'Unknown cron error';
    console.error('Contest cron error:', msg);

    await serverStore.setBotState('cron_health', {
      lastRunAt: nowIso,
      lastSuccessAt: prevHealth.lastSuccessAt || null,
      consecutiveFailures,
      lastError: msg,
    });

    if (consecutiveFailures >= 3) {
      await sendTelegramNotification(
        `🚨 <b>Telegram Cron Fatal Error</b>\n\nConsecutive failures: <b>${consecutiveFailures}</b>\n<code>${escapeHtml(msg)}</code>`
      );
    }

    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return runAutomation(req);
}

export async function POST(req: Request) {
  return runAutomation(req);
}
