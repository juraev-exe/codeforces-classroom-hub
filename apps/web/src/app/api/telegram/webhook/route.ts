import { NextResponse } from 'next/server';
import { getJoinCode, getWebhookSecret, requireAuth, secretsMatch } from '@/lib/auth';
import { serverStore, fetchCF, type RegistrationSession, type StudentData } from '@/lib/server-store';
import { diagnoseStudentSync } from '@/lib/ai-coach/ai-coach.service';
import {
  answerCallbackQuery,
  BOT_COMMANDS,
  buildProblemHint,
  buildStudentProgressData,
  callClassroomAI,
  escapeHtml,
  getBotToken,
  getDailyPotd,
  getTashkentDateParts,
  getWebUrl,
  isTeacherUser,
  normalizeProblemCode,
  parseIdList,
  sendHtmlMessage,
  telegramApi,
  webButton,
} from '@/lib/telegram-utils';

export const dynamic = 'force-dynamic';

function sessionKeyFor(chatId: number | string, fromId: string, isGroupChat: boolean): string {
  return isGroupChat && fromId ? `${chatId}:${fromId}` : String(chatId);
}

// The same rules as on the website: the roster is for the teacher, the class pages for its members
const TEACHER_ACTIONS = new Set(['/students', '/class', 'cb_students', 'cb_class']);
const MEMBER_ACTIONS = new Set([
  '/leaderboard', 'cb_leaderboard', '/homework', '/assignments', '/assignment', '/ps', 'cb_homework',
  '/ai', '/ask', '/hint', 'cb_hint', // these spend the paid AI credit
]);

async function refuseAction(chatId: number | string, action: string, isTeacher: boolean, isMember: boolean): Promise<boolean> {
  if (isTeacher || (!TEACHER_ACTIONS.has(action) && (isMember || !MEMBER_ACTIONS.has(action)))) return false;
  await sendHtmlMessage(
    chatId,
    TEACHER_ACTIONS.has(action)
      ? '🚫 Only the teacher can see the class list and analytics.'
      : '🚫 Only students of the class can see this. Join with the link from your teacher.'
  );
  return true;
}

/**
 * The class someone who is not the teacher may enrol in: the one whose code they sent, or the one of
 * the enrolment they already started with a code.
 */
async function findInvitedClass(sKey: string, fromId: string, code?: string): Promise<string | undefined> {
  if (code) {
    const limit = await serverStore.checkAndIncrementRateLimit(`invite:${fromId}`, 20);
    if (!limit.allowed) return undefined;
    return serverStore.getClassrooms().find((c) => secretsMatch(code.toUpperCase(), getJoinCode(c.id)))?.id;
  }
  return (await serverStore.getRegistrationSessionAsync(sKey))?.classId;
}

async function sendCodeNeededMsg(chatId: number | string) {
  await sendHtmlMessage(
    chatId,
    `🔑 <b>You need the class code to join.</b>\n\nAsk your teacher for it, then send:\n` +
      `<code>/join CLASSCODE your_codeforces_handle Your Name</code>\n\nOr open the invite link from your teacher.`
  );
}

async function buildAIClassroomContext(isTeacher: boolean): Promise<string> {
  const students = serverStore.getStudents();
  const leaderboard = serverStore.getLeaderboard();
  const settings = serverStore.getSettings();
  let contests: any[] = [];
  try {
    contests = await serverStore.getUpcomingContests();
  } catch {}
  const analytics = serverStore.getAnalytics();

  return `You are the dedicated AI Teaching & Development Assistant for Codeforces Classroom Hub, working with Coach ${settings.teacherName || 'Abubakr Juraev'} (@${settings.teacherHandle || 'AbubakrJ'}).
Classroom telemetry:
- Total Students Enrolled: ${students.length}
${isTeacher ? `- Students: ${students.map((s) => `@${s.codeforcesHandle} (${s.name}, Rating: ${s.stats?.rating || 0}, Solved: ${s.stats?.solvedCount || 0})`).join(', ')}
- Top Ranked: ${leaderboard.slice(0, 3).map((l) => `#${l.rank} ${l.name} (@${l.handle}, ${l.rating})`).join(', ')}` : '- The person asking is not the teacher. Say nothing about individual students.'}
- Next Upcoming Contests: ${contests.slice(0, 3).map((c) => c.name).join('; ')}
- Classroom Solved Problems: ${analytics.totalSolvedProblems}
- Classroom Average Rating: ${analytics.averageRating}

Instructions:
1. Help solve competitive programming problems (C++, Python, algorithms, math, data structures).
2. Provide curriculum advice, contest prep drills, and topic recommendations.
3. Keep replies concise, clear, and plain text (no markdown symbols needed).`;
}

function deterministicAIFallback(prompt: string, webUrl: string, isTeacher: boolean): string {
  const q = prompt.toLowerCase();

  if (isTeacher && (q.includes('top') || q.includes('best') || q.includes('winner') || q.includes('highest'))) {
    const lb = serverStore.getLeaderboard();
    if (lb.length === 0) {
      return 'No students are registered yet. Enroll using <code>/join &lt;handle&gt;</code>.';
    }
    const top = lb[0];
    return (
      `🏆 <b>Top Student in Classroom:</b>\n\n` +
      `🥇 <b>${escapeHtml(top.name)}</b> (@${escapeHtml(top.handle)})\n` +
      `⭐ Rating: <b>${top.rating}</b> (${escapeHtml(top.rankTitle)})\n` +
      `✅ Problems Solved: <b>${top.solvedCount}</b>\n\n` +
      `🌐 <a href="${escapeHtml(webUrl)}/leaderboard">View Leaderboard</a>`
    );
  }

  if (isTeacher && (q.includes('how many') || q.includes('total students') || q.includes('roster'))) {
    const students = serverStore.getStudents();
    return (
      `👥 <b>Classroom Status:</b> You currently have <b>${students.length}</b> student(s) enrolled.\n\n` +
      `🌐 <a href="${escapeHtml(webUrl)}/students">View Roster</a>`
    );
  }

  if (q.includes('weak') || q.includes('practice') || q.includes('study') || q.includes('recommend')) {
    const analytics = serverStore.getAnalytics();
    const weak = analytics.weakTopics || [];
    let msg = `💡 <b>AI Practice &amp; Study Recommendations:</b>\n\n`;
    if (isTeacher && weak.length > 0) {
      msg += `🎯 <b>Topics needing reinforcement:</b>\n`;
      weak.slice(0, 3).forEach((w: any) => {
        msg += `• <b>${escapeHtml(w.topic)}</b> (${w.successRate}% pass rate across ${w.totalAttempts} attempts)\n`;
      });
    } else {
      msg +=
        `• Focus on <b>Dynamic Programming (1D &amp; knapsack)</b>\n` +
        `• Practice <b>Binary Search on Answer</b>\n` +
        `• Drill <b>Graph BFS/DFS shortest paths</b>\n`;
    }
    msg += `\n📊 <a href="${escapeHtml(webUrl)}/analytics">View AI Insights on Dashboard</a>`;
    return msg;
  }

  if (q.includes('dp') || q.includes('dynamic programming')) {
    return (
      `💡 <b>Dynamic Programming Quick Guide</b>\n\n` +
      `1. <b>Define State:</b> What does <code>dp[i]</code> represent?\n` +
      `2. <b>Find Transition:</b> How does <code>dp[i]</code> build from smaller states?\n` +
      `3. <b>Base Case:</b> Set boundary values like <code>dp[0] = 0</code>.\n` +
      `4. <b>Order:</b> Compute dependencies before dependents.\n\n` +
      `Starter drills: CF 706B, CF 189A, CF 455A (try <code>/hint 189A</code>).`
    );
  }

  if (q.includes('segment tree') || q.includes('segtree')) {
    return (
      `🌲 <b>Segment Tree Quick Reference (C++)</b>\n\n` +
      `• Query: <code>O(log N)</code> | Point Update: <code>O(log N)</code> | Memory: <code>4 * N</code>\n\n` +
      `Use Segment Tree for min/max/gcd range queries or lazy propagation. For prefix sums + point updates, a <b>Fenwick Tree (BIT)</b> is simpler and faster.`
    );
  }

  return (
    `🤖 <b>Classroom AI Assistant</b>\n\n` +
    `Ask me things like:\n` +
    `• <i>"Who is leading the class?"</i>\n` +
    `• <i>"What topics should students practice next?"</i>\n` +
    `• <i>"Explain segment tree or dynamic programming"</i>\n\n` +
    `💡 Use <code>/hint 1352C</code> for step-by-step problem hints or <code>/me</code> for personal ZPD drills.`
  );
}

async function sendLeaderboardMsg(chatId: number | string, isGroupChat: boolean) {
  const webUrl = getWebUrl();
  const leaderboard = serverStore.getLeaderboard();
  if (leaderboard.length === 0) {
    await sendHtmlMessage(chatId, `ℹ️ Leaderboard is currently empty.`);
    return;
  }
  let msg = `🏆 <b>Classroom Standings &amp; Leaderboard</b>\n\n`;
  leaderboard.slice(0, 10).forEach((entry) => {
    const medal =
      entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `#${entry.rank}`;
    const delta = entry.recentRatingChange
      ? ` (${entry.recentRatingChange > 0 ? '+' : ''}${entry.recentRatingChange})`
      : '';
    msg +=
      `${medal} <b>${escapeHtml(entry.name)}</b> (<code>@${escapeHtml(entry.handle)}</code>)\n` +
      `   ⭐ Rating: <b>${entry.rating}</b>${escapeHtml(delta)} (${escapeHtml(entry.rankTitle)}) | Solved: ${entry.solvedCount}\n\n`;
  });
  msg += `🌐 <a href="${escapeHtml(webUrl)}/leaderboard">View Full Leaderboard</a>`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '⚡ Next Contest', callback_data: 'cb_next' },
          { text: '👥 Students Roster', callback_data: 'cb_students' },
        ],
        [webButton('🌐 Open Web Leaderboard ↗️', `${webUrl}/leaderboard`, !isGroupChat)],
      ],
    },
  });
}

async function sendNextContestMsg(chatId: number | string) {
  const contests = await serverStore.getUpcomingContests();
  if (contests.length === 0) {
    await sendHtmlMessage(chatId, `ℹ️ No upcoming contests found on Codeforces right now.`);
    return;
  }
  const nextContest = contests[0];
  const date = new Date(nextContest.startTime).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Tashkent',
    timeZoneName: 'short',
  });
  const totalMins = Math.max(0, Math.floor(-nextContest.relativeTimeSeconds / 60));
  const hoursLeft = Math.floor(totalMins / 60);
  const minutesLeft = totalMins % 60;
  const regUrl = `https://codeforces.com/contestRegistration/${nextContest.codeforcesContestId}`;

  const msg =
    `⚡ <b>Next Codeforces Contest Alert</b>\n\n` +
    `🏆 <b>${escapeHtml(nextContest.name)}</b>\n` +
    `⏰ <b>Start Time:</b> ${escapeHtml(date)}\n` +
    `⏳ <b>Countdown:</b> In <b>${hoursLeft}h ${minutesLeft}m</b>!\n` +
    `⏱ <b>Duration:</b> ${Math.round(nextContest.durationSeconds / 3600)} hour(s)\n\n` +
    `🔗 <a href="${escapeHtml(regUrl)}">Register on Codeforces</a>`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '📅 All Contests', callback_data: 'cb_contests' },
          { text: '🏆 Leaderboard', callback_data: 'cb_leaderboard' },
        ],
        [{ text: '🔗 Register on Codeforces ↗️', url: regUrl }],
      ],
    },
  });
}

async function sendContestsMsg(chatId: number | string, isGroupChat: boolean) {
  const webUrl = getWebUrl();
  const contests = await serverStore.getUpcomingContests();
  if (contests.length === 0) {
    await sendHtmlMessage(chatId, `ℹ️ No upcoming Codeforces rounds detected at the moment.`);
    return;
  }
  let msg = `📅 <b>Upcoming Codeforces Contests Schedule</b>\n\n`;
  contests.slice(0, 5).forEach((c, idx) => {
    const date = new Date(c.startTime).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Tashkent',
      timeZoneName: 'short',
    });
    const hoursLeft = Math.max(0, Math.floor(-c.relativeTimeSeconds / 3600));
    msg +=
      `${idx + 1}. <b>${escapeHtml(c.name)}</b>\n` +
      `   ⏰ Start: ${escapeHtml(date)} (in ~${hoursLeft}h)\n` +
      `   ⏱ Duration: ${Math.round(c.durationSeconds / 3600)}h\n\n`;
  });
  msg += `🌐 <a href="${escapeHtml(webUrl)}/contests">Register &amp; View Schedule</a>`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [{ text: '⚡ Nearest Contest', callback_data: 'cb_next' }],
        [webButton('🌐 View On Dashboard ↗️', `${webUrl}/contests`, !isGroupChat)],
      ],
    },
  });
}

async function sendStudentsMsg(chatId: number | string, isGroupChat: boolean) {
  const webUrl = getWebUrl();
  const students = serverStore.getStudents();
  if (students.length === 0) {
    await sendHtmlMessage(
      chatId,
      `ℹ️ No students registered in the classroom yet.\n\nSend <code>/join &lt;cf_handle&gt;</code> to enroll!`
    );
    return;
  }
  let msg = `👥 <b>Enrolled Classroom Students (${students.length})</b>\n\n`;
  students.slice(0, 25).forEach((s, idx) => {
    const rating = s.stats?.rating || 'Unrated';
    const rank = s.stats?.rank || 'unrated';
    const solved = s.stats?.solvedCount || 0;
    msg +=
      `${idx + 1}. <b>${escapeHtml(s.name)}</b> (<code>@${escapeHtml(s.codeforcesHandle)}</code>)\n` +
      `   ⭐ Rating: ${escapeHtml(rating)} (${escapeHtml(rank)}) | Solved: ${solved}\n\n`;
  });
  msg += `🌐 <a href="${escapeHtml(webUrl)}/students">View Roster on Dashboard</a>`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🏆 Leaderboard', callback_data: 'cb_leaderboard' },
          { text: '➕ How to Join', callback_data: 'cb_join' },
        ],
        [webButton('🌐 View Student Profiles ↗️', `${webUrl}/students`, !isGroupChat)],
      ],
    },
  });
}

async function sendCoachProfileMsg(chatId: number | string, isGroupChat: boolean) {
  const webUrl = getWebUrl();
  const data = await serverStore.getTeacherDashboard();
  const t = data.teacher;
  const msg =
    `👨‍🏫 <b>Teacher &amp; Coach Profile: ${escapeHtml(t.name)}</b> (<code>@${escapeHtml(t.handle)}</code>)\n` +
    `<i>${escapeHtml(t.title || 'Lead Algorithms & CP Coach')}</i>\n\n` +
    `⭐ <b>Codeforces Rating:</b> ${t.rating} (${escapeHtml(t.rank)})\n` +
    `🏆 <b>Max Rating:</b> ${t.maxRating} (${escapeHtml(t.maxRank)})\n` +
    `🎯 <b>Problems Solved:</b> ${t.totalSolved}\n` +
    `📊 <b>Contests Attended:</b> ${t.totalContests}\n\n` +
    (t.acmp?.id
      ? `🏅 <b>ACMP.ru Rating:</b> ${t.acmp.rating} (Solved: ${t.acmp.solvedCount})\n\n`
      : '') +
    `🌐 <a href="${escapeHtml(webUrl)}">View Web Dashboard</a>`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '👥 Classroom Roster', callback_data: 'cb_students' },
          { text: '🏆 Leaderboard', callback_data: 'cb_leaderboard' },
        ],
        [webButton('🌐 Open Coach Profile ↗️', webUrl, !isGroupChat)],
      ],
    },
  });
}

async function sendClassOverviewMsg(chatId: number | string, isGroupChat: boolean) {
  const webUrl = getWebUrl();
  const summary = serverStore.getAnalytics();
  const msg =
    `🏫 <b>Classroom Analytics Overview</b>\n\n` +
    `👥 <b>Total Students:</b> ${summary.totalStudents} (${summary.activeStudents} active)\n` +
    `📈 <b>Average Rating:</b> ${summary.averageRating}\n` +
    `🎯 <b>Median Rating:</b> ${summary.medianRating}\n` +
    `🌟 <b>Highest Rating:</b> ${summary.highestRating}\n` +
    `📉 <b>Lowest Rating:</b> ${summary.lowestRating}\n` +
    `✅ <b>Total Solved Problems:</b> ${summary.totalSolvedProblems}\n` +
    `📊 <b>Avg Solved Per Student:</b> ${summary.averageSolvedProblems}\n` +
    `🏆 <b>Total Contests Attended:</b> ${summary.totalContestsParticipated}\n\n` +
    `🌐 <a href="${escapeHtml(webUrl)}/analytics">View Live Analytics</a>`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🏆 Leaderboard', callback_data: 'cb_leaderboard' },
          { text: '👥 Students', callback_data: 'cb_students' },
        ],
        [webButton('🌐 Open Live Analytics ↗️', `${webUrl}/analytics`, !isGroupChat)],
      ],
    },
  });
}

async function sendPotdMsg(chatId: number | string, isGroupChat: boolean) {
  const settings = serverStore.getSettings();
  const { dateStr } = getTashkentDateParts();
  const p = getDailyPotd(settings.potdRatingTarget || 'all', dateStr);

  const msg =
    `💡 <b>Daily Problem of the Day (${escapeHtml(dateStr)})</b>\n` +
    `🏫 <i>${escapeHtml(settings.academyName || 'Codeforces Classroom Hub')}</i>\n\n` +
    `🎯 <b>${escapeHtml(p.key)} — ${escapeHtml(p.name)}</b>\n` +
    `★ <b>Difficulty Rating:</b> <code>${p.rating}</code>\n` +
    `🏷️ <b>Topic Tags:</b> ${p.tags.map((t) => `<code>${escapeHtml(t)}</code>`).join(', ')}\n\n` +
    `Solve this problem today and tap <b>Verify My Solve</b> to build your daily streak! 🚀`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🚀 Solve on Codeforces ↗️', url: p.url },
          {
            text: '✅ Verify My Solve',
            callback_data: `cb_potd_verify:${p.contestId}:${p.index}:${dateStr}`,
          },
        ],
        [
          { text: '💡 Hint 1', callback_data: `cb_hint:${p.key}:1` },
          { text: '🏆 Leaderboard', callback_data: 'cb_leaderboard' },
        ],
      ],
    },
  });
}

async function sendHomeworkMsg(chatId: number | string, isGroupChat: boolean) {
  const webUrl = getWebUrl();
  const assignments = serverStore.getAssignments();
  if (assignments.length === 0) {
    await sendHtmlMessage(
      chatId,
      `ℹ️ No active problem sets assigned yet.\n\n🌐 <a href="${escapeHtml(webUrl)}/assignments">View Hub</a>`
    );
    return;
  }

  let msg = `📚 <b>Classroom Problem Sets &amp; Homework</b>\n\n`;
  assignments.slice(0, 4).forEach((a, idx) => {
    const daysLeft = Math.ceil((new Date(a.dueDate).getTime() - Date.now()) / (1000 * 3600 * 24));
    const dueText = daysLeft < 0 ? '⚠️ Past Due' : `⏰ ${daysLeft}d left`;
    const probList = a.problems
      .map((p) => `• <a href="${escapeHtml(p.url)}">${escapeHtml(p.id)} — ${escapeHtml(p.name)}</a>`)
      .join('\n');
    msg +=
      `<b>${idx + 1}. ${escapeHtml(a.title)}</b> (${escapeHtml(dueText)})\n` +
      `📊 Progress: <b>${a.completionRate}%</b>\n` +
      `${probList}\n\n`;
  });
  msg += `🌐 <a href="${escapeHtml(webUrl)}/assignments">Open Problem Sets Manager</a>`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [
          webButton('📚 View Problem Sets ↗️', `${webUrl}/assignments`, !isGroupChat),
          { text: '🏆 Leaderboard', callback_data: 'cb_leaderboard' },
        ],
      ],
    },
  });
}

async function sendProgressMsg(
  chatId: number | string,
  targetHandle: string | undefined,
  callerStudent: StudentData | null,
  isGroupChat: boolean
) {
  const webUrl = getWebUrl();
  let student: any = null;

  if (targetHandle) {
    const clean = targetHandle.replace(/^@/, '').trim();
    student = serverStore
      .getStudents()
      .find((s) => s.codeforcesHandle.toLowerCase() === clean.toLowerCase());

    if (!student) {
      // Live Codeforces lookup fallback for non-enrolled handle
      try {
        const users = await fetchCF<any[]>('user.info', { handles: clean });
        if (!users || users.length === 0) {
          await sendHtmlMessage(chatId, `❌ Codeforces handle <code>@${escapeHtml(clean)}</code> not found.`);
          return;
        }
        const u = users[0];
        const [subs, ratingChanges] = await Promise.all([
          fetchCF<any[]>('user.status', { handle: u.handle, from: '1', count: '100' }).catch(() => []),
          fetchCF<any[]>('user.rating', { handle: u.handle }).catch(() => []),
        ]);
        const solvedSet = new Set<string>();
        subs.forEach((s: any) => {
          if (s.verdict === 'OK' && s.problem) {
            solvedSet.add(`${s.problem.contestId}-${s.problem.index}`);
          }
        });
        student = {
          id: '',
          name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.handle,
          codeforcesHandle: u.handle,
          potdStreak: 0,
          stats: {
            rating: u.rating || 0,
            maxRating: u.maxRating || 0,
            rank: u.rank || 'unrated',
            solvedCount: solvedSet.size,
          },
          submissions: subs.map((s: any) => ({
            contestId: s.problem?.contestId,
            index: s.problem?.index,
            tags: s.problem?.tags || [],
            verdict: s.verdict,
            submittedAt: new Date((s.creationTimeSeconds || 0) * 1000).toISOString(),
          })),
          contestParticipations: ratingChanges,
        };
      } catch (err: any) {
        await sendHtmlMessage(chatId, `❌ Lookup error: ${escapeHtml(err.message)}`);
        return;
      }
    }
  } else {
    student = callerStudent;
  }

  if (!student) {
    await sendHtmlMessage(
      chatId,
      `ℹ️ Usage: <code>/progress &lt;codeforces_handle&gt;</code>\n\nOr enroll with <code>/join</code> so <code>/me</code> and <code>/progress</code> work automatically!`
    );
    return;
  }

  const p = buildStudentProgressData(student);
  const deltaBadge =
    p.latestRatingDelta === null
      ? ''
      : ` (${p.latestRatingDelta >= 0 ? '+' : ''}${p.latestRatingDelta} last round)`;

  let msg =
    `📈 <b>Progress &amp; Coaching Report: ${escapeHtml(student.name)}</b> (<code>@${escapeHtml(student.codeforcesHandle)}</code>)\n\n` +
    `⭐ <b>Rating:</b> <b>${p.currentRating || 'Unrated'}</b> (${escapeHtml(p.rank)})${escapeHtml(deltaBadge)}\n` +
    `🏆 <b>Peak Rating:</b> ${p.maxRating || 'N/A'}\n` +
    `✅ <b>Total Solved:</b> ${p.totalSolved} | <b>7d:</b> ${p.solved7d} | <b>30d:</b> ${p.solved30d}\n` +
    `🎯 <b>Recent Accuracy:</b> ${p.accuracyRate}% (${p.totalTrackedSubs} subs)\n` +
    `🔥 <b>POTD Streak:</b> ${student.potdStreak || 0} day(s)\n`;

  if (p.recentContests.length > 0) {
    msg += `\n🏁 <b>Recent Contests:</b>\n`;
    p.recentContests.slice(0, 3).forEach((c) => {
      const d = c.delta >= 0 ? `+${c.delta}` : `${c.delta}`;
      msg += `• ${escapeHtml(c.contestName)}: #${c.rank} (${c.oldRating} → <b>${c.newRating}</b>, <b>${d}</b>)\n`;
    });
  }

  if (p.weakTopics.length > 0) {
    msg += `\n⚠️ <b>Focus Areas (Lowest Pass Rate):</b>\n`;
    p.weakTopics.forEach((w) => {
      msg += `• <code>${escapeHtml(w.tag)}</code>: ${w.accuracy}% (${w.solved}/${w.attempted})\n`;
    });
  }

  const recs = [
    { label: 'Warmup', item: p.recommendations.warmup },
    { label: 'Target', item: p.recommendations.target },
    { label: 'Stretch', item: p.recommendations.stretch },
  ].filter((r) => r.item);

  const hintButtons: any[] = [];
  if (recs.length > 0) {
    msg += `\n🎯 <b>Recommended ZPD Practice:</b>\n`;
    recs.forEach((r) => {
      const prob = r.item!;
      msg += `• <b>${r.label} (${prob.rating}):</b> <a href="${escapeHtml(prob.url)}">${escapeHtml(prob.key)} — ${escapeHtml(prob.name)}</a>\n`;
      hintButtons.push({ text: `💡 Hint ${prob.key}`, callback_data: `cb_hint:${prob.key}:1` });
    });
  }

  const inline_keyboard: any[] = [];
  if (hintButtons.length > 0) inline_keyboard.push(hintButtons);
  if (student.id) {
    inline_keyboard.push([
      webButton('👤 Open Full Profile ↗️', `${webUrl}/students/${student.id}`, !isGroupChat),
    ]);
  }

  await sendHtmlMessage(chatId, msg, inline_keyboard.length > 0 ? { reply_markup: { inline_keyboard } } : {});
}

async function sendCoachDiagnosticMsg(
  chatId: number | string,
  targetHandle: string | undefined,
  callerStudent: StudentData | null,
  isGroupChat: boolean
) {
  const webUrl = getWebUrl();
  let student: any = null;

  if (targetHandle) {
    const clean = targetHandle.replace(/^@/, '').trim();
    student = serverStore
      .getStudents()
      .find((s) => s.codeforcesHandle.toLowerCase() === clean.toLowerCase());

    if (!student) {
      try {
        const users = await fetchCF<any[]>('user.info', { handles: clean });
        if (!users || users.length === 0) {
          await sendHtmlMessage(
            chatId,
            `❌ Codeforces handle <code>@${escapeHtml(clean)}</code> not found.`
          );
          return;
        }
        const u = users[0];
        const [subs, ratingChanges] = await Promise.all([
          fetchCF<any[]>('user.status', { handle: u.handle, from: '1', count: '100' }).catch(() => []),
          fetchCF<any[]>('user.rating', { handle: u.handle }).catch(() => []),
        ]);
        const solvedSet = new Set<string>();
        subs.forEach((s: any) => {
          if (s.verdict === 'OK' && s.problem) {
            solvedSet.add(`${s.problem.contestId}-${s.problem.index}`);
          }
        });
        student = {
          id: '',
          name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.handle,
          codeforcesHandle: u.handle,
          stats: {
            rating: u.rating || 0,
            maxRating: u.maxRating || 0,
            rank: u.rank || 'unrated',
            solvedCount: solvedSet.size,
            contestCount: ratingChanges.length,
          },
          submissions: subs.map((s: any) => ({
            contestId: s.problem?.contestId,
            index: s.problem?.index,
            rating: s.problem?.rating,
            tags: s.problem?.tags || [],
            verdict: s.verdict,
            submittedAt: new Date((s.creationTimeSeconds || 0) * 1000).toISOString(),
          })),
          contestParticipations: ratingChanges,
        };
      } catch (err: any) {
        await sendHtmlMessage(chatId, `❌ AI Coach lookup error: ${escapeHtml(err.message)}`);
        return;
      }
    }
  } else {
    student = callerStudent;
  }

  if (!student) {
    await sendHtmlMessage(
      chatId,
      `ℹ️ Usage: <code>/coach &lt;codeforces_handle&gt;</code> or <code>/recommend &lt;codeforces_handle&gt;</code>\n\nOr enroll with <code>/join</code> so <code>/coach</code> diagnoses your profile automatically!`
    );
    return;
  }

  const diag = diagnoseStudentSync(student);
  const delta = diag.momentum?.ratingDeltaLast5 ?? 0;
  const deltaStr = delta >= 0 ? `+${delta}` : `${delta}`;
  const errorModeMap: Record<string, string> = {
    tle_heavy: `TLE-Heavy (${diag.momentum?.tleRate ?? 0}% TLE — watch time complexity)`,
    wa_early: `WA-Early (${diag.momentum?.waRate ?? 0}% WA — dry-run edge cases)`,
    balanced: 'Balanced verdict mix',
    none: 'Clean solve record',
  };

  let msg =
    `🧠 <b>AI Coach Diagnostic: ${escapeHtml(diag.name)}</b> (<code>@${escapeHtml(diag.handle)}</code>)\n\n` +
    `⭐ <b>Rating:</b> <b>${diag.currentRating || 'Unrated (800 ZPD baseline)'}</b> | <b>Trend:</b> <code>${escapeHtml(diag.performanceTrend)}</code>\n` +
    `📈 <b>Momentum (Last 5):</b> ${escapeHtml(deltaStr)} (slope ${diag.momentum?.ratingSlopePerContest ?? 0}/round)\n` +
    `✅ <b>Recent Velocity:</b> 7d: <b>${diag.momentum?.solved7d ?? 0}</b> | 14d: <b>${diag.momentum?.solved14d ?? 0}</b> | 30d: <b>${diag.momentum?.solved30d ?? 0}</b>\n` +
    `🩺 <b>Error Profile:</b> ${escapeHtml(errorModeMap[diag.momentum?.primaryErrorMode || 'none'])}\n`;

  if (diag.weaknesses.length > 0) {
    msg += `\n⚠️ <b>Bayesian Weak Topics (Difficulty-Adjusted):</b>\n`;
    diag.weaknesses.slice(0, 3).forEach((w) => {
      msg += `• <code>${escapeHtml(w.topic)}</code> [${escapeHtml(w.severity.toUpperCase())}] — ${w.successRate}% pass (${w.solvedCount}/${w.totalAttempts})\n`;
    });
  }

  const tierPicks: Array<{ tier: 'warmup' | 'target' | 'stretch'; label: string }> = [
    { tier: 'warmup', label: 'Warmup' },
    { tier: 'target', label: 'Target' },
    { tier: 'stretch', label: 'Stretch' },
  ];
  const hintButtons: any[] = [];
  const chosenRecs = tierPicks
    .map(({ tier, label }) => ({
      label,
      rec: diag.recommendations.find((r) => r.difficultyTier === tier),
    }))
    .filter((x) => x.rec);

  if (chosenRecs.length > 0) {
    msg += `\n🎯 <b>3-Tier ZPD Practice Recommendations:</b>\n`;
    for (const { label, rec } of chosenRecs) {
      const p = rec!;
      msg += `• <b>${label} (${p.rating}):</b> <a href="${escapeHtml(p.url)}">${escapeHtml(p.problemId)} — ${escapeHtml(p.name)}</a>\n  <i>${escapeHtml(p.reason)}</i>\n`;
      hintButtons.push({ text: `💡 Hint ${p.problemId}`, callback_data: `cb_hint:${p.problemId}:1` });
    }
  }

  const inline_keyboard: any[] = [];
  if (hintButtons.length > 0) inline_keyboard.push(hintButtons);
  if (student.id) {
    inline_keyboard.push([
      webButton('👤 Open Full Profile ↗️', `${webUrl}/students/${student.id}`, !isGroupChat),
    ]);
  }

  await sendHtmlMessage(
    chatId,
    msg,
    inline_keyboard.length > 0 ? { reply_markup: { inline_keyboard } } : {}
  );
}

async function startRegistration(
  chatId: number | string,
  fromId: string,
  isGroupChat: boolean,
  candidateName?: string,
  classId?: string
) {
  const webUrl = getWebUrl();
  const sKey = sessionKeyFor(chatId, fromId, isGroupChat);
  await serverStore.setRegistrationSessionAsync(sKey, {
    step: 'waiting_name',
    name: candidateName && candidateName !== 'Coder' ? candidateName : undefined,
    classId,
    updatedAt: Date.now(),
  });

  const msg =
    `📝 <b>Student Registration — Step 1 of 3: Full Name</b>\n\n` +
    `Welcome! Let's enroll you in Coach Abubakr's Algorithms classroom.\n\n` +
    `🌐 <b>Platform:</b> ${escapeHtml(webUrl)}\n\n` +
    `👤 <b>Please reply with your First &amp; Last Name:</b>\n` +
    `<i>Example: <code>Sardor Umarov</code> or <code>Gennady Korotkevich</code></i>\n\n` +
    `<i>(Send /cancel at any time to abort)</i>`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [{ text: '❌ Cancel Registration', callback_data: 'cb_reg_cancel' }],
        [webButton('🌐 1-Click Web Join Portal ↗️', `${webUrl}/join`, !isGroupChat)],
      ],
    },
  });
}

async function sendConfirmationCard(chatId: number | string, session: RegistrationSession) {
  const webUrl = getWebUrl();
  const u = session.cfUser || {};
  const rating = u.rating !== undefined ? u.rating : 0;
  const rank = u.rank || 'unrated';
  const maxRating = u.maxRating !== undefined ? u.maxRating : 'N/A';
  const solved = session.solvedCount || 0;
  const ageText = session.age ? `${session.age} years old` : 'Not specified';

  const classes = serverStore.getClassrooms();
  const targetClass = classes.find((c) => c.id === session.classId) || classes[0];

  const msg =
    `📋 <b>Classroom Enrollment Confirmation</b>\n\n` +
    `Please review your details before final registration:\n\n` +
    `👤 <b>Full Name:</b> ${escapeHtml(session.name)}\n` +
    `🎯 <b>Codeforces Handle:</b> <code>@${escapeHtml(session.codeforcesHandle)}</code>\n` +
    `🎂 <b>Age:</b> ${escapeHtml(ageText)}\n` +
    `⭐ <b>Live Rating:</b> <b>${escapeHtml(rating)}</b> (${escapeHtml(rank)})\n` +
    `🏆 <b>Peak Rating:</b> <b>${escapeHtml(maxRating)}</b>\n` +
    `✅ <b>Problems Solved:</b> <b>${solved}</b>\n` +
    `🏫 <b>Classroom:</b> ${escapeHtml(targetClass?.name || 'Algorithms & Competitive Programming 2026')}\n\n` +
    `Tap <b>Confirm &amp; Enroll</b> below to finalize:\n` +
    `🌐 ${escapeHtml(webUrl)}`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '✅ Confirm & Enroll', callback_data: 'cb_reg_confirm' },
          { text: '✏️ Edit / Start Over', callback_data: 'cb_reg_restart' },
        ],
        [{ text: '❌ Cancel', callback_data: 'cb_reg_cancel' }],
      ],
    },
  });
}

async function finalizeRegistration(
  chatId: number | string,
  fromId: string,
  fromUsername: string | undefined,
  isGroupChat: boolean,
  isTeacherCaller: boolean
) {
  const webUrl = getWebUrl();
  const sKey = sessionKeyFor(chatId, fromId, isGroupChat);
  const session = await serverStore.getRegistrationSessionAsync(sKey);
  if (!session || !session.name || !session.codeforcesHandle) {
    await sendHtmlMessage(
      chatId,
      `⚠️ No pending registration found. Tap below or send <code>/join</code> to start:`,
      {
        reply_markup: {
          inline_keyboard: [[{ text: '📝 Start Registration', callback_data: 'cb_register_start' }]],
        },
      }
    );
    return;
  }

  if (!isTeacherCaller && !session.classId) {
    await sendCodeNeededMsg(chatId);
    return;
  }

  const existingStudents = serverStore.getStudents();
  const already = existingStudents.find(
    (s) => s.codeforcesHandle.toLowerCase() === session.codeforcesHandle!.toLowerCase()
  );
  if (already) {
    await serverStore.clearRegistrationSessionAsync(sKey);
    await sendHtmlMessage(
      chatId,
      `ℹ️ <b>@${escapeHtml(session.codeforcesHandle)}</b> (${escapeHtml(already.name)}) is already enrolled!\n\n` +
        `🔗 <a href="${escapeHtml(webUrl)}/students/${escapeHtml(already.id)}">View Student Profile</a>`
    );
    return;
  }

  const classes = serverStore.getClassrooms();
  const targetClass = classes.find((c) => c.id === session.classId) || classes[0];

  try {
    const newStudent = await serverStore.addStudent({
      name: session.name,
      codeforcesHandle: session.codeforcesHandle,
      classId: targetClass.id,
      group: 'Standard',
      age: session.age,
      telegramChatId: !isGroupChat ? fromId || chatId : undefined,
      telegramUsername: !isGroupChat ? fromUsername : undefined,
    });

    await serverStore.clearRegistrationSessionAsync(sKey);

    const stats = newStudent.stats;
    const rating = stats?.rating || 0;
    const rank = stats?.rank || 'unrated';
    const solved = stats?.solvedCount || 0;
    const ageStr = newStudent.age ? ` | Age: ${newStudent.age}` : '';

    const successMsg =
      `🎉 <b>Congratulations, ${escapeHtml(newStudent.name)}!</b> 🚀\n\n` +
      `You are officially enrolled in <b>${escapeHtml(targetClass.name)}</b>!\n\n` +
      `👤 <b>Student:</b> ${escapeHtml(newStudent.name)}${escapeHtml(ageStr)}\n` +
      `🎯 <b>Codeforces Handle:</b> <code>@${escapeHtml(newStudent.codeforcesHandle)}</code>\n` +
      `⭐ <b>Rating:</b> <b>${rating}</b> (${escapeHtml(rank)})\n` +
      `✅ <b>Problems Solved:</b> <b>${solved}</b>\n\n` +
      `Your contest solutions, rating changes, and daily POTD streaks are now tracked live!\n\n` +
      `🌐 <a href="${escapeHtml(webUrl)}/students/${escapeHtml(newStudent.id)}">Open My Profile</a>`;

    await sendHtmlMessage(chatId, successMsg, {
      reply_markup: {
        inline_keyboard: [
          [
            webButton('👤 My Profile & Stats ↗️', `${webUrl}/students/${newStudent.id}`, !isGroupChat),
            { text: '🏆 Live Leaderboard', callback_data: 'cb_leaderboard' },
          ],
          [
            { text: '⚡ Next Contest', callback_data: 'cb_next' },
            { text: '💡 Problem of the Day', callback_data: 'cb_potd' },
          ],
        ],
      },
    });

    // Notify Coach when a non-teacher registers
    if (!isTeacherCaller) {
      const botConfig = await serverStore.getBotConfig();
      const settings = serverStore.getSettings();
      const adminTargets = Array.from(
        new Set([
          ...parseIdList(process.env.TELEGRAM_ADMIN_IDS),
          ...parseIdList(settings.telegramAdminIds),
          ...(botConfig.adminIds || []),
        ])
      );
      const notifyHtml =
        `🆕 <b>New Student Enrolled via Telegram</b>\n\n` +
        `👤 <b>Name:</b> ${escapeHtml(newStudent.name)}${escapeHtml(ageStr)}\n` +
        `🎯 <b>Handle:</b> <code>@${escapeHtml(newStudent.codeforcesHandle)}</code>\n` +
        `⭐ <b>Rating:</b> ${rating} (${escapeHtml(rank)}) | Solved: ${solved}\n` +
        (fromUsername ? `💬 <b>Telegram:</b> @${escapeHtml(fromUsername)}\n` : '') +
        `\n🌐 <a href="${escapeHtml(webUrl)}/students/${escapeHtml(newStudent.id)}">View Student</a>`;

      for (const adminId of adminTargets) {
        if (String(adminId) === String(chatId)) continue;
        await sendHtmlMessage(adminId, notifyHtml, {
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: `🗑️ Remove @${newStudent.codeforcesHandle}`,
                  callback_data: `cb_admin_reject:${newStudent.codeforcesHandle}`,
                },
              ],
            ],
          },
        });
      }
    }
  } catch (err: any) {
    await sendHtmlMessage(chatId, `❌ Failed to enroll: ${escapeHtml(err.message)}`);
  }
}

async function sendJoinGuideMsg(chatId: number | string, isGroupChat: boolean) {
  const webUrl = getWebUrl();
  const msg =
    `➕ <b>How to Enroll in Codeforces Classroom Hub</b>\n\n` +
    `🌐 <b>Platform:</b> ${escapeHtml(webUrl)}\n\n` +
    `<b>Option 1: Guided Chat Registration (Recommended)</b>\n` +
    `Tap <b>📝 Start Registration Now</b> below to enter Name, Handle/Link, and Age.\n\n` +
    `<b>Option 2: 1-Line Command</b>\n` +
    `Send: <code>/join &lt;class_code&gt; &lt;handle_or_link&gt; [Full Name] [Age]</code>\n` +
    `<i>Example:</i> <code>/join CLASSCODE tourist Gennady Korotkevich 29</code>\n` +
    `Your teacher gives you the class code.\n\n` +
    `<b>Option 3: 1-Click Web Portal</b>\n` +
    `Visit: <a href="${escapeHtml(webUrl)}/join">${escapeHtml(webUrl)}/join</a>`;

  await sendHtmlMessage(chatId, msg, {
    reply_markup: {
      inline_keyboard: [
        [{ text: '📝 Start Registration Now', callback_data: 'cb_register_start' }],
        [webButton('🌐 Open Web Join Portal ↗️', `${webUrl}/join`, !isGroupChat)],
        [{ text: '🏆 View Leaderboard', callback_data: 'cb_leaderboard' }],
      ],
    },
  });
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action');
  if (action) {
    const authError = requireAuth(req);
    if (authError) return authError;
  }

  const webUrl = getWebUrl();
  const token = getBotToken(serverStore.getSettings().telegramBotToken);
  if (action && !token) {
    return NextResponse.json({ error: 'Telegram bot token is not configured.' }, { status: 503 });
  }

  if (action === 'set') {
    const customUrl = searchParams.get('url');
    const webhookUrl = customUrl || `${webUrl}/api/telegram/webhook`;
    const setRes = await telegramApi(
      'setWebhook',
      {
        url: webhookUrl,
        allowed_updates: ['message', 'callback_query'],
        secret_token: getWebhookSecret(token),
      },
      token
    );
    const cmdRes = await telegramApi('setMyCommands', { commands: BOT_COMMANDS }, token);
    return NextResponse.json({
      success: setRes.ok,
      webhookUrl,
      telegram: setRes,
      commandsSynced: cmdRes.ok,
    });
  }

  if (action === 'commands') {
    const cmdRes = await telegramApi('setMyCommands', { commands: BOT_COMMANDS }, token);
    return NextResponse.json({ success: cmdRes.ok, telegram: cmdRes });
  }

  if (action === 'delete' || action === 'unset') {
    const res = await telegramApi('deleteWebhook', {}, token);
    return NextResponse.json({ success: res.ok, telegram: res });
  }

  if (action === 'info') {
    const [infoRes, cronHealth, botConfig] = await Promise.all([
      telegramApi('getWebhookInfo', {}, token),
      serverStore.getBotState<any>('cron_health'),
      serverStore.getBotConfig(),
    ]);
    const settings = serverStore.getSettings();
    const adminCount = new Set([
      ...parseIdList(process.env.TELEGRAM_ADMIN_IDS),
      ...parseIdList(settings.telegramAdminIds),
      ...(botConfig.adminIds || []),
    ]).size;

    return NextResponse.json({
      ...infoRes,
      cronHealth,
      linkedGroupsCount: (botConfig.groupIds || []).length,
      adminIdsCount: adminCount,
    });
  }

  return NextResponse.json({
    status: 'Telegram webhook endpoint active',
    bot: '@CodeForcesStudents_Bot',
    cloudUrl: `${webUrl}/api/telegram/webhook`,
  });
}

export async function POST(req: Request) {
  try {
    const webhookSecret = getWebhookSecret(getBotToken(serverStore.getSettings().telegramBotToken));
    if (!secretsMatch(req.headers.get('x-telegram-bot-api-secret-token'), webhookSecret)) {
      return NextResponse.json({ error: 'Unauthorized webhook request' }, { status: 401 });
    }

    const update = await req.json();
    const webUrl = getWebUrl();

    // Sync students + durable bot_config from Supabase cloud
    await serverStore.syncFromSupabase();
    const botConfig = await serverStore.getBotConfig();
    const settings = serverStore.getSettings();
    const mergedAdminIds = Array.from(
      new Set([
        ...parseIdList(process.env.TELEGRAM_ADMIN_IDS),
        ...parseIdList(settings.telegramAdminIds),
        ...(botConfig.adminIds || []),
      ])
    );
    const teacherHandle = (settings.teacherHandle || 'AbubakrJ').replace(/^@/, '').trim();
    const students = serverStore.getStudents();

    const resolveIdentity = async (fromObj: any, chatObj: any) => {
      const fromId = String(fromObj?.id || '');
      const fromUsername = String(fromObj?.username || '').replace(/^@/, '').trim();
      const firstName = String(fromObj?.first_name || 'Coder');
      const isGroupChat = ['group', 'supergroup'].includes(chatObj?.type);

      const isTeacher = isTeacherUser({
        fromId,
        fromUsername,
        adminIds: mergedAdminIds,
        teacherHandle,
      });

      // Auto-persist numeric Coach chat ID when verified via exact Telegram username match
      if (
        isTeacher &&
        fromId &&
        fromUsername.toLowerCase() === teacherHandle.toLowerCase() &&
        !botConfig.adminIds.includes(fromId)
      ) {
        const nextAdmins = Array.from(new Set([...botConfig.adminIds, fromId]));
        await serverStore.saveBotConfig({ adminIds: nextAdmins }).catch(() => {}); // logged; must not stop the bot
        if (!mergedAdminIds.includes(fromId)) mergedAdminIds.push(fromId);
      }

      const enrolledStudent =
        students.find((s) => s.telegramChatId && String(s.telegramChatId) === fromId) ||
        students.find(
          (s) =>
            fromUsername &&
            s.telegramUsername &&
            s.telegramUsername.toLowerCase() === fromUsername.toLowerCase()
        ) ||
        null;

      if (enrolledStudent && !isGroupChat && fromId && !enrolledStudent.telegramChatId) {
        await serverStore.linkStudentTelegram(enrolledStudent.id, fromId, fromUsername || undefined);
      }

      return { fromId, fromUsername, firstName, isGroupChat, isTeacher, enrolledStudent };
    };

    // 1. Interactive Inline Keyboard Callbacks
    if (update.callback_query) {
      const cb = update.callback_query;
      const callbackId = cb.id;
      const chatId = cb.message?.chat?.id || cb.from?.id;
      const data: string = String(cb.data || '');
      const { fromId, fromUsername, firstName, isGroupChat, isTeacher, enrolledStudent } =
        await resolveIdentity(cb.from, cb.message?.chat);
      const sKey = sessionKeyFor(chatId, fromId, isGroupChat);

      if (await refuseAction(chatId, data.split(':')[0], isTeacher, Boolean(enrolledStudent) || botConfig.groupIds.includes(String(chatId)))) {
        await answerCallbackQuery(callbackId);
      } else if (data === 'cb_register_start' || data === 'cb_reg_restart') {
        await answerCallbackQuery(callbackId);
        const classId = await findInvitedClass(sKey, fromId);
        if (isTeacher || classId) await startRegistration(chatId, fromId, isGroupChat, firstName, classId);
        else await sendCodeNeededMsg(chatId);
      } else if (data === 'cb_reg_confirm') {
        await answerCallbackQuery(callbackId);
        await finalizeRegistration(chatId, fromId, fromUsername || undefined, isGroupChat, isTeacher);
      } else if (data === 'cb_reg_cancel') {
        await answerCallbackQuery(callbackId, 'Registration canceled');
        await serverStore.clearRegistrationSessionAsync(sKey);
        await sendHtmlMessage(
          chatId,
          `❌ Registration canceled.\n\nSend <code>/start</code> at any time to return to the menu.\n🌐 <a href="${escapeHtml(webUrl)}">Platform Dashboard</a>`
        );
      } else if (data === 'cb_reg_skip_age') {
        await answerCallbackQuery(callbackId);
        const session = await serverStore.getRegistrationSessionAsync(sKey);
        if (session) {
          session.age = undefined;
          session.step = 'waiting_confirmation';
          await serverStore.setRegistrationSessionAsync(sKey, session);
          await sendConfirmationCard(chatId, session);
        }
      } else if (data === 'cb_leaderboard') {
        await answerCallbackQuery(callbackId);
        await sendLeaderboardMsg(chatId, isGroupChat);
      } else if (data === 'cb_next') {
        await answerCallbackQuery(callbackId);
        await sendNextContestMsg(chatId);
      } else if (data === 'cb_contests') {
        await answerCallbackQuery(callbackId);
        await sendContestsMsg(chatId, isGroupChat);
      } else if (data === 'cb_students') {
        await answerCallbackQuery(callbackId);
        await sendStudentsMsg(chatId, isGroupChat);
      } else if (data === 'cb_my') {
        await answerCallbackQuery(callbackId);
        await sendCoachProfileMsg(chatId, isGroupChat);
      } else if (data === 'cb_class') {
        await answerCallbackQuery(callbackId);
        await sendClassOverviewMsg(chatId, isGroupChat);
      } else if (data === 'cb_potd') {
        await answerCallbackQuery(callbackId);
        await sendPotdMsg(chatId, isGroupChat);
      } else if (data === 'cb_me') {
        await answerCallbackQuery(callbackId);
        await sendProgressMsg(chatId, undefined, enrolledStudent, isGroupChat);
      } else if (data === 'cb_homework') {
        await answerCallbackQuery(callbackId);
        await sendHomeworkMsg(chatId, isGroupChat);
      } else if (data === 'cb_join') {
        await answerCallbackQuery(callbackId);
        await sendJoinGuideMsg(chatId, isGroupChat);
      } else if (data === 'cb_ai') {
        await answerCallbackQuery(callbackId);
        await sendHtmlMessage(
          chatId,
          `💬 <b>Ask the AI Teaching Assistant</b>\n\nSend <code>/ai &lt;question&gt;</code> or ask any algorithm / C++ / contest prep question directly in private chat!\nOr use <code>/hint 1352C</code> for progressive problem hints.`
        );
      } else if (data === 'cb_alert_test') {
        if (!isTeacher) {
          await answerCallbackQuery(callbackId, 'Teacher permission required.', true);
          return NextResponse.json({ ok: true });
        }
        await answerCallbackQuery(callbackId, 'Scanning upcoming contests...');
        const result = await serverStore.checkContestAlerts();
        const count = result.alerted?.length || 0;
        await sendHtmlMessage(
          chatId,
          count > 0
            ? `🔔 <b>Contest Alert Check:</b> Triggered reminder for ${count} upcoming round(s)!`
            : `🔔 <b>Contest Alert Check:</b> No Codeforces rounds currently in alert windows (2h or 30m).`
        );
      } else if (data.startsWith('cb_potd_verify:')) {
        const [, contestIdStr, indexStr, dateStr] = data.split(':');
        if (!enrolledStudent) {
          await answerCallbackQuery(callbackId, 'Enroll with /join first to track streaks!', true);
          return NextResponse.json({ ok: true });
        }
        await answerCallbackQuery(callbackId, 'Checking Codeforces submissions...');
        try {
          const subs = await fetchCF<any[]>('user.status', {
            handle: enrolledStudent.codeforcesHandle,
            from: '1',
            count: '100',
          });
          const solved = subs.some(
            (s: any) =>
              s?.verdict === 'OK' &&
              Number(s?.problem?.contestId) === Number(contestIdStr) &&
              String(s?.problem?.index || '').toUpperCase() === String(indexStr).toUpperCase()
          );
          if (solved) {
            const { streak, alreadyCounted } = await serverStore.recordPotdSolve(
              enrolledStudent.id,
              dateStr || getTashkentDateParts().dateStr
            );
            await sendHtmlMessage(
              chatId,
              `🔥 <b>POTD Verified for @${escapeHtml(enrolledStudent.codeforcesHandle)}!</b>\n\n` +
                `✅ Problem <b>${escapeHtml(contestIdStr)}${escapeHtml(indexStr)}</b> accepted on Codeforces.\n` +
                `🔥 <b>Daily Streak:</b> ${streak} day(s)${alreadyCounted ? ' (already recorded today)' : ' (+1!)'}`
            );
          } else {
            await sendHtmlMessage(
              chatId,
              `⏳ No <b>Accepted (OK)</b> submission found yet for <code>${escapeHtml(contestIdStr)}${escapeHtml(indexStr)}</code> on @${escapeHtml(enrolledStudent.codeforcesHandle)}.\n\nSubmit your solution on Codeforces and tap <b>Verify My Solve</b> again!`
            );
          }
        } catch (err: any) {
          await sendHtmlMessage(
            chatId,
            `⚠️ Could not verify with Codeforces right now: ${escapeHtml(err.message)}`
          );
        }
      } else if (data.startsWith('cb_hint:')) {
        const [, probCode, lvlStr] = data.split(':');
        const level = (Math.min(3, Math.max(1, parseInt(lvlStr || '1', 10) || 1)) as 1 | 2 | 3);
        await answerCallbackQuery(callbackId);
        const contextText = await buildAIClassroomContext(isTeacher);
        const hintRes = await buildProblemHint(probCode, level, contextText);
        const keyboard = hintRes.hasNext
          ? {
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: `💡 Next Hint (${level + 1}/3)`,
                      callback_data: `cb_hint:${hintRes.problemCode}:${level + 1}`,
                    },
                  ],
                ],
              },
            }
          : {};
        await sendHtmlMessage(chatId, hintRes.html, keyboard);
      } else if (data.startsWith('cb_admin_reject:')) {
        if (!isTeacher) {
          await answerCallbackQuery(callbackId, 'Teacher permission required.', true);
          return NextResponse.json({ ok: true });
        }
        const targetHandle = data.slice('cb_admin_reject:'.length).trim();
        await answerCallbackQuery(callbackId, `Removing @${targetHandle}...`);
        const deleted = await serverStore.deleteStudent(targetHandle).catch(() => null);
        await sendHtmlMessage(
          chatId,
          deleted
            ? `🗑️ Student <code>@${escapeHtml(targetHandle)}</code> was removed from the classroom.`
            : deleted === null
            ? `⚠️ Could not reach the database. Nothing was removed, please try again.`
            : `❌ Student <code>@${escapeHtml(targetHandle)}</code> was not found.`
        );
      } else {
        await answerCallbackQuery(callbackId);
      }

      return NextResponse.json({ ok: true });
    }

    const message = update?.message;
    if (!message || !message.text) {
      return NextResponse.json({ ok: true });
    }

    const chatId = message.chat.id;
    const text = String(message.text).trim();
    const rawTokens = text.split(/\s+/);
    const rawFirstToken = rawTokens[0] || '';

    // Ignore slash commands explicitly addressed to a different bot in groups
    const mentionBotMatch = rawFirstToken.match(/^(\/[a-zA-Z0-9_]+)@([a-zA-Z0-9_]+)$/);
    if (mentionBotMatch && mentionBotMatch[2].toLowerCase() !== 'codeforcesstudents_bot') {
      return NextResponse.json({ ok: true });
    }

    const command = (mentionBotMatch ? mentionBotMatch[1] : rawFirstToken).toLowerCase();
    const args = rawTokens.slice(1);

    const { fromId, fromUsername, firstName, isGroupChat, isTeacher, enrolledStudent } =
      await resolveIdentity(message.from, message.chat);
    const sKey = sessionKeyFor(chatId, fromId, isGroupChat);

    const isMember = Boolean(enrolledStudent) || botConfig.groupIds.includes(String(chatId));
    if (await refuseAction(chatId, command, isTeacher, isMember)) return NextResponse.json({ ok: true });

    // Reports on a named student are for the teacher or that student
    const asksForOther =
      Boolean(args[0]) && args[0].replace(/^@/, '').toLowerCase() !== enrolledStudent?.codeforcesHandle.toLowerCase();
    if (!isTeacher && asksForOther && ['/progress', '/coach', '/recommend'].includes(command)) {
      await sendHtmlMessage(chatId, `🚫 You can only see your own report. Send <code>${escapeHtml(command)}</code> without a handle.`);
      return NextResponse.json({ ok: true });
    }

    // 1. Cancel Active Registration
    if (command === '/cancel') {
      await serverStore.clearRegistrationSessionAsync(sKey);
      await sendHtmlMessage(
        chatId,
        `❌ Action canceled.\n\nSend <code>/start</code> to return to the menu.\n🌐 <a href="${escapeHtml(webUrl)}">Production Classroom Platform</a>`
      );
      return NextResponse.json({ ok: true });
    }

    // 2. Skip Age During Registration
    if (command === '/skip') {
      const sess = await serverStore.getRegistrationSessionAsync(sKey);
      if (sess && sess.step === 'waiting_age') {
        sess.age = undefined;
        sess.step = 'waiting_confirmation';
        await serverStore.setRegistrationSessionAsync(sKey, sess);
        await sendConfirmationCard(chatId, sess);
        return NextResponse.json({ ok: true });
      }
    }

    // 3. Interactive Multi-Step Registration Session Handler (durable in Supabase)
    const activeSession = await serverStore.getRegistrationSessionAsync(sKey);
    if (activeSession && !text.startsWith('/')) {
      if (activeSession.step === 'waiting_name') {
        const inputName = text.trim();
        if (inputName.length < 2) {
          await sendHtmlMessage(chatId, '⚠️ Please provide a valid full name (at least 2 letters):');
          return NextResponse.json({ ok: true });
        }
        activeSession.name = inputName;
        activeSession.step = 'waiting_handle_or_link';
        await serverStore.setRegistrationSessionAsync(sKey, activeSession);

        await sendHtmlMessage(
          chatId,
          `🎯 <b>Codeforces Handle or Profile Link (Step 2 of 3)</b>\n\n` +
            `Nice to meet you, <b>${escapeHtml(activeSession.name)}</b>!\n\n` +
            `Please reply with your Codeforces handle or profile URL:\n` +
            `• <b>Handle:</b> e.g. <code>tourist</code> or <code>Benq</code>\n` +
            `• <b>URL:</b> e.g. <code>https://codeforces.com/profile/tourist</code>`,
          {
            reply_markup: {
              inline_keyboard: [[{ text: '❌ Cancel Registration', callback_data: 'cb_reg_cancel' }]],
            },
          }
        );
        return NextResponse.json({ ok: true });
      }

      if (activeSession.step === 'waiting_handle_or_link') {
        let handleCandidate = text.trim();
        const urlMatch = handleCandidate.match(/codeforces\.com\/profile\/([a-zA-Z0-9_\-\.]+)/i);
        if (urlMatch) {
          handleCandidate = urlMatch[1];
        }
        const rawHandle = handleCandidate.replace(/^@/, '').trim();

        if (!rawHandle) {
          await sendHtmlMessage(chatId, '⚠️ Please send a valid Codeforces handle or profile link:');
          return NextResponse.json({ ok: true });
        }

        const already = students.find(
          (s) => s.codeforcesHandle.toLowerCase() === rawHandle.toLowerCase()
        );
        if (already) {
          await serverStore.clearRegistrationSessionAsync(sKey);
          await sendHtmlMessage(
            chatId,
            `ℹ️ Handle <b>@${escapeHtml(rawHandle)}</b> (${escapeHtml(already.name)}) is already enrolled!\n\n` +
              `⭐ Rating: <b>${escapeHtml(already.stats?.rating || 'Unrated')}</b> (${escapeHtml(already.stats?.rank || 'unrated')})\n` +
              `✅ Solved: <b>${already.stats?.solvedCount || 0}</b> problems\n\n` +
              `🔗 <a href="${escapeHtml(webUrl)}/students/${escapeHtml(already.id)}">View Student Profile</a>`
          );
          return NextResponse.json({ ok: true });
        }

        await sendHtmlMessage(
          chatId,
          `⏳ Verifying handle <code>@${escapeHtml(rawHandle)}</code> live on Codeforces...`
        );

        try {
          const users = await fetchCF<any[]>('user.info', { handles: rawHandle });
          if (!users || users.length === 0) {
            await sendHtmlMessage(
              chatId,
              `❌ Codeforces user <code>@${escapeHtml(rawHandle)}</code> was not found.\n\nPlease check spelling and send your handle or URL again:`
            );
            return NextResponse.json({ ok: true });
          }

          const u = users[0];
          activeSession.codeforcesHandle = u.handle;
          activeSession.cfUser = u;

          try {
            const subs = await fetchCF<any[]>('user.status', {
              handle: u.handle,
              from: '1',
              count: '1000',
            });
            const solvedSet = new Set<string>();
            subs.forEach((s: any) => {
              if (s.verdict === 'OK' && s.problem) {
                solvedSet.add(`${s.problem.contestId}-${s.problem.index}`);
              }
            });
            activeSession.solvedCount = solvedSet.size;
          } catch {
            activeSession.solvedCount = 0;
          }

          activeSession.step = 'waiting_age';
          await serverStore.setRegistrationSessionAsync(sKey, activeSession);

          await sendHtmlMessage(
            chatId,
            `🎂 <b>What is your Age? (Step 3 of 3)</b>\n\n` +
              `✅ Verified Codeforces profile: <b>@${escapeHtml(u.handle)}</b>\n` +
              `⭐ Rating: <b>${u.rating || 0}</b> (${escapeHtml(u.rank || 'unrated')})\n` +
              `✅ Problems Solved: <b>${activeSession.solvedCount}</b>\n\n` +
              `Enter your <b>Age</b> (e.g. <code>16</code>), or tap <b>Skip Age</b> / send <code>/skip</code>:`,
            {
              reply_markup: {
                inline_keyboard: [
                  [{ text: '⏩ Skip Age', callback_data: 'cb_reg_skip_age' }],
                  [{ text: '❌ Cancel Registration', callback_data: 'cb_reg_cancel' }],
                ],
              },
            }
          );
        } catch (err: any) {
          await sendHtmlMessage(
            chatId,
            `⚠️ Error connecting to Codeforces: ${escapeHtml(err.message)}. Please try sending your handle again:`
          );
        }
        return NextResponse.json({ ok: true });
      }

      if (activeSession.step === 'waiting_age') {
        const rawInput = text.trim().toLowerCase();
        let ageVal: number | undefined = undefined;

        if (rawInput !== 'skip' && rawInput !== '/skip' && rawInput !== 'none') {
          const parsed = parseInt(rawInput, 10);
          if (isNaN(parsed) || parsed < 5 || parsed > 120) {
            await sendHtmlMessage(
              chatId,
              `⚠️ Please enter a valid age between 5 and 120, or tap <b>Skip Age</b> / send <code>/skip</code>:`,
              {
                reply_markup: {
                  inline_keyboard: [
                    [{ text: '⏩ Skip Age', callback_data: 'cb_reg_skip_age' }],
                    [{ text: '❌ Cancel Registration', callback_data: 'cb_reg_cancel' }],
                  ],
                },
              }
            );
            return NextResponse.json({ ok: true });
          }
          ageVal = parsed;
        }

        activeSession.age = ageVal;
        activeSession.step = 'waiting_confirmation';
        await serverStore.setRegistrationSessionAsync(sKey, activeSession);
        await sendConfirmationCard(chatId, activeSession);
        return NextResponse.json({ ok: true });
      }

      if (activeSession.step === 'waiting_confirmation') {
        await sendConfirmationCard(chatId, activeSession);
        return NextResponse.json({ ok: true });
      }
    }

    // 4. Utility & Identity Commands
    if (command === '/myid') {
      await sendHtmlMessage(
        chatId,
        `🆔 <b>Your Telegram IDs</b>\n\n` +
          `• <b>User ID:</b> <code>${escapeHtml(fromId)}</code>\n` +
          `• <b>Chat ID:</b> <code>${escapeHtml(chatId)}</code> (${escapeHtml(message.chat?.type || 'private')})\n` +
          (fromUsername ? `• <b>Username:</b> @${escapeHtml(fromUsername)}\n` : '') +
          `• <b>Role:</b> ${isTeacher ? '👨‍🏫 Teacher / Admin' : enrolledStudent ? '🎓 Enrolled Student' : '👤 Guest'}`
      );
      return NextResponse.json({ ok: true });
    }

    if (command === '/start') {
      if (isTeacher) {
        const analytics = serverStore.getAnalytics();
        let nextRoundText = 'Checking schedule...';
        try {
          const upcoming = await serverStore.getUpcomingContests();
          if (upcoming.length > 0) {
            const n = upcoming[0];
            const hoursLeft = Math.max(0, Math.floor(-n.relativeTimeSeconds / 3600));
            nextRoundText = `${n.name} (in ~${hoursLeft}h)`;
          }
        } catch {}

        const teacherGreeting =
          `👋 <b>Assalomu alaykum, Coach ${escapeHtml(settings.teacherName || 'Abubakr')}!</b> 👨‍🏫\n` +
          `<b>${escapeHtml(settings.academyName || 'Codeforces Classroom Hub')} Cockpit</b>\n\n` +
          `👥 <b>Roster:</b> <b>${students.length} students</b> (${analytics.activeStudents} active)\n` +
          `📈 <b>Avg Rating:</b> <b>${analytics.averageRating}</b> (Peak: ${analytics.highestRating})\n` +
          `⏳ <b>Next Contest:</b> ${escapeHtml(nextRoundText)}\n` +
          `📢 <b>Linked Groups:</b> ${botConfig.groupIds.length}\n\n` +
          `⚡ <b>24/7 Cloud Webhook &amp; Scheduler Active</b>`;

        await sendHtmlMessage(chatId, teacherGreeting, {
          reply_markup: {
            inline_keyboard: [
              [
                { text: '📝 Register Student', callback_data: 'cb_register_start' },
                { text: '🏆 Live Leaderboard', callback_data: 'cb_leaderboard' },
              ],
              [
                { text: '⚡ Next Contest', callback_data: 'cb_next' },
                { text: '👥 Students Roster', callback_data: 'cb_students' },
              ],
              [
                { text: '📚 Homework Sets', callback_data: 'cb_homework' },
                { text: '💡 Problem of the Day', callback_data: 'cb_potd' },
              ],
              [
                { text: '📅 All Contests', callback_data: 'cb_contests' },
                { text: '🤖 Ask AI Assistant', callback_data: 'cb_ai' },
              ],
              [{ text: '🔔 Run Contest Alert Scan', callback_data: 'cb_alert_test' }],
              [webButton('🌐 Open Production Hub ↗️', webUrl, !isGroupChat)],
            ],
          },
        });
        return NextResponse.json({ ok: true });
      }

      if (enrolledStudent) {
        const sStats = enrolledStudent.stats;
        const rating = sStats?.rating || 'Unrated';
        const rank = sStats?.rank || 'unrated';
        const solved = sStats?.solvedCount || 0;
        const streak = enrolledStudent.potdStreak || 0;

        const studentGreeting =
          `👋 <b>Welcome back, ${escapeHtml(enrolledStudent.name)}!</b> 🎯\n` +
          `<b>${escapeHtml(settings.academyName || 'Codeforces Classroom Hub')}</b>\n` +
          `<i>Coach: ${escapeHtml(settings.teacherName || 'Abubakr Juraev')} (@${escapeHtml(teacherHandle)})</i>\n\n` +
          `⭐ <b>Rating:</b> <b>${escapeHtml(rating)}</b> (${escapeHtml(rank)})\n` +
          `✅ <b>Solved:</b> <b>${solved}</b> | 🔥 <b>POTD Streak:</b> ${streak}d\n\n` +
          `Tap below to view your ZPD coaching plan, daily problem, or standings:`;

        await sendHtmlMessage(chatId, studentGreeting, {
          reply_markup: {
            inline_keyboard: [
              [
                { text: '📈 My Progress & ZPD', callback_data: 'cb_me' },
                { text: '💡 Problem of the Day', callback_data: 'cb_potd' },
              ],
              [
                { text: '🏆 Leaderboard', callback_data: 'cb_leaderboard' },
                { text: '📚 Homework', callback_data: 'cb_homework' },
              ],
              [
                { text: '⚡ Next Contest', callback_data: 'cb_next' },
                { text: '🤖 Ask AI Coach', callback_data: 'cb_ai' },
              ],
              [
                webButton(
                  '👤 My Profile & Stats ↗️',
                  `${webUrl}/students/${enrolledStudent.id}`,
                  !isGroupChat
                ),
              ],
            ],
          },
        });
        return NextResponse.json({ ok: true });
      }

      const guestGreeting =
        `👋 <b>Welcome, ${escapeHtml(firstName)}!</b> 🚀\n` +
        `<b>${escapeHtml(settings.academyName || 'Codeforces Classroom Hub')}</b>\n` +
        `<i>Mentored by Coach ${escapeHtml(settings.teacherName || 'Abubakr Juraev')} (@${escapeHtml(teacherHandle)})</i>\n\n` +
        (settings.telegramWelcomeMessage
          ? `💬 <i>${escapeHtml(settings.telegramWelcomeMessage)}</i>\n\n`
          : '') +
        `🎯 Track your Codeforces rating trajectory, daily POTD streaks, and get automated contest alerts.\n\n` +
        `<b>Quick Enrollment:</b>\n` +
        `Tap <b>📝 Join / Register Student</b> below or send:\n` +
        `<code>/join &lt;handle_or_link&gt; [Full Name] [Age]</code>`;

      await sendHtmlMessage(chatId, guestGreeting, {
        reply_markup: {
          inline_keyboard: [
            [
              { text: '📝 Join / Register Student', callback_data: 'cb_register_start' },
              { text: '🏆 View Leaderboard', callback_data: 'cb_leaderboard' },
            ],
            [
              { text: '⚡ Next Contest', callback_data: 'cb_next' },
              { text: '👥 Students Roster', callback_data: 'cb_students' },
            ],
            [
              { text: '💡 Problem of the Day', callback_data: 'cb_potd' },
              { text: '📅 Contests Schedule', callback_data: 'cb_contests' },
            ],
            [
              { text: '🤖 Ask AI Assistant', callback_data: 'cb_ai' },
              { text: '➕ How to Join Guide', callback_data: 'cb_join' },
            ],
            [webButton('🌐 Open Production Hub ↗️', webUrl, !isGroupChat)],
          ],
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (command === '/me') {
      await sendProgressMsg(chatId, undefined, enrolledStudent, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/progress') {
      await sendProgressMsg(chatId, args[0], enrolledStudent, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/coach' || command === '/recommend') {
      await sendCoachDiagnosticMsg(chatId, args[0], enrolledStudent, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/hint') {
      const target = args.join(' ').trim();
      if (!target) {
        await sendHtmlMessage(
          chatId,
          `💡 <b>Progressive Problem Hints</b>\n\nUsage: <code>/hint &lt;problem_id_or_url&gt;</code>\n<i>Example:</i> <code>/hint 1352C</code>`
        );
        return NextResponse.json({ ok: true });
      }
      const parsed = normalizeProblemCode(target);
      const contextText = await buildAIClassroomContext(isTeacher);
      const hintRes = await buildProblemHint(parsed ? parsed.key : target, 1, contextText);
      await sendHtmlMessage(
        chatId,
        hintRes.html,
        hintRes.hasNext
          ? {
              reply_markup: {
                inline_keyboard: [
                  [{ text: '💡 Next Hint (2/3)', callback_data: `cb_hint:${hintRes.problemCode}:2` }],
                ],
              },
            }
          : {}
      );
      return NextResponse.json({ ok: true });
    }

    if (command === '/leaderboard') {
      await sendLeaderboardMsg(chatId, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/next') {
      await sendNextContestMsg(chatId);
      return NextResponse.json({ ok: true });
    }

    if (command === '/contests') {
      await sendContestsMsg(chatId, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/students') {
      await sendStudentsMsg(chatId, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/my') {
      await sendCoachProfileMsg(chatId, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/class') {
      await sendClassOverviewMsg(chatId, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/potd') {
      await sendPotdMsg(chatId, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (['/homework', '/assignments', '/assignment', '/ps'].includes(command)) {
      await sendHomeworkMsg(chatId, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/link') {
      await sendJoinGuideMsg(chatId, isGroupChat);
      return NextResponse.json({ ok: true });
    }

    if (command === '/help') {
      await sendHtmlMessage(
        chatId,
        `📚 <b>Codeforces Classroom Hub Guide</b>\n\n` +
          `<b>Student &amp; Classroom Commands:</b>\n` +
          `• <code>/start</code> — Interactive menu\n` +
          `• <code>/me</code> — Your stats, POTD streak &amp; ZPD practice\n` +
          `• <code>/progress [handle]</code> — Rating changes &amp; weak tags\n` +
          `• <code>/coach [handle]</code> — Bayesian AI Coach &amp; 3-tier ZPD drills\n` +
          `• <code>/potd</code> — Daily Problem of the Day + live verifier\n` +
          `• <code>/hint &lt;problem&gt;</code> — Progressive 3-stage hints (e.g. <code>/hint 1352C</code>)\n` +
          `• <code>/homework</code> — Active problem sets &amp; deadlines\n` +
          `• <code>/leaderboard</code> — Classroom standings\n` +
          `• <code>/next</code> &amp; <code>/contests</code> — Upcoming Codeforces rounds\n` +
          `• <code>/students</code> &amp; <code>/class</code> — Roster &amp; analytics\n` +
          `• <code>/rating &lt;handle&gt;</code> &amp; <code>/problems &lt;handle&gt;</code> — Live CF lookup\n` +
          `• <code>/join &lt;handle|link&gt; [name] [age]</code> — Enroll in batch\n` +
          `• <code>/ai &lt;question&gt;</code> — Ask AI teaching assistant\n` +
          `• <code>/myid</code> — Show your Telegram ID\n` +
          (isTeacher
            ? `\n<b>Teacher Commands:</b>\n` +
              `• <code>/broadcast &lt;msg&gt;</code> — Message class groups &amp; students\n` +
              `• <code>/sync</code> — Force refresh all student CF stats\n` +
              `• <code>/linkgroup</code> / <code>/unlinkgroup</code> — Connect group chat\n` +
              `• <code>/addhw title | 706B 455A | 7</code> — Create homework\n` +
              `• <code>/delete &lt;handle&gt;</code> — Remove student\n`
            : '') +
          `\n🌐 <a href="${escapeHtml(webUrl)}">Open Web Hub</a>`
      );
      return NextResponse.json({ ok: true });
    }

    // 5. Teacher-Only Power & Admin Commands
    if (command === '/delete' || command === '/remove') {
      if (!isTeacher) {
        await sendHtmlMessage(chatId, `🚫 Only verified classroom teachers can remove students.`);
        return NextResponse.json({ ok: true });
      }
      const targetHandle = args[0]?.replace(/^@/, '').trim();
      if (!targetHandle) {
        await sendHtmlMessage(
          chatId,
          `⚠️ Usage: <code>/delete &lt;codeforces_handle&gt;</code>\n\n<i>Example:</i> <code>/delete tourist</code>`
        );
        return NextResponse.json({ ok: true });
      }

      const deleted = await serverStore.deleteStudent(targetHandle).catch(() => null);
      await sendHtmlMessage(
        chatId,
        deleted
          ? `🗑️ Student <code>@${escapeHtml(targetHandle)}</code> has been removed from the classroom and database.`
          : deleted === null
          ? `⚠️ Could not reach the database. Nothing was removed, please try again.`
          : `❌ Student with handle <code>@${escapeHtml(targetHandle)}</code> was not found.`
      );
      return NextResponse.json({ ok: true });
    }

    if (command === '/broadcast') {
      if (!isTeacher) {
        await sendHtmlMessage(chatId, `🚫 Only verified teachers can send class broadcasts.`);
        return NextResponse.json({ ok: true });
      }
      const announcement = text.replace(/^\/broadcast(?:@\S+)?\s*/i, '').trim();
      if (!announcement) {
        await sendHtmlMessage(chatId, `⚠️ Usage: <code>/broadcast &lt;message&gt;</code>`);
        return NextResponse.json({ ok: true });
      }

      const recipients = new Set<string>([...(botConfig.groupIds || [])]);
      for (const st of students) {
        if (st.active && st.notifyEnabled !== false && st.telegramChatId) {
          recipients.add(String(st.telegramChatId));
        }
      }
      recipients.delete(String(chatId));

      if (recipients.size === 0) {
        await sendHtmlMessage(
          chatId,
          `ℹ️ No linked groups or student DMs yet. Run <code>/linkgroup</code> inside your class group or have students <code>/join</code> in private chat.`
        );
        return NextResponse.json({ ok: true });
      }

      const payloadHtml =
        `📢 <b>Classroom Announcement</b>\n` +
        `<i>From Coach ${escapeHtml(settings.teacherName || 'Abubakr Juraev')}</i>\n\n` +
        `${escapeHtml(announcement)}`;

      let sent = 0;
      let failed = 0;
      for (const targetId of recipients) {
        const res = await sendHtmlMessage(targetId, payloadHtml);
        if (res.ok) sent++;
        else failed++;
      }

      await sendHtmlMessage(
        chatId,
        `✅ Broadcast complete: delivered to <b>${sent}</b> recipient(s)${failed > 0 ? `, ${failed} failed` : ''}.`
      );
      return NextResponse.json({ ok: true });
    }

    if (command === '/sync') {
      if (!isTeacher) {
        await sendHtmlMessage(chatId, `🚫 Only verified teachers can trigger a full roster sync.`);
        return NextResponse.json({ ok: true });
      }
      await sendHtmlMessage(chatId, `🔄 Syncing <b>${students.length}</b> student(s) from Codeforces...`);
      const withTimeout = (p: Promise<any>, ms: number) =>
        Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

      let synced = 0;
      for (let i = 0; i < students.length; i += 2) {
        const batch = students.slice(i, i + 2);
        const results = await Promise.all(
          batch.map((s) => withTimeout(serverStore.syncStudent(s.id), 4500).catch(() => null))
        );
        synced += results.filter(Boolean).length;
      }

      await sendHtmlMessage(
        chatId,
        `✅ <b>Sync Complete:</b> Updated <b>${synced}/${students.length}</b> student profile(s) from Codeforces.`
      );
      return NextResponse.json({ ok: true });
    }

    if (command === '/linkgroup' || command === '/unlinkgroup') {
      if (!isTeacher) {
        await sendHtmlMessage(chatId, `🚫 Only verified teachers can link or unlink group chats.`);
        return NextResponse.json({ ok: true });
      }
      if (!isGroupChat) {
        await sendHtmlMessage(
          chatId,
          `ℹ️ Add me to your classroom Telegram group and send <code>/linkgroup</code> inside that group!`
        );
        return NextResponse.json({ ok: true });
      }

      const cidStr = String(chatId);
      const currentGroups = new Set(botConfig.groupIds || []);
      if (command === '/linkgroup') {
        currentGroups.add(cidStr);
        await serverStore.saveBotConfig({ groupIds: Array.from(currentGroups) });
        await sendHtmlMessage(
          chatId,
          `✅ <b>Group Linked!</b>\n\nContest reminders, daily POTD, post-contest rating digests, and homework alerts will now post to this group.`
        );
      } else {
        currentGroups.delete(cidStr);
        await serverStore.saveBotConfig({ groupIds: Array.from(currentGroups) });
        await sendHtmlMessage(chatId, `🔌 Group unlinked from automated classroom broadcasts.`);
      }
      return NextResponse.json({ ok: true });
    }

    if (command === '/addhw') {
      if (!isTeacher) {
        await sendHtmlMessage(chatId, `🚫 Only verified teachers can create assignments.`);
        return NextResponse.json({ ok: true });
      }
      const rawBody = text.replace(/^\/addhw(?:@\S+)?\s*/i, '').trim();
      const parts = rawBody.split('|').map((s) => s.trim());
      if (parts.length < 2 || !parts[0] || !parts[1]) {
        await sendHtmlMessage(
          chatId,
          `⚠️ Usage: <code>/addhw Title | 706B 455A 189A | 7</code>\n<i>(Third part is optional due days, default 7)</i>`
        );
        return NextResponse.json({ ok: true });
      }
      const title = parts[0];
      const problemInput = parts[1];
      const dueDays = Math.max(1, Math.min(90, parseInt(parts[2] || '7', 10) || 7));
      const dueDate = new Date(Date.now() + dueDays * 24 * 3600 * 1000).toISOString();
      const classes = serverStore.getClassrooms();
      const classId = classes[0]?.id || 'class-algorithms-2026';

      let assignment;
      try {
        assignment = await serverStore.addAssignment({ title, classId, problemInput, dueDate });
      } catch (err: any) {
        await sendHtmlMessage(chatId, `⚠️ ${escapeHtml(err.message)}`);
        return NextResponse.json({ ok: true });
      }

      const hwHtml =
        `📚 <b>New Classroom Homework Assigned!</b>\n\n` +
        `📝 <b>${escapeHtml(assignment.title)}</b>\n` +
        `🎯 <b>Problems:</b>\n` +
        assignment.problems
          .map((p) => `• <a href="${escapeHtml(p.url)}">${escapeHtml(p.id)}</a>`)
          .join('\n') +
        `\n\n⏰ <b>Due in:</b> ${dueDays} day(s)\n` +
        `🌐 <a href="${escapeHtml(webUrl)}/assignments">Open Assignments Hub</a>`;

      await sendHtmlMessage(chatId, hwHtml);
      return NextResponse.json({ ok: true });
    }

    // 6. Codeforces Lookup Commands
    if (command === '/rating') {
      const handle = args[0]?.replace(/^@/, '').trim();
      if (!handle) {
        await sendHtmlMessage(chatId, `Usage: <code>/rating &lt;codeforces_handle&gt;</code>`);
        return NextResponse.json({ ok: true });
      }
      try {
        const users = await fetchCF<any[]>('user.info', { handles: handle });
        if (!users || users.length === 0) {
          await sendHtmlMessage(chatId, `❌ Codeforces user <code>${escapeHtml(handle)}</code> not found.`);
          return NextResponse.json({ ok: true });
        }
        const user = users[0];
        await sendHtmlMessage(
          chatId,
          `👤 <b>Codeforces Profile: ${escapeHtml(user.handle)}</b>\n\n` +
            `⭐ <b>Rating:</b> ${user.rating || 0} (${escapeHtml(user.rank || 'unrated')})\n` +
            `🏆 <b>Max Rating:</b> ${user.maxRating || 0} (${escapeHtml(user.maxRank || 'unrated')})\n` +
            `🌍 <b>Country:</b> ${escapeHtml(user.country || 'N/A')}\n` +
            `🏢 <b>Organization:</b> ${escapeHtml(user.organization || 'N/A')}\n` +
            `🤝 <b>Contribution:</b> ${user.contribution || 0}`
        );
      } catch (err: any) {
        await sendHtmlMessage(chatId, `❌ Error looking up "${escapeHtml(handle)}": ${escapeHtml(err.message)}`);
      }
      return NextResponse.json({ ok: true });
    }

    if (command === '/problems') {
      const handle = args[0]?.replace(/^@/, '').trim();
      if (!handle) {
        await sendHtmlMessage(chatId, `Usage: <code>/problems &lt;codeforces_handle&gt;</code>`);
        return NextResponse.json({ ok: true });
      }

      const matched = isTeacher && students.find(
        (s) => s.codeforcesHandle.toLowerCase() === handle.toLowerCase()
      );
      if (matched && matched.stats) {
        const s = matched.stats;
        await sendHtmlMessage(
          chatId,
          `📊 <b>Classroom Solved Stats: @${escapeHtml(matched.codeforcesHandle)}</b> (${escapeHtml(matched.name)})\n\n` +
            `✅ <b>Total Solved:</b> ${s.solvedCount} problems\n` +
            `⭐ <b>Rating:</b> ${s.rating || 'Unrated'} (${escapeHtml(s.rank || 'unrated')})\n` +
            `🏆 <b>Contests Attended:</b> ${s.contestCount || 0}\n\n` +
            `🔗 <a href="${escapeHtml(webUrl)}/students/${escapeHtml(matched.id)}">View Profile on Dashboard</a>`
        );
        return NextResponse.json({ ok: true });
      }

      try {
        const users = await fetchCF<any[]>('user.info', { handles: handle });
        if (users && users.length > 0) {
          const u = users[0];
          await sendHtmlMessage(
            chatId,
            `📊 <b>Codeforces Profile: @${escapeHtml(u.handle)}</b>\n\n` +
              `⭐ <b>Rating:</b> ${u.rating || 0} (${escapeHtml(u.rank || 'unrated')})\n` +
              `🏆 <b>Max Rating:</b> ${u.maxRating || 0} (${escapeHtml(u.maxRank || 'unrated')})\n\n` +
              `💡 Enroll in classroom to track submissions: <code>/join ${escapeHtml(u.handle)}</code>`
          );
        } else {
          await sendHtmlMessage(chatId, `❌ User "${escapeHtml(handle)}" not found.`);
        }
      } catch (err: any) {
        await sendHtmlMessage(chatId, `❌ Error checking problems: ${escapeHtml(err.message)}`);
      }
      return NextResponse.json({ ok: true });
    }

    // 7. Enrollment Flow (/register, /add, /join, /enroll, profile URL)
    const isRegisterCommand = command === '/register';
    const isAddCommand = ['/add', '/addstudent'].includes(command);
    const isJoinCommand = ['/join', '/enroll'].includes(command);
    const isProfileUrl = text.includes('codeforces.com/profile/') && (isTeacher || command.startsWith('/'));

    if (isRegisterCommand || isAddCommand || isJoinCommand || isProfileUrl) {
      let invitedClassId: string | undefined;
      if (!isTeacher) {
        // The code comes first: /join CLASSCODE handle name
        invitedClassId = await findInvitedClass(sKey, fromId, args.shift());
        if (!invitedClassId) {
          await sendCodeNeededMsg(chatId);
          return NextResponse.json({ ok: true });
        }
      }
      if ((isRegisterCommand || isJoinCommand) && args.length === 0 && !isProfileUrl) {
        await startRegistration(chatId, fromId, isGroupChat, firstName, invitedClassId);
        return NextResponse.json({ ok: true });
      }

      let handleCandidate = '';
      let remainingArgs: string[] = [];

      if (isProfileUrl) {
        const urlMatch = text.match(/codeforces\.com\/profile\/([a-zA-Z0-9_\-\.]+)/i);
        if (urlMatch) handleCandidate = urlMatch[1];
        remainingArgs = args.filter((a) => !a.includes('codeforces.com/profile/'));
      } else {
        handleCandidate = (args[0] || '').replace(/^@/, '');
        remainingArgs = args.slice(1);
      }

      let ageCandidate: number | undefined = undefined;
      if (remainingArgs.length > 0) {
        const lastArg = remainingArgs[remainingArgs.length - 1];
        if (/^\d{1,3}$/.test(lastArg)) {
          const parsed = parseInt(lastArg, 10);
          if (parsed >= 5 && parsed <= 120) {
            ageCandidate = parsed;
            remainingArgs = remainingArgs.slice(0, -1);
          }
        }
      }

      const customNameCandidate = remainingArgs.join(' ').trim();
      const rawHandle = handleCandidate.replace(/^@/, '').trim();

      if (!rawHandle) {
        await startRegistration(chatId, fromId, isGroupChat, firstName, invitedClassId);
        return NextResponse.json({ ok: true });
      }

      const alreadyJoined = students.find(
        (s) => s.codeforcesHandle.toLowerCase() === rawHandle.toLowerCase()
      );
      if (alreadyJoined) {
        await sendHtmlMessage(
          chatId,
          `ℹ️ <b>@${escapeHtml(rawHandle)}</b> (${escapeHtml(alreadyJoined.name)}) is already enrolled!\n\n` +
            `⭐ Rating: <b>${escapeHtml(alreadyJoined.stats?.rating || 'Unrated')}</b> (${escapeHtml(alreadyJoined.stats?.rank || 'unrated')})\n` +
            `✅ Solved: <b>${alreadyJoined.stats?.solvedCount || 0}</b> problems\n\n` +
            `🔗 <a href="${escapeHtml(webUrl)}/students/${escapeHtml(alreadyJoined.id)}">View Student Profile</a>`
        );
        return NextResponse.json({ ok: true });
      }

      await sendHtmlMessage(chatId, `⏳ Verifying handle <code>@${escapeHtml(rawHandle)}</code> on Codeforces...`);

      try {
        const users = await fetchCF<any[]>('user.info', { handles: rawHandle });
        if (!users || users.length === 0) {
          await sendHtmlMessage(
            chatId,
            `❌ Codeforces user <code>@${escapeHtml(rawHandle)}</code> not found. Please check spelling.`
          );
          return NextResponse.json({ ok: true });
        }

        const u = users[0];
        let studentName = customNameCandidate;
        if (!studentName) {
          if (u.firstName && u.lastName) studentName = `${u.firstName} ${u.lastName}`.trim();
          else if (u.firstName) studentName = u.firstName.trim();
          else studentName = u.handle;
        }

        let solvedCount = 0;
        try {
          const subs = await fetchCF<any[]>('user.status', {
            handle: u.handle,
            from: '1',
            count: '1000',
          });
          const solvedSet = new Set<string>();
          subs.forEach((s: any) => {
            if (s.verdict === 'OK' && s.problem) {
              solvedSet.add(`${s.problem.contestId}-${s.problem.index}`);
            }
          });
          solvedCount = solvedSet.size;
        } catch {
          solvedCount = 0;
        }

        const session: RegistrationSession = {
          step: 'waiting_confirmation',
          name: studentName,
          codeforcesHandle: u.handle,
          age: ageCandidate,
          cfUser: u,
          solvedCount,
          classId: invitedClassId,
          updatedAt: Date.now(),
        };
        await serverStore.setRegistrationSessionAsync(sKey, session);
        await sendConfirmationCard(chatId, session);
      } catch (err: any) {
        await sendHtmlMessage(chatId, `❌ Failed to lookup student: ${escapeHtml(err.message)}`);
      }
      return NextResponse.json({ ok: true });
    }

    // 8. AI Assistant (/ai, /ask, or private-chat natural language, or group @mention)
    const isExplicitAi = command === '/ai' || command === '/ask';
    const isGroupMention =
      isGroupChat &&
      (text.toLowerCase().includes('@codeforcesstudents_bot') ||
        message.reply_to_message?.from?.username?.toLowerCase() === 'codeforcesstudents_bot');

    if (isGroupChat && !isExplicitAi && !isGroupMention) {
      // Never spam regular conversation in Telegram group chats
      return NextResponse.json({ ok: true });
    }

    const aiPrompt = isExplicitAi
      ? args.join(' ').trim()
      : text.replace(/@codeforcesstudents_bot/gi, '').trim();

    if (isExplicitAi && !aiPrompt) {
      await sendHtmlMessage(
        chatId,
        `💬 <b>Ask me anything!</b>\n\nUsage: <code>/ai &lt;your question&gt;</code>\n\n<i>Example:</i> <code>/ai How to explain binary search to students?</code>`
      );
      return NextResponse.json({ ok: true });
    }

    if (!aiPrompt) {
      return NextResponse.json({ ok: true });
    }

    if (!isTeacher && fromId) {
      const rl = await serverStore.checkAndIncrementRateLimit(fromId, 10);
      if (!rl.allowed) {
        await sendHtmlMessage(
          chatId,
          `⏳ Hourly AI question limit reached (10/hour). You can still use <code>/me</code>, <code>/potd</code>, <code>/hint</code>, or <code>/leaderboard</code> anytime!`
        );
        return NextResponse.json({ ok: true });
      }
    }

    if (!isTeacher && !isMember) {
      await sendHtmlMessage(chatId, deterministicAIFallback(aiPrompt, webUrl, false));
      return NextResponse.json({ ok: true });
    }

    await sendHtmlMessage(chatId, `🧠 <b>Thinking...</b>`);
    const contextText = await buildAIClassroomContext(isTeacher);
    const aiReply = await callClassroomAI(aiPrompt, contextText, () =>
      deterministicAIFallback(aiPrompt, webUrl, isTeacher)
    );
    await sendHtmlMessage(chatId, aiReply);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('Webhook error:', err);
    return NextResponse.json({ ok: true }); // Always acknowledge Telegram with 200 OK
  }
}
