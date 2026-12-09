import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET() {
  return runCleanup();
}

export async function POST() {
  return runCleanup();
}

async function runCleanup() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return NextResponse.json({ deleted: 0, message: 'Supabase sozlanmagan' });
  }

  const supabase = createClient(url, key);
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from('cinema_rooms')
    .delete()
    .lt('updated_at', cutoff)
    .or('video_url.is.null,video_url.eq.')
    .select('room_code');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: data?.length || 0 });
}
