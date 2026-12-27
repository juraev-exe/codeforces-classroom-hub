import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { serverStore } from '@/lib/server-store';
import { diagnoseClassroom, diagnoseStudent } from '@/lib/ai-coach/ai-coach.service';

export const dynamic = 'force-dynamic';

// Paid AI (useLLM) is for the teacher only. The free built-in diagnostics stay public.
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const target = (searchParams.get('studentId') || searchParams.get('handle') || '').trim();
    const useLLM = searchParams.get('useLLM') === 'true';
    const authError = useLLM ? requireAuth(req) : null;
    if (authError) return authError;
    await serverStore.syncFromSupabase().catch(() => {});

    if (target) {
      const cleanTarget = target.replace(/^@/, '');
      const student = serverStore.getStudentById(cleanTarget);
      if (!student) {
        return NextResponse.json(
          { success: false, error: `Student "${cleanTarget}" not found.` },
          { status: 404 }
        );
      }
      const diagnostic = await diagnoseStudent(student, { useLLM });
      return NextResponse.json({ success: true, diagnostic });
    }

    const students = serverStore.getStudents();
    const analytics = serverStore.getAnalytics();
    const { classroomOverview, studentDiagnostics, provider } = await diagnoseClassroom(
      students,
      analytics,
      undefined,
      useLLM
    );

    return NextResponse.json({
      success: true,
      classroomOverview,
      studentDiagnostics,
      provider,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to compute AI Coach diagnostics.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const rawQuestion = typeof body.question === 'string' ? body.question.trim() : '';
    const question = rawQuestion.slice(0, 500);
    const target = String(body.studentId || body.handle || '')
      .replace(/^@/, '')
      .trim();
    const useLLM = body.useLLM !== false;
    const authError = useLLM ? requireAuth(req) : null;
    if (authError) return authError;
    await serverStore.syncFromSupabase().catch(() => {});

    if (target) {
      const student = serverStore.getStudentById(target);
      if (!student) {
        return NextResponse.json(
          { success: false, error: `Student "${target}" not found.` },
          { status: 404 }
        );
      }
      const diagnostic = await diagnoseStudent(student, {
        useLLM,
        customQuestion: question || undefined,
      });
      return NextResponse.json({
        success: true,
        diagnostic,
        answer: diagnostic.coachingFeedback,
      });
    }

    const students = serverStore.getStudents();
    const analytics = serverStore.getAnalytics();
    const { classroomOverview, studentDiagnostics, provider } = await diagnoseClassroom(
      students,
      analytics,
      question || undefined,
      useLLM
    );

    return NextResponse.json({
      success: true,
      classroomOverview,
      studentDiagnostics,
      answer: classroomOverview.coachingSummary,
      provider,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to process AI Coach query.' },
      { status: 500 }
    );
  }
}
