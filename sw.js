/* =====================================================================
   Service Worker für die Tagebuch-App (Offline-Nutzung)
   Strategie: "Stale-while-revalidate"
     - Die App wird sofort aus dem Cache geladen (auch ohne Internet).
     - Ist Internet vorhanden, wird im Hintergrund die neueste Version
       geholt und beim nächsten Start verwendet.
   Hinweis: Die Einträge selbst liegen im Browser (localStorage) und
   werden von diesem Service Worker nie angefasst.
   ===================================================================== */

const CACHE = 'tagebuch-shell-v2';
const SHELL = ['./', './index.html'];

// Installation: App-Dateien in den Cache legen
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
  self.skipWaiting();
});

// Aktivierung: alte Cache-Versionen aufräumen
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Anfragen: erst Cache, parallel im Hintergrund aktualisieren
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // Query-Parameter (z. B. ?arbeit=toggle vom NFC-Tag) nicht mitspeichern:
  // sonst entstünde pro Aufruf ein eigener Cache-Eintrag der ganzen App.
  const url = new URL(req.url);
  url.search = '';
  const key = url.href;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key);

    const network = fetch(req)
      .then(res => { if (res && res.ok) cache.put(key, res.clone()); return res; })
      .catch(() => null);

    if (cached) { event.waitUntil(network); return cached; }

    // Nicht im Cache: Netz versuchen, sonst die App-Startseite liefern
    const res = await network;
    return res || (await cache.match('./index.html')) || Response.error();
  })());
});
