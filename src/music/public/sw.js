// KubeDeck Music PWA 用 Service Worker（最小限のパススルー構成）
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// YouTube や Google API は常にネットワーク直通にする
self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  if (
    event.request.method !== 'GET' ||
    url.includes('googleapis.com') ||
    url.includes('youtube.com') ||
    url.includes('ytimg.com') ||
    url.includes('accounts.google.com')
  ) {
    return;
  }
  event.respondWith(fetch(event.request));
});
