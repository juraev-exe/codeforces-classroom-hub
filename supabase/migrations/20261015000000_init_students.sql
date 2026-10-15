-- Migration: Initialize students table with RLS
-- Project: codeforces-classroom-hub (dplomuzilxqhhjeyjxix)

CREATE TABLE IF NOT EXISTS public.students (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    codeforces_handle TEXT NOT NULL UNIQUE,
    class_id TEXT,
    class_name TEXT,
    "group" TEXT,
    active BOOLEAN DEFAULT true,
    stats JSONB,
    submissions JSONB,
    contest_participations JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

-- Allow public access for web dashboard queries
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'students' AND policyname = 'Allow all access to students'
    ) THEN
        CREATE POLICY "Allow all access to students" 
        ON public.students 
        FOR ALL 
        TO public 
        USING (true) 
        WITH CHECK (true);
    END IF;
END $$;
