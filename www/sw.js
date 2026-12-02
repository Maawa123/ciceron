// Garde l'appli disponible même sans réseau (la correction IA, elle, demande internet).
const VERSION = "ciceron-v1";
const FICHIERS = ["./", "index.html", "config.js", "pont.js", "compte.js", "vendor/supabase.js", "manifest.webmanifest", "icones/icone-192.png", "icones/icone-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).pathname.includes("/functions/")) return;
  // Réseau d'abord (pour avoir la dernière version), sinon la copie gardée.
  e.respondWith(fetch(req).then((rep) => {
    if (rep.ok && (new URL(req.url).origin === location.origin || req.url.includes("fonts.g"))) {
      const copie = rep.clone(); caches.open(VERSION).then((c) => c.put(req, copie));
    }
    return rep;
  }).catch(() => caches.match(req)));
});
