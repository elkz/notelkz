# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Mainly new people finding elkz for the first time: someone who saw a clip, a TikTok or a Bluesky post and wants to know who this is, what the streams are like and where to follow. Existing viewers also drop by for the next stream time, clips and the setup list.

## Product Purpose

notelkz.net is the personal home of elkz, a Twitch streamer. It introduces them, shows what the streams are like, and sends visitors on to follow. Success is a new visitor doing one or more of: following on Twitch, joining the notelkz Discord, checking out Zero Lives Left, following the socials.

## Positioning

A chill variety gamer (horror, racing, story games; relaxed, chatty streams) who also builds things: elkz built the website and Discord bot for Zero Lives Left [zLL], a UK & EU 21+ gaming community for WARDOGS, Battlefield 6 and more.

## Operating Context

- Twitch channel: twitch.tv/elkz. Discord: dsc.gg/notelkz. Socials: Bluesky (notelkz.net), YouTube, TikTok and Instagram (@notelkz), Throne (elkz).
- Most of the time elkz is offline; the page must stand on its own without a live stream.
- Stream status, schedule (including Twitch vacation mode and a manual holiday mode), top clips, past broadcasts, Wall of Fame (StreamElements), Spotify now playing and the Game Tracker (Logged & Loaded) all arrive live from the core service at /api/*. Setup and fallback Wall of Fame are hand-edited JSON in web/data/.

## Capabilities and Constraints

- Static site served by nginx from web/: index.html, app.css, app.js. No build step, vanilla JS, no third-party scripts.
- Strict CSP: scripts, styles and fonts from the same origin only; images from self, images.igdb.com and Twitch CDNs.
- States the page must handle: live, next stream (countdown), nothing scheduled, holiday/break, and data unavailable. Any feed can be empty or failing.
- Demo states: /?demo=offline, live, holiday, twitch-holiday.

## Brand Commitments

- Name: notelkz (site and handles), elkz on Twitch. Avatar at web/img/avatar-96.* and avatar-300.png; offline art at web/img/offline.jpg.
- P22 Underground (P22UNDERGROUND.TTF in the repo) is a commercial font and must not be served on the site.
- Look: full-screen moments in the style of timthetatman.com (style only: none of his logos or art). Black and knit charcoal, elkz antler orange (#f0701a), never neon yellow; square corners; diagonal cuts between sections; huge Saira Condensed capitals with Roboto Mono for everything else. Opens on the full-bleed elkz offline art (or the live player). No giant standalone wordmark.
- Voice: Matt's own Twitch bio, first person, casual, British English ("full-time idiot, part-time streamer"). The Discord community is "the herd".

## Evidence on Hand

- Real: Twitch clips with thumbnails (e.g. Resident Evil 7 and Outlast jump scares, racing), setup list in web/data/setup.json, Zero Lives Left facts from its README, social links.
- Brand kit renders in brand/ (backgrounds and panels).
- Not available: photos of elkz beyond the avatar, follower counts or stats to quote, testimonials. Do not invent any of these.

## Product Principles

1. Works fully when offline: the page is about elkz, with the stream as one part, not a waiting room.
2. Show, don't describe: real clips, real setup, real community beat adjectives.
3. Every path ends at a follow: Twitch, Discord, zLL or socials, never a dead end.
4. Live data degrades quietly: an empty or failing feed hides or says so plainly, never breaks the layout.

## Accessibility & Inclusion

WCAG AA contrast, full keyboard use, and reduced-motion support (the current site already honours prefers-reduced-motion).
