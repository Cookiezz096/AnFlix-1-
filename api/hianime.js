const DEFAULT_HIANIME_BASE = 'https://hianime-api-beta-ashy.vercel.app/api/v2';

function getRequestParts(req) {
  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const query = req.query || {};
  const endpoint = query.endpoint || parsedUrl.searchParams.get('endpoint') || parsedUrl.pathname.replace(/^\/+/, '');
  const params = new URLSearchParams(parsedUrl.searchParams);

  for (const [key, value] of Object.entries(query)) {
    if (key === 'endpoint' || value === undefined || value === null || value === '') continue;
    params.set(key, Array.isArray(value) ? value[0] : String(value));
  }
  params.delete('endpoint');
  return { endpoint: Array.isArray(endpoint) ? endpoint[0] : String(endpoint || ''), params };
}

function getApiBase() {
  const configured = process.env.HIANIME_API_URL || DEFAULT_HIANIME_BASE;
  const base = new URL(configured);
  base.search = '';
  base.hash = '';
  base.pathname = base.pathname.replace(/\/+$/, '');
  if (!base.pathname.endsWith('/api/v2')) {
    base.pathname = `${base.pathname}/api/v2`.replace(/\/{2,}/g, '/');
  }
  return base;
}

function sendResponse(res, statusCode, body, contentType = 'application/json') {
  if (typeof res.status === 'function') {
    const response = res.status(statusCode);
    if (typeof response.set === 'function') response.set('Content-Type', contentType);
    if (typeof response.send === 'function') return response.send(body);
    return response.json(typeof body === 'string' ? JSON.parse(body) : body);
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', contentType);
  res.end(body);
}

export default async function handler(req, res) {
  const { endpoint, params } = getRequestParts(req);
  if (!endpoint) {
    return sendResponse(res, 400, JSON.stringify({ error: 'Missing HiAnime endpoint.' }));
  }
  if (!/^(search|episodes\/[A-Za-z0-9._:-]+|servers\/[A-Za-z0-9._:-]+)$/.test(endpoint)) {
    return sendResponse(res, 400, JSON.stringify({ error: 'Unsupported HiAnime endpoint.' }));
  }

  const base = getApiBase();
  const targetUrl = new URL(`${base.toString().replace(/\/$/, '')}/${endpoint.replace(/^\/+/, '')}`);
  params.forEach((value, key) => targetUrl.searchParams.set(key, value));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const upstream = await fetch(targetUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const body = await upstream.text();
    res.setHeader?.('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
    return sendResponse(res, upstream.status, body, upstream.headers.get('content-type') || 'application/json');
  } catch (error) {
    const timedOut = error?.name === 'AbortError';
    return sendResponse(res, timedOut ? 504 : 502, JSON.stringify({
      error: timedOut ? 'HiAnime API request timed out.' : 'Failed to reach the HiAnime API.',
      detail: error?.message || 'Unknown upstream error',
    }));
  } finally {
    clearTimeout(timeout);
  }
}
