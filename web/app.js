// notelkz.net: live status, schedule, clips, the herd, setup and backlog. Data comes from /api (the core service) and /data/*.json.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const el = (t, p = {}, ...k) => { const n = document.createElement(t); for (const [a, v] of Object.entries(p)) a === 'text' ? (n.textContent = v) : a === 'class' ? (n.className = v) : n.setAttribute(a, v); n.append(...k.flat(Infinity).filter((x) => x != null && x !== false)); return n; };
  const L = 'en-GB';
  const fTime = new Intl.DateTimeFormat(L, { hour: '2-digit', minute: '2-digit' });

  /* ---------- data: the core service (/api; the break switch is set on /admin), then demo ---------- */
  const demo = new URLSearchParams(location.search).get('demo');
  const get = (u) => fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
  const at = (d, h, m = 0) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.toISOString(); };
  const DEMO = {
    status: { live: demo === 'live', title: 'First playthrough, no spoilers', game: 'Octopath Traveler 0', viewers: 23, startedAt: new Date(Date.now() - 52 * 6e4).toISOString() },
    schedule: { vacation: demo === 'twitch-holiday' ? { start: at(-2, 0), end: at(9, 0) } : null, segments: [
      { start: at(1, 20, 30), end: at(1, 23, 30), title: 'Story night', game: 'Octopath Traveler 0' },
      { start: at(2, 20, 30), end: at(2, 23, 30), title: 'Horror Friday', game: 'Still Wakes the Deep' },
      { start: at(5, 15), end: at(5, 18), title: 'Weekend run', game: 'Octopath Traveler 0', cancelled: true },
      { start: at(8, 20, 30), end: at(8, 23, 30), title: 'Story night', game: 'Octopath Traveler 0' }] },
    override: demo === 'holiday' ? { mode: 'holiday', holiday: { until: at(12, 0).slice(0, 10), message: '' } } : { mode: 'auto' },
  };
  let status = null, schedule = null, override = { mode: 'auto' };

  async function load() {
    if (demo) { ({ status, schedule, override } = DEMO); music({ configured: true, nowPlaying: true, track: 'Midnight City', artist: 'M83' }); return render(); }
    const [o, s, sc, mu] = await Promise.allSettled([get('/api/break'), get('/api/status'), get('/api/schedule'), get('/api/music')]);
    if (mu.status === 'fulfilled') music(mu.value);
    if (o.status === 'fulfilled') override = o.value;
    if (s.status === 'fulfilled') status = s.value;
    if (sc.status === 'fulfilled') schedule = sc.value;
    render();
  }

  /* ---------- Spotify now playing (via the core service, so the keys stay private) ---------- */
  function music(m) {
    const np = $('[data-np]');
    if (!m || !m.configured || !m.track) { np.hidden = true; return; }
    np.hidden = false;
    $('[data-np-label]').textContent = m.nowPlaying ? 'Now playing' : 'Last played';
    $('[data-np-track]').textContent = m.artist ? `${m.track} · ${m.artist}` : m.track;
    np.title = $('[data-np-track]').textContent;
    if (m.url?.startsWith('https://open.spotify.com/')) np.href = m.url;
  }

  /* ---------- states ---------- */
  let timer = 0;
  const fShort = new Intl.DateTimeFormat(L, { weekday: 'short', day: 'numeric', month: 'short' });
  const fBack = new Intl.DateTimeFormat(L, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const until = (target) => {
    const m = Math.round((target - Date.now()) / 6e4);
    if (m <= 0) return 'Starting now';
    const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    const part = (n, w) => (n ? `${n} ${w}${n === 1 ? '' : 's'}` : '');
    return `In ${[part(d, 'day'), part(h, 'hr'), d ? '' : part(mm, 'min')].filter(Boolean).join(' ')}`;
  };
  function render() {
    clearInterval(timer);
    const upcoming = (schedule?.segments || []).filter((x) => !x.cancelled && new Date(x.start) > new Date());
    const next = upcoming[0];
    const manualHoliday = override?.mode === 'holiday';
    const twitchHoliday = schedule?.vacation && new Date(schedule.vacation.end) > new Date();
    const live = !!status?.live;

    let state = 'unknown';
    if (manualHoliday || (twitchHoliday && !live)) state = 'holiday';
    else if (live) state = 'live';
    else if (next) state = 'next';
    else if (schedule) state = 'none';
    document.body.dataset.state = state;
    show('schedule');

    const T = $('[data-title]'), P = $('[data-text]'), C = $('[data-count]'), W = $('[data-watch-label]');
    C.hidden = true; W.textContent = 'Follow on Twitch';
    $('[data-chip]').textContent = { live: 'live', holiday: 'on a break' }[state] || 'offline';
    $('[data-label]').textContent = { live: 'live now', holiday: 'on a break' }[state] || 'next stream';
    screen(state === 'live');

    if (state === 'holiday') {
      const back = manualHoliday ? (override.holiday?.until ? new Date(`${override.holiday.until}T12:00:00`) : null) : new Date(schedule.vacation.end);
      T.textContent = back ? `Back ${fBack.format(back)}` : 'Back soon';
      P.textContent = override.holiday?.message || 'No streams for a little while. Follow on Twitch and you will hear the moment I am back.';
      if (back) countdown(back);
    } else if (state === 'live') {
      T.textContent = status.game || 'Live on Twitch';
      const mins = status.startedAt ? Math.max(1, Math.round((Date.now() - new Date(status.startedAt)) / 6e4)) : null;
      P.replaceChildren(status.title ? el('strong', { text: status.title }) : '', [mins ? ` · on for ${mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} hr ${mins % 60} min`}` : '', status.viewers != null ? ` · ${status.viewers} watching` : ''].join(''));
      W.textContent = 'Watch live now';
    } else if (state === 'next') {
      const d = new Date(next.start);
      T.textContent = `${fShort.format(d)} · ${fTime.format(d)}`;
      P.replaceChildren(el('strong', { text: next.title || 'Stream' }), next.game ? ` · ${next.game}` : '');
      countdown(d);
    } else if (state === 'none') {
      T.textContent = 'Next stream TBC';
      P.textContent = 'Follow on Twitch and you will hear the moment I go live.';
    } else {
      T.textContent = 'Catch the next stream';
      P.textContent = 'Follow on Twitch to get a notification when I go live.';
    }
  }
  // Live: the stream and its chat take over the top of the page (the player starts muted, so it can autoplay).
  // Built once per live session. Phones get the player only: Twitch's chat is cramped there, and the Watch button opens the app.
  function screen(live) {
    const F = $('[data-frame]'), on = !!F.querySelector('iframe');
    $('[data-top-watch]').textContent = live ? 'Watch live now' : 'Watch the stream';
    if (live === on) return;
    F.hidden = !live;
    const host = location.hostname;
    F.replaceChildren(...(live ? [
      el('div', { class: 'vid' }, el('iframe', { src: `https://player.twitch.tv/?channel=elkz&parent=${host}&muted=true`, title: 'elkz live on Twitch', allow: 'autoplay; fullscreen', allowfullscreen: '' })),
      el('iframe', { class: 'chat', src: `https://www.twitch.tv/embed/elkz/chat?parent=${host}&darkpopout`, title: 'Twitch chat' }),
    ] : []));
  }
  function countdown(target) {
    const C = $('[data-count]'); C.hidden = false;
    const tick = () => { C.textContent = until(target); if (target - Date.now() <= 0) { clearInterval(timer); setTimeout(load, 30000); } };
    tick(); timer = setInterval(tick, 30000);
  }

  /* ---------- sections ---------- */
  // The backlog is edited on /admin: 'stream' (what's coming up on stream) and 'all' (everything).
  let BACKLOG = null;
  let SETUP = [], FAME = null, PHOTOS = { setup: [], gallery: [] };
  /* Photos uploaded on /admin. Each opens full size in a viewer. */
  const snaps = (list, lead) => el('ul', { class: lead && list.length > 2 ? 'snaps snaps--lead' : 'snaps' }, list.map((p) => el('li', {},
    el('button', { type: 'button', class: 'snap', 'data-full': `/api/media/${p.file}`, 'data-caption': p.caption || '', 'aria-label': p.caption ? `Open photo: ${p.caption}` : 'Open photo' },
      el('img', { src: `/api/media/${p.file}`, alt: p.caption || '', loading: 'lazy', width: p.w || null, height: p.h || null }), p.caption ? el('span', { text: p.caption }) : null))));
  const https = (u, prefix = 'https://') => (typeof u === 'string' && u.startsWith(prefix) ? u : null);
  const views = {
    schedule: () => {
      if (document.body.dataset.state === 'holiday') return el('p', { class: 'empty', text: 'On a break, so nothing is scheduled right now.' });
      const list = (schedule?.segments || []).filter((x) => new Date(x.end || x.start) > new Date());
      if (!list.length) return el('p', { class: 'empty', text: schedule ? 'Nothing scheduled yet. Follow on Twitch to get a notification when I go live.' : 'Loading the schedule from Twitch.' });
      return el('ol', { class: 'dates' }, list.map((x) => { const d = new Date(x.start); return el('li', { class: x.cancelled ? 'off' : '' },
        el('span', { class: 'd', text: fShort.format(d) }), el('span', { class: 't', text: fTime.format(d) }),
        el('span', {}, el('b', { text: x.title || 'Stream' }), el('small', { text: x.game || 'Game to be announced' }))); }));
    },
    photos: () => PHOTOS.gallery.length ? snaps(PHOTOS.gallery, true) : '',
    setup: () => SETUP.length ? el('div', {}, PHOTOS.setup.length ? snaps(PHOTOS.setup, true) : null, el('div', { class: 'rig' }, SETUP.map((sec) => el('div', {}, el('h3', { text: sec.title }),
      el('dl', {}, sec.items.map((it) => el('div', {}, el('dt', { text: it.label }), el('dd', { text: it.value })))))))) : el('p', { class: 'empty', text: 'Loading the setup.' }),
    games: () => {
      if (!BACKLOG) return el('p', { class: 'empty', text: 'Loading the backlog.' });
      const list = (k) => (Array.isArray(BACKLOG[k]) ? BACKLOG[k] : []).filter((g) => typeof g?.name === 'string' && g.name.trim());
      const stream = list('stream'), all = list('all');
      // This year's finished games, newest first (the admin page adds them to the front).
      const year = String(new Date().getFullYear());
      const done = list('done').filter((g) => typeof g.done === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.done) && g.done.startsWith(year));
      // Nothing to show: hide the section and its link rather than print an apology.
      const none = !stream.length && !all.length && !done.length;
      $('#backlog').hidden = none; $('.jump a[href="#backlog"]').hidden = none;
      if (none) return '';
      return el('div', {},
        stream.length ? [el('h3', { class: 'sub', text: 'Up next on stream' }), el('ol', { class: 'shelf' }, stream.map((g) => el('li', {},
          el('span', { class: 'box' }, igdb(g.cover, 'cover_big') ? el('img', { src: igdb(g.cover, 'cover_big'), alt: '', loading: 'lazy', width: '264', height: '352' }) : el('span', { class: 'nocover', text: g.name })),
          el('b', { text: g.name }), el('small', { text: gameMeta(g) }))))] : null,
        done.length ? [el('h3', { class: 'sub', text: `Finished in ${year}` }), el('ol', { class: 'shelf shelf--done' }, done.map((g) => el('li', {},
          el('span', { class: 'box' }, igdb(g.cover, 'cover_big') ? el('img', { src: igdb(g.cover, 'cover_big'), alt: '', loading: 'lazy', width: '264', height: '352' }) : el('span', { class: 'nocover', text: g.name })),
          el('b', { text: g.name }), el('small', { text: fDateS.format(new Date(`${g.done}T12:00:00`)) }))))] : null,
        all.length ? pile(all) : null);
    },
    fame: () => FAME && FAME.entries?.length ? el('div', {}, FAME.intro ? el('p', { class: 'empty', text: FAME.intro }) : null,
      el('dl', { class: 'credits' }, FAME.entries.map((e) => el('div', {}, el('dt', { text: e.title }), el('dd', {}, e.name, e.note ? el('small', { text: e.note }) : null), el('dd', { text: e.value || '' })))))
      : el('p', { class: 'empty', text: 'Nobody on the wall yet. Tips, cheers and gifted subs land here.' }),
  };
  const show = (k) => $(`[data-sec="${k}"]`).replaceChildren(views[k]() || '');

  // Saved from /admin; until the first save, the starter file in web/data.
  get('/api/backlog').catch(() => get('/data/backlog.json')).then((d) => (BACKLOG = d)).catch(() => (BACKLOG = {})).then(() => show('games'));
  get('/data/setup.json').then((d) => (SETUP = d.sections || [])).catch(() => {}).then(() => show('setup'));
  get('/api/photos').then((d) => {
    PHOTOS = { setup: Array.isArray(d.setup) ? d.setup : [], gallery: Array.isArray(d.gallery) ? d.gallery : [] };
    show('photos');
    if (SETUP.length) show('setup');
    // Once there are photos, the photography card links down to them.
    if (PHOTOS.gallery.length) $('[data-photo-link]').replaceWith(el('a', { class: 'btn btn--line', href: '#photos', text: 'See the photos' }));
  }).catch(() => {});
  get('/api/herd').then((d) => {
    if (!Number.isInteger(d.members)) return;
    const n = (x) => x.toLocaleString(L);
    $('[data-herd]').replaceChildren(`${n(d.members)} in the herd`, ...(Number.isInteger(d.online) ? [' · ', el('b', { text: `${n(d.online)} online now` })] : []));
    $('[data-herd]').hidden = false;
  }).catch(() => {});

  /* The photo viewer: one <dialog>, filled on click. Esc, the backdrop or Close shuts it. */
  const box = el('dialog', { class: 'lightbox', 'aria-label': 'Photo' }, el('img', { alt: '' }), el('div', { class: 'lightbox-row' }, el('p'), el('button', { type: 'button', text: 'Close' })));
  document.body.append(box);
  box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('button')) box.close(); });
  document.addEventListener('click', (e) => {
    const s = e.target.closest('.snap');
    if (!s) return;
    const img = box.querySelector('img');
    img.src = s.dataset.full; img.alt = s.dataset.caption;
    box.querySelector('p').textContent = s.dataset.caption;
    box.showModal();
  });
  // StreamElements via the core service; the hand-edited file only when that isn't set up.
  get('/api/fame').then((d) => (d.configured ? d : Promise.reject())).catch(() => get('/data/fame.json')).then((d) => (FAME = d)).catch(() => {}).then(() => show('fame'));

  /* The whole backlog: folded away, with a search box and genre filters once it's open. */
  const igdb = (u, size) => (https(u, 'https://images.igdb.com/') ? u.replace(/\/t_\w+\//, `/t_${size}/`) : null);
  const gameMeta = (g) => [g.year, ...(Array.isArray(g.genres) ? g.genres : [])].filter(Boolean).join(' · ');
  function pile(all) {
    const counts = {};
    all.forEach((g) => (g.genres || []).forEach((x) => (counts[x] = (counts[x] || 0) + 1)));
    const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 8);
    const rows = all.map((g) => el('li', {}, igdb(g.cover, 'cover_small') ? el('img', { src: igdb(g.cover, 'cover_small'), alt: '', loading: 'lazy', width: '90', height: '128' }) : el('span', { class: 'thumb' }),
      el('span', {}, el('b', { text: g.name }), el('small', { text: gameMeta(g) }))));
    const search = el('input', { type: 'search', placeholder: 'Search the backlog', 'aria-label': 'Search the backlog' });
    const count = el('p', { class: 'pile-count', 'aria-live': 'polite' });
    const chips = ['', ...top].map((x) => el('button', { type: 'button', class: 'chip-f', 'aria-pressed': String(!x), text: x || 'All' }));
    let genre = '';
    const apply = () => {
      const q = search.value.trim().toLowerCase();
      let n = 0;
      rows.forEach((r, i) => { const ok = (!q || all[i].name.toLowerCase().includes(q)) && (!genre || (all[i].genres || []).includes(genre)); r.hidden = !ok; n += ok; });
      count.textContent = n === all.length ? `${n} games` : n ? `${n} of ${all.length} games` : 'No games match that.';
    };
    chips.forEach((c, i) => c.addEventListener('click', () => { genre = i ? top[i - 1] : ''; chips.forEach((b) => b.setAttribute('aria-pressed', String(b === c))); apply(); }));
    search.addEventListener('input', apply);
    apply();
    return el('details', { class: 'pile' },
      el('summary', {}, el('span', { text: 'The whole backlog' }), el('small', { text: `${all.length} games` })),
      el('div', { class: 'pile-tools' }, search, top.length ? el('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by genre' }, chips) : null),
      count, el('ol', { class: 'pile-list' }, rows));
  }

  /* Clips and past broadcasts from the core service. Only Twitch-hosted images and links are used. */
  const tw = (u) => (typeof u === 'string' && /^https:\/\/([a-z0-9-]+\.)*(twitch\.tv|jtvnw\.net)\//.test(u) ? u : null);
  const fDateS = new Intl.DateTimeFormat(L, { day: 'numeric', month: 'short', year: 'numeric' });
  const views$ = (n) => `${Number(n || 0).toLocaleString(L)} view${n === 1 ? '' : 's'}`;
  const hm = (sec) => { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? `${h} hr ${m} min` : `${m} min`; };
  const clip = (x, meta) => el('a', { class: 'clip', href: tw(x.url) || 'https://twitch.tv/elkz', rel: 'noopener' },
    el('span', { class: 'print' }, tw(x.thumbnail) ? el('img', { src: x.thumbnail, alt: '', loading: 'lazy', width: '480', height: '270' }) : null),
    el('b', { text: x.title || 'Untitled clip' }), el('small', { text: meta }));
  /* Clips and past broadcasts play in place: a click swaps the thumbnail for Twitch's player, and the card
     grows to the full width of the grid (animated where the browser can). One at a time; Close shrinks it back.
     Ctrl/middle-click still opens Twitch. */
  let playing = null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const morph = (fn) => (document.startViewTransition && !calm.matches ? document.startViewTransition(fn).finished : Promise.resolve(fn()));
  const stop = () => { if (!playing) return; const { a, box } = playing; playing = null; return morph(() => box.replaceWith(a)).then(() => a.focus({ preventScroll: true })); };
  document.addEventListener('click', (e) => {
    if (e.target.closest('.clip-close')) return stop();
    const a = e.target.closest('a.clip');
    if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const m = a.href.match(/twitch\.tv\/(?:\w+\/clip\/|videos\/)([\w-]+)/), y = a.href.match(/^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/);
    if (!m && !y) return;
    e.preventDefault();
    const host = location.hostname, src = y ? `https://www.youtube-nocookie.com/embed/${y[1]}?autoplay=1&rel=0`
      : a.href.includes('/clip/') ? `https://clips.twitch.tv/embed?clip=${m[1]}&parent=${host}&autoplay=true`
      : `https://player.twitch.tv/?video=v${m[1]}&parent=${host}&autoplay=true`;
    const box = el('div', { class: 'clip clip--playing' }, el('div', { class: 'print playing' }, el('iframe', { src, title: a.querySelector('b').textContent, allow: 'autoplay; fullscreen', allowfullscreen: '' })),
      el('div', { class: 'clip-row' }, el('div', {}, ...[...a.children].slice(1).map((n) => n.cloneNode(true))), el('span', { class: 'clip-btns' }, el('a', { class: 'clip-close', href: a.href, target: '_blank', rel: 'noopener', text: y ? 'Watch on YouTube' : 'Watch on Twitch' }), el('button', { type: 'button', class: 'clip-close', text: 'Close' }))));
    box.style.viewTransitionName = a.style.viewTransitionName;
    const prev = playing;
    playing = { a, box };
    morph(() => { if (prev) prev.box.replaceWith(prev.a); a.replaceWith(box); })
      .then(() => box.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }));
  });

  // YouTube uploads: thumbnails are saved by the core service and served from this site.
  const ytCard = (x) => el('a', { class: 'clip', href: `https://www.youtube.com/watch?v=${x.id}`, rel: 'noopener' },
    el('span', { class: 'print' }, https(x.thumbnail, '/api/media/') ? el('img', { src: x.thumbnail, alt: '', loading: 'lazy', width: '480', height: '270' }) : null),
    el('b', { text: x.title || 'Untitled video' }), el('small', { text: x.published ? fDateS.format(new Date(x.published)) : 'YouTube' }));
  Promise.allSettled([get('/api/clips'), get('/api/videos'), get('/api/youtube')]).then(([c, v, y]) => {
    const clips = (c.value?.clips || []).slice().sort((a, b) => b.views - a.views).slice(0, 6);
    const vods = (v.value?.videos || []).filter((x) => tw(x.thumbnail)).slice(0, 2);
    const yt = (y.value?.videos || []).filter((x) => /^[\w-]{11}$/.test(x.id)).slice(0, 3);
    if (yt.length) { $('[data-yt-head]').hidden = false; $('[data-sec="yt"]').replaceChildren(el('div', { class: 'clip-grid' }, yt.map(ytCard))); }
    if (!clips.length && !vods.length && !yt.length) return $('.jump a[href="#clips"]').remove();
    $('[data-sec="clips"]').replaceChildren(...clips.map((x) => clip(x, `${views$(x.views)} · ${fDateS.format(new Date(x.createdAt))}`)));
    if (vods.length) { $('[data-vods-head]').hidden = false; $('[data-sec="vods"]').replaceChildren(el('div', { class: 'clip-grid' }, vods.map((x) => clip(x, `${hm(x.duration)} · ${fDateS.format(new Date(x.createdAt))}`)))); }
    $('#clips').hidden = false;
    // Each card gets a name so the browser can animate it into its new place when one grows.
    document.querySelectorAll('a.clip').forEach((c, i) => (c.style.viewTransitionName = `clip-${i}`));
    montage(clips.filter((x) => tw(x.thumbnail)).map((x) => x.thumbnail));
    // The about screen's photo column: the three most-watched clip stills.
    $('[data-reel]').replaceChildren(...clips.filter((x) => tw(x.thumbnail)).slice(0, 3).map((x) => el('img', { src: x.thumbnail, alt: '', width: '480', height: '270', loading: 'lazy' })));
    reveal();
  });

  /* Opening screen: clip stills crossfade behind the wordmark every 5 s (one still, no cycling, for reduced motion). */
  function montage(srcs) {
    const M = $('[data-montage]');
    const imgs = srcs.slice(0, 6).map((src, i) => el('img', { src, alt: '', width: '480', height: '272', class: i ? '' : 'on' }));
    M.replaceChildren(...imgs);
    if (imgs.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let n = 0;
    setInterval(() => { if (document.hidden) return; imgs[n].classList.remove('on'); n = (n + 1) % imgs.length; imgs[n].classList.add('on'); }, 5000);
  }

  /* Blurred YouTube loop behind the wordmark, played from 0:10 and sent back there when it ends.
     Skipped for reduced motion: the clip stills show instead. Talks to the player over postMessage, so no YouTube script loads. */
  function bgVideo() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = 'uV0NuIjvbVE', yt = 'https://www.youtube-nocookie.com', start = 10;
    const f = el('iframe', { src: `${yt}/embed/${id}?autoplay=1&mute=1&controls=0&start=${start}&playsinline=1&rel=0&disablekb=1&iv_load_policy=3&enablejsapi=1&origin=${location.origin}`, title: 'Background video', tabindex: '-1', allow: 'autoplay', class: 'bg-video' });
    const send = (msg) => f.contentWindow && f.contentWindow.postMessage(JSON.stringify(msg), yt);
    f.addEventListener('load', () => send({ event: 'listening', id: 1 }));
    addEventListener('message', (e) => {
      if (e.source !== f.contentWindow || e.origin !== yt) return;
      let d; try { d = JSON.parse(e.data); } catch { return; }
      const s = d.info && d.info.playerState;
      if (s === 1) f.classList.add('on');
      if (s === 0) { send({ event: 'command', func: 'seekTo', args: [start, true] }); send({ event: 'command', func: 'playVideo', args: [] }); }
    });
    $('.art').append(f);
  }
  bgVideo();

  /* Sections ease in as they scroll into view. Without JS (or with reduced motion) everything just shows. */
  document.documentElement.classList.add('js');
  const io = 'IntersectionObserver' in window && new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  function reveal() { if (io) document.querySelectorAll('.ph, .about-text, .reel, .band > *, .herd-grid > *, .projects > *, [data-sec]').forEach((n) => n.classList.contains('in') || io.observe(n)); else document.querySelectorAll('.ph, .about-text, .reel, .band > *, .herd-grid > *, .projects > *, [data-sec]').forEach((n) => n.classList.add('in')); }
  reveal();
  // The top bar floats over the opening art, then turns solid.
  const bar = () => { $('.top').classList.toggle('solid', scrollY > 40); $('.totop').classList.toggle('on', scrollY > innerHeight); };
  addEventListener('scroll', bar, { passive: true }); bar();

  load();
  setInterval(() => { if (!document.hidden && !demo) load(); }, 60000);

  /* Footer: "Sign in with Twitch", or who you are, Sign out, and Admin for elkz. */
  if (!demo) get('/api/admin/me').then((me) => {
    const out = el('button', { type: 'button', text: 'Sign out' });
    out.addEventListener('click', () => fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).finally(() => location.reload()));
    $('[data-acct]').replaceChildren(el('span', { text: `Signed in as ${me.login}` }), me.admin ? el('a', { href: '/admin/', text: 'Admin' }) : null, out);
  }).catch(() => {});

  /* A soft orange torch follows the mouse over the dark page. Mouse and trackpad only; off for reduced motion. */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const spot = document.body.appendChild(el('div', { class: 'spot', 'aria-hidden': 'true' }));
    let raf = 0;
    addEventListener('pointermove', (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { spot.style.setProperty('--x', `${e.clientX}px`); spot.style.setProperty('--y', `${e.clientY}px`); spot.classList.add('on'); });
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => spot.classList.remove('on'));
  }
})();
