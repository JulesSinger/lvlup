/**
 * Service worker Zénith — offline de base + rappels push.
 *
 * Stratégie de cache :
 * - assets fingerprintés (/assets/…) : cache-first, ils sont immuables ;
 * - navigations : la page gardée d'abord, le réseau la remet à jour en
 *   arrière-plan (10/11/2026). Avant, le réseau passait d'abord, sans délai
 *   maximum : au fond d'un hypermarché, un réseau qui traîne ou un Wi-Fi à
 *   portail laissait l'app sur un écran noir (essai de Jules à Auchan). Une
 *   nouvelle version se voit donc à l'ouverture suivante ;
 *   une page qui n'est pas celle d'Atlas (le portail d'un Wi-Fi) n'est jamais gardée,
 *   et une nouvelle page ne remplace l'ancienne qu'avec tout son code (02/12/2026) ;
 * - tout le reste (Supabase, etc.) : jamais intercepté.
 */
// Changer ce nom vide l'ancien cache à l'activation. v3 (2026-09-29) : les
// icônes d'Atlas remplacent celles de Zénith, et /icons/ est servi cache
// d'abord — sans ça, un appareil garderait l'ancienne icône pour toujours.
const CACHE = 'zenith-v3';

/** Une réponse est-elle bien la page d'Atlas, et pas le portail d'un Wi-Fi public ? */
async function isAtlasPage(response) {
  if (!response || !response.ok || response.redirected || response.type === 'opaqueredirect') return false;
  if (!(response.headers.get('content-type') || '').includes('text/html')) return false;
  const text = await response.clone().text();
  return text.includes('id="root"');
}

/**
 * Un fichier gardé se retrouve quelle que soit la façon dont on le demande : le
 * serveur répond « Vary: Origin », et un script du module est demandé avec une
 * origine alors qu'il a été gardé sans — sans ça, il ne serait pas retrouvé
 * sans réseau (02/12/2026).
 */
const MATCH = { ignoreVary: true };

/** Le cache où l'on retient la liste des fichiers de la version gardée (et de la précédente). */
const LISTS = '/__atlas-precache';

/** Les fichiers dont une page a besoin : ceux qu'elle nomme, et la liste de la version (`precache.json`). */
async function filesOf(html) {
  const named = [...html.matchAll(/["'](\/assets\/[^"'?#]+)["']/g)].map((m) => m[1]);
  let listed = [];
  try {
    const res = await fetch('/precache.json', { cache: 'no-store', credentials: 'same-origin' });
    if (res.ok) listed = (await res.json()).files || [];
  } catch {
    // Sans la liste (vieille version, réseau coupé à cet instant) : les fichiers nommés suffisent à démarrer.
  }
  return [...new Set([...named, ...listed])];
}

/** Garde chaque fichier absent du cache ; rejette si un seul manque. */
async function keepAll(cache, files) {
  await Promise.all(
    files.map(async (file) => {
      if (await cache.match(file, MATCH)) return;
      const res = await fetch(file, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`${file} : ${res.status}`);
      await cache.put(file, res);
    }),
  );
}

/**
 * Retire les fichiers des versions plus anciennes que la précédente. La
 * précédente reste : une page déjà ouverte peut encore en charger un morceau.
 */
async function prune(cache, current) {
  const previous = await cache.match(LISTS).then((r) => (r ? r.json() : { current: [] })).catch(() => ({ current: [] }));
  const keep = new Set([...current, ...(previous.current || [])]);
  await cache.put(LISTS, new Response(JSON.stringify({ current, previous: previous.current || [] }), { headers: { 'content-type': 'application/json' } }));
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/assets/') && !keep.has(path)) await cache.delete(request);
  }
}

/**
 * Va chercher la page d'Atlas et la garde, si c'est bien elle — mais seulement
 * une fois TOUS ses fichiers gardés (02/12/2026). Avant, la page d'une nouvelle
 * version remplaçait l'ancienne sans son code : ouverte sans réseau, écran noir
 * (Auchan, juste après une mise en ligne). Un fichier qui ne vient pas : on
 * garde l'ancienne page, entière, et on réessaiera à la prochaine ouverture.
 */
async function refreshPage(cache, request) {
  const url = typeof request === 'string' ? request : request.url;
  const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
  // Une copie à part : la réponse, elle, part tout de suite au navigateur.
  const copy = response.clone();
  const keeping = (async () => {
    if (!(await isAtlasPage(copy))) return;
    const html = await copy.clone().text();
    const files = await filesOf(html);
    await keepAll(cache, files);
    await cache.put('/index.html', copy);
    await prune(cache, files);
  })().catch(() => {
    // Un fichier manque : l'ancienne page reste gardée, entière.
  });
  return { response, keeping };
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  // La page gardée dès l'installation : la première ouverture sans réseau la trouve.
  event.waitUntil(
    (async () => {
      try {
        const { keeping } = await refreshPage(await caches.open(CACHE), '/');
        await keeping;
      } catch {
        // Pas de réseau à l'installation : elle sera gardée à la prochaine navigation.
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(request, MATCH);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      })(),
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const kept = await cache.match('/index.html', MATCH);
        const fresh = refreshPage(cache, request);
        // La mise à jour (la page et tout son code) continue sans faire attendre.
        event.waitUntil(fresh.then((r) => r.keeping).catch(() => {}));
        if (kept) return kept;
        // Jamais gardée (toute première ouverture) : le réseau, il n'y a rien d'autre.
        return (await fresh).response;
      })(),
    );
  }
});

/* =====================================================================
 * Rappels push
 *
 * iOS n'affiche une notification que si le service worker en montre une
 * pour CHAQUE message reçu — pas de push silencieux toléré. On garde donc
 * un texte de repli si la charge utile est vide ou illisible.
 * ===================================================================== */

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }

  const title = payload.title || 'Atlas';
  const options = {
    body: payload.body || "Une action aujourd'hui, et la série continue.",
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    // Un même tag remplace la notification précédente au lieu d'empiler.
    tag: payload.tag || 'zenith',
    renotify: true,
    data: { url: payload.url || '/' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      // Si l'app est déjà ouverte quelque part, on la ramène au premier plan
      // plutôt que d'ouvrir un deuxième onglet.
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          await client.focus();
          if ('navigate' in client && client.url !== target) await client.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
