import solvedProblemsData from '../data/solved_problems.json';

export interface PotdProblem {
  key: string;
  contestId: number;
  index: string;
  name: string;
  rating: number;
  tags: string[];
  url: string;
  solutionHint?: string;
  hasHubSolution?: boolean;
}

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

export function getBotToken(settingsToken?: string): string {
  return (process.env.TELEGRAM_BOT_TOKEN || settingsToken || '').trim();
}

export function getWebUrl(): string {
  return (
    process.env.WEB_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://codeforces-classroom-hub.vercel.app'
  ).replace(/\/+$/, '');
}

export async function telegramApi(
  method: string,
  payload: Record<string, any> = {},
  tokenOverride?: string
): Promise<{ ok: boolean; result?: any; description?: string; error_code?: number }> {
  const token = getBotToken(tokenOverride);
  if (!token) {
    console.error(`[Telegram API] Missing bot token for method ${method}`);
    return { ok: false, description: 'Telegram bot token is not configured.' };
  }

  const endpoint = `https://api.telegram.org/bot${token}/${method}`;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({
      ok: false,
      description: `HTTP ${res.status}`,
      error_code: res.status,
    }));

    if (!res.ok || !data.ok) {
      const desc = data.description || `HTTP ${res.status}`;
      console.error(`[Telegram API] ${method} failed:`, desc);

      // Retry sendMessage as plain text if Telegram rejects entity formatting
      if (
        method === 'sendMessage' &&
        payload.parse_mode &&
        /parse entities|can't parse/i.test(desc)
      ) {
        const plainPayload: Record<string, any> = {
          ...payload,
          text: stripHtml(String(payload.text || '')),
        };
        delete plainPayload.parse_mode;
        const retryRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(plainPayload),
        });
        const retryData = await retryRes.json().catch(() => ({ ok: false }));
        if (retryRes.ok && retryData.ok) return retryData;
      }

      return { ok: false, description: desc, error_code: data.error_code || res.status };
    }

    return data;
  } catch (err: any) {
    console.error(`[Telegram API] ${method} network error:`, err?.message || err);
    return { ok: false, description: err?.message || 'Telegram network error' };
  }
}

export async function sendHtmlMessage(
  chatId: number | string,
  html: string,
  extra: Record<string, any> = {},
  tokenOverride?: string
) {
  return telegramApi(
    'sendMessage',
    {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...extra,
    },
    tokenOverride
  );
}

export async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string,
  showAlert?: boolean,
  tokenOverride?: string
) {
  return telegramApi(
    'answerCallbackQuery',
    {
      callback_query_id: callbackQueryId,
      ...(text ? { text } : {}),
      ...(showAlert ? { show_alert: true } : {}),
    },
    tokenOverride
  );
}

export function parseIdList(raw?: string): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function isTeacherUser(params: {
  fromId: string;
  fromUsername: string;
  adminIds: string[];
  teacherHandle: string;
}): boolean {
  // Anyone can take a free Telegram username, so it only counts until the first teacher ID is known
  if (params.adminIds.length > 0) {
    return params.adminIds.includes(String(params.fromId || '').trim());
  }
  const username = (params.fromUsername || '').replace(/^@/, '').trim().toLowerCase();
  const teacher = (params.teacherHandle || '').replace(/^@/, '').trim().toLowerCase();
  return Boolean(username && teacher && username === teacher);
}

export function webButton(text: string, url: string, isPrivateChat: boolean) {
  return isPrivateChat ? { text, web_app: { url } } : { text, url };
}

export const BOT_COMMANDS = [
  { command: 'start', description: 'Interactive classroom menu & greeting' },
  { command: 'me', description: 'Your personal stats, streak & ZPD practice' },
  { command: 'leaderboard', description: 'Classroom rankings and standings' },
  { command: 'progress', description: 'Rating changes & weakness breakdown (/progress [handle])' },
  { command: 'coach', description: 'AI Coach diagnostic & ZPD plan (/coach [handle])' },
  { command: 'potd', description: 'Daily Problem of the Day + solve verifier' },
  { command: 'hint', description: 'Progressive problem hints (/hint 1352C)' },
  { command: 'next', description: 'Next Codeforces contest countdown' },
  { command: 'contests', description: 'Upcoming contest schedule' },
  { command: 'homework', description: 'Active problem sets & due dates' },
  { command: 'students', description: 'Enrolled student roster & ratings' },
  { command: 'class', description: 'Classroom overview & average rating' },
  { command: 'my', description: 'Coach profile & live stats' },
  { command: 'rating', description: 'Check Codeforces rating (/rating <handle>)' },
  { command: 'problems', description: 'Solved problems lookup (/problems <handle>)' },
  { command: 'join', description: 'Enroll student (/join <handle> [name] [age])' },
  { command: 'ai', description: 'Ask AI teaching assistant (/ai <question>)' },
  { command: 'broadcast', description: '[Teacher] Announce message to class' },
  { command: 'sync', description: '[Teacher] Refresh all student CF stats' },
  { command: 'linkgroup', description: '[Teacher] Link current group for alerts' },
  { command: 'myid', description: 'Show your Telegram user & chat ID' },
  { command: 'help', description: 'Help guide and full command list' },
];

export function getTashkentDateParts(nowMs: number = Date.now()): {
  dateStr: string;
  hour: number;
  dayOfWeek: number;
  isoWeekKey: string;
} {
  // UTC+5 (Asia/Tashkent)
  const d = new Date(nowMs + 5 * 3600 * 1000);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;
  const hour = d.getUTCHours();
  const dayOfWeek = d.getUTCDay(); // 0 = Sunday

  // ISO week key (YYYY-Www)
  const temp = new Date(Date.UTC(year, d.getUTCMonth(), d.getUTCDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const isoWeekKey = `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;

  return { dateStr, hour, dayOfWeek, isoWeekKey };
}

const CURATED_POTD: PotdProblem[] = [
  // 800 - 1200
  {
    key: '467A',
    contestId: 467,
    index: 'A',
    name: 'George and Accommodation',
    rating: 800,
    tags: ['implementation'],
    url: 'https://codeforces.com/problemset/problem/467/A',
    solutionHint: 'Check whether q_i - p_i >= 2 for each room.',
  },
  {
    key: '580A',
    contestId: 580,
    index: 'A',
    name: 'Kefa and First Steps',
    rating: 900,
    tags: ['dp', 'implementation'],
    url: 'https://codeforces.com/problemset/problem/580/A',
    solutionHint: 'Track the current non-decreasing contiguous segment length in one O(n) pass.',
  },
  {
    key: '706B',
    contestId: 706,
    index: 'B',
    name: 'Interesting drink',
    rating: 1100,
    tags: ['binary search', 'dp', 'sortings'],
    url: 'https://codeforces.com/problemset/problem/706/B',
    solutionHint: 'Sort shop prices once, then answer each query with upper_bound in O(log n).',
  },
  {
    key: '158B',
    contestId: 158,
    index: 'B',
    name: 'Taxi',
    rating: 1100,
    tags: ['greedy', 'implementation'],
    url: 'https://codeforces.com/problemset/problem/158/B',
    solutionHint: 'Count sizes 1..4; pair 3s with 1s, pair 2s together, then pack leftover 2/1s.',
  },
  {
    key: '1352C',
    contestId: 1352,
    index: 'C',
    name: 'K-th Not Divisible by n',
    rating: 1200,
    tags: ['binary search', 'math'],
    url: 'https://codeforces.com/problemset/problem/1352/C',
    solutionHint: 'Each block of n numbers has (n-1) non-multiples, or binary search x - floor(x/n) >= k.',
  },
  // 1200 - 1600
  {
    key: '189A',
    contestId: 189,
    index: 'A',
    name: 'Cut Ribbon',
    rating: 1300,
    tags: ['dp', 'brute force'],
    url: 'https://codeforces.com/problemset/problem/189/A',
    solutionHint: '1D DP where dp[i] = max pieces for length i, transitioning from i-a, i-b, i-c.',
  },
  {
    key: '1360E',
    contestId: 1360,
    index: 'E',
    name: 'Polygon',
    rating: 1300,
    tags: ['greedy', 'implementation'],
    url: 'https://codeforces.com/problemset/problem/1360/E',
    solutionHint: 'Every 1 not on the bottom or right border must have a 1 directly right or below.',
  },
  {
    key: '279B',
    contestId: 279,
    index: 'B',
    name: 'Books',
    rating: 1400,
    tags: ['two pointers', 'binary search'],
    url: 'https://codeforces.com/problemset/problem/279/B',
    solutionHint: 'Maintain a sliding window [l..r] whose sum <= t and maximize r - l + 1.',
  },
  {
    key: '479C',
    contestId: 479,
    index: 'C',
    name: 'Exams',
    rating: 1400,
    tags: ['greedy', 'sortings'],
    url: 'https://codeforces.com/problemset/problem/479/C',
    solutionHint: 'Sort by (a_i, b_i); greedily pick b_i whenever b_i >= last_day, else a_i.',
  },
  {
    key: '1365C',
    contestId: 1365,
    index: 'C',
    name: 'Rotation Matching',
    rating: 1400,
    tags: ['constructive algorithms', 'greedy'],
    url: 'https://codeforces.com/problemset/problem/1365/C',
    solutionHint: 'Compute cyclic shift (posA[v] - posB[v] + n) % n for each value and take max frequency.',
  },
  {
    key: '455A',
    contestId: 455,
    index: 'A',
    name: 'Boredom',
    rating: 1500,
    tags: ['dp'],
    url: 'https://codeforces.com/problemset/problem/455/A',
    solutionHint: 'Aggregate cnt[x] * x as value v[x], then run House-Robber DP: dp[i] = max(dp[i-1], dp[i-2] + v[i]).',
  },
  // 1600 - 2000
  {
    key: '1389B',
    contestId: 1389,
    index: 'B',
    name: 'Array Walk',
    rating: 1600,
    tags: ['dp', 'greedy'],
    url: 'https://codeforces.com/problemset/problem/1389/B',
    solutionHint: 'Fix the number of left moves z (0..5) and track the best adjacent pair before stopping.',
  },
  {
    key: '1622C',
    contestId: 1622,
    index: 'C',
    name: 'Set or Decrease',
    rating: 1600,
    tags: ['binary search', 'greedy', 'sortings'],
    url: 'https://codeforces.com/problemset/problem/1622/C',
    solutionHint: 'Sort ascending; decrease the minimum element first, then overwrite the largest y elements.',
  },
  {
    key: '1365D',
    contestId: 1365,
    index: 'D',
    name: 'Solve The Maze',
    rating: 1700,
    tags: ['dfs and similar', 'graphs', 'shortest paths'],
    url: 'https://codeforces.com/problemset/problem/1365/D',
    solutionHint: 'Wall off all 4 neighbors of every B cell (unless G), then run BFS from exit (n, m).',
  },
  {
    key: '1354C2',
    contestId: 1354,
    index: 'C2',
    name: 'Not So Simple Polygon Embedding',
    rating: 1800,
    tags: ['geometry', 'math'],
    url: 'https://codeforces.com/problemset/problem/1354/C2',
    solutionHint: 'Minimal bounding square aligns at angle pi/(4n) for odd n; project circumradius.',
  },
];

function buildPotdPool(): PotdProblem[] {
  const map = new Map<string, PotdProblem>();

  for (const p of CURATED_POTD) {
    map.set(p.key, p);
  }

  const rawItems = Array.isArray(solvedProblemsData) ? solvedProblemsData : [];
  for (const item of rawItems as any[]) {
    if (item?.platform !== 'Codeforces' || !item.contestId || !item.index) continue;
    const contestId = Number(item.contestId);
    const index = String(item.index).toUpperCase();
    const key = `${contestId}${index}`;

    let parsedName = item.title || `Problem ${key}`;
    let parsedHint: string | undefined;
    if (typeof item.codeContent === 'string') {
      const firstLine = item.codeContent.split(/\r?\n/)[0]?.trim() || '';
      const m = firstLine.match(/^\/\/\s*Codeforces\s+\S+\s*-\s*([^|]+?)(?:\|\s*(.+))?$/i);
      if (m) {
        parsedName = m[1].trim();
        if (m[2]) parsedHint = m[2].trim();
      }
    }

    const existing = map.get(key);
    if (existing) {
      map.set(key, {
        ...existing,
        hasHubSolution: true,
        solutionHint: existing.solutionHint || parsedHint,
      });
    } else {
      map.set(key, {
        key,
        contestId,
        index,
        name: parsedName,
        rating: Number(item.rating) || 800,
        tags: Array.isArray(item.tags) && item.tags.length > 0 ? item.tags : ['implementation'],
        url: item.url || `https://codeforces.com/problemset/problem/${contestId}/${index}`,
        solutionHint: parsedHint,
        hasHubSolution: true,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.rating - b.rating || a.contestId - b.contestId);
}

export const POTD_POOL: PotdProblem[] = buildPotdPool();

export function getDailyPotd(target: string = 'all', dateStr?: string): PotdProblem {
  let filtered = POTD_POOL;
  if (target === '800-1200') {
    filtered = POTD_POOL.filter((p) => p.rating >= 800 && p.rating <= 1200);
  } else if (target === '1200-1600') {
    filtered = POTD_POOL.filter((p) => p.rating > 1200 && p.rating <= 1600);
  } else if (target === '1600-2000') {
    filtered = POTD_POOL.filter((p) => p.rating > 1600 && p.rating <= 2000);
  }
  if (filtered.length === 0) {
    filtered = POTD_POOL;
  }

  const activeDate = dateStr || getTashkentDateParts().dateStr;
  const dayNumber = Math.floor(Date.parse(`${activeDate}T00:00:00Z`) / 86400000);
  const idx = Math.abs(dayNumber) % filtered.length;
  return filtered[idx];
}

export function normalizeProblemCode(
  input: string
): { key: string; contestId: number; index: string } | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(
    /codeforces\.com\/(?:problemset\/problem|contest)\/(\d+)\/(?:problem\/)?([a-zA-Z0-9]+)/i
  );
  if (urlMatch) {
    const contestId = parseInt(urlMatch[1], 10);
    const index = urlMatch[2].toUpperCase();
    return { key: `${contestId}${index}`, contestId, index };
  }

  const slashMatch = trimmed.match(/^(\d+)\s*[-/ ]\s*([a-zA-Z0-9]+)$/);
  if (slashMatch) {
    const contestId = parseInt(slashMatch[1], 10);
    const index = slashMatch[2].toUpperCase();
    return { key: `${contestId}${index}`, contestId, index };
  }

  const compactMatch = trimmed.match(/^(\d+)([a-zA-Z][a-zA-Z0-9]*)$/);
  if (compactMatch) {
    const contestId = parseInt(compactMatch[1], 10);
    const index = compactMatch[2].toUpperCase();
    return { key: `${contestId}${index}`, contestId, index };
  }

  return null;
}

export function getSolvedProblemKeySet(student: { submissions?: any[] }): Set<string> {
  const solved = new Set<string>();
  if (!Array.isArray(student?.submissions)) return solved;

  for (const s of student.submissions) {
    if (s?.verdict !== 'OK') continue;
    const idx = s.index || s.problemIndex || '';
    if (s.contestId && idx) {
      solved.add(`${s.contestId}${String(idx).toUpperCase()}`);
    } else if (s.problemId) {
      solved.add(String(s.problemId).toUpperCase());
    }
  }
  return solved;
}

export interface StudentProgressSummary {
  totalSolved: number;
  solved7d: number;
  solved30d: number;
  accuracyRate: number;
  totalTrackedSubs: number;
  currentRating: number;
  maxRating: number;
  rank: string;
  latestRatingDelta: number | null;
  recentContests: Array<{
    contestName: string;
    rank: number;
    oldRating: number;
    newRating: number;
    delta: number;
  }>;
  weakTopics: Array<{ tag: string; accuracy: number; attempted: number; solved: number }>;
  recommendations: {
    warmup: PotdProblem | null;
    target: PotdProblem | null;
    stretch: PotdProblem | null;
  };
}

export function buildStudentProgressData(student: any): StudentProgressSummary {
  const subs = Array.isArray(student?.submissions) ? student.submissions : [];
  const solvedSet = getSolvedProblemKeySet(student);
  const now = Date.now();
  const ms7d = 7 * 24 * 3600 * 1000;
  const ms30d = 30 * 24 * 3600 * 1000;
  const solved7dKeys = new Set<string>();
  const solved30dKeys = new Set<string>();
  const tagMap = new Map<string, { attempted: number; solved: number }>();
  let okCount = 0;

  for (const s of subs) {
    const isOk = s?.verdict === 'OK';
    if (isOk) okCount++;

    const pKey =
      s?.contestId && (s?.index || s?.problemIndex)
        ? `${s.contestId}${String(s.index || s.problemIndex).toUpperCase()}`
        : String(s?.problemId || '').toUpperCase();

    const subTime = s?.submittedAt ? new Date(s.submittedAt).getTime() : 0;
    if (isOk && pKey && subTime > 0) {
      const ageMs = now - subTime;
      if (ageMs <= ms7d) solved7dKeys.add(pKey);
      if (ageMs <= ms30d) solved30dKeys.add(pKey);
    }

    let tags: string[] = [];
    try {
      tags =
        typeof s?.tags === 'string'
          ? JSON.parse(s.tags)
          : Array.isArray(s?.tags)
          ? s.tags
          : [];
    } catch {}

    for (const tag of tags) {
      const cur = tagMap.get(tag) || { attempted: 0, solved: 0 };
      cur.attempted++;
      if (isOk) cur.solved++;
      tagMap.set(tag, cur);
    }
  }

  const weakTopics = Array.from(tagMap.entries())
    .filter(([, v]) => v.attempted >= 2)
    .map(([tag, v]) => ({
      tag,
      accuracy: Math.round((v.solved / v.attempted) * 100),
      attempted: v.attempted,
      solved: v.solved,
    }))
    .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted)
    .slice(0, 3);

  const cps = Array.isArray(student?.contestParticipations) ? student.contestParticipations : [];
  const recentContests = cps.slice(-5).reverse().map((cp: any) => {
    const oldR = Number(cp.oldRating || 0);
    const newR = Number(cp.newRating || 0);
    return {
      contestName: cp.contest?.name || cp.contestName || `Contest #${cp.contestId || ''}`,
      rank: Number(cp.rank || 0),
      oldRating: oldR,
      newRating: newR,
      delta: newR - oldR,
    };
  });

  const currentRating = Number(student?.stats?.rating || 0);
  const maxRating = Number(student?.stats?.maxRating || currentRating || 0);
  const rank = String(student?.stats?.rank || 'unrated');
  const latestRatingDelta = recentContests.length > 0 ? recentContests[0].delta : null;

  // 3-tier Zone of Proximal Development recommendations
  const baseRating = currentRating > 0 ? currentRating : 900;
  const weakTagSet = new Set(weakTopics.map((w) => w.tag));
  const unsolved = POTD_POOL.filter((p) => !solvedSet.has(p.key));
  const usedKeys = new Set<string>();

  const pickTier = (minR: number, maxR: number): PotdProblem | null => {
    const mid = (minR + maxR) / 2;
    const inBand = unsolved.filter((p) => !usedKeys.has(p.key) && p.rating >= minR && p.rating <= maxR);
    const pool = inBand.length > 0 ? inBand : unsolved.filter((p) => !usedKeys.has(p.key));
    if (pool.length === 0) return null;

    pool.sort((a, b) => {
      const aWeak = a.tags.some((t) => weakTagSet.has(t)) ? 1 : 0;
      const bWeak = b.tags.some((t) => weakTagSet.has(t)) ? 1 : 0;
      if (aWeak !== bWeak) return bWeak - aWeak;
      return Math.abs(a.rating - mid) - Math.abs(b.rating - mid);
    });

    const chosen = pool[0];
    usedKeys.add(chosen.key);
    return chosen;
  };

  return {
    totalSolved: Number(student?.stats?.solvedCount || solvedSet.size),
    solved7d: solved7dKeys.size,
    solved30d: solved30dKeys.size,
    accuracyRate: subs.length > 0 ? Math.round((okCount / subs.length) * 100) : 0,
    totalTrackedSubs: subs.length,
    currentRating,
    maxRating,
    rank,
    latestRatingDelta,
    recentContests,
    weakTopics,
    recommendations: {
      warmup: pickTier(baseRating - 200, baseRating - 50),
      target: pickTier(baseRating - 50, baseRating + 100),
      stretch: pickTier(baseRating + 100, baseRating + 250),
    },
  };
}

export async function callClassroomAI(
  prompt: string,
  contextText: string,
  fallbackFn?: () => string
): Promise<string> {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;

  if (geminiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: contextText }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 900, temperature: 0.6 },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return escapeHtml(text);
      } else {
        console.error('[Gemini API] HTTP', res.status);
      }
    } catch (e: any) {
      console.error('[Gemini API] Error:', e?.message || e);
    }
  }

  if (openAiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: contextText },
            { role: 'user', content: prompt },
          ],
          max_tokens: 800,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) return escapeHtml(text);
      } else {
        console.error('[OpenAI API] HTTP', res.status);
      }
    } catch (e: any) {
      console.error('[OpenAI API] Error:', e?.message || e);
    }
  }

  if (fallbackFn) {
    return fallbackFn();
  }

  return (
    `🤖 <b>Classroom AI Assistant</b>\n\n` +
    `Ask me about:\n` +
    `• <i>"Who is leading the class?"</i>\n` +
    `• <i>"What topics should students practice next?"</i>\n` +
    `• <i>"Explain dynamic programming or segment trees"</i>\n\n` +
    `💡 Or use <code>/hint 1352C</code> for progressive problem hints.`
  );
}

const TOPIC_HINT_TEMPLATES: Record<string, { obs: string; algo: string; steps: string }> = {
  dp: {
    obs: 'Notice overlapping subproblems where optimal answers for smaller prefixes/values compose into larger ones.',
    algo: 'Dynamic Programming — define a clean state dp[i] (or dp[i][j]) and its base case.',
    steps: '1) Write down what dp[state] represents.\n2) Derive the recurrence from the previous states.\n3) Iterate in dependency order and take max/min/sum.',
  },
  'binary search': {
    obs: 'Check whether the validity condition is monotonic (false...false, true...true) as a parameter grows.',
    algo: 'Binary Search on Answer / Sorted Array in O(log N).',
    steps: '1) Sort input or define monotonic check(mid).\n2) Keep lo/hi invariants tight.\n3) Verify boundary cases (n = 1, max constraints).',
  },
  greedy: {
    obs: 'Look for a local choice (smallest/largest element, earliest deadline) that never hurts future options.',
    algo: 'Greedy with Sorting or Priority Queue in O(N log N).',
    steps: '1) Sort items by the key constraint.\n2) Process sequentially while maintaining a running invariant.\n3) Test against a tricky counterexample before submitting.',
  },
  graphs: {
    obs: 'Model states or grid cells as vertices and valid transitions/moves as edges.',
    algo: 'Graph Traversal (BFS for unweighted shortest paths, DFS for components).',
    steps: '1) Build adjacency list (or 4-directional grid moves).\n2) Track visited[] / dist[] before pushing to queue.\n3) Check disconnected components and 1-based indexing.',
  },
  math: {
    obs: 'Try small values of n by hand (n = 1..6) to spot a closed-form pattern, parity rule, or modular invariant.',
    algo: 'Number Theory / Algebra / Counting formula in O(1) or O(log N).',
    steps: '1) Write out small examples and inspect remainders or divisors.\n2) Watch for 64-bit integer overflow (use long long).\n3) Handle edge cases like 0, 1, or divisibility by n.',
  },
  implementation: {
    obs: 'Simulate the rules carefully step by step without overcomplicating the data structures.',
    algo: 'Direct Simulation / Counting in O(N).',
    steps: '1) Translate each rule verbatim into clear helper checks.\n2) Watch off-by-one bounds and constraints.\n3) Dry-run sample inputs line by line.',
  },
};

export async function buildProblemHint(
  problemInput: string,
  level: 1 | 2 | 3,
  contextText: string = ''
): Promise<{ html: string; problemCode: string; hasNext: boolean }> {
  const parsed = normalizeProblemCode(problemInput);
  const problemCode = parsed ? parsed.key : problemInput.trim().toUpperCase();
  const known = POTD_POOL.find((p) => p.key === problemCode);
  const problemUrl = parsed
    ? `https://codeforces.com/problemset/problem/${parsed.contestId}/${parsed.index}`
    : `https://codeforces.com/problemset`;

  const levelTitles: Record<1 | 2 | 3, string> = {
    1: 'Hint 1/3 — Intuition (No Spoilers)',
    2: 'Hint 2/3 — Algorithm & Complexity',
    3: 'Hint 3/3 — Full Approach',
  };

  let bodyText = '';

  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  if (geminiKey || openAiKey) {
    const levelInstruction =
      level === 1
        ? 'Give ONLY a gentle Level 1 intuition nudge (1-3 sentences). Do NOT name the final algorithm or give code.'
        : level === 2
        ? 'Give a Level 2 hint: name the key algorithm/data structure and expected time complexity without giving code.'
        : 'Give a Level 3 full step-by-step solution strategy and key edge cases (no long code dump).';

    const aiPrompt =
      `Codeforces Problem ${problemCode}` +
      (known ? ` ("${known.name}", rating ${known.rating}, tags: ${known.tags.join(', ')})` : '') +
      `.\n${levelInstruction}`;

    const sys =
      contextText ||
      'You are an experienced Competitive Programming coach helping a student solve a Codeforces problem incrementally.';

    const aiOut = await callClassroomAI(aiPrompt, sys, () => '');
    if (aiOut) {
      bodyText = aiOut;
    }
  }

  if (!bodyText) {
    const primaryTag =
      known?.tags.find((t) => TOPIC_HINT_TEMPLATES[t]) ||
      (known?.tags[0]?.includes('dfs') ? 'graphs' : 'implementation');
    const tpl = TOPIC_HINT_TEMPLATES[primaryTag] || TOPIC_HINT_TEMPLATES.implementation;

    if (level === 1) {
      bodyText = escapeHtml(
        known
          ? `Think about the structure of "${known.name}" (${known.rating} rated). ${tpl.obs}`
          : tpl.obs
      );
    } else if (level === 2) {
      const tagsLine = known ? `Tags: ${known.tags.join(', ')}. ` : '';
      bodyText = escapeHtml(`${tagsLine}${tpl.algo}`);
    } else {
      const hintLine = known?.solutionHint
        ? `Core idea: ${known.solutionHint}\n\n`
        : '';
      bodyText = escapeHtml(`${hintLine}${tpl.steps}`);
    }
  }

  const webUrl = getWebUrl();
  const titleLine = known
    ? `<b>${escapeHtml(known.key)} — ${escapeHtml(known.name)}</b> (★ ${known.rating})`
    : `<b>Codeforces Problem ${escapeHtml(problemCode)}</b>`;

  let html =
    `💡 <b>${levelTitles[level]}</b>\n` +
    `🎯 ${titleLine}\n\n` +
    `${bodyText}\n\n` +
    `🔗 <a href="${escapeHtml(problemUrl)}">Open Problem on Codeforces</a>`;

  if (level === 3 && known?.hasHubSolution) {
    html += `\n💻 <a href="${escapeHtml(webUrl)}/solutions">View Verified C++ Reference Solution on Hub</a>`;
  }

  return { html, problemCode, hasNext: level < 3 };
}
