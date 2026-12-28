import { createHash, createHmac, createPublicKey, timingSafeEqual, verify } from 'crypto';
import { NextResponse } from 'next/server';

const MIN_ADMIN_KEY_LENGTH = 16;
// Short, because a class often shares computers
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

/** The error to return while no teacher key is set, otherwise null. */
export function signInError(): NextResponse | null {
  return getAdminKey() ? null : signInNotSetUp();
}

function signInNotSetUp(): NextResponse {
  return NextResponse.json(
    { error: `Sign-in is not set up. Set ADMIN_API_KEY (at least ${MIN_ADMIN_KEY_LENGTH} characters) on the server.` },
    { status: 503 }
  );
}

/** Signs sessions. Derived from the teacher key, so changing the key cancels every session. */
function sessionSecret(adminKey: string, role: 'teacher' | 'student' = 'teacher'): string {
  return createHmac('sha256', adminKey).update(`${role}-session`).digest('hex');
}

function signToken(claims: object, hours: number, secret: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + hours * 3600;
  const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ ...claims, exp })}`;
  return `${unsigned}.${createHmac('sha256', secret).update(unsigned).digest('base64url')}`;
}

function teacherSession(id: string, adminKey: string): NextResponse {
  return NextResponse.json({
    token: signToken({ id, role: 'teacher' }, SESSION_HOURS, sessionSecret(adminKey)),
  });
}

export function createTeacherSession(givenKey: string): NextResponse {
  const adminKey = getAdminKey();
  if (!adminKey) return signInNotSetUp();
  if (!secretsMatch(givenKey, adminKey)) {
    return NextResponse.json({ error: 'That teacher key is not correct.' }, { status: 401 });
  }
  return teacherSession('teacher-key', adminKey);
}

function teacherEmails(): string[] {
  return (process.env.TEACHER_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}

/** Swaps a "Sign in with Google" credential for a teacher session, for listed teachers only. */
export async function createGoogleTeacherSession(credential: string): Promise<NextResponse> {
  const adminKey = getAdminKey();
  if (!adminKey) return signInNotSetUp();
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId || teacherEmails().length === 0) {
    return NextResponse.json(
      { error: 'Google sign-in is not set up. Set GOOGLE_CLIENT_ID and TEACHER_EMAILS on the server.' },
      { status: 503 }
    );
  }
  let keys: any[];
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/certs', { next: { revalidate: 3600 } });
    keys = (await res.json()).keys;
  } catch {
    return NextResponse.json({ error: 'Google could not be reached. Please try again.' }, { status: 503 });
  }
  const email = googleEmail(credential, clientId, keys);
  if (!email || !teacherEmails().includes(email)) {
    return NextResponse.json({ error: 'This Google account is not on the teacher list.' }, { status: 401 });
  }
  return teacherSession(`google:${email}`, adminKey);
}

/** The address Google vouches for, or null. https://developers.google.com/identity/gsi/web/guides/verify-google-id-token */
function googleEmail(credential: string, clientId: string, keys: any[]): string | null {
  try {
    const [header, payload, signature] = credential.split('.');
    const { alg, kid } = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'));
    const jwk = keys.find((k) => k.kid === kid);
    if (alg !== 'RS256' || !jwk) return null;
    const key = createPublicKey({ key: jwk, format: 'jwk' });
    if (!verify('RSA-SHA256', Buffer.from(`${header}.${payload}`), key, Buffer.from(signature, 'base64url'))) return null;
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const email = String(claims.email || '').toLowerCase();
    // Google owns gmail.com and Workspace (hd) addresses. Any other address may have changed hands.
    const vouched = claims.email_verified === true && (email.endsWith('@gmail.com') || Boolean(claims.hd));
    const issued = ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) && claims.aud === clientId;
    return issued && vouched && claims.exp > Date.now() / 1000 ? email : null;
  } catch {
    return null;
  }
}

/**
 * Empty, and so never accepted, while no teacher key is set.
 * ponytail: derived from the teacher key, so a leaked code only changes when that key does.
 */
function deriveCode(purpose: string, length: number): string {
  const adminKey = getAdminKey();
  if (!adminKey) return '';
  return createHmac('sha256', sessionSecret(adminKey, 'student')).update(purpose).digest('hex').slice(0, length).toUpperCase();
}

/** Lets a new student join one class. The teacher shares it with the whole class. */
export const getJoinCode = (classId: string) => deriveCode(`join:${classId}`, 8);

/** Lets one student who is already on the list set their password. The teacher gives it to them alone. */
export const getPersonalCode = (studentId: string) => deriveCode(`student:${studentId}`, 10);

/** `version` ties the session to the student's current password. Null when sign-in is not set up. */
export function createStudentToken(studentId: string, version: string): string | null {
  const adminKey = getAdminKey();
  return adminKey ? signToken({ id: studentId, role: 'student', v: version }, SESSION_HOURS, sessionSecret(adminKey, 'student')) : null;
}

/** The student a request claims to be. Use getMember, which also checks that the student still exists. */
export function readStudentToken(req: Request): { id: string; v: string } | null {
  const adminKey = getAdminKey();
  const payload = adminKey ? readToken(bearerToken(req), sessionSecret(adminKey, 'student')) : null;
  return payload?.role === 'student' ? { id: payload.id, v: String(payload.v) } : null;
}

function bearerToken(req: Request): string {
  const authorization = req.headers.get('authorization');
  return authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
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

  const token = bearerToken(req);
  const adminKey = getAdminKey();
  if (secretsMatch(req.headers.get('x-admin-key'), adminKey) || secretsMatch(token, adminKey)) {
    return null;
  }

  const jwtSecret = process.env.JWT_SECRET || '';
  const secrets = [adminKey && sessionSecret(adminKey), jwtSecret.length >= 32 ? jwtSecret : ''].filter(Boolean);
  if (secrets.length === 0) return signInNotSetUp();

  if (!token) {
    return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
  }
  if (readStudentToken(req)) {
    return NextResponse.json({ error: 'Only the teacher can do this.' }, { status: 403 });
  }
  if (!secrets.some((secret) => isTeacherToken(token, secret))) {
    return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
  }
  return null;
}

function isTeacherToken(token: string, secret: string): boolean {
  const payload = readToken(token, secret);
  if (!payload || (payload.role !== 'teacher' && payload.role !== 'admin')) return false;
  // Taking an address off TEACHER_EMAILS ends its session
  return !payload.id.startsWith('google:') || teacherEmails().includes(payload.id.slice('google:'.length));
}

/** The claims of a valid, unexpired HS256 token, otherwise null. */
function readToken(token: string, secret: string): { id: string; role: string; [claim: string]: any } | null {
  try {
    const [encodedHeader, encodedPayload, encodedSignature, ...rest] = token.split('.');
    if (rest.length > 0) return null;
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    const signature = Buffer.from(encodedSignature, 'base64url');
    const expected = createHmac('sha256', secret).update(`${encodedHeader}.${encodedPayload}`).digest();
    const valid =
      header.alg === 'HS256' &&
      typeof payload.id === 'string' &&
      typeof payload.exp === 'number' &&
      payload.exp > Date.now() / 1000 &&
      signature.length === expected.length &&
      timingSafeEqual(signature, expected);
    return valid ? payload : null;
  } catch {
    return null;
  }
}
