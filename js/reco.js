// Geschmacksprofil, Kandidaten und Bewertung der Vorschläge.
import { st, SERVICES, key } from './store.js';
import * as api from './api.js';

export const GL = {
  action: 'Action', abenteuer: 'Abenteuer', animation: 'Animation', komoedie: 'Komödie', krimi: 'Krimi',
  doku: 'Doku', drama: 'Drama', familie: 'Familie', fantasy: 'Fantasy', historie: 'Historie', horror: 'Horror',
  musik: 'Musik', mystery: 'Mystery', liebe: 'Romanze', scifi: 'Science-Fiction', thriller: 'Thriller',
  krieg: 'Krieg', western: 'Western', reality: 'Reality', kids: 'Kinder', talk: 'Talk', soap: 'Soap',
  news: 'Nachrichten', tvfilm: 'TV-Film',
};
const GM = { 28: ['action'], 12: ['abenteuer'], 16: ['animation'], 35: ['komoedie'], 80: ['krimi'], 99: ['doku'], 18: ['drama'],
  10751: ['familie'], 14: ['fantasy'], 36: ['historie'], 27: ['horror'], 10402: ['musik'], 9648: ['mystery'], 10749: ['liebe'],
  878: ['scifi'], 10770: ['tvfilm'], 53: ['thriller'], 10752: ['krieg'], 37: ['western'] };
const GT = { 10759: ['action', 'abenteuer'], 16: ['animation'], 35: ['komoedie'], 80: ['krimi'], 99: ['doku'], 18: ['drama'],
  10751: ['familie'], 10762: ['kids'], 9648: ['mystery'], 10763: ['news'], 10764: ['reality'], 10765: ['scifi', 'fantasy'],
  10766: ['soap'], 10767: ['talk'], 10768: ['krieg'], 37: ['western'] };
export const VETO_OPTIONS = ['horror', 'krieg', 'animation', 'western', 'musik', 'doku', 'liebe', 'fantasy', 'action', 'scifi', 'familie'];
const TV_ALWAYS_OUT = ['reality', 'talk', 'soap', 'news', 'kids'];
export const MOODS = {
  leicht: ['komoedie', 'animation', 'familie', 'liebe', 'musik', 'abenteuer'],
  spannend: ['thriller', 'krimi', 'mystery', 'action', 'abenteuer', 'scifi', 'horror'],
  anspruchsvoll: ['drama', 'historie', 'doku', 'krieg'],
};
const canon = (ids, type) => [...new Set((ids || []).flatMap(i => (type === 'tv' ? GT : GM)[i] || []))];
const genreIds = (names, type) => Object.entries(type === 'tv' ? GT : GM).filter(([, v]) => v.some(n => names.includes(n))).map(([k]) => k);
const YEAR = new Date().getFullYear();
export const decade = y => { const d = Math.floor(y / 10) * 10; return d < 2000 ? `${String(d).slice(2)}er-Jahren` : `${d}er-Jahren`; };

// ---------- Datenmodell ----------
export function norm(x, type) {
  type = type || x.media_type;
  const date = x.release_date || x.first_air_date || '';
  return {
    key: key(type, x.id), type, id: x.id,
    t: x.title || x.name || '', ot: x.original_title || x.original_name || '',
    y: date ? +date.slice(0, 4) : null,
    poster: x.poster_path || '', backdrop: x.backdrop_path || '',
    genres: canon(x.genre_ids || (x.genres || []).map(g => g.id), type),
    overview: x.overview || '', va: x.vote_average || 0, votes: x.vote_count || 0,
    lang: x.original_language || '', kw: [], people: [], cast: [],
  };
}
export function fromDetails(d, type) {
  const it = norm(d, type);
  it.tagline = d.tagline || '';
  it.runtime = type === 'movie' ? d.runtime || null : (d.episode_run_time || [])[0] || (d.last_episode_to_air && d.last_episode_to_air.runtime) || null;
  it.seasons = d.number_of_seasons || null;
  it.episodes = d.number_of_episodes || null;
  it.ended = type === 'tv' ? ['Ended', 'Canceled'].includes(d.status) : true;
  const kw = d.keywords ? (d.keywords.keywords || d.keywords.results || []) : [];
  it.kw = kw.map(k => k.name).slice(0, 25);
  const crew = (d.credits && d.credits.crew) || [];
  it.people = type === 'movie'
    ? crew.filter(c => c.job === 'Director').map(c => c.name)
    : (d.created_by || []).map(c => c.name);
  it.cast = ((d.credits && d.credits.cast) || []).slice(0, 4).map(c => c.name);
  it.imdbId = (d.external_ids && d.external_ids.imdb_id) || d.imdb_id || '';
  it.providers = d['watch/providers'] || null;
  return it;
}
export const meta = it => ({ t: it.t, y: it.y, type: it.type, id: it.id, poster: it.poster, genres: it.genres, kw: it.kw, people: it.people });
// IMDb-Wertung (über OMDb), sonst TMDB-Nutzerwertung als Ersatz
export const imdbOf = it => it.omdb && it.omdb.imdb != null ? it.omdb.imdb : (it.va || null);
export const passesImdb = (it, min = st.imdbMin) => min === 'egal' || imdbOf(it) == null || imdbOf(it) >= +min;
export const isPearl = it => (it.y && it.y <= YEAR - 15) || (it.votes > 0 && it.votes < 800 && it.va >= 7.2);

// ---------- Profil ----------
const W = { 3: 2, 2: 1, 1: -0.5, 0: -2 };
export function profile() {
  const p = { g: {}, k: {}, p: {}, d: {}, n: 0 };
  const add = (m, w) => {
    if (!m) return;
    p.n++;
    for (const g of m.genres || []) p.g[g] = (p.g[g] || 0) + w;
    for (const k of m.kw || []) p.k[k] = (p.k[k] || 0) + w;
    for (const x of m.people || []) p.p[x] = (p.p[x] || 0) + w;
    if (m.y) { const d = Math.floor(m.y / 10) * 10; p.d[d] = (p.d[d] || 0) + w; }
  };
  for (const r of Object.values(st.ratings)) add(r.meta, W[r.r]);
  // Gewischt: rechts (Merkliste) = mehr davon, links = eher nicht. Schwächer als echte Wertungen.
  for (const w of Object.values(st.watch)) add(w.meta, 0.6);
  for (const n of Object.values(st.nope || {})) add(n.meta, -0.4);
  // Netflix-Verlauf: komplett geschaute Serien zählen als Gefallen, abgebrochene als Nicht-Gefallen
  for (const s of Object.values(st.seen)) add(s.meta, s.d != null ? W[s.d] * 0.8 : 0.3);
  return p;
}
export function topGenres(p, n = 3) {
  return Object.entries(p.g).filter(([g, v]) => v > 0 && !st.vetos.includes(g)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([g]) => g);
}

function baseScore(it, p) {
  let s = 0;
  const gmax = Math.max(1, ...Object.values(p.g).map(Math.abs));
  for (const g of it.genres) s += (p.g[g] || 0) / gmax * 2;
  if (it.y) { const d = Math.floor(it.y / 10) * 10; const dmax = Math.max(1, ...Object.values(p.d).map(Math.abs)); s += (p.d[d] || 0) / dmax * 0.6; }
  s += (it.va - 6.5) * 0.9;
  if (it.votes < 50) s -= 2;
  if (st.watch[it.key]) s += 1.2;
  if (it.seed) s += 0.8;
  return s;
}
function fullScore(it, p) {
  let s = baseScore(it, p);
  const kmax = Math.max(1, ...Object.values(p.k).map(Math.abs));
  let ks = 0; for (const k of it.kw) ks += (p.k[k] || 0) / kmax; s += Math.max(-2, Math.min(3, ks * 0.8));
  for (const x of it.people) s += Math.max(-1, Math.min(2, (p.p[x] || 0)));
  return s;
}

// ---------- Verfügbarkeit ----------
export function availFromTmdb(prov) {
  const de = prov && prov.results && prov.results.DE;
  if (!de) return { svc: null, rent: false };
  const mine = st.services;
  const pm = st.pmap || {};
  const find = list => {
    for (const s of mine) for (const p of list || []) if ((pm[s] || []).includes(p.provider_id)) return s;
    return null;
  };
  const svc = find(de.flatrate) || find(de.free) || find(de.ads);
  return { svc, rent: !svc && !!((de.rent || []).length || (de.buy || []).length) };
}
export async function resolveAvail(it, fresh = false) {
  const prov = await api.providersOf(it.type, it.id, fresh);
  const a = availFromTmdb(prov);
  a.checked = Date.now();
  if (it.imdbId) {
    try {
      const sa = await api.availability(it.imdbId, fresh);
      if (sa && sa.length) {
        const mine = sa.filter(o => st.services.includes(o.svc) && ['subscription', 'free', 'addon'].includes(o.type));
        if (!a.svc && mine.length) a.svc = mine[0].svc;
        const forSvc = mine.filter(o => o.svc === a.svc);
        const until = forSvc.map(o => o.until).filter(Boolean);
        if (until.length && forSvc.every(o => o.until)) a.until = Math.max(...until);
        if (forSvc.length && forSvc.every(o => !o.de)) a.omu = true;
        a.sa = true;
      }
    } catch (e) { if (e.code === 'auth' || e.code === 'quota') a.saErr = e.message; }
  }
  return a;
}

// ---------- Begründung ----------
export function because(it) {
  const pos = Object.values(st.ratings).filter(r => r.r >= 2 && r.meta && r.meta.t);
  if (it.seed) { const r = st.ratings[it.seed]; if (r && r.meta) return { t: r.meta.t, r: r.r, shared: sharedOf(it, r.meta) }; }
  let best = null, bs = 0;
  for (const r of pos) {
    const sh = sharedOf(it, r.meta);
    if (!sh.g.length && !sh.p.length) continue;
    const s = sh.g.length + sh.k * 0.5 + sh.p.length * 3 + (r.r === 3 ? 0.5 : 0);
    if (s > bs) { bs = s; best = { t: r.meta.t, r: r.r, shared: sh }; }
  }
  return bs >= 1.5 ? best : null;
}
function sharedOf(it, m) {
  return {
    g: it.genres.filter(g => (m.genres || []).includes(g)),
    k: it.kw.filter(k => (m.kw || []).includes(k)).length,
    p: it.people.filter(x => (m.people || []).includes(x)),
  };
}
export function whyText(it, b) {
  const parts = [];
  if (b) {
    if (b.shared.p.length) parts.push(`Vom selben Kopf: ${b.shared.p[0]}.`);
    if (b.shared.g.length) parts.push(`${b.shared.g.slice(0, 2).map(g => GL[g]).join(' und ')} wie bei ${b.t}${b.shared.k >= 2 ? `, mit ${b.shared.k} gemeinsamen Motiven` : ''}.`);
  }
  if (!parts.length && it.genres.length) parts.push(`${it.genres.slice(0, 2).map(g => GL[g]).join(', ')} aus eurem Lieblingsbereich.`);
  if (it.tagline) parts.push(`„${it.tagline}“`);
  return parts.join(' ');
}

// ---------- Kandidaten ----------
async function limit(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const j = i++; try { out[j] = await fn(items[j], j); } catch (e) { out[j] = e; } }
  }));
  return out;
}
export const isExcluded = it => {
  if (st.ratings[it.key] || st.seen[it.key]) return true;
  const sk = st.skips[it.key]; if (sk && Date.now() - sk < 14 * 864e5) return true;
  if (it.genres.some(g => st.vetos.includes(g))) return true;
  if (it.type === 'tv' && it.genres.some(g => TV_ALWAYS_OUT.includes(g))) return true;
  return false;
};

export async function ensurePmap() {
  if (!st.pmap || !Object.values(st.pmap).some(a => a.length) || Date.now() - (st.pmapAt || 0) > 7 * 864e5) {
    st.pmap = await api.providerIds(); st.pmapAt = Date.now();
  }
  return st.pmap;
}

export async function buildPool(onStep = () => {}) {
  const p = profile();
  const pmap = await ensurePmap();
  const pids = st.services.flatMap(s => pmap[s] || []);
  if (!pids.length) throw new Error('Keiner eurer Dienste wurde bei TMDB gefunden.');
  const tg = topGenres(p, 3);
  const base = { watch_region: 'DE', with_watch_providers: pids.join('|'), with_watch_monetization_types: 'flatrate|free|ads' };
  const qs = [];
  for (const type of ['movie', 'tv']) {
    const g = genreIds(tg, type).join('|');
    const without = genreIds([...st.vetos, ...(type === 'tv' ? TV_ALWAYS_OUT : [])], type).join(',');
    const dk = type === 'movie' ? 'primary_release_date.lte' : 'first_air_date.lte';
    const vc = type === 'movie' ? 300 : 120;
    const common = { ...base, ...(without ? { without_genres: without } : {}) };
    qs.push([type, { ...common, sort_by: 'vote_average.desc', 'vote_count.gte': vc, ...(g ? { with_genres: g } : {}) }]);
    qs.push([type, { ...common, sort_by: 'vote_average.desc', 'vote_count.gte': vc, ...(g ? { with_genres: g } : {}), page: 2 }]);
    qs.push([type, { ...common, sort_by: 'vote_average.desc', 'vote_count.gte': Math.round(vc / 2), [dk]: `${YEAR - 15}-12-31`, ...(g ? { with_genres: g } : {}) }, true]);
    qs.push([type, { ...common, sort_by: 'popularity.desc', 'vote_average.gte': 7, 'vote_count.gte': vc }]);
    qs.push([type, { ...common, sort_by: 'vote_average.desc', 'vote_count.gte': vc }]);
  }
  onStep('Suche in euren Diensten …');
  const cand = new Map();
  const res = await limit(qs, 5, ([type, params]) => api.tmdb(`/discover/${type}`, params, 12 * 36e5));
  res.forEach((r, i) => { if (r && r.results) for (const x of r.results) { const it = norm(x, qs[i][0]); if (!cand.has(it.key)) cand.set(it.key, it); } });

  // Empfehlungen aus euren Lieblingen
  const seeds = Object.entries(st.ratings).filter(([, r]) => r.r === 3 && r.meta).sort((a, b) => b[1].at - a[1].at).slice(0, 8);
  onStep('Schaue, was zu euren Lieblingen passt …');
  const rec = await limit(seeds, 4, ([k, r]) => api.tmdb(`/${r.meta.type}/${r.meta.id}/recommendations`, {}, 3 * 864e5));
  rec.forEach((r, i) => {
    if (!r || !r.results) return;
    for (const x of r.results.slice(0, 12)) {
      const it = norm(x, x.media_type || seeds[i][1].meta.type);
      if (!['movie', 'tv'].includes(it.type)) continue;
      const ex = cand.get(it.key);
      if (ex) ex.seed = ex.seed || seeds[i][0]; else { it.seed = seeds[i][0]; cand.set(it.key, it); }
    }
  });
  // Merkliste gehört immer dazu
  for (const [k, w] of Object.entries(st.watch)) if (!cand.has(k) && w.meta) cand.set(k, { ...norm({ id: w.meta.id, title: w.meta.t, genre_ids: [] }, w.meta.type), genres: w.meta.genres || [], y: w.meta.y, poster: w.meta.poster });

  let list = [...cand.values()].filter(it => !isExcluded(it));
  list.forEach(it => it.s = baseScore(it, p));
  list.sort((a, b) => b.s - a.s);
  // Perlen nicht unter den Tisch fallen lassen
  const top = list.slice(0, 36), extra = list.slice(36).filter(isPearl).slice(0, 12);
  const pick = [...top, ...extra];
  onStep('Prüfe Verfügbarkeit …');
  const full = await limit(pick, 6, async it => {
    const d = await api.details(it.type, it.id);
    const f = fromDetails(d, it.type); f.seed = it.seed;
    const a = availFromTmdb(await api.providersOf(it.type, it.id));
    if (!a.svc) return null;
    f.avail = { ...a, checked: Date.now() };
    f.s = fullScore(f, p);
    f.pearl = isPearl(f);
    return f;
  });
  const out = full.filter(x => x && !(x instanceof Error) && !isExcluded(x));
  onStep('Hole IMDb-Wertungen …');
  await limit(out, 4, it => api.omdb(it.imdbId).then(o => { it.omdb = o; }).catch(() => { it.omdb = null; }));
  out.sort((a, b) => b.s - a.s);
  return out;
}

export function deck(pool) {
  const f = st.filters;
  const ok = pool.filter(it => !isExcluded(it)
    && (f.f === 'egal' || it.type === (f.f === 'film' ? 'movie' : 'tv'))
    && (f.m === 'egal' || it.genres.some(g => MOODS[f.m].includes(g)))
    && (f.z === 'egal' || !it.runtime || it.runtime <= +f.z)
    && passesImdb(it));
  // Auswahl des Filmkritikers zuerst, ältere Perlen nach eurem Anteil eingestreut
  const cp = ok.filter(x => x.crank != null && x.crank < 100).sort((a, b) => a.crank - b.crank);
  const cg = ok.filter(x => x.crank >= 100).sort((a, b) => a.crank - b.crank);
  const head = [];
  if (cp.length || cg.length) {
    let pi = 0, qi = 0;
    for (let i = 0; pi < cp.length || qi < cg.length; i++) {
      const want = st.gems > 0 && (i % 5) >= 5 - st.gems;
      if ((want && qi < cg.length) || pi >= cp.length) head.push(cg[qi++]); else head.push(cp[pi++]);
    }
  }
  const restOk = ok.filter(x => x.crank == null);
  const g = restOk.filter(x => x.pearl), n = restOk.filter(x => !x.pearl), out = head;
  let gi = 0, ni = 0;
  for (let i = 0; i < restOk.length; i++) {
    const want = st.gems > 0 && (i % 5) < st.gems;
    if (want && gi < g.length) out.push(g[gi++]); else if (ni < n.length) out.push(n[ni++]); else out.push(g[gi++]);
  }
  return out;
}

// Titel für die Schnell-Bewertung: bekannte Filme und Serien quer durch die Jahrzehnte
export async function starterSet() {
  const spans = [[1950, 1969], [1970, 1979], [1980, 1989], [1990, 1999], [2000, 2009], [2010, 2019], [2020, YEAR]];
  const reqs = spans.map(([a, b]) => ['movie', { sort_by: 'vote_count.desc', 'primary_release_date.gte': `${a}-01-01`, 'primary_release_date.lte': `${b}-12-31` }]);
  reqs.push(['tv', { sort_by: 'vote_count.desc', 'first_air_date.gte': '1990-01-01', without_genres: '10764,10767,10763,10766,16' }]);
  reqs.push(['tv', { sort_by: 'vote_count.desc', 'first_air_date.gte': '2015-01-01', without_genres: '10764,10767,10763,10766,16' }]);
  const res = await limit(reqs, 4, ([type, p]) => api.tmdb(`/discover/${type}`, p, 30 * 864e5));
  const out = [], seenK = new Set();
  res.forEach((r, i) => {
    const per = reqs[i][0] === 'tv' ? 6 : 5;
    for (const x of ((r && r.results) || []).slice(0, per + 3)) {
      const it = norm(x, reqs[i][0]);
      if (seenK.has(it.key) || out.filter(o => o._g === i).length >= per) continue;
      it._g = i; seenK.add(it.key); out.push(it);
    }
  });
  // mischen, aber stabil
  return out.sort((a, b) => (a.id * 7919 % 101) - (b.id * 7919 % 101));
}

export async function search(q) {
  const r = await api.tmdb('/search/multi', { query: q, include_adult: 'false' }, 864e5);
  return (r.results || []).filter(x => ['movie', 'tv'].includes(x.media_type)).slice(0, 12).map(x => norm(x));
}
