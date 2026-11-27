-- Add Telegram & POTD tracking columns to public.students
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS age INTEGER,
  ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT,
  ADD COLUMN IF NOT EXISTS telegram_username TEXT,
  ADD COLUMN IF NOT EXISTS potd_streak INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_potd_date TEXT,
  ADD COLUMN IF NOT EXISTS notify_enabled BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_students_telegram_chat_id
  ON public.students (telegram_chat_id);

-- Durable key-value JSONB store for serverless Telegram bot state
-- (registration sessions, alert/digest dedup, class group IDs, admin IDs, rate limits, cron health, assignments)
-- Never store secret tokens here (tokens stay in environment variables).
CREATE TABLE IF NOT EXISTS public.telegram_state (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.telegram_state ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'telegram_state' AND policyname = 'Allow all access to telegram_state'
  ) THEN
    CREATE POLICY "Allow all access to telegram_state"
      ON public.telegram_state
      FOR ALL
      TO public
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;
