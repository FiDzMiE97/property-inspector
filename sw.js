// Bila fail app diubah, naikkan nombor versi ini supaya telefon staff dapat versi baru.
const V = 'pinspect-8';
const F = ['./', 'index.html', 'style.css', 'data.js', 'kamera.js', 'eksport.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-mask.png', 'fira-Medium.woff', 'fira-Bold.woff'];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' }))))));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('pinspect-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('message', e => { if (e.data === 'skip') skipWaiting(); });
// Guna salinan dalam telefon dahulu, jadi line lemah tidak melambatkan app.
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
