/* PCI Offline PWA Service Worker (GitHub Pages subpath safe) */
"use strict";

const CACHE_VERSION = "v2";
const SHELL_CACHE = "pci-shell-" + CACHE_VERSION;
const PHOTO_CACHE = "pci-photos-" + CACHE_VERSION;
const VALID_CACHES = new Set([SHELL_CACHE, PHOTO_CACHE]);

const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/favicon.ico",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !VALID_CACHES.has(key))
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

function isPhotoPath(relPath) {
  return (
    (relPath.startsWith("01_Equipment/") ||
      relPath.startsWith("02_Glassware/") ||
      relPath.startsWith("04_Consumables/")) &&
    /\.jpe?g$/i.test(relPath)
  );
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const scopePath = new URL("./", self.location).pathname;
  const relPath = url.pathname.startsWith(scopePath)
    ? url.pathname.slice(scopePath.length)
    : url.pathname.replace(/^\/+/, "");

  // Network-first for navigation / index.html
  if (
    event.request.mode === "navigate" ||
    relPath === "" ||
    relPath === "index.html"
  ) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .match("./index.html", { ignoreSearch: true })
            .then((hit) => hit || caches.match("./", { ignoreSearch: true }))
        )
    );
    return;
  }

  // Cache-first runtime caching for item photos
  if (isPhotoPath(relPath)) {
    event.respondWith(
      caches.open(PHOTO_CACHE).then((cache) =>
        cache.match(event.request).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((response) => {
            if (response && response.ok) {
              cache.put(event.request, response.clone());
            }
            return response;
          });
        })
      )
    );
    return;
  }

  // Cache-first with network fallback for shell assets (manifest, icons)
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
    })
  );
});
