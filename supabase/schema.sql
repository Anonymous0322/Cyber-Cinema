CREATE TABLE IF NOT EXISTS cinema_rooms (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  room_code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  host_id TEXT NOT NULL,
  host_name TEXT NOT NULL,
  is_private BOOLEAN DEFAULT false,
  password TEXT,
  video_url TEXT,
  video_title TEXT,
  poster_url TEXT,
  is_playing BOOLEAN DEFAULT false,
  current_time_sec FLOAT DEFAULT 0,
  allow_guests_control BOOLEAN DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cinema_rooms_code ON cinema_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_cinema_rooms_public ON cinema_rooms(is_private, created_at DESC);

ALTER TABLE cinema_rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Cinema rooms are readable" ON cinema_rooms;
CREATE POLICY "Cinema rooms are readable"
ON cinema_rooms FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Cinema rooms are insertable" ON cinema_rooms;
CREATE POLICY "Cinema rooms are insertable"
ON cinema_rooms FOR INSERT
WITH CHECK (true);

DROP POLICY IF EXISTS "Cinema rooms are updatable" ON cinema_rooms;
CREATE POLICY "Cinema rooms are updatable"
ON cinema_rooms FOR UPDATE
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Cinema rooms are deletable" ON cinema_rooms;
CREATE POLICY "Cinema rooms are deletable"
ON cinema_rooms FOR DELETE
USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON cinema_rooms TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON cinema_rooms TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_idle_cinema_rooms()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.cinema_rooms
  WHERE COALESCE(NULLIF(BTRIM(video_url), ''), '') = ''
    AND updated_at < now() - interval '15 minutes';

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_idle_cinema_rooms() TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'cinema_rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE cinema_rooms;
  END IF;
END $$;

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'delete_idle_cinema_rooms'
  ) THEN
    PERFORM cron.schedule(
      'delete_idle_cinema_rooms',
      '*/15 * * * *',
      'SELECT public.delete_idle_cinema_rooms();'
    );
  END IF;
END $$;
