import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { serverStore, sendTelegramNotification } from '@/lib/server-store';
import { escapeHtml, parseIdList } from '@/lib/telegram-utils';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    const body = await req.json().catch(() => ({}));
    const type = body.type || 'test';

    await serverStore.syncFromSupabase();

    if (type === 'test') {
      const settings = serverStore.getSettings();
      const botConfig = await serverStore.getBotConfig();
      const allowedAdminIds = Array.from(
        new Set([
          ...parseIdList(settings.telegramAdminIds),
          ...parseIdList(process.env.TELEGRAM_ADMIN_IDS),
          ...(botConfig.adminIds || []),
        ])
      );

      const customChatId = body.chatId ? String(body.chatId).trim() : undefined;
      if (customChatId && allowedAdminIds.length > 0 && !allowedAdminIds.includes(customChatId)) {
        return NextResponse.json(
          { success: false, error: 'Custom chat ID is not authorized for dispatch' },
          { status: 403 }
        );
      }

      const rawMsg = typeof body.message === 'string' ? body.message.slice(0, 500) : null;
      const testMsg = rawMsg
        ? escapeHtml(rawMsg)
        : `🔔 <b>Codeforces Classroom Hub — Live Test Alert</b>\n\n` +
          `Status: <b>Active &amp; Connected</b> ✅\n` +
          `Teacher: <b>${escapeHtml(settings.teacherName)}</b> (@${escapeHtml(settings.teacherHandle)})\n` +
          `System Time: <code>${escapeHtml(new Date().toISOString())}</code>\n\n` +
          `Classroom telemetry and contest reminders are operational! 🚀`;

      const result = await sendTelegramNotification(testMsg, customChatId);
      if (!result.success) {
        return NextResponse.json(
          { success: false, error: result.error || 'Failed to dispatch test notification' },
          { status: 400 }
        );
      }
      return NextResponse.json({
        success: true,
        message: 'Test notification delivered successfully to Telegram',
      });
    }

    if (type === 'contest_check') {
      // Sequential: both rewrite the shared sent_alerts list
      const contestAlerts = await serverStore.checkContestAlerts();
      const ratingDigests = await serverStore.checkPostContestDigests();
      return NextResponse.json({
        success: true,
        alerted: contestAlerts.alerted,
        skipped: contestAlerts.skipped,
        ratingDigests,
      });
    }

    return NextResponse.json({ error: `Unknown notification type: ${type}` }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Telegram notification error' }, { status: 500 });
  }
}
