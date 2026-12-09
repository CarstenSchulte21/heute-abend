// Abgleich zwischen zwei iPhones über einen eigenen, kostenlosen Supabase-Speicher.
// Eine Zeile pro Paar (id = geheimer Paar-Code), darin der ganze Datenstand als JSON.
import { st, save, onSave } from './store.js';

export const SQL = `create table if not exists public.paare (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.paare enable row level security;
drop policy if exists "paar lesen" on public.paare;
drop policy if exists "paar anlegen" on public.paare;
drop policy if exists "paar aendern" on public.paare;
create policy "paar lesen" on public.paare for select using (true);
create policy "paar anlegen" on public.paare for insert with check (true);
create policy "paar aendern" on public.paare for update using (true);
grant select, insert, update on public.paare to anon;
notify pgrst, 'reload schema';`;

// Akzeptiert auch https://xyz.supabase.co/rest/v1/ oder die Dashboard-Adresse
export function normUrl(u) {
  let s = (u || '').trim();
  const dash = s.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`;
  if (/^[a-z0-9]{15,}$/i.test(s)) return `https://${s.toLowerCase()}.supabase.co`;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { const x = new URL(s); return `${x.protocol}//${x.host}`; } catch { return s.replace(/\/+$/, ''); }
}
async function explain(r) {
  let t = ''; try { t = await r.text(); } catch {}
  if (r.status === 401 || r.status === 403) return /permission denied/i.test(t) ? 'Keine Berechtigung auf „paare“. Bitte den SQL-Befehl (neu) ausführen.' : 'Supabase hat den Schlüssel abgelehnt. Bitte den „publishable“ bzw. „anon public“ Schlüssel nehmen.';
  if (/PGRST205|PGRST202|paare|schema cache/i.test(t)) return 'Tabelle „paare“ nicht gefunden. Bitte den SQL-Befehl in Supabase ausführen und eine Minute warten.';
  if (r.status === 404) return 'Unter dieser Adresse antwortet kein Supabase. Bitte die „Project URL“ nehmen, z. B. https://abc.supabase.co.';
  return `Supabase-Fehler ${r.status}`;
}

const listeners = [];
export const onRemoteChange = fn => listeners.push(fn);
let running = false, again = false, timer = null, applying = false;
export const status = { last: st.sync && st.sync.last || 0, err: '' };

function headers(extra = {}) {
  const k = st.sync.key;
  const h = { apikey: k, 'Content-Type': 'application/json', ...extra };
  if (k.startsWith('eyJ')) h.Authorization = 'Bearer ' + k;
  return h;
}
const base = () => normUrl(st.sync.url) + '/rest/v1/paare';

async function pull() {
  const r = await fetch(`${base()}?id=eq.${encodeURIComponent(st.sync.code)}&select=data`, { headers: headers() });
  if (!r.ok) throw new Error(await explain(r));
  const rows = await r.json();
  return rows[0] ? rows[0].data : null;
}
async function push(data) {
  const r = await fetch(base(), {
    method: 'POST', headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ id: st.sync.code, data, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(await explain(r));
}

// Was zwischen den Handys geteilt wird
const SHARED_CFG = ['services', 'vetos', 'gems', 'potw', 'pick', 'model', 'imdbMin'];
const cfgOf = s => JSON.stringify(SHARED_CFG.map(k => s[k] ?? null));
function snapshot() {
  return {
    v: 1, ratings: st.ratings, seen: st.seen, skips: st.skips, nope: st.nope || {}, watch: st.watch, del: st.del || {},
    services: st.services, vetos: st.vetos, gems: st.gems, potw: st.potw, pick: st.pick || null, model: st.model, imdbMin: st.imdbMin || 'egal', critic: st.critic || null,
    lastWatchCheck: st.lastWatchCheck, onboarded: st.onboarded, keys: st.keys, cfgAt: st.cfgAt || 0,
  };
}
function mergeMap(a = {}, b = {}, f) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const o = out[k];
    if (!o || (v[f] || 0) > (o[f] || 0)) out[k] = v;
    else if (f === 'added' && v.status && o.status && (v.status.checked || 0) > (o.status.checked || 0)) out[k] = { ...o, status: v.status };
  }
  return out;
}
function merge(l, r) {
  if (!r) return l;
  const del = { ...(r.del || {}) };
  for (const [k, t] of Object.entries(l.del || {})) del[k] = Math.max(t, del[k] || 0);
  const ratings = mergeMap(l.ratings, r.ratings, 'at');
  const seen = mergeMap(l.seen, r.seen, 'at');
  const watch = mergeMap(l.watch, r.watch, 'added');
  for (const [k, t] of Object.entries(del)) {
    const [kind, ...rest] = k.split('|'); const key = rest.join('|');
    if (kind === 'r' && ratings[key] && ratings[key].at <= t) delete ratings[key];
    if (kind === 'w' && watch[key] && watch[key].added <= t) delete watch[key];
  }
  const skips = { ...(r.skips || {}) };
  for (const [k, t] of Object.entries(l.skips || {})) skips[k] = Math.max(t, skips[k] || 0);
  const nope = mergeMap(l.nope, r.nope, 'at');
  for (const k of Object.keys(nope)) if (watch[k] || ratings[k]) delete nope[k];
  const cfg = (l.cfgAt || 0) >= (r.cfgAt || 0) ? l : r;
  const keys = { ...l.keys };
  for (const k of ['tmdb', 'omdb', 'sa', 'anthropic']) if (!keys[k] && r.keys && r.keys[k]) keys[k] = r.keys[k];
  return {
    v: 1, ratings, seen, watch, skips, nope, del,
    services: cfg.services, vetos: cfg.vetos, gems: cfg.gems, potw: cfg.potw, pick: cfg.pick, model: cfg.model || st.model, imdbMin: cfg.imdbMin || st.imdbMin || 'egal', cfgAt: cfg.cfgAt || 0,
    critic: r.critic && r.critic.model !== 'demo' && (r.critic.at || 0) > ((l.critic && l.critic.at) || 0) ? r.critic : (l.critic || null),
    lastWatchCheck: Math.max(l.lastWatchCheck || 0, r.lastWatchCheck || 0),
    onboarded: !!(l.onboarded || r.onboarded), keys,
  };
}

export async function syncNow() {
  if (!st.sync || st.demo) return false;
  if (running) { again = true; return false; }
  running = true;
  let changed = false;
  try {
    const remote = await pull();
    const local = snapshot();
    const m = merge(local, remote);
    const ml = JSON.stringify(m);
    changed = ml !== JSON.stringify(merge(local, local));
    if (changed) {
      applying = true;
      Object.assign(st, m);
      st.syncCfg = cfgOf(st);
      save();
      applying = false;
    }
    if (!remote || ml !== JSON.stringify(merge(remote, remote))) await push(m);
    status.last = st.sync.last = Date.now(); status.err = '';
    save();
  } catch (e) {
    status.err = e.message || 'Abgleich fehlgeschlagen';
  } finally {
    applying = false; running = false;
  }
  if (changed) listeners.forEach(fn => { try { fn(); } catch {} });
  if (again) { again = false; schedule(500); }
  return changed;
}
export function schedule(ms = 2500) {
  if (!st.sync || st.demo) return;
  clearTimeout(timer); timer = setTimeout(syncNow, ms);
}
// Lokale Änderungen: Einstellungen merken, dann bald hochladen
onSave(() => {
  if (applying || !st.sync) return;
  const c = cfgOf(st);
  if (st.syncCfg !== c) { st.syncCfg = c; st.cfgAt = Date.now(); }
  schedule();
});

export function newCode() {
  const a = new Uint8Array(18); crypto.getRandomValues(a);
  return Array.from(a, b => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
}
export function connectString() {
  return 'HA1.' + btoa(unescape(encodeURIComponent(JSON.stringify({ u: st.sync.url, k: st.sync.key, c: st.sync.code }))));
}
export function parseConnect(s) {
  const t = (s || '').trim();
  if (!t.startsWith('HA1.')) throw new Error('Das ist kein Verbindungs-Code dieser App.');
  const o = JSON.parse(decodeURIComponent(escape(atob(t.slice(4)))));
  if (!o.u || !o.k || !o.c) throw new Error('Der Verbindungs-Code ist unvollständig.');
  return { url: normUrl(o.u), key: o.k.trim(), code: o.c };
}
export async function testConnection(url, key) {
  const k = key.trim();
  const h = { apikey: k }; if (k.startsWith('eyJ')) h.Authorization = 'Bearer ' + k;
  let r;
  try { r = await fetch(normUrl(url) + '/rest/v1/paare?select=id&limit=1', { headers: h }); }
  catch { throw new Error('Supabase nicht erreichbar. Stimmt die Adresse?'); }
  if (!r.ok) throw new Error(await explain(r));
  return true;
}
