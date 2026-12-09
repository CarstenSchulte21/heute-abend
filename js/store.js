// Zustand der App. Alles bleibt auf dem Gerät (localStorage).
const KEY = 'tvab:v1';

export const SERVICES = {
  netflix: { n: 'Netflix', c: '#e50914', l: 'N', match: /^netflix/i },
  disney: { n: 'Disney+', c: '#113ccf', l: 'D+', match: /^disney/i },
  prime: { n: 'Prime Video', c: '#00a8e1', l: 'P', match: /^amazon prime video/i },
  wow: { n: 'WOW', c: '#6a2bd9', l: 'W', match: /^wow/i },
  ard: { n: 'ARD Mediathek', c: '#004a99', l: '1', match: /^ard/i, mediathek: true },
  zdf: { n: 'ZDF Mediathek', c: '#fa7d19', l: '2', match: /^zdf/i, mediathek: true },
  arte: { n: 'Arte', c: '#f04e23', l: 'a', match: /^arte/i, mediathek: true },
};

const DEFAULT = {
  v: 1,
  keys: { tmdb: '', omdb: '', sa: '', anthropic: '' },
  model: 'claude-opus-5-5', // Claude-Modell für den Filmkritiker
  critic: null,  // letzte Auswahl des Filmkritikers (pro Tag)
  services: Object.keys(SERVICES),
  onboarded: false,
  demo: false,
  ratings: {},   // key 'movie:123' -> { r: 0..3, again, at, meta }
  seen: {},      // key -> { at, meta, src }  (gesehen ohne Wertung, z. B. Netflix-Import)
  skips: {},     // key -> Zeitstempel "Heute nicht"
  nope: {},      // key -> { at, meta }: nach links gewischt = gefällt eher nicht
  watch: {},     // key -> { added, meta, status, wasAvail, fresh }
  vetos: ['horror'],
  gems: 1,
  imdbMin: 'egal', // Mindestwertung IMDb oder 'egal'
  filters: { f: 'egal', z: 'egal', m: 'egal' },
  potw: { week: '', key: '' },
  lastWatchCheck: 0,
  del: {},       // gelöschte Einträge für den Abgleich: 'r|key' / 'w|key' -> Zeitstempel
  sync: null,    // { url, key, code, last }
};

let state;
try { state = Object.assign(structuredClone(DEFAULT), JSON.parse(localStorage.getItem(KEY) || '{}')); }
catch { state = structuredClone(DEFAULT); }
state.keys = Object.assign({ tmdb: '', omdb: '', sa: '', anthropic: '' }, state.keys);
if (!state.model) state.model = 'claude-opus-5-5';
state.filters = Object.assign({ f: 'egal', z: 'egal', m: 'egal' }, state.filters);

export const st = state;
const saveHooks = [];
export const onSave = fn => saveHooks.push(fn);
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Speichern fehlgeschlagen', e); }
  saveHooks.forEach(fn => { try { fn(); } catch {} });
}
export function resetAll() {
  try { localStorage.removeItem(KEY); } catch {}
  for (const k of Object.keys(localStorage)) if (k.startsWith('tvab:')) localStorage.removeItem(k);
}
export function exportData() {
  const { keys, sync, ...rest } = state;
  return JSON.stringify({ app: 'tv-abendplaner', at: new Date().toISOString(), data: rest }, null, 1);
}
export function importData(text) {
  const o = JSON.parse(text);
  if (!o || o.app !== 'tv-abendplaner' || !o.data) throw new Error('Das ist keine Sicherung dieser App.');
  const keys = state.keys, sync = state.sync;
  Object.keys(state).forEach(k => delete state[k]);
  Object.assign(state, structuredClone(DEFAULT), o.data, { keys, sync });
  save();
}
export const key = (type, id) => `${type}:${id}`;
