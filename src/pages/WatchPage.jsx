/** Full-page HiAnime embed player with episode and SUB/DUB selection. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Globe, RefreshCw, Volume2 } from 'lucide-react';
import VideoPlayer from '../components/VideoPlayer';
import { getAnimeDetails } from '../api/catalog';
import { resolveHiAnimeEpisode } from '../services/hianime';

export default function WatchPage() {
  const { detailPath } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const episodeNumber = Math.max(1, Number(searchParams.get('ep') || 1));

  const [anime, setAnime] = useState(location.state?.anime || null);
  const [episodes, setEpisodes] = useState([]);
  const [sources, setSources] = useState([]);
  const [activeSource, setActiveSource] = useState(null);
  const [language, setLanguage] = useState('sub');
  const [dubAvailable, setDubAvailable] = useState(false);
  const [loading, setLoading] = useState(Boolean(location.state?.anime || detailPath));
  const [error, setError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [sourceNonce, setSourceNonce] = useState(0);
  const requestRef = useRef(0);

  useEffect(() => {
    const routeAnime = location.state?.anime || null;
    if (routeAnime) {
      setAnime(routeAnime);
      setError('');
      return undefined;
    }
    if (!detailPath) {
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    getAnimeDetails(decodeURIComponent(detailPath), { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted && result?.anime) setAnime(result.anime);
        else if (!controller.signal.aborted) setError('Anime details could not be loaded.');
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err?.message || 'Anime details could not be loaded.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [detailPath, location.key]);

  useEffect(() => {
    if (!anime) return undefined;
    const controller = new AbortController();
    const requestId = ++requestRef.current;
    setLoading(true);
    setError('');
    setSources([]);
    setActiveSource(null);

    resolveHiAnimeEpisode({
      anime,
      episodeNumber,
      language,
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted || requestId !== requestRef.current) return;
        setEpisodes(result.episodes || []);
        setDubAvailable(Boolean(result.dubAvailable));
        setSources(result.sources || []);
        setActiveSource(result.sources?.[0] || null);
        setSourceNonce((value) => value + 1);
      })
      .catch((err) => {
        if (controller.signal.aborted || requestId !== requestRef.current) return;
        setError(err?.message || 'Unable to load this episode from HiAnime.');
        setDubAvailable(false);
      })
      .finally(() => {
        if (!controller.signal.aborted && requestId === requestRef.current) setLoading(false);
      });

    return () => controller.abort();
  }, [anime, episodeNumber, language, retryNonce]);

  const retry = useCallback(() => setRetryNonce((value) => value + 1), []);
  const selectEpisode = (nextEpisode) => {
    setSearchParams({ ep: String(nextEpisode) });
  };

  if (!anime && !detailPath) {
    return (
      <div className="min-h-screen bg-[#141414] px-6 pt-28 text-center text-white">
        <p className="mb-4 text-sm text-zinc-400">Select an anime from the catalog to start watching.</p>
        <Link to="/browse" className="inline-block rounded-lg bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-700">Browse Catalog</Link>
      </div>
    );
  }

  const displayTitle = typeof anime?.title === 'string' ? anime.title : anime?.title?.english || anime?.title?.romaji || anime?.title?.userPreferred || 'Watch Anime';
  const currentIndex = episodes.findIndex((item) => Number(item.num) === episodeNumber);
  const hasPrevious = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < episodes.length - 1;

  return (
    <div className="min-h-screen bg-[#141414] pb-20 pt-24 text-white">
      <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-8">
        <div>
          <Link
            to={anime?.detailPath ? `/anime/${encodeURIComponent(anime.detailPath)}` : '/browse'}
            state={{ anime }}
            className="mb-1 inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
          >
            <ArrowLeft size={14} /> Back to Details
          </Link>
          <h1 className="text-xl font-black sm:text-2xl">
            {displayTitle}
            <span className="text-red-500"> · Episode {episodeNumber}</span>
          </h1>
        </div>

        <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl">
          {loading ? (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-zinc-950">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-red-600 border-t-transparent" />
              <p className="text-xs text-zinc-400">Finding HiAnime episode and servers...</p>
            </div>
          ) : activeSource ? (
            <VideoPlayer
              sources={sources}
              activeSource={activeSource}
              title={`${displayTitle} Episode ${episodeNumber}`}
              poster={anime?.backdrop || anime?.poster}
              sourceSwitchNonce={sourceNonce}
              onSourceChange={(source) => {
                setActiveSource(source);
                setSourceNonce((value) => value + 1);
              }}
              onRefreshSources={retry}
            />
          ) : (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-zinc-950 p-6 text-center">
              <p className="text-sm font-bold text-red-500">Unable to Load Episode</p>
              <p className="max-w-md text-xs text-zinc-400">{error || 'HiAnime did not return an embed server for this episode.'}</p>
              <button onClick={retry} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700">
                <RefreshCw size={13} /> Retry
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900/90 p-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setLanguage('sub')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold ${language === 'sub' ? 'bg-red-600 text-white' : 'bg-zinc-800 text-zinc-300'}`}
            >
              <Globe size={13} /> SUB
            </button>
            <button
              onClick={() => setLanguage('dub')}
              disabled={!dubAvailable || loading}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold ${language === 'dub' ? 'bg-red-600 text-white' : 'bg-zinc-800 text-zinc-300'} disabled:cursor-not-allowed disabled:opacity-40`}
              title={dubAvailable ? 'Switch to English dub' : 'No dub is listed for this title'}
            >
              <Volume2 size={13} /> DUB
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => hasPrevious && selectEpisode(episodes[currentIndex - 1].num)} disabled={!hasPrevious || loading} className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-bold disabled:opacity-40">Previous</button>
            <select
              value={episodeNumber}
              onChange={(event) => selectEpisode(Number(event.target.value))}
              className="max-w-56 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-bold text-white"
              aria-label="Select episode"
            >
              {episodes.map((item) => <option key={item.id} value={item.num}>Ep {item.num}{item.title ? ` · ${item.title}` : ''}</option>)}
            </select>
            <button onClick={() => hasNext && selectEpisode(episodes[currentIndex + 1].num)} disabled={!hasNext || loading} className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-bold disabled:opacity-40">Next</button>
          </div>
        </div>
        <p className="text-[11px] text-zinc-500">Playback controls and subtitle settings are provided inside the HiAnime embedded player.</p>
      </div>
    </div>
  );
}
