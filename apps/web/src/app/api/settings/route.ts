import { NextResponse } from 'next/server';
import { readStudentToken, requireAuth } from '@/lib/auth';
import { errorResponse } from '@/lib/members';
import { serverStore, type AppSettings } from '@/lib/server-store';
import { parseIdList } from '@/lib/telegram-utils';

export const dynamic = 'force-dynamic';

function publicSettings(settings: AppSettings) {
  const { telegramBotToken, cfApiKey, cfApiSecret, ...safeSettings } = settings;
  return {
    ...safeSettings,
    telegramBotToken: telegramBotToken
      ? `${telegramBotToken.slice(0, 4)}••••••••${telegramBotToken.slice(-4)}`
      : '',
    cfApiKey: cfApiKey || '',
    cfApiSecret: cfApiSecret ? '••••••••••••••••' : '',
    telegramBotTokenConfigured: Boolean(telegramBotToken),
    cfApiKeyConfigured: Boolean(cfApiKey),
    cfApiSecretConfigured: Boolean(cfApiSecret),
  };
}

// What pages need to render for visitors: branding and leaderboard display, nothing else
function visitorSettings(settings: AppSettings) {
  const {
    academyName, academyTagline, academyLogoText, brandTheme, teacherName, teacherHandle, acmpId,
    leaderboardRankingMetric, showUnratedInLeaderboard, minRatingFilter, densityMode,
  } = settings;
  return {
    academyName, academyTagline, academyLogoText, brandTheme, teacherName, teacherHandle, acmpId,
    leaderboardRankingMetric, showUnratedInLeaderboard, minRatingFilter, densityMode,
  };
}

function publicHealth() {
  const { storagePath, ...health } = serverStore.getStorageHealth();
  return health;
}

export async function GET(req: Request) {
  const authError = requireAuth(req);
  if (authError) {
    // A rejected credential is an error; no credential at all is a visitor
    if (req.headers.get('authorization') && !readStudentToken(req)) return authError;
    await serverStore.getBotConfig();
    return NextResponse.json({ settings: visitorSettings(serverStore.getSettings()) });
  }

  try {
    const botConfig = await serverStore.getBotConfig();
    const rawSettings = serverStore.getSettings();
    const mergedAdminIds = Array.from(
      new Set([
        ...parseIdList(rawSettings.telegramAdminIds),
        ...parseIdList(process.env.TELEGRAM_ADMIN_IDS),
        ...(botConfig.adminIds || []),
      ])
    ).join(', ');

    return NextResponse.json({
      settings: publicSettings({ ...rawSettings, telegramAdminIds: mergedAdminIds }),
      health: publicHealth(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to load settings' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Settings must be an object.' }, { status: 400 });
    }

    const updates = { ...body };

    // If masked placeholder was sent back, preserve existing stored secrets
    if (updates.telegramBotToken && updates.telegramBotToken.includes('••••')) {
      delete updates.telegramBotToken;
    }
    if (updates.cfApiSecret && updates.cfApiSecret.includes('••••')) {
      delete updates.cfApiSecret;
    }

    for (const key of ['telegramBotToken', 'cfApiKey', 'cfApiSecret']) {
      if (typeof updates[key] !== 'string' || !updates[key].trim()) {
        delete updates[key];
      }
    }

    // Vercel's disk is temporary, so settings are kept in the database. Secrets are not copied
    // there: on Vercel they belong in the environment variables.
    const { telegramBotToken, cfApiKey, cfApiSecret, ...saved } = updates;
    const { settings: before } = await serverStore.getBotConfig();
    await serverStore.saveBotConfig({
      settings: { ...before, ...saved },
      ...(typeof updates.telegramAdminIds === 'string' && { adminIds: parseIdList(updates.telegramAdminIds) }),
    });

    const updated = serverStore.updateSettings(updates);
    return NextResponse.json({
      success: true,
      settings: publicSettings(updated),
      health: publicHealth(),
    });
  } catch (err: any) {
    return errorResponse(err);
  }
}

export async function DELETE(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    await serverStore.clearCache();
    return NextResponse.json({
      success: true,
      message: 'Telemetry cache successfully cleared',
      health: publicHealth(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to clear cache' }, { status: 500 });
  }
}
