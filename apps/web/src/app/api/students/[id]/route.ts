import { NextResponse } from 'next/server';
import { requireAuth, studentJson } from '@/lib/auth';
import { serverStore } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    await serverStore.syncFromSupabase().catch(() => {});
    const detail = serverStore.getStudentDetail(params.id);
    if (!detail) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }
    return studentJson(req, detail);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    await serverStore.syncFromSupabase().catch(() => {});
    const deleted = await serverStore.deleteStudent(params.id);
    if (!deleted) {
      return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
    }
    return NextResponse.json({ success: true, deletedId: params.id });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
