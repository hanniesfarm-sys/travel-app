/* 웹앱 껍데기: 모듈 목록, 2단 네비게이션 라우터, 공통 UI(토스트·모달), 서비스워커 등록·업데이트 */
(function (root) {
  'use strict';
  var d = root.document;

  var MODULES = [
    { id: 'prep', icon: '🧳', name: '준비', ready: true, soon: 'v2.6 예정' },
    { id: 'plan', icon: '🗓️', name: '일정', ready: true, soon: 'v2.7 예정' },
    { id: 'places', icon: '🧭', name: '가이드', ready: true },
    { id: 'ledger', icon: '📒', name: '가계부', ready: true }
  ];

  var hooks = {};
  var activeModule = 'ledger';
  var placesCache = null;
  var placesPromise = null;

  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, 2400);
  }
  function modal(html, buttons) {
    $('modalMsg').innerHTML = html;
    var a = $('modalActs'); a.innerHTML = '';
    buttons.forEach(function (b) {
      var el = d.createElement('button'); el.type = 'button'; el.className = 'btn ' + (b.cls || 'ghost'); el.textContent = b.label;
      el.onclick = function () { $('modal').classList.remove('on'); if (b.fn) b.fn(); };
      a.appendChild(el);
    });
    $('modal').classList.add('on');
  }
  function banner(id, html, cls) {
    var box = $('banners'), el = $('bn-' + id);
    if (!html) { if (el) el.remove(); return null; }
    if (!el) { el = d.createElement('div'); el.id = 'bn-' + id; box.appendChild(el); }
    el.className = 'banner' + (cls ? ' ' + cls : ''); el.innerHTML = html;
    return el;
  }

  function setHeader(modId, title, big, sub) {
    if (modId !== activeModule) return;
    if (title != null) $('tripTitle').textContent = title;
    if (big != null) $('topTotal').textContent = big;
    if (sub != null) $('topSub').textContent = sub;
  }

  function registerModule(id, modHooks) {
    hooks[id] = modHooks || {};
  }

  function switchModule(id, opts) {
    var exists = MODULES.some(function (m) { return m.id === id; });
    if (!exists) id = 'ledger';
    var prev = activeModule;
    if (prev && prev !== id && hooks[prev] && hooks[prev].onHide) hooks[prev].onHide();
    activeModule = id;

    MODULES.forEach(function (m) {
      var el = $('mod-' + m.id);
      if (el) { el.hidden = (m.id !== id); el.classList.toggle('on', m.id === id); }
    });
    d.querySelectorAll('#mainNav button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.mod === id);
    });

    if (id === 'prep') setHeader('prep', '오사카·교토 · 준비', '준비 중', '체크리스트·보관함 (v2.6 예정)');
    else if (id === 'plan') setHeader('plan', '오사카·교토 · 일정', '준비 중', '일자별 앵커 보드 (v2.7 예정)');

    if (hooks[id] && hooks[id].onShow) hooks[id].onShow(opts);
    else if (hooks[id] && hooks[id].renderHeader) hooks[id].renderHeader();

    if (root.scrollTo) root.scrollTo(0, 0);
  }

  function loadPlaces(path) {
    if (placesCache) return Promise.resolve(placesCache);
    if (placesPromise) return placesPromise;
    var url = path || 'data/places.json';
    placesPromise = fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (a) { placesCache = Array.isArray(a) ? a : []; return placesCache; })
      .catch(function () { placesCache = []; return placesCache; });
    return placesPromise;
  }

  function openLedgerWithPlace(placeRef) {
    switchModule('ledger');
    if (root.Ledger && root.Ledger.prefillPlace) root.Ledger.prefillPlace(placeRef);
  }

  d.querySelectorAll('#mainNav button').forEach(function (b) {
    b.onclick = function () { switchModule(b.dataset.mod); };
  });

  $('menuBtn').onclick = function () {
    modal('<h2 style="margin:0 0 .5rem;font-size:1.05rem">모듈 이동</h2><div class="mods">' + MODULES.map(function (m) {
      var cur = m.id === activeModule;
      var badge = cur ? '<span class="badge">사용 중</span>' : (m.soon ? '<span class="badge gray">' + esc(m.soon) + '</span>' : '');
      return '<button type="button" data-pick="' + esc(m.id) + '"><span style="font-size:1.3rem">' + m.icon + '</span><span style="flex:1;font-weight:600">' + esc(m.name) + '</span>' + badge + '</button>';
    }).join('') + '</div><p class="hint">장소 가이드·가계부는 같은 장소 ID로 연결됩니다.</p>', [{ label: '닫기' }]);
    d.querySelectorAll('#modalMsg [data-pick]').forEach(function (b) {
      b.onclick = function () { $('modal').classList.remove('on'); switchModule(b.dataset.pick); };
    });
  };

  /* 서비스워커: 오프라인 실행 + 새 버전 알림. 데이터(IndexedDB)는 업데이트와 무관하게 유지 */
  var APP_VERSION = 'v2.5.0'; /* sw.js의 VERSION과 항상 같게 올린다(tests/core.test.js가 확인) */
  var SWREG = null;
  function checkUpdate() {
    if (!SWREG) return Promise.resolve('unsupported');
    return SWREG.update().then(function () {
      if (SWREG.waiting) { SWREG.waiting.postMessage({ type: 'skip' }); return 'applying'; }
      if (SWREG.installing) return 'installing';
      return 'latest';
    }, function () { return 'offline'; });
  }
  if ('serviceWorker' in root.navigator && root.location.protocol === 'https:') {
    root.navigator.serviceWorker.register('sw.js').then(function (reg) {
      SWREG = reg;
      /* 앱으로 돌아올 때마다 새 버전이 있는지 확인(최근 앱에 떠 있던 앱은 다시 열어도 확인이 안 될 수 있다) */
      root.document.addEventListener('visibilitychange', function () { if (root.document.visibilityState === 'visible') reg.update().catch(function () {}); });
      function offer(w) {
        var el = banner('update', '새 버전이 있습니다. <button type="button" class="btn sm" id="updBtn">업데이트</button> <span class="hint">기록은 그대로 남습니다.</span>', 'ok');
        el.querySelector('#updBtn').onclick = function () { w.postMessage({ type: 'skip' }); };
      }
      if (reg.waiting && root.navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var w = reg.installing; if (!w) return;
        w.addEventListener('statechange', function () { if (w.state === 'installed' && root.navigator.serviceWorker.controller) offer(w); });
      });
    }).catch(function () { banner('sw', '오프라인 기능을 켜지 못했습니다. 인터넷이 있을 때만 열릴 수 있습니다.'); });
    var reloaded = false;
    root.navigator.serviceWorker.addEventListener('controllerchange', function () { if (!reloaded) { reloaded = true; root.location.reload(); } });
  }

  root.Shell = {
    version: APP_VERSION, checkUpdate: checkUpdate, modules: MODULES,
    toast: toast, modal: modal, banner: banner, esc: esc, $: $,
    registerModule: registerModule, switchModule: switchModule, setHeader: setHeader,
    loadPlaces: loadPlaces, openLedgerWithPlace: openLedgerWithPlace,
    activeModule: function () { return activeModule; }
  };
})(this);
