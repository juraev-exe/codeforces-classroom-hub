import { NextResponse } from 'next/server';
import { getMember } from '@/lib/members';
import { serverStore } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const member = await getMember(req);
  if (member instanceof NextResponse) return member;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'ID parameter is required' }, { status: 400 });
    }
    if (member.role === 'student') {
      if (id !== member.student.id) {
        return NextResponse.json({ error: 'You can only refresh your own progress.' }, { status: 403 });
      }
      const limit = await serverStore.checkAndIncrementRateLimit(`sync:${id}`, 12);
      if (!limit.allowed) {
        return NextResponse.json({ error: 'You refreshed a lot this hour. Please wait a little.' }, { status: 429 });
      }
      await serverStore.syncStudent(id);
      return NextResponse.json({ success: true });
    }
    await serverStore.syncFromSupabase();
    const student = await serverStore.syncStudent(id);
    if (!student) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, student });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
