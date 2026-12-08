// Zugriff auf TMDB, OMDb und Streaming Availability, mit Zwischenspeicher.
import { st, SERVICES } from './store.js';
import * as demo from './demo.js';

const CP = 'tvab:c:';
const DAY = 864e5;

function cget(k) {
  try {
    const v = JSON.parse(localStorage.getItem(CP + k) || 'null');
    if (v && v.e > Date.now()) return v.d;
  } catch {}
  return undefined;
}
function cset(k, d, ttl) {
  const s = JSON.stringify({ e: Date.now() + ttl, d });
  try { localStorage.setItem(CP + k, s); }
  catch { prune(true); try { localStorage.setItem(CP + k, s); } catch {} }
}
export function prune(hard = false) {
  const now = Date.now(), items = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith(CP)) continue;
    try { const e = JSON.parse(localStorage.getItem(k)).e; if (e < now) localStorage.removeItem(k), i--; else items.push([k, e]); }
    catch { localStorage.removeItem(k); i--; }
  }
  if (hard) items.sort((a, b) => a[1] - b[1]).slice(0, Math.ceil(items.length / 2)).forEach(([k]) => localStorage.removeItem(k));
}
export function dropCache(test) {
  for (const k of Object.keys(localStorage)) if (k.startsWith(CP) && test(k.slice(CP.length))) localStorage.removeItem(k);
}

export class ApiError extends Error {
  constructor(msg, code) { super(msg); this.code = code; }
}

async function getJSON(url, headers = {}) {
  let r;
  try { r = await fetch(url, { headers }); }
  catch { throw new ApiError('Keine Verbindung. Seid ihr online?', 'net'); }
  if (r.status === 401 || r.status === 403) throw new ApiError('Der Schlüssel wurde abgelehnt.', 'auth');
  if (r.status === 429) throw new ApiError('Zu viele Abfragen heute. Später nochmal versuchen.', 'quota');
  if (!r.ok) throw new ApiError(`Fehler ${r.status} beim Laden.`, 'http');
  return r.json();
}

// ---------- TMDB ----------
export async function tmdb(path, params = {}, ttl = DAY) {
  if (st.demo) return demo.tmdb(path, params);
  const k = st.keys.tmdb.trim();
  if (!k) throw new ApiError('TMDB-Schlüssel fehlt.', 'auth');
  const p = new URLSearchParams({ language: 'de-DE', ...params });
  const headers = {};
  if (k.startsWith('eyJ')) headers.Authorization = 'Bearer ' + k; else p.set('api_key', k);
  const url = `https://api.themoviedb.org/3${path}?${p}`;
  const ck = 't:' + path + '?' + new URLSearchParams(params);
  const hit = ttl ? cget(ck) : undefined;
  if (hit !== undefined) return hit;
  const d = await getJSON(url, headers);
  if (ttl) cset(ck, d, ttl);
  return d;
}

export const img = (path, size = 'w342') => path ? (st.demo ? '' : `https://image.tmdb.org/t/p/${size}${path}`) : '';

// TMDB-Anbieter-IDs für eure Dienste (DE)
export async function providerIds() {
  const [m, t] = await Promise.all([
    tmdb('/watch/providers/movie', { watch_region: 'DE' }, 7 * DAY),
    tmdb('/watch/providers/tv', { watch_region: 'DE' }, 7 * DAY),
  ]);
  const all = [...(m.results || []), ...(t.results || [])];
  const map = {};
  for (const [sk, s] of Object.entries(SERVICES)) {
    map[sk] = [...new Set(all.filter(p => s.match.test(p.provider_name)).map(p => p.provider_id))];
  }
  return map;
}
export function svcOfProvider(pid, pmap) {
  for (const [sk, ids] of Object.entries(pmap)) if (ids.includes(pid)) return sk;
  return null;
}

export async function details(type, id) {
  return tmdb(`/${type}/${id}`, { append_to_response: 'keywords,credits,external_ids,watch/providers' }, 3 * DAY);
}
// Verfügbarkeit ändert sich: eigene, kürzere Abfrage
export async function providersOf(type, id, fresh = false) {
  return tmdb(`/${type}/${id}/watch/providers`, {}, fresh ? 0 : 12 * 36e5);
}

// ---------- OMDb (IMDb + Rotten Tomatoes) ----------
export async function omdb(imdbId) {
  if (!imdbId) return null;
  if (st.demo) return demo.omdb(imdbId);
  const k = st.keys.omdb.trim();
  if (!k) return null;
  const ck = 'o:' + imdbId;
  const hit = cget(ck);
  if (hit !== undefined) return hit;
  const d = await getJSON(`https://www.omdbapi.com/?apikey=${encodeURIComponent(k)}&i=${encodeURIComponent(imdbId)}`);
  if (d.Response === 'False') {
    if (/invalid api key/i.test(d.Error || '')) throw new ApiError('OMDb-Schlüssel ungültig.', 'auth');
    cset(ck, null, 7 * DAY); return null;
  }
  const rt = (d.Ratings || []).find(x => x.Source === 'Rotten Tomatoes');
  const out = {
    imdb: d.imdbRating && d.imdbRating !== 'N/A' ? parseFloat(d.imdbRating) : null,
    votes: d.imdbVotes && d.imdbVotes !== 'N/A' ? parseInt(d.imdbVotes.replace(/\D/g, ''), 10) : null,
    rt: rt ? parseInt(rt.Value, 10) : null,
    awards: d.Awards && d.Awards !== 'N/A' ? d.Awards : '',
  };
  cset(ck, out, 7 * DAY);
  return out;
}

// ---------- Streaming Availability (Ablaufdaten, Sprachen) ----------
export async function availability(imdbId, fresh = false) {
  if (!imdbId) return null;
  if (st.demo) return demo.availability(imdbId);
  const k = st.keys.sa.trim();
  if (!k) return null;
  const ck = 's:' + imdbId;
  const hit = fresh ? undefined : cget(ck);
  if (hit !== undefined) return hit;
  let d;
  try {
    d = await getJSON(`https://streaming-availability.p.rapidapi.com/shows/${encodeURIComponent(imdbId)}?country=de&output_language=de&series_granularity=show`, {
      'x-rapidapi-key': k, 'x-rapidapi-host': 'streaming-availability.p.rapidapi.com',
    });
  } catch (e) {
    if (e.code === 'http') { cset(ck, null, DAY); return null; }
    throw e;
  }
  const opts = ((d.streamingOptions || {}).de || []).map(o => ({
    svc: o.service && o.service.id, type: o.type,
    until: o.expiresOn ? o.expiresOn * 1000 : null,
    de: (o.audios || []).some(a => a.language === 'deu'),
  }));
  cset(ck, opts, 12 * 36e5);
  return opts;
}

export async function testKey(which, value) {
  const v = value.trim();
  if (!v) return false;
  if (which === 'tmdb') {
    const p = new URLSearchParams(); const h = {};
    if (v.startsWith('eyJ')) h.Authorization = 'Bearer ' + v; else p.set('api_key', v);
    await getJSON(`https://api.themoviedb.org/3/configuration?${p}`, h); return true;
  }
  if (which === 'omdb') {
    const d = await getJSON(`https://www.omdbapi.com/?apikey=${encodeURIComponent(v)}&i=tt0068646`);
    if (d.Response === 'False') throw new ApiError(d.Error || 'Schlüssel abgelehnt', 'auth'); return true;
  }
  if (which === 'sa') {
    await getJSON('https://streaming-availability.p.rapidapi.com/shows/tt0068646?country=de', {
      'x-rapidapi-key': v, 'x-rapidapi-host': 'streaming-availability.p.rapidapi.com',
    });
    return true;
  }
}
