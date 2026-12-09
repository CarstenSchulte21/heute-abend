import { st, save, SERVICES, key, resetAll, exportData, importData } from './store.js';
import * as api from './api.js';
import * as reco from './reco.js';
import * as sync from './sync.js';
import * as critic from './critic.js';
const delR = k => { delete st.ratings[k]; (st.del ||= {})['r|' + k] = Date.now(); };
const delW = k => { delete st.watch[k]; (st.del ||= {})['w|' + k] = Date.now(); };

// ---------- Hilfen ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D = 864e5;
const RT = [[3, 'Großartig', '★★★'], [2, 'Gut', '★★'], [1, 'Ging so', '★'], [0, 'Nicht unser Fall', '✕']];
const rl = r => RT.find(o => o[0] === r) || RT[1];
const fdate = ts => new Date(ts).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
const daysLeft = ts => Math.max(0, Math.ceil((ts - Date.now()) / D));
const ago = ts => { if (!ts) return ''; const m = Math.round((Date.now() - ts) / 6e4); return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} Tagen`; };
const num = n => n == null ? '' : String(n).replace('.', ',');
const hue = id => (id * 47) % 360;
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
const svcB = k => k && SERVICES[k] ? `<span class="svc"><i style="background:${SERVICES[k].c}">${esc(SERVICES[k].l)}</i>${esc(SERVICES[k].n)}</span>` : '';
function ratB(it) {
  const o = it.omdb, own = st.ratings[it.key];
  let h = own ? `<span class="rat"><b class="own">Ihr</b> ${esc(rl(own.r)[1])}</span>` : '';
  if (o && o.imdb) h += `<span class="rat"><b class="imdb">IMDb</b> ${num(o.imdb.toFixed(1))}</span>`;
  else if (it.va && !o) h += `<span class="rat" title="TMDB-Nutzerwertung"><b class="imdb" style="background:#01b4e4;color:#fff">TMDB</b> ${num(it.va.toFixed(1))}</span>`;
  if (o && o.rt != null) h += `<span class="rat"><b class="rt ${o.rt >= 60 ? 'fresh' : 'rotten'}">RT</b> ${o.rt} %</span>`;
  return h;
}
function deadline(a) {
  if (!a || !a.until || !a.svc) return '';
  const s = SERVICES[a.svc];
  if (s && s.mediathek) return `In der ${esc(s.n)} nur bis ${fdate(a.until)}`;
  if (daysLeft(a.until) <= 30) return `Bald weg: nur noch bis ${fdate(a.until)} bei ${esc(s ? s.n : '')}`;
  return '';
}
function poster(it, opt = {}) {
  const src = it.backdrop && !opt.portrait ? api.img(it.backdrop, 'w780') : api.img(it.poster, 'w500');
  const h = hue(it.id || 1);
  const a = it.avail || {};
  const left = a.until ? daysLeft(a.until) : null;
  return `<div class="poster" style="background:linear-gradient(160deg,hsl(${h} 45% 18%) 0%,hsl(${(h + 40) % 360} 50% 38%) 120%)">
    ${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="shape" style="width:70%;aspect-ratio:1;right:-18%;top:10%;background:radial-gradient(circle at 35% 35%,hsl(${(h + 40) % 360} 60% 55% / .7),transparent 70%)"></span>`}
    ${opt.hero ? '' : `<div class="badges">${it.pearl ? '<span class="badge gem">◆ Perle</span>' : ''}<span class="badge">${it.type === 'movie' ? 'Film' : 'Serie'}</span>${a.omu ? '<span class="badge">OmU</span>' : ''}${left != null && left <= 14 ? `<span class="badge red">noch ${left} ${left === 1 ? 'Tag' : 'Tage'}</span>` : ''}</div>`}
    <div class="ptitle">${esc(it.t)}</div>
    <div class="pmeta">${[it.y, it.genres.slice(0, 2).map(g => reco.GL[g]).join(', '), it.type === 'movie' ? (it.runtime ? it.runtime + ' Min.' : '') : (it.seasons ? `${it.seasons} ${it.seasons === 1 ? 'Staffel' : 'Staffeln'}` : '') + (it.runtime ? ` · Folgen à ${it.runtime} Min.` : '')].filter(Boolean).map(esc).join(' · ')}</div>
  </div>`;
}
function whyH(it, full) {
  if (it.critic) return `<p class="bc">◇ Claudes Urteil${it.cref ? ` · weil ihr <b>${esc(it.cref)}</b> mochtet` : ''}</p><p class="why cr">${esc(it.critic)}</p>`;
  return `${becauseH(it)}<p class="why"${full ? ' style="margin:0"' : ''}>${esc(reco.whyText(it, it.because))}</p>`;
}
function becauseH(it) {
  const b = it.because;
  if (!b) return '';
  return `<p class="bc">Weil ihr <b>${esc(b.t)}</b> ${b.r === 3 ? 'mit „Großartig“ bewertet habt' : 'mochtet'}</p>`;
}
const availRow = it => {
  const a = it.avail || {};
  if (a.svc) return `${svcB(a.svc)}<span><span class="dot" style="background:var(--ok)"></span> ${SERVICES[a.svc].mediathek ? 'kostenlos' : 'im Abo'}</span><span>geprüft ${ago(a.checked)}</span>`;
  if (a.rent) return '<span><span class="dot" style="background:var(--mute)"></span> in keinem eurer Dienste, nur zum Leihen oder Kaufen</span>';
  if (a.checked) return '<span><span class="dot" style="background:var(--line)"></span> läuft gerade bei keinem eurer Dienste</span>';
  return '';
};
async function addInfo(it, fresh = false) {
  // OMDb-Bewertungen und genaue Verfügbarkeit (Fristen, Sprache) nachladen
  if (!it.imdbId) {
    try { const d = await api.details(it.type, it.id); Object.assign(it, reco.fromDetails(d, it.type), { seed: it.seed, s: it.s, avail: it.avail }); it.pearl = reco.isPearl(it); } catch {}
  }
  const jobs = [];
  if (it.omdb === undefined) jobs.push(api.omdb(it.imdbId).then(o => { it.omdb = o; }).catch(e => { it.omdb = null; if (e.code === 'auth') toast('OMDb: ' + e.message); }));
  if (!it.avail || !it.avail.full || fresh) jobs.push(reco.resolveAvail(it, fresh).then(a => { it.avail = { ...a, full: true }; }).catch(() => {}));
  await Promise.all(jobs);
  if (!it.because) it.because = reco.because(it);
  return it;
}

// ---------- Einrichtung ----------
const setup = { step: 'welcome', starters: null, i: 0, favs: [] };
const STEPS = ['keys', 'dienste', 'quick', 'lieblinge', 'vetos'];
function stepsBar() { const i = STEPS.indexOf(setup.step); return `<div class="steps">${STEPS.map((s, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div>`; }
function renderSetup() {
  const el = $('#app'); el.className = 'app setup'; el.onclick = null; $('#tabs').hidden = true;
  const s = setup.step;
  if (s === 'welcome') {
    el.innerHTML = `<div class="hero">
      <div class="quick" style="height:min(38svh,300px)">${poster({ id: 7, t: 'Heute Abend', type: 'movie', genres: [], y: null }, { hero: true })}</div>
      <h1 style="margin-top:22px">Schluss mit ewigem Suchen.</h1>
      <p style="margin-top:10px">Diese App lernt euren gemeinsamen Geschmack und schlägt jeden Abend ein paar Filme und Serien vor, die in euren Abos und Mediatheken gerade laufen. Dazu ältere Perlen, die euch sonst niemand zeigt.</p>
      <p class="sub">Die Einrichtung dauert etwa 10 Minuten. Alles bleibt auf diesem iPhone.</p>
      <div class="foot" style="flex-direction:column"><button class="btn primary" data-go="keys">Einrichten</button><button class="btn" id="demo">Erst mit Testdaten ausprobieren</button><button class="btn" id="join">Ich habe einen Verbindungs-Code</button></div>
    </div>`;
    $('#demo').onclick = () => { st.demo = true; save(); setup.step = 'dienste'; renderSetup(); };
    $('#join').onclick = () => joinSheet();
  }
  if (s === 'keys') {
    el.innerHTML = `<div class="pad">${stepsBar()}<h1 style="margin-top:14px">Zugangsschlüssel</h1>
      <p style="margin-top:10px">Die App holt ihre Daten bei drei kostenlosen Diensten. Dafür braucht ihr je einen Schlüssel. Er bleibt nur auf diesem iPhone.</p>
      ${keysForm()}
      <div class="foot"><button class="btn" data-go="welcome">Zurück</button><button class="btn primary" id="kgo">Weiter</button></div></div>`;
    bindKeys();
    $('#kgo').onclick = async () => {
      const ok = await checkKey('tmdb');
      if (!ok) return toast('Ohne TMDB-Schlüssel geht es leider nicht.');
      if (st.keys.omdb) await checkKey('omdb');
      if (st.keys.sa) await checkKey('sa');
      if (st.keys.anthropic) await checkKey('anthropic');
      setup.step = 'dienste'; renderSetup();
    };
  }
  if (s === 'dienste') {
    el.innerHTML = `<div class="pad">${stepsBar()}<h1 style="margin-top:14px">Eure Dienste</h1>
      <p style="margin-top:10px">Vorgeschlagen wird nur, was hier ohne Aufpreis läuft.</p>
      <div class="svcgrid">${svcChecks()}</div>
      <div class="foot"><button class="btn" data-go="${st.demo ? 'welcome' : 'keys'}">Zurück</button><button class="btn primary" data-go="quick">Weiter</button></div></div>`;
    bindSvc();
  }
  if (s === 'quick') renderQuick();
  if (s === 'lieblinge') {
    el.innerHTML = `<div class="pad">${stepsBar()}<h1 style="margin-top:14px">Eure Lieblinge</h1>
      <p style="margin-top:10px">Welche Filme oder Serien habt ihr zusammen besonders geliebt? Drei bis zehn reichen.</p>
      <input class="field" id="fq" type="search" placeholder="Titel suchen" autocomplete="off" enterkeyhint="search">
      <ul class="list" id="fres"></ul>
      <h2>Ausgewählt</h2><ul class="list" id="fsel"></ul>
      <div class="foot"><button class="btn" data-go="quick">Zurück</button><button class="btn primary" data-go="vetos">Weiter</button></div></div>`;
    const draw = () => {
      const favs = Object.values(st.ratings).filter(r => r.r === 3 && r.fav);
      $('#fsel').innerHTML = favs.map(r => `<li class="item">${thumb(r.meta)}<div><h3>${esc(r.meta.t)}</h3><p>${esc(r.meta.y || '')}</p></div><button class="ibtn" data-unfav="${esc(key(r.meta.type, r.meta.id))}" aria-label="Entfernen">✕</button></li>`).join('') || '<li class="sub">Noch keine ausgewählt.</li>';
    };
    searchBox($('#fq'), $('#fres'), it => `<button class="ibtn ${st.ratings[it.key] && st.ratings[it.key].fav ? 'on' : ''}" data-fav="${esc(it.key)}">${st.ratings[it.key] && st.ratings[it.key].fav ? '✓' : 'Liebling'}</button>`,
      (it, b) => { rate(it, 3, false, true); b.classList.add('on'); b.textContent = '✓'; draw(); });
    $('#fsel').onclick = e => { const b = e.target.closest('[data-unfav]'); if (b) { delR(b.dataset.unfav); save(); draw(); } };
    draw();
  }
  if (s === 'vetos') {
    el.innerHTML = `<div class="pad">${stepsBar()}<h1 style="margin-top:14px">Nie vorschlagen</h1>
      <p style="margin-top:10px">Was soll gar nicht auftauchen? Das lässt sich später unter „Geschmack“ ändern.</p>
      <div class="tags" id="vt">${vetoTags()}</div>
      <div class="foot"><button class="btn" data-go="lieblinge">Zurück</button><button class="btn primary" id="done">Los geht’s</button></div></div>`;
    $('#vt').onclick = vetoClick;
    $('#done').onclick = () => { st.onboarded = true; save(); startMain(); };
  }
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { setup.step = b.dataset.go; renderSetup(); scrollTo(0, 0); });
}
function keysForm() {
  const k = st.keys;
  const block = (id, title, need, help) => `<div class="box"><b>${title}</b> <span class="sub">${need}</span>
    <div class="keyrow"><input class="field" id="k-${id}" value="${esc(k[id])}" placeholder="Schlüssel einfügen" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" data-test="${id}">Prüfen</button></div>
    <div id="ks-${id}" class="sub" style="margin-top:6px"></div>
    <details class="help"><summary>So bekommt ihr ihn</summary><ol>${help}</ol></details></div>`;
  return block('tmdb', 'TMDB', 'nötig: Filme, Serien, Verfügbarkeit',
      `<li>Kostenloses Konto auf <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org</a> anlegen und die E-Mail bestätigen.</li>
       <li>In den <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">API-Einstellungen</a> einen Schlüssel anfordern: Typ „Developer“, Zweck „privat“.</li>
       <li>Den „API-Schlüssel“ oder das „Lesezugriffs-Token“ kopieren und oben einfügen.</li>`)
    + block('omdb', 'OMDb', 'empfohlen: IMDb und Rotten Tomatoes',
      `<li>Auf <a href="https://www.omdbapi.com/apikey.aspx" target="_blank" rel="noopener">omdbapi.com</a> „FREE (1,000 daily limit)“ wählen und E-Mail eintragen.</li>
       <li>In der Mail zuerst den Aktivierungslink antippen.</li><li>Den Schlüssel aus der Mail oben einfügen.</li>`)
    + block('sa', 'Streaming Availability', 'empfohlen: „Bald weg“, Mediathek-Fristen, OmU',
      `<li>Der <a href="https://docs.movieofthenight.com/guide/authentication" target="_blank" rel="noopener">Anleitung von Movie of the Night</a> folgen und den kostenlosen Plan abonnieren.</li>
       <li>Den angezeigten Schlüssel („X-RapidAPI-Key“) kopieren und oben einfügen.</li>`)
    + block('anthropic', 'Claude (Anthropic)', 'optional: Claude wählt als Filmkritiker aus und begründet',
      `<li>Auf <a href="https://platform.claude.com" target="_blank" rel="noopener">platform.claude.com</a> ein Konto anlegen (nicht dasselbe wie das Claude-Abo).</li>
       <li>Unter „Billing“ ein kleines Guthaben aufladen, z. B. 10 €, und unter „Limits“ ein Monatslimit setzen, z. B. 10 €.</li>
       <li>Unter „API Keys“ → „Create Key“ einen Schlüssel anlegen, kopieren und oben einfügen.</li>
       <li>Kosten: etwa 15 Cent pro Abend mit Opus, 8 Cent mit Sonnet. Das Modell lässt sich unter „Geschmack“ wählen.</li>`);
}
async function checkKey(id) {
  const inp = $('#k-' + id), out = $('#ks-' + id);
  const v = (inp ? inp.value : st.keys[id]).trim();
  st.keys[id] = v; save();
  if (!v) { if (out) out.innerHTML = ''; return false; }
  if (out) out.innerHTML = 'Prüfe …';
  try { if (id === 'anthropic') await critic.testKey(v); else await api.testKey(id, v); if (out) out.innerHTML = '<span class="ok">✓ Funktioniert</span>'; return true; }
  catch (e) { if (out) out.innerHTML = `<span class="err">${esc(e.message)}</span>`; return false; }
}
function bindKeys() {
  document.querySelectorAll('[data-test]').forEach(b => b.onclick = () => checkKey(b.dataset.test));
  for (const id of ['tmdb', 'omdb', 'sa', 'anthropic']) { const i = $('#k-' + id); if (i) i.onchange = () => { st.keys[id] = i.value.trim(); save(); }; }
}
const svcChecks = () => Object.entries(SERVICES).map(([k, s]) => `<label><input type="checkbox" data-svc="${k}" ${st.services.includes(k) ? 'checked' : ''}><span class="svci" style="background:${s.c}">${esc(s.l)}</span>${esc(s.n)}</label>`).join('');
function bindSvc(after) {
  document.querySelectorAll('[data-svc]').forEach(c => c.onchange = () => {
    const k = c.dataset.svc;
    st.services = c.checked ? [...new Set([...st.services, k])] : st.services.filter(x => x !== k);
    save(); if (after) after();
  });
}
const vetoTags = () => reco.VETO_OPTIONS.map(g => `<button class="tag" data-veto="${g}" aria-pressed="${st.vetos.includes(g)}">${esc(reco.GL[g])}</button>`).join('');
function vetoClick(e) {
  const b = e.target.closest('[data-veto]'); if (!b) return;
  const g = b.dataset.veto;
  st.vetos = st.vetos.includes(g) ? st.vetos.filter(x => x !== g) : [...st.vetos, g];
  b.setAttribute('aria-pressed', st.vetos.includes(g)); save(); pool = null;
}
async function renderQuick() {
  const el = $('#app');
  el.innerHTML = `<div class="pad">${stepsBar()}<h1 style="margin-top:14px">Schnell-Bewertung</h1>
    <p class="sub" id="qp" style="margin-top:6px">Lädt bekannte Titel …</p><div class="progress"><i id="qbar" style="width:0"></i></div>
    <div id="qcard" class="quick"><div class="loading"><div><div class="spin"></div>Lädt …</div></div></div>
    <div class="rgrid" style="margin-top:12px" id="qbtn">${RT.map(([r, l, i]) => `<button class="rbtn ${r === 0 ? 'no' : ''}" data-q="${r}"><b>${i}</b>${l}</button>`).join('')}</div>
    <button class="btn wide" data-q="-1" style="margin-top:8px">Kenne ich nicht</button>
    <div class="foot"><button class="btn" data-go="dienste">Zurück</button><button class="btn primary" data-go="lieblinge" id="qnext">Weiter</button></div></div>`;
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { setup.step = b.dataset.go; renderSetup(); scrollTo(0, 0); });
  if (!setup.starters) {
    try { setup.starters = await reco.starterSet(); }
    catch (e) { $('#qcard').innerHTML = `<div class="loading"><div><b>Das hat nicht geklappt.</b><br>${esc(e.message)}<br><br><button class="btn" id="qretry">Nochmal</button></div></div>`; $('#qretry').onclick = renderQuick; return; }
  }
  const list = setup.starters;
  const draw = () => {
    while (setup.i < list.length && st.ratings[list[setup.i].key]) setup.i++;
    const n = Object.keys(st.ratings).length;
    $('#qp').textContent = `${Math.min(setup.i + 1, list.length)} von ${list.length} · ${n} bewertet${n < 8 ? ' · ab 8 wird es gut' : ''}`;
    $('#qbar').style.width = (setup.i / list.length * 100) + '%';
    if (setup.i >= list.length) { $('#qcard').innerHTML = '<div class="loading"><div><b>Geschafft.</b><br>Weiter geht es mit euren Lieblingen.</div></div>'; $('#qbtn').hidden = true; return; }
    const it = list[setup.i];
    $('#qcard').innerHTML = poster(it, { portrait: false });
  };
  el.onclick = e => {
    const b = e.target.closest('[data-q]'); if (!b || setup.i >= list.length) return;
    const r = +b.dataset.q, it = list[setup.i];
    if (r >= 0) rate(it, r);
    setup.i++; draw();
  };
  draw();
}

// ---------- Bewerten, Merken ----------
function rate(it, r, again = false, fav = false) {
  const prev = st.ratings[it.key];
  st.ratings[it.key] = { r, again, fav: fav || (prev && prev.fav) || false, at: Date.now(), meta: reco.meta(it) };
  delete st.seen[it.key];
  if (st.watch[it.key]) { delW(it.key); updatePip(); }
  if (st.nope) delete st.nope[it.key];
  if (st.pick && st.pick.key === it.key) st.pick = null;
  save(); pool = pool && pool.filter(x => x.key !== it.key);
  enrichMeta(it.key, it);
}
async function enrichMeta(k, it) {
  if (it.kw && it.kw.length && it.people && it.people.length) return;
  try {
    const d = await api.details(it.type, it.id);
    const f = reco.fromDetails(d, it.type);
    if (st.ratings[k]) { st.ratings[k].meta = reco.meta(f); save(); }
  } catch {}
}
function addWatch(it) {
  if (st.nope) delete st.nope[it.key];
  st.watch[it.key] = { added: Date.now(), meta: reco.meta(it), info: infoOf(it), status: it.avail && it.avail.checked ? slimAvail(it.avail) : null };
  save(); toast('Auf der Merkliste'); updatePip();
  if (!st.watch[it.key].status) checkWatch(it.key).then(() => { if (view === 'liste') renderListe(); });
}
// Was die Merkliste zum Sortieren braucht
const infoOf = it => ({ imdb: reco.imdbOf(it), rt: it.omdb && it.omdb.rt != null ? it.omdb.rt : null, runtime: it.runtime || null, seasons: it.seasons || null, why: it.critic || (st.watch[it.key] && st.watch[it.key].info && st.watch[it.key].info.why) || '' });
const slimAvail = a => ({ svc: a.svc || null, rent: !!a.rent, until: a.until || null, omu: !!a.omu, checked: a.checked || Date.now() });
async function checkWatch(k, fresh = false) {
  const w = st.watch[k]; if (!w) return;
  const [type, id] = k.split(':');
  const it = reco.fromDetails(await api.details(type, +id), type);
  try { it.omdb = await api.omdb(it.imdbId); } catch { it.omdb = null; }
  const a = await reco.resolveAvail(it, fresh);
  w.info = infoOf(it);
  const had = !!w.status, was = had && w.status.svc;
  w.status = slimAvail(a);
  if (had && !was && a.svc) w.fresh = true;
  w.meta = reco.meta(it);
  save();
}

// ---------- Hauptansicht ----------
let view = 'abend', pool = null, building = false, buildStep = '', poolErr = null, current = [];
function startMain() {
  const el = $('#app'); el.className = 'app'; el.onclick = null;
  $('#tabs').hidden = false;
  el.innerHTML = `
  <section class="view" id="v-abend">
    <header class="top"><div><h1>Heute Abend</h1><div class="sub" id="checked"></div></div><button class="link" id="refresh">Neu prüfen</button></header>
    <div id="banner"></div>
    <div class="chips" id="chips"></div>
    <div class="stage" id="stage"></div>
    <div class="actions">
      <button class="act" data-act="no"><b>✕</b>Heute nicht</button>
      <button class="act" data-act="seen"><b>★</b>Gesehen</button>
      <button class="act primary" data-act="keep"><b>＋</b>Merken</button>
    </div>
    <p class="note">Wischen: links „Heute nicht“, rechts „Merken“. Antippen für Details.</p>
    <div id="potwslot"></div>
  </section>
  <section class="view" id="v-liste"></section>
  <section class="view" id="v-geschmack"></section>`;
  $('#refresh').onclick = () => { api.dropCache(k => k.includes('/discover/') || k.includes('/watch/providers?') || k.startsWith('s:')); pool = null; loadPool(true); };
  $('#chips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; st.filters[b.dataset.k] = b.dataset.v; save(); chips(); renderDeck(); };
  document.querySelector('#v-abend .actions').onclick = e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); };
  $('#stage').onclick = e => { if (e.target.closest('#retry')) loadPool(); if (e.target.closest('#reset')) { st.skips = {}; save(); renderDeck(); } if (e.target.closest('#loosen')) { st.filters = { ...st.filters, f: 'egal', z: 'egal', m: 'egal' }; save(); chips(); renderDeck(); } };
  chips(); updatePip(); banner();
  const h = location.hash.slice(1);
  show(['liste', 'geschmack'].includes(h) ? h : 'abend');
  loadPool();
}
const CH = [['f', [['egal', 'Film & Serie'], ['film', 'Film'], ['serie', 'Serie']]], ['z', [['egal', 'Zeit egal'], ['100', 'bis 100 Min.'], ['130', 'bis 2 Std.']]], ['m', [['egal', 'jede Laune'], ['leicht', 'leicht'], ['spannend', 'spannend'], ['anspruchsvoll', 'anspruchsvoll']]]];
function chips() { $('#chips').innerHTML = CH.map(([k, o]) => `<div class="chipgrp">${o.map(([v, l]) => `<button class="chip" data-k="${k}" data-v="${v}" aria-pressed="${st.filters[k] === v}">${l}</button>`).join('')}</div>`).join(''); }
function show(v) {
  view = v;
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  document.querySelectorAll('#tabs button').forEach(b => { if (b.dataset.v === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (v === 'liste') renderListe(true);
  if (v === 'geschmack') renderGeschmack();
  if (v === 'abend') { banner(); if (!pool && !building) loadPool(); }
  const want = v === 'abend' ? '' : '#' + v;
  if (location.hash !== want) history.replaceState(null, '', want || location.pathname);
  scrollTo(0, 0);
}
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.v); };
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (st.onboarded) show(['liste', 'geschmack'].includes(h) ? h : 'abend'); });

let criticErr = null;
async function loadPool(force = false) {
  if (building) return;
  building = true; poolErr = null; criticErr = null;
  const stage = $('#stage');
  const setStep = t => { buildStep = t; const s = $('#lstep'); if (s) s.textContent = t; };
  stage.innerHTML = `<div class="loading"><div><div class="spin"></div><b>Suche Vorschläge</b><br><span id="lstep">Einen Moment …</span></div></div>`;
  try {
    pool = await reco.buildPool(setStep);
    st.poolAt = Date.now(); save();
    if (critic.enabled() && pool.length) {
      let c = force ? null : critic.cached();
      if (!c) { try { c = await critic.run(pool, setStep); } catch (e) { criticErr = e; c = st.critic && st.critic.sig && st.critic.model !== 'demo' ? st.critic : null; } }
      critic.apply(pool, c);
    }
  } catch (e) { poolErr = e; pool = null; }
  building = false;
  headLine();
  potw(); renderDeck();
}
function headLine() {
  const el = $('#checked'); if (!el) return;
  const c = pool && pool.some(x => x.critic) && st.critic;
  el.innerHTML = [st.demo ? '<b style="color:var(--red)">Testdaten</b>' : '', c ? 'Ausgewählt von Claude' : '', st.poolAt ? 'Verfügbarkeit geprüft: ' + ago(st.poolAt) : ''].filter(Boolean).join(' · ')
    + (criticErr ? `<br><span class="err">${esc(criticErr.message)}${c ? ' Ihr seht die Auswahl von vorher.' : ' Ihr seht die einfache Auswahl.'}</span>` : '');
}
function renderDeck() {
  const stage = $('#stage'); if (!stage) return;
  if (building) return;
  if (poolErr) {
    stage.innerHTML = `<div class="empty"><div><b>Das hat nicht geklappt.</b><br>${esc(poolErr.message)}<br><br><button class="btn" id="retry">Nochmal versuchen</button>${poolErr.code === 'auth' ? '<br><br><span class="sub">Schlüssel lassen sich unter „Geschmack“ ändern.</span>' : ''}</div></div>`;
    return;
  }
  if (!pool) return;
  current = reco.deck(pool);
  document.querySelectorAll('#v-abend .act').forEach(b => b.disabled = !current.length);
  if (!current.length) {
    const filtered = ['f', 'z', 'm'].some(k => st.filters[k] !== 'egal');
    stage.innerHTML = `<div class="empty"><div><b>Nichts mehr im Stapel.</b><br>${filtered ? 'Mit dieser Auswahl findet sich gerade nichts.<br><br><button class="btn" id="loosen">Auswahl zurücksetzen</button>' : 'Alles für heute aussortiert.<br><br><button class="btn" id="reset">„Heute nicht“ zurücksetzen</button>'}</div></div>`;
    return;
  }
  for (const it of current.slice(0, 3)) if (it.because === undefined) it.because = reco.because(it);
  stage.innerHTML = current.slice(0, 2).reverse().map((it, i, a) => cardH(it, i === 0 && a.length > 1)).join('');
  drag();
  for (const it of current.slice(0, 3)) if (!it._info) { it._info = 1; addInfo(it).then(() => refreshCard(it)); }
}
function cardH(it, back) {
  return `<article class="card ${back ? 'back' : ''}" data-key="${esc(it.key)}" aria-label="${esc(it.t)}">
    <span class="hint l">Heute nicht</span><span class="hint r">Merken</span>
    ${poster(it)}
    <div class="info">
      <div class="row" style="margin-bottom:6px">${ratB(it)}</div>
      ${whyH(it)}
      ${deadline(it.avail) ? `<p class="dl">${deadline(it.avail)}</p>` : ''}
      <div class="row">${availRow(it)}</div>
    </div></article>`;
}
function refreshCard(it) {
  const c = document.querySelector(`#stage .card[data-key="${CSS.escape(it.key)}"]`);
  if (!c) return;
  const back = c.classList.contains('back');
  const tmp = document.createElement('div'); tmp.innerHTML = cardH(it, back);
  c.replaceWith(tmp.firstElementChild);
  if (!back) drag();
}
const topCard = () => { const c = document.querySelectorAll('#stage .card'); return c[c.length - 1]; };
const topItem = () => { const c = topCard(); return c && current.find(x => x.key === c.dataset.key); };
function fly(dir) {
  const c = topCard(); if (!c) return renderDeck();
  c.classList.add(dir === 'r' ? 'gone-r' : 'gone-l');
  setTimeout(renderDeck, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280);
}
function act(kind) {
  const it = topItem(); if (!it) return;
  if (kind === 'no') {
    st.skips[it.key] = Date.now();
    // Links wischen ist ein leises Signal: gefällt eher nicht
    (st.nope ||= {})[it.key] = { at: Date.now(), meta: reco.meta(it) };
    const ks = Object.keys(st.nope); if (ks.length > 300) ks.sort((a, b) => st.nope[a].at - st.nope[b].at).slice(0, ks.length - 300).forEach(k => delete st.nope[k]);
    save(); toast('Heute nicht · merken wir uns'); fly('l');
  }
  if (kind === 'keep') { st.skips[it.key] = Date.now(); addWatch(it); save(); fly('r'); }
  if (kind === 'seen') rateSheet(it);
  if (kind === 'yes') detailSheet(it, true);
}
function drag() {
  const c = topCard(); if (!c) return;
  let x0 = null, y0 = 0, dx = 0, moved = false;
  const hl = c.querySelector('.hint.l'), hr = c.querySelector('.hint.r');
  c.onpointerdown = e => { x0 = e.clientX; y0 = e.clientY; dx = 0; moved = false; c.style.transition = 'none'; };
  c.onpointermove = e => {
    if (x0 === null) return;
    dx = e.clientX - x0;
    if (!moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - y0)) { moved = true; try { c.setPointerCapture(e.pointerId); } catch {} }
    if (!moved) return;
    c.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`;
    hl.style.opacity = Math.min(1, Math.max(0, -dx / 90)); hr.style.opacity = Math.min(1, Math.max(0, dx / 90));
  };
  const end = () => {
    if (x0 === null) return; x0 = null;
    c.style.transition = ''; c.style.transform = ''; hl.style.opacity = 0; hr.style.opacity = 0;
    if (moved && dx < -90) act('no'); else if (moved && dx > 90) act('keep');
    else if (!moved) { const it = topItem(); if (it) detailSheet(it, false); }
  };
  c.onpointerup = end;
  c.onpointercancel = () => { x0 = null; c.style.transition = ''; c.style.transform = ''; hl.style.opacity = 0; hr.style.opacity = 0; };
  c.onkeydown = e => { if (e.key === 'Enter') { const it = topItem(); if (it) detailSheet(it, false); } };
  c.tabIndex = 0;
}

// ---------- Blätter ----------
function openSheet(html) { $('#sheetin').innerHTML = html; $('#sheet').classList.add('on'); $('#sheetin').scrollTop = 0; const c = $('#sheetin .close'); if (c) c.focus(); document.body.style.overflow = 'hidden'; }
function closeSheet() { $('#sheet').classList.remove('on'); document.body.style.overflow = ''; sheetCtx = null; }
let sheetCtx = null;
$('#sheet').addEventListener('click', e => {
  if (e.target.id === 'sheet' || e.target.closest('.close')) return closeSheet();
  const b = e.target.closest('[data-a]'); if (!b || !sheetCtx) return;
  sheetCtx(b.dataset.a, b);
});
addEventListener('keydown', e => { if (e.key === 'Escape' && $('#sheet').classList.contains('on')) closeSheet(); });

async function detailSheet(it, chosen) {
  const draw = () => {
    const a = it.avail || {};
    const people = it.people && it.people.length ? `${it.type === 'movie' ? 'Regie' : 'Von'}: ${it.people.slice(0, 2).join(', ')}` : '';
    openSheet(`<button class="close" aria-label="Schließen">×</button><div>${poster(it)}</div>
    <div class="pad" style="padding-top:14px">
      ${chosen ? `<div class="box" style="border-color:var(--teal)"><b style="color:var(--teal)">Gute Wahl.</b> ${a.svc ? `Startet „${esc(it.t)}“ bei ${esc(SERVICES[a.svc].n)}.` : ''} Morgen fragen wir kurz, wie er euch gefallen hat.</div>` : ''}
      <div class="row" style="margin-bottom:10px">${ratB(it)}</div>
      ${it.tagline ? `<p><i>„${esc(it.tagline)}“</i></p>` : ''}
      <p>${esc(it.overview || 'Keine Inhaltsangabe vorhanden.')}</p>
      <p class="sub">${[people, it.cast && it.cast.length ? 'Mit ' + it.cast.slice(0, 3).join(', ') : ''].filter(Boolean).map(esc).join(' · ')}</p>
      ${it.critic || it.because || it.s != null ? `<div class="box">${whyH(it, true)}</div>` : ''}
      ${deadline(a) ? `<p class="dl">${deadline(a)}</p>` : ''}
      <div class="row">${availRow(it) || '<span>Verfügbarkeit wird geprüft …</span>'}</div>
      ${a.omu ? '<p class="sub" style="margin-top:6px">Laut Anbieter nur im Original mit Untertiteln.</p>' : ''}
      ${it.omdb && it.omdb.awards ? `<p class="sub" style="margin-top:6px">Auszeichnungen: ${esc(awardsDe(it.omdb.awards))}</p>` : ''}
      <div class="btns">
        <a class="btn" href="https://www.youtube.com/results?search_query=${encodeURIComponent(`${it.t} ${it.y || ''} trailer deutsch`)}" target="_blank" rel="noopener">Trailer suchen</a>
        <button class="btn" data-a="seen">${st.ratings[it.key] ? 'Wertung ändern' : 'Gesehen, bewerten'}</button>
        <button class="btn ${st.watch[it.key] ? '' : 'primary'}" data-a="keep">${st.watch[it.key] ? 'Gemerkt ✓' : 'Auf die Merkliste'}</button>
      </div>
      <p class="sub" style="margin-top:12px">Verfügbarkeit: JustWatch über TMDB${st.keys.sa || st.demo ? ', Fristen: Streaming Availability' : ''}</p>
    </div>`);
    sheetCtx = (a, b) => {
      if (a === 'keep') { if (st.watch[it.key]) { delW(it.key); save(); b.textContent = 'Auf die Merkliste'; toast('Von der Merkliste genommen'); updatePip(); } else { addWatch(it); b.textContent = 'Gemerkt ✓'; } }
      if (a === 'seen') rateSheet(it);
      if (a === 'pick') { st.pick = { key: it.key, meta: reco.meta(it), at: Date.now() }; st.skips[it.key] = Date.now(); save(); detailSheet(it, true); }
      if (a === 'close') { closeSheet(); if (topItem() && topItem().key === it.key) fly('r'); }
    };
  };
  draw();
  if (!it.omdb || !it.avail || !it.avail.full || !it.overview) { await addInfo(it); if ($('#sheet').classList.contains('on')) draw(); refreshCard(it); }
}
function awardsDe(s) {
  return s.replace(/Won (\d+) Oscars?\./, (m, n) => `${n} Oscar${n > 1 ? 's' : ''} gewonnen.`)
    .replace(/Nominated for (\d+) Oscars?\./, (m, n) => `Für ${n} Oscar${n > 1 ? 's' : ''} nominiert.`)
    .replace(/(\d+) wins? & (\d+) nominations? total/, (m, w, n) => `Insgesamt ${w} Preise und ${n} Nominierungen`)
    .replace(/(\d+) wins? total/, (m, w) => `Insgesamt ${w} Preise`)
    .replace(/(\d+) nominations? total/, (m, n) => `Insgesamt ${n} Nominierungen`);
}
function rateSheet(it, opts = {}) {
  const cur = st.ratings[it.key];
  openSheet(`<div class="pad" style="padding-top:22px"><button class="close plain" aria-label="Schließen">×</button>
    <p class="sub" style="margin:0">${opts.pick ? 'Euer Film von neulich' : 'Schon gesehen'}</p>
    <h2 style="margin:2px 48px 4px 0">${esc(it.t)} ${it.y ? `<span class="sub">(${it.y})</span>` : ''}</h2>
    <p style="margin:0 0 14px">Wie fandet ihr ${it.type === 'movie' ? 'den Film' : 'die Serie'}? Eure Wertung zählt mehr als jede fremde.</p>
    <div class="rgrid">${RT.map(([r, l, i]) => `<button class="rbtn ${r === 0 ? 'no' : ''} ${cur && cur.r === r ? 'on' : ''}" data-a="r${r}"><b>${i}</b>${l}</button>`).join('')}</div>
    <label class="check"><input type="checkbox" id="again" ${cur && cur.again ? 'checked' : ''}> Würden wir nochmal schauen</label>
    ${opts.pick ? '<button class="btn wide" data-a="notseen" style="margin-top:6px">Doch nicht geschaut</button>' : ''}
    <button class="btn wide" data-a="later" style="margin-top:8px">Später</button>
    ${cur ? '<button class="link" data-a="del" style="margin-top:6px">Wertung löschen</button>' : ''}
  </div>`);
  sheetCtx = a => {
    if (a[0] === 'r') {
      const r = +a.slice(1);
      rate(it, r, $('#again').checked);
      closeSheet(); toast('Bewertet: ' + rl(r)[1]);
      const tk = topItem(); if (tk && tk.key === it.key) fly('l');
      if (view === 'geschmack') renderGeschmack(); if (view === 'liste') renderListe(); banner();
    }
    if (a === 'notseen') { st.pick = null; save(); closeSheet(); banner(); }
    if (a === 'later') closeSheet();
    if (a === 'del') { delR(it.key); save(); pool = null; closeSheet(); toast('Wertung gelöscht'); if (view === 'geschmack') renderGeschmack(); }
  };
}
const asItem = m => ({ key: key(m.type, m.id), type: m.type, id: m.id, t: m.t, y: m.y, poster: m.poster, genres: m.genres || [], kw: m.kw || [], people: m.people || [], cast: [] });

// "Wie war's?" am Folgetag
function banner() {
  const el = $('#banner'); if (!el) return;
  const p = st.pick;
  if (p && Date.now() - p.at > 4 * 36e5 && !st.ratings[p.key]) {
    el.innerHTML = `<div class="banner" style="border-color:var(--teal)">Wie war <b>${esc(p.meta.t)}</b>? <button class="link" id="howwas">Jetzt bewerten</button></div>`;
    $('#howwas').onclick = () => rateSheet(asItem(p.meta), { pick: true });
  } else el.innerHTML = '';
}

// ---------- Perle der Woche ----------
function weekId(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-${Math.ceil(((t - y0) / D + 1) / 7)}`;
}
function potw() {
  const slot = $('#potwslot'); if (!slot) return;
  const wk = weekId();
  const cp = st.critic && st.critic.potw && pool && pool.find(x => x.key === st.critic.potw.key);
  if (cp && (st.potw.week !== wk || !st.potw.story)) { st.potw = { week: wk, key: cp.key, meta: reco.meta(cp), story: st.critic.potw.story }; save(); }
  let it = pool && pool.find(x => x.key === st.potw.key);
  if (st.potw.week !== wk || !st.potw.key) {
    const pearls = (pool || []).filter(x => x.pearl && x.y && x.y <= new Date().getFullYear() - 15 && !st.ratings[x.key]);
    it = pearls[0];
    if (it) { st.potw = { week: wk, key: it.key, meta: reco.meta(it) }; save(); }
  }
  const m = it || (st.potw.week === wk && st.potw.meta);
  if (!m) { slot.innerHTML = ''; return; }
  slot.innerHTML = `<button class="potw" id="potw"><span class="gemi">◆</span><span>Perle der Woche: <b>${esc(m.t)}</b> (${esc(m.y)})</span></button>`;
  $('#potw').onclick = () => potwSheet(it || asItem(m));
}
async function potwSheet(it) {
  const story = st.potw && st.potw.key === it.key ? st.potw.story : '';
  const draw = () => {
    const o = it.omdb || {}, a = it.avail || {};
    const facts = [];
    if (it.y) facts.push(`Aus dem Jahr ${it.y}, also aus den ${reco.decade(it.y)}.`);
    if (it.people && it.people.length) facts.push(`${it.type === 'movie' ? 'Regie' : 'Erfunden von'}: ${it.people.slice(0, 2).join(', ')}${it.cast && it.cast.length ? `, mit ${it.cast.slice(0, 3).join(', ')}` : ''}.`);
    if (o.imdb) facts.push(`IMDb ${num(o.imdb.toFixed(1))}${o.votes ? ` bei ${o.votes.toLocaleString('de-DE')} Stimmen` : ''}${o.rt != null ? `, Rotten Tomatoes ${o.rt} %` : ''}.`);
    if (o.awards) facts.push(awardsDe(o.awards) + (/\.$/.test(o.awards) ? '' : '.'));
    if (it.because) facts.push(`Passt zu euch, weil ihr ${it.because.t} ${it.because.r === 3 ? 'großartig fandet' : 'mochtet'}.`);
    openSheet(`<button class="close" aria-label="Schließen">×</button><div>${poster(it)}</div>
     <div class="pad" style="padding-top:14px">
      <p class="sub" style="margin:0">◆ Perle der Woche</p>
      <h2 style="margin:2px 0 10px">Warum ${it.type === 'movie' ? 'dieser Film' : 'diese Serie'} heute noch packt</h2>
      ${it.tagline ? `<p><i>„${esc(it.tagline)}“</i></p>` : ''}
      ${story ? `<div class="box"><p class="bc">◇ Claude über diese Perle</p><p style="margin:0">${esc(story)}</p></div>` : ''}
      <p>${esc(it.overview || '')}</p>
      <ul style="padding-left:20px;margin:0 0 10px">${facts.map(f => `<li style="margin-bottom:6px">${esc(f)}</li>`).join('')}</ul>
      ${deadline(a) ? `<p class="dl">${deadline(a)}</p>` : ''}
      <div class="row">${availRow(it)}</div>
      <div class="btns"><button class="btn primary" data-a="keep">${st.watch[it.key] ? 'Gemerkt ✓' : 'Auf die Merkliste'}</button></div>
     </div>`);
    sheetCtx = (x, b) => {
      if (x === 'keep' && !st.watch[it.key]) { addWatch(it); b.textContent = 'Gemerkt ✓'; }
      if (x === 'pick') { st.pick = { key: it.key, meta: reco.meta(it), at: Date.now() }; save(); detailSheet(it, true); }
    };
  };
  draw();
  await addInfo(it);
  if ($('#sheet').classList.contains('on')) draw();
}

// ---------- Merkliste ----------
const thumb = m => m && m.poster && api.img(m.poster, 'w92') ? `<img class="thumb" src="${esc(api.img(m.poster, 'w92'))}" alt="" loading="lazy">` : `<div class="thumb" style="background:linear-gradient(160deg,hsl(${hue(m ? m.id : 1)} 45% 22%),hsl(${(hue(m ? m.id : 1) + 40) % 360} 50% 42%))"></div>`;
function statusLine(s) {
  if (!s) return 'wird geprüft …';
  if (s.svc && st.services.includes(s.svc)) return `<span class="dot" style="background:var(--ok)"></span> ${esc(SERVICES[s.svc].n)}${s.until ? ` · <b style="color:var(--red)">bis ${fdate(s.until)}</b>` : ''}`;
  if (s.rent) return '<span class="dot" style="background:var(--mute)"></span> nur leihbar · wir melden uns hier';
  return '<span class="dot" style="background:var(--line)"></span> läuft gerade nirgends · wir melden uns hier';
}
function searchBox(input, out, btn, onPick) {
  let t, last = '';
  const run = async () => {
    const q = input.value.trim();
    if (q === last) return; last = q;
    if (q.length < 2) { out.innerHTML = ''; return; }
    out.innerHTML = '<li class="sub">Suche …</li>';
    try {
      const r = await reco.search(q);
      if (input.value.trim() !== q) return;
      out.innerHTML = r.map(it => `<li class="item" data-k="${esc(it.key)}">${thumb(it)}<div><h3>${esc(it.t)}</h3><p>${esc([it.y, it.type === 'movie' ? 'Film' : 'Serie'].filter(Boolean).join(' · '))}</p></div>${btn(it)}</li>`).join('') || '<li class="sub">Nichts gefunden.</li>';
      out.onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.closest('[data-k]').dataset.k; const it = r.find(x => x.key === k); if (it) onPick(it, b); };
    } catch (e) { out.innerHTML = `<li class="err">${esc(e.message)}</li>`; }
  };
  input.oninput = () => { clearTimeout(t); t = setTimeout(run, 350); };
  input.onkeydown = e => { if (e.key === 'Enter') { clearTimeout(t); run(); input.blur(); } };
}
let checking = false;
const LSORT = [['added', 'Zuletzt gemerkt'], ['imdb', 'Beste Bewertung'], ['short', 'Kürzeste zuerst'], ['long', 'Längste zuerst'], ['new', 'Neueste zuerst'], ['old', 'Älteste zuerst']];
const lv = () => (st.listView ||= { lf: 'alle', sort: 'added', type: 'egal', genre: '' });
// Gesamtdauer: Filme in Minuten, Serien grob über Folgenlänge (für die Sortierung reicht das)
const durOf = w => (w.info && w.info.runtime) || null;
function renderListe(enter) {
  const el = $('#v-liste');
  if (!el.dataset.init) {
    el.dataset.init = 1;
    el.innerHTML = `<header class="top"><div><h1>Merkliste</h1><div class="sub" id="wchk"></div></div><button class="link" id="wref">Neu prüfen</button></header>
     <div class="pad"><input class="field" id="q" type="search" placeholder="Film oder Serie suchen" autocomplete="off" enterkeyhint="search">
     <ul class="list" id="results"></ul><div id="wbody"></div></div>`;
    searchBox($('#q'), $('#results'), it => `<button class="ibtn ${st.watch[it.key] ? 'on' : ''}">${st.watch[it.key] ? '✓' : 'Merken'}</button>`,
      (it, b) => { if (!st.watch[it.key]) { addWatch(it); b.classList.add('on'); b.textContent = '✓'; renderListe(); } });
    $('#wref').onclick = () => checkAll(true);
    $('#wbody').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.lf) { lv().lf = b.dataset.lf; save(); renderListe(); }
      if (b.dataset.lt) { lv().type = b.dataset.lt; save(); renderListe(); }
      if (b.dataset.del) { delW(b.dataset.del); save(); updatePip(); renderListe(); toast('Entfernt'); }
      if (b.dataset.open) { const w = st.watch[b.dataset.open]; w.fresh = false; save(); updatePip(); const it = asItem(w.meta); it.avail = w.status ? { ...w.status } : null; if (w.info && w.info.why) it.critic = w.info.why; detailSheet(it, false); }
    };
    $('#wbody').onchange = e => {
      if (e.target.id === 'lsort') { lv().sort = e.target.value; save(); renderListe(); }
      if (e.target.id === 'lgenre') { lv().genre = e.target.value; save(); renderListe(); }
    };
  }
  const ws = Object.entries(st.watch).map(([k, w]) => ({ k, ...w })).sort((a, b) => b.added - a.added);
  const avail = w => w.status && w.status.svc && st.services.includes(w.status.svc);
  const soon = ws.filter(w => avail(w) && w.status.until && daysLeft(w.status.until) <= 14).sort((a, b) => a.status.until - b.status.until);
  const fresh = ws.filter(w => w.fresh && avail(w) && !soon.includes(w));
  const v = lv();
  const genres = [...new Set(ws.flatMap(w => w.meta.genres || []))].sort((a, b) => (reco.GL[a] || a).localeCompare(reco.GL[b] || b));
  if (v.genre && !genres.includes(v.genre)) v.genre = '';
  const im = w => (w.info && w.info.imdb) || 0;
  const cmp = {
    added: (a, b) => b.added - a.added,
    imdb: (a, b) => im(b) - im(a),
    short: (a, b) => (durOf(a) || 999) - (durOf(b) || 999),
    long: (a, b) => (durOf(b) || 0) - (durOf(a) || 0),
    new: (a, b) => (b.meta.y || 0) - (a.meta.y || 0),
    old: (a, b) => (a.meta.y || 9999) - (b.meta.y || 9999),
  }[v.sort] || ((a, b) => b.added - a.added);
  const rest = ws.filter(w => (v.lf === 'alle' || (v.lf === 'abo' ? avail(w) : !avail(w)))
    && (v.type === 'egal' || w.meta.type === v.type)
    && (!v.genre || (w.meta.genres || []).includes(v.genre))).sort(cmp);
  const facts = w => {
    const i = w.info || {}, m = w.meta;
    return [i.imdb ? `IMDb ${num(i.imdb.toFixed(1))}` : '', m.type === 'tv' ? (i.seasons ? `Serie, ${i.seasons} St.` : 'Serie') : (i.runtime ? `${i.runtime} Min.` : 'Film'),
      (m.genres || []).slice(0, 2).map(g => reco.GL[g]).join(', ')].filter(Boolean).map(esc).join(' · ');
  };
  const row = (w, cls, extra) => `<li class="item ${cls || ''}">${thumb(w.meta)}<div><h3>${esc(w.meta.t)} ${w.meta.y ? `<span class="sub">(${w.meta.y})</span>` : ''}</h3><p>${facts(w)}</p><p>${extra || statusLine(w.status)}</p></div>
    <div style="display:flex;gap:6px"><button class="ibtn" data-open="${esc(w.k)}">Details</button>${cls ? '' : `<button class="ibtn" data-del="${esc(w.k)}" aria-label="${esc(w.meta.t)} entfernen">✕</button>`}</div></li>`;
  $('#wchk').textContent = st.lastWatchCheck ? 'Verfügbarkeit geprüft: ' + ago(st.lastWatchCheck) : '';
  $('#wbody').innerHTML = `
    ${fresh.length ? `<h2>Neu verfügbar</h2><ul class="list">${fresh.map(w => row(w, 'new')).join('')}</ul>` : ''}
    ${soon.length ? `<h2>Bald weg</h2><ul class="list">${soon.map(w => row(w, 'hot', `<b style="color:var(--red)">noch ${daysLeft(w.status.until)} ${daysLeft(w.status.until) === 1 ? 'Tag' : 'Tage'}</b> · ${SERVICES[w.status.svc].mediathek ? 'Mediathek-Frist' : 'verlässt ' + esc(SERVICES[w.status.svc].n)}`)).join('')}</ul>` : ''}
    <h2>Gemerkt <span class="sub">(${ws.length})</span></h2>
    <div class="filters">${[['alle', 'Alle'], ['abo', 'Jetzt schaubar'], ['nicht', 'Gerade nicht schaubar']].map(([x, l]) => `<button class="chip" data-lf="${x}" aria-pressed="${v.lf === x}">${l}</button>`).join('')}</div>
    <div class="filters">${[['egal', 'Film & Serie'], ['movie', 'Filme'], ['tv', 'Serien']].map(([x, l]) => `<button class="chip" data-lt="${x}" aria-pressed="${v.type === x}">${l}</button>`).join('')}</div>
    <div class="lsel"><label>Sortieren<select id="lsort">${LSORT.map(([x, l]) => `<option value="${x}" ${v.sort === x ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Genre<select id="lgenre"><option value="">Alle Genres</option>${genres.map(g => `<option value="${g}" ${v.genre === g ? 'selected' : ''}>${esc(reco.GL[g] || g)}</option>`).join('')}</select></label></div>
    <ul class="list">${rest.map(w => row(w)).join('') || `<li class="sub">${ws.length ? 'Hier gerade nichts.' : 'Noch nichts gemerkt. Sucht oben nach einem Titel, an den ihr gerade denkt.'}</li>`}</ul>
    <p class="note" style="margin-bottom:20px">Die Merkliste wird beim Öffnen geprüft, höchstens alle 12 Stunden.</p>`;
  if (enter && ws.length && (Date.now() - st.lastWatchCheck > 12 * 36e5 || ws.some(w => !w.info))) checkAll(false);
}
async function checkAll(fresh) {
  if (checking) return; checking = true;
  $('#wchk').textContent = 'Prüfe Verfügbarkeit …';
  const keys = Object.keys(st.watch); let i = 0, err = null;
  await Promise.all(Array.from({ length: 3 }, async () => { while (i < keys.length) { const k = keys[i++]; try { await checkWatch(k, fresh); } catch (e) { err = e; } } }));
  st.lastWatchCheck = Date.now(); save(); checking = false; updatePip();
  if (err) toast(err.message);
  if (view === 'liste') renderListe();
}
function updatePip() {
  const n = Object.values(st.watch).filter(w => w.status && w.status.svc && st.services.includes(w.status.svc) && (w.fresh || (w.status.until && daysLeft(w.status.until) <= 3))).length;
  const p = $('#pip'); if (!p) return; p.hidden = !n; p.textContent = n;
}

// ---------- Geschmack ----------
let showAllRated = false, wipeArmed = false;
function renderGeschmack() {
  const el = $('#v-geschmack');
  const p = reco.profile();
  const nR = Object.keys(st.ratings).length, nS = Object.keys(st.seen).length;
  const bars = (obj, label, n) => {
    const e = Object.entries(obj).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n);
    const max = Math.max(1, ...e.map(x => x[1]));
    return e.map(([k, v]) => `<div class="bar"><span>${esc(label(k))}</span><div class="track"><i style="width:${Math.round(v / max * 100)}%"></i></div><span>${Math.round(v / max * 100)}</span></div>`).join('') || '<p class="sub">Noch zu wenige Bewertungen.</p>';
  };
  const rated = Object.entries(st.ratings).sort((a, b) => b[1].at - a[1].at);
  const shown = showAllRated ? rated : rated.slice(0, 12);
  const keyState = id => st.keys[id] ? '<span class="ok">hinterlegt</span>' : '<span class="sub">fehlt</span>';
  el.innerHTML = `<header class="top"><div><h1>Unser Geschmack</h1><div class="sub">Aus ${nR} Bewertungen${nS ? ` und ${nS} gesehenen Titeln` : ''} gelernt${st.demo ? ' · Testdaten' : ''}</div></div></header>
  <div class="pad">
    ${st.demo ? `<div class="box" style="border-color:var(--gem);margin-top:10px"><b>Ihr nutzt gerade Testdaten.</b> Titel, Dienste, Fristen, Bewertungen und Claudes Texte sind ausgedacht. Beim Umstellen werden die Testdaten gelöscht, eingegebene Schlüssel bleiben erhalten.<div class="foot"><button class="btn primary" id="godemo">Auf echte Daten umstellen</button></div></div>` : ''}
    ${st.demo ? '' : `<div class="box" style="margin-top:12px;${st.keys.omdb && st.keys.sa ? '' : 'border-color:var(--gem)'}"><b>Schlüssel</b>
    <div class="row" style="color:var(--ink);margin-top:4px">TMDB ${keyState('tmdb')} · OMDb ${keyState('omdb')} · Streaming Availability ${keyState('sa')} · Claude ${keyState('anthropic')}</div>
    ${st.keys.omdb && st.keys.sa ? '' : `<p class="sub" style="margin:6px 0 0">${!st.keys.omdb ? 'Ohne OMDb fehlen IMDb und Rotten Tomatoes. ' : ''}${!st.keys.sa ? 'Ohne Streaming Availability fehlen „Bald weg“, Mediathek-Fristen und OmU.' : ''}</p>`}
    <button class="btn ${st.keys.omdb && st.keys.sa ? '' : 'primary'} wide" id="keys" style="margin-top:10px">${st.keys.omdb && st.keys.sa ? 'Schlüssel ändern' : 'Schlüssel ergänzen'}</button></div>`}
    ${criticSection()}
    <h2>Lieblingsgenres</h2>${bars(p.g, g => reco.GL[g] || g, 6)}
    <h2>Lieblingsjahrzehnte</h2>${bars(p.d, d => d + 'er', 5)}
    <h2>Von euch bewertet</h2>
    <ul class="list" id="rated">${shown.map(([k, r]) => `<li class="item">${thumb(r.meta)}<div><h3>${esc(r.meta.t)} ${r.meta.y ? `<span class="sub">(${r.meta.y})</span>` : ''}</h3><p>${rl(r.r)[2]} ${esc(rl(r.r)[1])}${r.again ? ' · nochmal' : ''}${r.fav ? ' · Liebling' : ''}</p></div><button class="ibtn" data-rate="${esc(k)}">Ändern</button></li>`).join('') || '<li class="sub">Noch nichts bewertet.</li>'}</ul>
    ${rated.length > 12 && !showAllRated ? `<button class="btn wide" id="morer" style="margin-top:8px">Alle ${rated.length} zeigen</button>` : ''}
    <h2>Liebling hinzufügen</h2>
    <input class="field" id="gq" type="search" placeholder="Titel suchen" autocomplete="off" enterkeyhint="search"><ul class="list" id="gres"></ul>
    <h2>Nie vorschlagen</h2><div class="tags" id="vt">${vetoTags()}</div>
    <h2>Mindestwertung IMDb</h2>
    <p>Titel unter dieser Wertung werden nicht vorgeschlagen.${st.keys.omdb || st.demo ? '' : ' Ohne OMDb-Schlüssel gilt ersatzweise die TMDB-Wertung.'}</p>
    <input type="range" id="imdb" min="5.9" max="8.5" step="0.1" value="${st.imdbMin === 'egal' ? 5.9 : st.imdbMin}" aria-label="Mindestwertung IMDb">
    <div class="rangel"><span>alles</span><span id="imdbl" style="font-weight:600"></span><span>nur Spitze</span></div>
    <h2>Perlen-Anteil</h2>
    <input type="range" id="gems" min="0" max="3" step="1" value="${st.gems}" aria-label="Perlen-Anteil">
    <div class="rangel"><span>eher aktuell</span><span id="gemsl"></span><span>entdeckerfreudig</span></div>
    <h2>Eure Dienste</h2><div class="svcgrid">${svcChecks()}</div>
    <h2>Netflix-Verlauf übernehmen</h2>
    <p>Was ihr bei Netflix schon gesehen habt, wird dann nicht mehr vorgeschlagen. Serien, die ihr (fast) ganz geschaut habt, zählen als „hat gefallen“, früh abgebrochene als „nicht euer Fall“. ${(() => { const v = Object.values(st.seen); const a = v.filter(x => x.d >= 2).length, b = v.filter(x => x.d === 0).length; return a || b ? `<br><span class="sub">Aktuell: ${a} gefallen, ${b} abgebrochen.</span>` : v.some(x => x.src === 'netflix') ? '<br><span class="sub">Euer Verlauf ist noch im alten Format. Bitte die Datei einmal neu laden, damit Gefallen und Abbrüche zählen.</span>' : ''; })()}</p>
    <details class="help"><summary>So bekommt ihr die Datei</summary><ol>
      <li>Auf netflix.com im Browser anmelden, euer Profil wählen.</li>
      <li>Konto → Profil → „Titelverlauf“ öffnen (<a href="https://help.netflix.com/de/node/101917" target="_blank" rel="noopener">Netflix-Hilfe</a>).</li>
      <li>Ganz unten „Alle herunterladen“ antippen. Die Datei heißt NetflixViewingHistory.csv.</li></ol></details>
    <label class="btn wide" style="margin-top:8px">Datei auswählen<input type="file" id="nfx" accept=".csv,text/csv" hidden></label>
    <div id="nfxs" class="sub" style="margin-top:6px"></div>
    ${syncSection()}
    <h2>Sicherung</h2>
    <p>Alles liegt nur auf diesem iPhone. Eine Sicherung schützt eure Bewertungen, etwa beim Handywechsel.</p>
    <div class="btns" style="margin-top:0"><button class="btn" id="bcopy">Kopieren</button><button class="btn" id="bfile">Als Datei</button></div>
    <label class="btn wide" style="margin-top:8px">Sicherung laden<input type="file" id="bload" accept=".json,application/json,text/plain" hidden></label>
    <h2>Zurücksetzen</h2>
    <button class="btn wide" id="wipe" style="color:var(--red)">${wipeArmed ? 'Wirklich alles löschen? Nochmal tippen' : 'Alle Daten löschen'}</button>
    <p class="sub" style="margin:22px 0 20px">Daten: <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a> (diese App nutzt die TMDB-API, ist aber nicht von TMDB unterstützt oder zertifiziert), Verfügbarkeit von JustWatch über TMDB, Bewertungen von <a href="https://www.omdbapi.com" target="_blank" rel="noopener">OMDb</a>, Fristen von <a href="https://www.movieofthenight.com" target="_blank" rel="noopener">Streaming Availability</a>.</p>
  </div>`;
  const gl = () => $('#gemsl').textContent = st.gems === 0 ? 'keine Pflicht' : `${st.gems} von 5`;
  gl();
  $('#gems').oninput = e => { st.gems = +e.target.value; save(); gl(); };
  const il = () => $('#imdbl').textContent = st.imdbMin === 'egal' ? 'kein Filter' : 'ab ' + num((+st.imdbMin).toFixed(1));
  il();
  $('#imdb').oninput = e => { const v = +e.target.value; st.imdbMin = v < 6 ? 'egal' : v.toFixed(1); il(); };
  $('#imdb').onchange = () => { save(); pool = null; };
  $('#vt').onclick = vetoClick;
  bindSvc(() => { pool = null; });
  $('#rated').onclick = e => { const b = e.target.closest('[data-rate]'); if (b) rateSheet(asItem(st.ratings[b.dataset.rate].meta)); };
  if ($('#morer')) $('#morer').onclick = () => { showAllRated = true; renderGeschmack(); };
  searchBox($('#gq'), $('#gres'), it => `<button class="ibtn">${st.ratings[it.key] ? rl(st.ratings[it.key].r)[1] : 'Bewerten'}</button>`, it => rateSheet(it));
  if ($('#godemo')) $('#godemo').onclick = () => {
    // Testdaten verwerfen, eingegebene Schlüssel und Verbindung behalten
    const keep = { keys: st.keys, sync: st.sync, model: st.model };
    resetAll();
    if (keep.keys.tmdb || keep.sync) localStorage.setItem('tvab:v1', JSON.stringify({ ...keep, demo: false }));
    location.hash = ''; location.reload();
  };
  if ($('#keys')) $('#keys').onclick = () => {
    openSheet(`<div class="pad" style="padding-top:22px"><button class="close plain" aria-label="Schließen">×</button><h2 style="margin-top:0">Schlüssel</h2>${keysForm()}<button class="btn primary wide" data-a="done">Fertig</button></div>`);
    bindKeys();
    sheetCtx = a => { if (a === 'done') { for (const id of ['tmdb', 'omdb', 'sa', 'anthropic']) st.keys[id] = $('#k-' + id).value.trim(); save(); api.prune(); pool = null; closeSheet(); renderGeschmack(); } };
  };
  document.querySelectorAll('[data-model]').forEach(b => b.onclick = () => { st.model = b.dataset.model; save(); renderGeschmack(); toast(critic.MODELS[st.model].n + ' gewählt'); });
  if ($('#ckeys')) $('#ckeys').onclick = () => $('#keys').click();
  bindSync();
  $('#nfx').onchange = e => { const f = e.target.files[0]; if (f) importNetflix(f); };
  $('#bcopy').onclick = async () => { try { await navigator.clipboard.writeText(exportData()); toast('Sicherung kopiert. Zum Beispiel in einer Notiz ablegen.'); } catch { toast('Kopieren ging nicht. Bitte „Als Datei“ nutzen.'); } };
  $('#bfile').onclick = () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `heute-abend-sicherung-${new Date().toLocaleDateString('sv-SE')}.json`;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  $('#bload').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { importData(await f.text()); pool = null; toast('Sicherung geladen'); renderGeschmack(); updatePip(); } catch (err) { toast(err.message || 'Datei nicht lesbar'); } };
  $('#wipe').onclick = () => { if (!wipeArmed) { wipeArmed = true; renderGeschmack(); setTimeout(() => { wipeArmed = false; }, 5000); return; } resetAll(); location.hash = ''; location.reload(); };
}

function criticSection() {
  const c = st.critic, on = critic.enabled();
  const PR = { 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10] };
  let cost = '';
  if (c && c.usage && PR[c.model]) {
    const u = c.usage, [i, o] = PR[c.model];
    const usd = ((u.input_tokens || 0) * i + (u.output_tokens || 0) * o) / 1e6;
    cost = ` Das hat etwa ${Math.max(1, Math.round(usd * 100))} Cent gekostet.`;
  }
  return `<h2>Filmkritiker</h2>
    ${on ? `<p>Claude liest eure Bewertungen wie ein Kritiker, wählt jeden Abend aus dem, was bei euch läuft, die passendsten Titel und begründet jeden. Dazu schlägt Claude ältere Perlen vor, die die App bei euren Diensten prüft.</p>
      ${c && c.geschmack ? `<div class="box"><p class="bc">◇ So sieht Claude euren Geschmack</p><p style="margin:0">${esc(c.geschmack)}</p></div>` : ''}
      ${c ? `<p class="sub" style="margin-top:8px">Zuletzt ausgewählt ${esc(ago(c.at))}.${cost} Neu gewählt wird einmal am Tag, nach neuen Bewertungen oder mit „Neu prüfen“.</p>` : ''}
      ${st.demo ? '' : `<div class="filters" style="margin-top:8px">${Object.entries(critic.MODELS).map(([k, m]) => `<button class="chip" data-model="${k}" aria-pressed="${st.model === k}">${esc(m.n)}</button>`).join('')}</div>
      <p class="sub" style="margin-top:4px">${esc(critic.MODELS[st.model].d)}</p>`}`
    : `<p>Mit einem eigenen Anthropic-Schlüssel übernimmt Claude die Auswahl als Filmkritiker und begründet jeden Vorschlag. Kosten etwa 3 bis 5 € im Monat.</p><button class="btn primary wide" id="ckeys">Claude-Schlüssel eintragen</button>`}`;
}

// Netflix-Titelverlauf (CSV) übernehmen
async function importNetflix(file) {
  const out = $('#nfxs');
  const text = await file.text();
  const lines = text.split(/\r?\n/).slice(1).filter(Boolean);
  const names = new Map();
  for (const l of lines) {
    const m = l.match(/^"((?:[^"]|"")*)"/) || l.match(/^([^,]*)/);
    if (!m) continue;
    const full = m[1].replace(/""/g, '"').trim();
    const series = /:\s*(Staffel|Season|Teil|Part|Miniserie|Limited Series|Folge|Episode|Kapitel|Chapter)\b/i.test(full) || (full.match(/:/g) || []).length >= 2;
    const name = series ? full.split(':')[0].trim() : full;
    if (!name) continue;
    const e = names.get(name) || { n: 0, series };
    e.n++; e.series = e.series || series; names.set(name, e);
  }
  const all = [...names.entries()].slice(0, 400);
  if (!all.length) { out.textContent = 'In der Datei wurden keine Titel gefunden.'; return; }
  let done = 0, found = 0, liked = 0, dropped = 0;
  out.innerHTML = `<div class="progress"><i id="nbar" style="width:0"></i></div><span id="ntxt">Gleiche ${all.length} Titel ab …</span>`;
  let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (i < all.length) {
      const [name, e] = all[i++];
      try {
        const r = await reco.search(name);
        const want = e.series || e.n > 1 ? 'tv' : 'movie';
        const hit = r.find(x => x.type === want && x.t.toLowerCase() === name.toLowerCase()) || r.find(x => x.t.toLowerCase() === name.toLowerCase()) || r.find(x => x.type === want);
        if (hit && !st.ratings[hit.key]) {
          const s = { at: Date.now(), meta: reco.meta(hit), src: 'netflix' };
          if (hit.type === 'tv') {
            // Wie weit geschaut? Komplett = hat gefallen, früh abgebrochen = hat nicht gefallen
            try {
              const d = await api.details('tv', hit.id);
              const eps = d.number_of_episodes || 0;
              s.meta = reco.meta(reco.fromDetails(d, 'tv'));
              if (eps) {
                s.n = Math.min(e.n, eps); s.eps = eps;
                const q = s.n / eps;
                if (q >= 0.6 || s.n >= 30) { s.d = 3; liked++; }
                else if (q >= 0.3) { s.d = 2; liked++; }
                else if (eps >= 4 && s.n <= Math.max(2, eps * 0.2)) { s.d = 0; dropped++; }
              }
            } catch {}
          }
          st.seen[hit.key] = s; found++;
        }
      } catch {}
      done++;
      const bar = $('#nbar'); if (bar) bar.style.width = (done / all.length * 100) + '%';
      const t = $('#ntxt'); if (t) t.textContent = `${done} von ${all.length} abgeglichen`;
    }
  }));
  save(); pool = null;
  out.innerHTML = `<span class="ok">✓ ${found} Titel übernommen.</span> Sie werden nicht mehr vorgeschlagen.${liked || dropped ? ` Daraus gelernt: ${liked} ${liked === 1 ? 'Serie habt' : 'Serien habt'} ihr (fast) ganz geschaut, das zählt als „hat gefallen“. ${dropped} habt ihr früh abgebrochen, das zählt als „nicht euer Fall“. Eigene Wertungen gehen immer vor.` : ''}`;
}

// ---------- Gemeinsam nutzen ----------
function joinSheet() {
  openSheet(`<div class="pad" style="padding-top:22px"><button class="close plain" aria-label="Schließen">×</button>
    <h2 style="margin-top:0">Mit dem anderen iPhone verbinden</h2>
    <p>Auf dem iPhone, auf dem die App schon eingerichtet ist: „Geschmack“ → „Gemeinsam nutzen“ → „Verbindungs-Code kopieren“. Dann hier einfügen.</p>
    <textarea class="field" id="jc" rows="4" style="height:auto;padding:12px;font-size:14px" placeholder="HA1.…" autocapitalize="off" spellcheck="false"></textarea>
    <div id="js" class="sub" style="margin-top:6px"></div>
    <button class="btn primary wide" data-a="go" style="margin-top:10px">Verbinden</button></div>`);
  sheetCtx = async a => {
    if (a !== 'go') return;
    const out = $('#js');
    try {
      const c = sync.parseConnect($('#jc').value);
      out.textContent = 'Verbinde …';
      await sync.testConnection(c.url, c.key);
      st.demo = false; st.sync = { ...c, last: 0 }; save();
      await sync.syncNow();
      if (sync.status.err) throw new Error(sync.status.err);
      closeSheet(); toast('Verbunden. Ihr teilt jetzt alles.');
      if (st.onboarded) startMain(); else { setup.step = st.keys.tmdb ? 'dienste' : 'keys'; renderSetup(); }
    } catch (e) { out.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
}
function syncSection() {
  if (st.demo) return '';
  if (!st.sync) return `<h2>Gemeinsam nutzen</h2>
    <p>Damit beide iPhones immer denselben Stand haben, braucht die App einen kleinen, kostenlosen Online-Speicher bei Supabase. Das richtet ihr einmal ein.</p>
    <details class="help"><summary>So geht’s (etwa 5 Minuten)</summary><ol>
      <li>Auf <a href="https://supabase.com/dashboard" target="_blank" rel="noopener">supabase.com</a> kostenlos anmelden und „New project“ anlegen. Name egal, Region Frankfurt, Passwort merken.</li>
      <li>Im Projekt links „SQL Editor“ öffnen, den Befehl unten einfügen und „Run“ tippen. Mehrmals ausführen schadet nicht.</li>
      <li>Unter „Project Settings“ → „API“ (oder „Data API“) die „Project URL“ kopieren und unten einfügen. Sie sieht so aus: https://abc….supabase.co</li>
      <li>Unter „API Keys“ den „publishable“ bzw. „anon public“ Schlüssel kopieren und unten einfügen.</li></ol>
      <button class="btn wide" id="sqlc" style="margin:8px 0">SQL-Befehl kopieren</button>
      <pre style="font-size:12px;white-space:pre-wrap;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px">${esc(sync.SQL)}</pre></details>
    <input class="field" id="su" placeholder="Project URL, z. B. https://abc.supabase.co" autocapitalize="off" spellcheck="false" style="margin-top:8px">
    <input class="field" id="sk" placeholder="Publishable / anon Schlüssel" autocapitalize="off" spellcheck="false" style="margin-top:8px">
    <div id="ss" class="sub" style="margin-top:6px"></div>
    <button class="btn primary wide" id="scon" style="margin-top:8px">Verbinden</button>`;
  return `<h2>Gemeinsam nutzen</h2>
    <div class="box"><p style="margin:0"><span class="ok">✓ Verbunden.</span> ${sync.status.err ? `<span class="err">${esc(sync.status.err)}</span>` : `Zuletzt abgeglichen ${esc(ago(st.sync.last) || 'noch nie')}.`}</p>
    <p class="sub" style="margin:6px 0 0">Für das zweite iPhone: Code kopieren, per AirDrop oder Nachricht schicken und dort beim Start „Ich habe einen Verbindungs-Code“ wählen.</p>
    <div class="btns"><button class="btn teal" id="scopy">Verbindungs-Code kopieren</button><button class="btn" id="snow">Jetzt abgleichen</button></div>
    <button class="link" id="soff" style="margin-top:6px">Verbindung trennen</button></div>`;
}
function bindSync() {
  if ($('#sqlc')) $('#sqlc').onclick = async () => { try { await navigator.clipboard.writeText(sync.SQL); toast('SQL-Befehl kopiert'); } catch { toast('Bitte den Text unten markieren und kopieren.'); } };
  if ($('#scon')) $('#scon').onclick = async () => {
    const url = sync.normUrl($('#su').value), k = $('#sk').value.trim(), out = $('#ss');
    if (!$('#su').value.trim() || !k) { out.innerHTML = '<span class="err">Bitte Adresse und Schlüssel eintragen.</span>'; return; }
    $('#su').value = url;
    out.textContent = 'Prüfe …';
    try {
      await sync.testConnection(url, k);
      st.sync = { url, key: k, code: sync.newCode(), last: 0 }; save();
      await sync.syncNow();
      toast('Verbunden'); renderGeschmack();
    } catch (e) { out.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  if ($('#scopy')) $('#scopy').onclick = async () => { try { await navigator.clipboard.writeText(sync.connectString()); toast('Code kopiert. Nur an das zweite iPhone schicken.'); } catch { toast('Kopieren ging nicht.'); } };
  if ($('#snow')) $('#snow').onclick = async () => { $('#snow').textContent = 'Gleiche ab …'; await sync.syncNow(); renderGeschmack(); toast(sync.status.err || 'Abgeglichen'); };
  if ($('#soff')) $('#soff').onclick = () => { st.sync = null; save(); renderGeschmack(); toast('Verbindung getrennt. Eure Daten bleiben auf diesem iPhone.'); };
}
sync.onRemoteChange(() => {
  if (!st.onboarded) return;
  if (!$('#v-abend')) return startMain();
  updatePip(); banner();
  if (pool && st.critic && critic.cached()) critic.apply(pool, st.critic);
  if (view === 'abend') renderDeck();
  if (view === 'liste') renderListe();
  if (view === 'geschmack') renderGeschmack();
});

// ---------- Start ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
api.prune();
if (!st.onboarded && !st.demo && st.keys.tmdb) setup.step = 'keys';
if (st.onboarded) startMain(); else renderSetup();
if (st.sync && !st.demo) { sync.syncNow(); setInterval(() => { if (document.visibilityState === 'visible') sync.syncNow(); }, 60000); }
addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && st.onboarded) {
    if (st.poolAt && Date.now() - st.poolAt > 6 * 36e5 && view === 'abend') { pool = null; loadPool(); }
    banner(); updatePip();
  }
  if (document.visibilityState === 'visible' && st.sync) sync.syncNow();
});
