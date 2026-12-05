import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createAdmin, cleanGame, cleanBacklog, cleanBreak, cookies, genre } from '../src/admin.js';

const SITE = 'https://notelkz.net';
const twitch = { clientId: 'cid', clientSecret: 'secret', getToken: async () => 'apptoken' };

/** A fake Twitch: the code 'good' signs in as `login`. Records every call. */
function fakeTwitch(login = 'elkz') {
  const calls = [];
  const fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    if (String(url).endsWith('/oauth2/token')) return opts.body.get('code') === 'good' ? Response.json({ access_token: 'usertoken' }) : new Response('', { status: 400 });
    if (String(url).endsWith('/helix/users')) return Response.json({ data: [{ login }] });
    if (String(url).endsWith('/oauth2/revoke')) return new Response('');
    if (String(url).includes('api.igdb.com')) return Response.json([
      { name: 'Hades II', first_release_date: 1758672000, cover: { image_id: 'co9gg9' }, genres: [{ name: 'Role-playing (RPG)' }, { name: "Hack and slash/Beat 'em up" }] },
      { name: 'No cover game' },
    ]);
    throw new Error(`unexpected fetch ${url}`);
  };
  return { fetch, calls };
}

const req = (method, path, { cookie = '', origin, body, type = 'application/json' } = {}) => {
  const r = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
  r.method = method;
  r.headers = { cookie, ...(origin ? { origin } : {}), ...(body !== undefined ? { 'content-type': type } : {}) };
  return [r, new URL(path, SITE)];
};

function setup(login) {
  const state = {};
  const { fetch, calls } = fakeTwitch(login);
  let saved = 0;
  const handle = createAdmin({ twitch, siteUrl: SITE, admins: ['elkz'], state, persist: async () => { saved++; }, fetch });
  return { handle, state, calls, saved: () => saved };
}

/** Runs the whole sign-in and returns the session cookie. */
async function signIn(handle, code = 'good') {
  const start = await handle(...req('GET', '/api/auth/login'));
  assert.equal(start.status, 302);
  const st = new URL(start.headers.Location).searchParams.get('state');
  assert.match(start.headers['Set-Cookie'], /^st=.+HttpOnly; Secure; SameSite=Lax/);
  return handle(...req('GET', `/api/auth/callback?code=${code}&state=${st}`, { cookie: `st=${st}` }));
}

test('admin: signing in with Twitch as the channel owner gives a session cookie', async () => {
  const { handle, calls } = setup('elkz');
  const r = await signIn(handle);
  assert.equal(r.headers.Location, '/admin/');
  const sid = cookies(r.headers['Set-Cookie'][1].split(';')[0]).sid;
  assert.ok(sid && sid.length > 30);
  const me = await handle(...req('GET', '/api/admin/me', { cookie: `sid=${sid}` }));
  assert.deepEqual(me, { status: 200, body: { login: 'elkz', admin: true } });
  assert.ok(calls.some((c) => c.url.endsWith('/oauth2/revoke')), 'the user token is thrown away after the lookup');
  assert.equal(calls.find((c) => c.url.endsWith('/oauth2/token')).opts.body.get('redirect_uri'), 'https://notelkz.net/api/auth/callback');
});

test('admin: anyone can sign in but only admins can edit; a forged or bad sign-in fails', async () => {
  const { handle } = setup('someone_else');
  const r = await signIn(handle);
  assert.equal(r.headers.Location, '/');
  const cookie = r.headers['Set-Cookie'][1].split(';')[0];
  assert.deepEqual((await handle(...req('GET', '/api/admin/me', { cookie }))).body, { login: 'someone_else', admin: false });
  assert.equal((await handle(...req('POST', '/api/admin/break', { cookie, body: '{"on":true}', origin: SITE }))).status, 403);
  const ok = setup('elkz');
  assert.equal((await signIn(ok.handle, 'bad')).headers.Location, '/admin/?error=failed');
  // state from another browser (no matching cookie) is rejected before Twitch is even asked
  const forged = await ok.handle(...req('GET', '/api/auth/callback?code=good&state=abc', { cookie: 'st=xyz' }));
  assert.equal(forged.headers.Location, '/admin/?error=failed');
});

test('admin: edits need a session, JSON, and our own origin', async () => {
  const { handle, state, saved } = setup('elkz');
  const body = { stream: [{ name: 'Hades II' }], all: [] };
  assert.equal((await handle(...req('POST', '/api/admin/backlog', { body }))).status, 401);
  const sid = cookies((await signIn(handle)).headers['Set-Cookie'][1].split(';')[0]).sid;
  const cookie = `sid=${sid}`;
  assert.equal((await handle(...req('POST', '/api/admin/backlog', { cookie, body, origin: 'https://evil.example' }))).status, 403);
  assert.equal((await handle(...req('POST', '/api/admin/backlog', { cookie, body, type: 'text/plain' }))).status, 415);
  assert.equal((await handle(...req('POST', '/api/admin/backlog', { cookie, body: '{nope' }))).status, 400);
  const before = saved();
  const r = await handle(...req('POST', '/api/admin/backlog', { cookie, body, origin: SITE }));
  assert.equal(r.status, 200);
  assert.deepEqual(state.backlog.stream, [{ name: 'Hades II' }]);
  assert.equal(saved(), before + 1);
  // the public route now serves it
  assert.deepEqual((await handle(...req('GET', '/api/backlog'))).body.stream, [{ name: 'Hades II' }]);
  // signing out ends the session
  await handle(...req('POST', '/api/auth/logout', { cookie, body: {} }));
  assert.equal((await handle(...req('GET', '/api/admin/me', { cookie }))).status, 401);
});

test('admin: the break switch saves and shows publicly', async () => {
  const { handle } = setup('elkz');
  assert.deepEqual((await handle(...req('GET', '/api/break'))).body, { mode: 'auto' });
  const cookie = `sid=${cookies((await signIn(handle)).headers['Set-Cookie'][1].split(';')[0]).sid}`;
  await handle(...req('POST', '/api/admin/break', { cookie, body: { on: true, until: '2026-12-28', message: 'Christmas' } }));
  assert.deepEqual((await handle(...req('GET', '/api/break'))).body, { mode: 'holiday', holiday: { until: '2026-12-28', message: 'Christmas' } });
});

test('admin: game search maps IGDB results to covers, years and short genres', async () => {
  const { handle } = setup('elkz');
  const cookie = `sid=${cookies((await signIn(handle)).headers['Set-Cookie'][1].split(';')[0]).sid}`;
  const r = await handle(...req('GET', '/api/admin/games?q=hades', { cookie }));
  assert.deepEqual(r.body.games, [
    { name: 'Hades II', cover: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co9gg9.jpg', year: 2025, genres: ['RPG', 'Hack and slash'] },
    { name: 'No cover game' },
  ]);
});

test('admin: saved games are cleaned', () => {
  assert.equal(cleanGame({ name: '   ' }), null);
  assert.deepEqual(cleanGame({ name: ' Hades  II ', cover: 'https://evil.example/x.jpg', year: '2025', genres: ['RPG', 5, 'A', 'B', 'C'], extra: 1 }), { name: 'Hades II', genres: ['RPG', 'A', 'B'] });
  assert.throws(() => cleanBacklog({ stream: [] }), /Send/);
  assert.deepEqual(cleanBreak({ on: true, until: 'next week' }), { mode: 'holiday', holiday: { until: '', message: '' } });
  assert.deepEqual(cleanBreak({ on: false }), { mode: 'auto' });
  assert.equal(genre('Turn-based strategy (TBS)'), 'Turn-based strategy');
});

test('admin: the HTTP server lets POSTs and cookies through for admin routes only', async () => {
  const { createServer } = await import('../src/server.js');
  const { handle } = setup('elkz');
  const server = createServer({ status: { live: false } }, () => ({ ok: true }), handle).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const login = await fetch(`${base}/api/auth/login`, { redirect: 'manual' });
    assert.equal(login.status, 302);
    assert.match(login.headers.get('set-cookie'), /^st=/);
    assert.equal((await fetch(`${base}/api/admin/backlog`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401);
    assert.equal((await fetch(`${base}/api/status`, { method: 'POST' })).status, 405);
    assert.deepEqual(await (await fetch(`${base}/api/status`)).json(), { live: false });
  } finally { server.close(); }
});

test('admin: a sign-in survives a restart, and only a hash of the session id is stored', async () => {
  const { handle, state } = setup('elkz');
  const sid = cookies((await signIn(handle)).headers['Set-Cookie'][1].split(';')[0]).sid;
  assert.equal(Object.keys(state.sessions).length, 1);
  assert.ok(!JSON.stringify(state).includes(sid), 'the raw session id is not in the state file');
  // "restart": a new handler over the same saved state
  const again = createAdmin({ twitch, siteUrl: SITE, admins: ['elkz'], state, persist: async () => {}, fetch: fakeTwitch().fetch });
  assert.deepEqual((await again(...req('GET', '/api/admin/me', { cookie: `sid=${sid}` }))).body, { login: 'elkz', admin: true });
  // expired sessions are dropped on start
  const later = createAdmin({ twitch, siteUrl: SITE, admins: ['elkz'], state, persist: async () => {}, now: () => Date.now() + 31 * 86_400_000 });
  assert.equal(Object.keys(state.sessions).length, 0);
  assert.equal((await later(...req('GET', '/api/admin/me', { cookie: `sid=${sid}` }))).status, 401);
});
