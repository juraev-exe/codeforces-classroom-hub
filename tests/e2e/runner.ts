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
const originalFetch = globalThis.fetch;

function installOfflineNetworkMock() {
  process.env.TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || 'test-bot-token-000';
  process.env.TELEGRAM_ADMIN_IDS = '111222333';
  process.env.TEACHER_CF_HANDLE = 'AbubakrJ';
  process.env.TELEGRAM_WEBHOOK_SECRET = 'e2e_webhook_secret';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_e2e';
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
      return new Response(JSON.stringify({ status: 'OK', result: handle === 'fresh_kid' ? [{ handle }] : [] }), {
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
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return originalFetch(input, init);
  }) as typeof fetch;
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
    const del = capturedSupabaseCalls.filter((c) => c.method === 'DELETE');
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
  const studentsRoute = await import('../../apps/web/src/app/api/students/route');
  const studentDetailRoute = await import('../../apps/web/src/app/api/students/detail/route');
  const webhookRoute = await import('../../apps/web/src/app/api/telegram/webhook/route');
  const cronRoute = await import('../../apps/web/src/app/api/telegram/cron/route');

  const ADMIN = 'test-admin-key-0123456789';
  const BASE = 'http://localhost:3000';
  const asAdmin = { Authorization: `Bearer ${ADMIN}` };
  const AUTH_VARS = ['REQUIRE_AUTH', 'ADMIN_API_KEY', 'JWT_SECRET', 'CRON_SECRET', 'TELEGRAM_WEBHOOK_SECRET', 'VERCEL'];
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

  await runCase('Security', 'Private student fields are only shown to the teacher', async () => {
    await hydrate([row('student-1', 'kid', 1000, { age: 12, telegram_chat_id: '555', telegram_username: 'kid_tg' })]);
    await withEnv({ ADMIN_API_KEY: ADMIN }, async () => {
      const read = async (headers = {}) => [
        (await (await studentsRoute.GET(new Request(`${BASE}/api/students`, { headers }))).json())[0],
        (await (await studentDetailRoute.GET(new Request(`${BASE}/api/students/detail?id=student-1`, { headers }))).json()).student,
      ];
      for (const s of await read()) {
        assert.equal(s.codeforcesHandle, 'kid');
        for (const k of ['age', 'telegramChatId', 'telegramUsername']) assert.equal(k in s, false, k);
      }
      for (const s of await read(asAdmin)) assert.equal(s.telegramUsername, 'kid_tg');
    });
  });

  await runCase('Security', 'Public join cannot claim a Telegram identity', async () => {
    await hydrate([row('student-1', 'someone', 1000)]);
    const realAdd = serverStore.addStudent;
    let received: any;
    serverStore.addStudent = (async (d: any) => ((received = d), { id: 'x', ...d })) as any;
    try {
      await withEnv({ ADMIN_API_KEY: ADMIN }, async () => {
        const res = await studentsRoute.POST(
          new Request(`${BASE}/api/students`, {
            method: 'POST',
            body: JSON.stringify({ name: 'New', codeforcesHandle: 'newbie', classId: 'c', telegramChatId: '1', telegramUsername: 'victim' }),
          })
        );
        assert.equal(res.status, 201);
        assert.equal(received.telegramChatId, undefined);
        assert.equal(received.telegramUsername, undefined);
      });
    } finally {
      serverStore.addStudent = realAdd;
    }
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

  await runCase('Security', 'Visitors still get the free built-in diagnostics', async () => {
    await hydrate([row('student-1', 'someone', 1000)]);
    const calls = await countPaidAiCalls(() =>
      withEnv({ ADMIN_API_KEY: ADMIN }, async () => {
        assert.equal((await readCoach('?studentId=student-1')).status, 200);
        assert.equal((await askCoach({ question: 'hi', useLLM: false })).status, 200);
      })
    );
    assert.equal(calls, 0);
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

  await runCase('Security', 'Public sign-ups are limited but the teacher is not', async () => {
    await hydrate([row('student-1', 'someone', 1000)]);
    const realAdd = serverStore.addStudent;
    let added = 0;
    serverStore.addStudent = (async (d: any) => (added++, { id: 'x', ...d })) as any;
    const join = async (ip: string, headers = {}) =>
      (await studentsRoute.POST(
        new Request(`${BASE}/api/students`, {
          method: 'POST',
          headers: { 'x-real-ip': ip, ...headers },
          body: JSON.stringify({ name: 'New', codeforcesHandle: 'newbie', classId: 'c' }),
        })
      )).status;
    try {
      await withEnv({ ADMIN_API_KEY: ADMIN }, async () => {
        const burst = await Promise.all(Array.from({ length: 45 }, () => join('10.0.0.1')));
        assert.equal(burst.filter((s) => s === 201).length, 40, 'a whole class can join, a script cannot');
        assert.equal(burst.filter((s) => s === 429).length, 5);
        assert.equal(added, 40);
        assert.equal(await join('10.0.0.2'), 201, 'another connection is not affected');
        assert.equal(await join('10.0.0.1', asAdmin), 201);

        await hydrate(Array.from({ length: 500 }, (_, i) => row(`student-${i}`, `h_${i}`, 1000)));
        assert.equal(await join('10.0.0.3'), 403);
        assert.equal(await join('10.0.0.3', asAdmin), 201);
      });
    } finally {
      serverStore.addStudent = realAdd;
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
    const { error } = await supabaseLib.createServerClient(undefined).from('students').select('*');
    assert.match(String(error?.message), /SUPABASE_SECRET_KEY/);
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
