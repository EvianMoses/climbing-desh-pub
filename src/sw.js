// The service worker: keeps the site's files on the device, so the app opens with no reception.
// It never touches the data; Firestore keeps that itself. vite.config.ts fills in FILES and VERSION
// on every build, so a new version of the site replaces the old files by itself.

const FILES = __FILES__;
const CACHE = 'site-__VERSION__';
// The files are the same for everyone, so request headers (the server's "Vary") do not matter.
const saved = (request) => caches.match(request, { ignoreVary: true });
const PATIENCE_MS = 3000; // on weak reception, open the saved page instead of waiting longer

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

async function page(request) {
  const copy = await saved('/');
  if (!copy) return fetch(request);
  const late = new Promise((resolve) => setTimeout(() => resolve(copy), PATIENCE_MS));
  // With reception the page comes from the site, so a new version shows at once.
  const fresh = fetch(request).then((response) => (response.ok ? response : copy));
  return Promise.race([fresh, late]).catch(() => copy);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Everything else goes straight to the network: Google, Firestore, and Firebase's own /__/ pages.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else event.respondWith(saved(request).then((copy) => copy ?? fetch(request)));
});
