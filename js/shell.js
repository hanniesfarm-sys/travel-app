/* 웹앱 껍데기: 모듈 목록, 공통 UI(토스트·모달), 서비스워커 등록·업데이트 */
(function (root) {
  'use strict';
  var d = root.document;

  /* 앞으로 붙일 모듈. ready:false 는 메뉴에 "준비 중"으로만 보인다 */
  var MODULES = [
    { id: 'ledger', icon: '💴', name: '가계부', ready: true },
    { id: 'places', icon: '📍', name: '장소 검색', ready: false },
    { id: 'plan', icon: '🗓️', name: '일정', ready: false },
    { id: 'map', icon: '🗺️', name: '지도', ready: false }
  ];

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

  $('menuBtn').onclick = function () {
    modal('<h2 style="margin:0 0 .5rem;font-size:1.05rem">모듈</h2><div class="mods">' + MODULES.map(function (m) {
      return '<button type="button" ' + (m.ready ? '' : 'disabled') + '><span style="font-size:1.3rem">' + m.icon + '</span><span style="flex:1">' + esc(m.name) + '</span>' + (m.ready ? '<span class="badge">사용 중</span>' : '<span class="badge gray">준비 중</span>') + '</button>';
    }).join('') + '</div><p class="hint">장소·일정·지도는 같은 데이터(장소 ID)로 가계부와 연결될 예정입니다.</p>', [{ label: '닫기' }]);
  };

  /* 서비스워커: 오프라인 실행 + 새 버전 알림. 데이터(IndexedDB)는 업데이트와 무관하게 유지 */
  var APP_VERSION = 'v2.4.3'; /* sw.js의 VERSION과 항상 같게 올린다(tests/core.test.js가 확인) */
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

  root.Shell = { version: APP_VERSION, checkUpdate: checkUpdate, modules: MODULES, toast: toast, modal: modal, banner: banner, esc: esc, $: $ };
})(this);
