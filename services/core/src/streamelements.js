// StreamElements session stats for the Wall of Fame drawer. The JWT stays on the server;
// only names and amounts reach the page.
const API = 'https://api.streamelements.com/kappa/v2/sessions/';

// Session keys shown on the wall, in order. Tip amounts are in the channel's currency.
const ROWS = [
  { key: 'tip-alltime-top-donator', title: 'Top tipper', kind: 'money' },
  { key: 'tip-monthly-top-donator', title: "This month's top tipper", kind: 'money' },
  { key: 'cheer-alltime-top-donator', title: 'Top cheerer', kind: 'bits' },
  { key: 'subscriber-alltime-gifter', title: 'Top sub gifter', kind: 'gifts' },
];

const text = (v, max = 40) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Turn the sessions response into Wall of Fame entries: { title, name, value }. Empty slots are left out. */
export function parseSession(json, currency = 'GBP') {
  const data = json?.data;
  if (!data || typeof data !== 'object') throw new Error('StreamElements session has no data');
  const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency });
  const value = { money: (n) => money.format(n), bits: (n) => `${n.toLocaleString('en-GB')} bits`, gifts: (n) => `${n} gifted sub${n === 1 ? '' : 's'}` };
  return ROWS.flatMap(({ key, title, kind }) => {
    const name = text(data[key]?.name);
    const amount = Number(data[key]?.amount);
    return name && amount > 0 ? [{ title, name, value: value[kind](amount) }] : [];
  });
}

export async function fetchFame({ channelId, token, currency, fetch = globalThis.fetch }) {
  const res = await fetch(API + encodeURIComponent(channelId), {
    headers: { accept: 'application/json', authorization: `Bearer ${token}`, 'user-agent': 'notelkz.net/1.0' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`StreamElements failed: ${res.status}`);
  return { entries: parseSession(await res.json(), currency) };
}
