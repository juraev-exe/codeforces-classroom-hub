import { NextResponse } from 'next/server';
import solvedProblems from '@/data/solved_problems.json';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** The teacher's own solutions. A page that imported them would hand them to every visitor. */
export async function GET(req: Request) {
  return requireAuth(req) ?? NextResponse.json(solvedProblems);
}
