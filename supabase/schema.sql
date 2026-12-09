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

ALTER PUBLICATION supabase_realtime ADD TABLE cinema_rooms;
