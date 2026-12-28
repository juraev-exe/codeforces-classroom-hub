import { NextResponse } from 'next/server';
import { getMember } from '@/lib/members';
import { serverStore } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const member = await getMember(req);
  if (member instanceof NextResponse) return member;

  try {
    const { searchParams } = new URL(req.url);
    // Students see the ranking of their own class only
    const classId = member.role === 'student' ? member.student.classId : searchParams.get('classId') || undefined;
    await serverStore.syncFromSupabase();
    const leaderboard = serverStore.getLeaderboard(classId);
    return NextResponse.json(leaderboard);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
