// Spotify "now playing" for the site footer. Client secret and refresh token stay on the server.
// Get the refresh token once with: node scripts/spotify-auth.js
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const API = 'https://api.spotify.com/v1/me/player/';

/** Reduce a Spotify track object to what the page needs. */
function track(t, nowPlaying, playedAt = null) {
  if (!t?.name) return { track: null };
  return {
    nowPlaying,
    track: t.name,
    artist: (t.artists || []).map((a) => a.name).filter(Boolean).join(', ') || null,
    url: t.external_urls?.spotify || null,
    image: t.album?.images?.[1]?.url || t.album?.images?.[0]?.url || null,
    playedAt,
  };
}

/** currently-playing (body, or null for 204) and recently-played responses → { nowPlaying, track, artist, url, image, playedAt }. */
export function parsePlayer(current, recent) {
  if (current?.is_playing && current.item) return track(current.item, true);
  const last = recent?.items?.[0];
  return track(last?.track, false, last?.played_at || null);
}

export class SpotifyClient {
  constructor({ clientId, clientSecret, refreshToken, fetch = globalThis.fetch }) {
    Object.assign(this, { clientId, clientSecret, refreshToken, fetch, token: null, expires: 0 });
  }

  async accessToken() {
    if (this.token && Date.now() < this.expires) return this.token;
    const res = await this.fetch(TOKEN_URL, {
      method: 'POST',
      headers: { authorization: `Basic ${Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: this.refreshToken }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Spotify token refresh failed: ${res.status} ${await res.text()}`);
    const j = await res.json();
    this.token = j.access_token;
    this.expires = Date.now() + (j.expires_in - 60) * 1000;
    if (j.refresh_token) this.refreshToken = j.refresh_token; // Spotify may rotate it
    return this.token;
  }

  async get(path) {
    const res = await this.fetch(API + path, { headers: { authorization: `Bearer ${await this.accessToken()}` }, signal: AbortSignal.timeout(10_000) });
    if (res.status === 204) return null; // nothing playing
    if (!res.ok) throw new Error(`Spotify ${path} failed: ${res.status}`);
    return res.json();
  }

  async nowPlaying() {
    const current = await this.get('currently-playing');
    if (current?.is_playing && current.item) return parsePlayer(current, null);
    return parsePlayer(current, await this.get('recently-played?limit=1'));
  }
}
