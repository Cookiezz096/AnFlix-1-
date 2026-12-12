import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import VideoPlayer from './VideoPlayer';
import { resolveHiAnimeEpisode } from '../services/hianime';
import { X, Film, Volume2, Globe, RefreshCw, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';

export default function VideoModal({ anime, animeTitle, episodeNumber, initialEpisode, onClose }) {
  const resolvedTitle = useMemo(() => {
    if (animeTitle) return animeTitle;
    if (typeof anime === 'string') return anime;
    return typeof anime?.title === 'string'
      ? anime.title
      : anime?.title?.english || anime?.title?.romaji || anime?.title?.userPreferred || 'Anime Stream';
  }, [anime, animeTitle]);

  const [currentEpisode, setCurrentEpisode] = useState(() => Number(episodeNumber || initialEpisode || 1));
  const [episodes, setEpisodes] = useState([]);
  const [servers, setServers] = useState([]);
  const [activeServer, setActiveServer] = useState(null);
  const [language, setLanguage] = useState('sub');
  const [dubAvailable, setDubAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [sourceNonce, setSourceNonce] = useState(0);
  const [showEpisodeList, setShowEpisodeList] = useState(false);
  const modalRef = useRef(null);
  const requestRef = useRef(0);

  useEffect(() => {
    setCurrentEpisode(Number(episodeNumber || initialEpisode || 1));
    setLanguage('sub');
    setEpisodes([]);
  }, [anime, episodeNumber, initialEpisode]);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestRef.current;
    setLoading(true);
    setError('');
    setServers([]);
    setActiveServer(null);

    resolveHiAnimeEpisode({
      anime: typeof anime === 'object' && anime ? anime : resolvedTitle,
      episodeNumber: currentEpisode,
      language,
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted || requestId !== requestRef.current) return;
        setEpisodes(result.episodes || []);
        setDubAvailable(Boolean(result.dubAvailable));
        setServers(result.sources || []);
        setActiveServer(result.sources?.[0] || null);
        setSourceNonce((value) => value + 1);
      })
      .catch((err) => {
        if (controller.signal.aborted || requestId !== requestRef.current) return;
        setError(err?.message || 'Unable to load this episode from HiAnime.');
      })
      .finally(() => {
        if (!controller.signal.aborted && requestId === requestRef.current) setLoading(false);
      });

    return () => controller.abort();
  }, [anime, resolvedTitle, currentEpisode, language, retryNonce]);

  const retry = useCallback(() => setRetryNonce((value) => value + 1), []);
  const selectServer = useCallback((server) => {
    setActiveServer(server);
    setSourceNonce((value) => value + 1);
  }, []);
  const currentIndex = episodes.findIndex((item) => Number(item.num) === currentEpisode);
  const canGoPrevious = currentIndex > 0;
  const canGoNext = currentIndex >= 0 && currentIndex < episodes.length - 1;

  const toggleFullscreen = () => {
    const element = modalRef.current;
    if (!document.fullscreenElement) element?.requestFullscreen?.();
    else document.exitFullscreen?.();
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && canGoPrevious) setCurrentEpisode(episodes[currentIndex - 1].num);
      if (event.key === 'ArrowRight' && canGoNext) setCurrentEpisode(episodes[currentIndex + 1].num);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, canGoPrevious, canGoNext, episodes, currentIndex]);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/90 p-2 backdrop-blur-sm sm:p-5" onClick={onClose}>
      <div ref={modalRef} onClick={(event) => event.stopPropagation()} className="flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#111] shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950 px-3 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-black text-white sm:text-base">{resolvedTitle}</h2>
            <div className="mt-1 flex items-center gap-2 text-[10px] text-zinc-400">
              <Film size={12} />
              <span>Episode {currentEpisode}</span>
              <span>·</span>
              <span className="uppercase">{language}</span>
              {activeServer && <><span>·</span><span>{activeServer.name}</span></>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button onClick={toggleFullscreen} className="hidden rounded-lg border border-zinc-700 bg-zinc-800 p-2 text-zinc-300 hover:text-white sm:block" title="Toggle fullscreen"><Maximize2 size={15} /></button>
            <button onClick={onClose} className="rounded-lg border border-zinc-700 bg-zinc-800 p-2 text-zinc-300 hover:border-red-500 hover:text-white" aria-label="Close player"><X size={17} /></button>
          </div>
        </header>

        <div className="relative w-full bg-black">
          {loading ? (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-zinc-950 text-white">
              <div className="h-11 w-11 animate-spin rounded-full border-4 border-red-600 border-t-transparent" />
              <p className="text-xs text-zinc-400">Finding HiAnime episode and servers...</p>
            </div>
          ) : activeServer ? (
            <VideoPlayer
              sources={servers}
              activeSource={activeServer}
              title={`${resolvedTitle} Episode ${currentEpisode}`}
              sourceSwitchNonce={sourceNonce}
              onSourceChange={selectServer}
              onRefreshSources={retry}
            />
          ) : (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-zinc-950 p-6 text-center">
              <p className="text-sm font-bold text-red-500">Unable to Load Episode</p>
              <p className="max-w-md text-xs text-zinc-400">{error || 'HiAnime did not return an embed server for this episode.'}</p>
              <button onClick={retry} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"><RefreshCw size={13} /> Retry</button>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-900/95 p-3">
          <div className="flex items-center gap-2">
            <span className="hidden text-[10px] font-bold uppercase tracking-wider text-zinc-500 sm:inline">Audio</span>
            <button onClick={() => setLanguage('sub')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black ${language === 'sub' ? 'bg-red-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'}`}><Globe size={13} /> SUB</button>
            <button onClick={() => setLanguage('dub')} disabled={!dubAvailable || loading} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black ${language === 'dub' ? 'bg-red-600 text-white' : 'bg-zinc-800 text-zinc-400'} disabled:cursor-not-allowed disabled:opacity-40`} title={dubAvailable ? 'Switch to dub' : 'No dub is listed for this title'}><Volume2 size={13} /> DUB</button>
          </div>

          <div className="flex items-center gap-1.5">
            <button onClick={() => canGoPrevious && setCurrentEpisode(episodes[currentIndex - 1].num)} disabled={!canGoPrevious || loading} className="rounded-lg border border-zinc-700 bg-zinc-800 p-1.5 text-zinc-300 disabled:opacity-40" title="Previous episode"><ChevronLeft size={16} /></button>
            <select value={currentEpisode} onChange={(event) => setCurrentEpisode(Number(event.target.value))} className="max-w-[230px] rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-bold text-white" aria-label="Select episode">
              {episodes.map((item) => <option key={item.id} value={item.num}>Ep {item.num}{item.title ? ` — ${item.title}` : ''}</option>)}
            </select>
            <button onClick={() => canGoNext && setCurrentEpisode(episodes[currentIndex + 1].num)} disabled={!canGoNext || loading} className="rounded-lg border border-zinc-700 bg-zinc-800 p-1.5 text-zinc-300 disabled:opacity-40" title="Next episode"><ChevronRight size={16} /></button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-zinc-800 bg-zinc-950 px-3 py-2 text-[10px] text-zinc-500">
          <span>Subtitles and playback controls are managed inside the embedded player.</span>
          <button onClick={() => setShowEpisodeList((value) => !value)} className="text-zinc-300 hover:text-white">{showEpisodeList ? 'Hide episodes' : 'Episode list'}</button>
        </div>
        {showEpisodeList && (
          <div className="max-h-36 shrink-0 overflow-y-auto border-t border-zinc-800 bg-zinc-950 p-3">
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10">
              {episodes.map((item) => (
                <button key={item.id} onClick={() => setCurrentEpisode(item.num)} className={`rounded-md border px-2 py-2 text-[11px] font-bold ${Number(item.num) === currentEpisode ? 'border-red-500 bg-red-600 text-white' : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-500'}`}>Ep {item.num}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
