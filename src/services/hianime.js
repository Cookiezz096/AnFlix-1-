/**
 * HiAnime playback service.
 * Catalog metadata remains owned by AniList/Tenrai (and existing detail enrichment).
 * HiAnime is used only to resolve an anime title, its episodes, and embed servers.
 */

const API_BASE = '/api/hianime';
const searchCache = new Map();
const episodeCache = new Map();

export class HiAnimeApiError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'HiAnimeApiError';
    this.status = options.status || 0;
    this.code = options.code || 'hianime_error';
    this.retryable = options.retryable !== false;
  }
}

function titleValues(anime) {
  if (typeof anime === 'string') return [anime];
  const title = anime?.title;
  const values = [
    typeof title === 'string' ? title : null,
    title?.english,
    title?.romaji,
    title?.userPreferred,
    title?.native,
    anime?.englishTitle,
    anime?.romajiTitle,
    anime?.userPreferredTitle,
    anime?.nativeTitle,
    anime?.alternativeTitle,
    ...(Array.isArray(anime?.alternativeTitles) ? anime.alternativeTitles : []),
    anime?.name,
    ...(Array.isArray(anime?.synonyms) ? anime.synonyms : []),
  ];
  return [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))];
}

function normalizeTitle(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function titleScore(query, candidate) {
  const a = normalizeTitle(query);
  const b = normalizeTitle(candidate);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.startsWith(b) || b.startsWith(a) || a.includes(b) || b.includes(a)) return 0.88;
  const aTokens = new Set(a.split(' '));
  const bTokens = new Set(b.split(' '));
  const overlap = [...aTokens].filter((token) => bTokens.has(token)).length;
  return overlap / Math.max(aTokens.size, bTokens.size);
}

async function request(endpoint, { params = {}, signal } = {}) {
  const url = new URL(`${API_BASE}/${String(endpoint).replace(/^\/+/, '')}`, window.location.origin);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });

  let response;
  try {
    response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new HiAnimeApiError('Could not connect to the HiAnime API. Check the backend deployment and try again.', {
      code: 'network_error',
    });
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new HiAnimeApiError(`HiAnime returned an invalid response (${response.status}).`, {
      status: response.status,
      code: 'invalid_response',
    });
  }

  if (!response.ok || payload?.success === false || payload?.error) {
    const message = payload?.message || payload?.error || `HiAnime request failed (${response.status}).`;
    throw new HiAnimeApiError(message, {
      status: response.status,
      code: response.status === 404 ? 'not_found' : 'upstream_error',
      retryable: response.status >= 500 || response.status === 429,
    });
  }
  return payload;
}

function searchResults(payload) {
  const data = payload?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.response)) return data.response;
  if (Array.isArray(data?.animes)) return data.animes;
  if (Array.isArray(payload?.response)) return payload.response;
  return [];
}

/** Resolve the AniList/Tenrai title to a HiAnime slug. */
export async function resolveHiAnimeTitle(anime, { signal, forceRefresh = false } = {}) {
  const queries = titleValues(anime);
  if (!queries.length) {
    throw new HiAnimeApiError('This anime does not have a searchable title.', {
      code: 'missing_title',
      retryable: false,
    });
  }

  let bestMatch = null;
  let bestScore = 0;

  for (const query of queries) {
    const cacheKey = normalizeTitle(query);
    let results = !forceRefresh ? searchCache.get(cacheKey) : null;
    if (!results) {
      const payload = await request('search', { params: { keyword: query, page: 1 }, signal });
      results = searchResults(payload);
      if (results.length) searchCache.set(cacheKey, results);
    }

    for (const item of results) {
      const score = Math.max(
        titleScore(query, item?.title),
        titleScore(query, item?.alternativeTitle)
      );
      if (score > bestScore && item?.id) {
        bestMatch = item;
        bestScore = score;
      }
      if (score === 1) break;
    }
    if (bestScore === 1) break;
  }

  if (!bestMatch || bestScore < 0.45) {
    throw new HiAnimeApiError(`No reliable HiAnime match was found for “${queries[0]}”.`, {
      code: 'title_not_found',
      retryable: false,
    });
  }

  return { ...bestMatch, matchScore: bestScore };
}

function normalizeEpisode(item, index) {
  const number = Number(item?.episodeNumber ?? item?.number ?? index + 1);
  return {
    id: String(item?.id ?? item?.episodeId ?? ''),
    num: Number.isFinite(number) ? number : index + 1,
    ep: Number.isFinite(number) ? number : index + 1,
    se: 1,
    title: item?.title || `Episode ${index + 1}`,
    sub: item?.sub !== false,
    dub: Boolean(item?.dub),
    isFiller: Boolean(item?.isFiller),
  };
}

/** Fetch HiAnime episodes for a catalog anime. */
export async function getEpisodesForAnime({ anime, title, fallbackCount, signal, forceRefresh = false } = {}) {
  const target = anime || title;
  const match = await resolveHiAnimeTitle(target, { signal, forceRefresh });
  const cacheKey = String(match.id);
  let episodes = !forceRefresh ? episodeCache.get(cacheKey) : null;

  if (!episodes) {
    const payload = await request(`episodes/${encodeURIComponent(match.id)}`, { signal });
    const rawEpisodes = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.data?.episodes)
        ? payload.data.episodes
        : [];
    episodes = rawEpisodes.map(normalizeEpisode).filter((item) => item.id);
    if (episodes.length) episodeCache.set(cacheKey, episodes);
  }

  if (!episodes.length && Number(fallbackCount) > 0) {
    throw new HiAnimeApiError('HiAnime did not return an episode list for this title.', {
      code: 'episodes_unavailable',
    });
  }

  return {
    animeId: match.id,
    animeTitle: match.title,
    match,
    episodes,
    seasons: [{ se: 1, maxEp: episodes.length || Number(fallbackCount) || 1 }],
    dubAvailable: episodes.some((episode) => episode.dub),
  };
}

/** Retrieve the available iframe servers for a specific HiAnime episode. */
export async function getHiAnimeServers({ episodeId, language = 'sub', signal } = {}) {
  if (!episodeId) {
    throw new HiAnimeApiError('A HiAnime episode ID is required to load servers.', {
      code: 'missing_episode_id',
      retryable: false,
    });
  }

  const payload = await request(`servers/${encodeURIComponent(episodeId)}`, {
    params: { type: language === 'dub' ? 'dub' : 'sub' },
    signal,
  });
  const rawServers = payload?.data?.servers || payload?.servers || [];
  const servers = rawServers
    .filter((server) => typeof server?.iframe === 'string' && server.iframe.startsWith('https://'))
    .map((server, index) => ({
      id: String(server.serverId || `${episodeId}-${index}`),
      name: String(server.serverName || `Server ${index + 1}`).toUpperCase(),
      url: server.iframe,
      iframe: server.iframe,
      provider: 'HiAnime',
    }));

  if (!servers.length) {
    throw new HiAnimeApiError(`No ${language.toUpperCase()} servers are available for this episode.`, {
      code: 'no_servers',
      retryable: true,
    });
  }
  return servers;
}

export async function resolveHiAnimeEpisode({ anime, episodeNumber = 1, language = 'sub', signal, forceRefresh = false } = {}) {
  const episodeData = await getEpisodesForAnime({ anime, signal, forceRefresh });
  const wantedNumber = Number(episodeNumber);
  const episode = episodeData.episodes.find((item) => item.num === wantedNumber)
    || episodeData.episodes[Math.max(0, (wantedNumber || 1) - 1)];

  if (!episode) {
    throw new HiAnimeApiError(`Episode ${episodeNumber} was not found in the HiAnime episode list.`, {
      code: 'episode_not_found',
      retryable: false,
    });
  }

  if (language === 'dub' && !episode.dub) {
    throw new HiAnimeApiError('An English dub is not listed for this episode.', {
      code: 'dub_unavailable',
      retryable: false,
    });
  }

  const sources = await getHiAnimeServers({ episodeId: episode.id, language, signal });
  return {
    ...episodeData,
    episode,
    sources,
    playable: sources.length > 0,
    dubAvailable: Boolean(episode.dub),
  };
}
