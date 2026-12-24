// Network first, with a saved copy for when the internet is weak.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone();
    caches.open('second-sense').then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request)));
});
