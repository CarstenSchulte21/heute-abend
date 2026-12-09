// Claude als Filmkritiker: wählt aus den verfügbaren Kandidaten die besten für euch aus,
// begründet jede Wahl und schlägt zusätzlich ältere Perlen aus eigener Filmkenntnis vor.
// Der Anthropic-Schlüssel bleibt auf dem Gerät; die Anfrage geht direkt vom iPhone an Anthropic.
import { st, save, SERVICES } from './store.js';
import * as api from './api.js';
import * as reco from './reco.js';
import * as demo from './demo.js';

export const MODELS = {
  'claude-opus-5-5': { n: 'Claude Opus 5.5', d: 'beste Begründungen, etwa 15 Cent pro Abend' },
  'claude-sonnet-5-5': { n: 'Claude Sonnet 5.5', d: 'etwas knapper, etwa 8 Cent pro Abend' },
};
const URL_ = 'https://api.anthropic.com/v1/messages';
const today = () => new Date().toLocaleDateString('sv-SE');
const RL = { 3: 'großartig', 2: 'gut', 1: 'ging so', 0: 'nicht unser Fall' };

export const enabled = () => !!(st.demo || (st.keys.anthropic || '').trim());

// Fingerabdruck des Geschmacks: ändert er sich, lohnt eine neue Auswahl
function sig() {
  const r = Object.entries(st.ratings).map(([k, v]) => k + v.r).sort().join(',') + Object.entries(st.seen).filter(([, v]) => v.d != null).map(([k, v]) => k + v.d).sort().join(',');
  return [r.length, hash(r), Object.keys(st.seen).length, Math.floor((Object.keys(st.nope || {}).length + Object.keys(st.watch).length) / 10), st.vetos.join('.'), st.gems, st.services.join('.'), st.model, st.imdbMin].join('|');
}
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

// Ist die gespeicherte Auswahl für heute noch gültig?
export function cached() {
  const c = st.critic;
  return c && c.day === today() && c.sig === sig() && (st.demo || c.model !== 'demo') ? c : null;
}

class CriticError extends Error { constructor(m, code) { super(m); this.code = code; } }

async function call(body) {
  const k = (st.keys.anthropic || '').trim();
  let r;
  try {
    r = await fetch(URL_, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': k,
        'anthropic-version': '2026-10-21',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify(body),
    });
  } catch { throw new CriticError('Claude ist gerade nicht erreichbar.', 'net'); }
  let d = null; try { d = await r.json(); } catch {}
  if (!r.ok) {
    const msg = (d && d.error && d.error.message) || '';
    if (r.status === 401 || r.status === 403) throw new CriticError('Der Anthropic-Schlüssel wurde abgelehnt.', 'auth');
    if (/credit balance/i.test(msg)) throw new CriticError('Bei Anthropic ist kein Guthaben mehr. Unter platform.claude.com → Billing aufladen.', 'credit');
    if (r.status === 429) throw new CriticError('Claude bekommt gerade zu viele Anfragen. Später nochmal.', 'quota');
    if (r.status === 529 || r.status >= 500) throw new CriticError('Claude ist gerade überlastet. Später nochmal.', 'busy');
    throw new CriticError(`Claude meldet einen Fehler (${r.status}). ${msg}`.trim(), 'http');
  }
  return d;
}

// Schlüssel prüfen: kurze Anfrage. Kommt sie durch die Anmeldung, ist der Schlüssel gültig.
export async function testKey(v) {
  const k = v.trim();
  let r;
  try {
    r = await fetch(URL_, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': k, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: st.model, max_tokens: 64, output_config: { effort: 'low' }, messages: [{ role: 'user', content: 'Antworte nur mit: ok' }] }),
    });
  } catch { throw new CriticError('Anthropic ist nicht erreichbar.', 'net'); }
  if (r.ok) return true;
  let msg = ''; try { msg = ((await r.json()).error || {}).message || ''; } catch {}
  if (r.status === 401 || r.status === 403) throw new CriticError('Der Schlüssel wurde abgelehnt.', 'auth');
  if (/credit balance/i.test(msg)) throw new CriticError('Schlüssel gültig, aber noch kein Guthaben. Unter „Billing“ aufladen.', 'credit');
  if (r.status === 400) return true; // Anmeldung ok, nur die Testfrage passte nicht
  if (r.status === 429 || r.status >= 500) return true;
  throw new CriticError(`Fehler ${r.status}: ${msg}`, 'http');
}

const SYSTEM = `Du bist ein erfahrener, leidenschaftlicher Filmkritiker mit enzyklopädischem Wissen über Kino und Serien aller Jahrzehnte und Länder. Du berätst ein Paar, das abends gemeinsam etwas schauen will. Die beiden haben denselben Geschmack; du sprichst sie mit "ihr" an.

So arbeitest du:
- Lies ihre Bewertungen wie ein Kritiker: Was verbindet die Titel, die sie großartig fanden? Tonfall, Erzählweise, Tempo, Figuren, Humor, Regiehandschrift, Themen. Und was trennt sie von denen, die ihnen nicht gefielen? Daraus leitest du ihren Geschmack ab, nicht aus Genre-Etiketten.
- Wähle aus den Kandidaten diejenigen, die wirklich zu diesem Geschmack passen. Lieber ein überraschender, aber treffender Titel als ein naheliegender Blockbuster. Qualität zählt: keine mittelmäßigen Titel, nur weil das Genre stimmt.
- Begründe jede Wahl in 4 bis 5 Sätzen auf Deutsch, konkret und mit Haltung, wie in einer guten Kritik. Beziehe dich, wo es trägt, ausdrücklich auf einen oder zwei Titel, die sie bewertet haben, und sag, was genau verbindet (zum Beispiel "derselbe trockene Humor wie in Fargo" oder "erzählt so geduldig wie Paris, Texas"). Sag, was den Titel handwerklich oder erzählerisch auszeichnet (Regie, Drehbuch, Schauspiel, Atmosphäre, Tempo), und für welche Art Abend er sich eignet. Wenn es einen ehrlichen Haken gibt (langsamer Einstieg, Untertitel, harte Szenen), nenne ihn kurz.
- Keine Inhaltsangabe nacherzählen, keine Spoiler, keine Floskeln wie "ein Muss", "atemberaubend", "Meisterwerk", "fesselnd von der ersten Minute".
- Ältere Perlen: Schlage zusätzlich Titel vor, die mindestens 15 Jahre alt oder abseits des Mainstreams sind und die heute kaum jemand empfiehlt, die aber genau zu ihnen passen. Die App prüft danach selbst, ob sie bei ihren Diensten laufen; nenne deshalb Titel, die in Deutschland plausibel bei Streamingdiensten oder in den Mediatheken von ARD, ZDF oder Arte zu finden sind.
- Nichts vorschlagen, was sie schon gesehen oder bewertet haben, und nichts aus den ausgeschlossenen Genres.`;

const SCHEMA = {
  type: 'object',
  properties: {
    geschmack: { type: 'string', description: 'Ihr Geschmack in 2 Sätzen, wie ein Kritiker ihn zusammenfasst.' },
    picks: {
      type: 'array',
      description: 'Die besten Kandidaten für heute, bester zuerst, 12 bis 16 Stück.',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Schlüssel des Kandidaten genau wie angegeben, z. B. movie:123' },
          why: { type: 'string', description: '4 bis 5 Sätze Kritik und Begründung' },
          ref: { type: 'string', description: 'Titel eines bewerteten Lieblings, auf den sich die Begründung stützt, sonst leer' },
        },
        required: ['key', 'why', 'ref'], additionalProperties: false,
      },
    },
    pearls: {
      type: 'array',
      description: '5 bis 8 ältere Perlen aus eigener Kenntnis, die nicht unter den Kandidaten sind.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Deutscher Titel' },
          original_title: { type: 'string' },
          year: { type: 'integer' },
          type: { type: 'string', enum: ['movie', 'tv'] },
          why: { type: 'string', description: '4 bis 5 Sätze Kritik und Begründung' },
          ref: { type: 'string' },
        },
        required: ['title', 'original_title', 'year', 'type', 'why', 'ref'], additionalProperties: false,
      },
    },
    potw: {
      type: 'object',
      description: 'Perle der Woche: der eine ältere Titel (aus Kandidaten oder Perlen), für den du dich am meisten begeisterst.',
      properties: {
        key: { type: 'string', description: 'Schlüssel des Kandidaten oder "perle:N" (N = Position in pearls, ab 0)' },
        story: { type: 'string', description: '4 bis 6 Sätze: Warum dieser Titel heute noch packt, was ihn besonders macht, Entstehung oder Wirkung, und warum gerade für euch.' },
      },
      required: ['key', 'story'], additionalProperties: false,
    },
  },
  required: ['geschmack', 'picks', 'pearls', 'potw'], additionalProperties: false,
};

function tasteText() {
  const rated = Object.values(st.ratings).filter(r => r.meta && r.meta.t).sort((a, b) => b.r - a.r || b.at - a.at).slice(0, 160);
  const line = m => `${m.t}${m.y ? ` (${m.y}` : ' ('}${m.type === 'tv' ? ', Serie' : ', Film'}${m.people && m.people.length ? ', ' + m.people[0] : ''})`;
  const nfx = Object.values(st.seen).filter(s => s.d != null && s.meta && s.meta.t);
  const by = r => [...rated.filter(x => x.r === r).map(x => '- ' + line(x.meta) + (x.again ? ' – würden wir nochmal schauen' : '') + (x.fav ? ' – Liebling' : '')),
    ...nfx.filter(s => s.d === r).slice(0, 40).map(s => '- ' + line(s.meta) + ` – aus dem Netflix-Verlauf: ${s.n} von ${s.eps} Folgen ${s.d >= 2 ? 'geschaut' : 'geschaut, dann abgebrochen'}`)].join('\n') || '- (keine)';
  const short = m => `${m.t}${m.y ? ` (${m.y})` : ''}`;
  const likes = Object.values(st.watch).filter(w => w.meta && w.meta.t).sort((a, b) => b.added - a.added).slice(0, 50).map(w => short(w.meta)).join('; ');
  const nopes = Object.values(st.nope || {}).filter(n => n.meta && n.meta.t).sort((a, b) => b.at - a.at).slice(0, 60).map(n => short(n.meta)).join('; ');
  const seen = Object.values(st.seen).filter(s => s.d == null && s.meta && s.meta.t).slice(0, 150).map(s => s.meta.t).join('; ');
  return `IHRE BEWERTUNGEN
Großartig:
${by(3)}
Gut:
${by(2)}
Ging so:
${by(1)}
Nicht unser Fall:
${by(0)}
${likes ? `\nAuf die Merkliste gelegt, also "mehr davon" (noch nicht gesehen): ${likes}\n` : ''}${nopes ? `\nVon euch weggewischt, also "eher nicht" (leises Signal, nicht so stark wie eine Wertung): ${nopes}\n` : ''}${seen ? `\nSchon gesehen (ohne Wertung, nicht vorschlagen): ${seen}\n` : ''}
Nie vorschlagen: ${st.vetos.map(g => reco.GL[g]).join(', ') || 'nichts'}
Ihre Dienste: ${st.services.map(s => SERVICES[s].n).join(', ')}
Gewünschter Anteil älterer Perlen: ${st.gems} von 5 Vorschlägen
Untertitel und Originalfassung sind für sie in Ordnung.`;
}
function candText(c) {
  return c.map(it => [
    it.key, `${it.t}${it.ot && it.ot !== it.t ? ` / ${it.ot}` : ''}`, it.y || '?',
    it.type === 'tv' ? `Serie${it.seasons ? `, ${it.seasons} St.` : ''}` : `Film${it.runtime ? `, ${it.runtime} Min.` : ''}`,
    it.genres.map(g => reco.GL[g]).join('/'),
    it.people && it.people.length ? it.people.slice(0, 2).join(', ') : '',
    it.omdb && it.omdb.imdb ? `IMDb ${it.omdb.imdb.toFixed(1)}` : it.va ? `TMDB ${it.va.toFixed(1)}` : '',
    it.avail && it.avail.svc ? SERVICES[it.avail.svc].n : '',
    (it.overview || '').replace(/\s+/g, ' ').slice(0, 180),
  ].join(' | ')).join('\n');
}

// Vorgeschlagene Perlen bei TMDB suchen und prüfen, ob sie bei euch laufen
async function verifyPearl(p) {
  const type = p.type === 'tv' ? 'tv' : 'movie';
  const tries = [p.original_title, p.title].filter(Boolean);
  let hit = null;
  for (const q of tries) {
    const r = await api.tmdb(`/search/${type}`, { query: q, ...(p.year ? { [type === 'movie' ? 'year' : 'first_air_date_year']: p.year } : {}) }, 7 * 864e5);
    const res = (r && r.results) || [];
    hit = res.find(x => { const y = +((x.release_date || x.first_air_date || '').slice(0, 4)); return !p.year || !y || Math.abs(y - p.year) <= 1; }) || null;
    if (hit) break;
  }
  if (!hit) return null;
  const it0 = reco.norm(hit, type);
  if (reco.isExcluded(it0)) return null;
  const d = await api.details(type, hit.id);
  const it = reco.fromDetails(d, type);
  if (reco.isExcluded(it)) return null;
  const a = reco.availFromTmdb(await api.providersOf(type, hit.id));
  if (!a.svc) return null;
  try { it.omdb = await api.omdb(it.imdbId); } catch { it.omdb = null; }
  if (!reco.passesImdb(it)) return null;
  it.avail = { ...a, checked: Date.now() };
  it.pearl = true;
  it.critic = p.why; it.cref = p.ref || '';
  return it;
}

// Hauptfunktion: liefert { day, sig, at, model, geschmack, picks:[{key,why,ref}], pearls:[items], potw:{key,story} }
export async function run(pool, onStep = () => {}) {
  const cands = pool.filter(it => reco.passesImdb(it)).slice(0, 60);
  let out;
  if (st.demo) {
    onStep('Claude sichtet als Filmkritiker (Testdaten) …');
    out = await demo.critic(cands, st.ratings);
  } else {
    onStep('Claude sichtet als Filmkritiker … das dauert etwa eine halbe Minute');
    const d = await call({
      model: st.model,
      max_tokens: 24000,
      system: SYSTEM,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: `${tasteText()}\n\nKANDIDATEN, DIE HEUTE BEI IHREN DIENSTEN LAUFEN (Schlüssel | Titel | Jahr | Art | Genres | Regie/Macher | Wertung | Dienst | Inhalt):\n${candText(cands)}\n\nWähle 12 bis 16 Kandidaten und schlage 5 bis 8 ältere Perlen außerhalb der Liste vor. Bestimme eine Perle der Woche.` }],
    });
    if (d.stop_reason === 'refusal') throw new CriticError('Claude wollte diese Auswahl nicht treffen.', 'http');
    const txt = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    try { out = JSON.parse(txt); } catch { throw new CriticError(d.stop_reason === 'max_tokens' ? 'Claudes Antwort war zu lang.' : 'Claudes Antwort war nicht lesbar.', 'http'); }
    out.usage = d.usage || null;
  }
  const keys = new Set(cands.map(c => c.key));
  const picks = (out.picks || []).filter(p => keys.has(p.key) && p.why);
  onStep('Prüfe Claudes Perlen-Tipps bei euren Diensten …');
  const raw = (out.pearls || []).slice(0, 8);
  const ver = await Promise.all(raw.map(p => verifyPearl(p).catch(() => null)));
  const pearls = [], idx = {};
  ver.forEach((it, i) => { if (it && !keys.has(it.key) && !pearls.some(x => x.key === it.key)) { idx[i] = it.key; pearls.push(it); } });
  let potw = null;
  if (out.potw && out.potw.story) {
    const m = /^perle:(\d+)$/.exec(out.potw.key || '');
    const k = m ? idx[+m[1]] : (keys.has(out.potw.key) ? out.potw.key : null);
    if (k) potw = { key: k, story: out.potw.story };
  }
  const res = { day: today(), sig: sig(), at: Date.now(), model: st.demo ? 'demo' : st.model, geschmack: out.geschmack || '', picks, pearls, potw, usage: out.usage || null };
  st.critic = res; save();
  return res;
}

// Claudes Auswahl auf den Kandidaten-Pool legen: Reihenfolge und Begründungen
export function apply(pool, c) {
  if (!c || (!st.demo && c.model === 'demo')) return pool;
  const by = new Map(pool.map(it => [it.key, it]));
  for (const p of c.pearls || []) if (!by.has(p.key) && !reco.isExcluded(p)) { const it = { ...p }; by.set(it.key, it); pool.push(it); }
  (c.picks || []).forEach((p, i) => { const it = by.get(p.key); if (it) { it.critic = p.why; it.cref = p.ref || ''; it.crank = i; } });
  (c.pearls || []).forEach((p, i) => { const it = by.get(p.key); if (it && it.crank == null) { it.critic = p.why; it.cref = p.cref || ''; it.crank = 100 + i; it.pearl = true; } });
  return pool;
}
