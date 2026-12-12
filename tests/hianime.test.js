import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveHiAnimeEpisode } from '../src/services/hianime.js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('HiAnime playback resolves title -> episode -> iframe server', async () => {
  const previousFetch = globalThis.fetch;
  const previousWindow = globalThis.window;
  const requestedUrls = [];
  globalThis.window = { location: { origin: 'http://localhost:5173' } };

  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requestedUrls.push(url);

    if (url.pathname.endsWith('/search')) {
      assert.equal(url.searchParams.get('keyword'), "Frieren: Beyond Journey's End");
      return jsonResponse({
        success: true,
        data: {
          response: [{
            title: "Frieren: Beyond Journey's End",
            id: 'frieren-beyond-journeys-end-xyz',
          }],
        },
      });
    }

    if (url.pathname.endsWith('/episodes/frieren-beyond-journeys-end-xyz')) {
      return jsonResponse({
        success: true,
        data: [{
          id: 'episode-1',
          episodeNumber: 1,
          title: 'The Journey Begins',
          sub: true,
          dub: true,
        }],
      });
    }

    if (url.pathname.endsWith('/servers/episode-1')) {
      assert.equal(url.searchParams.get('type'), 'sub');
      return jsonResponse({
        success: true,
        data: {
          servers: [{
            serverName: 'hd-1',
            serverId: 'episode-1-hd-1',
            iframe: 'https://cdn.example.test/embed/episode-1',
          }],
        },
      });
    }

    throw new Error(`Unexpected API request: ${url}`);
  };

  try {
    const result = await resolveHiAnimeEpisode({
      anime: { title: "Frieren: Beyond Journey's End" },
      episodeNumber: 1,
      language: 'sub',
    });

    assert.equal(result.animeId, 'frieren-beyond-journeys-end-xyz');
    assert.equal(result.episode.num, 1);
    assert.equal(result.dubAvailable, true);
    assert.equal(result.sources.length, 1);
    assert.equal(result.sources[0].url, 'https://cdn.example.test/embed/episode-1');
    assert.deepEqual(
      requestedUrls.map((url) => url.pathname),
      [
        '/api/hianime/search',
        '/api/hianime/episodes/frieren-beyond-journeys-end-xyz',
        '/api/hianime/servers/episode-1',
      ]
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
