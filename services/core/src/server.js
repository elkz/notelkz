// JSON API for the website. Most responses come from an in-memory cache filled by the
// background jobs, so visitors never trigger calls to Twitch. The /admin page's routes
// (sign-in, backlog, break) are handled by admin.js.
import http from 'node:http';

const routes = {
  '/api/status': { key: 'status', maxAge: 30 },
  '/api/schedule': { key: 'schedule', maxAge: 120 },
  '/api/clips': { key: 'clips', maxAge: 300 },
  '/api/videos': { key: 'videos', maxAge: 300 },
  '/api/music': { key: 'music', maxAge: 20 },
  '/api/fame': { key: 'fame', maxAge: 120 },
  '/api/youtube': { key: 'youtube', maxAge: 300 },
  '/api/herd': { key: 'herd', maxAge: 120 },
};

export function createServer(cache, health, admin = null) {
  return http.createServer(async (req, res) => {
    const send = (status, body, maxAge = 0, headers = {}) => {
      res.writeHead(status, {
        ...headers,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': maxAge ? `public, max-age=${maxAge}, stale-while-revalidate=${maxAge * 2}` : 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' || body === undefined ? undefined : JSON.stringify(body));
    };

    const url = new URL(req.url, 'http://localhost');
    const { pathname } = url;
    if (admin) {
      try {
        const r = await admin(req, url);
        if (r?.raw) { res.writeHead(r.status, r.headers); return res.end(req.method === 'HEAD' ? undefined : r.raw); }
        if (r) return send(r.status, r.body, 0, r.headers);
      } catch (err) {
        return send(500, { error: 'Something went wrong' });
      }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return send(405, { error: 'Method not allowed' });
    }
    if (pathname === '/api/health') return send(200, health());

    const route = routes[pathname.replace(/\/$/, '')];
    if (!route) return send(404, { error: 'Not found' });
    const data = cache[route.key];
    if (!data) return send(503, { error: 'Data not loaded yet' });
    return send(200, data, route.maxAge);
  });
}
