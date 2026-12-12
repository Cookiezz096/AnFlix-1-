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
  const baseUrl = process.env.HIANIME_API_URL;
  if (!baseUrl) {
    return res.status(500).json({ error: 'HIANIME_API_URL is not configured' });
  }

  const { path, ...queryParams } = req.query;
  const endpoint = Array.isArray(path) ? path.join('/') : path || '';
  const url = new URL(`${baseUrl}/${endpoint}`);

  Object.entries(queryParams).forEach(([key, value]) => {
    if (value !== undefined) url.searchParams.append(key, String(value));
  });

  try {
    const response = await fetch(url.toString(), {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (error) {
    return res.status(502).json({ error: 'Failed to reach HiAnime API', details: error.message });
  }
}

