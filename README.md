# Codeforces Classroom Hub

An online Codeforces class for a teacher and students: progress, problem sets, questions, contests,
a leaderboard and a Telegram bot.

Live site: https://codeforces-classroom-hub.vercel.app

## Layout

- `apps/web` is the whole app (Next.js 14): pages, API routes and the Telegram webhook.
- `packages/types` holds the shared TypeScript types.
- `supabase/migrations` is the database history.
- `tests/e2e/runner.ts` is the offline test suite.

## Run it locally

Needs Node.js 22 or newer.

```bash
npm install
cp .env.example apps/web/.env.local   # then fill it in
npm run dev                           # http://localhost:3000
```

## Check it

```bash
npm test
npm run build
```

## Publish

Pushing to `master` deploys to Vercel.
