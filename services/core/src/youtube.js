// Latest YouTube uploads from the channel's public feed (no API key needed).
const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** The feed's XML -> [{ id, title, published }], newest first. */
export function parseFeed(xml, limit = 6) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    id: /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(e)?.[1],
    title: unxml(/<title>([\s\S]*?)<\/title>/.exec(e)?.[1] || '').trim(),
    published: /<published>([^<]+)<\/published>/.exec(e)?.[1] || null,
  })).filter((v) => v.id).map((v) => ({ ...v, title: v.title.replace(/_\d{14}$/, '') })).slice(0, limit); // PlayStation captures end in _YYYYMMDDhhmmss
}

export async function fetchYouTube(channelId, fetch = globalThis.fetch) {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`YouTube feed failed: ${res.status}`);
  return parseFeed(await res.text());
}

/** The 16:9 thumbnail as bytes (the big one if YouTube made it), so the site can serve it from its own address. */
export async function fetchThumb(id, fetch = globalThis.fetch) {
  for (const size of ['hq720', 'mqdefault']) {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`, { signal: AbortSignal.timeout(10_000) });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
  }
  throw new Error(`YouTube thumbnail for ${id} not found`);
}
