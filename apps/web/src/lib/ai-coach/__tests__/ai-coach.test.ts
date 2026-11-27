import assert from 'node:assert/strict';
import {
  COACH_PROBLEM_POOL,
  diagnoseClassroom,
  diagnoseStudent,
  diagnoseStudentSync,
} from '../ai-coach.service';
import { serverStore } from '../../server-store';
import { escapeMarkdown, escapeHtml } from '../../../../../bot/src/utils/markdown';

async function main() {
  // 1. Null / undefined / malformed student data -> never throws, baseline 800, valid schema
  for (const malformed of [
    null,
    undefined,
    {},
    { stats: { rating: NaN, solvedCount: 'bad' }, submissions: [null, { tags: '{broken_json', rating: NaN }] },
  ]) {
    const diag = diagnoseStudentSync(malformed);
    assert.ok(diag, 'Diagnostic must be returned for malformed input');
    assert.equal(diag.currentRating, 0);
    assert.equal(diag.performanceTrend, malformed && (malformed as any).submissions ? 'unrated_active' : 'inactive');
    assert.ok(Array.isArray(diag.weaknesses));
    assert.ok(Array.isArray(diag.strengths));
    assert.ok(Array.isArray(diag.recommendations));
    assert.ok(diag.recommendations.length >= 3, 'Should provide warmup/target/stretch recommendations');
    assert.ok(typeof diag.coachingFeedback === 'string' && diag.coachingFeedback.length > 20);
  }

  // 2. Unrated active student -> 'unrated_active', Warmup/Target/Stretch in [800..1050]
  const unratedActive = {
    id: 'st-unrated-1',
    name: 'Azizbek Karimov',
    codeforcesHandle: 'aziz_coder',
    stats: { rating: 0, rank: 'unrated', solvedCount: 3, contestCount: 0 },
    submissions: [
      {
        contestId: 467,
        index: 'A',
        rating: 800,
        tags: ['implementation'],
        verdict: 'OK',
        submittedAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
      },
      {
        contestId: 580,
        index: 'A',
        rating: 900,
        tags: ['dp'],
        verdict: 'WRONG_ANSWER',
        submittedAt: new Date(Date.now() - 1 * 86400 * 1000).toISOString(),
      },
    ],
    contestParticipations: [],
  };

  const unratedDiag = diagnoseStudentSync(unratedActive);
  assert.equal(unratedDiag.performanceTrend, 'unrated_active');
  assert.ok(unratedDiag.recommendations.length >= 3);
  for (const rec of unratedDiag.recommendations) {
    assert.ok(
      rec.rating >= 800 && rec.rating <= 1050,
      `Unrated ZPD recommendation ${rec.problemId} (${rec.difficultyTier}: ${rec.rating}) must be in [800..1050]`
    );
    assert.notEqual(rec.problemId, '467A', 'Already solved 467A must be excluded');
  }

  // 3. Rated student (1400) with repeated DP failures at 1300-1400 vs stretch failure at 1900 -> DP ranked #1 critical weakness above stretch tag
  const rated1400 = {
    id: 'st-rated-1400',
    name: 'Dilshod Rakhimov',
    codeforcesHandle: 'dilshod_cp',
    stats: { rating: 1400, maxRating: 1420, rank: 'specialist', solvedCount: 80, contestCount: 6 },
    submissions: [
      // Repeated DP failures at 1300-1400 (at or below student's rating)
      { contestId: 189, index: 'A', rating: 1300, tags: JSON.stringify(['dp']), verdict: 'WRONG_ANSWER', submittedAt: new Date().toISOString() },
      { contestId: 189, index: 'A', rating: 1300, tags: JSON.stringify(['dp']), verdict: 'WRONG_ANSWER', submittedAt: new Date().toISOString() },
      { contestId: 698, index: 'A', rating: 1400, tags: JSON.stringify(['dp']), verdict: 'WRONG_ANSWER', submittedAt: new Date().toISOString() },
      { contestId: 698, index: 'A', rating: 1400, tags: JSON.stringify(['dp']), verdict: 'TIME_LIMIT_EXCEEDED', submittedAt: new Date().toISOString() },
      // Stretch failure at 1900 (> 1400 + 300 = 1700 -> weight 0.25)
      { contestId: 1324, index: 'F', rating: 1900, tags: JSON.stringify(['trees']), verdict: 'WRONG_ANSWER', submittedAt: new Date().toISOString() },
      { contestId: 1324, index: 'F', rating: 1900, tags: JSON.stringify(['trees']), verdict: 'WRONG_ANSWER', submittedAt: new Date().toISOString() },
      // Strong greedy solves
      { contestId: 479, index: 'C', rating: 1400, tags: JSON.stringify(['greedy']), verdict: 'OK', submittedAt: new Date().toISOString() },
      { contestId: 1365, index: 'C', rating: 1400, tags: JSON.stringify(['greedy']), verdict: 'OK', submittedAt: new Date().toISOString() },
    ],
    contestParticipations: [
      { contestId: 1900, contestName: 'Round 900', rank: 900, oldRating: 1390, newRating: 1400 },
    ],
  };

  const diag1400 = diagnoseStudentSync(rated1400);
  assert.equal(diag1400.weaknesses[0]?.topic, 'dp', 'DP must rank #1 weak topic above stretch failures');
  assert.equal(diag1400.weaknesses[0]?.severity, 'critical', 'Repeated same-level DP failures must be critical');
  const treesWeakness = diag1400.weaknesses.find((w) => w.topic === 'trees');
  assert.ok(
    treesWeakness && (diag1400.weaknesses[0].weaknessScore ?? 0) > (treesWeakness.weaknessScore ?? 0),
    'DP weaknessScore must strictly exceed stretch trees weaknessScore'
  );
  assert.ok(diag1400.strengths.includes('greedy'), 'Greedy should be detected as a strength');

  // 4 & 5. Solved problems strictly excluded & ZPD rating constraints strictly respected across tiers
  const solvedIds = new Set(['479C', '1365C']);
  const tiersSeen = new Set<string>();
  for (const rec of diag1400.recommendations) {
    assert.ok(!solvedIds.has(rec.problemId), `Solved problem ${rec.problemId} must be excluded`);
    tiersSeen.add(rec.difficultyTier);
    if (rec.difficultyTier === 'warmup') {
      assert.ok(rec.rating >= 1200 && rec.rating <= 1300, `1400 Warmup ${rec.rating} must be in [1200..1300]`);
    } else if (rec.difficultyTier === 'target') {
      assert.ok(rec.rating >= 1350 && rec.rating <= 1500, `1400 Target ${rec.rating} must be in [1350..1500]`);
    } else if (rec.difficultyTier === 'stretch') {
      assert.ok(rec.rating >= 1500 && rec.rating <= 1650, `1400 Stretch ${rec.rating} must be in [1500..1650]`);
    }
  }
  assert.deepEqual(
    Array.from(tiersSeen).sort(),
    ['stretch', 'target', 'warmup'],
    'All three ZPD tiers must be populated'
  );

  // 6. TLE error mode clustering detected
  const tleStudent = {
    id: 'st-tle',
    name: 'TLE Tester',
    codeforcesHandle: 'tle_coder',
    stats: { rating: 1200, solvedCount: 10, contestCount: 2 },
    submissions: [
      { contestId: 706, index: 'B', rating: 1100, tags: ['binary search'], verdict: 'TIME_LIMIT_EXCEEDED', submittedAt: new Date().toISOString() },
      { contestId: 492, index: 'B', rating: 1200, tags: ['binary search'], verdict: 'TIME_LIMIT_EXCEEDED', submittedAt: new Date().toISOString() },
      { contestId: 279, index: 'B', rating: 1400, tags: ['two pointers'], verdict: 'TIME_LIMIT_EXCEEDED', submittedAt: new Date().toISOString() },
      { contestId: 158, index: 'B', rating: 1100, tags: ['greedy'], verdict: 'OK', submittedAt: new Date().toISOString() },
    ],
  };
  const tleDiag = diagnoseStudentSync(tleStudent);
  assert.equal(tleDiag.momentum?.primaryErrorMode, 'tle_heavy');
  assert.ok((tleDiag.momentum?.tleRate ?? 0) > 25);

  // 7. Improving vs declining momentum trends
  const improvingStudent = {
    id: 'st-imp',
    name: 'Rising Coder',
    codeforcesHandle: 'rising_star',
    stats: { rating: 1520, solvedCount: 120, contestCount: 4 },
    submissions: [
      { contestId: 455, index: 'A', rating: 1500, tags: ['dp'], verdict: 'OK', submittedAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString() },
      { contestId: 580, index: 'C', rating: 1500, tags: ['trees'], verdict: 'OK', submittedAt: new Date(Date.now() - 3 * 86400 * 1000).toISOString() },
    ],
    contestParticipations: [
      { contestId: 1, oldRating: 1400, newRating: 1440 },
      { contestId: 2, oldRating: 1440, newRating: 1485 },
      { contestId: 3, oldRating: 1485, newRating: 1520 },
    ],
  };
  const impDiag = await diagnoseStudent(improvingStudent, { useLLM: false });
  assert.equal(impDiag.performanceTrend, 'improving');
  assert.equal(impDiag.momentum?.ratingDeltaLast5, 120);
  assert.ok((impDiag.momentum?.ratingSlopePerContest ?? 0) > 30);

  const decliningStudent = {
    id: 'st-dec',
    name: 'Slumping Coder',
    codeforcesHandle: 'slump_coder',
    stats: { rating: 1210, solvedCount: 40, contestCount: 3 },
    submissions: [],
    contestParticipations: [
      { contestId: 1, oldRating: 1300, newRating: 1260 },
      { contestId: 2, oldRating: 1260, newRating: 1210 },
    ],
  };
  const decDiag = diagnoseStudentSync(decliningStudent);
  assert.equal(decDiag.performanceTrend, 'declining');
  assert.equal(decDiag.momentum?.ratingDeltaLast5, -90);

  // Classroom diagnostic sanity check
  const classroomRes = await diagnoseClassroom([improvingStudent, decliningStudent, unratedActive], { averageRating: 1365 }, undefined, false);
  assert.equal(classroomRes.classroomOverview.activeStudents, 3);
  assert.equal(classroomRes.classroomOverview.improvingCount, 1);
  assert.equal(classroomRes.classroomOverview.decliningCount, 1);
  assert.ok(COACH_PROBLEM_POOL.length >= 40);

  // 8. StudentDetailResponse transformation & legacy spread parity + bot markdown escaping
  const firstStudent = serverStore.getStudents()[0];
  if (firstStudent) {
    const detail = serverStore.getStudentDetail(firstStudent.id);
    assert.ok(detail, 'getStudentDetail must return populated detail object');
    assert.equal(detail.student.id, firstStudent.id);
    assert.equal(detail.codeforcesHandle, firstStudent.codeforcesHandle, 'Legacy top-level spread must exist');
    assert.ok(Array.isArray(detail.ratingHistory));
    assert.ok(Array.isArray(detail.recentSubmissions));
    assert.ok(Array.isArray(detail.tagDistribution));
    assert.equal(detail.difficultyDistribution.length, 6);
    assert.ok(detail.aiDiagnostic && detail.aiDiagnostic.handle === firstStudent.codeforcesHandle);
  }
  assert.equal(escapeMarkdown('__SALAH__'), '\\_\\_SALAH\\_\\_');
  assert.equal(escapeHtml('<b>"x" & y</b>'), '&lt;b&gt;&quot;x&quot; &amp; y&lt;/b&gt;');

  console.log('✅ ai-coach.test.ts: all 8 test suites passed!');
}

main().catch((err) => {
  console.error('❌ ai-coach.test.ts failed:', err);
  process.exit(1);
});
