# notelkz.net

A one-page hub for **elkz** on Twitch: live status, countdown to the next stream, schedule, setup, game tracker, Wall of Fame, socials and Spotify now playing.

```
web/                 the site (nginx serves this folder)
  index.html, app.css, app.js
  data/              ← edit these to change what the page sections show
    setup.json         Setup section
    fame.json          Wall of Fame (only used when StreamElements is not set up)
services/core/       small Node service (no dependencies): reads Twitch, Spotify, StreamElements and Logged & Loaded, serves /api
deploy/              nginx config, systemd unit, update script
```

## How it works

- The page asks `/api/status`, `/api/schedule` and `/api/music` every minute. The core service polls Twitch (live status every minute, schedule every 10 minutes) and Spotify (every 30 seconds) and keeps the results in memory, so visitors never hit those APIs directly and no keys reach the browser.
- **Game Tracker** shows your public **Stream games** list from Logged & Loaded, in your order, under the list's own name. The service fetches it every 5 minutes and keeps the last good copy (also saved to disk), so the section never breaks if Logged & Loaded is down. Reorder or edit the list on Logged & Loaded and the site follows within about 5 minutes. To show a different public list, set `BACKLOGGED_FEED_URL` in `services/core/.env` (see `.env.example`). If the list is renamed or made private, the site keeps the last copy and `/api/health` says what's wrong.
- **Page layout:** the stream status leads; below it the page scrolls through Top clips (your most-viewed Twitch clips, plus past broadcasts if you keep VODs), Schedule, Community (Zero Lives Left and the Wall of Fame), Setup and Game Tracker. The clips section hides itself when there are none.
- **Wall of Fame** shows your StreamElements all-time and monthly top tipper, top cheerer and top sub gifter, refreshed every 5 minutes. Set `STREAMELEMENTS_CHANNEL_ID` and `STREAMELEMENTS_JWT` in `.env`; without them the section falls back to `web/data/fame.json`.
- **Now playing** comes from Spotify (free account is fine). Set it up once with the steps in `.env.example`.
- The page picks its state by itself: **live**, **next stream** (countdown), **nothing scheduled**, or **holiday**.
- **Holiday** (on a break) turns on when your Twitch schedule is in vacation mode, or with the break switch on the server:
  `sudo /var/www/notelkz/deploy/break.sh 2026-12-28 "Optional message"` (the date shows a countdown; leave it out if you don't know). `sudo /var/www/notelkz/deploy/break.sh off` goes back to normal. The page notices within a minute.
- Optional: with Discord settings in `.env`, the service also mirrors your Twitch schedule into Discord events and posts new clips to a channel (see `services/core/.env.example`).

## Editing

Edit any file in `web/data/` on GitHub (pencil icon → commit), then on the server:

```bash
sudo /var/www/notelkz/deploy/update.sh
```

Or edit directly on the server with `nano /var/www/notelkz/web/data/setup.json`; it shows on the next page load. (Commit the same change on GitHub too, or the next `git pull` will complain.)

Preview any state without being live: `/?demo=offline`, `/?demo=live`, `/?demo=holiday`, `/?demo=twitch-holiday`.

## Server setup (once)

```bash
git clone https://github.com/elkz/notelkz /var/www/notelkz
cp /var/www/notelkz/services/core/.env.example /var/www/notelkz/services/core/.env   # fill in TWITCH_*, SPOTIFY_* and STREAMELEMENTS_*
chmod 644 /var/www/notelkz/services/core/.env
cp /var/www/notelkz/deploy/notelkz-core.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now notelkz-core
cp /var/www/notelkz/deploy/notelkz.net.conf /etc/nginx/sites-available/notelkz.net
ln -s /etc/nginx/sites-available/notelkz.net /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d notelkz.net -d www.notelkz.net
```

Service tests: `cd services/core && node --test`.

`P22UNDERGROUND.TTF` is a commercial webfont and this repository is public; the site doesn't use it.
