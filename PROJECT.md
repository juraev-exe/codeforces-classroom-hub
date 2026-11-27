# Project: Codeforces Classroom Hub Production Overhaul

## Architecture
- **Monorepo Structure**:
  - `apps/web`: Next.js 14 App Router full-stack web application (`port: 3000`), React 18, Tailwind CSS, Framer Motion, Recharts. Host for web dashboard and serverless API endpoints (`/api/*`), including the production Telegram webhook (`/api/telegram/webhook`).
  - `apps/bot`: Standalone Telegraf 4.16 long-polling daemon process (`bot.ts`) with `node-cron` scheduled reminders.
  - `apps/api`: Express 4 Node.js backend (`port: 4000`) with Prisma ORM, FIFO rate-limited Codeforces API client (600ms queue, SHA-512 auth), and background sync.
  - `packages/types`: Shared TypeScript interface definitions (`Student`, `Classroom`, `Submission`, `Contest`, etc.).
  - `packages/database`: Prisma schema (SQLite & PostgreSQL) and seed scripts.
  - `supabase`: PostgreSQL migrations (`public.students` table with JSONB columns).
- **Data Plane**:
  - Primary production data plane runs through `serverStore` (`apps/web/src/lib/server-store.ts`) with dual persistence: local JSON store (`classroom_data.json`) mirrored bidirectionally to Supabase cloud PostgreSQL.
- **AI Coach Engine**:
  - Embedded analytic service computing performance momentum, Bayesian difficulty-adjusted topic weaknesses, and 3-tier Zone of Proximal Development (ZPD: Warmup, Target, Stretch) problem recommendations backed by `apps/web/src/data/solved_problems.json`.

---

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | ESLint Config Initialization | Create `.eslintrc.json` in `apps/web` so `npm run lint` passes non-interactively | M1 | Web/Bot Survey |
| 2 | Apple Typography Hierarchy | Integrate SF Pro / system font tokens, optical negative tracking for display headers, and `tabular-nums` for numeric telemetry | M1 | Web Survey |
| 3 | Translucent Glass & Depth Tokens | Replace aggressive neon blur orbs with Apple translucent materials, hairline top highlights, and subtle multi-tier shadows | M1 | Web Survey |
| 4 | Reusable Apple Component Library | Build `AppleGlassCard`, `AppleSegmentedControl`, `AppleMetricTile`, `AppleTable`, and `AppleModalSheet` under `apps/web/src/components/apple/` | M1 | Web Survey |
| 5 | Fluid Spring Motion & Layout Transitions | Introduce critically damped Framer Motion spring physics, gliding tab indicator pills, and layout-preserving table filtering | M1 | Web Survey |
| 6 | Dashboard Views Overhaul | Redesign Classroom Cockpit, Student Roster, Contest Tracker, Leaderboard, Assignments, and Settings to adhere to Apple design principles | M1 | Web Survey |
| 7 | Student Detail Route Fix | Update `serverStore` and `/api/students/detail` to provide `ratingHistory`, `tagDistribution`, and `difficultyDistribution`, resolving runtime `TypeError` | M2 | Backend Survey |
| 8 | Performance Trend Analysis | Calculate rating momentum ($\Delta R / \Delta t$), 7/14/30-day solve velocity, and error mode clustering (TLE vs WA) | M2 | Backend Survey |
| 9 | Difficulty-Adjusted Weakness Engine | Implement Bayesian weakness formula adjusting for problem rating vs student rating; resolve `analytics.topicAccuracy` empty array bug | M2 | Backend Survey |
| 10 | 3-Tier ZPD Recommendation Engine | Generate Warmup ($[R-200, R-100]$), Target ($[R-50, R+100]$), and Stretch ($[R+100, R+250]$) practice recommendations backed by `solved_problems.json` | M2 | Backend Survey |
| 11 | AI Coach DTOs and API Endpoints | Define shared diagnostic types in `@cf-hub/types`; build `/api/ai/coach` and update `/api/ai` route | M2 | Backend Survey |
| 12 | Web & Telegram Coach Experience | Add interactive AI Coach card on `/students/[id]`, polish `/analytics` console, and support conversational Telegram bot coach commands | M2 | Backend Survey |
| 13 | Defensive AI Handling & Fallback | Handle empty rosters, missing student data, unrated students (default baseline 800), and deterministic markdown fallback when LLM keys absent | M2 | Backend Survey |
| 14 | Telegraf Callback Query Handlers | Implement `bot.action` handlers for `cb_leaderboard`, `cb_next`, `cb_students` in `apps/bot/src/bot.ts`, eliminating infinite loading spinners | M3 | Bot Survey |
| 15 | Global Exception Catching | Add `bot.catch()` in Telegraf daemon and robust error boundaries in webhook to eliminate uncaught process crashes | M3 | Bot Survey |
| 16 | Telegram Auth Hardening | Remove `includes('abubakr')` first-name vulnerability; restrict teacher permissions strictly to explicit admin Telegram IDs / usernames | M3 | Bot Survey |
| 17 | Student Deletion Authorization Guard | Add strict `isTeacher` authorization check to `/delete` and `/remove` commands before executing `serverStore.deleteStudent` | M3 | Bot Survey |
| 18 | Markdown Entity Escaping | Implement robust Markdown entity escaper for handles and problem titles containing `_`, `*`, `[`, `]`, `\`, `` ` `` | M3 | Bot Survey |
| 19 | Notification Deduplication | Cache sent contest alert notification IDs in `bot.ts` to prevent duplicate alert spamming across the 20-35m window | M3 | Bot Survey |
| 20 | Dead Code Cleanup & Consistency | Remove unused `Navbar.tsx` and misspelled `dorpdown-navigation.tsx`; implement missing `/progress` bot command | M3 | Bot Survey |
| 21 | E2E Test Suite (Tiers 1-4) | Build comprehensive opaque-box test runner validating all features, APIs, schemas, and bot endpoints with zero network crashes | M4 | System Survey |
| 22 | Adversarial Hardening (Tier 5) | Adversarial coverage verification and stress testing via challenger agents | M4 | System Survey |

---

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Apple-style Web Dashboard Redesign | Features 1, 2, 3, 4, 5, 6: ESLint config, Apple typography, translucent glass tokens, reusable Apple components, spring motion, primary view redesigns | none | IN_PROGRESS (sub-orch: 171481ee-8c53-44f6-afc0-8fb83b159bad) |
| M2 | AI Coach Agent Engine & Integration | Features 7, 8, 9, 10, 11, 12, 13: Student detail fix, performance trends, difficulty weakness engine, 3-tier ZPD recommendations, schemas, fallback logic | none (can link to M1) | PLANNED |
| M3 | System Audit & Telegram Bot Hardening | Features 14, 15, 16, 17, 18, 19, 20: Callback query handlers, exception safety, auth bypass fix, delete command guard, Markdown escaper, dead code cleanup | none | PLANNED |
| M4 | E2E Test Suite & Adversarial Hardening | Features 21, 22: Opaque-box test suite (Tiers 1-4) published via `TEST_READY.md`, followed by 100% pass and Tier 5 adversarial stress testing | M1, M2, M3 | IN_PROGRESS (test-orch: 83955c32-9762-4e9c-90ee-f23d723416c3) |

---

## Interface Contracts

### AI Coach ↔ Web & Bot (`@cf-hub/types`)
```typescript
export interface AICoachProblemRecommendation {
  problemId: string;
  contestId?: number;
  index: string;
  name: string;
  rating: number;
  tags: string[];
  url: string;
  difficultyTier: 'warmup' | 'target' | 'stretch';
  reason: string;
}

export interface AICoachWeaknessAnalysis {
  topic: string;
  successRate: number;
  totalAttempts: number;
  solvedCount: number;
  failedCount: number;
  severity: 'critical' | 'moderate' | 'minor';
}

export interface AICoachStudentDiagnostic {
  studentId: string;
  handle: string;
  name: string;
  currentRating: number;
  performanceTrend: 'improving' | 'stable' | 'declining' | 'unrated_active' | 'inactive';
  accuracyRate: number;
  weaknesses: AICoachWeaknessAnalysis[];
  strengths: string[];
  recommendations: AICoachProblemRecommendation[];
  coachingFeedback: string;
  generatedAt: string;
}
```

### Student Detail Contract (`apps/web/src/lib/server-store.ts`)
```typescript
export interface StudentDetailResponse {
  student: StudentData;
  stats: StudentStats;
  ratingHistory: Array<{ date: string; rating: number; contestName: string; change: number }>;
  tagDistribution: Record<string, { solved: number; failed: number }>;
  difficultyDistribution: Record<string, number>;
  recentSubmissions: SubmissionData[];
  aiDiagnostic?: AICoachStudentDiagnostic;
}
```

### Telegram Bot Safety Contract (`apps/bot` & `apps/web/api/telegram`)
- All callback queries (`cb_*`) MUST answer the query within 3 seconds using `answerCbQuery()` or `answerCallbackQuery` to prevent client hangs.
- All dynamic Markdown interpolations MUST run through `escapeMarkdown(text)`:
  `text.replace(/([_*\[\]()~`>#+=|{}.!\\-])/g, '\\$1')`.
- Destructive commands (`/delete`, `/remove`, `/reset`) MUST enforce strict teacher role verification:
  `if (!isTeacher(ctx.from.id, ctx.from.username)) throw new UnauthorizedError(...)`.

---

## Code Layout
- `apps/web/src/components/apple/`:
  - `AppleGlassCard.tsx`: Reusable translucent card container with hairline highlights.
  - `AppleSegmentedControl.tsx`: Physics-based sliding tab control with Framer Motion `layoutId`.
  - `AppleMetricTile.tsx`: Compact metric indicator with tabular numerals and trend badge.
  - `AppleTable.tsx`: Grouped list and data table with sticky translucent headers.
  - `AppleModalSheet.tsx`: Fluid interruptible spring sheet and modal dialog.
- `apps/web/src/lib/ai-coach/`:
  - `ai-coach.service.ts`: Diagnostic engine, Bayesian weakness scoring, ZPD recommendation logic.
  - `ai-coach.types.ts`: Local schemas re-exported from `@cf-hub/types`.
  - `__tests__/ai-coach.test.ts`: Programmatic unit and schema validation test suite.
- `apps/bot/src/`:
  - `bot.ts`: Hardened Telegraf long-polling daemon with `bot.catch`, callback query handlers, and rate-limit safeguards.
  - `utils/markdown.ts`: Escaping and formatting utilities.
- `tests/e2e/`:
  - Opaque-box E2E test suite covering web views, APIs, AI coach schemas, and bot resilience.
