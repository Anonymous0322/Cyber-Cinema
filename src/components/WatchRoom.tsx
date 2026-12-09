'use client';

import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { ChevronDown, Expand, LogOut, Link as LinkIcon, Mic, MicOff, Minimize, Play, Search, Send, Share2, UserMinus, Volume2, VolumeX, Users } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import MovieSearchModal from './MovieSearchModal';
import { useRouter } from 'next/navigation';

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderHandle?: string;
  senderPhotoUrl?: string;
  text: string;
  createdAt: number;
}

interface Participant {
  userId: string;
  userName: string;
  userNameHandle?: string;
  photoUrl?: string;
  isMicOn?: boolean;
}

interface Props {
  roomCode: string;
  userId: string;
  userName: string;
  userNameHandle?: string;
  photoUrl?: string;
  hostId: string;
  initialVideoUrl?: string;
  initialTime?: number;
  initialIsPlaying?: boolean;
}

export default function WatchRoom({ roomCode, userId, userName, userNameHandle, photoUrl, hostId, initialVideoUrl = '', initialTime = 0, initialIsPlaying = false }: Props) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const channelRef = useRef<any>(null);
  const remoteAction = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Record<string, RTCPeerConnection>>({});
  const remoteAudiosRef = useRef<Record<string, HTMLAudioElement>>({});
  const hostMutedRef = useRef(false);
  const emptyRoomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [videoUrl, setVideoUrl] = useState(initialVideoUrl);
  const [videoReferer, setVideoReferer] = useState('https://asilmedia.org/');
  const [isResolvingVideo, setIsResolvingVideo] = useState(false);
  const [inputUrl, setInputUrl] = useState('');
  const [micOn, setMicOn] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [activeSpeakers, setActiveSpeakers] = useState<Record<string, boolean>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [needsPlaybackGesture, setNeedsPlaybackGesture] = useState(false);
  const [playerMuted, setPlayerMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      if (!document.fullscreenElement) {
        const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
        orientation.unlock?.();
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;
    const streamSrc = `/api/stream?url=${encodeURIComponent(videoUrl)}&referer=${encodeURIComponent(videoReferer)}`;

    if (videoUrl.includes('.m3u8') && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        autoStartLoad: true,
        maxBufferLength: 20,
        backBufferLength: 30,
        maxMaxBufferLength: 40,
        fragLoadingTimeOut: 20000,
      });
      hls.loadSource(streamSrc);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (initialIsPlaying) {
          video.currentTime = initialTime;
          video.play().catch(() => setNeedsPlaybackGesture(true));
        }
      });
      return () => hls.destroy();
    }

    video.src = streamSrc;
    video.load();
    if (initialTime > 0) {
      video.currentTime = initialTime;
    }
    if (initialIsPlaying) {
      video.play().catch(() => setNeedsPlaybackGesture(true));
    }
  }, [videoUrl, videoReferer, initialTime, initialIsPlaying]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setParticipants([{ userId, userName, isMicOn: false }]);
      return;
    }

    const client = supabase;
    const channel = client.channel(`cinema_room_${roomCode}`, { config: { presence: { key: userId } } });

    channel
      .on('presence', { event: 'sync' }, () => {
        const rawUsers = Object.values(channel.presenceState()).flat() as unknown[];
        const users = rawUsers as Participant[];
        setParticipants(users);

        if (users.length === 0 && isSupabaseConfigured) {
          const client = supabase;
          if (!client) return;
          if (emptyRoomTimerRef.current) clearTimeout(emptyRoomTimerRef.current);
          emptyRoomTimerRef.current = setTimeout(async () => {
            await client.from('cinema_rooms').delete().eq('room_code', roomCode);
          }, 60_000);
        } else if (emptyRoomTimerRef.current) {
          clearTimeout(emptyRoomTimerRef.current);
          emptyRoomTimerRef.current = null;
        }
      })
      .on('broadcast', { event: 'VIDEO_SYNC' }, ({ payload }) => {
        const video = videoRef.current;
        if (!video || payload.sender === userId) return;
        remoteAction.current = true;
        if (payload.url && payload.url !== videoUrl) setVideoUrl(payload.url);
        if (Math.abs(video.currentTime - payload.time) > 1.5) video.currentTime = payload.time;
        if (payload.action === 'PLAY') {
          video.play().catch(() => setNeedsPlaybackGesture(true));
        }
        if (payload.action === 'PAUSE') video.pause();
        setTimeout(() => { remoteAction.current = false; }, 300);
      })
      .on('broadcast', { event: 'WEBRTC_SIGNAL' }, async ({ payload }) => {
        if (payload.target === userId) await handleSignal(payload);
      })
      .on('broadcast', { event: 'ROOM_CHAT' }, ({ payload }) => {
        if (!payload?.text) return;
        setChatMessages((previous) => [...previous.slice(-49), {
          id: `${payload.sender}-${payload.createdAt || Date.now()}`,
          senderId: payload.sender,
          senderName: payload.senderName,
          senderHandle: payload.senderHandle,
          senderPhotoUrl: payload.senderPhotoUrl,
          text: String(payload.text).slice(0, 280),
          createdAt: payload.createdAt || Date.now(),
        }]);
      })
      .on('broadcast', { event: 'ROOM_KICK' }, ({ payload }) => {
        if (payload.target === userId) {
          alert('Xona egasi sizni xonadan chiqardi.');
          router.replace('/');
        }
      })

      .on('broadcast', { event: 'ROOM_MUTE' }, ({ payload }) => {
        if (payload.target === userId) {
          hostMutedRef.current = payload.muted !== false;
          localStreamRef.current?.getAudioTracks().forEach((track) => {
            track.enabled = !hostMutedRef.current;
          });
          if (hostMutedRef.current) {
            setMicOn(false);
            setActiveSpeakers((previous) => ({ ...previous, [userId]: false }));
            if (videoRef.current) videoRef.current.volume = 1;
            channelRef.current?.track({ userId, userName, isMicOn: false });
            alert('Xona egasi mikrofoningizni o‘chirib qo‘ydi.');
          } else if (localStreamRef.current) {
            setMicOn(true);
            channelRef.current?.track({ userId, userName, isMicOn: true });
            alert('Xona egasi mikrofoningizni qayta yoqdi.');
          } else {
            channelRef.current?.track({ userId, userName, isMicOn: false });
            alert('Xona egasi mikrofoningizni qayta yoqishga ruxsat berdi.');
          }
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') await channel.track({ userId, userName, userNameHandle, photoUrl, isMicOn: micOn });
      });

    channelRef.current = channel;
    return () => {
      client.removeChannel(channel);
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      Object.values(peersRef.current).forEach((peer) => peer.close());
    };
  }, [roomCode, userId, userName]);

  const broadcastVideo = async (action: 'PLAY' | 'PAUSE' | 'SEEK' | 'CHANGE_URL', customUrl?: string) => {
    if (hostId !== userId) return;
    if (remoteAction.current) return;
    const video = videoRef.current;
    const targetUrl = customUrl || videoUrl;
    channelRef.current?.send({ type: 'broadcast', event: 'VIDEO_SYNC', payload: { sender: userId, action, time: video?.currentTime || 0, url: targetUrl } });

    if (isSupabaseConfigured && supabase) {
      await supabase.from('cinema_rooms').update({ video_url: targetUrl, is_playing: action === 'PLAY', current_time_sec: video?.currentTime || 0, updated_at: new Date().toISOString() }).eq('room_code', roomCode);
    }
  };

  const createPeer = async (targetId: string, initiator: boolean, stream?: MediaStream) => {
    const peer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    stream?.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.ontrack = (event) => {
      const audio = remoteAudiosRef.current[targetId] || new Audio();
      audio.srcObject = event.streams[0];
      audio.play().catch(() => undefined);
      remoteAudiosRef.current[targetId] = audio;
    };
    peer.onicecandidate = (event) => {
      if (event.candidate) channelRef.current?.send({ type: 'broadcast', event: 'WEBRTC_SIGNAL', payload: { sender: userId, target: targetId, candidate: event.candidate } });
    };
    peersRef.current[targetId] = peer;

    if (initiator) {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      channelRef.current?.send({ type: 'broadcast', event: 'WEBRTC_SIGNAL', payload: { sender: userId, target: targetId, sdp: offer } });
    }
    return peer;
  };

  const handleSignal = async (payload: any) => {
    let peer = peersRef.current[payload.sender];
    if (!peer) peer = await createPeer(payload.sender, false, localStreamRef.current || undefined);

    if (payload.sdp) {
      await peer.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      if (payload.sdp.type === 'offer') {
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        channelRef.current?.send({ type: 'broadcast', event: 'WEBRTC_SIGNAL', payload: { sender: userId, target: payload.sender, sdp: answer } });
      }
    } else if (payload.candidate) {
      await peer.addIceCandidate(new RTCIceCandidate(payload.candidate));
    }
  };

  const toggleMic = async () => {
    if (hostMutedRef.current) {
      alert('Xona egasi mikrofoningizni o‘chirilgan holatda saqlaydi.');
      return;
    }
    if (!micOn) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStreamRef.current = stream;
        setMicOn(true);

        const context = new AudioContext();
        const analyser = context.createAnalyser();
        const source = context.createMediaStreamSource(stream);
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const detect = () => {
          if (!localStreamRef.current) return;
          analyser.getByteFrequencyData(data);
          const average = data.reduce((sum, value) => sum + value, 0) / data.length;
          const speaking = average > 20;
          setActiveSpeakers((previous) => ({ ...previous, [userId]: speaking }));
          if (videoRef.current) videoRef.current.volume = speaking ? 0.35 : 1;
          requestAnimationFrame(detect);
        };
        detect();
        channelRef.current?.track({ userId, userName, isMicOn: true });

        participants.forEach((participant) => {
          if (participant.userId !== userId) createPeer(participant.userId, true, stream);
        });
      } catch {
        alert('Mikrofonga ruxsat berilmadi!');
      }
    } else {
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      setMicOn(false);
      setActiveSpeakers((previous) => ({ ...previous, [userId]: false }));
      channelRef.current?.track({ userId, userName, isMicOn: false });
      if (videoRef.current) videoRef.current.volume = 1;
    }
  };

  const togglePlayerMuted = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setPlayerMuted(nextMuted);
  };

  const toggleFullscreen = async () => {
    const container = videoRef.current?.parentElement;
    if (!container) return;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
        orientation.unlock?.();
        return;
      }

      if (container.requestFullscreen) {
        await container.requestFullscreen();
      } else {
        await (videoRef.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.();
      }

      const orientation = screen.orientation as ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };
      await orientation.lock?.('landscape');
    } catch {
      const video = videoRef.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
      video?.webkitEnterFullscreen?.();
    }
  };

  const startPlaybackGesture = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    setPlayerMuted(false);
    video.play().catch(() => undefined);
    setNeedsPlaybackGesture(false);
  };

  const setMovie = async (url: string) => {
    if (hostId !== userId) {
      alert('Kinoni faqat xona egasi qo‘yishi mumkin.');
      return;
    }

    setIsResolvingVideo(true);
    try {
      const response = await fetch(`/api/resolve?url=${encodeURIComponent(url.trim())}`);
      const data = await response.json();

      if (!response.ok || !data.streamUrl) {
        alert(data.error || 'Video havolasi aniqlanmadi.');
        return;
      }

      setVideoReferer(data.referer || new URL(data.streamUrl).origin + '/');
      setVideoUrl(data.streamUrl);
      await broadcastVideo('CHANGE_URL', data.streamUrl);
    } catch {
      alert('Kino havolasini ochib bo‘lmadi. To‘g‘ridan MP4 yoki M3U8 havolasini kiriting.');
    } finally {
      setIsResolvingVideo(false);
    }
  };

  const leaveRoom = async () => {
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    Object.values(peersRef.current).forEach((peer) => peer.close());
    peersRef.current = {};
    await channelRef.current?.untrack();
    router.replace('/');
  };

  const kickParticipant = (targetId: string) => {
    if (hostId !== userId) return;
    channelRef.current?.send({
      type: 'broadcast',
      event: 'ROOM_KICK',
      payload: { target: targetId, sender: userId },
    });
  };

  const sendChatMessage = (event: React.FormEvent) => {
    event.preventDefault();
    const text = chatText.trim();
    if (!text) return;

    const message: ChatMessage = {
      id: `${userId}-${Date.now()}`,
      senderId: userId,
      senderName: userName,
      senderHandle: userNameHandle,
      senderPhotoUrl: photoUrl,
      text: text.slice(0, 280),
      createdAt: Date.now(),
    };

    setChatMessages((previous) => [...previous.slice(-49), message]);
    channelRef.current?.send({
      type: 'broadcast',
      event: 'ROOM_CHAT',
      payload: { sender: userId, senderName: userName, senderHandle: userNameHandle, senderPhotoUrl: photoUrl, text: message.text, createdAt: message.createdAt },
    });
    setChatText('');
  };

  const muteParticipant = (targetId: string, muted: boolean) => {
    if (hostId !== userId) return;
    channelRef.current?.send({
      type: 'broadcast',
      event: 'ROOM_MUTE',
      payload: { target: targetId, sender: userId, muted },
    });
  };

  const invite = () => {
    const bot = process.env.NEXT_PUBLIC_BOT_USERNAME || 'your_bot';
    const inviteLink = `https://t.me/${bot}?startapp=${roomCode}`;
    window.open(`https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${encodeURIComponent('Keling, birga kino ko‘ramiz!')}`, '_blank');
  };

  return (
    <main className="app-shell mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-3 px-3 py-3 sm:gap-4 sm:px-5">
      <header className="hud-panel relative flex items-center justify-between px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2">
          <button onClick={() => setPeopleOpen((open) => !open)} className="flex items-center gap-2 rounded-lg border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-2 text-xs font-bold text-cyan-300" aria-expanded={peopleOpen}>
            <Users className="h-4 w-4" /><span>{participants.length}</span><ChevronDown className={`h-3.5 w-3.5 transition ${peopleOpen ? 'rotate-180' : ''}`} />
          </button>
          <div><p className="eyebrow">Xona kodi</p><h1 className="mt-0.5 text-base font-black">{roomCode}</h1></div>
        </div>
        {peopleOpen && (
          <div className="hud-panel absolute left-3 top-[calc(100%+8px)] z-40 max-h-[70vh] w-[280px] max-w-[calc(100vw-24px)] overflow-y-auto p-2">
            {participants.map((participant) => (
              <div key={participant.userId} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-white/[0.04]">
                {participant.photoUrl ? <img src={participant.photoUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-cyan-400/15 text-xs font-bold text-cyan-300">{(participant.userNameHandle || participant.userName || 'M').slice(0, 1).toUpperCase()}</span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold">{participant.userNameHandle ? `@${participant.userNameHandle}` : participant.userName}</p>
                  {participant.userNameHandle && <p className="truncate text-[10px] text-slate-500">{participant.userName}</p>}
                </div>
                {participant.isMicOn ? <Mic className="h-4 w-4 text-emerald-400" /> : <MicOff className="h-4 w-4 text-slate-500" />}
                {hostId === userId && participant.userId !== userId && (
                  <>
                    <button onClick={() => muteParticipant(participant.userId, participant.isMicOn !== false)} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-amber-400 hover:bg-amber-500/15" aria-label="Mikrofonni boshqarish">{participant.isMicOn === false ? <Mic className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}</button>
                    <button onClick={() => kickParticipant(participant.userId)} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-rose-400 hover:bg-rose-500/15" aria-label="Xonadan chiqarish"><UserMinus className="h-3.5 w-3.5" /></button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          {hostId === userId && <button onClick={() => setSearchOpen(true)} className="icon-button text-cyan-400" aria-label="Kinoni qidirish"><Search className="h-4 w-4" /></button>}
          <button onClick={invite} className="flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-2 text-xs font-bold text-cyan-300"><Share2 className="h-3.5 w-3.5" /><span className="hidden sm:inline">Taklif qilish</span></button>
          <button onClick={leaveRoom} className="flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300" aria-label="Xonadan chiqish"><LogOut className="h-3.5 w-3.5" /><span className="hidden sm:inline">Chiqish</span></button>
        </div>
      </header>

      {hostId === userId && (
        <form onSubmit={(event) => { event.preventDefault(); if (inputUrl.trim()) { setMovie(inputUrl.trim()); setInputUrl(''); } }} className="flex gap-2">
          <div className="relative flex-1"><LinkIcon className="input-icon" /><input value={inputUrl} onChange={(event) => setInputUrl(event.target.value)} className="cyber-input pl-10 text-sm" placeholder=".mp4 yoki .m3u8 havola" /></div>
          <button type="submit" disabled={isResolvingVideo} className="primary-button px-3 text-xs sm:px-5">{isResolvingVideo ? 'Tahlil...' : 'Qo‘yish'}</button>
        </form>
      )}

      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-cyan-400/20 bg-black shadow-[0_18px_60px_rgba(6,182,212,.10)]">
        {videoUrl ? (
          <>
            <video
              ref={videoRef}
              controls={hostId === userId}
              playsInline
              preload="metadata"
              onError={() => setNeedsPlaybackGesture(true)}
              onPlay={() => broadcastVideo('PLAY')}
              onPause={() => broadcastVideo('PAUSE')}
              onSeeked={() => broadcastVideo('SEEK')}
              className="h-full w-full object-contain"
            />
            <button
              onClick={toggleFullscreen}
              className="absolute right-2 bottom-2 z-20 grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/70 text-white backdrop-blur"
              aria-label={isFullscreen ? 'Butun ekrandan chiqish' : 'Butun ekran'}
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
            </button>
            <button
              onClick={togglePlayerMuted}
              className="absolute left-2 bottom-2 z-20 grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/70 text-white backdrop-blur"
              aria-label={playerMuted ? 'Ovozni yoqish' : 'Ovozni o‘chirish'}
            >
              {playerMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            {needsPlaybackGesture && hostId !== userId && (
              <button
                onClick={startPlaybackGesture}
                className="absolute inset-0 z-10 m-auto h-12 rounded-full border border-cyan-300/40 bg-black/80 px-5 text-sm font-bold text-cyan-300 backdrop-blur"
              >
                Kino ovozi bilan boshlash
              </button>
            )}
          </>
        ) : <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-500"><Play className="h-12 w-12 text-cyan-400/40" /><p className="text-xs sm:text-sm">Havola qo‘ying yoki katalogdan kino tanlang</p></div>}
      </div>

      <div className="hud-panel flex min-h-[220px] flex-col gap-3 p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex shrink-0 items-center gap-1.5 rounded-lg bg-cyan-400/10 px-2.5 py-2 text-xs text-cyan-400"><Users className="h-4 w-4" /><span>{participants.length}</span></div>
          <button onClick={toggleMic} className={`grid h-12 w-12 shrink-0 place-items-center rounded-full transition ${micOn ? 'bg-emerald-500 text-black shadow-[0_0_20px_rgba(16,185,129,.55)]' : 'border border-rose-500/40 bg-rose-500/15 text-rose-400'}`} aria-label={micOn ? 'Mikrofonni o‘chirish' : 'Mikrofonni yoqish'}>{micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}</button>
        </div>

        <div className="min-h-[120px] flex-1 overflow-y-auto rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2">
          {chatMessages.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">Xona chati. Birinchi xabaringizni yozing.</p>
          ) : chatMessages.map((message) => {
            const isOwnMessage = message.senderId === userId;
            const initials = (message.senderHandle || message.senderName || 'M').slice(0, 1).toUpperCase();
            const time = new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return (
              <div key={message.id} className={`mb-3 flex items-end gap-2 ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
                {!isOwnMessage && (message.senderPhotoUrl ? (
                  <img src={message.senderPhotoUrl} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-cyan-400/15 text-[11px] font-bold text-cyan-300">{initials}</span>
                ))}
                <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs ${isOwnMessage ? 'rounded-br-md bg-cyan-500/15 text-cyan-100' : 'rounded-bl-md bg-white/[0.06] text-slate-100'}`}>
                  <p className="mb-1 text-[10px] font-bold text-cyan-400">{message.senderHandle ? `@${message.senderHandle}` : message.senderName}</p>
                  <p className="break-words leading-relaxed">{message.text}</p>
                  <p className="mt-1 text-right text-[9px] text-slate-500">{time}</p>
                </div>
                {isOwnMessage && (message.senderPhotoUrl ? (
                  <img src={message.senderPhotoUrl} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-cyan-400/15 text-[11px] font-bold text-cyan-300">{initials}</span>
                ))}
              </div>
            );
          })}
        </div>

        <form onSubmit={sendChatMessage} className="flex gap-2">
          <input value={chatText} onChange={(event) => setChatText(event.target.value)} className="cyber-input flex-1 py-2.5 text-xs" placeholder="Xabaringizni yozing..." maxLength={280} />
          <button type="submit" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-cyan-400/35 bg-cyan-400/10 text-cyan-300" aria-label="Yuborish"><Send className="h-4 w-4" /></button>
        </form>
      </div>

      <MovieSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} onSelect={(movie) => { void setMovie(movie.streamUrl); setSearchOpen(false); }} />
    </main>
  );
}
