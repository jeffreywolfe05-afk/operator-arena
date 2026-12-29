/* Visit counter: Cloudflare Web Analytics, no cookies. Off while TOKEN is empty.
   To switch on: Cloudflare dashboard, Web Analytics, add operatorarena.com, copy the token from the snippet into TOKEN.
   The token is public by design, it is sent by every visitor's browser. */
(() => {
  const TOKEN = '';
  if (!TOKEN) return;
  document.querySelectorAll('[data-visits]').forEach(e => { e.hidden = false; }); // the line in legal/ that says visits are counted
  if (!/(^|\.)operatorarena\.com$/.test(location.hostname)) return; // previews and test copies are not counted
  const s = document.createElement('script');
  s.type = 'module'; s.src = 'https://static.cloudflareinsights.com/beacon.min.js'; s.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
  document.head.append(s);
})();
