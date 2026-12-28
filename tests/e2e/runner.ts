import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface TestResult {
  tier: string;
  name: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

const results: TestResult[] = [];

async function runCase(tier: string, name: string, fn: () => Promise<void> | void) {
  const start = Date.now();
  try {
    await fn();
    results.push({ tier, name, passed: true, durationMs: Date.now() - start });
    console.log(`  ✅ [${tier}] ${name} (${Date.now() - start}ms)`);
  } catch (err: any) {
    results.push({
      tier,
      name,
      passed: false,
      durationMs: Date.now() - start,
      error: err?.stack || err?.message || String(err),
    });
    console.error(`  ❌ [${tier}] ${name}: ${err?.message || err}`);
  }
}

interface CapturedTelegramCall {
  method: string;
  payload: any;
}

const capturedTelegramCalls: CapturedTelegramCall[] = [];
const capturedSupabaseCalls: { method: string; url: string; apikey: string | null }[] = [];
let supabaseStudents: any[] = [];
let supabaseRejectsWrites = false;
let supabaseStateDown = false;
const supabaseState = new Map<string, any>();
let googleKeys: any[] = [];
const originalFetch = globalThis.fetch;

function installOfflineNetworkMock() {
  process.env.TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || 'test-bot-token-000';
  process.env.TELEGRAM_ADMIN_IDS = '111222333';
  process.env.TEACHER_CF_HANDLE = 'AbubakrJ';
  process.env.TELEGRAM_WEBHOOK_SECRET = 'e2e_webhook_secret';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_e2e';
  // Tiers 1-5 test behaviour, not access. The Security section turns sign-in back on with withEnv.
  process.env.REQUIRE_AUTH = 'false';
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;
  delete process.env.OPENAI_API_KEY;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();

    // Mock Telegram Bot API
    const tgMatch = url.match(/https:\/\/api\.telegram\.org\/bot[^/]+\/([a-zA-Z0-9_]+)/);
    if (tgMatch) {
      const method = tgMatch[1];
      let payload: any = {};
      try {
        payload = init?.body ? JSON.parse(String(init.body)) : {};
      } catch {}
      capturedTelegramCalls.push({ method, payload });
      return new Response(JSON.stringify({ ok: true, result: { message_id: capturedTelegramCalls.length } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Mock Codeforces API
    if (url.includes('codeforces.com/api/contest.list')) {
      const futureSec = Math.floor(Date.now() / 1000) + 1800; // 30 mins ahead
      return new Response(
        JSON.stringify({
          status: 'OK',
          result: [
            {
              id: 999901,
              name: 'Codeforces Round #999 (Div. 2)',
              type: 'CF',
              phase: 'BEFORE',
              frozen: false,
              durationSeconds: 7200,
              startTimeSeconds: futureSec,
              relativeTimeSeconds: -1800,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.includes('codeforces.com/api/user.info')) {
      const handle = new URL(url).searchParams.get('handles');
      return new Response(JSON.stringify({ status: 'OK', result: handle?.startsWith('fresh_kid') ? [{ handle }] : [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('codeforces.com/api/')) {
      return new Response(JSON.stringify({ status: 'OK', result: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
      return new Response(JSON.stringify({ keys: googleKeys }), { status: 200 });
    }

    // Mock Supabase REST calls offline so E2E never mutates or hangs on cloud DB
    if (url.includes('supabase.co')) {
      const method = init?.method || 'GET';
      const apikey = new Headers(init?.headers).get('apikey');
      capturedSupabaseCalls.push({ method, url: decodeURIComponent(url), apikey });
      if (supabaseRejectsWrites && method !== 'GET') {
        return new Response(JSON.stringify({ code: '42501', message: 'permission denied for table students' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'GET' && url.includes('/students?')) {
        return new Response(JSON.stringify(supabaseStudents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'POST' && url.includes('/students')) {
        const added = JSON.parse(String(init?.body));
        if (supabaseStudents.some((s) => s.id === added.id || s.codeforces_handle === added.codeforces_handle)) {
          return new Response(JSON.stringify({ code: '23505', message: 'duplicate key value' }), { status: 409 });
        }
        supabaseStudents = [...supabaseStudents, added];
      }
      if (url.includes('/telegram_state')) return mockStateTable(new URL(url), method, init);
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return originalFetch(input, init);
  }) as typeof fetch;
}

/** Behaves like the telegram_state table: key is the primary key. */
function mockStateTable(url: URL, method: string, init?: RequestInit): Response {
  const json = (body: any, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (supabaseStateDown) return json({ code: '57014', message: 'database is down' }, 500);
  if (method === 'POST') {
    const rows = [JSON.parse(String(init?.body))].flat();
    const upsert = url.searchParams.has('on_conflict');
    if (!upsert && rows.some((r) => supabaseState.has(r.key))) {
      return json({ code: '23505', message: 'duplicate key value' }, 409);
    }
    for (const r of rows) supabaseState.set(r.key, r.value);
    return json(null, 201);
  }
  const filter = url.searchParams.get('key') || '';
  const matches = (key: string) => {
    if (filter.startsWith('eq.')) return key === filter.slice(3);
    if (filter.startsWith('like.')) return key.startsWith(filter.slice(5).replace(/[%*]$/, ''));
    if (filter.startsWith('in.')) return filter.slice(4, -1).split(',').some((k) => k.replace(/^"|"$/g, '') === key);
    throw new Error(`Unexpected telegram_state filter: ${filter}`);
  };
  const found = [...supabaseState].filter(([key]) => matches(key));
  if (method === 'DELETE') {
    for (const [key] of found) supabaseState.delete(key);
    return json(null, 204);
  }
  return json(found.map(([key, value]) => ({ key, value })));
}

function makeTelegramUpdate(text: string, overrides?: { fromId?: number; username?: string; firstName?: string; secret?: string | null }) {
  // undefined = the secret a real Telegram request would carry, null = no header at all
  const secret = overrides?.secret === undefined ? process.env.TELEGRAM_WEBHOOK_SECRET : overrides.secret;
  return new Request('http://localhost:3000/api/telegram/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(secret ? { 'x-telegram-bot-api-secret-token': secret } : {}),
    },
    body: JSON.stringify({
      update_id: Math.floor(Math.random() * 1000000),
      message: {
        message_id: Math.floor(Math.random() * 100000),
        from: {
          id: overrides?.fromId ?? 111222333,
          is_bot: false,
          first_name: overrides?.firstName ?? 'TestUser',
          username: overrides?.username ?? 'AbubakrJ',
        },
        chat: {
          id: overrides?.fromId ?? 111222333,
          type: 'private',
        },
        date: Math.floor(Date.now() / 1000),
        text,
      },
    }),
  });
}

async function main() {
  const ROOT = path.resolve(__dirname, '../..');
  const classroomDataFile = path.join(ROOT, 'classroom_data.json');
  const classroomBackup = fs.existsSync(classroomDataFile)
    ? fs.readFileSync(classroomDataFile, 'utf-8')
    : null;

  installOfflineNetworkMock();

  const WEB = path.join(ROOT, 'apps/web');

  // Dynamic imports after offline network mock is installed
  const { serverStore } = await import('../../apps/web/src/lib/server-store');
  const { GET: getStudentDetailByQuery } = await import('../../apps/web/src/app/api/students/detail/route');
  const { GET: getStudentDetailByParam } = await import('../../apps/web/src/app/api/students/[id]/route');
  const { GET: getCoachApi, POST: postCoachApi } = await import('../../apps/web/src/app/api/ai/coach/route');
  const { POST: postAiApi } = await import('../../apps/web/src/app/api/ai/route');
  const { POST: postTelegramWebhook } = await import('../../apps/web/src/app/api/telegram/webhook/route');
  const { diagnoseStudentSync, diagnoseClassroom } = await import(
    '../../apps/web/src/lib/ai-coach/ai-coach.service'
  );
  const { escapeHtml, isTeacherUser, POTD_POOL, getDailyPotd } = await import(
    '../../apps/web/src/lib/telegram-utils'
  );
  const { escapeMarkdown } = await import('../../apps/bot/src/utils/markdown');

  console.log('\n🚀 Running Codeforces Classroom Hub E2E Test Suite (Tiers 1–5)\n');

  // =========================================================================
  // TIER 1: FEATURE COVERAGE (F1 - F6)
  // =========================================================================
  console.log('--- Tier 1: Feature Coverage ---');

  await runCase('Tier 1 / F1', 'ESLint config & dead-code cleanup verified', () => {
    const eslintPath = path.join(WEB, '.eslintrc.json');
    assert.ok(fs.existsSync(eslintPath), 'apps/web/.eslintrc.json must exist');
    const eslint = JSON.parse(fs.readFileSync(eslintPath, 'utf-8'));
    assert.equal(eslint.extends, 'next/core-web-vitals');
    assert.equal(fs.existsSync(path.join(WEB, 'src/components/Navbar.tsx')), false, 'Navbar.tsx must be deleted');
    assert.equal(
      fs.existsSync(path.join(WEB, 'src/components/ui/dorpdown-navigation.tsx')),
      false,
      'dorpdown-navigation.tsx typo file must be deleted'
    );
    assert.equal(
      fs.existsSync(path.join(WEB, 'src/components/ui/dropdown-navigation.tsx')),
      true,
      'dropdown-navigation.tsx must exist'
    );
  });

  await runCase('Tier 1 / F1', 'Apple typography, translucent tokens & accessibility rules present', () => {
    const tw = fs.readFileSync(path.join(WEB, 'tailwind.config.ts'), 'utf-8');
    const css = fs.readFileSync(path.join(WEB, 'src/app/globals.css'), 'utf-8');
    const layout = fs.readFileSync(path.join(WEB, 'src/app/layout.tsx'), 'utf-8');
    assert.ok(tw.includes('SF Pro') && tw.includes('-apple-system'), 'Tailwind must configure SF Pro system stack');
    assert.ok(css.includes('prefers-reduced-motion'), 'globals.css must handle prefers-reduced-motion');
    assert.ok(css.includes('prefers-reduced-transparency'), 'globals.css must handle prefers-reduced-transparency');
    assert.ok(css.includes('tabular-nums'), 'globals.css must define tabular-nums');
    assert.equal(layout.includes('14.5px'), false, 'layout.tsx must not hardcode 14.5px root size');
  });

  await runCase('Tier 1 / F1', 'Reusable Apple components & 0ms CommandPalette verified', () => {
    const appleDir = path.join(WEB, 'src/components/apple');
    for (const file of [
      'AppleGlassCard.tsx',
      'AppleSegmentedControl.tsx',
      'AppleMetricTile.tsx',
      'AppleTable.tsx',
      'AppleModalSheet.tsx',
      'index.ts',
    ]) {
      assert.ok(fs.existsSync(path.join(appleDir, file)), `Missing Apple component: ${file}`);
    }
    const palette = fs.readFileSync(path.join(WEB, 'src/components/CommandPalette.tsx'), 'utf-8');
    assert.equal(palette.includes('zoom-in-95'), false, 'CommandPalette must open instantaneously (0ms)');
  });

  await runCase('Tier 1 / F1', 'Dashboard views use Apple components without neon blur-3xl orbs', () => {
    for (const rel of [
      'src/app/page.tsx',
      'src/app/students/page.tsx',
      'src/app/students/[id]/page.tsx',
      'src/app/contests/page.tsx',
      'src/app/leaderboard/page.tsx',
      'src/app/assignments/page.tsx',
      'src/app/classes/page.tsx',
      'src/app/telegram/page.tsx',
      'src/app/settings/page.tsx',
      'src/app/analytics/page.tsx',
    ]) {
      const content = fs.readFileSync(path.join(WEB, rel), 'utf-8');
      assert.equal(content.includes('blur-3xl'), false, `${rel} must not contain neon blur-3xl orbs`);
      assert.ok(content.includes('@/components/apple'), `${rel} must import from @/components/apple`);
    }
  });

  await runCase('Tier 1 / F2', 'Student Detail API routes return valid StudentDetailResponse + legacy fields', async () => {
    const students = serverStore.getStudents();
    assert.ok(students.length >= 1, 'Expected at least 1 student in store');
    const target = students[0];

    const res1 = await getStudentDetailByQuery(
      new Request(`http://localhost:3000/api/students/detail?id=${encodeURIComponent(target.id)}`)
    );
    assert.equal(res1.status, 200);
    const body1 = await res1.json();
    assert.equal(body1.student.id, target.id);
    assert.equal(body1.codeforcesHandle, target.codeforcesHandle);
    assert.ok(Array.isArray(body1.ratingHistory));
    assert.ok(Array.isArray(body1.tagDistribution));
    assert.ok(Array.isArray(body1.difficultyDistribution));
    assert.ok(Array.isArray(body1.recentSubmissions));
    assert.ok(body1.aiDiagnostic && Array.isArray(body1.aiDiagnostic.recommendations));

    const res2 = await getStudentDetailByParam(
      new Request(`http://localhost:3000/api/students/${target.id}`),
      { params: { id: target.id } }
    );
    assert.equal(res2.status, 200);
    const body2 = await res2.json();
    assert.equal(body2.student.id, target.id);
  });

  await runCase('Tier 1 / F3', 'AI Coach GET & POST endpoints + /api/ai return typed diagnostics', async () => {
    const students = serverStore.getStudents();
    const target = students[0];

    const coachGetRes = await getCoachApi(
      new Request(`http://localhost:3000/api/ai/coach?studentId=${encodeURIComponent(target.id)}`)
    );
    assert.equal(coachGetRes.status, 200);
    const coachGetJson = await coachGetRes.json();
    assert.equal(coachGetJson.success, true);
    assert.equal(coachGetJson.diagnostic.studentId, target.id);
    assert.ok(coachGetJson.diagnostic.recommendations.length >= 3);

    const coachPostRes = await postCoachApi(
      new Request('http://localhost:3000/api/ai/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: target.id, question: 'What should I practice next?', useLLM: false }),
      })
    );
    assert.equal(coachPostRes.status, 200);
    const coachPostJson = await coachPostRes.json();
    assert.equal(coachPostJson.success, true);
    assert.ok(typeof coachPostJson.answer === 'string' && coachPostJson.answer.length > 20);

    process.env.ADMIN_API_KEY = 'test-admin-key-0123456789';
    const aiRes = await postAiApi(
      new Request('http://localhost:3000/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.ADMIN_API_KEY}` },
        body: JSON.stringify({ question: 'Analyze weak topics' }),
      })
    );
    delete process.env.ADMIN_API_KEY;
    assert.equal(aiRes.status, 200);
    const aiJson = await aiRes.json();
    assert.equal(aiJson.success, true);
    assert.ok(Array.isArray(aiJson.recommendedProblems) && aiJson.recommendedProblems.length > 0);
    assert.ok(aiJson.classroomDiagnostics);
  });

  await runCase('Tier 1 / F4', 'Telegram webhook executes /start, /coach, /recommend, /progress, /potd, /hint, /leaderboard', async () => {
    const students = serverStore.getStudents();
    const handle = students[0].codeforcesHandle;
    for (const cmd of ['/start', `/coach ${handle}`, `/recommend ${handle}`, `/progress ${handle}`, '/potd', '/hint 1352C', '/leaderboard']) {
      capturedTelegramCalls.length = 0;
      const res = await postTelegramWebhook(makeTelegramUpdate(cmd));
      assert.equal(res.status, 200, `${cmd} must return 200`);
      const sendCalls = capturedTelegramCalls.filter((c) => c.method === 'sendMessage');
      assert.ok(sendCalls.length >= 1, `${cmd} must send a Telegram message`);
    }

    const botSource = fs.readFileSync(path.join(ROOT, 'apps/bot/src/bot.ts'), 'utf-8');
    assert.ok(botSource.includes('bot.catch('), 'apps/bot must register global bot.catch');
    assert.ok(botSource.includes("bot.action('cb_leaderboard'"), 'apps/bot must handle cb_leaderboard');
    assert.ok(botSource.includes("bot.action('cb_next'"), 'apps/bot must handle cb_next');
    assert.ok(botSource.includes("bot.action('cb_students'"), 'apps/bot must handle cb_students');
  });

  await runCase('Tier 1 / F5', 'Telegram auth guards & HTML/Markdown entity escaping hold strictly', async () => {
    assert.equal(
      isTeacherUser({ fromId: '888777', fromUsername: 'abubakr_impersonator', adminIds: ['111222333'], teacherHandle: 'AbubakrJ' }),
      false
    );
    assert.equal(
      isTeacherUser({ fromId: '111222333', fromUsername: 'any', adminIds: ['111222333'], teacherHandle: 'AbubakrJ' }),
      true
    );
    assert.equal(escapeMarkdown('__SALAH__*[x]'), '\\_\\_SALAH\\_\\_\\*\\[x\\]');
    assert.equal(escapeHtml('<b>&"test"'), '&lt;b&gt;&amp;&quot;test&quot;');

    capturedTelegramCalls.length = 0;
    const unauthDel = await postTelegramWebhook(
      makeTelegramUpdate('/delete AbubakrJ', { fromId: 999888777, username: 'random_student', firstName: 'Abubakr' })
    );
    assert.equal(unauthDel.status, 200);
    const msgText = capturedTelegramCalls.find((c) => c.method === 'sendMessage')?.payload?.text || '';
    assert.ok(msgText.includes('Only verified classroom teachers'), 'Non-teacher /delete must be rejected');
    assert.ok(serverStore.getStudentById('AbubakrJ'), 'Student AbubakrJ must NOT be deleted by unauthorized caller');
  });

  await runCase('Tier 1 / F6', 'Notification deduplication prevents duplicate contest alerts across runs', async () => {
    const firstRun = await serverStore.checkContestAlerts();
    const secondRun = await serverStore.checkContestAlerts();
    assert.ok(firstRun.alerted.length >= 1 || firstRun.skipped.length >= 1, 'Contest alert scan should process upcoming contest');
    assert.equal(secondRun.alerted.length, 0, 'Second scan within same window must deduplicate and send 0 alerts');
  });

  // =========================================================================
  // TIER 2: BOUNDARY & CORNER CASES
  // =========================================================================
  console.log('\n--- Tier 2: Boundary & Corner Cases ---');

  await runCase('Tier 2', 'Null, undefined & malformed student payloads never throw', () => {
    for (const bad of [null, undefined, {}, { stats: { rating: NaN }, submissions: ['bad', { tags: '{broken' }] }]) {
      const diag = diagnoseStudentSync(bad);
      assert.equal(diag.currentRating, 0);
      assert.ok(diag.recommendations.length >= 3);
    }
  });

  await runCase('Tier 2', 'Unrated student defaults to 800 baseline & ZPD [800..1050]', () => {
    const diag = diagnoseStudentSync({
      id: 'unrated-1',
      name: 'New Coder',
      codeforcesHandle: 'new_coder',
      stats: { rating: 0, solvedCount: 2 },
      submissions: [
        { contestId: 71, problemIndex: 'A', verdict: 'WRONG_ANSWER', problemRating: 800, tags: ['strings'], submittedAt: new Date().toISOString() },
      ],
    });
    assert.equal(diag.performanceTrend, 'unrated_active');
    for (const rec of diag.recommendations) {
      assert.ok(rec.rating >= 800 && rec.rating <= 1050, `Expected unrated ZPD in [800..1050], got ${rec.rating}`);
    }
  });

  await runCase('Tier 2', 'Invalid JSON & missing student return proper 400/404 statuses', async () => {
    const badJsonRes = await postCoachApi(
      new Request('http://localhost:3000/api/ai/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      })
    );
    assert.equal(badJsonRes.status, 400);

    const notFoundDetail = await getStudentDetailByQuery(
      new Request('http://localhost:3000/api/students/detail?id=does_not_exist_xyz')
    );
    assert.equal(notFoundDetail.status, 404);

    const notFoundCoach = await getCoachApi(
      new Request('http://localhost:3000/api/ai/coach?studentId=does_not_exist_xyz')
    );
    assert.equal(notFoundCoach.status, 404);
  });

  await runCase('Tier 2', 'Long AI Coach question (>500 chars) is safely bounded & answered', async () => {
    const longQ = 'How do I optimize DP transitions? '.repeat(40);
    const res = await postCoachApi(
      new Request('http://localhost:3000/api/ai/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: longQ, useLLM: false }),
      })
    );
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.ok(json.answer.length > 0);
  });

  await runCase('Tier 2', 'POTD pool spans all difficulty tiers deterministically', () => {
    assert.ok(POTD_POOL.length >= 20);
    for (const target of ['all', '800-1200', '1200-1600', '1600-2000']) {
      const p = getDailyPotd(target, '2026-11-28');
      assert.ok(p.key && p.rating >= 800);
    }
  });

  // =========================================================================
  // TIER 3: CROSS-FEATURE PAIRWISE COMBINATIONS
  // =========================================================================
  console.log('\n--- Tier 3: Cross-Feature Combinations ---');

  await runCase('Tier 3', 'Student Detail aiDiagnostic matches /api/ai/coach diagnostic for same student', async () => {
    const student = serverStore.getStudents()[0];
    const detailJson = await (
      await getStudentDetailByQuery(new Request(`http://localhost:3000/api/students/detail?id=${student.id}`))
    ).json();
    const coachJson = await (
      await getCoachApi(new Request(`http://localhost:3000/api/ai/coach?studentId=${student.id}`))
    ).json();

    assert.equal(detailJson.aiDiagnostic.studentId, coachJson.diagnostic.studentId);
    assert.equal(detailJson.aiDiagnostic.performanceTrend, coachJson.diagnostic.performanceTrend);
    assert.deepEqual(
      detailJson.aiDiagnostic.recommendations.map((r: any) => r.problemId),
      coachJson.diagnostic.recommendations.map((r: any) => r.problemId)
    );
  });

  await runCase('Tier 3', 'Bayesian weakness weighting ranks core-rating failures above stretch failures', () => {
    const synthetic = {
      id: 'bayes-1',
      name: 'Bayes Test',
      codeforcesHandle: 'bayes_test',
      stats: { rating: 1300, solvedCount: 20 },
      submissions: [
        { contestId: 189, problemIndex: 'A', verdict: 'WRONG_ANSWER', problemRating: 1300, tags: ['dp'], submittedAt: new Date().toISOString() },
        { contestId: 455, problemIndex: 'A', verdict: 'WRONG_ANSWER', problemRating: 1300, tags: ['dp'], submittedAt: new Date().toISOString() },
        { contestId: 1389, problemIndex: 'B', verdict: 'TIME_LIMIT_EXCEEDED', problemRating: 1300, tags: ['dp'], submittedAt: new Date().toISOString() },
        { contestId: 1999, problemIndex: 'G', verdict: 'WRONG_ANSWER', problemRating: 2100, tags: ['trees'], submittedAt: new Date().toISOString() },
      ],
    };
    const diag = diagnoseStudentSync(synthetic);
    assert.equal(diag.weaknesses[0]?.topic, 'dp');
    assert.equal(diag.weaknesses[0]?.severity, 'critical');
  });

  await runCase('Tier 3', 'Solved problems are strictly excluded across ZPD recommendation tiers', () => {
    const solvedFirst = POTD_POOL.slice(0, 5).map((p) => ({
      contestId: p.contestId,
      problemIndex: p.index,
      verdict: 'OK',
      problemRating: p.rating,
      tags: p.tags,
      submittedAt: new Date().toISOString(),
    }));
    const diag = diagnoseStudentSync({
      id: 'excl-1',
      name: 'Exclusion Check',
      codeforcesHandle: 'excl_check',
      stats: { rating: 1200, solvedCount: 5 },
      submissions: solvedFirst,
    });
    const solvedKeys = new Set(POTD_POOL.slice(0, 5).map((p) => p.key));
    for (const rec of diag.recommendations) {
      assert.equal(solvedKeys.has(rec.problemId), false, `Solved problem ${rec.problemId} must not be recommended`);
    }
  });

  // =========================================================================
  // TIER 4: REAL-WORLD APPLICATION WORKFLOWS
  // =========================================================================
  console.log('\n--- Tier 4: Real-World Application Scenarios ---');

  await runCase('Tier 4', 'End-to-end coach workflow: Classroom Overview -> Student Detail -> Coach Q&A -> Telegram Bot', async () => {
    const students = serverStore.getStudents();
    const analytics = serverStore.getAnalytics();
    const classroom = await diagnoseClassroom(students, analytics, undefined, false);
    assert.ok(classroom.classroomOverview.totalStudents >= 1);

    const s = students[0];
    const detail = await (await getStudentDetailByParam(new Request(`http://localhost:3000/api/students/${s.id}`), { params: { id: s.id } })).json();
    assert.ok(detail.aiDiagnostic.recommendations.length >= 3);

    const qa = await (
      await postCoachApi(
        new Request('http://localhost:3000/api/ai/coach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId: s.id, question: 'Prepare 2-week contest drill plan', useLLM: false }),
        })
      )
    ).json();
    assert.ok(qa.answer.includes(s.codeforcesHandle) || qa.answer.includes(s.name));

    capturedTelegramCalls.length = 0;
    await postTelegramWebhook(makeTelegramUpdate(`/coach ${s.codeforcesHandle}`));
    const tgCoachMsg = capturedTelegramCalls.find((c) => c.method === 'sendMessage')?.payload?.text || '';
    assert.ok(tgCoachMsg.includes('AI Coach Diagnostic'), 'Telegram /coach must deliver diagnostic summary');
  });

  // =========================================================================
  // TIER 5: ADVERSARIAL HARDENING & STRESS
  // =========================================================================
  console.log('\n--- Tier 5: Adversarial Hardening & Stress ---');

  await runCase('Tier 5', '25 concurrent AI Coach API dispatches complete cleanly with zero errors', async () => {
    const calls = Array.from({ length: 25 }, (_, i) =>
      postCoachApi(
        new Request('http://localhost:3000/api/ai/coach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: `Stress query #${i}`, useLLM: false }),
        })
      )
    );
    const responses = await Promise.all(calls);
    for (const r of responses) {
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.equal(j.success, true);
    }
  });

  await runCase('Tier 5', 'XSS & Markdown injection payloads safely neutralized in Telegram & AI outputs', async () => {
    const xssStudent = {
      id: 'xss-1',
      name: '<script>alert("xss")</script>',
      codeforcesHandle: '__bad_handle_*[link](x)',
      stats: { rating: -999, solvedCount: 0 },
      submissions: [],
    };
    const diag = diagnoseStudentSync(xssStudent);
    assert.equal(diag.currentRating, 0, 'Negative ratings must clamp to 0');
    assert.ok(diag.recommendations.length >= 3);

    const safeHtml = escapeHtml(xssStudent.name);
    assert.equal(safeHtml.includes('<script>'), false);
    const safeMd = escapeMarkdown(xssStudent.codeforcesHandle);
    assert.equal(safeMd.includes('\\_\\_bad\\_handle'), true);
  });

  // =========================================================================
  // REGRESSIONS
  // =========================================================================
  console.log('\n--- Regressions ---');

  const { POST: postInquiry } = await import('../../apps/web/src/app/api/inquiry/route');
  const { POST: postAssignment } = await import('../../apps/web/src/app/api/assignments/route');
  const { getRankColor } = await import('../../apps/web/src/lib/cf-utils');
  const row = (id: string, handle: string, rating: number, extra: any = {}) => ({
    id,
    name: handle,
    codeforces_handle: handle,
    class_id: 'class-algorithms-2026',
    class_name: 'Algorithms',
    active: true,
    stats: { rating, maxRating: rating, solvedCount: 1, contestCount: 3 },
    ...extra,
  });
  const hydrate = async (rows: any[]) => {
    supabaseStudents = rows;
    await serverStore.syncFromSupabase();
  };

  await runCase('Regression', 'Deleting a student never matches other handles by wildcard', async () => {
    await hydrate([row('student-1', 'a_b', 1000), row('student-2', 'axb', 1300)]);
    capturedSupabaseCalls.length = 0;
    for (const bad of ['%', '*', '_']) assert.equal(await serverStore.deleteStudent(bad), false);
    assert.equal(capturedSupabaseCalls.filter((c) => c.method === 'DELETE').length, 0);
    assert.equal(await serverStore.deleteStudent('student-1'), true);
    const del = capturedSupabaseCalls.filter((c) => c.method === 'DELETE' && c.url.includes('/students'));
    assert.equal(del.length, 1);
    assert.ok(del[0].url.includes('codeforces_handle=eq.a_b'), del[0].url);
    assert.deepEqual(serverStore.getStudents().map((s) => s.codeforcesHandle), ['axb']);
  });

  await runCase('Regression', 'Demo mode restores the latest roster and is not overwritten by Supabase', async () => {
    const backupFile = classroomDataFile.replace('.json', '.real_backup.json');
    const previousBackup = fs.existsSync(backupFile) ? fs.readFileSync(backupFile, 'utf-8') : null;
    try {
      await hydrate([row('student-1', 'real_one', 1000)]);
      fs.writeFileSync(backupFile, JSON.stringify({ classes: [], students: [] }), 'utf-8');
      serverStore.loadDemoRoster();
      await serverStore.syncFromSupabase();
      assert.equal(serverStore.isDemoActive(), true, 'Supabase sync must not replace the demo roster');
      capturedSupabaseCalls.length = 0;
      await serverStore.deleteStudent('__SALAH__');
      assert.equal(capturedSupabaseCalls.filter((c) => c.method === 'DELETE').length, 0);
      serverStore.restoreRealRoster();
      assert.deepEqual(serverStore.getStudents().map((s) => s.codeforcesHandle), ['real_one']);
    } finally {
      if (previousBackup !== null) fs.writeFileSync(backupFile, previousBackup, 'utf-8');
      else fs.rmSync(backupFile, { force: true });
    }
  });

  await runCase('Regression', 'A failed Codeforces sync is reported, not swallowed', async () => {
    await hydrate([row('student-1', 'ghost', 1000)]);
    await assert.rejects(serverStore.syncStudent('student-1'));
  });

  await runCase('Regression', 'Old POTD buttons do not reset a streak', async () => {
    await hydrate([row('student-1', 'streaker', 1000, { potd_streak: 5, last_potd_date: '2026-03-10' })]);
    assert.deepEqual(await serverStore.recordPotdSolve('student-1', '2026-03-08'), {
      streak: 5,
      alreadyCounted: true,
    });
    assert.equal((await serverStore.recordPotdSolve('student-1', '2026-03-11')).streak, 6);
  });

  await runCase('Regression', 'Leaderboard entries are complete and analytics median is correct', async () => {
    const cp = (oldRating: number, newRating: number) => [{ contestId: 1, oldRating, newRating }];
    await hydrate([
      row('student-1', 'low', 1000, { contest_participations: cp(900, 1000) }),
      row('student-2', 'high', 1300, { contest_participations: cp(1350, 1300) }),
    ]);
    const [top] = serverStore.getLeaderboard();
    assert.equal(top.className, 'Algorithms');
    assert.equal(top.contestCount, 3);
    assert.equal(top.maxRating, 1300);
    assert.equal(serverStore.getAnalytics().medianRating, 1150);
    const dash = await serverStore.getTeacherDashboard();
    assert.equal(dash.classSummary.mostImprovedStudents[0].handle, 'low');
  });

  await runCase('Regression', 'Assignments without valid problems are rejected and not stored', async () => {
    const before = serverStore.getAssignments().length;
    const input = { title: 'X', classId: 'class-algorithms-2026' };
    await assert.rejects(serverStore.addAssignment({ ...input, problemInput: 'nonsense' }));
    await assert.rejects(serverStore.addAssignment({ ...input, problemInput: '706B', dueDate: 'soon' }));
    assert.equal(serverStore.getAssignments().length, before);
  });

  await runCase('Regression', 'Inquiry alerts are valid, escaped Telegram HTML', async () => {
    capturedTelegramCalls.length = 0;
    await postInquiry(
      new Request('http://localhost:3000/api/inquiry', {
        method: 'POST',
        body: JSON.stringify({ contactName: '<b>Eve', emailOrTelegram: 'a_b@x.com' }),
      })
    );
    const text = capturedTelegramCalls.find((c) => c.method === 'sendMessage')?.payload?.text || '';
    assert.ok(text.includes('&lt;b&gt;Eve') && text.includes('<b>Contact Person:</b>'), text);
  });

  await runCase('Regression', 'Candidate master is not coloured as master', () => {
    assert.ok(getRankColor('candidate master').includes('violet'));
    assert.ok(getRankColor('international master').includes('amber'));
  });

  // =========================================================================
  // SECURITY
  // =========================================================================
  console.log('\n--- Security ---');

  const settingsRoute = await import('../../apps/web/src/app/api/settings/route');
  const webhookRoute = await import('../../apps/web/src/app/api/telegram/webhook/route');
  const cronRoute = await import('../../apps/web/src/app/api/telegram/cron/route');

  const ADMIN = 'test-admin-key-0123456789';
  const BASE = 'http://localhost:3000';
  const asAdmin = { Authorization: `Bearer ${ADMIN}` };
  const AUTH_VARS = [
    'REQUIRE_AUTH', 'ADMIN_API_KEY', 'JWT_SECRET', 'CRON_SECRET', 'TELEGRAM_WEBHOOK_SECRET', 'VERCEL',
    'GOOGLE_CLIENT_ID', 'TEACHER_EMAILS',
  ];
  const withEnv = async (env: Record<string, string>, fn: () => Promise<void>) => {
    const saved = AUTH_VARS.map((k) => [k, process.env[k]] as const);
    for (const k of AUTH_VARS) delete process.env[k];
    Object.assign(process.env, env);
    try {
      await fn();
    } finally {
      for (const [k, v] of saved) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  };
  const writeStatus = async (headers: Record<string, string> = {}) =>
    (await postAssignment(new Request(`${BASE}/api/assignments`, { method: 'POST', headers, body: '{}' }))).status;

  await runCase('Security', 'Writes are closed by default', async () => {
    await withEnv({}, async () => assert.equal(await writeStatus(), 503));
    await withEnv({ ADMIN_API_KEY: ADMIN }, async () => {
      assert.equal(await writeStatus(), 401);
      assert.equal(await writeStatus({ Authorization: 'Bearer wrong' }), 401);
      assert.equal(await writeStatus(asAdmin), 400, 'the admin key must get past auth to validation');
    });
  });

  await runCase('Security', 'REQUIRE_AUTH=false opens a local run but never Vercel', async () => {
    await withEnv({ REQUIRE_AUTH: 'false' }, async () => assert.equal(await writeStatus(), 400));
    await withEnv({ REQUIRE_AUTH: 'false', VERCEL: '1' }, async () => assert.equal(await writeStatus(), 503));
  });

  await runCase('Security', 'A short admin key is refused', async () => {
    await withEnv({ ADMIN_API_KEY: '2026' }, async () =>
      assert.equal(await writeStatus({ Authorization: 'Bearer 2026' }), 503)
    );
  });

  await runCase('Security', 'Visitors get branding only from settings', async () => {
    await withEnv({ ADMIN_API_KEY: ADMIN }, async () => {
      const get = (headers = {}) => settingsRoute.GET(new Request(`${BASE}/api/settings`, { headers }));
      const visitor = await (await get()).json();
      assert.equal(typeof visitor.settings.teacherName, 'string');
      for (const k of ['cfApiKey', 'telegramAdminIds', 'telegramBotToken']) assert.equal(k in visitor.settings, false, k);
      assert.equal(visitor.health, undefined);
      assert.equal((await get({ Authorization: 'Bearer wrong' })).status, 401);
      assert.ok('telegramAdminIds' in (await (await get(asAdmin)).json()).settings);
    });
  });

  await runCase('Security', 'Forged Telegram updates cannot delete students', async () => {
    await hydrate([row('student-1', 'victim', 1000)]);
    await withEnv({ ADMIN_API_KEY: ADMIN }, async () => {
      const forged = await webhookRoute.POST(makeTelegramUpdate('/delete victim', { secret: null }));
      assert.equal(forged.status, 401);
      assert.equal(serverStore.getStudents().length, 1);
    });
  });

  await runCase('Security', 'The secret registered with Telegram is the one the webhook accepts', async () => {
    for (const env of [{}, { TELEGRAM_WEBHOOK_SECRET: 'custom_secret_value' }]) {
      await withEnv({ ADMIN_API_KEY: ADMIN, ...env }, async () => {
        capturedTelegramCalls.length = 0;
        await webhookRoute.GET(new Request(`${BASE}/api/telegram/webhook?action=set`, { headers: asAdmin }));
        const secret = capturedTelegramCalls.find((c) => c.method === 'setWebhook')?.payload?.secret_token;
        assert.match(String(secret), /^[A-Za-z0-9_-]{16,256}$/);
        assert.equal((await webhookRoute.POST(makeTelegramUpdate('/help', { secret }))).status, 200);
        assert.equal((await webhookRoute.POST(makeTelegramUpdate('/help', { secret: 'nope' }))).status, 401);
      });
    }
  });

  await runCase('Security', 'The scheduled job needs its secret', async () => {
    const run = (headers = {}) => cronRoute.GET(new Request(`${BASE}/api/telegram/cron`, { headers }));
    await withEnv({}, async () => assert.equal((await run()).status, 503));
    await withEnv({ CRON_SECRET: 'cron-secret-0123456789' }, async () => assert.equal((await run()).status, 401));
  });

  // Runs fn with a paid AI key set, and returns how many times the paid AI was called
  const countPaidAiCalls = async (fn: () => Promise<void>) => {
    let calls = 0;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: any, init?: any) => {
      if (!String(input).includes('generativelanguage.googleapis.com')) return realFetch(input, init);
      calls++;
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'paid answer' }] } }] }));
    }) as typeof fetch;
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    try {
      await fn();
    } finally {
      delete process.env.GEMINI_API_KEY;
      globalThis.fetch = realFetch;
    }
    return calls;
  };
  const askAi = (body: object, headers: Record<string, string> = {}) =>
    postAiApi(new Request(`${BASE}/api/ai`, { method: 'POST', headers, body: JSON.stringify(body) }));
  const askCoach = (body: object, headers: Record<string, string> = {}) =>
    postCoachApi(new Request(`${BASE}/api/ai/coach`, { method: 'POST', headers, body: JSON.stringify(body) }));
  const readCoach = (query: string, headers: Record<string, string> = {}) =>
    getCoachApi(new Request(`${BASE}/api/ai/coach${query}`, { headers }));

  await runCase('Security', 'Visitors cannot spend the paid AI credit', async () => {
    await hydrate([row('student-1', 'someone', 1000)]);
    const calls = await countPaidAiCalls(async () => {
      for (const [env, status] of [[{}, 503], [{ ADMIN_API_KEY: ADMIN }, 401]] as const) {
        await withEnv(env, async () => {
          assert.equal((await askAi({ question: 'hi' })).status, status);
          assert.equal((await askCoach({ question: 'hi' })).status, status, 'the paid AI is the default');
          assert.equal((await askCoach({ studentId: 'student-1', useLLM: true })).status, status);
          assert.equal((await readCoach('?useLLM=true')).status, status);
          assert.equal((await readCoach('?studentId=student-1&useLLM=true')).status, status);
        });
      }
    });
    assert.equal(calls, 0);
  });

  await runCase('Security', 'The teacher can use the paid AI', async () => {
    await hydrate([row('student-1', 'someone', 1000)]);
    const calls = await countPaidAiCalls(() =>
      withEnv({ ADMIN_API_KEY: ADMIN }, async () => {
        assert.equal((await (await askAi({ question: 'hi' }, asAdmin)).json()).analysis, 'paid answer');
        assert.equal((await (await askCoach({ studentId: 'student-1' }, asAdmin)).json()).answer, 'paid answer');
        assert.equal((await readCoach('?useLLM=true', asAdmin)).status, 200);
      })
    );
    assert.equal(calls, 3);
  });

  const signIn = async (key: string) => {
    const route = await import('../../apps/web/src/app/api/auth/session/route');
    return route.POST(new Request(`${BASE}/api/auth/session`, { method: 'POST', body: JSON.stringify({ key }) }));
  };

  await runCase('Security', 'The teacher key is swapped for a sign-in that expires', async () => {
    await withEnv({}, async () => assert.equal((await signIn(ADMIN)).status, 503));
    await withEnv({ ADMIN_API_KEY: ADMIN }, async () => {
      assert.equal((await signIn('wrong')).status, 401);
      const { token } = await (await signIn(ADMIN)).json();
      assert.ok(!token.includes(ADMIN));
      const auth = { Authorization: `Bearer ${token}` };
      assert.equal(await writeStatus(auth), 400, 'the sign-in must get past auth to validation');
      const [head, body, sig] = token.split('.');
      const forged = Buffer.from(JSON.stringify({ id: 'x', role: 'teacher', exp: 9999999999 })).toString('base64url');
      assert.equal(await writeStatus({ Authorization: `Bearer ${head}.${forged}.${sig}` }), 401);

      const realNow = Date.now;
      const at = (hours: number) => { Date.now = () => realNow() + hours * 3600 * 1000; };
      try {
        at(11);
        assert.equal(await writeStatus(auth), 400);
        at(13);
        assert.equal(await writeStatus(auth), 401);
      } finally {
        Date.now = realNow;
      }
      process.env.ADMIN_API_KEY = 'another-admin-key-0123456789';
      assert.equal(await writeStatus(auth), 401, 'changing the key must cancel old sign-ins');
    });
  });

  await runCase('Security', 'The browser drops expired sign-ins and raw keys', async () => {
    const { getAuthHeaders } = await import('../../apps/web/src/lib/api');
    const store = new Map<string, string>();
    const g = globalThis as any;
    const saved = [g.window, Object.getOwnPropertyDescriptor(g, 'localStorage')] as const;
    g.window = {};
    Object.defineProperty(g, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        removeItem: (k: string) => store.delete(k),
      },
    });
    const jwt = (exp: number) => `h.${Buffer.from(JSON.stringify({ exp, name: 'Ünal' })).toString('base64url')}.s`;
    try {
      const now = Math.floor(Date.now() / 1000);
      store.set('cf_hub_token', jwt(now + 60));
      assert.equal(getAuthHeaders().Authorization, `Bearer ${jwt(now + 60)}`);
      for (const bad of [jwt(now - 60), ADMIN, 'a.b.c']) {
        store.set('cf_hub_token', bad);
        assert.deepEqual(getAuthHeaders(), {});
        assert.equal(store.has('cf_hub_token'), false);
      }
    } finally {
      if (saved[0] === undefined) delete g.window;
      else g.window = saved[0];
      if (saved[1]) Object.defineProperty(g, 'localStorage', saved[1]);
      else delete g.localStorage;
    }
  });

  await runCase('Security', 'The hourly limit counts exactly and is shared between servers', async () => {
    const { getBotState, setBotState } = serverStore;
    let db: any = null;
    const wait = () => new Promise((r) => setTimeout(r, Math.random() * 5));
    serverStore.getBotState = (async () => (await wait(), db)) as any;
    serverStore.setBotState = (async (_k: string, v: any) => { await wait(); db = v; }) as any;
    const hit = () => serverStore.checkAndIncrementRateLimit('e2e', 40);
    try {
      const class30 = await Promise.all(Array.from({ length: 30 }, hit));
      assert.ok(class30.every((r) => r.allowed), 'a class joining at once must all get in');
      assert.equal((await hit()).remaining, 9);
      db = { ...db, count: db.count + 5 }; // another server let five more in
      assert.equal((await hit()).remaining, 3);
      for (let i = 0; i < 3; i++) assert.equal((await hit()).allowed, true);
      assert.equal((await hit()).allowed, false);
    } finally {
      Object.assign(serverStore, { getBotState, setBotState });
    }
  });

  const supabaseLib = await import('../../apps/web/src/lib/supabase');

  await runCase('Security', 'The database is only reached with the server key', async () => {
    capturedSupabaseCalls.length = 0;
    await hydrate([row('student-1', 'someone', 1000)]);
    assert.ok(capturedSupabaseCalls.length > 0);
    for (const c of capturedSupabaseCalls) assert.equal(c.apikey, 'sb_secret_e2e');
  });

  await runCase('Security', 'A public Supabase key is never used', async () => {
    const pub = { NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_x', SUPABASE_ANON_KEY: 'sb_publishable_x' };
    assert.equal(supabaseLib.getServerKey(pub), undefined);
    assert.equal(supabaseLib.getServerKey({ SUPABASE_SECRET_KEY: 'sb_publishable_x' }), undefined);
    assert.equal(supabaseLib.getServerKey({ SUPABASE_SERVICE_ROLE_KEY: 'legacy' }), 'legacy');
    capturedSupabaseCalls.length = 0;
    const started = Date.now();
    const { error } = await supabaseLib.createServerClient(undefined).from('students').select('*');
    assert.match(String(error?.message), /SUPABASE_SECRET_KEY/);
    assert.ok(Date.now() - started < 1000, 'a missing key must fail at once, not after 7 seconds of retries');
    assert.equal(capturedSupabaseCalls.length, 0, 'without a server key nothing may be sent');
  });

  await runCase('Security', 'Joining fails loudly when the database refuses the save', async () => {
    await hydrate([row('student-1', 'someone', 1000)]);
    supabaseRejectsWrites = true;
    try {
      const join = () => serverStore.addStudent({ name: 'Fresh', codeforcesHandle: 'fresh_kid', classId: 'c' });
      await assert.rejects(join, /could not be saved/i);
      assert.deepEqual(serverStore.getStudents().map((s) => s.codeforcesHandle), ['someone']);
      supabaseRejectsWrites = false;
      assert.equal((await join()).codeforcesHandle, 'fresh_kid');
    } finally {
      supabaseRejectsWrites = false;
    }
  });

  // =========================================================================
  // ONLINE CLASS: who may see and do what
  // =========================================================================
  console.log('\n--- Online class ---');

  const API_DIR = path.join(WEB, 'src/app/api');
  const auth = await import('../../apps/web/src/lib/auth');
  const CLASS = 'class-algorithms-2026';
  const OTHER_CLASS = 'class-olympiad-2026';
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const callApi = async (method: string, url: string, headers: Record<string, string> = {}, body?: any): Promise<Response> => {
    const [pathname] = url.split('?');
    const parts = pathname.replace('/api/', '').split('/');
    const id = parts[1];
    const file = [parts.join('/'), parts.map((p, i) => (i === 1 ? '[id]' : p)).join('/'), 'codeforces/user/[handle]']
      .find((f) => fs.existsSync(path.join(API_DIR, f, 'route.ts')));
    const route = await import(`../../apps/web/src/app/api/${file}/route`);
    return route[method](
      new Request(`${BASE}${url}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
      { params: { id, handle: parts[2] } }
    );
  };
  let ip = 0;
  /** Each call comes from a new connection unless one is given, so limits don't leak between tests. */
  const studentSignIn = (body: any, from = `10.1.${++ip}.1`) => callApi('POST', '/api/auth/student', { 'x-real-ip': from }, body);
  /** Someone already on the class list needs their own code, a new student the code of the class. */
  const enroll = async (handle: string, classId = CLASS) => {
    const listed = supabaseStudents.find((s) => s.codeforces_handle === handle);
    const classCode = listed ? auth.getPersonalCode(listed.id) : auth.getJoinCode(classId);
    const res = await studentSignIn({ codeforcesHandle: handle, name: handle, classCode, password: 'secret-1' });
    const json = await res.json();
    assert.equal(res.status, 200, JSON.stringify(json));
    return bearer(json.token);
  };
  const online = (name: string, fn: () => Promise<void>) =>
    runCase('Online class', name, async () => {
      supabaseState.clear();
      await hydrate([
        row('student-1', 'ali', 1000, { age: 12, telegram_chat_id: '555', telegram_username: 'ali_tg' }),
        row('student-2', 'vali', 1300),
        row('student-3', 'guli', 1500, { class_id: OTHER_CLASS, class_name: 'Olympiad' }),
      ]);
      await withEnv({ ADMIN_API_KEY: ADMIN }, fn);
    });

  // Every route is listed here. [visitor, student, teacher]
  const ACCESS: Record<string, [number, number, number]> = {
    'GET /api/me': [401, 403, 200],
    'GET /api/activity': [401, 403, 200],
    'GET /api/analytics': [401, 403, 200],
    'GET /api/classes/class-algorithms-2026/analytics': [401, 403, 200],
    'GET /api/classes': [401, 403, 200],
    'POST /api/classes': [401, 403, 400],
    'GET /api/assignments': [401, 200, 200],
    'POST /api/assignments': [401, 403, 400],
    'DELETE /api/assignments': [401, 403, 400],
    'GET /api/students': [401, 403, 200],
    'POST /api/students': [401, 403, 400],
    'GET /api/students/detail?id=student-2': [401, 403, 200],
    'DELETE /api/students/detail': [401, 403, 400],
    'GET /api/students/student-2': [401, 403, 200],
    'DELETE /api/students/nobody': [401, 403, 404],
    'POST /api/students/student-2/sync': [401, 403, 500],
    'POST /api/students/sync?id=student-2': [401, 403, 500],
    'POST /api/sync/students': [401, 403, 200],
    'POST /api/sync/contests': [401, 403, 200],
    'GET /api/leaderboard': [401, 200, 200],
    'GET /api/solutions': [401, 403, 200],
    'GET /api/questions': [401, 200, 200],
    'POST /api/questions': [401, 400, 403],
    'PATCH /api/questions': [401, 403, 400],
    'GET /api/contests': [401, 403, 200],
    'GET /api/contests/upcoming': [401, 403, 200],
    'GET /api/codeforces/user?handle=fresh_kid': [401, 403, 200],
    'GET /api/codeforces/user/fresh_kid': [401, 403, 200],
    'GET /api/ai/coach?studentId=student-1': [401, 403, 200],
    'POST /api/ai/coach': [401, 403, 200],
    'POST /api/ai': [401, 403, 200],
    'GET /api/demo/roster': [401, 403, 200],
    'POST /api/demo/roster': [401, 403, 200],
    'GET /api/settings': [200, 200, 200],
    'POST /api/settings': [401, 403, 200],
    'DELETE /api/settings': [401, 403, 200],
    'POST /api/telegram/notify': [401, 403, 200],
    'GET /api/telegram/webhook?action=info': [401, 403, 200],
    'POST /api/telegram/webhook': [401, 401, 401],
    'GET /api/telegram/cron': [401, 403, 200],
    'POST /api/telegram/cron': [401, 403, 200],
    'POST /api/inquiry': [400, 400, 400],
    'GET /api/auth/session': [200, 200, 200],
    'POST /api/auth/session': [401, 401, 401],
    'POST /api/auth/student': [400, 400, 400],
    'DELETE /api/auth/student': [401, 403, 400],
  };
  // These change shared state when the teacher calls them, or are covered by their own tests
  const SKIP_TEACHER = new Set(['POST /api/demo/roster', 'GET /api/telegram/cron', 'POST /api/telegram/cron', 'DELETE /api/settings']);

  await runCase('Online class', 'Every API route is in the access table', () => {
    const listed = new Set(Object.keys(ACCESS).map((k) => k.split('?')[0]));
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : e.name === 'route.ts' ? [path.join(dir, e.name)] : []
      );
    for (const file of walk(API_DIR)) {
      const route = path.relative(API_DIR, path.dirname(file)).split(path.sep).join('/');
      const pattern = route.replace(/\[[^\]]+\]/g, '[^/]+');
      for (const [, method] of fs.readFileSync(file, 'utf-8').matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)/g)) {
        assert.ok([...listed].some((k) => new RegExp(`^${method} /api/${pattern}$`).test(k)), `${method} /api/${route} is not listed`);
      }
    }
  });

  await online('Visitors, students and the teacher each get only their own API routes', async () => {
    const student = await enroll('ali');
    const wrong: string[] = [];
    for (const [key, expected] of Object.entries(ACCESS)) {
      const [method, url] = key.split(' ');
      const body = method === 'GET' ? undefined : {};
      for (const [i, headers] of [{}, student, asAdmin].entries()) {
        if (i === 2 && SKIP_TEACHER.has(key)) continue;
        const { status } = await callApi(method, url, { 'x-real-ip': `10.2.0.${i}`, ...headers } as any, body);
        if (status !== expected[i]) wrong.push(`${key} as ${['visitor', 'student', 'teacher'][i]}: ${status}, not ${expected[i]}`);
      }
    }
    assert.deepEqual(wrong, []);
  });

  await online("The teacher's solutions are not in the scripts every visitor can download", async () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []
      );
    const leaking = walk(path.join(WEB, 'src')).filter((file) => {
      const source = fs.readFileSync(file, 'utf-8');
      return /^['"]use client['"]/.test(source) && /import (?!type)[^;]*(data\/|telegram-utils|server-store)/.test(source);
    });
    assert.deepEqual(leaking.map((f) => path.basename(path.dirname(f))), []);
  });

  await online('Joining needs the code of a class', async () => {
    const join = (classCode: string) => studentSignIn({ codeforcesHandle: 'fresh_kid', name: 'Fresh', classCode, password: 'secret-1' });
    assert.equal((await join('')).status, 401);
    assert.equal((await join('WRONGCODE')).status, 403);
    assert.equal(serverStore.getStudents().length, 3);
    assert.notEqual(auth.getJoinCode(CLASS), auth.getJoinCode(OTHER_CLASS));
    const classes = await (await callApi('GET', '/api/classes', asAdmin)).json();
    assert.equal(classes.find((c: any) => c.id === CLASS).joinCode, auth.getJoinCode(CLASS), 'the teacher can share the code');

    const res = await join(auth.getJoinCode(CLASS).toLowerCase());
    assert.equal(res.status, 200);
    const session = await (await callApi('GET', '/api/auth/session', bearer((await res.json()).token))).json();
    assert.equal(session.role, 'student');
    assert.equal(session.student.codeforcesHandle, 'fresh_kid');
    assert.equal(session.student.classId, CLASS);
  });

  await online('A whole class can join at the same moment', async () => {
    const handles = ['fresh_kid', 'fresh_kid2', 'fresh_kid3', 'fresh_kid4'];
    await Promise.all(handles.map((h) => enroll(h)));
    assert.equal(new Set(supabaseStudents.map((s) => s.id)).size, 3 + handles.length);
  });

  await online('A classmate with the class code cannot take over a listed student', async () => {
    const claim = (classCode: string) => studentSignIn({ codeforcesHandle: 'ali', name: 'Ali', classCode, password: 'attacker' });
    assert.equal((await claim(auth.getJoinCode(CLASS))).status, 403, 'the whole class knows this code');
    assert.equal((await claim(auth.getPersonalCode('student-2'))).status, 403, "another student's code");

    const list = await (await callApi('GET', '/api/students', asAdmin)).json();
    const personal = list.find((s: any) => s.id === 'student-1').joinCode;
    assert.equal(personal, auth.getPersonalCode('student-1'), 'the teacher can hand out the personal code');
    await enroll('ali');

    const reset = await callApi('DELETE', '/api/auth/student?id=student-1', asAdmin);
    assert.equal((await reset.json()).joinCode, personal);
    assert.equal((await claim(auth.getJoinCode(CLASS))).status, 403, 'nor after a password reset');
    await enroll('ali');
    await withEnv({}, async () => assert.equal(auth.getPersonalCode('student-1'), ''));
  });

  await online('A student sign-in ends within a day, for shared computers', async () => {
    const { Authorization } = await enroll('ali');
    const { exp } = JSON.parse(Buffer.from(Authorization.split('.')[1], 'base64url').toString());
    assert.ok(exp - Date.now() / 1000 <= 24 * 3600, `lasts ${Math.round((exp - Date.now() / 1000) / 3600)} hours`);
  });

  await online('A handle belongs to whoever set its password', async () => {
    const claim = { codeforcesHandle: 'ali', name: 'Ali', classCode: auth.getPersonalCode('student-1') };
    assert.equal((await studentSignIn({ ...claim, password: 'short' })).status, 400);
    assert.equal((await studentSignIn({ codeforcesHandle: 'ali', password: 'secret-1' })).status, 401, 'no password was set yet');
    assert.equal((await studentSignIn({ ...claim, classCode: auth.getJoinCode(OTHER_CLASS), password: 'secret-1' })).status, 403);
    assert.equal((await studentSignIn({ ...claim, password: 'secret-1' })).status, 200);
    assert.equal((await studentSignIn({ ...claim, password: 'other-pass' })).status, 401, 'a code must not override a password');
    assert.equal((await studentSignIn({ codeforcesHandle: '@ALI', password: 'secret-1' })).status, 200);
    assert.ok(!JSON.stringify([...supabaseState]).includes('secret-1'), 'passwords are never stored as text');
  });

  await online('Two people claiming one handle at once cannot both win', async () => {
    const claim = (password: string) =>
      studentSignIn({ codeforcesHandle: 'ali', name: 'Ali', classCode: auth.getPersonalCode('student-1'), password });
    const statuses = (await Promise.all([claim('secret-1'), claim('secret-2')])).map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 401]);
  });

  await online('Password guessing is limited', async () => {
    // A student no other test signs in as: the limit lasts an hour
    await hydrate([row('student-guess', 'guessed', 1000)]);
    await enroll('guessed');
    const statuses: number[] = [];
    for (let i = 0; i < 35; i++) statuses.push((await studentSignIn({ codeforcesHandle: 'guessed', password: `guess-${i}` })).status);
    assert.equal(statuses[0], 401);
    assert.equal(statuses[34], 429, 'changing connection must not reset the limit');
  });

  await online('Sign-ups from one connection are limited', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 125; i++) {
      statuses.push((await studentSignIn({ codeforcesHandle: 'fresh_kid', name: 'x', classCode: 'WRONGCODE', password: 'secret-1' }, '10.3.0.1')).status);
    }
    assert.equal(statuses[39], 403, 'a whole class can join from one school');
    assert.equal(statuses[124], 429);
  });

  await online('A database failure never opens a handle or a session', async () => {
    const student = await enroll('ali');
    supabaseStateDown = true;
    try {
      const claim = { codeforcesHandle: 'ali', name: 'Ali', classCode: auth.getPersonalCode('student-1'), password: 'attacker' };
      assert.equal((await studentSignIn(claim)).status, 503);
      assert.equal((await callApi('GET', '/api/leaderboard', student)).status, 503);
    } finally {
      supabaseStateDown = false;
    }
  });

  await online('Resetting a password or removing a student ends their sign-in', async () => {
    const student = await enroll('ali');
    const works = async (headers: any) => (await callApi('GET', '/api/leaderboard', headers)).status;
    assert.equal(await works(student), 200);
    assert.equal((await callApi('DELETE', '/api/auth/student?id=student-1', asAdmin)).status, 200);
    assert.equal(await works(student), 401);
    const again = await enroll('ali');
    assert.equal(await works(student), 401, 'the old sign-in must stay dead');
    assert.equal(await works(again), 200);
    await callApi('POST', '/api/questions', again, { text: 'Why is this slow?' });
    supabaseStudents = supabaseStudents.filter((r) => r.id !== 'student-1');
    assert.equal(await works(again), 401);
  });

  await online('Deleting a student deletes their password and questions', async () => {
    const student = await enroll('ali');
    await callApi('POST', '/api/questions', student, { text: 'Why is this slow?' });
    assert.ok([...supabaseState.keys()].some((k) => k.includes('student-1')));
    await serverStore.deleteStudent('student-1');
    // Rate limit counters hold no personal data and expire by themselves
    assert.deepEqual([...supabaseState.keys()].filter((k) => k.includes('student-1') && !k.startsWith('ratelimit:')), []);
  });

  await online('Students see only their own class, progress and profile', async () => {
    const problem = { id: '1A', contestId: 1, index: 'A', name: 'P', url: 'https://codeforces.com/problemset/problem/1/A' };
    const set = (id: string, classId: string) => ({ id, title: id, classId, className: classId, problems: [problem], dueDate: new Date().toISOString() });
    supabaseState.set('bot_config', { adminIds: [], groupIds: [], assignments: [set('mine', CLASS), set('theirs', OTHER_CLASS)] });
    supabaseStudents[1].submissions = [{ problemId: '1A', verdict: 'OK' }];
    const student = await enroll('ali');
    const read = async (url: string) => (await callApi('GET', url, student)).json();

    const board = await read(`/api/leaderboard?classId=${OTHER_CLASS}`);
    assert.deepEqual(board.map((e: any) => e.handle).sort(), ['ali', 'vali']);
    const sets = await read(`/api/assignments?classId=${OTHER_CLASS}`);
    assert.deepEqual(sets.map((a: any) => a.id), ['mine']);
    assert.deepEqual(sets[0].studentProgress.map((p: any) => p.handle), ['ali']);
    assert.equal(sets[0].completionRate, 0, "another student's work must not show");
    const own = await read('/api/students/detail?id=student-1');
    assert.equal(own.codeforcesHandle, 'ali');
    for (const k of ['age', 'telegramChatId', 'telegramUsername']) assert.equal(k in own, false, k);
    assert.equal((await callApi('GET', '/api/students/VALI', student)).status, 403);
  });

  await online('Students ask, only they and the teacher can read, the teacher answers', async () => {
    const ali = await enroll('ali');
    const vali = await enroll('vali');
    const list = async (headers: any) => (await callApi('GET', '/api/questions', headers)).json();
    capturedTelegramCalls.length = 0;
    const asked = await callApi('POST', '/api/questions', ali, { text: ' Why <b>TLE</b>? ', problem: '706B', studentId: 'student-2' });
    assert.equal(asked.status, 201);
    const alert = capturedTelegramCalls.find((c) => c.method === 'sendMessage')?.payload?.text || '';
    assert.ok(alert.includes('&lt;b&gt;TLE'), 'the teacher gets an escaped Telegram alert');

    assert.deepEqual(await list(vali), []);
    const [q] = await list(asAdmin);
    assert.equal(q.studentId, 'student-1', 'the student comes from the sign-in, not the request');
    assert.equal(q.text, 'Why <b>TLE</b>?');
    assert.equal((await callApi('PATCH', '/api/questions', asAdmin, { id: 'nope', reply: 'x' })).status, 404);
    assert.equal((await callApi('PATCH', '/api/questions', asAdmin, { id: q.id, reply: 'Use a map.' })).status, 200);
    assert.equal((await list(ali))[0].reply, 'Use a map.');

    supabaseStateDown = true;
    assert.notEqual((await callApi('PATCH', '/api/questions', asAdmin, { id: q.id, reply: 'y' })).status, 200);
    supabaseStateDown = false;
    const statuses: number[] = [];
    for (let i = 0; i < 25; i++) statuses.push((await callApi('POST', '/api/questions', ali, { text: `q${i}` })).status);
    assert.equal(statuses.at(-1), 429);
  });

  await online('The teacher sees who is working, stuck or silent', async () => {
    const at = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString();
    const sub = (problemId: string, verdict: string | undefined, daysAgo: number) =>
      ({ problemId, problemName: problemId, contestId: 1, index: 'A', verdict, submittedAt: at(daysAgo) });
    supabaseStudents[0].submissions = [
      sub('9Z', 'WRONG_ANSWER', 0), sub('9Z', 'WRONG_ANSWER', 1), sub('9Z', 'TIME_LIMIT_EXCEEDED', 1),
      sub('1A', 'OK', 1), sub('1A', 'WRONG_ANSWER', 1), sub('2B', 'COMPILATION_ERROR', 1), sub('3C', undefined, 0),
    ];
    supabaseStudents[1].submissions = [sub('1A', 'OK', 1), sub('1A', 'OK', 1), sub('5E', 'WRONG_ANSWER', 1)];
    supabaseStudents[2].submissions = [sub('1A', 'OK', 30), ...[30, 30, 30].map((d) => sub('8H', 'WRONG_ANSWER', d))];
    await callApi('POST', '/api/questions', await enroll('vali'), { text: 'Help' });
    const list = await (await callApi('GET', '/api/activity', asAdmin)).json();
    const by = Object.fromEntries(list.map((s: any) => [s.handle, s]));
    assert.equal(by.ali.status, 'stuck');
    assert.deepEqual(by.ali.unsolved.map((p: any) => [p.problemId, p.attempts, p.lastVerdict]), [['9Z', 3, 'WRONG_ANSWER']]);
    assert.equal(by.ali.solvedThisWeek, 1);
    assert.equal(by.vali.status, 'working');
    assert.equal(by.vali.solvedThisWeek, 1, 'solving one problem twice counts once');
    assert.equal(by.vali.unsolved[0].problemId, '5E');
    assert.equal(by.vali.openQuestions, 1);
    assert.equal(by.guli.status, 'inactive', 'being stuck a month ago is not being stuck now');
    assert.deepEqual(list.map((s: any) => s.handle), ['ali', 'guli', 'vali'], 'who needs help comes first');
  });

  await online('New classes and settings are saved, and a failed save is reported', async () => {
    const made = await callApi('POST', '/api/classes', asAdmin, { name: 'Evening group' });
    assert.equal(made.status, 201);
    const id = (await made.json()).id;
    assert.ok(supabaseState.get('bot_config').classes.some((c: any) => c.id === id));
    const saved = await callApi('POST', '/api/settings', asAdmin, { academyName: 'My Academy', telegramBotToken: '1:secret', cfApiSecret: 'hush-hush' });
    assert.equal(saved.status, 200);
    const stored = JSON.stringify(supabaseState.get('bot_config'));
    assert.ok(stored.includes('My Academy') && stored.includes('Evening group'), 'one save must not drop the other');
    assert.ok(!stored.includes('1:secret') && !stored.includes('hush-hush'), 'secrets are not copied to the database');

    supabaseStateDown = true;
    try {
      assert.notEqual((await callApi('POST', '/api/classes', asAdmin, { name: 'Lost' })).status, 201);
      assert.notEqual((await callApi('POST', '/api/settings', asAdmin, { academyName: 'Lost' })).status, 200);
    } finally {
      supabaseStateDown = false;
    }
    assert.ok(!serverStore.getClassrooms().some((c) => c.name === 'Lost'));
    serverStore.updateSettings({ telegramBotToken: '', cfApiSecret: '', academyName: 'Codeforces Classroom Hub' });
  });

  await online('A class that only exists on its students is still listed', async () => {
    await hydrate([row('student-1', 'ali', 1000, { class_id: 'class-lost', class_name: 'Lost class' })]);
    assert.ok(serverStore.getClassrooms().some((c) => c.id === 'class-lost' && c.name === 'Lost class' && c.studentCount === 1));
  });

  await online('Only the listed Google accounts can sign in as the teacher', async () => {
    const { generateKeyPairSync, sign } = await import('node:crypto');
    const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });
    googleKeys = [{ ...pair.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }];
    const good = {
      iss: 'https://accounts.google.com', aud: 'client-1', email: 'teacher@gmail.com', email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 600,
    };
    const google = async (claims: any = {}, key = pair.privateKey, header: any = { alg: 'RS256', kid: 'k1' }) => {
      const enc = (v: any) => Buffer.from(JSON.stringify(v)).toString('base64url');
      const unsigned = `${enc(header)}.${enc({ ...good, ...claims })}`;
      const credential = `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), key).toString('base64url')}`;
      return callApi('POST', '/api/auth/session', {}, { credential });
    };
    assert.equal((await google()).status, 503, 'closed until it is set up');
    process.env.GOOGLE_CLIENT_ID = 'client-1';
    assert.equal((await google()).status, 503, 'closed while no teacher is listed');
    process.env.TEACHER_EMAILS = 'Teacher@gmail.com, school@example.org';

    const ok = await google();
    assert.equal(ok.status, 200);
    const headers = bearer((await ok.json()).token);
    assert.equal((await callApi('GET', '/api/students', headers)).status, 200);

    for (const [why, claims] of Object.entries({
      'another account': { email: 'student@gmail.com' },
      'another app': { aud: 'client-2' },
      'another issuer': { iss: 'https://evil.example' },
      'expired': { exp: Math.floor(Date.now() / 1000) - 60 },
      'an address Google does not own': { email: 'school@example.org' },
      'an unverified address': { email: 'school@example.org', email_verified: false, hd: 'example.org' },
      'no address': { email: undefined },
    })) assert.equal((await google(claims)).status, 401, why);
    assert.equal((await google({ email: 'school@example.org', hd: 'example.org' })).status, 200);
    assert.equal((await google({}, stranger.privateKey)).status, 401, 'forged signature');
    assert.equal((await google({}, pair.privateKey, { alg: 'none', kid: 'k1' })).status, 401);
    assert.equal((await callApi('POST', '/api/auth/session', {}, { credential: 'junk' })).status, 401);

    const { googleClientId } = await (await callApi('GET', '/api/auth/session')).json();
    assert.equal(googleClientId, 'client-1');
    process.env.TEACHER_EMAILS = 'someone-else@gmail.com';
    assert.equal((await callApi('GET', '/api/students', headers)).status, 401, 'taking a teacher off the list ends their sign-in');
  });

  await online('The Telegram bot tells strangers nothing about the class', async () => {
    const said = async (text: string, who: any) => {
      capturedTelegramCalls.length = 0;
      await postTelegramWebhook(makeTelegramUpdate(text, { secret: auth.getWebhookSecret(process.env.TELEGRAM_BOT_TOKEN!), ...who }));
      return JSON.stringify(capturedTelegramCalls);
    };
    const stranger = { fromId: 777, username: 'stranger' };
    const ali = { fromId: 555, username: 'ali_tg' };
    for (const text of ['/students', '/class', '/leaderboard', '/progress vali', '/coach vali', '/problems vali', '/ai who is the top student']) {
      const reply = await said(text, stranger);
      assert.ok(reply.includes('sendMessage'), `${text} must get an answer`);
      assert.ok(!/1300|1500|guli|\(vali\)|: vali|<b>vali/i.test(reply), `${text} told a stranger: ${reply}`);
    }
    for (const text of ['/students', '/progress vali', '/coach vali']) {
      assert.ok(!/1300/.test(await said(text, ali)), `${text} showed one student another's data`);
    }
    assert.ok((await said('/leaderboard', ali)).includes('vali'), 'enrolled students may see the leaderboard');
    assert.ok((await said('/me', ali)).includes('1000'));
    assert.ok((await said('/students', {})).includes('vali'), 'the teacher sees everyone');
  });

  const tellBot = async (text: string, who: any, button?: string) => {
    capturedTelegramCalls.length = 0;
    const update = makeTelegramUpdate(text, { secret: auth.getWebhookSecret(process.env.TELEGRAM_BOT_TOKEN!), ...who });
    const { message } = await update.clone().json();
    await postTelegramWebhook(
      button
        ? new Request(update.url, {
            method: 'POST',
            headers: update.headers,
            body: JSON.stringify({ update_id: 1, callback_query: { id: 'cb', from: message.from, message, data: button } }),
          })
        : update
    );
    return JSON.stringify(capturedTelegramCalls);
  };

  await online('A Telegram username is not proof of being the teacher or a student', async () => {
    assert.ok(!/1300/.test(await tellBot('/students', { fromId: 778, username: 'AbubakrJ' })), "anyone can take the teacher's name");
    assert.ok(!/1300/.test(await tellBot('/me', { fromId: 779, username: 'vali' })), 'anyone can take a handle as a name');
    assert.ok(!supabaseStudents.some((s) => s.telegram_chat_id === '779'));
    assert.ok((await tellBot('/students', { username: 'renamed' })).includes('vali'), 'the teacher is known by Telegram ID');
  });

  await online('Joining through the bot needs the class code too', async () => {
    const who = { fromId: 780, username: 'newcomer' };
    const names = () => serverStore.getStudents().map((s) => s.codeforcesHandle);
    const code = auth.getJoinCode(OTHER_CLASS);
    for (const text of ['/join', '/join fresh_kid5 New Kid', '/join WRONGCODE fresh_kid5 New Kid', '/register', '/join vali']) {
      const reply = await tellBot(text, who);
      assert.ok(reply.includes('sendMessage') && !reply.includes('cb_reg_confirm'), text);
      assert.ok(!reply.includes('1300'), `${text} told a stranger who is in the class`);
    }
    await tellBot('', who, 'cb_register_start');
    await tellBot('New Kid', who);
    await tellBot('fresh_kid5', who);
    await tellBot('', who, 'cb_reg_skip_age');
    await tellBot('', who, 'cb_reg_confirm');
    assert.ok(!names().includes('fresh_kid5'));

    await tellBot(`/join ${code} fresh_kid5 New Kid`, who);
    await tellBot('', who, 'cb_reg_confirm');
    const joined = serverStore.getStudents().find((s) => s.codeforcesHandle === 'fresh_kid5');
    assert.equal(joined?.classId, OTHER_CLASS, 'the code decides the class');

    const second = { fromId: 781, username: 'second' };
    await tellBot(`/join ${code}`, second);
    await tellBot('Second Kid', second);
    await tellBot('fresh_kid6', second);
    await tellBot('', second, 'cb_reg_skip_age');
    await tellBot('', second, 'cb_reg_confirm');
    assert.equal(serverStore.getStudents().find((s) => s.codeforcesHandle === 'fresh_kid6')?.classId, OTHER_CLASS);

    await tellBot('/add fresh_kid7 By Teacher', {});
    await tellBot('', {}, 'cb_reg_confirm');
    assert.ok(names().includes('fresh_kid7'), 'the teacher needs no code');
  });

  await online('Strangers cannot spend the paid AI through the bot', async () => {
    const stranger = { fromId: 782, username: 'stranger' };
    assert.equal(
      await countPaidAiCalls(async () => {
        for (const text of ['/ai explain dp', 'explain dp please', '/hint 1352C']) await tellBot(text, stranger);
        await tellBot('', stranger, 'cb_hint:1352C:1');
      }),
      0
    );
    assert.ok((await countPaidAiCalls(async () => void (await tellBot('/ai explain dp', {})))) > 0);
  });

  await online('Without a teacher key there is no usable class code', async () => {
    delete process.env.ADMIN_API_KEY;
    assert.equal(auth.getJoinCode(CLASS), '');
  });

  await online('The public contact form cannot flood the teacher', async () => {
    const send = async () => (await callApi('POST', '/api/inquiry', { 'x-real-ip': '10.9.0.1' }, { contactName: 'A', emailOrTelegram: '@a' })).status;
    const statuses: number[] = [];
    for (let i = 0; i < 8; i++) statuses.push(await send());
    assert.equal(statuses[0], 200);
    assert.equal(statuses[7], 429);
  });

  await runCase('Online class', 'Every page is closed to students and visitors unless listed', async () => {
    const { pageAllowed } = await import('../../apps/web/src/lib/page-access');
    const pages = ['/', '/analytics', '/classes', '/contests', '/demo', '/settings', '/solutions', '/students', '/students/student-1', '/telegram', '/activity', '/a-new-page', '/leaderboard-admin'];
    for (const p of pages) {
      assert.equal(pageAllowed(p, null), false, `visitor on ${p}`);
      assert.equal(pageAllowed(p, 'student'), false, `student on ${p}`);
      assert.equal(pageAllowed(p, 'teacher'), true, `teacher on ${p}`);
    }
    for (const p of ['/leaderboard', '/assignments', '/questions']) {
      assert.equal(pageAllowed(p, null), false, p);
      assert.equal(pageAllowed(p, 'student'), true, p);
    }
    for (const p of ['/login', '/join', '/showcase']) assert.equal(pageAllowed(p, null), true, p);
  });

  globalThis.fetch = originalFetch;
  if (classroomBackup !== null) {
    fs.writeFileSync(classroomDataFile, classroomBackup, 'utf-8');
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\n📊 E2E Summary: ${passed}/${results.length} passed, ${failed} failed.\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  globalThis.fetch = originalFetch;
  try {
    const classroomDataFile = path.resolve(__dirname, '../../classroom_data.json');
    if (fs.existsSync(classroomDataFile)) {
      const content = fs.readFileSync(classroomDataFile, 'utf-8');
      if (content.includes('alert:999901:urgent')) {
        const cleaned = content.replace(/\s*"alert:999901:urgent",?/g, '');
        fs.writeFileSync(classroomDataFile, cleaned, 'utf-8');
      }
    }
  } catch {}
  console.error('❌ E2E Runner crashed:', err);
  process.exit(1);
});
