'use client';

import { use, useEffect, useState } from 'react';
import WatchRoom from '@/components/WatchRoom';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getTelegramIdentity, initTelegramWebApp } from '@/lib/telegram';

interface RoomData {
  room_code: string;
  title: string;
  host_id: string;
  host_name: string;
  is_private: boolean;
  password?: string;
  video_url?: string;
}

export default function RoomClient({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const roomCode = code.toUpperCase();
  const [identity, setIdentity] = useState({ id: '', name: '' });
  const [room, setRoom] = useState<RoomData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    initTelegramWebApp();
    const user = getTelegramIdentity();
    setIdentity(user);

    const loadRoom = async () => {
      let found: RoomData | null = null;

      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase.from('cinema_rooms').select('*').eq('room_code', roomCode).maybeSingle();
        found = data;
      } else {
        const saved = JSON.parse(localStorage.getItem('cyber-cinema-rooms') || '[]') as RoomData[];
        found = saved.find((item) => item.room_code === roomCode) || null;
      }

      if (found?.is_private && found.password) {
        const entered = window.prompt('Yopiq xona uchun parolni kiriting:');
        if (entered !== found.password) {
          setLoading(false);
          return;
        }
      }

      setRoom(found || { room_code: roomCode, title: 'Cyber Kinozali', host_id: user.id, host_name: user.name, is_private: false, video_url: '' });
      setLoading(false);

      if (!found) {
        if (isSupabaseConfigured && supabase) {
          await supabase.from('cinema_rooms').insert({ room_code: roomCode, title: 'Cyber Kinozali', host_id: user.id, host_name: user.name, is_private: false });
        } else {
          const saved = JSON.parse(localStorage.getItem('cyber-cinema-rooms') || '[]');
          localStorage.setItem('cyber-cinema-rooms', JSON.stringify([{ room_code: roomCode, title: 'Cyber Kinozali', host_id: user.id, host_name: user.name, is_private: false, id: crypto.randomUUID() }, ...saved]));
        }
      }
    };

    loadRoom();

    let wakeLock: WakeLockSentinel | null = null;
    const requestWakeLock = async () => {
      try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* ekran qulfi brauzer tomonidan cheklanishi mumkin */ }
    };
    requestWakeLock();

    return () => { wakeLock?.release(); };
  }, [roomCode]);

  if (loading) {
    return <main className="app-shell grid min-h-dvh place-items-center"><div className="text-center"><div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-cyan-400 border-r-transparent" /><p className="eyebrow">Xona ulanmoqda</p></div></main>;
  }

  return <WatchRoom roomCode={roomCode} userId={identity.id} userName={identity.name} hostId={room?.host_id || ''} initialVideoUrl={room?.video_url || ''} />;
}
