// Hors connexion : réseau d'abord (toujours la dernière version), copie de l'appareil sinon.
const CACHE = 'candidatures-1';
const FICHIERS = ['./', 'style.css', 'manifest.webmanifest', 'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png', 'js/app.js', 'js/donnees.js', 'js/entreprises.js', 'js/fusion.js', 'js/github.js', 'js/lien.js', 'js/regles.js', 'js/resume.js', 'js/ui.js',
  'js/vues/fiche.js', 'js/vues/jour.js', 'js/vues/offres.js', 'js/vues/reglages.js', 'js/vues/suivi.js', 'js/vues/veille.js'];
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('candidatures-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  // Les données (GitHub, Claude) ne passent jamais par ici.
  if (e.request.method !== 'GET' || !e.request.url.startsWith(registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), copie = () => c.match(e.request, { ignoreSearch: true });
    try {
      const r = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(4000) });
      if (r.ok) { c.put(e.request, r.clone()); return r; }
      return await copie() || r;
    } catch { return await copie() || Response.error(); }
  })());
});
