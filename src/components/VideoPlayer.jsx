/**
 * HiAnime iframe player.
 * HiAnime's documented server endpoint returns embed URLs, not raw HLS files.
 * Playback controls, subtitles, and audio selection are therefore provided by
 * the embedded player itself.
 */
import React, { useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink, Loader2, RefreshCw, Server } from 'lucide-react';

export default function VideoPlayer({
  sources = [],
  activeSource = null,
  title = 'Anime Stream',
  poster,
  sourceSwitchNonce = 0,
  onSourceChange,
  onRefreshSources,
}) {
  const [loading, setLoading] = useState(true);
  const [embedError, setEmbedError] = useState(null);
  const currentSource = activeSource || sources[0] || null;
  const iframeUrl = currentSource?.iframe || currentSource?.url || '';

  useEffect(() => {
    setLoading(Boolean(iframeUrl));
    setEmbedError(null);
  }, [iframeUrl, sourceSwitchNonce]);

  if (!iframeUrl) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-black p-6 text-center">
        <AlertTriangle className="text-red-500" size={32} />
        <p className="text-sm font-bold text-white">No Streaming Servers Available</p>
        <p className="max-w-md text-xs text-zinc-400">HiAnime did not return a playable embed server for this episode.</p>
        {onRefreshSources && (
          <button onClick={onRefreshSources} className="mt-1 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700">
            <RefreshCw size={13} /> Refresh Servers
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="w-full bg-black">
      <div className="relative aspect-video w-full overflow-hidden bg-black">
        <iframe
          key={`${iframeUrl}-${sourceSwitchNonce}`}
          src={iframeUrl}
          title={title}
          className="absolute inset-0 h-full w-full border-0 bg-black"
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          loading="eager"
          onLoad={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setEmbedError('The selected embed server could not be loaded. Try another server.');
          }}
        />

        {loading && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80">
            <Loader2 size={30} className="animate-spin text-red-500" />
            <span className="text-xs font-semibold text-zinc-200">Loading {currentSource?.name || 'HiAnime player'}...</span>
          </div>
        )}

        {embedError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/95 p-6 text-center">
            <AlertTriangle size={30} className="text-red-500" />
            <p className="max-w-md text-xs text-zinc-300">{embedError}</p>
            <button onClick={() => onRefreshSources?.()} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white">
              <RefreshCw size={13} /> Refresh Servers
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 bg-zinc-950 px-3 py-2">
        <div className="flex items-center gap-2 text-[11px] text-zinc-400">
          <Server size={13} />
          <span>Embedded player · {currentSource?.name || 'HiAnime'}</span>
        </div>
        <a href={iframeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400 hover:text-white">
          Open player <ExternalLink size={12} />
        </a>
      </div>

      {sources.length > 1 && onSourceChange && (
        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 bg-zinc-950 px-3 py-2">
          <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Servers</span>
          {sources.map((source) => (
            <button
              key={source.id}
              onClick={() => onSourceChange(source)}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition ${
                source.id === currentSource?.id
                  ? 'border-white bg-white text-black'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'
              }`}
            >
              {source.name}
            </button>
          ))}
        </div>
      )}
      {poster ? <span className="sr-only">Poster available for {title}</span> : null}
    </div>
  );
}
