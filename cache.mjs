import fs from "node:fs";
import crypto from "node:crypto";
const paths = fs
  .readdirSync("dist", { recursive: true })
  .filter(
    (f) =>
      fs.statSync("dist/" + f).isFile() &&
      f !== "sw.js" &&
      !f.startsWith("_") &&
      f !== "404.html",
  )
  .map((f) => "/" + f);
fs.writeFileSync(
  "dist/sw.js",
  `
const key='haq-${crypto.randomUUID()}',assets=${JSON.stringify(paths)}
self.oninstall = event => event.waitUntil((async () => {
  const cache = await caches.open(key);
  const requests = assets.map(path => new Request(path === '/index.html' ? '/' : path, {cache:'reload'}));
  await cache.addAll(requests);
  await self.skipWaiting();
})());
self.onactivate = event => event.waitUntil((async () => {
  await self.clients.claim();
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith('haq-') && k !== key).map(k => caches.delete(k)));
})());
async function navigate(request) {
  // Only fall back to the complete app shell installed with this worker.
  try {
    const response = await fetch(request, {cache:'no-store', signal:AbortSignal.timeout(8000)});
    if (response.status < 500) return response;
  } catch {}
  return (await (await caches.open(key)).match('/')) || Response.error();
}
self.onfetch = event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (['/', '/index.html', '/refresh', '/refresh.html'].includes(url.pathname) && request.mode==='navigate') {
    event.respondWith(navigate(request));
  } else if (assets.includes(url.pathname) && url.pathname !== '/index.html') {
    event.respondWith(caches.open(key).then(async cache => (await cache.match(request)) || fetch(request)));
  }
};
self.onpush=e=>e.waitUntil(self.registration.showNotification('HaqEngine',{body:'योजना अपडेट · Scheme update',tag:'haq'}))
self.onnotificationclick=e=>{e.notification.close();e.waitUntil(clients.openWindow('/#alerts'))}
`,
);
