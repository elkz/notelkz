# notelkz.net

A one-page hub for **elkz** on Twitch: live status, countdown to the next stream, schedule, setup, game tracker, Wall of Fame, socials and Spotify now playing.

```
web/                 the site (nginx serves this folder)
  index.html, app.css, app.js
  data/              ← edit these to change what the page sections show
    setup.json         Setup section
    fame.json          Wall of Fame (only used when StreamElements is not set up)
services/core/       small Node service (no dependencies): reads Twitch, Spotify and StreamElements, serves /api
deploy/              nginx config, systemd unit, update script
```

## How it works

- The page asks `/api/status`, `/api/schedule` and `/api/music` every minute. The core service polls Twitch (live status every minute, schedule every 10 minutes) and Spotify (every 30 seconds) and keeps the results in memory, so visitors never hit those APIs directly and no keys reach the browser.
- **Backlog**: `stream` (what's coming up on stream, shown as big numbered covers) and `all` (the whole backlog, folded away with search and genre filters). Edit both on **notelkz.net/admin**. Until the first save there, the site shows the starter list in `web/data/backlog.json`.
- **Page layout:** the stream status leads; below it the page scrolls through Top clips (your most-viewed Twitch clips, plus past broadcasts if you keep VODs), Schedule, Community (Zero Lives Left and the Wall of Fame), Setup and Game Tracker. The clips section hides itself when there are none.
- **Wall of Fame** shows your StreamElements all-time and monthly top tipper, top cheerer and top sub gifter, refreshed every 5 minutes. Set `STREAMELEMENTS_CHANNEL_ID` and `STREAMELEMENTS_JWT` in `.env`; without them the section falls back to `web/data/fame.json`.
- **Now playing** comes from Spotify (free account is fine). Set it up once with the steps in `.env.example`.
- The page picks its state by itself: **live**, **next stream** (countdown), **nothing scheduled**, or **holiday**.
- **On a break** turns on when your Twitch schedule is in vacation mode, or with the switch on **notelkz.net/admin** (optional return date, which shows a countdown, and message).
- **notelkz.net/admin**: sign in with Twitch (anyone can sign in from the footer; only the accounts in `ADMIN_LOGINS`, by default your channel, get the admin page) to edit the backlog, finished games, photos and the break switch. Changes show on the site within a minute. Saved in the service's state file, not in git.
- **Photos**: upload setup photos and photography on /admin. They're shrunk in the browser, saved next to the state file (`/var/lib/notelkz/uploads`) and served at `/api/media/`. Back that folder up with the state file.
- **Finished games**: press Finished on /admin; the site shows this year's, newest first.
- **Live**: when you're live, the top of the page becomes your stream with Twitch chat beside it (phones get the player only).
- **On YouTube**: your latest uploads, from the channel's public feed (`YOUTUBE_CHANNEL_ID`). Thumbnails are saved and served by the service.
- **Discord count**: members and online now under Join the Discord, from the public invite (`DISCORD_INVITE`).
- **Sharing**: links to the site show `web/img/share.jpg` as the preview.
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
