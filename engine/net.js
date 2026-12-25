/* Operator Arena NET: pseudonymous callsign, scores, leaderboards, career codes.
 *
 * Everything goes through a backend adapter so a networked store can replace the local one later
 * without touching the UI. The UI only ever calls the async NET.* methods below.
 *
 * Adapter interface (all methods return Promises):
 *   name, label, shared              id, human label, true when other players' scores are visible
 *   init()                           one-time setup
 *   getMe() / putMe(me)              me = { uid, callsign, created }
 *   putScore(entry)                  entry = { id, uid, cs, map, scn, title, unit, score, time, limit, safety, at, custom?, exam?, x? }
 *   queryScores({ map, scn, uid, since })  -> entry[] (any filter may be omitted)
 *   kvGet(key) / kvPut(key, value)   small per-player documents (certification history, custom assignments)
 *   dump() / load(data)              whole-player export / merge for career codes
 * A networked adapter (e.g. a hosting platform's shared database) implements the same methods and is
 * activated with NET.use(adapter). No sign-up, passwords, email or payment: the callsign is the identity.
 */
window.NET = (() => {
  const PASS = window.MAPKEY === 'arena-inst' ? 50 : 65; // the pass mark of a job and of a shift
  const P = 'arena.net.';
  const mem = {}; let kept = true; // storage off or full: everything still works for this visit, and the page can say so
  const ls = {
    get(k, d) { if (k in mem) return JSON.parse(mem[k]); try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { const j = JSON.stringify(v); try { localStorage.setItem(P + k, j); delete mem[k]; return kept = true; } catch { mem[k] = j; return kept = false; } },
    keys() { let a = []; try { a = Object.keys(localStorage); } catch { } return [...new Set(a.concat(Object.keys(mem).map(k => P + k)))]; },
  };
  const rid = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; const r = crypto.getRandomValues(new Uint8Array(n)); for (const b of r) s += a[b % a.length]; return s; };
  const ADJ = ['Amber', 'Cobalt', 'Steady', 'Quiet', 'Rapid', 'Polar', 'Iron', 'Silver', 'Night', 'Early', 'Brisk', 'Calm', 'Copper', 'Frost', 'Harbor', 'Granite'];
  const NOUN = ['Heron', 'Valve', 'Falcon', 'Turbine', 'Kestrel', 'Otter', 'Beacon', 'Piston', 'Lynx', 'Comet', 'Tern', 'Anchor', 'Badger', 'Flare', 'Gannet', 'Rotor'];
  const pick = a => a[crypto.getRandomValues(new Uint8Array(1))[0] % a.length];
  const newCallsign = () => `${pick(ADJ)}-${pick(NOUN)}-${10 + crypto.getRandomValues(new Uint8Array(1))[0] % 90}`;
  const cleanCs = s => String(s || '').replace(/[^\w\- .]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);

  // ---------- local backend: localStorage, works on any static host ----------
  const LocalBackend = {
    name: 'local', label: 'This browser (local leaderboard)', shared: false,
    async init() { },
    async getMe() { return ls.get('me', null); },
    async putMe(me) { ls.set('me', me); },
    async putScore(e) { const a = ls.get('scores', []); a.push(e); while (a.length > 1500) a.shift(); if (!ls.set('scores', a)) { a.splice(0, 300); ls.set('scores', a); } },
    async queryScores(f = {}) { return ls.get('scores', []).filter(e => (!f.map || e.map === f.map) && (!f.scn || e.scn === f.scn) && (!f.uid || e.uid === f.uid) && (!f.since || e.at >= f.since)); },
    async kvGet(k) { return ls.get('kv.' + k, null); },
    async kvPut(k, v) { ls.set('kv.' + k, v); },
    async dump() { const kv = {}; for (const k of ls.keys()) if (k.startsWith(P + 'kv.')) kv[k.slice(P.length + 3)] = ls.get(k.slice(P.length)); return { me: ls.get('me', null), scores: ls.get('scores', []), kv }; },
    async load(d) {
      const a = ls.get('scores', []), ids = new Set(a.map(e => e.id));
      for (const e of d.scores || []) if (e && e.id && !ids.has(e.id)) a.push(e);
      a.sort((x, y) => x.at - y.at); ls.set('scores', a.slice(-1500));
      for (const [k, v] of Object.entries(d.kv || {})) {
        const cur = ls.get('kv.' + k, null);
        if (Array.isArray(cur) && Array.isArray(v)) { const seen = new Set(cur.map(x => JSON.stringify(x))); ls.set('kv.' + k, cur.concat(v.filter(x => !seen.has(JSON.stringify(x))))); }
        else if (cur && typeof cur === 'object' && v && typeof v === 'object') ls.set('kv.' + k, Object.assign({}, v, cur));
        else if (cur == null) ls.set('kv.' + k, v);
      }
      if (d.me && d.me.uid) ls.set('me', d.me);
    },
  };

  let B = LocalBackend, me = null;
  const ready = (async () => {
    await B.init(); me = await B.getMe();
    if (!me || !me.uid) { me = { uid: rid(10), callsign: newCallsign(), created: Date.now() }; await B.putMe(me); }
    return me;
  })();

  // ---------- practice bots: clearly labelled, generated (never stored), deterministic per board ----------
  const BOTS = ['Blue Watch', 'Night Owls', 'Red Shift', 'Grey Watch', 'Dawn Patrol', 'Panel Pals', 'C Shift', 'Backup Crew'];
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const weekStart = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); };
  let showBots = ls.get('bots', true);
  function bots(map, scn, meta, period) {
    if (!showBots) return [];
    const ws = weekStart(), wk = Math.round(ws / 6048e5), R = rng(hash(map + '|' + scn + '|' + (period === 'week' ? wk : 'all'))), lvl = (meta && meta.level) || 2, limit = (meta && meta.limit) || 1800;
    const n = period === 'week' ? 4 : 6, out = [];
    const names = BOTS.slice().sort(() => R() - 0.5).slice(0, n);
    for (const nm of names) {
      const skill = R();
      const score = Math.round(Math.max(20, Math.min(97, 88 - lvl * 9 + (skill - 0.5) * 40)));
      const at = period === 'week' ? ws + R() * Math.max(1, Date.now() - ws) : Date.now() - (2 + R() * 40) * 864e5;
      out.push({ id: 'bot-' + nm + scn, uid: 'bot:' + nm, cs: nm, bot: true, map, scn, title: meta && meta.title, score, time: Math.round(limit * (0.35 + 0.55 * (1 - skill) + R() * 0.1)), limit, safety: Math.round(Math.max(40, Math.min(100, 70 + skill * 30 - R() * 15))), at });
    }
    return out;
  }

  // ---------- ranking ----------
  const METRIC = {
    score: { better: (a, b) => b.score - a.score || a.time - b.time, ok: () => true, lbl: 'Best score' },
    time: { better: (a, b) => a.time - b.time || b.score - a.score, ok: e => e.score >= PASS, lbl: `Fastest pass (score ${PASS}+)` },
    safety: { better: (a, b) => b.safety - a.safety || b.score - a.score, ok: () => true, lbl: 'Safest shift' },
  };
  const bestPer = (list, metric) => { const M = METRIC[metric] || METRIC.score, by = new Map(); for (const e of list) { if (!M.ok(e)) continue; const c = by.get(e.uid); if (!c || M.better(e, c) < 0) by.set(e.uid, e); } return [...by.values()].sort(M.better); };

  async function board({ map, scn, meta, period = 'all', metric = 'score', limit = 20 } = {}) {
    await ready;
    const since = period === 'week' ? weekStart() : 0;
    const real = await B.queryScores({ map, scn, since });
    const rows = bestPer(real.filter(e => !e.custom || scn).concat(bots(map, scn, meta, period)), metric).map((e, i) => Object.assign({}, e, { rank: i + 1, me: e.uid === me.uid }, e.uid === me.uid ? { cs: me.callsign } : {}));
    const mine = rows.find(r => r.me);
    return { rows: rows.slice(0, limit), mine, total: rows.length, metric, label: (METRIC[metric] || METRIC.score).lbl, shared: B.shared };
  }
  // map board: sum of each crew's best score per assignment on this map
  async function mapBoard({ map, scns = [], period = 'all', limit = 20 } = {}) {
    await ready;
    const since = period === 'week' ? weekStart() : 0, ids = new Set(scns.map(s => s.id));
    let list = (await B.queryScores({ map, since })).filter(e => ids.has(e.scn));
    for (const s of scns) list = list.concat(bots(map, s.id, s, period).filter((_, i) => (hash(s.id + i) % 3) !== 0 || period === 'week'));
    const by = new Map();
    for (const e of list) { let r = by.get(e.uid); if (!r) { r = { uid: e.uid, cs: e.cs, bot: !!e.bot, best: {}, safe: {} }; by.set(e.uid, r); } r.cs = e.uid === me.uid ? me.callsign : r.cs; if (r.best[e.scn] == null || e.score > r.best[e.scn]) { r.best[e.scn] = e.score; r.safe[e.scn] = e.safety; } }
    const rows = [...by.values()].map(r => { const v = Object.values(r.best), sv = Object.values(r.safe); return { uid: r.uid, cs: r.cs, bot: r.bot, points: v.reduce((a, b) => a + b, 0), played: v.length, safety: sv.length ? Math.round(sv.reduce((a, b) => a + b, 0) / sv.length) : 0, me: r.uid === me.uid }; })
      .sort((a, b) => b.points - a.points || b.safety - a.safety).map((r, i) => Object.assign(r, { rank: i + 1 }));
    return { rows: rows.slice(0, limit), mine: rows.find(r => r.me), total: rows.length, max: scns.length * 100, shared: B.shared };
  }
  async function submit(e) {
    await ready;
    const prev = await B.queryScores({ map: e.map, scn: e.scn, uid: me.uid });
    const entry = Object.assign({ at: Date.now() }, e, { uid: me.uid, cs: me.callsign });
    entry.id = me.uid + '-' + entry.at.toString(36) + rid(3);
    await B.putScore(entry);
    const pb = !prev.length || prev.every(p => entry.score > p.score);
    const b = await board({ map: e.map, scn: e.scn, meta: e.meta, metric: 'score', limit: 3 });
    return { entry, pb, prevBest: prev.length ? Math.max(...prev.map(p => p.score)) : null, rank: b.mine && b.mine.rank, of: b.total };
  }
  async function personalBests(map) {
    await ready; const out = {};
    for (const e of await B.queryScores({ map, uid: me.uid })) { const c = out[e.scn]; if (!c) out[e.scn] = { score: e.score, time: e.score >= PASS ? e.time : null, safety: e.safety, n: 1, title: e.title, custom: e.custom }; else { c.n++; c.score = Math.max(c.score, e.score); c.safety = Math.max(c.safety, e.safety); if (e.score >= PASS && (c.time == null || e.time < c.time)) c.time = e.time; } }
    return out;
  }
  async function attempts(map) { await ready; return (await B.queryScores({ map, uid: me.uid })).sort((a, b) => a.at - b.at); }

  // ---------- career code: portable, compressed, no account needed ----------
  const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const ub64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function pack(obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (window.CompressionStream) { try { const cs = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z' + b64u(new Uint8Array(await new Response(cs).arrayBuffer())); } catch { } }
    return 'j' + b64u(raw);
  }
  async function unpack(code) {
    code = String(code || '').trim(); const k = code[0], u = ub64u(code.slice(1));
    if (k === 'z') { const ds = new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return JSON.parse(new TextDecoder().decode(await new Response(ds).arrayBuffer())); }
    if (k === 'j') return JSON.parse(new TextDecoder().decode(u));
    throw new Error('Not a recognised code');
  }
  const BEST = /^(arena-[\w-]+|portline)\.best$/; // the best scores of every plant and of the shop
  async function exportCode() {
    await ready; const d = await B.dump();
    const scores = (d.scores || []).filter(e => e.uid === me.uid).slice(-400).map(e => { const c = Object.assign({}, e); if (c.x) c.x = { f: c.x.f, a: (c.x.a || []).slice(0, 12), fr: c.x.fr, fd: c.x.fd, rg: c.x.rg, al: c.x.al, tr: c.x.tr, cr: c.x.cr, h: c.x.h }; return c; });
    const best = {}; for (const k of ls.keys()) { if (BEST.test(k)) try { best[k] = JSON.parse(localStorage.getItem(k)); } catch { } }
    const body = { v: 1, me, scores, kv: d.kv, best };
    body.ck = hash(JSON.stringify([body.me, body.scores.length])) % 99991;
    return 'OA1-' + await pack(body);
  }
  async function importCode(code) {
    code = String(code || '').replace(/\s+/g, ''); if (!code.startsWith('OA1-')) throw new Error('A career code starts with OA1-');
    let d; try { d = await unpack(code.slice(4)); } catch { throw new Error('That code is damaged or incomplete'); }
    if (!d || d.v !== 1 || !d.me || !d.me.uid || hash(JSON.stringify([d.me, (d.scores || []).length])) % 99991 !== d.ck) throw new Error('That code is damaged or incomplete');
    d = JSON.parse(JSON.stringify(d).replace(/[<>]/g, '')); if (!Array.isArray(d.scores)) d.scores = []; d.scores = d.scores.filter(e => e && ['score', 'time', 'at', 'safety'].every(k => e[k] == null || typeof e[k] === 'number')); // a code can come from anywhere: numbers and plain text only
    await B.load(d);
    for (const [k, v] of Object.entries(d.best || {})) { if (!BEST.test(k)) continue; let cur = {}; try { cur = JSON.parse(localStorage.getItem(k)) || {}; } catch { } for (const [s, sc] of Object.entries(v || {})) if (cur[s] == null || sc > cur[s]) cur[s] = sc; try { localStorage.setItem(k, JSON.stringify(cur)); } catch { } }
    me = await B.getMe();
    emit(); return { callsign: me.callsign, scores: (d.scores || []).length };
  }

  const subs = []; const emit = () => subs.forEach(f => { try { f(me); } catch { } });
  return {
    ready, weekStart, pack, unpack, METRIC,
    get me() { return me; }, get backend() { return { name: B.name, label: B.label, shared: B.shared }; },
    get kept() { return kept; }, get showBots() { return showBots; }, set showBots(v) { showBots = !!v; ls.set('bots', showBots); },
    async setCallsign(cs) { await ready; cs = cleanCs(cs); if (cs.length < 3) throw new Error('Use at least 3 letters or digits'); if (/^bot\b/i.test(cs) || BOTS.some(b => b.toLowerCase() === cs.toLowerCase())) throw new Error('That callsign is reserved for practice bots'); me = Object.assign({}, me, { callsign: cs }); await B.putMe(me); emit(); return me; },
    newCallsign,
    submit, board, mapBoard, personalBests, attempts, exportCode, importCode,
    kvGet: async k => { await ready; return B.kvGet(k); }, kvPut: async (k, v) => { await ready; return B.kvPut(k, v); },
    onChange: f => subs.push(f),
    use: async adapter => { B = adapter; await B.init(); const m = await B.getMe(); if (m && m.uid) me = m; else await B.putMe(me); emit(); },
    LocalBackend,
  };
})();
