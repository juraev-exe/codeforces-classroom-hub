import type { StudentData } from './server-store';

const DAY = 24 * 3600 * 1000;
const WORKING_DAYS = 3;
const UNSOLVED_DAYS = 14;
const STUCK_ATTEMPTS = 3;
// Not a wrong answer: still being judged, or never ran
const NOT_JUDGED = new Set(['TESTING', 'COMPILATION_ERROR', 'SKIPPED']);

export interface UnsolvedProblem {
  problemId: string;
  problemName: string;
  url: string | null;
  attempts: number;
  lastVerdict: string;
}

export interface StudentActivity {
  studentId: string;
  name: string;
  handle: string;
  className: string;
  avatar?: string;
  /** stuck: 3+ wrong tries on a problem lately. working: submitted lately. inactive: neither. */
  status: 'stuck' | 'working' | 'inactive';
  lastSubmissionAt: string | null;
  lastSyncedAt: string | null;
  solvedThisWeek: number;
  unsolved: UnsolvedProblem[];
  homework: { solved: number; total: number };
  openQuestions: number;
}

/** What one student has been doing, from the last 50 Codeforces submissions that are kept. */
export function getStudentActivity(
  student: StudentData,
  extra: Pick<StudentActivity, 'homework' | 'openQuestions'>,
  now = Date.now()
): StudentActivity {
  const submissions = (Array.isArray(student.submissions) ? student.submissions : [])
    .map((s: any) => ({ ...s, at: Date.parse(s?.submittedAt) }))
    .filter((s: any) => s.at > 0)
    .sort((a: any, b: any) => b.at - a.at);

  const problems = new Map<string, UnsolvedProblem & { lastAt: number; solvedAt: number }>();
  for (const s of submissions) {
    if (!s.verdict || NOT_JUDGED.has(s.verdict)) continue;
    const problem = problems.get(s.problemId) || {
      problemId: s.problemId,
      problemName: s.problemName || s.problemId,
      url: s.contestId && s.index
        ? `https://codeforces.com/${s.contestId >= 100000 ? 'gym' : 'contest'}/${s.contestId}/problem/${s.index}`
        : null,
      attempts: 0,
      lastVerdict: s.verdict,
      lastAt: s.at,
      solvedAt: 0,
    };
    if (s.verdict === 'OK') problem.solvedAt = Math.max(problem.solvedAt, s.at);
    else problem.attempts++;
    problems.set(s.problemId, problem);
  }

  const all = Array.from(problems.values());
  const unsolved = all
    .filter((p) => !p.solvedAt && now - p.lastAt < UNSOLVED_DAYS * DAY)
    .sort((a, b) => b.attempts - a.attempts)
    .map(({ lastAt, solvedAt, ...problem }) => problem);
  const lastAt = submissions[0]?.at;

  return {
    studentId: student.id,
    name: student.name,
    handle: student.codeforcesHandle,
    className: student.className || '',
    avatar: student.stats?.avatar,
    status: unsolved.some((p) => p.attempts >= STUCK_ATTEMPTS)
      ? 'stuck'
      : lastAt && now - lastAt < WORKING_DAYS * DAY
      ? 'working'
      : 'inactive',
    lastSubmissionAt: lastAt ? new Date(lastAt).toISOString() : null,
    lastSyncedAt: student.stats?.lastSyncedAt || null,
    solvedThisWeek: all.filter((p) => now - p.solvedAt < 7 * DAY).length,
    unsolved,
    ...extra,
  };
}
