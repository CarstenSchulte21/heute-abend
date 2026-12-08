// Testdaten-Modus: ahmt TMDB, OMDb und Streaming Availability nach, damit man die App ohne Schlüssel ausprobieren kann.
// Titel, Jahre und Regie stimmen; Dienste, Fristen und Bewertungen sind ungefähr oder erfunden.
const P = { netflix: 8, prime: 9, disney: 337, wow: 30, ard: 219, zdf: 537, arte: 234 };
const PN = { 8: 'Netflix', 9: 'Amazon Prime Video', 337: 'Disney Plus', 30: 'WOW', 219: 'ARD Mediathek', 537: 'ZDF', 234: 'Arte' };
const D = 864e5, now = Date.now();
// id, typ, titel, jahr, genres, laufzeit, regie, dienst, imdb, rt, tage bis ablauf, omu, schlagworte, inhalt
const F = [
  [101, 'movie', 'Der Clou', 1973, [35, 80], 129, 'George Roy Hill', 'wow', 8.3, 93, 5, 0, ['con artist', 'heist', '1930s', 'revenge'], 'Zwei Trickbetrüger im Chicago der 30er legen einen Gangsterboss mit einem gewaltigen Schwindel herein.'],
  [102, 'movie', 'Der dritte Mann', 1949, [53, 9648], 104, 'Carol Reed', 'arte', 8.1, 99, 6, 1, ['vienna', 'post war', 'film noir', 'black market'], 'Ein Schriftsteller sucht im zerbombten Wien nach der Wahrheit über den Tod seines Freundes.'],
  [104, 'movie', 'Paris, Texas', 1984, [18], 147, 'Wim Wenders', 'arte', 8.1, 95, 20, 1, ['desert', 'road movie', 'family'], 'Ein Mann taucht nach vier Jahren aus der Wüste auf und sucht seine Familie.'],
  [105, 'tv', 'The Bear', 2022, [18, 35], 30, 'Christopher Storer', 'disney', 8.5, 99, 0, 0, ['restaurant', 'chef', 'chicago', 'grief'], 'Ein Sternekoch übernimmt den chaotischen Sandwichladen seines verstorbenen Bruders.'],
  [106, 'movie', 'Das Leben der Anderen', 2006, [18, 53], 137, 'Florian Henckel von Donnersmarck', 'ard', 8.4, 93, 3, 0, ['stasi', 'east germany', 'surveillance', 'berlin'], 'Ein Stasi-Hauptmann überwacht einen Dramatiker und gerät selbst ins Wanken.'],
  [107, 'tv', 'Borgen', 2010, [18], 58, 'Adam Price', 'netflix', 8.4, 100, 0, 1, ['politics', 'denmark', 'journalism'], 'Eine Politikerin wird überraschend dänische Ministerpräsidentin.'],
  [108, 'movie', 'Moonrise Kingdom', 2012, [35, 18, 10749], 94, 'Wes Anderson', 'disney', 7.8, 94, 0, 0, ['island', 'first love', 'scouts', 'quirky'], 'Zwei Zwölfjährige reißen auf einer Insel in Neuengland gemeinsam aus.'],
  [109, 'movie', 'Der Name der Rose', 1986, [80, 9648, 36], 130, 'Jean-Jacques Annaud', 'zdf', 7.7, 74, 12, 0, ['monastery', 'murder', 'middle ages', 'detective'], 'Ein Franziskanermönch untersucht eine Serie rätselhafter Todesfälle in einer Abtei.'],
  [110, 'tv', 'Mare of Easttown', 2021, [80, 18, 9648], 60, 'Brad Ingelsby', 'wow', 8.4, 95, 0, 0, ['small town', 'detective', 'murder', 'grief'], 'Eine Polizistin in einer Kleinstadt in Pennsylvania ermittelt in einem Mordfall.'],
  [111, 'movie', 'Charade', 1963, [35, 9648, 53], 113, 'Stanley Donen', 'arte', 7.8, 92, 27, 0, ['paris', 'con artist', 'widow', 'twist'], 'Eine junge Witwe wird in Paris von Männern verfolgt, die das Geld ihres Mannes suchen.'],
  [112, 'tv', 'Der Tatortreiniger', 2011, [35], 28, 'Mizzi Meyer', 'ard', 8.6, null, 60, 0, ['black comedy', 'hamburg', 'crime scene'], 'Ein Hamburger Tatortreiniger trifft bei der Arbeit auf die seltsamsten Menschen.'],
  [113, 'movie', 'Parasite', 2019, [53, 35, 18], 132, 'Bong Joon-ho', 'prime', 8.5, 99, 0, 1, ['class', 'black comedy', 'twist', 'family'], 'Eine arme Familie schleicht sich nach und nach in den Haushalt einer reichen ein.'],
  [114, 'movie', 'Arrival', 2016, [878, 18], 116, 'Denis Villeneuve', 'netflix', 7.9, 94, 9, 0, ['alien', 'language', 'time'], 'Eine Sprachwissenschaftlerin soll mit gelandeten Außerirdischen Kontakt aufnehmen.'],
  [115, 'movie', 'Die Spur des Falken', 1941, [80, 9648], 100, 'John Huston', null, 8.0, 99, 0, 0, ['detective', 'film noir', 'san francisco'], 'Privatdetektiv Sam Spade gerät in die Jagd nach einer wertvollen Statuette.'],
  [116, 'movie', 'Tampopo', 1985, [35], 114, 'Jūzō Itami', 'x', 7.8, 100, 0, 1, ['food', 'restaurant', 'japan', 'quirky'], 'Zwei Lkw-Fahrer helfen einer Witwe, ihren Nudelimbiss zum besten der Stadt zu machen.'],
  [117, 'movie', 'Glass Onion', 2022, [35, 80, 9648], 139, 'Rian Johnson', 'netflix', 7.1, 92, 0, 0, ['detective', 'murder', 'island', 'twist'], 'Detektiv Benoit Blanc ermittelt auf der Privatinsel eines Tech-Milliardärs.'],
  [118, 'movie', 'Ein Fisch namens Wanda', 1988, [35, 80], 108, 'Charles Crichton', 'prime', 7.5, 96, 0, 0, ['heist', 'black comedy', 'london', 'con artist'], 'Nach einem Juwelenraub versuchen vier Gauner, sich gegenseitig übers Ohr zu hauen.'],
  [119, 'tv', 'Slow Horses', 2022, [80, 18, 53], 45, 'Will Smith', 'x', 8.2, 97, 0, 0, ['spy', 'london', 'black comedy'], 'Ausrangierte Geheimagenten stolpern immer wieder in echte Fälle.'],
  [120, 'movie', 'Die üblichen Verdächtigen', 1995, [80, 53, 9648], 106, 'Bryan Singer', 'wow', 8.5, 89, 4, 0, ['twist', 'heist', 'con artist'], 'Fünf Kriminelle treffen sich bei einer Gegenüberstellung und planen einen Coup.'],
];
const S = [ // Schnell-Bewertung (nicht in euren Diensten nötig)
  [201, 'movie', 'Psycho', 1960, [27, 53], 'Alfred Hitchcock', ['motel', 'twist']],
  [202, 'movie', 'Der Pate', 1972, [18, 80], 'Francis Ford Coppola', ['mafia', 'family']],
  [203, 'movie', 'Krieg der Sterne', 1977, [12, 28, 878], 'George Lucas', ['space']],
  [204, 'movie', 'Zurück in die Zukunft', 1985, [12, 35, 878], 'Robert Zemeckis', ['time travel']],
  [205, 'movie', 'Fargo', 1996, [80, 18, 53], 'Joel Coen', ['small town', 'black comedy', 'murder', 'snow']],
  [206, 'movie', 'Pulp Fiction', 1994, [53, 80], 'Quentin Tarantino', ['black comedy', 'gangster']],
  [207, 'movie', 'Titanic', 1997, [18, 10749], 'James Cameron', ['ship', 'love']],
  [208, 'movie', 'Die fabelhafte Welt der Amélie', 2001, [35, 10749], 'Jean-Pierre Jeunet', ['paris', 'quirky']],
  [209, 'movie', 'Knives Out', 2019, [35, 80, 9648], 'Rian Johnson', ['detective', 'murder', 'family', 'twist']],
  [210, 'movie', 'Grand Budapest Hotel', 2014, [35, 18], 'Wes Anderson', ['hotel', 'quirky', 'con artist']],
  [211, 'movie', 'Inception', 2010, [28, 878, 12], 'Christopher Nolan', ['dream', 'heist']],
  [212, 'movie', 'La La Land', 2016, [35, 18, 10749, 10402], 'Damien Chazelle', ['music', 'los angeles']],
  [213, 'movie', 'Oppenheimer', 2023, [18, 36], 'Christopher Nolan', ['physics', 'war']],
  [214, 'movie', 'Ziemlich beste Freunde', 2011, [18, 35], 'Olivier Nakache', ['friendship', 'paris']],
  [215, 'tv', 'Breaking Bad', 2008, [18, 80], 'Vince Gilligan', ['drugs', 'family', 'black comedy']],
  [216, 'tv', 'Dark', 2017, [80, 18, 9648, 10765], 'Baran bo Odar', ['time travel', 'small town']],
  [217, 'tv', 'Babylon Berlin', 2017, [80, 18], 'Tom Tykwer', ['berlin', '1920s', 'detective']],
  [218, 'tv', 'Fleabag', 2016, [35, 18], 'Phoebe Waller-Bridge', ['london', 'family']],
  [219, 'tv', 'Stranger Things', 2016, [10765, 18, 9648], 'Matt Duffer', ['small town', '1980s']],
  [220, 'tv', 'The Office', 2005, [35], 'Greg Daniels', ['office', 'mockumentary']],
];
const byId = {};
for (const f of F) byId[f[0]] = { id: f[0], type: f[1], t: f[2], y: f[3], g: f[4], rt_min: f[5], by: f[6], svc: f[7], imdb: f[8], rt: f[9], left: f[10], omu: f[11], kw: f[12], ov: f[13], va: Math.min(9, f[8] - 0.2), votes: f[3] < 1990 ? 600 + f[0] : 4000 + f[0] * 10 };
for (const s of S) byId[s[0]] = { id: s[0], type: s[1], t: s[2], y: s[3], g: s[4], rt_min: s[1] === 'movie' ? 120 : 50, by: s[5], svc: null, imdb: 8, rt: 90, kw: s[6], ov: '', va: 8, votes: 20000, starter: 1 };

const list = o => ({ id: o.id, media_type: o.type, [o.type === 'movie' ? 'title' : 'name']: o.t, [o.type === 'movie' ? 'release_date' : 'first_air_date']: `${o.y}-05-01`, genre_ids: o.g, overview: o.ov, vote_average: o.va, vote_count: o.votes, poster_path: '' });
const prov = o => ({ id: o.id, results: o.svc && o.svc !== 'x' ? { DE: { flatrate: [{ provider_id: P[o.svc] }] } } : o.svc === null && !o.starter ? { DE: { rent: [{ provider_id: 2 }] } } : {} });
const wait = () => new Promise(r => setTimeout(r, 60 + Math.random() * 120));

export async function tmdb(path, params) {
  await wait();
  let m;
  if (path === '/configuration') return {};
  if ((m = path.match(/^\/watch\/providers\/(movie|tv)$/))) return { results: Object.entries(PN).map(([id, n]) => ({ provider_id: +id, provider_name: n })) };
  if ((m = path.match(/^\/discover\/(movie|tv)$/))) {
    const type = m[1];
    const pool = Object.values(byId).filter(o => o.type === type && (params.sort_by === 'vote_count.desc' ? o.starter : !o.starter && o.svc && o.svc !== 'x'));
    const lte = params['primary_release_date.lte'] || params['first_air_date.lte'], gte = params['primary_release_date.gte'] || params['first_air_date.gte'];
    const r = pool.filter(o => (!lte || o.y <= +lte.slice(0, 4)) && (!gte || o.y >= +gte.slice(0, 4)));
    return { results: params.page === 2 ? [] : r.map(list) };
  }
  if ((m = path.match(/^\/(movie|tv)\/(\d+)\/recommendations$/))) {
    const o = byId[m[2]];
    const r = Object.values(byId).filter(x => !x.starter && x.id !== +m[2] && x.kw.some(k => o.kw.includes(k)));
    return { results: r.map(list) };
  }
  if ((m = path.match(/^\/(movie|tv)\/(\d+)\/watch\/providers$/))) return prov(byId[m[2]]);
  if ((m = path.match(/^\/(movie|tv)\/(\d+)$/))) {
    const o = byId[m[2]];
    if (!o) throw new Error('nicht gefunden');
    const d = list(o);
    delete d.genre_ids; d.genres = o.g.map(id => ({ id }));
    if (o.type === 'movie') d.runtime = o.rt_min; else { d.episode_run_time = [o.rt_min]; d.number_of_seasons = 3; d.status = 'Ended'; d.created_by = [{ name: o.by }]; }
    d.keywords = o.type === 'movie' ? { keywords: o.kw.map(name => ({ name })) } : { results: o.kw.map(name => ({ name })) };
    d.credits = { crew: o.type === 'movie' ? [{ job: 'Director', name: o.by }] : [], cast: [] };
    d.external_ids = { imdb_id: 'tt' + o.id };
    d['watch/providers'] = prov(o);
    return d;
  }
  if (path === '/search/multi') {
    const q = (params.query || '').toLowerCase();
    return { results: Object.values(byId).filter(o => o.t.toLowerCase().includes(q)).map(list) };
  }
  return { results: [] };
}
export async function omdb(imdbId) {
  await wait();
  const o = byId[imdbId.slice(2)];
  if (!o) return null;
  return { imdb: o.imdb, rt: o.rt, votes: o.y < 1990 ? 60000 : 400000, awards: o.id === 102 ? 'Won 1 Oscar. 4 wins & 3 nominations total' : '' };
}
export async function availability(imdbId) {
  await wait();
  const o = byId[imdbId.slice(2)];
  if (!o || !o.svc || o.svc === 'x') return [];
  return [{ svc: o.svc, type: ['ard', 'zdf', 'arte'].includes(o.svc) ? 'free' : 'subscription', until: o.left ? now + o.left * D : null, de: !o.omu }];
}
