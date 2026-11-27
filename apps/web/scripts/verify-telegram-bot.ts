import assert from 'node:assert/strict';
import {
  BOT_COMMANDS,
  buildProblemHint,
  buildStudentProgressData,
  escapeHtml,
  getDailyPotd,
  isTeacherUser,
  normalizeProblemCode,
  POTD_POOL,
  webButton,
} from '../src/lib/telegram-utils';

async function main() {
  // 1. HTML escaping prevents Telegram Markdown/HTML entity errors on underscore handles & special chars
  assert.equal(escapeHtml('__SALAH__'), '__SALAH__');
  assert.equal(escapeHtml('__SKadirov__'), '__SKadirov__');
  assert.equal(
    escapeHtml('<script>"alert" & \'test\''),
    '&lt;script&gt;&quot;alert&quot; &amp; \'test\''
  );

  // 2. Strict teacher authorization (never matches first_name or substring)
  assert.equal(
    isTeacherUser({
      fromId: '999999',
      fromUsername: 'abubakr_fake',
      adminIds: ['111222'],
      teacherHandle: 'AbubakrJ',
    }),
    false,
    'Substring username spoofing must be rejected'
  );
  assert.equal(
    isTeacherUser({
      fromId: '999999',
      fromUsername: '',
      adminIds: ['111222'],
      teacherHandle: 'AbubakrJ',
    }),
    false,
    'Missing username / non-admin ID must be rejected'
  );
  assert.equal(
    isTeacherUser({
      fromId: '111222',
      fromUsername: 'random',
      adminIds: ['111222'],
      teacherHandle: 'AbubakrJ',
    }),
    true,
    'Numeric adminId must be accepted'
  );
  assert.equal(
    isTeacherUser({
      fromId: '555',
      fromUsername: 'abubakrj',
      adminIds: [],
      teacherHandle: 'AbubakrJ',
    }),
    true,
    'Exact case-insensitive teacherHandle must be accepted'
  );

  // 3. POTD pool & daily selector across all targets
  assert.ok(POTD_POOL.length >= 20, `Expected merged POTD pool >= 20, got ${POTD_POOL.length}`);
  for (const target of ['all', '800-1200', '1200-1600', '1600-2000'] as const) {
    const potd = getDailyPotd(target, '2026-11-20');
    assert.ok(potd && potd.contestId > 0 && potd.index && potd.url, `Invalid POTD for ${target}`);
  }

  // 4. Progress & ZPD recommendations (rated + unrated, excludes solved)
  const ratedStudent = {
    stats: { rating: 1350, maxRating: 1410, rank: 'pupil', solvedCount: 45 },
    submissions: [
      {
        contestId: 706,
        index: 'B',
        tags: JSON.stringify(['binary search', 'dp']),
        verdict: 'OK',
        submittedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      },
      {
        contestId: 189,
        index: 'A',
        tags: JSON.stringify(['dp']),
        verdict: 'WRONG_ANSWER',
        submittedAt: new Date(Date.now() - 1 * 86400000).toISOString(),
      },
      {
        contestId: 455,
        index: 'A',
        tags: JSON.stringify(['dp']),
        verdict: 'TIME_LIMIT_EXCEEDED',
        submittedAt: new Date(Date.now() - 1 * 86400000).toISOString(),
      },
    ],
    contestParticipations: [
      { contestId: 1999, contestName: 'CF Round 999', rank: 1200, oldRating: 1280, newRating: 1350 },
    ],
  };

  const progress = buildStudentProgressData(ratedStudent);
  assert.equal(progress.solved7d, 1);
  assert.equal(progress.latestRatingDelta, 70);
  assert.equal(progress.weakTopics[0]?.tag, 'dp');
  assert.notEqual(progress.recommendations.warmup?.key, '706B', 'Must exclude already solved 706B');
  assert.ok(progress.recommendations.warmup && progress.recommendations.target && progress.recommendations.stretch);

  const unratedProgress = buildStudentProgressData({ stats: null, submissions: [], contestParticipations: [] });
  assert.equal(unratedProgress.currentRating, 0);
  assert.ok(unratedProgress.recommendations.target, 'Unrated student should receive target recommendation');

  // 5. WebApp vs URL buttons for private vs group chats
  const privBtn = webButton('Open', 'https://example.com', true);
  assert.ok('web_app' in privBtn && !('url' in privBtn));
  const grpBtn = webButton('Open', 'https://example.com', false);
  assert.ok('url' in grpBtn && !('web_app' in grpBtn));

  // 6. Problem code normalization & progressive hints
  assert.deepEqual(normalizeProblemCode('https://codeforces.com/problemset/problem/1352/C'), {
    key: '1352C',
    contestId: 1352,
    index: 'C',
  });
  assert.deepEqual(normalizeProblemCode('151a'), { key: '151A', contestId: 151, index: 'A' });

  const h1 = await buildProblemHint('1352C', 1);
  assert.equal(h1.problemCode, '1352C');
  assert.equal(h1.hasNext, true);
  const h3 = await buildProblemHint('1352C', 3);
  assert.equal(h3.hasNext, false);

  // 7. Bot commands sanity
  assert.ok(BOT_COMMANDS.some((c) => c.command === 'me'));
  assert.ok(BOT_COMMANDS.some((c) => c.command === 'progress'));
  assert.ok(BOT_COMMANDS.some((c) => c.command === 'hint'));
  assert.ok(BOT_COMMANDS.some((c) => c.command === 'broadcast'));

  console.log('✅ verify-telegram-bot.ts: all assertions passed!');
}

main().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
