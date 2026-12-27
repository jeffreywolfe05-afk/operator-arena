/* The Instrument Shop keeps its first lesson and first job free. While passes are on sale, the rest asks for one.
   Without the server (preview, plain static host) /api/me does not answer and everything stays open. */
(() => {
  const free = h => { const [v, id] = h.replace(/^#/, '').split('/'); return v === 'callout' ? false : v === 'job' ? id === 'sig-open' : v === 'learn' ? !id || id === 'sig' : true; };
  fetch('../api/me').then(r => r.ok ? r.json() : null).then(m => {
    if (!m || !m.locks || (m.pass && m.pass.active)) return;
    const look = () => { if (!free(location.hash)) location.replace('../pass/?for=inst'); };
    addEventListener('hashchange', look); look();
  }).catch(() => { });
})();
