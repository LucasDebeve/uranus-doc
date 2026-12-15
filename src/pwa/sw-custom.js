/**
 * Complément du service worker de la PWA (option `swCustom` de @docusaurus/plugin-pwa).
 *
 * Pyodide (~12 Mo) n'est pas téléchargé à la première visite avec le reste du site : il ne l'est
 * qu'à la première exécution d'un éditeur Python. Ses fichiers sont alors gardés dans un cache
 * dédié, pour que Python fonctionne ensuite sans connexion.
 * Leur adresse contient la version (/pyodide/<version>/…) : un fichier en cache ne change jamais,
 * et les caches des versions précédentes sont supprimés.
 */
const PYODIDE_PATH = /\/pyodide\/([^/]+)\//;
const CACHE_PREFIX = 'uranus-pyodide-';

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    // Nouvelle version de Pyodide : les anciennes ne servent plus.
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== cacheName).map((name) => caches.delete(name)));
  }
  return response;
}

export default function swCustom() {
  self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    const match = event.request.method === 'GET' && url.origin === self.location.origin && url.pathname.match(PYODIDE_PATH);
    if (match) event.respondWith(cacheFirst(event.request, CACHE_PREFIX + match[1]));
  });
}
