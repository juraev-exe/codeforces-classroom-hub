import { NextResponse } from 'next/server';
import { getJoinCode, requireAuth } from '@/lib/auth';
import { serverStore } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    await serverStore.syncFromSupabase();
    const classes = serverStore.getClassrooms().map((c) => ({ ...c, joinCode: getJoinCode(c.id) }));
    return NextResponse.json(classes);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    const { name, description } = await req.json();
    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Valid classroom name is required' }, { status: 400 });
    }
    const cleanName = name.trim().slice(0, 100);
    const cleanDesc = description && typeof description === 'string' ? description.trim().slice(0, 500) : undefined;
    const created = await serverStore.addClassroom(cleanName, cleanDesc);
    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
