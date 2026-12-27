import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { serverStore } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    await serverStore.syncFromSupabase();
    const students = serverStore.getStudents();
    let syncedStudentsCount = 0;
    for (const s of students) {
      const synced = await serverStore.syncStudent(s.id).catch((err) => {
        console.warn(`[Sync] ${s.codeforcesHandle}:`, err?.message || err);
        return null;
      });
      if (synced) syncedStudentsCount++;
    }
    return NextResponse.json({
      success: syncedStudentsCount === students.length,
      syncedStudentsCount,
      totalStudents: students.length,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
