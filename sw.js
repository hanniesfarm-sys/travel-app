/* 서비스워커: 앱 파일을 기기에 저장해 비행기 모드에서도 열리게 한다.
   배포할 때마다 VERSION을 올려야 새 버전이 설치된다. 사용자 기록(IndexedDB)은 건드리지 않는다. */
const VERSION = 'v2.5.0';
const CACHE = 'travel-app-' + VERSION;
const FILES = [
  './', './index.html', './manifest.webmanifest',
  './css/app.css', './js/core.js', './js/store.js', './js/shell.js', './js/ledger.js', './js/places.js',
  './config/trip.json', './data/places.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  /* cache:'reload' — 브라우저 HTTP 캐시(GitHub Pages는 10분)에 남은 옛 파일이 새 버전 캐시에 섞이지 않게 한다 */
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) =>
    fetch(new Request(f, { cache: 'reload' })).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return c.put(f, r); })
  ))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('travel-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'skip') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 외부(영수증 인식 엔진 등)는 브라우저에 맡김
  if (req.mode === 'navigate') {
    // 공유 대상(?title=…&text=…)으로 열려도 저장된 index.html을 쓴다
    e.respondWith(caches.match('./index.html').then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
