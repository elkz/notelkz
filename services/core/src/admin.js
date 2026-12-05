// Sign in with Twitch (anyone can; only the logins in ADMIN_LOGINS get the /admin page),
// then edit the backlog and the "on a break" switch, and search IGDB for games to add.
// Everything is kept in the state file, since the service can't write to the website folder.
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';

const DAY = 86_400_000;
const IGDB_IMG = 'https://images.igdb.com/igdb/image/upload/';

export const cookies = (header = '') => Object.fromEntries(header.split(';').map((c) => c.trim().split('=')).filter(([k, v]) => k && v).map(([k, v]) => [k, decodeURIComponent(v)]));
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** IGDB's genre names are long ("Role-playing (RPG)"); keep them short for the page. */
export const genre = (g) => (g === 'Role-playing (RPG)' ? 'RPG' : str(g, 40).replace(/\s*\([^)]*\)$/, '').replace("Hack and slash/Beat 'em up", 'Hack and slash'));

/** Cleans one game from the admin page: name required; cover only from IGDB; nothing else gets through. */
export function cleanGame(g) {
  const name = str(g?.name, 120);
  if (!name) return null;
  const out = { name };
  const cover = typeof g.cover === 'string' && /^https:\/\/images\.igdb\.com\/igdb\/image\/upload\/t_\w+\/\w+\.(jpg|png|webp)$/.test(g.cover) ? g.cover : null;
  if (cover) out.cover = cover;
  if (Number.isInteger(g.year) && g.year >= 1950 && g.year <= 2100) out.year = g.year;
  const genres = Array.isArray(g.genres) ? g.genres.map((x) => str(x, 40)).filter(Boolean).slice(0, 3) : [];
  if (genres.length) out.genres = genres;
  return out;
}

export function cleanBacklog(body) {
  const list = (k) => (Array.isArray(body?.[k]) ? body[k].slice(0, 1000).map(cleanGame).filter(Boolean) : null);
  const stream = list('stream'), all = list('all');
  if (!stream || !all) throw Object.assign(new Error('Send { stream: [...], all: [...] }'), { status: 400 });
  return { stream, all, updatedAt: new Date().toISOString() };
}

export function cleanBreak(body) {
  const until = typeof body?.until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.until) && !Number.isNaN(Date.parse(body.until)) ? body.until : '';
  return body?.on ? { mode: 'holiday', holiday: { until, message: str(body.message, 280) } } : { mode: 'auto' };
}

export function createAdmin({ twitch, siteUrl, admins, state, persist, fetch = globalThis.fetch, now = Date.now }) {
  // Sessions are kept in the state file so a restart (every update.sh) doesn't sign you out.
  // Only a hash of each session id is stored, so the file alone can't be used to sign in.
  state.sessions ||= {};
  const hash = (sid) => createHash('sha256').update(sid).digest('base64url');
  for (const [k, v] of Object.entries(state.sessions)) if (!(v?.expires > now())) delete state.sessions[k];
  const redirectUri = `${siteUrl}/api/auth/callback`;
  const secure = siteUrl.startsWith('https:') ? '; Secure' : '';
  const cookie = (name, value, maxAge, path = '/') => `${name}=${value}; Path=${path}; HttpOnly${secure}; SameSite=Lax; Max-Age=${maxAge}`;

  const who = (req) => {
    const sid = cookies(req.headers.cookie).sid;
    const s = sid && state.sessions[hash(sid)];
    if (!s) return null;
    if (s.expires < now()) { delete state.sessions[hash(sid)]; return null; }
    return s.login;
  };

  /** Code from Twitch -> the signed-in login. The user token is only used to ask who they are, then revoked. */
  async function signIn(code) {
    const res = await fetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ client_id: twitch.clientId, client_secret: twitch.clientSecret, code, grant_type: 'authorization_code', redirect_uri: redirectUri }),
    });
    if (!res.ok) throw new Error(`Twitch sign-in failed: ${res.status}`);
    const { access_token: token } = await res.json();
    try {
      const u = await fetch('https://api.twitch.tv/helix/users', { headers: { 'Client-Id': twitch.clientId, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) });
      if (!u.ok) throw new Error(`Twitch user lookup failed: ${u.status}`);
      return String((await u.json()).data?.[0]?.login || '').toLowerCase();
    } finally {
      fetch('https://id.twitch.tv/oauth2/revoke', { method: 'POST', body: new URLSearchParams({ client_id: twitch.clientId, token }) }).catch(() => {});
    }
  }

  async function searchGames(q) {
    const term = str(q, 80).replace(/["\\;]/g, '');
    if (term.length < 2) return [];
    const res = await fetch('https://api.igdb.com/v4/games', {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      headers: { 'Client-ID': twitch.clientId, Authorization: `Bearer ${await twitch.getToken()}` },
      body: `search "${term}"; fields name,first_release_date,cover.image_id,genres.name; limit 12;`,
    });
    if (!res.ok) throw new Error(`IGDB search failed: ${res.status}`);
    return (await res.json()).map((g) => cleanGame({
      name: g.name,
      cover: g.cover?.image_id ? `${IGDB_IMG}t_cover_big/${g.cover.image_id}.jpg` : null,
      year: g.first_release_date ? new Date(g.first_release_date * 1000).getUTCFullYear() : null,
      genres: (g.genres || []).map((x) => genre(x.name)).slice(0, 2),
    })).filter(Boolean);
  }

  const readJson = (req) => new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', (c) => { size += c.length; if (size > 512_000) { reject(Object.assign(new Error('Too big'), { status: 413 })); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { reject(Object.assign(new Error('Not JSON'), { status: 400 })); } });
    req.on('error', reject);
  });

  /** Returns a response { status, body?, headers? }, or null if the path isn't ours. */
  return async function handle(req, url) {
    const p = url.pathname.replace(/\/$/, '');
    const get = req.method === 'GET' || req.method === 'HEAD';

    // Public: what the homepage shows.
    if (p === '/api/backlog' && get) return state.backlog ? { status: 200, body: state.backlog } : { status: 404, body: { error: 'No backlog saved yet' } };
    if (p === '/api/break' && get) return { status: 200, body: state.override || { mode: 'auto' } };

    if (p === '/api/auth/login' && get) {
      if (!twitch) return { status: 503, body: { error: 'Twitch is not configured' } };
      const st = randomBytes(24).toString('base64url');
      const to = 'https://id.twitch.tv/oauth2/authorize?' + new URLSearchParams({ client_id: twitch.clientId, redirect_uri: redirectUri, response_type: 'code', scope: '', state: st });
      return { status: 302, headers: { Location: to, 'Set-Cookie': cookie('st', st, 600, '/api/auth') } };
    }
    if (p === '/api/auth/callback' && get) {
      const back = (error) => ({ status: 302, headers: { Location: `/admin/${error ? `?error=${error}` : ''}`, 'Set-Cookie': cookie('st', '', 0, '/api/auth') } });
      // The state must match the cookie set when this browser started signing in (stops login forgery).
      if (!twitch || !same(url.searchParams.get('state'), cookies(req.headers.cookie).st) || !url.searchParams.get('code')) return back('failed');
      let login;
      try { login = await signIn(url.searchParams.get('code')); } catch { return back('failed'); }
      if (!login) return back('failed');
      const sid = randomBytes(32).toString('base64url');
      state.sessions[hash(sid)] = { login, expires: now() + 30 * DAY };
      // Anyone can sign in, so cap what's kept: drop the sessions closest to expiring first.
      const all = Object.entries(state.sessions);
      if (all.length > 500) all.sort((a, b) => a[1].expires - b[1].expires).slice(0, all.length - 500).forEach(([k]) => delete state.sessions[k]);
      await persist();
      const r = back('');
      if (!admins.includes(login)) r.headers.Location = '/';
      r.headers['Set-Cookie'] = [r.headers['Set-Cookie'], cookie('sid', sid, 30 * 86_400)];
      return r;
    }

    if (!p.startsWith('/api/admin/') && p !== '/api/auth/logout') return null;

    // Writes must come from our own pages: same-site cookie, JSON body, and a matching Origin when the browser sends one.
    if (!get) {
      const origin = req.headers.origin;
      if (origin && origin !== siteUrl) return { status: 403, body: { error: 'Wrong origin' } };
      if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return { status: 415, body: { error: 'Send JSON' } };
    }
    if (p === '/api/auth/logout' && req.method === 'POST') {
      const sid = cookies(req.headers.cookie).sid;
      if (sid && state.sessions[hash(sid)]) { delete state.sessions[hash(sid)]; await persist(); }
      return { status: 200, body: { ok: true }, headers: { 'Set-Cookie': cookie('sid', '', 0) } };
    }

    const login = who(req);
    if (p === '/api/admin/me' && get) return login ? { status: 200, body: { login, admin: admins.includes(login) } } : { status: 401, body: { error: 'Not signed in' } };
    if (!login) return { status: 401, body: { error: 'Not signed in' } };
    if (!admins.includes(login)) return { status: 403, body: { error: 'Only elkz can change the site' } };

    try {
      if (p === '/api/admin/games' && get) return { status: 200, body: { games: await searchGames(url.searchParams.get('q')) } };
      if (p === '/api/admin/backlog' && req.method === 'POST') {
        state.backlog = cleanBacklog(await readJson(req));
        await persist();
        return { status: 200, body: state.backlog };
      }
      if (p === '/api/admin/break' && req.method === 'POST') {
        state.override = cleanBreak(await readJson(req));
        await persist();
        return { status: 200, body: state.override };
      }
    } catch (err) {
      return { status: err.status || 502, body: { error: err.message } };
    }
    return { status: 404, body: { error: 'Not found' } };
  };
}
