import dotenv from 'dotenv';
import path from 'path';

// Load .env from monorepo root or local directory
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config();

import { Telegraf } from 'telegraf';
import cron from 'node-cron';
import type {
  TeacherDashboardResponse,
  LeaderboardEntry,
  ClassSummary,
  ContestRecord,
  AICoachStudentDiagnostic,
} from '@cf-hub/types';
import { escapeHtml } from './utils/markdown';

const token = process.env.TELEGRAM_BOT_TOKEN;
const apiUrl = (process.env.API_URL || 'https://codeforces-classroom-hub.vercel.app').replace(/\/+$/, '');
const webUrl = (process.env.WEB_URL || 'https://codeforces-classroom-hub.vercel.app').replace(/\/+$/, '');
const teacherHandle = (process.env.TEACHER_HANDLE || 'AbubakrJ').replace(/^@/, '').trim();
const adminAuthToken = (process.env.ADMIN_API_KEY || process.env.ADMIN_PASSWORD || process.env.TEACHER_TOKEN || '').trim();
const adminIds = (process.env.TELEGRAM_ADMIN_IDS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (!token) {
  console.warn('⚠️ TELEGRAM_BOT_TOKEN is not set. Bot will not start until configured in .env');
}

const bot = new Telegraf(token || 'dummy_token');
const notifiedContests = new Set<string>();

function isTeacherCtx(ctx: any): boolean {
  // Anyone can take a free Telegram username, so it only counts while no teacher ID is set
  if (adminIds.length > 0) return adminIds.includes(String(ctx.from?.id || '').trim());
  const fromUsername = String(ctx.from?.username || '')
    .replace(/^@/, '')
    .trim()
    .toLowerCase();
  return Boolean(fromUsername && teacherHandle && fromUsername === teacherHandle.toLowerCase());
}

function normalizeEndpoint(endpoint: string): string {
  const syncMatch = endpoint.match(/^\/api\/students\/([^/]+)\/sync$/);
  if (syncMatch) {
    return `/api/students/sync?id=${encodeURIComponent(syncMatch[1])}`;
  }
  const studentMatch = endpoint.match(/^\/api\/students\/([^/?]+)$/);
  if (studentMatch && !studentMatch[1].includes('?')) {
    return `/api/students/detail?id=${encodeURIComponent(studentMatch[1])}`;
  }
  const cfUserMatch = endpoint.match(/^\/api\/codeforces\/user\/([^/?]+)$/);
  if (cfUserMatch && !cfUserMatch[1].includes('?')) {
    return `/api/codeforces/user?handle=${encodeURIComponent(cfUserMatch[1])}`;
  }
  return endpoint;
}

async function apiGet<T>(endpoint: string): Promise<T> {
  const norm = normalizeEndpoint(endpoint);
  const res = await fetch(`${apiUrl}${norm}`, {
    headers: adminAuthToken ? { Authorization: `Bearer ${adminAuthToken}` } : {},
  });
  if (!res.ok) {
    const errorText = await res.text();
    let parsed: any;
    try {
      parsed = JSON.parse(errorText);
    } catch {}
    throw new Error(parsed?.error || `API returned ${res.status}: ${errorText}`);
  }
  return res.json() as Promise<T>;
}

async function apiPost<T>(endpoint: string, body: any): Promise<T> {
  const norm = normalizeEndpoint(endpoint);
  const res = await fetch(`${apiUrl}${norm}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(adminAuthToken ? { Authorization: `Bearer ${adminAuthToken}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errorText = await res.text();
    let parsed: any;
    try {
      parsed = JSON.parse(errorText);
    } catch {}
    throw new Error(parsed?.error || `API returned ${res.status}: ${errorText}`);
  }
  return res.json() as Promise<T>;
}

// Global Telegraf error boundary
bot.catch((err: any, ctx) => {
  console.error(`❌ Telegraf error for update ${ctx.updateType}:`, err?.message || err);
  ctx.reply('⚠️ Something went wrong processing your request. Please try again.').catch(() => {});
});

// This bot reads and changes the class as the teacher, so everyone else gets contest information only
const PUBLIC_ACTIONS = new Set(['/start', '/help', '/next', '/contests', '/rating', 'cb_next']);
bot.use((ctx: any, next) => {
  const text: string = ctx.message?.text || '';
  const action = ctx.callbackQuery?.data || text.split(/[\s@]/)[0].toLowerCase();
  if (isTeacherCtx(ctx) || PUBLIC_ACTIONS.has(action)) return next();
  if (ctx.callbackQuery || text.startsWith('/')) return ctx.reply('🚫 Only the teacher can use this. Please open the class website.');
});

// Shared message responders (used by both slash commands and inline callbacks)
async function sendLeaderboard(ctx: any) {
  try {
    const leaderboard = await apiGet<LeaderboardEntry[]>('/api/leaderboard');
    if (!leaderboard || leaderboard.length === 0) {
      return ctx.reply('Leaderboard is currently empty.');
    }

    let msg = `🏆 <b>Classroom Leaderboard</b>\n\n`;
    leaderboard.slice(0, 15).forEach((entry, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${entry.rank}`;
      const change =
        entry.recentRatingChange >= 0 ? `+${entry.recentRatingChange}` : `${entry.recentRatingChange}`;
      msg += `${medal} <b>${escapeHtml(entry.handle)}</b> — ${entry.rating} (${escapeHtml(change)}) | Solved: ${entry.solvedCount}\n`;
    });

    await ctx.reply(msg, { parse_mode: 'HTML' });
  } catch (err: any) {
    await ctx.reply(`❌ Error fetching leaderboard: ${escapeHtml(err.message)}`, { parse_mode: 'HTML' });
  }
}

async function sendNextContest(ctx: any) {
  try {
    const contests = await apiGet<ContestRecord[]>('/api/contests/upcoming');
    if (!contests || contests.length === 0) {
      return ctx.reply('No upcoming contests scheduled right now.');
    }

    const nextContest = contests[0];
    const startDate = new Date(nextContest.startTime);
    const diffMs = startDate.getTime() - Date.now();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    const countdown = diffMs > 0 ? `${diffHours}h ${diffMins}m` : 'Started!';

    const msg =
      `🏆 <b>NEXT CODEFORCES CONTEST</b>\n\n` +
      `<b>${escapeHtml(nextContest.name)}</b>\n\n` +
      `📅 <b>Date:</b> ${escapeHtml(startDate.toLocaleString())}\n` +
      `⏳ <b>Starts in:</b> ${escapeHtml(countdown)}\n` +
      `⏱️ <b>Duration:</b> ${Math.floor(nextContest.durationSeconds / 3600)} hours\n\n` +
      `Prepare your templates and good luck!`;

    await ctx.reply(msg, { parse_mode: 'HTML' });
  } catch (err: any) {
    await ctx.reply(`❌ Error fetching next contest: ${escapeHtml(err.message)}`, { parse_mode: 'HTML' });
  }
}

async function sendStudentsList(ctx: any) {
  try {
    const students = await apiGet<any[]>('/api/students');
    if (!students || students.length === 0) {
      return ctx.reply(
        'No students registered yet. Use <code>/join &lt;handle&gt; [name]</code> to register!',
        { parse_mode: 'HTML' }
      );
    }

    let msg = `🎓 <b>Classroom Students (${students.length})</b>\n\n`;
    for (const s of students) {
      const rating = s.stats?.rating ? `${s.stats.rating} (${escapeHtml(s.stats.rank)})` : 'Unrated';
      const solved = s.stats?.solvedCount || 0;
      msg += `• <b>${escapeHtml(s.name)}</b> (<code>@${escapeHtml(s.codeforcesHandle)}</code>): ${rating} | Solved: ${solved}\n`;
    }

    await ctx.reply(msg, { parse_mode: 'HTML' });
  } catch (err: any) {
    await ctx.reply(`❌ Error fetching students: ${escapeHtml(err.message)}`, { parse_mode: 'HTML' });
  }
}

// ==========================================
// Bot Commands & Callbacks
// ==========================================

bot.start((ctx) => {
  ctx.reply(
    `👋 <b>Welcome to Codeforces Classroom Hub Bot!</b> 🚀\n` +
      `<i>Mentored by Coach Abubakr Juraev (@AbubakrJ)</i>\n\n` +
      `🌐 <b>Production Platform:</b> ${escapeHtml(webUrl)}\n\n` +
      `<b>How to enroll in the classroom:</b>\n` +
      `• <code>/join &lt;cf_handle_or_link&gt; [Full Name] [Age]</code>\n` +
      `  <i>Example:</i> <code>/join tourist Gennady Korotkevich 29</code>\n` +
      `• <code>/link</code> — Get the 1-click web invite link\n\n` +
      `Commands:\n` +
      `• <code>/leaderboard</code> — View classroom standings\n` +
      `• <code>/next</code> — Nearest contest countdown\n` +
      `• <code>/contests</code> — Upcoming Codeforces rounds\n` +
      `• <code>/students</code> — View enrolled students\n` +
      `• <code>/class</code> — Classroom statistics &amp; averages\n` +
      `• <code>/my</code> — Coach Abubakr profile\n` +
      `• <code>/rating &lt;handle&gt;</code> — Live rating lookup\n` +
      `• <code>/problems &lt;handle&gt;</code> — Solved problems count\n\n` +
      `🌐 <a href="${escapeHtml(webUrl)}">Open Classroom Platform</a>`,
    {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: '🏆 Leaderboard', callback_data: 'cb_leaderboard' },
            { text: '⚡ Next Contest', callback_data: 'cb_next' },
          ],
          [
            { text: '👥 Students Roster', callback_data: 'cb_students' },
            { text: '🌐 Open Production Hub ↗️', url: webUrl },
          ],
        ],
      },
    }
  );
});

bot.action('cb_leaderboard', async (ctx) => {
  await ctx.answerCbQuery();
  await sendLeaderboard(ctx);
});

bot.action('cb_next', async (ctx) => {
  await ctx.answerCbQuery();
  await sendNextContest(ctx);
});

bot.action('cb_students', async (ctx) => {
  await ctx.answerCbQuery();
  await sendStudentsList(ctx);
});

bot.help((ctx) => {
  ctx.reply(
    `📚 <b>Codeforces Classroom Hub Guide</b>\n\n` +
      `• <code>/join &lt;handle|link&gt; [name] [age]</code> : Enroll in classroom\n` +
      `• <code>/add &lt;handle|link&gt; [name] [age]</code> : Teacher shortcut to enroll student\n` +
      `• <code>/homework</code> : Active problem sets &amp; assignments\n` +
      `• <code>/link</code> : Shareable student web invite URL\n` +
      `• <code>/leaderboard</code> : Current classroom standings\n` +
      `• <code>/next</code> : Countdown to nearest contest\n` +
      `• <code>/contests</code> : Upcoming official Codeforces rounds\n` +
      `• <code>/students</code> : Roster of enrolled students and ratings\n` +
      `• <code>/class</code> : Class overview (avg rating, total solved)\n` +
      `• <code>/my</code> : Coach profile &amp; live statistics\n` +
      `• <code>/rating &lt;handle&gt;</code> : Real-time rating check\n` +
      `• <code>/problems &lt;handle&gt;</code> : Solved count and stats\n` +
      `• <code>/progress [handle]</code> : AI momentum &amp; weakness breakdown\n` +
      `• <code>/coach [handle]</code> : Personalized 3-tier ZPD recommendations\n` +
      `• <code>/ai &lt;question&gt;</code> : Ask AI Coach Assistant\n\n` +
      `🌐 <b>Production Platform:</b> ${escapeHtml(webUrl)}`,
    { parse_mode: 'HTML' }
  );
});

bot.command('link', (ctx) => {
  ctx.reply(
    `🔗 <b>Student Classroom Join Link</b>\n\n` +
      `Share this link with your students to join the classroom:\n` +
      `👉 <code>${escapeHtml(webUrl)}/join</code>\n\n` +
      `Or students can message @CodeForcesStudents_Bot:\n` +
      `<code>/join &lt;handle_or_link&gt; [Full Name] [Age]</code>`,
    { parse_mode: 'HTML' }
  );
});

async function handleEnrollmentCommand(ctx: any) {
  const text = ctx.message.text.trim();
  const parts = text.split(/\s+/).slice(1);

  if (parts.length === 0) {
    return ctx.reply(
      `ℹ️ <b>How to enroll in the classroom:</b>\n\n` +
        `Send: <code>/join &lt;CF_Handle_Or_Link&gt; [Your Full Name] [Age]</code>\n\n` +
        `<b>Examples:</b>\n` +
        `• <code>/join tourist Gennady Korotkevich 29</code>\n` +
        `• <code>/join https://codeforces.com/profile/tourist Gennady Korotkevich 29</code>\n\n` +
        `🔗 <a href="${escapeHtml(webUrl)}/join">1-Click Web Join Portal</a>`,
      { parse_mode: 'HTML' }
    );
  }

  let handleCandidate = parts[0];
  let remainingParts = parts.slice(1);

  const urlMatch = text.match(/codeforces\.com\/profile\/([a-zA-Z0-9_\-\.]+)/i);
  if (urlMatch) {
    handleCandidate = urlMatch[1];
    remainingParts = parts.filter((p: string) => !p.includes('codeforces.com/profile/'));
  }

  let age: number | undefined = undefined;
  if (remainingParts.length > 0) {
    const lastPart = remainingParts[remainingParts.length - 1];
    if (/^\d{1,3}$/.test(lastPart)) {
      const parsedAge = parseInt(lastPart, 10);
      if (parsedAge >= 5 && parsedAge <= 120) {
        age = parsedAge;
        remainingParts = remainingParts.slice(0, -1);
      }
    }
  }

  const rawHandle = handleCandidate.replace(/^@/, '').trim();
  const name = remainingParts.join(' ') || rawHandle;

  try {
    const existingStudents = await apiGet<any[]>('/api/students');
    const existing = existingStudents.find(
      (s) => s.codeforcesHandle.toLowerCase() === rawHandle.toLowerCase()
    );

    if (existing) {
      const stats = existing.stats;
      const r = stats?.rating || 'Unrated';
      const rank = stats?.rank || 'unrated';
      const solved = stats?.solvedCount || 0;
      return ctx.reply(
        `✅ <b>Already Enrolled!</b>\n\n` +
          `👤 <b>Name:</b> ${escapeHtml(existing.name)}\n` +
          `🎯 <b>Handle:</b> <code>@${escapeHtml(existing.codeforcesHandle)}</code>\n` +
          `⭐ <b>Rating:</b> ${escapeHtml(r)} (${escapeHtml(rank)})\n` +
          `✅ <b>Solved:</b> ${solved} problems\n\n` +
          `<a href="${escapeHtml(webUrl)}/students">View Classroom Roster</a>`,
        { parse_mode: 'HTML' }
      );
    }

    const classes = await apiGet<any[]>('/api/classes');
    if (!classes || classes.length === 0) {
      return ctx.reply('❌ No active classroom found on the server. Please notify the teacher.');
    }
    const targetClass = classes[0];

    await ctx.reply(
      `⏳ Validating Codeforces handle <code>@${escapeHtml(rawHandle)}</code> and syncing submissions...`,
      { parse_mode: 'HTML' }
    );

    const newStudent = await apiPost<any>('/api/students', {
      name,
      codeforcesHandle: rawHandle,
      classId: targetClass.id,
      group: 'Standard',
      age,
    });

    try {
      await apiPost<any>(`/api/students/${newStudent.id}/sync`, {});
    } catch {}

    const updated = await apiGet<any>(`/api/students/${newStudent.id}`);
    const studentRecord = updated.student || updated;
    const stats = updated.stats ?? studentRecord.stats;
    const rating = stats?.rating || 'Unrated';
    const rank = stats?.rank || 'unrated';
    const maxRating = stats?.maxRating || 'N/A';
    const solved = stats?.solvedCount || 0;
    const ageVal = studentRecord.age ?? updated.age;
    const ageStr = ageVal ? ` (${ageVal} y/o)` : '';

    await ctx.reply(
      `🎉 <b>Successfully Enrolled in Classroom Hub!</b>\n\n` +
        `👤 <b>Name:</b> ${escapeHtml(studentRecord.name)}${escapeHtml(ageStr)}\n` +
        `🎯 <b>Codeforces Handle:</b> <code>@${escapeHtml(studentRecord.codeforcesHandle)}</code>\n` +
        `⭐ <b>Rating:</b> ${escapeHtml(rating)} (${escapeHtml(rank)})\n` +
        `🏆 <b>Max Rating:</b> ${escapeHtml(maxRating)}\n` +
        `✅ <b>Problems Solved:</b> ${solved}\n` +
        `🏫 <b>Classroom:</b> ${escapeHtml(targetClass.name)}\n\n` +
        `🌐 <a href="${escapeHtml(webUrl)}/students/${escapeHtml(studentRecord.id)}">Production Profile</a> | ` +
        `🏆 <a href="${escapeHtml(webUrl)}/leaderboard">Leaderboard</a>`,
      { parse_mode: 'HTML' }
    );
  } catch (err: any) {
    await ctx.reply(`❌ Enrollment error: ${escapeHtml(err.message)}`, { parse_mode: 'HTML' });
  }
}

bot.command('join', handleEnrollmentCommand);
bot.command('add', handleEnrollmentCommand);
bot.command('register', handleEnrollmentCommand);

bot.command(['homework', 'assignments', 'assignment', 'ps'], async (ctx) => {
  try {
    const assignments = await apiGet<any[]>('/api/assignments');
    if (!assignments || assignments.length === 0) {
      await ctx.reply(`ℹ️ No active problem sets assigned yet.\n\n🌐 View Hub: ${webUrl}/assignments`);
      return;
    }

    let msg = `📚 <b>Classroom Problem Sets &amp; Homework</b>\n\n`;
    assignments.slice(0, 3).forEach((a, idx) => {
      const daysLeft = Math.ceil((new Date(a.dueDate).getTime() - Date.now()) / (1000 * 3600 * 24));
      const dueText = daysLeft < 0 ? '⚠️ Past Due' : `⏰ ${daysLeft}d left`;
      const probList = a.problems
        .map((p: any) => `• <a href="${escapeHtml(p.url)}">${escapeHtml(p.id)} - ${escapeHtml(p.name)}</a>`)
        .join('\n');
      msg += `<b>${idx + 1}. ${escapeHtml(a.title)}</b> (${escapeHtml(dueText)})\n📊 Progress: <b>${a.completionRate}%</b>\n${probList}\n\n`;
    });
    msg += `🌐 <a href="${escapeHtml(webUrl)}/assignments">Open Problem Sets Manager</a>`;

    await ctx.reply(msg, {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: '📚 View Problem Sets', url: `${webUrl}/assignments` },
            { text: '🏆 Leaderboard', url: `${webUrl}/leaderboard` },
          ],
        ],
      },
    });
  } catch (err: any) {
    await ctx.reply(`❌ Error fetching assignments: ${escapeHtml(err.message)}`, { parse_mode: 'HTML' });
  }
});

bot.command('my', async (ctx) => {
  try {
    const data = await apiGet<TeacherDashboardResponse>('/api/me');
    const t = data.teacher;

    const message =
      `👨‍🏫 <b>Teacher Profile: ${escapeHtml(t.name)}</b> (<code>@${escapeHtml(t.handle)}</code>)\n\n` +
      `⭐ <b>Rating:</b> ${t.rating} (${escapeHtml(t.rank)})\n` +
      `🏆 <b>Max Rating:</b> ${t.maxRating} (${escapeHtml(t.maxRank)})\n` +
      `🎯 <b>Problems Solved:</b> ${t.totalSolved}\n` +
      `📊 <b>Total Contests:</b> ${t.totalContests}\n\n` +
      `🌐 <a href="${escapeHtml(webUrl)}">View Web Dashboard</a>`;

    await ctx.reply(message, { parse_mode: 'HTML' });
  } catch (err: any) {
    await ctx.reply(`❌ Error fetching teacher data: ${escapeHtml(err.message)}`, { parse_mode: 'HTML' });
  }
});

bot.command('class', async (ctx) => {
  try {
    const summary = await apiGet<ClassSummary>('/api/analytics');

    const message =
      `🏫 <b>Classroom Analytics Overview</b>\n\n` +
      `👥 <b>Total Students:</b> ${summary.totalStudents} (${summary.activeStudents} active)\n` +
      `📈 <b>Average Rating:</b> ${summary.averageRating}\n` +
      `🎯 <b>Median Rating:</b> ${summary.medianRating}\n` +
      `🌟 <b>Highest Rating:</b> ${summary.highestRating}\n` +
      `📉 <b>Lowest Rating:</b> ${summary.lowestRating}\n` +
      `✅ <b>Total Solved Problems:</b> ${summary.totalSolvedProblems}\n` +
      `📊 <b>Avg Solved Per Student:</b> ${summary.averageSolvedProblems}\n` +
      `🏆 <b>Total Contests Attended:</b> ${summary.totalContestsParticipated}`;

    await ctx.reply(message, { parse_mode: 'HTML' });
  } catch (err: any) {
    await ctx.reply(`❌ Error fetching class data: ${escapeHtml(err.message)}`, { parse_mode: 'HTML' });
  }
});

bot.command('students', sendStudentsList);
bot.command('leaderboard', sendLeaderboard);
bot.command('next', sendNextContest);

bot.command('contests', async (ctx) => {
  try {
    const contests = await apiGet<ContestRecord[]>('/api/contests/upcoming');
    if (!contests || contests.length === 0) {
      return ctx.reply('No upcoming contests found.');
    }

    let msg = `🗓️ <b>Upcoming Codeforces Contests</b>\n\n`;
    contests.slice(0, 5).forEach((c) => {
      const date = new Date(c.startTime).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      const hours = Math.floor(c.durationSeconds / 3600);
      const mins = Math.floor((c.durationSeconds % 3600) / 60);

      msg += `🏆 <b>${escapeHtml(c.name)}</b>\n`;
      msg += `📅 <b>Starts:</b> ${escapeHtml(date)}\n`;
      msg += `⏱️ <b>Duration:</b> ${hours}h ${mins > 0 ? mins + 'm' : ''}\n\n`;
    });

    await ctx.reply(msg, { parse_mode: 'HTML' });
  } catch (err: any) {
    await ctx.reply(`❌ Error fetching contests: ${escapeHtml(err.message)}`, { parse_mode: 'HTML' });
  }
});

bot.command('rating', async (ctx) => {
  const parts = ctx.message.text.split(' ');
  const handle = parts[1];

  if (!handle) {
    return ctx.reply('Usage: <code>/rating &lt;codeforces_handle&gt;</code>', { parse_mode: 'HTML' });
  }

  try {
    const user = await apiGet<any>(`/api/codeforces/user/${handle.trim()}`);

    const msg =
      `👤 <b>Codeforces Profile: ${escapeHtml(user.handle)}</b>\n\n` +
      `⭐ <b>Rating:</b> ${user.rating || 0} (${escapeHtml(user.rank || 'unrated')})\n` +
      `🏆 <b>Max Rating:</b> ${user.maxRating || 0} (${escapeHtml(user.maxRank || 'unrated')})\n` +
      `🌍 <b>Country:</b> ${escapeHtml(user.country || 'N/A')}\n` +
      `🏢 <b>Organization:</b> ${escapeHtml(user.organization || 'N/A')}\n` +
      `🤝 <b>Contribution:</b> ${user.contribution || 0}`;

    await ctx.reply(msg, { parse_mode: 'HTML' });
  } catch (err: any) {
    await ctx.reply(
      `❌ Codeforces handle "${escapeHtml(handle)}" not found or error: ${escapeHtml(err.message)}`,
      { parse_mode: 'HTML' }
    );
  }
});

bot.command('problems', async (ctx) => {
  const parts = ctx.message.text.split(' ');
  const handle = parts[1];

  if (!handle) {
    return ctx.reply('Usage: <code>/problems &lt;codeforces_handle&gt;</code>', { parse_mode: 'HTML' });
  }

  try {
    const students = await apiGet<any[]>('/api/students');
    const matched = students.find(
      (s) => s.codeforcesHandle.toLowerCase() === handle.trim().toLowerCase()
    );

    if (matched && matched.stats) {
      const s = matched.stats;
      return ctx.reply(
        `📊 <b>Classroom Solved Stats: @${escapeHtml(matched.codeforcesHandle)}</b> (${escapeHtml(matched.name)})\n\n` +
          `✅ <b>Total Solved:</b> ${s.solvedCount} problems\n` +
          `⭐ <b>Rating:</b> ${s.rating || 'Unrated'} (${escapeHtml(s.rank || 'unrated')})\n` +
          `🏆 <b>Contests Attended:</b> ${s.contestCount || 0}\n\n` +
          `<a href="${escapeHtml(webUrl)}/students/${escapeHtml(matched.id)}">View Profile on Dashboard</a>`,
        { parse_mode: 'HTML' }
      );
    }

    const user = await apiGet<any>(`/api/codeforces/user/${handle.trim()}`);
    ctx.reply(
      `📊 <b>Codeforces Profile: @${escapeHtml(user.handle)}</b>\n\n` +
        `⭐ <b>Rating:</b> ${user.rating || 0} (${escapeHtml(user.rank || 'unrated')})\n` +
        `🏆 <b>Max Rating:</b> ${user.maxRating || 0} (${escapeHtml(user.maxRank || 'unrated')})\n\n` +
        `💡 Enroll in classroom to track submissions: <code>/join ${escapeHtml(user.handle)}</code>`,
      { parse_mode: 'HTML' }
    );
  } catch (err: any) {
    await ctx.reply(
      `❌ Error checking problems for "${escapeHtml(handle)}": ${escapeHtml(err.message)}`,
      { parse_mode: 'HTML' }
    );
  }
});

async function handleCoachDiagnosticCommand(ctx: any) {
  const parts = String(ctx.message?.text || '').trim().split(/\s+/);
  const rawArg = parts[1]?.replace(/^@/, '').trim();
  const fallbackUsername = String(ctx.from?.username || '').replace(/^@/, '').trim();
  const targetHandle = rawArg || fallbackUsername;

  if (!targetHandle) {
    return ctx.reply(
      `ℹ️ Usage: <code>/coach &lt;codeforces_handle&gt;</code> or <code>/progress &lt;codeforces_handle&gt;</code>`,
      { parse_mode: 'HTML' }
    );
  }

  try {
    const res = await apiGet<{ success: boolean; diagnostic?: AICoachStudentDiagnostic }>(
      `/api/ai/coach?studentId=${encodeURIComponent(targetHandle)}`
    );
    const d = res.diagnostic;
    if (!d) {
      return ctx.reply(`❌ Could not generate diagnostic for <code>@${escapeHtml(targetHandle)}</code>.`, {
        parse_mode: 'HTML',
      });
    }

    const delta = d.momentum?.ratingDeltaLast5 ?? 0;
    const deltaStr = delta >= 0 ? `+${delta}` : `${delta}`;
    let msg =
      `🧠 <b>AI Coach Diagnostic: ${escapeHtml(d.name)}</b> (<code>@${escapeHtml(d.handle)}</code>)\n\n` +
      `⭐ <b>Rating:</b> <b>${d.currentRating || 'Unrated (800 baseline)'}</b> | <b>Trend:</b> <code>${escapeHtml(d.performanceTrend)}</code>\n` +
      `📈 <b>Momentum (Last 5):</b> ${escapeHtml(deltaStr)} | <b>7d Solves:</b> ${d.momentum?.solved7d ?? 0} | <b>Accuracy:</b> ${d.accuracyRate}%\n`;

    if (d.weaknesses.length > 0) {
      msg += `\n⚠️ <b>Bayesian Weak Topics:</b>\n`;
      d.weaknesses.slice(0, 3).forEach((w) => {
        msg += `• <code>${escapeHtml(w.topic)}</code> (${escapeHtml(w.severity)} — ${w.successRate}% pass, ${w.solvedCount}/${w.totalAttempts})\n`;
      });
    }

    if (d.recommendations.length > 0) {
      msg += `\n🎯 <b>3-Tier ZPD Practice Plan:</b>\n`;
      d.recommendations.slice(0, 3).forEach((r) => {
        msg += `• <b>${escapeHtml(r.difficultyTier.toUpperCase())} (${r.rating}):</b> <a href="${escapeHtml(r.url)}">${escapeHtml(r.problemId)} — ${escapeHtml(r.name)}</a>\n`;
      });
    }

    msg += `\n🌐 <a href="${escapeHtml(webUrl)}/students/${escapeHtml(d.studentId)}">Open Student Profile</a>`;
    await ctx.reply(msg, { parse_mode: 'HTML', link_preview_options: { is_disabled: true } } as any);
  } catch (err: any) {
    await ctx.reply(
      `❌ AI Coach lookup failed for <code>@${escapeHtml(targetHandle)}</code>: ${escapeHtml(err.message)}`,
      { parse_mode: 'HTML' }
    );
  }
}

bot.command(['progress', 'coach', 'recommend'], handleCoachDiagnosticCommand);

bot.command(['ai', 'ask'], async (ctx) => {
  const question = String(ctx.message?.text || '')
    .replace(/^\/(?:ai|ask)(?:@\S+)?\s*/i, '')
    .trim();

  if (!question) {
    return ctx.reply(
      `💬 <b>Ask the AI Coach Assistant</b>\n\nUsage: <code>/ai &lt;your question&gt;</code>\n<i>Example:</i> <code>/ai Which topics should the class drill before the next Div. 3 round?</code>`,
      { parse_mode: 'HTML' }
    );
  }

  try {
    const res = await apiPost<{ success: boolean; answer?: string }>('/api/ai/coach', {
      question: question.slice(0, 500),
      useLLM: true,
    });
    const replyText = res.answer || 'No response returned from AI Coach.';
    await ctx.reply(`🤖 <b>AI Coach Response</b>\n\n${escapeHtml(replyText)}`, {
      parse_mode: 'HTML',
    });
  } catch (err: any) {
    await ctx.reply(`❌ AI Coach error: ${escapeHtml(err.message)}`, { parse_mode: 'HTML' });
  }
});

bot.command(['delete', 'remove'], async (ctx) => {
  if (!isTeacherCtx(ctx)) {
    return ctx.reply('🚫 Only verified classroom teachers can remove students.', {
      parse_mode: 'HTML',
    });
  }

  const targetHandle = String(ctx.message?.text || '')
    .trim()
    .split(/\s+/)[1]
    ?.replace(/^@/, '')
    .trim();

  if (!targetHandle) {
    return ctx.reply(
      `⚠️ Usage: <code>/delete &lt;codeforces_handle&gt;</code>`,
      { parse_mode: 'HTML' }
    );
  }

  if (!adminAuthToken) {
    return ctx.reply(
      `⚠️ <code>ADMIN_API_KEY</code> is not configured in local bot env; use the 24/7 cloud webhook or dashboard to delete students.`,
      { parse_mode: 'HTML' }
    );
  }

  try {
    const res = await fetch(
      `${apiUrl}/api/students/detail?id=${encodeURIComponent(targetHandle)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminAuthToken}` },
      }
    );
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `HTTP ${res.status}`);
    }
    await ctx.reply(
      `🗑️ Student <code>@${escapeHtml(targetHandle)}</code> has been removed from the classroom.`,
      { parse_mode: 'HTML' }
    );
  } catch (err: any) {
    await ctx.reply(`❌ Failed to remove student: ${escapeHtml(err.message)}`, {
      parse_mode: 'HTML',
    });
  }
});

// Contest automated reminders cron (every 10 minutes, only when local polling daemon is explicitly active)
cron.schedule('*/10 * * * *', async () => {
  if (process.env.ALLOW_LOCAL_POLLING !== 'true') return;
  if (!token || adminIds.length === 0) return;

  try {
    const contests = await apiGet<ContestRecord[]>('/api/contests/upcoming');
    const now = Date.now();

    for (const c of contests) {
      const cid = String(c.codeforcesContestId || c.id);
      if (notifiedContests.has(cid)) continue;

      const startTime = new Date(c.startTime).getTime();
      const diffMinutes = Math.floor((startTime - now) / 60000);

      if (diffMinutes >= 20 && diffMinutes <= 35) {
        const msg =
          `🏆 <b>CODEFORCES CONTEST REMINDER</b>\n\n` +
          `<b>${escapeHtml(c.name)}</b>\n\n` +
          `⏱️ Starts in <b>~${diffMinutes} minutes</b>!\n` +
          `Duration: ${Math.floor(c.durationSeconds / 3600)}h\n\n` +
          `Good luck to all students!`;

        for (const adminId of adminIds) {
          try {
            await bot.telegram.sendMessage(adminId, msg, { parse_mode: 'HTML' });
          } catch (e) {
            console.error(`Failed to send reminder to ${adminId}:`, e);
          }
        }
        notifiedContests.add(cid);
      }
    }
  } catch (err) {
    console.error('Error during scheduled contest reminder check:', err);
  }
});

// Launch polling only when explicitly opted-in to avoid deleting production Vercel webhook
if (process.env.ALLOW_LOCAL_POLLING !== 'true') {
  console.warn(
    'ℹ️ Local Telegraf polling is disabled (ALLOW_LOCAL_POLLING !== "true") because polling deletes the 24/7 Vercel webhook.\n' +
      '   Use a separate dev bot token and set ALLOW_LOCAL_POLLING=true if you ever want local polling.'
  );
} else if (token && token !== 'dummy_token') {
  bot.telegram
    .getMe()
    .then((botInfo) => {
      console.log(`🤖 Telegram Bot (@${botInfo.username}) is active in local polling mode!`);
    })
    .catch((err) => {
      console.error('❌ Failed to connect to Telegram Bot API:', err.message);
    });

  bot.launch().catch((err) => {
    console.error('❌ Telegram Bot polling error:', err.message);
  });

  process.once('SIGINT', () => bot.stop('SIGINT'));
  process.once('SIGTERM', () => bot.stop('SIGTERM'));
}
