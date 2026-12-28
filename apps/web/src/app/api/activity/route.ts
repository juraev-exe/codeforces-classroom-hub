import { NextResponse } from 'next/server';
import { getStudentActivity } from '@/lib/activity';
import { requireAuth } from '@/lib/auth';
import { errorResponse } from '@/lib/members';
import { serverStore, type StudentQuestion } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

const NEEDS_HELP_FIRST = { stuck: 0, inactive: 1, working: 2 };

/** Who is working, who is stuck and who is silent. Teacher only. */
export async function GET(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;
  try {
    await serverStore.syncFromSupabase();
    const questions = (await serverStore.listState<StudentQuestion>('question:')).map((r) => r.value);
    const progress = serverStore.getAssignments().flatMap((a) => a.studentProgress);
    const activity = serverStore
      .getStudents()
      .filter((s) => s.active)
      .map((s) => {
        const own = progress.filter((p) => p.studentId === s.id);
        return getStudentActivity(s, {
          homework: {
            solved: own.reduce((sum, p) => sum + p.solvedCount, 0),
            total: own.reduce((sum, p) => sum + p.totalCount, 0),
          },
          openQuestions: questions.filter((q) => q.studentId === s.id && !q.reply).length,
        });
      })
      .sort((a, b) => NEEDS_HELP_FIRST[a.status] - NEEDS_HELP_FIRST[b.status] || a.name.localeCompare(b.name));
    return NextResponse.json(activity);
  } catch (err) {
    return errorResponse(err);
  }
}
