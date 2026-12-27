import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';

const MIN_ADMIN_KEY_LENGTH = 16;
const SESSION_HOURS = 12;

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

/** The teacher key, or empty when it is missing or too short to be safe. */
function getAdminKey(): string {
  const key = process.env.ADMIN_API_KEY || process.env.CRON_SECRET || '';
  return key.length >= MIN_ADMIN_KEY_LENGTH ? key : '';
}

function signInNotSetUp(): NextResponse {
  return NextResponse.json(
    { error: `Sign-in is not set up. Set ADMIN_API_KEY (at least ${MIN_ADMIN_KEY_LENGTH} characters) on the server.` },
    { status: 503 }
  );
}

/** Signs sessions. Derived from the teacher key, so changing the key cancels every session. */
function sessionSecret(adminKey: string): string {
  return createHmac('sha256', adminKey).update('teacher-session').digest('hex');
}

export function createTeacherSession(givenKey: string): NextResponse {
  const adminKey = getAdminKey();
  if (!adminKey) return signInNotSetUp();
  if (!secretsMatch(givenKey, adminKey)) {
    return NextResponse.json({ error: 'That teacher key is not correct.' }, { status: 401 });
  }
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600;
  const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ id: 'teacher-key', role: 'teacher', exp })}`;
  const signature = createHmac('sha256', sessionSecret(adminKey)).update(unsigned).digest('base64url');
  return NextResponse.json({ token: `${unsigned}.${signature}` });
}

/**
 * Anonymous id of the caller's connection, for rate limits. Vercel sets these headers itself, so
 * a visitor can't fake them there. IPv6 callers own a whole /64, so only that part counts.
 */
export function getClientId(req: Request): string {
  const ip = req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const network = ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip;
  return createHmac('sha256', getAdminKey()).update(network).digest('hex').slice(0, 32);
}

/** Null when the caller is the teacher, otherwise the error response to return. */
export function requireAuth(req: Request): NextResponse | null {
  // Closed by default. REQUIRE_AUTH=false opens a local run only, never a Vercel deployment.
  if (process.env.REQUIRE_AUTH === 'false' && !process.env.VERCEL) {
    return null;
  }

  const authorization = req.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';

  const adminKey = getAdminKey();
  if (secretsMatch(req.headers.get('x-admin-key'), adminKey) || secretsMatch(token, adminKey)) {
    return null;
  }

  const jwtSecret = process.env.JWT_SECRET || '';
  const secrets = [adminKey && sessionSecret(adminKey), jwtSecret.length >= 32 ? jwtSecret : ''].filter(Boolean);
  if (secrets.length === 0) return signInNotSetUp();

  if (!token) {
    return NextResponse.json({ error: 'Please sign in as the teacher first.' }, { status: 401 });
  }
  if (!secrets.some((secret) => isTeacherToken(token, secret))) {
    return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
  }
  return null;
}

function isTeacherToken(token: string, secret: string): boolean {
  try {
    const [encodedHeader, encodedPayload, encodedSignature, ...rest] = token.split('.');
    if (rest.length > 0) return false;
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    const signature = Buffer.from(encodedSignature, 'base64url');
    const expected = createHmac('sha256', secret).update(`${encodedHeader}.${encodedPayload}`).digest();
    return (
      header.alg === 'HS256' &&
      typeof payload.id === 'string' &&
      (payload.role === 'teacher' || payload.role === 'admin') &&
      typeof payload.exp === 'number' &&
      payload.exp > Date.now() / 1000 &&
      signature.length === expected.length &&
      timingSafeEqual(signature, expected)
    );
  } catch {
    return false;
  }
}
