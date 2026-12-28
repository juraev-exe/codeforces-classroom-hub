import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { cleanText, errorResponse, getMember } from '@/lib/members';
import { sendTelegramNotification, serverStore, type StudentQuestion } from '@/lib/server-store';
import { escapeHtml, getWebUrl } from '@/lib/telegram-utils';

export const dynamic = 'force-dynamic';

const QUESTIONS_PER_HOUR = 20;

/** The teacher gets every question, a student only their own. */
export async function GET(req: Request) {
  const member = await getMember(req);
  if (member instanceof NextResponse) return member;
  try {
    const prefix = member.role === 'teacher' ? 'question:' : `question:${member.student.id}:`;
    const rows = await serverStore.listState<StudentQuestion>(prefix);
    return NextResponse.json(rows.map((r) => r.value).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  const member = await getMember(req);
  if (member instanceof NextResponse) return member;
  if (member.role === 'teacher') return NextResponse.json({ error: 'Only students ask questions here.' }, { status: 403 });

  const { student } = member;
  const body = await req.json().catch(() => null);
  const question = cleanText(body?.text, 1000);
  if (!question) return NextResponse.json({ error: 'Please write your question.' }, { status: 400 });

  try {
    const limit = await serverStore.checkAndIncrementRateLimit(`question:${student.id}`, QUESTIONS_PER_HOUR);
    if (!limit.allowed) {
      return NextResponse.json({ error: 'You asked a lot this hour. Please wait a little.' }, { status: 429 });
    }
    const saved: StudentQuestion = {
      id: `${student.id}:${randomUUID()}`,
      studentId: student.id,
      studentName: student.name,
      handle: student.codeforcesHandle,
      className: student.className || '',
      problem: cleanText(body?.problem, 100) || undefined,
      text: question,
      createdAt: new Date().toISOString(),
    };
    await serverStore.writeState(`question:${saved.id}`, saved);
    // The question is saved, so a failed alert is not the student's problem
    await sendTelegramNotification(
      `❓ <b>${escapeHtml(saved.studentName)}</b> (@${escapeHtml(saved.handle)}) asks` +
        `${saved.problem ? ` about <b>${escapeHtml(saved.problem)}</b>` : ''}:\n\n${escapeHtml(question)}\n\n` +
        `<a href="${escapeHtml(getWebUrl())}/questions">Answer</a>`
    ).catch((err) => console.warn('[questions] Telegram alert failed:', err?.message || err));
    return NextResponse.json(saved, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;
  const body = await req.json().catch(() => null);
  const id = cleanText(body?.id, 200);
  const reply = cleanText(body?.reply, 2000);
  if (!id || !reply) return NextResponse.json({ error: 'A question and an answer are required.' }, { status: 400 });
  try {
    const question = await serverStore.readState<StudentQuestion>(`question:${id}`);
    if (!question) return NextResponse.json({ error: 'Question not found' }, { status: 404 });
    const answered: StudentQuestion = { ...question, reply, repliedAt: new Date().toISOString() };
    await serverStore.writeState(`question:${id}`, answered);
    return NextResponse.json(answered);
  } catch (err) {
    return errorResponse(err);
  }
}
