-- Only the web server (secret key, role service_role) may use the classroom tables.
-- Deploy the web app with SUPABASE_SECRET_KEY first: older versions use the public key and stop working here.
-- This Supabase project is shared with another app, so nothing except these two tables is changed.
-- Safe to run more than once.
BEGIN;

DROP POLICY IF EXISTS "Allow all access to students" ON public.students;
DROP POLICY IF EXISTS "Allow all access to telegram_state" ON public.telegram_state;

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_state ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.students, public.telegram_state FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.students, public.telegram_state TO service_role;

COMMIT;
