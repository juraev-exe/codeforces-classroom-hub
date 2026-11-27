import { POTD_POOL, getSolvedProblemKeySet, type PotdProblem } from '../telegram-utils';
import type {
  AICoachClassroomDiagnostic,
  AICoachDiagnoseOptions,
  AICoachMomentumMetrics,
  AICoachProblemRecommendation,
  AICoachStudentDiagnostic,
  AICoachWeaknessAnalysis,
} from './ai-coach.types';

// Comprehensive curated ZPD problem bank spanning [800..2600] across core competitive programming tags
const CURATED_ZPD_CATALOG: PotdProblem[] = [
  // 800
  {
    key: '71A',
    contestId: 71,
    index: 'A',
    name: 'Way Too Long Words',
    rating: 800,
    tags: ['strings', 'implementation'],
    url: 'https://codeforces.com/problemset/problem/71/A',
  },
  {
    key: '231A',
    contestId: 231,
    index: 'A',
    name: 'Team',
    rating: 800,
    tags: ['brute force', 'greedy', 'implementation'],
    url: 'https://codeforces.com/problemset/problem/231/A',
  },
  {
    key: '1328A',
    contestId: 1328,
    index: 'A',
    name: 'Divisibility Problem',
    rating: 800,
    tags: ['math'],
    url: 'https://codeforces.com/problemset/problem/1328/A',
  },
  // 900
  {
    key: '96A',
    contestId: 96,
    index: 'A',
    name: 'Football',
    rating: 900,
    tags: ['implementation', 'strings'],
    url: 'https://codeforces.com/problemset/problem/96/A',
  },
  {
    key: '160A',
    contestId: 160,
    index: 'A',
    name: 'Twins',
    rating: 900,
    tags: ['greedy', 'sortings'],
    url: 'https://codeforces.com/problemset/problem/160/A',
  },
  {
    key: '318A',
    contestId: 318,
    index: 'A',
    name: 'Even Odds',
    rating: 900,
    tags: ['math'],
    url: 'https://codeforces.com/problemset/problem/318/A',
  },
  // 1000
  {
    key: '1A',
    contestId: 1,
    index: 'A',
    name: 'Theatre Square',
    rating: 1000,
    tags: ['math'],
    url: 'https://codeforces.com/problemset/problem/1/A',
  },
  {
    key: '122A',
    contestId: 122,
    index: 'A',
    name: 'Lucky Division',
    rating: 1000,
    tags: ['brute force', 'number theory', 'math'],
    url: 'https://codeforces.com/problemset/problem/122/A',
  },
  {
    key: '500A',
    contestId: 500,
    index: 'A',
    name: 'New Year Transportation',
    rating: 1000,
    tags: ['dfs and similar', 'graphs', 'implementation'],
    url: 'https://codeforces.com/problemset/problem/500/A',
  },
  {
    key: '1374C',
    contestId: 1374,
    index: 'C',
    name: 'Move Brackets',
    rating: 1000,
    tags: ['greedy', 'strings'],
    url: 'https://codeforces.com/problemset/problem/1374/C',
  },
  // 1100
  {
    key: '363B',
    contestId: 363,
    index: 'B',
    name: 'Fence',
    rating: 1100,
    tags: ['dp', 'two pointers'],
    url: 'https://codeforces.com/problemset/problem/363/B',
  },
  {
    key: '466A',
    contestId: 466,
    index: 'A',
    name: 'Cheap Travel',
    rating: 1100,
    tags: ['greedy', 'implementation', 'math'],
    url: 'https://codeforces.com/problemset/problem/466/A',
  },
  // 1200
  {
    key: '492B',
    contestId: 492,
    index: 'B',
    name: 'Vanya and Lanterns',
    rating: 1200,
    tags: ['binary search', 'math', 'sortings'],
    url: 'https://codeforces.com/problemset/problem/492/B',
  },
  {
    key: '327A',
    contestId: 327,
    index: 'A',
    name: 'Flipping Game',
    rating: 1200,
    tags: ['dp', 'brute force', 'implementation'],
    url: 'https://codeforces.com/problemset/problem/327/A',
  },
  {
    key: '1363A',
    contestId: 1363,
    index: 'A',
    name: 'Odd Selection',
    rating: 1200,
    tags: ['greedy', 'implementation', 'math'],
    url: 'https://codeforces.com/problemset/problem/1363/A',
  },
  // 1300
  {
    key: '230B',
    contestId: 230,
    index: 'B',
    name: 'T-primes',
    rating: 1300,
    tags: ['binary search', 'math', 'number theory'],
    url: 'https://codeforces.com/problemset/problem/230/B',
  },
  {
    key: '4C',
    contestId: 4,
    index: 'C',
    name: 'Registration System',
    rating: 1300,
    tags: ['data structures', 'hashing', 'strings'],
    url: 'https://codeforces.com/problemset/problem/4/C',
  },
  {
    key: '1294C',
    contestId: 1294,
    index: 'C',
    name: 'Product of Three Numbers',
    rating: 1300,
    tags: ['greedy', 'math', 'number theory'],
    url: 'https://codeforces.com/problemset/problem/1294/C',
  },
  // 1400
  {
    key: '520B',
    contestId: 520,
    index: 'B',
    name: 'Two Buttons',
    rating: 1400,
    tags: ['dfs and similar', 'graphs', 'greedy', 'shortest paths'],
    url: 'https://codeforces.com/problemset/problem/520/B',
  },
  {
    key: '698A',
    contestId: 698,
    index: 'A',
    name: 'Vacations',
    rating: 1400,
    tags: ['dp'],
    url: 'https://codeforces.com/problemset/problem/698/A',
  },
  // 1500
  {
    key: '580C',
    contestId: 580,
    index: 'C',
    name: 'Kefa and Park',
    rating: 1500,
    tags: ['dfs and similar', 'graphs', 'trees'],
    url: 'https://codeforces.com/problemset/problem/580/C',
  },
  {
    key: '550A',
    contestId: 550,
    index: 'A',
    name: 'Two Substrings',
    rating: 1500,
    tags: ['dp', 'greedy', 'implementation', 'strings'],
    url: 'https://codeforces.com/problemset/problem/550/A',
  },
  {
    key: '1338A',
    contestId: 1338,
    index: 'A',
    name: 'Powered Addition',
    rating: 1500,
    tags: ['bitmasks', 'greedy', 'math'],
    url: 'https://codeforces.com/problemset/problem/1338/A',
  },
  // 1600
  {
    key: '1398C',
    contestId: 1398,
    index: 'C',
    name: 'Good Subarrays',
    rating: 1600,
    tags: ['data structures', 'dp', 'math'],
    url: 'https://codeforces.com/problemset/problem/1398/C',
  },
  {
    key: '431C',
    contestId: 431,
    index: 'C',
    name: 'k-Tree',
    rating: 1600,
    tags: ['dp', 'trees'],
    url: 'https://codeforces.com/problemset/problem/431/C',
  },
  // 1700
  {
    key: '474D',
    contestId: 474,
    index: 'D',
    name: 'Flowers',
    rating: 1700,
    tags: ['dp'],
    url: 'https://codeforces.com/problemset/problem/474/D',
  },
  {
    key: '339D',
    contestId: 339,
    index: 'D',
    name: 'Xenia and Bit Operations',
    rating: 1700,
    tags: ['data structures', 'trees'],
    url: 'https://codeforces.com/problemset/problem/339/D',
  },
  {
    key: '466C',
    contestId: 466,
    index: 'C',
    name: 'Number of Ways',
    rating: 1700,
    tags: ['binary search', 'data structures', 'dp', 'two pointers'],
    url: 'https://codeforces.com/problemset/problem/466/C',
  },
  // 1800
  {
    key: '545C',
    contestId: 545,
    index: 'C',
    name: 'Woodcutters',
    rating: 1800,
    tags: ['dp', 'greedy'],
    url: 'https://codeforces.com/problemset/problem/545/C',
  },
  {
    key: '126B',
    contestId: 126,
    index: 'B',
    name: 'Password',
    rating: 1800,
    tags: ['binary search', 'dp', 'hashing', 'strings'],
    url: 'https://codeforces.com/problemset/problem/126/B',
  },
  // 1900
  {
    key: '20C',
    contestId: 20,
    index: 'C',
    name: 'Dijkstra?',
    rating: 1900,
    tags: ['graphs', 'shortest paths', 'data structures'],
    url: 'https://codeforces.com/problemset/problem/20/C',
  },
  {
    key: '459D',
    contestId: 459,
    index: 'D',
    name: 'Pashmak and Parmida\'s problem',
    rating: 1900,
    tags: ['data structures', 'divide and conquer', 'sortings'],
    url: 'https://codeforces.com/problemset/problem/459/D',
  },
  {
    key: '1324F',
    contestId: 1324,
    index: 'F',
    name: 'Maximum White Subtree',
    rating: 1900,
    tags: ['dfs and similar', 'dp', 'graphs', 'trees'],
    url: 'https://codeforces.com/problemset/problem/1324/F',
  },
  // 2000
  {
    key: '380C',
    contestId: 380,
    index: 'C',
    name: 'Sereja and Brackets',
    rating: 2000,
    tags: ['data structures', 'strings'],
    url: 'https://codeforces.com/problemset/problem/380/C',
  },
  {
    key: '1083A',
    contestId: 1083,
    index: 'A',
    name: 'The Fair Nut and the Best Path',
    rating: 2000,
    tags: ['dp', 'trees'],
    url: 'https://codeforces.com/problemset/problem/1083/A',
  },
  // 2100
  {
    key: '609E',
    contestId: 609,
    index: 'E',
    name: 'Minimum spanning tree for each edge',
    rating: 2100,
    tags: ['data structures', 'dfs and similar', 'graphs', 'trees'],
    url: 'https://codeforces.com/problemset/problem/609/E',
  },
  {
    key: '1114D',
    contestId: 1114,
    index: 'D',
    name: 'Flood Fill',
    rating: 2100,
    tags: ['dp'],
    url: 'https://codeforces.com/problemset/problem/1114/D',
  },
  // 2200
  {
    key: '86D',
    contestId: 86,
    index: 'D',
    name: 'Powerful array',
    rating: 2200,
    tags: ['data structures', 'math', 'two pointers'],
    url: 'https://codeforces.com/problemset/problem/86/D',
  },
  {
    key: '342E',
    contestId: 342,
    index: 'E',
    name: 'Xenia and Tree',
    rating: 2200,
    tags: ['data structures', 'divide and conquer', 'trees'],
    url: 'https://codeforces.com/problemset/problem/342/E',
  },
  // 2300 - 2600 (for high-rated / Master+ students)
  {
    key: '600E',
    contestId: 600,
    index: 'E',
    name: 'Lomsat gelral',
    rating: 2300,
    tags: ['data structures', 'dfs and similar', 'trees'],
    url: 'https://codeforces.com/problemset/problem/600/E',
  },
  {
    key: '438D',
    contestId: 438,
    index: 'D',
    name: 'The Child and Sequence',
    rating: 2400,
    tags: ['data structures', 'math'],
    url: 'https://codeforces.com/problemset/problem/438/D',
  },
  {
    key: '321C',
    contestId: 321,
    index: 'C',
    name: 'Ciel the Commander',
    rating: 2500,
    tags: ['divide and conquer', 'trees'],
    url: 'https://codeforces.com/problemset/problem/321/C',
  },
  {
    key: '786B',
    contestId: 786,
    index: 'B',
    name: 'Legacy',
    rating: 2600,
    tags: ['data structures', 'graphs', 'shortest paths'],
    url: 'https://codeforces.com/problemset/problem/786/B',
  },
];

function buildCoachCatalog(): PotdProblem[] {
  const map = new Map<string, PotdProblem>();
  for (const p of POTD_POOL) {
    if (p && p.key && Number.isFinite(p.rating)) {
      map.set(p.key.toUpperCase(), p);
    }
  }
  for (const p of CURATED_ZPD_CATALOG) {
    const k = p.key.toUpperCase();
    if (!map.has(k)) {
      map.set(k, p);
    }
  }
  return Array.from(map.values()).sort((a, b) => a.rating - b.rating || a.contestId - b.contestId);
}

export const COACH_PROBLEM_POOL: PotdProblem[] = buildCoachCatalog();

function safeFiniteNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function parseSafeTags(rawTags: unknown): string[] {
  if (!rawTags) return [];
  if (Array.isArray(rawTags)) {
    return rawTags
      .map((t) => (typeof t === 'string' ? t.trim().toLowerCase() : ''))
      .filter(Boolean);
  }
  if (typeof rawTags === 'string') {
    const trimmed = rawTags.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((t) => (typeof t === 'string' ? t.trim().toLowerCase() : ''))
          .filter(Boolean);
      }
    } catch {
      // Fallback for comma-separated plain strings
      if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
        return trimmed
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
      }
    }
  }
  return [];
}

function extractProblemKey(sub: any): string {
  if (!sub || typeof sub !== 'object') return '';
  const contestId = sub.contestId ?? sub.problem?.contestId;
  const idx = sub.index ?? sub.problemIndex ?? sub.problem?.index;
  if (contestId && idx) {
    return `${contestId}${String(idx).trim().toUpperCase()}`;
  }
  if (sub.problemId) {
    return String(sub.problemId).trim().toUpperCase();
  }
  return '';
}

function extractSolvedKeys(student: any): Set<string> {
  const solved = getSolvedProblemKeySet(student || {});
  const subs = Array.isArray(student?.submissions)
    ? student.submissions
    : Array.isArray(student?.recentSubmissions)
    ? student.recentSubmissions
    : [];
  for (const s of subs) {
    if (s?.verdict !== 'OK') continue;
    const key = extractProblemKey(s);
    if (key) solved.add(key);
  }
  return solved;
}

function computeLinearSlope(points: number[]): number {
  const n = points.length;
  if (n < 2) return 0;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += points[i];
    sumXY += i * points[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  const slope = (n * sumXY - sumX * sumY) / denom;
  return Math.round(slope * 10) / 10;
}

function getZpdBounds(
  baselineRating: number,
  tier: 'warmup' | 'target' | 'stretch'
): [number, number] {
  const R = baselineRating > 0 ? baselineRating : 800;
  if (tier === 'warmup') {
    if (R <= 900) return [800, 900];
    return [Math.max(800, R - 200), Math.max(800, R - 100)];
  }
  if (tier === 'target') {
    return [Math.max(800, R - 50), R + 100];
  }
  return [R + 100, R + 250];
}

function buildDeterministicFeedback(params: {
  handle: string;
  name: string;
  currentRating: number;
  baselineRating: number;
  performanceTrend: AICoachStudentDiagnostic['performanceTrend'];
  accuracyRate: number;
  momentum: AICoachMomentumMetrics;
  weaknesses: AICoachWeaknessAnalysis[];
  strengths: string[];
  recommendations: AICoachProblemRecommendation[];
  customQuestion?: string;
}): string {
  const {
    handle,
    name,
    currentRating,
    baselineRating,
    performanceTrend,
    accuracyRate,
    momentum,
    weaknesses,
    strengths,
    recommendations,
    customQuestion,
  } = params;

  const ratingLabel =
    currentRating > 0
      ? `rated **${currentRating}**`
      : `currently **unrated** (calibrated at **${baselineRating}** ZPD baseline)`;

  const trendLabelMap: Record<AICoachStudentDiagnostic['performanceTrend'], string> = {
    improving: `upward momentum (${momentum.ratingDeltaLast5 >= 0 ? '+' : ''}${momentum.ratingDeltaLast5} over recent contests, slope ${momentum.ratingSlopePerContest >= 0 ? '+' : ''}${momentum.ratingSlopePerContest}/round)`,
    stable: `steady rating trajectory (${momentum.ratingDeltaLast5 >= 0 ? '+' : ''}${momentum.ratingDeltaLast5} net delta, ${momentum.solved14d} unique solves in 14d)`,
    declining: `temporary rating dip (${momentum.ratingDeltaLast5} over recent rounds) — prime opportunity to stabilize fundamentals`,
    unrated_active: `active practice phase (${momentum.solved30d} solved in 30d) building contest readiness`,
    inactive: `currently inactive in the last 30 days — restart with a quick 15-minute warmup streak`,
  };

  const primaryWeakness = weaknesses[0];
  const weaknessLine = primaryWeakness
    ? `Primary focus area is **${primaryWeakness.topic}** (${primaryWeakness.severity} priority, ${primaryWeakness.successRate}% pass rate across ${primaryWeakness.totalAttempts} attempts).`
    : `No high-severity topic bottlenecks detected yet; build breadth across greedy, binary search, and dynamic programming.`;

  const errorModeAdvice =
    momentum.primaryErrorMode === 'tle_heavy'
      ? `⚠️ **Complexity Alert:** ${momentum.tleRate}% of submissions hit \`TIME_LIMIT_EXCEEDED\`. Check constraint bounds ($N \\le 2 \\cdot 10^5$ requires $O(N \\log N)$ or $O(N)$) and fast I/O before coding.`
      : momentum.primaryErrorMode === 'wa_early'
      ? `⚠️ **Edge-Case Alert:** ${momentum.waRate}% of submissions return \`WRONG_ANSWER\`. Dry-run boundary inputs ($N=1$, zeroes, duplicates, 64-bit \`long long\` overflow) before submitting.`
      : momentum.primaryErrorMode === 'balanced'
      ? `Submission accuracy stands at **${accuracyRate}%** with balanced verdict distribution.`
      : `Clean submission record (${accuracyRate}% accuracy).`;

  const strengthLine =
    strengths.length > 0
      ? `Strongest mastery in **${strengths.slice(0, 3).join(', ')}**.`
      : '';

  const recSummary =
    recommendations.length > 0
      ? recommendations
          .slice(0, 3)
          .map(
            (r) =>
              `• **${r.difficultyTier.toUpperCase()} (${r.rating}):** [${r.problemId} — ${r.name}](${r.url}) — ${r.reason}`
          )
          .join('\n')
      : '• Complete 2 rated problems in the 800–1000 range to unlock tailored ZPD drills.';

  const questionPrefix = customQuestion
    ? `### Coach Response to: "${customQuestion.slice(0, 160)}"\n\n`
    : '';

  return (
    `${questionPrefix}**AI Coach Diagnostic for ${name} (@${handle})**\n\n` +
    `- **Status & Velocity:** @${handle} is ${ratingLabel} with ${trendLabelMap[performanceTrend]}. Solved velocity: **${momentum.solved7d}** (7d) / **${momentum.solved30d}** (30d).\n` +
    `- **Bayesian Topic Audit:** ${weaknessLine}${strengthLine ? ` ${strengthLine}` : ''}\n` +
    `- **Execution Telemetry:** ${errorModeAdvice}\n\n` +
    `**Recommended 3-Tier ZPD Training Plan:**\n${recSummary}`
  );
}

export function diagnoseStudentSync(
  rawStudent: any,
  customQuestion?: string
): AICoachStudentDiagnostic {
  const safeObj = rawStudent && typeof rawStudent === 'object' ? rawStudent : {};
  const baseStudent = safeObj.student && typeof safeObj.student === 'object' ? safeObj.student : safeObj;
  const stats = safeObj.stats ?? baseStudent.stats ?? null;

  const handle = String(baseStudent.codeforcesHandle || baseStudent.handle || 'unknown').trim() || 'unknown';
  const name = String(baseStudent.name || handle).trim() || handle;
  const studentId = String(baseStudent.id || safeObj.studentId || handle).trim() || handle;

  const rawRating = safeFiniteNumber(stats?.rating ?? baseStudent.rating, 0);
  const currentRating = rawRating > 0 ? Math.round(rawRating) : 0;
  const baselineRating = currentRating > 0 ? currentRating : 800;

  const rawSubs = Array.isArray(safeObj.submissions)
    ? safeObj.submissions
    : Array.isArray(baseStudent.submissions)
    ? baseStudent.submissions
    : Array.isArray(safeObj.recentSubmissions)
    ? safeObj.recentSubmissions
    : [];

  const validSubs = rawSubs.filter((s: any) => s && typeof s === 'object');
  const solvedSet = extractSolvedKeys({ submissions: validSubs });

  const now = Date.now();
  const ms7d = 7 * 86400 * 1000;
  const ms14d = 14 * 86400 * 1000;
  const ms30d = 30 * 86400 * 1000;

  const solved7dSet = new Set<string>();
  const solved14dSet = new Set<string>();
  const solved30dSet = new Set<string>();
  let subsIn30d = 0;
  let okCount = 0;
  let tleCount = 0;
  let waCount = 0;
  let failedTotal = 0;

  const tagTracker = new Map<
    string,
    {
      solvedProblems: Set<string>;
      okSubs: number;
      failedSubs: number;
      totalAttempts: number;
      weightedFailureSum: number;
    }
  >();

  validSubs.forEach((sub: any, idx: number) => {
    const verdict = String(sub.verdict || 'UNKNOWN').toUpperCase();
    const isOk = verdict === 'OK';
    if (isOk) {
      okCount++;
    } else {
      failedTotal++;
      if (verdict === 'TIME_LIMIT_EXCEEDED') tleCount++;
      if (verdict === 'WRONG_ANSWER') waCount++;
    }

    const pKey = extractProblemKey(sub) || `SUB_${idx}`;
    const subTs = sub.submittedAt
      ? new Date(sub.submittedAt).getTime()
      : sub.creationTimeSeconds
      ? safeFiniteNumber(sub.creationTimeSeconds) * 1000
      : 0;

    if (Number.isFinite(subTs) && subTs > 0) {
      const age = Math.max(0, now - subTs);
      if (age <= ms30d) subsIn30d++;
      if (isOk) {
        if (age <= ms7d) solved7dSet.add(pKey);
        if (age <= ms14d) solved14dSet.add(pKey);
        if (age <= ms30d) solved30dSet.add(pKey);
      }
    }

    const rawProbRating = safeFiniteNumber(
      sub.problemRating ?? sub.rating ?? sub.problem?.rating,
      0
    );
    const problemRating = rawProbRating > 0 ? rawProbRating : baselineRating;

    let failWeight = 0;
    if (!isOk) {
      if (problemRating > baselineRating + 300) {
        failWeight = 0.25;
      } else {
        const w = 1 + (baselineRating - problemRating) / 200;
        failWeight = Math.max(0.5, Math.min(2.0, w));
      }
    }

    const tags = parseSafeTags(sub.tags ?? sub.problem?.tags);
    for (const tag of tags) {
      const entry = tagTracker.get(tag) || {
        solvedProblems: new Set<string>(),
        okSubs: 0,
        failedSubs: 0,
        totalAttempts: 0,
        weightedFailureSum: 0,
      };
      entry.totalAttempts += 1;
      if (isOk) {
        entry.okSubs += 1;
        entry.solvedProblems.add(pKey);
      } else {
        entry.failedSubs += 1;
        entry.weightedFailureSum += failWeight;
      }
      tagTracker.set(tag, entry);
    }
  });

  // Contest participations & momentum
  const rawCps = Array.isArray(safeObj.contestParticipations)
    ? safeObj.contestParticipations
    : Array.isArray(baseStudent.contestParticipations)
    ? baseStudent.contestParticipations
    : Array.isArray(safeObj.ratingHistory)
    ? safeObj.ratingHistory
    : [];

  const validCps = rawCps.filter((cp: any) => cp && typeof cp === 'object');
  const last5 = validCps.slice(-5);

  let ratingDeltaLast5 = 0;
  let ratingSlopePerContest = 0;
  if (last5.length > 0) {
    const trajectoryPoints: number[] = [];
    const firstOld = safeFiniteNumber(
      last5[0].oldRating ?? last5[0].ratingBefore,
      safeFiniteNumber(last5[0].newRating ?? last5[0].ratingAfter, baselineRating)
    );
    trajectoryPoints.push(firstOld);

    for (const cp of last5) {
      const oldR = safeFiniteNumber(cp.oldRating ?? cp.ratingBefore, 0);
      const newR = safeFiniteNumber(cp.newRating ?? cp.ratingAfter, oldR);
      ratingDeltaLast5 += newR - oldR;
      trajectoryPoints.push(newR);
    }
    ratingSlopePerContest = computeLinearSlope(trajectoryPoints);
  }

  const totalSubs = validSubs.length;
  const accuracyRate = totalSubs > 0 ? Math.round((okCount / totalSubs) * 100) : 0;
  const tleRate = totalSubs > 0 ? Math.round((tleCount / totalSubs) * 100) : 0;
  const waRate = totalSubs > 0 ? Math.round((waCount / totalSubs) * 100) : 0;

  let primaryErrorMode: AICoachMomentumMetrics['primaryErrorMode'] = 'none';
  if (failedTotal > 0) {
    if (tleRate > 25 && (tleRate >= waRate || waRate <= 35)) {
      primaryErrorMode = 'tle_heavy';
    } else if (waRate > 35) {
      primaryErrorMode = 'wa_early';
    } else {
      primaryErrorMode = 'balanced';
    }
  }

  const solved7d = solved7dSet.size;
  const solved14d = solved14dSet.size;
  const solved30d = solved30dSet.size;

  const solvedCountTotal = Math.max(safeFiniteNumber(stats?.solvedCount, 0), solvedSet.size);
  const contestCountTotal = Math.max(safeFiniteNumber(stats?.contestCount, 0), validCps.length);

  const hasRecentOrUndatedSub =
    subsIn30d > 0 || validSubs.some((s: any) => !s.submittedAt && !s.creationTimeSeconds);

  let performanceTrend: AICoachStudentDiagnostic['performanceTrend'];
  if (!hasRecentOrUndatedSub && solvedCountTotal === 0 && contestCountTotal === 0) {
    performanceTrend = 'inactive';
  } else if (currentRating <= 0) {
    performanceTrend = solved30d > 0 || validSubs.length > 0 ? 'unrated_active' : 'inactive';
  } else if (ratingDeltaLast5 >= 35 || (ratingSlopePerContest >= 10 && solved14d >= 2)) {
    performanceTrend = 'improving';
  } else if (ratingDeltaLast5 <= -35) {
    performanceTrend = 'declining';
  } else {
    performanceTrend = 'stable';
  }

  const momentum: AICoachMomentumMetrics = {
    ratingDeltaLast5: Math.round(ratingDeltaLast5),
    ratingSlopePerContest,
    solved7d,
    solved14d,
    solved30d,
    tleRate,
    waRate,
    primaryErrorMode,
  };

  // Difficulty-Adjusted Bayesian Weakness & Strength Extraction
  const allTopicAnalyses: AICoachWeaknessAnalysis[] = [];
  const strengthCandidates: Array<{ topic: string; solvedCount: number; successRate: number }> = [];

  for (const [topic, info] of tagTracker.entries()) {
    const successRate =
      info.totalAttempts > 0 ? Math.round((info.okSubs / info.totalAttempts) * 100) : 0;
    const solvedCount = info.solvedProblems.size;
    const failedCount = info.failedSubs;
    const weaknessScore =
      Math.round((info.weightedFailureSum / (info.totalAttempts + 2)) * 1000) / 1000;

    let severity: AICoachWeaknessAnalysis['severity'] = 'minor';
    if (weaknessScore >= 0.55 || (successRate < 35 && info.totalAttempts >= 3)) {
      severity = 'critical';
    } else if (weaknessScore >= 0.35 || successRate < 55) {
      severity = 'moderate';
    }

    if (failedCount > 0) {
      allTopicAnalyses.push({
        topic,
        successRate,
        totalAttempts: info.totalAttempts,
        solvedCount,
        failedCount,
        weaknessScore,
        severity,
      });
    }

    if (solvedCount >= 2 && successRate >= 65) {
      strengthCandidates.push({ topic, solvedCount, successRate });
    }
  }

  const weaknesses = allTopicAnalyses
    .sort(
      (a, b) =>
        (b.weaknessScore ?? 0) - (a.weaknessScore ?? 0) ||
        a.successRate - b.successRate ||
        b.failedCount - a.failedCount
    )
    .slice(0, 5);

  const strengths = strengthCandidates
    .sort((a, b) => b.solvedCount - a.solvedCount || b.successRate - a.successRate)
    .slice(0, 5)
    .map((s) => s.topic);

  // 3-Tier ZPD Recommendation Engine
  const weakRankMap = new Map<string, AICoachWeaknessAnalysis>();
  weaknesses.forEach((w) => weakRankMap.set(w.topic, w));
  const strengthSet = new Set(strengths);
  const usedProblemKeys = new Set<string>();
  const recommendations: AICoachProblemRecommendation[] = [];

  const tiers: Array<{ tier: 'warmup' | 'target' | 'stretch'; count: number }> = [
    { tier: 'warmup', count: 2 },
    { tier: 'target', count: 2 },
    { tier: 'stretch', count: 2 },
  ];

  const unsolvedPool = COACH_PROBLEM_POOL.filter(
    (p) => !solvedSet.has(p.key.toUpperCase())
  );

  for (const { tier, count } of tiers) {
    const [minR, maxR] = getZpdBounds(baselineRating, tier);
    const midR = (minR + maxR) / 2;

    const candidates = unsolvedPool.filter(
      (p) => !usedProblemKeys.has(p.key.toUpperCase()) && p.rating >= minR && p.rating <= maxR
    );

    candidates.sort((a, b) => {
      if (tier === 'target' || tier === 'stretch') {
        const aWeakScore = a.tags.reduce(
          (best, t) => Math.max(best, weakRankMap.get(t.toLowerCase())?.weaknessScore ?? 0),
          0
        );
        const bWeakScore = b.tags.reduce(
          (best, t) => Math.max(best, weakRankMap.get(t.toLowerCase())?.weaknessScore ?? 0),
          0
        );
        if (aWeakScore !== bWeakScore) return bWeakScore - aWeakScore;
      } else {
        // Warmup prefers familiar strengths or clean implementation/greedy confidence builders
        const aStrength = a.tags.some((t) => strengthSet.has(t.toLowerCase())) ? 1 : 0;
        const bStrength = b.tags.some((t) => strengthSet.has(t.toLowerCase())) ? 1 : 0;
        if (aStrength !== bStrength) return bStrength - aStrength;
      }
      return Math.abs(a.rating - midR) - Math.abs(b.rating - midR);
    });

    for (const chosen of candidates.slice(0, count)) {
      usedProblemKeys.add(chosen.key.toUpperCase());
      const matchedWeakness = chosen.tags
        .map((t) => weakRankMap.get(t.toLowerCase()))
        .find(Boolean);

      let reason: string;
      if (tier === 'warmup') {
        reason =
          currentRating > 0
            ? `Confidence warmup (${chosen.rating}) below your ${currentRating} rating to sharpen clean first-try implementation speed.`
            : `Foundational ${chosen.rating}-rated warmup on ${chosen.tags.slice(0, 2).join(', ')} to build solve momentum.`;
      } else if (tier === 'target') {
        reason = matchedWeakness
          ? `Targets your ${matchedWeakness.severity} focus area in ${matchedWeakness.topic} (${matchedWeakness.successRate}% pass rate) right inside your [${minR}–${maxR}] ZPD sweet spot.`
          : `Core ZPD target drill (${chosen.rating}) reinforcing ${chosen.tags.slice(0, 2).join(' & ')} at contest pace.`;
      } else {
        reason = matchedWeakness
          ? `Stretch challenge (${chosen.rating}, +${chosen.rating - baselineRating} above baseline) to break through ${matchedWeakness.topic} bottlenecks.`
          : `Upper-ZPD stretch problem (${chosen.rating}) on ${chosen.tags.slice(0, 2).join(' & ')} to push ceiling rating.`;
      }

      recommendations.push({
        problemId: chosen.key,
        contestId: chosen.contestId,
        index: chosen.index,
        name: chosen.name,
        rating: chosen.rating,
        tags: chosen.tags,
        url: chosen.url,
        difficultyTier: tier,
        reason,
      });
    }
  }

  const coachingFeedback = buildDeterministicFeedback({
    handle,
    name,
    currentRating,
    baselineRating,
    performanceTrend,
    accuracyRate,
    momentum,
    weaknesses,
    strengths,
    recommendations,
    customQuestion,
  });

  return {
    studentId,
    handle,
    name,
    currentRating,
    performanceTrend,
    accuracyRate,
    momentum,
    weaknesses,
    strengths,
    recommendations,
    coachingFeedback,
    generatedAt: new Date().toISOString(),
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 6500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function synthesizeLLMFeedback(
  systemPrompt: string,
  userPrompt: string
): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;

  if (geminiKey) {
    try {
      const res = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { maxOutputTokens: 700, temperature: 0.5 },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      }
    } catch {
      // Fall through to OpenAI or deterministic diagnostic
    }
  }

  if (openAiKey) {
    try {
      const res = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          max_tokens: 650,
          temperature: 0.5,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    } catch {
      // Fall back to deterministic coaching feedback
    }
  }

  return null;
}

export async function diagnoseStudent(
  student: any,
  options?: AICoachDiagnoseOptions
): Promise<AICoachStudentDiagnostic> {
  const customQuestion = options?.customQuestion?.trim().slice(0, 500);
  const diagnostic = diagnoseStudentSync(student, customQuestion);

  if (!options?.useLLM) {
    return diagnostic;
  }

  const hasKey = Boolean(
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.OPENAI_API_KEY
  );
  if (!hasKey) {
    return diagnostic;
  }

  const sysPrompt =
    'You are an elite Competitive Programming Coach analyzing Codeforces telemetry. Be concrete, encouraging, and concise in Markdown.';
  const telemetrySummary = JSON.stringify({
    handle: diagnostic.handle,
    name: diagnostic.name,
    currentRating: diagnostic.currentRating,
    performanceTrend: diagnostic.performanceTrend,
    accuracyRate: diagnostic.accuracyRate,
    momentum: diagnostic.momentum,
    weaknesses: diagnostic.weaknesses.slice(0, 3),
    strengths: diagnostic.strengths.slice(0, 3),
    recommendations: diagnostic.recommendations.map((r) => ({
      problemId: r.problemId,
      name: r.name,
      rating: r.rating,
      tier: r.difficultyTier,
    })),
  });

  const userPrompt = customQuestion
    ? `Student Telemetry: ${telemetrySummary}\n\nQuestion: "${customQuestion}"\nProvide a targeted coaching answer referencing their ZPD recommendations and weak topics.`
    : `Student Telemetry: ${telemetrySummary}\n\nWrite a concise 4-bullet coaching plan covering momentum, #1 Bayesian weak topic, error-mode habit fix, and how to tackle the recommended Warmup/Target/Stretch problems.`;

  const llmText = await synthesizeLLMFeedback(sysPrompt, userPrompt);
  if (llmText) {
    return {
      ...diagnostic,
      coachingFeedback: llmText,
    };
  }
  return diagnostic;
}

export async function diagnoseClassroom(
  students: any[],
  analytics: any,
  question?: string,
  useLLM = true
): Promise<{
  classroomOverview: AICoachClassroomDiagnostic;
  studentDiagnostics: AICoachStudentDiagnostic[];
  provider: 'gemini' | 'openai' | 'deterministic';
}> {
  const safeStudents = Array.isArray(students) ? students : [];
  const activeStudents = safeStudents.filter((s) => s && s.active !== false);
  const studentDiagnostics = activeStudents.map((s) => diagnoseStudentSync(s));

  let improvingCount = 0;
  let decliningCount = 0;
  let inactiveCount = 0;
  const topicAgg = new Map<string, { count: number; scoreSum: number }>();

  for (const diag of studentDiagnostics) {
    if (diag.performanceTrend === 'improving') improvingCount++;
    if (diag.performanceTrend === 'declining') decliningCount++;
    if (diag.performanceTrend === 'inactive') inactiveCount++;

    for (const w of diag.weaknesses.slice(0, 3)) {
      const cur = topicAgg.get(w.topic) || { count: 0, scoreSum: 0 };
      cur.count += 1;
      cur.scoreSum += w.weaknessScore ?? 0.3;
      topicAgg.set(w.topic, cur);
    }
  }

  const topClassWeaknesses = Array.from(topicAgg.entries())
    .map(([topic, v]) => ({
      topic,
      affectedStudents: v.count,
      avgWeaknessScore: Math.round((v.scoreSum / v.count) * 1000) / 1000,
    }))
    .sort((a, b) => b.affectedStudents - a.affectedStudents || b.avgWeaknessScore - a.avgWeaknessScore)
    .slice(0, 5);

  const avgRating = safeFiniteNumber(
    analytics?.averageRating,
    activeStudents.length > 0
      ? Math.round(
          activeStudents.reduce((acc, s) => acc + safeFiniteNumber(s?.stats?.rating, 0), 0) /
            Math.max(
              1,
              activeStudents.filter((s) => safeFiniteNumber(s?.stats?.rating, 0) > 0).length
            )
        )
      : 0
  );

  // Build cohort-level ZPD drill set around class average rating & top class weaknesses
  const syntheticClassStudent = {
    id: 'classroom-cohort',
    name: 'Classroom Cohort',
    codeforcesHandle: 'cohort',
    stats: { rating: avgRating > 0 ? avgRating : 1000, solvedCount: 0, contestCount: 1 },
    submissions: topClassWeaknesses.map((w, i) => ({
      contestId: 99990 + i,
      index: 'A',
      rating: avgRating > 0 ? avgRating : 1000,
      tags: [w.topic],
      verdict: 'WRONG_ANSWER',
      submittedAt: new Date().toISOString(),
    })),
  };
  const cohortRecs = diagnoseStudentSync(syntheticClassStudent).recommendations;

  const cleanQuestion = question?.trim().slice(0, 500);
  const weakSummary =
    topClassWeaknesses.length > 0
      ? topClassWeaknesses
          .slice(0, 3)
          .map((w) => `**${w.topic}** (${w.affectedStudents} student(s) affected)`)
          .join(', ')
      : '**Dynamic Programming** and **Binary Search**';

  let coachingSummary =
    (cleanQuestion ? `💡 **AI Coach Response for:** "${cleanQuestion}"\n\n` : `🚀 **Executive AI Coach Cohort Briefing**\n\n`) +
    `• **Cohort Trajectory:** ${activeStudents.length} active student(s) averaging **${avgRating || 800}** rating — **${improvingCount}** improving, **${decliningCount}** needing recovery support, **${inactiveCount}** inactive.\n` +
    `• **Bayesian Bottlenecks:** Highest difficulty-adjusted failure density clusters in ${weakSummary}.\n` +
    `• **Recommended ZPD Homework:** Assign ${cohortRecs
      .slice(0, 3)
      .map((r) => `${r.problemId} (${r.difficultyTier}, ${r.rating})`)
      .join(', ')} for the next practice sprint.`;

  let provider: 'gemini' | 'openai' | 'deterministic' = 'deterministic';
  if (useLLM) {
    const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    const openAiKey = process.env.OPENAI_API_KEY;
    if (geminiKey || openAiKey) {
      const llmReply = await synthesizeLLMFeedback(
        'You are an elite Competitive Programming Coach Assistant summarizing classroom telemetry in concise Markdown.',
        `Cohort Stats: total=${safeStudents.length}, active=${activeStudents.length}, avgRating=${avgRating}, improving=${improvingCount}, declining=${decliningCount}, inactive=${inactiveCount}, topWeaknesses=${JSON.stringify(topClassWeaknesses)}, recommendedProblems=${JSON.stringify(cohortRecs.slice(0, 3))}.\n${cleanQuestion ? `Teacher Question: "${cleanQuestion}"` : 'Provide a 4-bullet executive diagnosis and contest drill plan.'}`
      );
      if (llmReply) {
        coachingSummary = llmReply;
        provider = geminiKey ? 'gemini' : 'openai';
      }
    }
  }

  return {
    classroomOverview: {
      totalStudents: safeStudents.length,
      activeStudents: activeStudents.length,
      improvingCount,
      decliningCount,
      inactiveCount,
      averageRating: avgRating,
      topClassWeaknesses,
      recommendedProblems: cohortRecs,
      coachingSummary,
      generatedAt: new Date().toISOString(),
    },
    studentDiagnostics,
    provider,
  };
}
