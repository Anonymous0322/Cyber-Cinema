'use client';

import { useState } from 'react';
import { Search, X, Play } from 'lucide-react';

interface MovieResult {
  title: string;
  posterUrl: string;
  streamUrl: string;
  source: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSelect: (movie: MovieResult) => void;
}

export default function MovieSearchModal({ open, onClose, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MovieResult[]>([]);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const runSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      const data = await response.json();
      setResults(data.results || []);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center">
      <div className="hud-panel flex max-h-[82vh] w-full max-w-xl flex-col p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div><p className="eyebrow">Katalog</p><h2 className="mt-1 text-xl font-bold">Kinoni topish</h2></div>
          <button onClick={onClose} className="icon-button" aria-label="Yopish"><X className="h-5 w-5" /></button>
        </div>

        <div className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="input-icon" />
            <input className="cyber-input pl-10" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && runSearch()} placeholder="Kino nomini yozing..." />
          </div>
          <button onClick={runSearch} className="primary-button px-4">{loading ? '...' : 'Qidirish'}</button>
        </div>

        <div className="grid gap-2 overflow-y-auto">
          {results.map((movie) => (
            <button key={movie.streamUrl} onClick={() => onSelect(movie)} className="group flex items-center gap-3 rounded-lg border border-white/8 bg-white/[0.03] p-2 text-left transition hover:border-cyan-400/50 hover:bg-cyan-400/5">
              <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black/40">
                {movie.posterUrl ? <img src={movie.posterUrl} alt="" className="h-full w-full object-cover" /> : <Play className="h-5 w-5 text-cyan-400" />}
              </div>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{movie.title}</p><p className="mt-1 text-xs text-slate-500">{movie.source}</p></div>
              <Play className="mr-2 h-5 w-5 text-cyan-400 opacity-70 group-hover:opacity-100" />
            </button>
          ))}
          {!loading && results.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Nomini kiriting va katalogni qidiring.</p>}
        </div>
      </div>
    </div>
  );
}
