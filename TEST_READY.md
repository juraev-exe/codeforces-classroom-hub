# Test Suite Readiness (`TEST_READY.md`)

## Overview
The Codeforces Classroom Hub includes an offline-deterministic, opaque-box End-to-End (E2E) test runner at [`tests/e2e/runner.ts`](tests/e2e/runner.ts) plus targeted unit and verification suites across the monorepo.

## Quick Start

```powershell
# Run full 5-tier E2E suite (offline-safe, zero external network dependencies)
npm run test:e2e

# Run AI Coach unit tests (Bayesian weakness scoring, ZPD tiers, fallback)
npx tsx apps/web/src/lib/ai-coach/__tests__/ai-coach.test.ts

# Run Telegram security & utility verification
npx tsx apps/web/scripts/verify-telegram-bot.ts

# Run web ESLint & TypeScript checks
npm run lint --workspace=@cf-hub/web
npx tsc -p apps/web/tsconfig.json --noEmit

# Full workspace production build
npm run build
```

## E2E Coverage Matrix (`tests/e2e/runner.ts`)

| Tier | Scope | Coverage |
|---|---|---|
| **Tier 1 — Feature Coverage** | F1–F6 | ESLint config & dead-code cleanup, Apple typography/glass tokens & accessibility media queries, reusable `apple/*` components & 0ms `CommandPalette`, neon `blur-3xl` removal across all 10 views, `GET /api/students/detail` & `/api/students/[id]`, `GET`/`POST /api/ai/coach` & `/api/ai`, Telegram webhook commands (`/start`, `/coach`, `/recommend`, `/progress`, `/potd`, `/hint`, `/leaderboard`), `apps/bot` callback handlers & `bot.catch`, teacher authorization guards & escaping, and alert deduplication. |
| **Tier 2 — Boundary & Corner Cases** | Edge cases | Null/undefined/malformed student objects, unrated baseline (`800`) ZPD interval `[800..1050]`, malformed JSON `400` responses, missing student `404` responses, >500-char prompt clamping, and POTD difficulty band selection. |
| **Tier 3 — Cross-Feature Pairwise** | Integration | Student Detail `aiDiagnostic` parity with `/api/ai/coach`, Bayesian weakness ranking (core-rating failures vs stretch attempts), and solved-problem exclusion across ZPD tiers. |
| **Tier 4 — Real-World Workflows** | End-to-end | Full coach workflow from Classroom Overview -> Student Detail -> Interactive Coach Q&A -> Telegram `/coach` dispatch. |
| **Tier 5 — Adversarial & Stress** | Resilience | 25 concurrent `/api/ai/coach` dispatches, negative rating clamping, and XSS / Markdown entity injection neutralization. |
