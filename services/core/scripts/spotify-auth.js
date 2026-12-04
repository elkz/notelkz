// One-time Spotify sign-in: prints the SPOTIFY_REFRESH_TOKEN for .env.
// Run on a computer with a browser:  node --env-file=.env scripts/spotify-auth.js
// The Spotify app's Redirect URI must be exactly http://127.0.0.1:8888/callback
import http from 'node:http';
import { randomBytes } from 'node:crypto';

const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) throw new Error('Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env first.');
const redirect = 'http://127.0.0.1:8888/callback';
const state = randomBytes(16).toString('hex');

const auth = new URL('https://accounts.spotify.com/authorize');
auth.search = new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: redirect, state, scope: 'user-read-currently-playing user-read-recently-played' });
console.log(`Open this link and allow access:\n\n${auth}\n`);

const server = http.createServer(async (req, res) => {
  const q = new URL(req.url, redirect).searchParams;
  if (!q.has('code') && !q.has('error')) return res.writeHead(404).end();
  if (q.get('state') !== state || !q.get('code')) {
    res.end('Sign-in failed. Check the terminal.');
    console.error('Failed:', q.get('error') || 'state mismatch');
    return server.close();
  }
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirect }),
  });
  const j = await r.json();
  res.end(r.ok ? 'Done. You can close this tab.' : 'Token exchange failed. Check the terminal.');
  console.log(r.ok ? `Add this line to .env:\n\nSPOTIFY_REFRESH_TOKEN=${j.refresh_token}\n` : `Token exchange failed: ${JSON.stringify(j)}`);
  server.close();
});
server.listen(8888, '127.0.0.1');
