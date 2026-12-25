import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { serverStore } from '@/lib/server-store';
import { diagnoseClassroom } from '@/lib/ai-coach/ai-coach.service';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const authError = requireAuth(req);
  if (authError) return authError;

  try {
    await serverStore.syncFromSupabase().catch(() => {});
    const body = await req.json().catch(() => ({}));
    const rawQuestion = typeof body?.question === 'string' ? body.question.trim() : '';
    const question = rawQuestion.slice(0, 500);

    const analytics = serverStore.getAnalytics();
    const students = serverStore.getStudents();
    const activeStudents = students.filter((s) => s.active);

    const sortedBySolved = [...activeStudents].sort(
      (a, b) => (b.stats?.solvedCount || 0) - (a.stats?.solvedCount || 0)
    );
    const sortedByRating = [...activeStudents].sort(
      (a, b) => (b.stats?.rating || 0) - (a.stats?.rating || 0)
    );

    const topSolvers = sortedBySolved.slice(0, 3).map((s) => ({
      name: s.name,
      handle: s.codeforcesHandle,
      solved: s.stats?.solvedCount || 0,
      rating: s.stats?.rating || 0,
    }));

    const topRated = sortedByRating.slice(0, 3).map((s) => ({
      name: s.name,
      handle: s.codeforcesHandle,
      rating: s.stats?.rating || 0,
      rank: s.stats?.rank || 'unrated',
    }));

    const topics = (analytics.topicStrengths || []).map((t: any) => ({
      topic: t.topic,
      attempted: t.totalAttempts || 0,
      accuracy: t.successRate || 0,
    }));
    const topicWeaknesses = [...topics]
      .filter((t: any) => t.attempted >= 2)
      .sort((a: any, b: any) => a.accuracy - b.accuracy)
      .slice(0, 3);

    const topicStrengths = [...topics]
      .filter((t: any) => t.attempted >= 2)
      .sort((a: any, b: any) => b.accuracy - a.accuracy)
      .slice(0, 3);

    let upcomingContestName = 'Codeforces Round';
    let hoursToContest = 'Upcoming';
    try {
      const upcoming = await serverStore.getUpcomingContests();
      if (upcoming.length > 0) {
        upcomingContestName = upcoming[0].name;
        hoursToContest = `${Math.max(0, Math.floor(upcoming[0].relativeTimeSeconds / -3600))}h`;
      }
    } catch {}

    const { classroomOverview } = await diagnoseClassroom(
      students,
      analytics,
      question || undefined,
      false
    );

    const promptContext = `
Classroom: Algorithms & Competitive Programming 2026
Lead Coach: Abubakr Juraev
Enrolled Students: ${students.length} (${activeStudents.length} active)
Average Rating: ${analytics.averageRating}
Median Rating: ${analytics.medianRating}
Highest Rating: ${analytics.highestRating}
Total Solved: ${analytics.totalSolvedProblems}
Top Rated: ${topRated.map((t) => `${t.name} (@${t.handle}): ${t.rating}`).join(', ')}
Top Solvers: ${topSolvers.map((t) => `${t.name} (@${t.handle}): ${t.solved} solved`).join(', ')}
Weak Topics (High Failure Rate): ${topicWeaknesses.map((t: any) => `${t.topic} (${t.accuracy}% accuracy)`).join(', ') || 'Dynamic Programming, Graph Theory'}
Strong Topics: ${topicStrengths.map((t: any) => `${t.topic} (${t.accuracy}% accuracy)`).join(', ') || 'Greedy, Implementation, Math'}
Next Contest: ${upcomingContestName} (in ~${hoursToContest})
`;

    const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    const openAiKey = process.env.OPENAI_API_KEY;

    let aiAdvice = '';
    let provider: 'gemini' | 'openai' | 'deterministic' = 'deterministic';

    if (geminiKey) {
      try {
        const userPrompt = question
          ? `Coach Question: "${question}"\nBased on the classroom telemetry data above, provide a concise, expert answer.`
          : `Provide an executive 4-bullet AI Coach Diagnosis for Coach Abubakr on student progress, weak spots to train before ${upcomingContestName}, and 1 tactical intervention.`;

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `You are an elite Competitive Programming Coach Assistant for Coach Abubakr Juraev.\nContext:\n${promptContext}\n\nTask: ${userPrompt}\nKeep output punchy, motivational, with clear markdown formatting.`,
                    },
                  ],
                },
              ],
            }),
          }
        );
        if (res.ok) {
          const data = await res.json();
          aiAdvice = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (aiAdvice) provider = 'gemini';
        }
      } catch {}
    }

    if (!aiAdvice && openAiKey) {
      try {
        const userPrompt = question
          ? `Coach Question: "${question}"`
          : `Provide an executive AI Coach Diagnosis for Coach Abubakr on student progress, weak spots to drill, and next contest prep.`;

        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openAiKey}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
              {
                role: 'system',
                content: `You are an elite Competitive Programming Coach Assistant.\nContext:\n${promptContext}`,
              },
              { role: 'user', content: userPrompt },
            ],
            max_tokens: 600,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          aiAdvice = data.choices?.[0]?.message?.content || '';
          if (aiAdvice) provider = 'openai';
        }
      } catch {}
    }

    if (!aiAdvice) {
      const topSolverName = topSolvers[0]?.name || 'Top Solvers';
      const weakTopicStr =
        classroomOverview.topClassWeaknesses.length > 0
          ? classroomOverview.topClassWeaknesses
              .slice(0, 3)
              .map((w) => `**${w.topic}** (${w.affectedStudents} student(s) affected)`)
              .join(', ')
          : topicWeaknesses.length > 0
          ? topicWeaknesses.map((t: any) => `**${t.topic}** (${t.accuracy}% solve rate)`).join(', ')
          : '**Dynamic Programming** and **Graph Traversal (BFS/DFS)**';

      const strongTopicStr =
        topicStrengths.length > 0
          ? topicStrengths.map((t: any) => `**${t.topic}** (${t.accuracy}% solve rate)`).join(', ')
          : '**Greedy Algorithms** and **Implementation**';

      const recDrillStr = classroomOverview.recommendedProblems
        .slice(0, 3)
        .map((r) => `${r.problemId} (${r.difficultyTier}: ${r.rating})`)
        .join(', ');

      if (question) {
        aiAdvice =
          `💡 **AI Coach Analysis for Question:** "${question}"\n\n` +
          `• **Classroom Health:** The cohort currently maintains an average rating of **${analytics.averageRating}** with **${analytics.totalSolvedProblems} problems** solved (${classroomOverview.improvingCount} improving, ${classroomOverview.decliningCount} recovering).\n` +
          `• **Focus Area:** Submissions show high confidence in ${strongTopicStr}, while encountering Bayesian difficulty-adjusted bottlenecks on ${weakTopicStr}.\n` +
          `• **Target Milestone:** For the upcoming **${upcomingContestName}** (~${hoursToContest}), assign ZPD drills: **${recDrillStr || '706B, 189A, 455A'}**.\n` +
          `• **Recommended Action:** Schedule a 45-minute live problem walk-through on Div 2 Problem B/C patterns.`;
      } else {
        aiAdvice =
          `🚀 **Executive AI Coach Diagnosis & Tactical Briefing**\n\n` +
          `• 🌟 **Cohort Momentum:** Classroom average rating stands at **${analytics.averageRating}** (Floor: ${analytics.lowestRating}, Peak: ${analytics.highestRating}). Pace setter **${topSolverName}** leads with ${topSolvers[0]?.solved || 0} solved problems.\n\n` +
          `• 🎯 **Algorithmic Mastery:** Strongest retention observed in ${strongTopicStr}. Students consistently pass initial test cases in these categories.\n\n` +
          `• ⚠️ **Primary Blindspot:** High error/TLE rates cluster around ${weakTopicStr}. Many submissions struggle with time complexity optimizations and state transitions.\n\n` +
          `• ⏳ **Contest Drill Plan:** With **${upcomingContestName}** starting in ~**${hoursToContest}**, assign ZPD practice problems **${recDrillStr || '900–1300 range'}** focused on edge cases and large input constraints.`;
      }
    }

    const metrics = {
      avgRating: analytics.averageRating,
      medianRating: analytics.medianRating,
      highestRating: analytics.highestRating,
      totalSolved: analytics.totalSolvedProblems,
      activeStudents: activeStudents.length,
    };

    return NextResponse.json({
      success: true,
      analysis: aiAdvice,
      advice: aiAdvice,
      provider,
      metrics,
      stats: {
        avgRating: analytics.averageRating,
        totalSolved: analytics.totalSolvedProblems,
        activeStudents: activeStudents.length,
      },
      topSolvers,
      topRated,
      topicWeaknesses,
      upcomingContestName,
      hoursToContest,
      classroomDiagnostics: classroomOverview,
      recommendedProblems: classroomOverview.recommendedProblems,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Internal error' },
      { status: 500 }
    );
  }
}
