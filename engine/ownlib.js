/* A plant's own library entries come first, then the shared library with the places where each machine stands on this site.
   ownLib(machines, articles, at, first): `at` gives shared entries a place on this site, `first` is the order of the plant's own categories. */
window.ownLib = (OWN, ART, AT = {}, first) => {
  const mine = [...OWN, ...ART], LIB = window.CONTENT.LIB, rest = LIB.splice(0), before = window.MAP_LIB_AT, at0 = mine.map(o => o.at); LIB.push(...mine, ...rest);
  if (first) PL.MAP.libFirst = first;
  window.MAP_LIB_AT = L => { if (before) before(L); for (const l of L) { const i = mine.indexOf(l), a = AT[l.n]; if (i >= 0) l.at = at0[i]; else if (a) l.at = a.map(q => typeof q === 'string' ? [q, 'u', ''] : q); } };
};
