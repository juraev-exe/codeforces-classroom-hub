import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';

const MIN_ADMIN_KEY_LENGTH = 16;

/** Constant-time comparison; false when either side is empty. */
export function secretsMatch(given: string | null | undefined, expected: string | null | undefined): boolean {
  if (!given || !expected) return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/**
 * Secret Telegram sends with every webhook update. Derived from the bot token when
 * TELEGRAM_WEBHOOK_SECRET is unset, so the webhook is never open. Empty without a token.
 */
export function getWebhookSecret(botToken: string): string {
  if (process.env.TELEGRAM_WEBHOOK_SECRET) return process.env.TELEGRAM_WEBHOOK_SECRET;
  return botToken ? createHmac('sha256', botToken).update('telegram-webhook').digest('hex') : '';
}

const PRIVATE_STUDENT_FIELDS = new Set(['age', 'telegramChatId', 'telegramUsername']);

/** JSON response that leaves out private student fields unless the caller is the teacher. */
export function studentJson(req: Request, data: unknown, init?: ResponseInit): NextResponse {
  if (!requireAuth(req)) return NextResponse.json(data, init);
  const visible = JSON.stringify(data, (key, value) => (PRIVATE_STUDENT_FIELDS.has(key) ? undefined : value));
  return NextResponse.json(JSON.parse(visible), init);
}

/** Null when the caller is the teacher, otherwise the error response to return. */
export function requireAuth(req: Request): NextResponse | null {
  // Closed by default. REQUIRE_AUTH=false opens a local run only, never a Vercel deployment.
  if (process.env.REQUIRE_AUTH === 'false' && !process.env.VERCEL) {
    return null;
  }

  const authorization = req.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';

  const adminKey = process.env.ADMIN_API_KEY || process.env.CRON_SECRET || '';
  const adminKeyUsable = adminKey.length >= MIN_ADMIN_KEY_LENGTH;
  if (adminKeyUsable && (secretsMatch(req.headers.get('x-admin-key'), adminKey) || secretsMatch(token, adminKey))) {
    return null;
  }

  const secret = process.env.JWT_SECRET || '';
  const jwtUsable = secret.length >= 32;
  if (!adminKeyUsable && !jwtUsable) {
    return NextResponse.json(
      { error: `Sign-in is not set up. Set ADMIN_API_KEY (at least ${MIN_ADMIN_KEY_LENGTH} characters) on the server.` },
      { status: 503 }
    );
  }

  if (!token) {
    return NextResponse.json({ error: 'Please sign in as the teacher first.' }, { status: 401 });
  }

  const parts = token.split('.');
  if (!jwtUsable || parts.length !== 3) {
    return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
  }

  try {
    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    const signature = Buffer.from(encodedSignature, 'base64url');
    const expectedSignature = createHmac('sha256', secret)
      .update(`${encodedHeader}.${encodedPayload}`)
      .digest();

    if (
      header.alg !== 'HS256' ||
      typeof payload.id !== 'string' ||
      (payload.role !== 'teacher' && payload.role !== 'admin') ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Date.now() / 1000 ||
      signature.length !== expectedSignature.length ||
      !timingSafeEqual(signature, expectedSignature)
    ) {
      return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
    }

    return null;
  } catch {
    return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
  }
}
