import { NextResponse } from 'next/server';
import { createGoogleTeacherSession, createTeacherSession } from '@/lib/auth';
import { getMember } from '@/lib/members';

export const dynamic = 'force-dynamic';

/** Who is signed in, and what the sign-in page needs. A visitor is not an error. */
export async function GET(req: Request) {
  const googleClientId = (process.env.TEACHER_EMAILS && process.env.GOOGLE_CLIENT_ID) || null;
  const member = await getMember(req);
  if (member instanceof NextResponse) {
    // The database being down must not look like being signed out
    if (member.status === 503 && req.headers.get('authorization')) return member;
    return NextResponse.json({ role: null, googleClientId });
  }
  if (member.role === 'teacher') return NextResponse.json({ role: 'teacher', googleClientId });
  const { id, name, codeforcesHandle, classId, className } = member.student;
  return NextResponse.json({
    role: 'student',
    student: { id, name, codeforcesHandle, classId, className },
    googleClientId,
  });
}

/** Swaps the teacher key or a Google credential for a token that expires, so neither is kept in the browser. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (typeof body?.credential === 'string') return createGoogleTeacherSession(body.credential);
  return createTeacherSession(typeof body?.key === 'string' ? body.key.trim() : '');
}
