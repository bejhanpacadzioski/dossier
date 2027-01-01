// Startet die App schnell und nimmt Dateien an, die du am Handy über «Teilen» schickst.
// Dokumente und Daten werden hier nie zwischengespeichert.
const VERSION = "dossier-11";
const GERUEST = ["./", "index.html", "app.css", "config.js", "manifest.webmanifest", "vendor/supabase.js", "vendor/pdf-lib.min.js", "vendor/fflate.js", "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs",
  "js/app.js", "js/hilf.js", "js/daten.js", "js/pdf.js", "js/import.js", "js/uebersicht.js", "js/dokumente.js", "js/dokument.js", "js/teile.js", "js/vertraege.js", "js/steuern.js", "js/hinzufuegen.js", "js/einstellungen.js", "js/export.js",
  "fonts/archivo-latin-standard-normal.woff2", "fonts/archivo-latin-ext-standard-normal.woff2", "icons/icon.svg", "icons/icon-192.png"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(GERUEST.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("dossier-") && n !== VERSION && n !== "dossier-geteilt").map((n) => caches.delete(n)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === "POST" && url.pathname.endsWith("/teilen")) {
    e.respondWith((async () => {
      const dateien = (await e.request.formData()).getAll("dateien").filter((d) => d instanceof File), c = await caches.open("dossier-geteilt");
      await Promise.all(dateien.map((d, i) => c.put(`geteilt-${Date.now()}-${i}`, new Response(d, { headers: { "content-type": d.type || "application/pdf", "x-name": encodeURIComponent(d.name) } }))));
      return Response.redirect("./#/hinzufuegen?geteilt=1", 303);
    })());
    return;
  }
  if (e.request.method !== "GET") return;
  // Netz zuerst und immer nachfragen, damit neue Versionen sofort und vollständig da sind. Ohne Netz hilft der Zwischenspeicher.
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => { if (r.ok) { const k = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, k)); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? (e.request.mode === "navigate" ? caches.match("index.html") : Response.error())));
});
