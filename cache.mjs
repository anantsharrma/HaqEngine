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
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(assets.map(p=>p==='/index.html'?'/':p))))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('haq-')&&k!==key).map(k=>caches.delete(k)))))
self.onfetch=e=>{const u=new URL(e.request.url),path=u.pathname==='/'?'/index.html':u.pathname;if(e.request.method==='GET'&&u.origin===location.origin&&assets.includes(path))e.respondWith(caches.open(key).then(c=>c.match(path==='/index.html'?'/':path)).then(r=>r||fetch(e.request)))}
self.onpush=e=>e.waitUntil(self.registration.showNotification('HaqEngine',{body:'योजना अपडेट · Scheme update',tag:'haq'}))
self.onnotificationclick=e=>{e.notification.close();e.waitUntil(clients.openWindow('/#alerts'))}
`,
);
