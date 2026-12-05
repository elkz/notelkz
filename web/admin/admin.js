// notelkz.net/admin: sign in with Twitch, then edit the backlog and the stream break.
// Talks to the core service at /api/admin/*. Every change saves straight away.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (t, p = {}, ...k) => {
    const n = document.createElement(t);
    for (const [a, v] of Object.entries(p)) if (v == null) continue; else if (a === 'text') n.textContent = v; else if (a === 'class') n.className = v; else n.setAttribute(a, v);
    n.append(...k.flat(Infinity).filter((x) => x != null && x !== false));
    return n;
  };
  const api = async (path, body) => {
    const r = await fetch(path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(json.error || `Error ${r.status}`), { status: r.status });
    return json;
  };
  const view = (name) => document.querySelectorAll('[data-view]').forEach((v) => (v.hidden = v.dataset.view !== name));

  /* ---------- a small message in the corner, with an optional Undo ---------- */
  let toastTimer = 0;
  function toast(text, undo) {
    const t = $('[data-toast]');
    t.replaceChildren(el('span', { text }), undo ? el('button', { type: 'button', text: 'Undo' }) : null);
    if (undo) t.querySelector('button').addEventListener('click', () => { t.hidden = true; undo(); });
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), undo ? 8000 : 3000);
  }

  /* ---------- sign in ---------- */
  const ERRORS = { 'not-allowed': 'That Twitch account isn’t allowed in here.', failed: 'Signing in with Twitch didn’t work. Try again.' };
  async function start() {
    const error = new URLSearchParams(location.search).get('error');
    if (error) history.replaceState(null, '', '/admin/');
    try {
      const me = await api('/api/admin/me');
      if (!me.admin) throw Object.assign(new Error(), { status: 403 });
      $('[data-who]').textContent = `Signed in as ${me.login}`;
      $('[data-who]').hidden = $('[data-signout]').hidden = false;
      view('app');
      loadBreak();
      loadGames();
    } catch (err) {
      view('signin');
      const msg = ERRORS[err.status === 403 ? 'not-allowed' : error] || (err.status === 401 ? '' :'The site’s service isn’t answering right now. Try again in a minute.');
      $('[data-error]').textContent = msg;
      $('[data-error]').hidden = !msg;
    }
  }
  $('[data-signout]').addEventListener('click', async () => { await api('/api/auth/logout', {}).catch(() => {}); location.reload(); });

  /* ---------- stream break ---------- */
  const fLong = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const form = $('[data-break]');
  function showBreak(b) {
    const on = b.mode === 'holiday';
    form.on.checked = on;
    form.until.value = b.holiday?.until || '';
    form.message.value = b.holiday?.message || '';
    const until = on && b.holiday?.until ? ` until ${fLong.format(new Date(`${b.holiday.until}T12:00:00`))}` : '';
    $('[data-break-now]').textContent = on ? `On: the site says you're on a break${until}.` : 'Off: the site follows Twitch as normal.';
    $('[data-break-now]').classList.toggle('on', on);
    form.querySelector('.a-fields').classList.toggle('off', !form.on.checked);
  }
  const loadBreak = () => api('/api/break').then(showBreak).catch(() => showBreak({ mode: 'auto' }));
  form.on.addEventListener('change', () => form.querySelector('.a-fields').classList.toggle('off', !form.on.checked));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      showBreak(await api('/api/admin/break', { on: form.on.checked, until: form.until.value, message: form.message.value }));
      toast(form.on.checked ? 'Break is on. The site updates within a minute.' : 'Break is off.');
    } catch (err) { toast(`Couldn't save: ${err.message}`); }
  });

  /* ---------- backlog ---------- */
  let data = { stream: [], all: [] };
  const key = (g) => g.name.toLowerCase();
  const has = (list, g) => data[list].some((x) => key(x) === key(g));
  const thumb = (g) => (g.cover ? el('img', { src: g.cover.replace(/\/t_\w+\//, '/t_cover_small/'), alt: '', width: '45', height: '64', loading: 'lazy' }) : el('span', { class: 'a-nocover' }));
  const meta = (g) => [g.year, ...(g.genres || [])].filter(Boolean).join(' · ');

  async function loadGames() {
    try { data = await api('/api/backlog'); } catch { data = await api('/data/backlog.json').catch(() => ({})); }
    data = { stream: data.stream || [], all: data.all || [] };
    draw();
  }

  let saving = Promise.resolve();
  function save(message, before) {
    draw();
    saving = saving.then(() => api('/api/admin/backlog', { stream: data.stream, all: data.all }))
      .then(() => toast(message, before ? () => { data = before; save('Undone.'); } : null))
      .catch((err) => toast(err.status === 401 ? 'You’ve been signed out. Reload the page and sign in again.' : `Couldn't save: ${err.message}`));
  }
  const change = (message, fn) => { const before = structuredClone(data); fn(); save(message, before); };

  function draw() {
    for (const list of ['stream', 'all']) {
      $(`[data-n="${list}"]`).textContent = `${data[list].length} game${data[list].length === 1 ? '' : 's'}`;
      const q = list === 'all' ? $('[data-filter]').value.trim().toLowerCase() : '';
      const rows = data[list].map((g, i) => (q && !key(g).includes(q) ? null : el('li', {}, thumb(g),
        el('span', { class: 'a-name' }, el('b', { text: g.name }), el('small', { text: meta(g) })),
        el('span', { class: 'a-acts' },
          list === 'stream' ? [
            el('button', { type: 'button', class: 'a-icon', 'aria-label': `Move ${g.name} up`, 'data-act': 'up', 'data-i': i, disabled: i === 0 ? '' : null, text: '↑' }),
            el('button', { type: 'button', class: 'a-icon', 'aria-label': `Move ${g.name} down`, 'data-act': 'down', 'data-i': i, disabled: i === data.stream.length - 1 ? '' : null, text: '↓' }),
          ] : has('stream', g) ? el('span', { class: 'a-pill', text: 'Up next' }) : el('button', { type: 'button', class: 'a-btn', 'data-act': 'next', 'data-i': i, text: '+ Up next' }),
          el('button', { type: 'button', class: 'a-icon a-remove', 'aria-label': `Remove ${g.name}`, 'data-act': 'remove', 'data-list': list, 'data-i': i, text: '×' })))));
      const shown = rows.filter(Boolean);
      $(`ol[data-list="${list}"]`).replaceChildren(...(shown.length ? shown : [el('li', { class: 'a-empty', text: q ? 'No games match that.' : list === 'stream' ? 'Nothing up next yet. Search above to add one.' : 'Your backlog is empty. Search above to add games.' })]));
    }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const i = Number(b.dataset.i), act = b.dataset.act;
    if (act === 'up' || act === 'down') {
      const j = act === 'up' ? i - 1 : i + 1;
      change('Order saved.', () => { const s = data.stream; [s[i], s[j]] = [s[j], s[i]]; });
      requestAnimationFrame(() => $(`ol[data-list="stream"] [data-act="${act}"][data-i="${j}"]`)?.focus());
    }
    if (act === 'next') { const g = data.all[i]; change(`${g.name} is up next on stream.`, () => data.stream.push(g)); }
    if (act === 'remove') { const list = b.dataset.list, g = data[list][i]; change(`Removed ${g.name}${list === 'stream' ? ' from up next' : ''}.`, () => data[list].splice(i, 1)); }
    if (act === 'add') {
      const g = JSON.parse(b.dataset.game), list = b.dataset.list;
      if (has(list, g)) return toast(`${g.name} is already there.`);
      change(`Added ${g.name}${list === 'stream' ? ' to up next' : ' to your backlog'}.`, () => { data[list].push(g); if (list === 'stream' && !has('all', g)) data.all.push(g); });
      results(lastResults);
    }
  });
  $('[data-filter]').addEventListener('input', draw);

  /* ---------- game search (IGDB, through the service) ---------- */
  let lastResults = [], searchTimer = 0, asked = '';
  const addButtons = (g) => ['stream', 'all'].map((list) => has(list, g)
    ? el('span', { class: 'a-pill', text: list === 'stream' ? 'Up next' : 'In backlog' })
    : el('button', { type: 'button', class: 'a-btn', 'data-act': 'add', 'data-list': list, 'data-game': JSON.stringify(g), text: list === 'stream' ? '+ Up next' : '+ Backlog' }));
  function results(games, q = asked) {
    lastResults = games;
    const own = q && !games.some((g) => g.name.toLowerCase() === q.toLowerCase()) ? { name: q } : null;
    $('[data-results]').replaceChildren(...[
      ...games.map((g) => el('li', {}, thumb(g), el('span', { class: 'a-name' }, el('b', { text: g.name }), el('small', { text: meta(g) })), el('span', { class: 'a-acts' }, addButtons(g)))),
      own ? el('li', { class: 'a-own' }, el('span', { class: 'a-name' }, el('b', { text: `“${own.name}”` }), el('small', { text: 'Not in the list? Add it as typed, without a cover.' })), el('span', { class: 'a-acts' }, addButtons(own))) : null].filter(Boolean));
  }
  $('[data-q]').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    const q = e.target.value.trim();
    if (q.length < 2) { asked = ''; return results([]); }
    searchTimer = setTimeout(async () => {
      asked = q;
      try { const r = await api(`/api/admin/games?q=${encodeURIComponent(q)}`); if (asked === q) results(r.games, q); }
      catch (err) { if (asked === q) { results([], q); toast(`Search didn't work: ${err.message}`); } }
    }, 300);
  });

  start();
})();
