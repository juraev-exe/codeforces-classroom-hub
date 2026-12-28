import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { NextResponse } from 'next/server';
import { readStudentToken, requireAuth, studentJson } from './auth';
import { DatabaseError, serverStore, type StudentData } from './server-store';

const scryptAsync = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;

export type Member = { role: 'teacher' } | { role: 'student'; student: StudentData };

/** `version` changes with the password, so a reset ends every sign-in made with the old one. */
export interface StudentPassword {
  hash: string;
  salt: string;
  version: string;
}

export const passwordKey = (studentId: string) => `password:${studentId}`;

export async function hashPassword(password: string): Promise<StudentPassword> {
  const salt = randomBytes(16).toString('hex');
  return { hash: (await scryptAsync(password, salt, 32)).toString('hex'), salt, version: randomUUID() };
}

export async function passwordMatches(password: string, stored: StudentPassword): Promise<boolean> {
  return timingSafeEqual(await scryptAsync(password, stored.salt, 32), Buffer.from(stored.hash, 'hex'));
}

export const cleanText = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

/** 503 when the database is down, otherwise the given status. */
export function errorResponse(err: any, status = 500): NextResponse {
  return NextResponse.json(
    { error: err?.message || 'Something went wrong.' },
    { status: err instanceof DatabaseError ? 503 : status }
  );
}

/** Who is asking: the teacher or a student of the class. Anyone else gets the error response to return. */
export async function getMember(req: Request): Promise<Member | NextResponse> {
  const teacherError = requireAuth(req);
  if (!teacherError) return { role: 'teacher' };
  const claimed = readStudentToken(req);
  if (!claimed) return teacherError;
  try {
    const password = await serverStore.readState<StudentPassword>(passwordKey(claimed.id));
    await serverStore.syncFromSupabase();
    if (serverStore.isDemoActive()) {
      return NextResponse.json({ error: 'The teacher is showing a demo. Please try again later.' }, { status: 503 });
    }
    const student = serverStore.getStudents().find((s) => s.id === claimed.id && s.active);
    if (!student || password?.version !== claimed.v) {
      return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
    }
    return { role: 'student', student };
  } catch (err) {
    return errorResponse(err);
  }
}

/** One student's full profile, for the teacher or that student. */
export async function studentDetailResponse(req: Request, id: string): Promise<NextResponse> {
  const member = await getMember(req);
  if (member instanceof NextResponse) return member;
  if (member.role === 'teacher') await serverStore.syncFromSupabase();
  const detail = serverStore.getStudentDetail(id);
  if (member.role === 'student' && detail?.id !== member.student.id) {
    return NextResponse.json({ error: 'You can only open your own profile.' }, { status: 403 });
  }
  if (!detail) return NextResponse.json({ error: 'Student not found' }, { status: 404 });
  return studentJson(req, detail);
}
