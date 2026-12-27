import { NextResponse } from 'next/server';
import { createTeacherSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Swaps the teacher key for a token that expires, so the key itself is never kept in the browser. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return createTeacherSession(typeof body?.key === 'string' ? body.key.trim() : '');
}
