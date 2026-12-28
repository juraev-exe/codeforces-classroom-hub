import { NextResponse } from 'next/server';
import { createStudentToken, getClientId, getJoinCode, getPersonalCode, requireAuth, secretsMatch, signInError } from '@/lib/auth';
import { cleanText, errorResponse, hashPassword, passwordKey, passwordMatches, type StudentPassword } from '@/lib/members';
import { serverStore } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

// A whole class often shares one school connection, so this must stay well above a class size
const ATTEMPTS_PER_CONNECTION = 120;
const ATTEMPTS_PER_STUDENT = 30;
const ROSTER_LIMIT = 500;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Student sign-in. The first time, a code from the teacher is needed and the password given becomes
 * the student's own. After that, handle and password are enough. The class code only adds new
 * students: everyone in the class knows it, so it must not open a handle that is already listed.
 */
export async function POST(req: Request) {
  const notReady = signInError();
  if (notReady) return notReady;

  const body = await req.json().catch(() => null);
  const handle = cleanText(body?.codeforcesHandle, 50).replace(/^@/, '');
  const name = cleanText(body?.name, 80);
  const classCode = cleanText(body?.classCode, 20).toUpperCase();
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!/^[a-zA-Z0-9_\-.]{3,30}$/.test(handle)) return fail('Please enter a valid Codeforces handle.', 400);
  if (password.length < 6 || password.length > 100) return fail('The password must be 6 to 100 characters long.', 400);

  try {
    const connection = await serverStore.checkAndIncrementRateLimit(`signin:${getClientId(req)}`, ATTEMPTS_PER_CONNECTION);
    if (!connection.allowed) return fail('Too many tries from this connection. Please try again in an hour.', 429);

    await serverStore.syncFromSupabase();
    let student = serverStore.getStudents().find((s) => s.codeforcesHandle.toLowerCase() === handle.toLowerCase());
    if (student) {
      const tries = await serverStore.checkAndIncrementRateLimit(`signin:${student.id}`, ATTEMPTS_PER_STUDENT);
      if (!tries.allowed) return fail('Too many tries for this handle. Please try again in an hour.', 429);
      if (!student.active) return fail('This student is not active. Please ask your teacher.', 403);
    }

    let stored = student ? await serverStore.readState<StudentPassword>(passwordKey(student.id)) : null;
    if (!stored) {
      if (!classCode) {
        return fail('This handle has no password yet. The first time, join with the code from your teacher.', 401);
      }
      if (student) {
        if (!secretsMatch(classCode, getPersonalCode(student.id))) {
          return fail('This handle is already on the class list. Ask your teacher for your personal code.', 403);
        }
      } else {
        const classroom = serverStore.getClassrooms().find((c) => secretsMatch(classCode, getJoinCode(c.id)));
        if (!classroom) return fail('That class code is not correct. Please ask your teacher.', 403);
        if (!name) return fail('Please enter your name.', 400);
        if (serverStore.getStudents().length >= ROSTER_LIMIT) return fail('The class is full. Please ask your teacher.', 403);
        student = await serverStore.addStudent({ name, codeforcesHandle: handle, classId: classroom.id });
      }
      const chosen = await hashPassword(password);
      const claimed = await serverStore.createState(passwordKey(student.id), chosen);
      stored = claimed ? chosen : await serverStore.readState<StudentPassword>(passwordKey(student.id));
    }

    if (!student || !stored || !(await passwordMatches(password, stored))) {
      return fail('The password is not correct. If you forgot it, ask your teacher to reset it.', 401);
    }
    return NextResponse.json({ token: createStudentToken(student.id, stored.version) });
  } catch (err) {
    return errorResponse(err, 400);
  }
}

/** The teacher resets a forgotten password. The student then joins again with their personal code. */
export async function DELETE(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return fail('ID parameter is required', 400);
  try {
    await serverStore.removeState([passwordKey(id)]);
    return NextResponse.json({ success: true, joinCode: getPersonalCode(id) });
  } catch (err) {
    return errorResponse(err);
  }
}
