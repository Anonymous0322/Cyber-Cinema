'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DoorOpen, Plus, Radio, Users, LockKeyhole } from 'lucide-react';
import CreateRoomModal from '@/components/CreateRoomModal';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getStartParam, getTelegramIdentity, initTelegramWebApp } from '@/lib/telegram';

interface RoomRow {
  id: string;
  room_code: string;
  title: string;
  host_name: string;
  is_private: boolean;
  password?: string;
  created_at: string;
}

export default function LobbyPage() {
  const router = useRouter();
  const [identity, setIdentity] = useState({ id: '', name: '' });
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  useEffect(() => {
    initTelegramWebApp();
    setIdentity(getTelegramIdentity());
    const startParam = getStartParam();
    if (startParam) router.replace(`/room/${encodeURIComponent(startParam)}`);

    const loadRooms = async () => {
      if (!isSupabaseConfigured || !supabase) {
        const saved = JSON.parse(localStorage.getItem('cyber-cinema-rooms') || '[]') as RoomRow[];
        const cutoff = Date.now() - 15 * 60 * 1000;
        const active = saved.filter((room) => {
          const stale = new Date(room.created_at).getTime() < cutoff;
          return !stale || Boolean((room as RoomRow & { video_url?: string }).video_url);
        });
        localStorage.setItem('cyber-cinema-rooms', JSON.stringify(active));
        setRooms(active.filter((room) => !room.is_private));
        return;
      }
      const { data } = await supabase.from('cinema_rooms').select('*').eq('is_private', false).order('created_at', { ascending: false });
      setRooms(data || []);
    };

    loadRooms();

    const cleanupIdleRooms = () => {
      fetch('/api/rooms/cleanup', { method: 'POST' }).catch(() => undefined);
    };
    cleanupIdleRooms();
    const cleanupTimer = window.setInterval(cleanupIdleRooms, 60_000);

    if (isSupabaseConfigured && supabase) {
      const client = supabase;
      const channel = client.channel('public_rooms').on('postgres_changes', { event: '*', schema: 'public', table: 'cinema_rooms' }, loadRooms).subscribe();
      return () => {
        window.clearInterval(cleanupTimer);
        client.removeChannel(channel);
      };
    }

    return () => window.clearInterval(cleanupTimer);
  }, [router]);

  const createRoom = async ({ title, isPrivate, password }: { title: string; isPrivate: boolean; password: string }) => {
    const code = `UZB-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const room = { room_code: code, title, host_id: identity.id, host_name: identity.name, is_private: isPrivate, password, created_at: new Date().toISOString() };

    if (isSupabaseConfigured && supabase) {
      await supabase.from('cinema_rooms').insert(room);
    } else {
      const saved = JSON.parse(localStorage.getItem('cyber-cinema-rooms') || '[]');
      localStorage.setItem('cyber-cinema-rooms', JSON.stringify([{ ...room, id: crypto.randomUUID() }, ...saved]));
    }

    setCreateOpen(false);
    router.push(`/room/${code}`);
  };

  const joinRoom = (event: React.FormEvent) => {
    event.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (code) router.push(`/room/${encodeURIComponent(code)}`);
  };

  return (
    <main className="app-shell mx-auto min-h-dvh w-full max-w-5xl px-4 py-5 sm:px-6">
      <header className="hud-panel mb-5 flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg border border-cyan-400/30 bg-cyan-400/10"><Radio className="h-5 w-5 text-cyan-400" /></div>
          <div><p className="eyebrow">Live network</p><h1 className="text-lg font-black tracking-tight">CYBER CINEMA</h1></div>
        </div>
        <button onClick={() => setCreateOpen(true)} className="primary-button flex items-center gap-2 px-3 text-xs sm:px-4"><Plus className="h-4 w-4" /><span className="hidden sm:inline">Xona ochish</span></button>
      </header>

      <section className="grid gap-4 md:grid-cols-[1fr_280px]">
        <div>
          <div className="mb-3 flex items-end justify-between"><div><p className="eyebrow">Hozir faol</p><h2 className="mt-1 text-xl font-bold">Ochiq xonalar</h2></div><span className="text-xs text-slate-500">{rooms.length} xona</span></div>
          <div className="grid gap-2">
            {rooms.map((room) => (
              <button key={room.id || room.room_code} onClick={() => router.push(`/room/${room.room_code}`)} className="hud-panel flex items-center gap-3 p-3 text-left transition hover:border-cyan-400/45">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-cyan-400/10 text-cyan-400"><Users className="h-5 w-5" /></div>
                <div className="min-w-0 flex-1"><p className="truncate font-bold">{room.title}</p><p className="mt-1 text-xs text-slate-500">{room.host_name} · {room.room_code}</p></div>
                <DoorOpen className="h-5 w-5 text-slate-500" />
              </button>
            ))}
            {rooms.length === 0 && <div className="hud-panel py-12 text-center"><Radio className="mx-auto mb-3 h-8 w-8 text-cyan-400/50" /><p className="text-sm text-slate-500">Hozircha ochiq xona yo‘q</p></div>}
          </div>
        </div>

        <aside className="hud-panel h-fit p-4">
          <p className="eyebrow">Tez kirish</p>
          <form onSubmit={joinRoom} className="mt-3">
            <label className="field-label">Xona kodi</label>
            <div className="relative"><LockKeyhole className="input-icon" /><input value={joinCode} onChange={(event) => setJoinCode(event.target.value)} className="cyber-input pl-10 uppercase" placeholder="UZB-777" /></div>
            <button type="submit" className="primary-button mt-3 w-full">XONAGA QO‘SHILISH</button>
          </form>
          <p className="mt-4 text-xs text-slate-500">Telegram taklif havolasiga bosganingizda xonaga avtomatik kirilasiz.</p>
        </aside>
      </section>

      <CreateRoomModal open={createOpen} onClose={() => setCreateOpen(false)} onCreate={createRoom} />
    </main>
  );
}
