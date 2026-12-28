import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getMember } from '@/lib/members';
import { serverStore, sendTelegramNotification } from '@/lib/server-store';
import { escapeHtml, getWebUrl } from '@/lib/telegram-utils';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const member = await getMember(req);
  if (member instanceof NextResponse) return member;

  try {
    const { searchParams } = new URL(req.url);
    const classId = searchParams.get('classId') || undefined;
    await serverStore.syncFromSupabase();
    if (member.role === 'student') {
      const own = serverStore.getAssignments().flatMap((a) => {
        const progress = a.studentProgress.filter((p) => p.studentId === member.student.id);
        if (progress.length === 0) return [];
        const { solvedCount, totalCount } = progress[0];
        return [{ ...a, studentProgress: progress, completionRate: totalCount ? Math.round((solvedCount / totalCount) * 100) : 0 }];
      });
      return NextResponse.json(own);
    }
    const assignments = serverStore.getAssignments(classId);
    return NextResponse.json(assignments);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to fetch assignments' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    const { title, description, classId, problemInput, dueDate, notifyTelegram } = body;

    if (!title || !classId || !problemInput) {
      return NextResponse.json(
        { error: 'Title, classroom, and at least one problem ID or link are required.' },
        { status: 400 }
      );
    }

    const assignment = await serverStore.addAssignment({
      title: String(title).slice(0, 150),
      description: description ? String(description).slice(0, 500) : undefined,
      classId: String(classId),
      problemInput: String(problemInput),
      dueDate: dueDate || undefined,
    });

    if (notifyTelegram) {
      try {
        const webUrl = getWebUrl();
        const probText = assignment.problems
          .map((p) => `• <a href="${escapeHtml(p.url)}">${escapeHtml(p.id)} — ${escapeHtml(p.name)}</a>`)
          .join('\n');
        const due = assignment.dueDate ? new Date(assignment.dueDate).toLocaleDateString() : 'No deadline';
        await sendTelegramNotification(
          `📚 <b>New Classroom Assignment Assigned!</b>\n\n` +
            `📝 <b>${escapeHtml(assignment.title)}</b>\n` +
            (assignment.description ? `<i>${escapeHtml(assignment.description)}</i>\n\n` : '\n') +
            `🎯 <b>Problems:</b>\n${probText}\n\n` +
            `⏰ <b>Due Date:</b> ${escapeHtml(due)}\n` +
            `🌐 <a href="${escapeHtml(webUrl)}/assignments">Open Assignments Hub</a>`,
          undefined,
          { includeGroups: true }
        );
      } catch (tgErr) {
        console.warn('Failed to dispatch telegram notification for assignment:', tgErr);
      }
    }

    return NextResponse.json(assignment, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to create assignment' }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Assignment ID is required' }, { status: 400 });
    }

    const success = await serverStore.deleteAssignment(id);
    if (!success) {
      return NextResponse.json({ error: 'Assignment not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Assignment deleted' });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to delete assignment' }, { status: 500 });
  }
}
