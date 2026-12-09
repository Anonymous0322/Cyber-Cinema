'use client';

import { useState } from 'react';
import { Lock, Radio, X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreate: (room: { title: string; isPrivate: boolean; password: string }) => Promise<void>;
}

export default function CreateRoomModal({ open, onClose, onCreate }: Props) {
  const [title, setTitle] = useState('Kecha ko‘rish');
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    await onCreate({ title: title.trim() || 'Cyber Kinozali', isPrivate, password: isPrivate ? password : '' });
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center">
      <form onSubmit={submit} className="hud-panel w-full max-w-md p-5">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="eyebrow">Yangi sessiya</p>
            <h2 className="mt-1 text-xl font-bold">Xona ochish</h2>
          </div>
          <button type="button" onClick={onClose} className="icon-button" aria-label="Yopish"><X className="h-5 w-5" /></button>
        </div>

        <label className="field-label">Xona nomi</label>
        <input className="cyber-input" value={title} onChange={(event) => setTitle(event.target.value)} />

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setIsPrivate(false)} className={`mode-button ${!isPrivate ? 'mode-button-active' : ''}`}>
            <Radio className="h-4 w-4" /> Ochiq
          </button>
          <button type="button" onClick={() => setIsPrivate(true)} className={`mode-button ${isPrivate ? 'mode-button-active' : ''}`}>
            <Lock className="h-4 w-4" /> Yopiq
          </button>
        </div>

        {isPrivate && (
          <>
            <label className="field-label mt-4">Parol (ixtiyoriy)</label>
            <input type="password" className="cyber-input" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••" />
          </>
        )}

        <button type="submit" disabled={loading} className="primary-button mt-5 w-full">
          {loading ? 'Ochilyapti...' : 'XONANI BOSHLASH'}
        </button>
      </form>
    </div>
  );
}
