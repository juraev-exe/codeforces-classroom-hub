import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { serverStore } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    await serverStore.syncFromSupabase();
    const data = await serverStore.getTeacherDashboard();
    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
