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
const originalFetch = globalThis.fetch;

function installOfflineNetworkMock() {
  process.env.TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || 'test-bot-token-000';
  process.env.TELEGRAM_ADMIN_IDS = '111222333';
  process.env.TEACHER_CF_HANDLE = 'AbubakrJ';
  delete process.env.TELEGRAM_WEBHOOK_SECRET;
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

    if (url.includes('codeforces.com/api/')) {
      return new Response(JSON.stringify({ status: 'OK', result: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Mock Supabase REST calls offline so E2E never mutates or hangs on cloud DB
    if (url.includes('supabase.co')) {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return originalFetch(input, init);
  }) as typeof fetch;
}

function makeTelegramUpdate(text: string, overrides?: { fromId?: number; username?: string; firstName?: string }) {
  return new Request('http://localhost:3000/api/telegram/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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

    const aiRes = await postAiApi(
      new Request('http://localhost:3000/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Analyze weak topics' }),
      })
    );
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
