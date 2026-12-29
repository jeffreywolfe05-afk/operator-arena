/* Loads one plant's own simulator in Node, without a page. ROOT=<folder>/ picks another copy of the site; the default is the copy this file sits in. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = process.env.ROOT || path.join(__dirname, '..', '..') + '/';
const SKIP = /analytics|stormplan|resume|about|pass|mirror|ulist|screens|schem|draw|symbols|panels|inside|turbo|layout|siteflow|polish|kit|scenes|plant3d|models|profile|net|platform|editor|crew|app\.js|instlink|watch|coach|replay|\.min\.js/;
// The plants add a little noise with Math.random. A fixed seed gives the same recording every time; SEED=2 gives another evening.
let seed = 0; const reseed = () => { seed = (+process.env.SEED || 1) * 0x9E3779B1 >>> 0; };
Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
module.exports = m => {
  reseed();
  const html = fs.readFileSync(R + m + '/index.html', 'utf8'), w = globalThis;
  w.window = w; w.location = { pathname: '/' + m + '/' }; w.localStorage = { getItem() {}, setItem() {} };
  w.document = { addEventListener() {}, getElementById() {}, querySelector() {}, querySelectorAll() { return []; }, createElement() { return {}; } }; w.addEventListener = () => {};
  for (const x of html.matchAll(/<script(?: src="([^"]+)")?>([^<]*)<\/script>/g)) {
    const s = x[1]; if (!s) { if (/MAPKEY/.test(x[2])) vm.runInThisContext(x[2]); continue; }
    if (/^http/.test(s) || SKIP.test(s)) continue;
    const src = fs.readFileSync(path.join(R, m, s), 'utf8');
    try { vm.runInThisContext(src, { filename: s }); } catch (e) { if (!w.PL) throw e; /* a page-only file that was added later: the simulator does not need it */ }
  }
  if (!w.Board) for (const f of [m + '/js/calls.js', 'engine/board.js']) if (fs.existsSync(R + f)) vm.runInThisContext(fs.readFileSync(R + f, 'utf8'), { filename: f });
  return w;
};
module.exports.reseed = reseed;
