// Keeps the app itself on the phone so it opens with no signal. Recipes are stored separately (store-dropbox.js).
const CACHE = 'recipe-box-app';
const SHELL = ['./', 'index.html', 'style.css', 'model.js', 'shopping.js', 'swaps.js', 'pantry.js', 'card.js', 'servings.js', 'ingredients.js', 'plan.js', 'kitchen.js', 'config.js', 'store-dropbox.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /oauth2|\/2\//.test(u.pathname)) return;
  if (u.searchParams.has('code')) return;                      // never store a sign-in address
  // Newest version first; the saved copy if there's no answer in 4 seconds (weak kitchen Wi-Fi).
  e.respondWith((async () => {
    const saved = () => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }));
    const net = fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; });
    const slow = new Promise(ok => setTimeout(async () => ok(await saved()), 4000));
    try { return (await Promise.race([net, slow])) || await net; } catch { return (await saved()) || Response.error(); }
  })());
});
