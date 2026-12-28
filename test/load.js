// Loads one plant's model, content and grading into this process, without a browser.
// Only the scripts listed in MODEL are run; everything else on the page draws or needs a DOM.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const MODEL = /(^|\/)(core|phys|units|plant|site|content|content2|ownlib|library|calls|board)\.js$/;

module.exports = function load(map) {
  const w = globalThis, noop = () => {};
  w.window = w;
  w.location = { pathname: `/${map}/` };
  w.localStorage = { getItem: () => null, setItem: noop };
  w.document = { addEventListener: noop, getElementById: noop, querySelector: noop, querySelectorAll: () => [], createElement: () => ({}) };
  w.addEventListener = noop;
  const html = fs.readFileSync(path.join(ROOT, map, 'index.html'), 'utf8');
  for (const [, src, inline] of html.matchAll(/<script(?: src="([^"]+)")?>([^<]*)<\/script>/g)) {
    if (!src) { if (/MAPKEY/.test(inline)) vm.runInThisContext(inline); continue; }
    if (/^http/.test(src) || !MODEL.test(src)) continue;
    const file = path.join(ROOT, map, src);
    vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
  }
  return w;
};
