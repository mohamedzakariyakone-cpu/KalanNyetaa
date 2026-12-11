import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry } from "serwist";
import { Serwist, CacheFirst, NetworkFirst, NetworkOnly } from "serwist";

// 1. Déclarations des types globaux
declare global {
  interface WorkerGlobalScope {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const manifest = self.__SW_MANIFEST;

// 2. Configuration des stratégies de cache :
//    - Consultation hors-ligne ultra fluide (pages + lectures GET Supabase 200 uniquement)
//    - Écritures (POST/PATCH/PUT/DELETE) strictement NetworkOnly (aucune file d'attente)
const serwist = new Serwist({
  precacheEntries: manifest,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,

  runtimeCaching: [
    // API Supabase GET - Network-first rapide (4s) avec cache strict sur HTTP 200 uniquement
    {
      matcher: ({ url, request }) => {
        return url.origin.includes(".supabase.co") && request.method === "GET";
      },
      handler: new NetworkFirst({
        cacheName: "supabase-api-cache",
        networkTimeoutSeconds: 4,
        plugins: [
          {
            cacheWillUpdate: async ({ response }) => {
              if (response && response.status === 200) {
                return response;
              }
              return null;
            },
          },
        ],
      }),
    },

    // API Supabase Mutations (POST/PATCH/PUT/DELETE) - Strictement NetworkOnly (jamais mis en cache ni en attente)
    {
      matcher: ({ url, request }) => {
        return (
          url.origin.includes(".supabase.co") &&
          (request.method === "POST" ||
            request.method === "PATCH" ||
            request.method === "PUT" ||
            request.method === "DELETE")
        );
      },
      handler: new NetworkOnly({
        networkTimeoutSeconds: 10,
      }),
    },

    // Images externes - Cache first
    {
      matcher: ({ url }) => url.origin === "https://ui-avatars.com",
      handler: new CacheFirst({
        cacheName: "external-images-cache",
      }),
    },

    // Assets statiques (JS, CSS, polices) - Cache first pour rendu instantané hors-ligne
    {
      matcher: ({ request }) =>
        request.destination === "style" ||
        request.destination === "script" ||
        request.destination === "font",
      handler: new CacheFirst({
        cacheName: "static-assets-cache",
      }),
    },

    // Pages HTML (navigation) - NetworkFirst rapide (3s) + cache des pages visitées (évite les erreurs navigateur)
    {
      matcher: ({ request }) => request.destination === "document",
      handler: new NetworkFirst({
        cacheName: "html-pages-cache",
        networkTimeoutSeconds: 3,
        plugins: [
          {
            cacheWillUpdate: async ({ response }) => {
              if (response && response.status === 200) {
                return response;
              }
              return null;
            },
          },
        ],
      }),
    },

    // Autres requêtes par défaut
    ...defaultCache,
  ],

  // Fallback natif uniquement si une page n'a jamais été visitée hors-ligne
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

// 3. Messages du client
self.addEventListener("message", (event) => {
  if (!event.data) return;
  if (event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// 4. Nettoyage propre des anciens caches lors d'une mise à jour (en préservant les caches actifs)
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keepPrefixes = [
        "supabase-api-cache",
        "external-images-cache",
        "static-assets-cache",
        "html-pages-cache",
        "serwist",
        "workbox",
      ];
      const cacheNames = await caches.keys();
      const cachesToDelete = cacheNames.filter(
        (name) => !keepPrefixes.some((prefix) => name.includes(prefix))
      );

      await Promise.all(cachesToDelete.map((name) => caches.delete(name)));
      await self.clients.claim();
    })()
  );
});

// 5. Écouteurs Serwist
serwist.addEventListeners();
