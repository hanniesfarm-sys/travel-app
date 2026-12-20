/* 가계부 모듈 */
(function (root) {
  'use strict';
  var d = root.document, C = root.Core, Store = root.Store, Sh = root.Shell;
  var $ = Sh.$, esc = Sh.esc, toast = Sh.toast, modal = Sh.modal, banner = Sh.banner;
  var KEY = 'ledger';

  /* [코드, 기호, 이름, 소수자리, 환율 입력 단위] */
  var CURRENCIES = [
    ['KRW', '₩', '대한민국 원', 0, 1], ['JPY', '¥', '일본 엔', 0, 100], ['USD', '$', '미국 달러', 2, 1], ['EUR', '€', '유로', 2, 1],
    ['GBP', '£', '영국 파운드', 2, 1], ['CNY', '¥', '중국 위안', 2, 1], ['HKD', 'HK$', '홍콩 달러', 2, 1], ['TWD', 'NT$', '대만 달러', 0, 1],
    ['THB', '฿', '태국 바트', 2, 1], ['VND', '₫', '베트남 동', 0, 100], ['SGD', 'S$', '싱가포르 달러', 2, 1], ['MYR', 'RM', '말레이시아 링깃', 2, 1],
    ['PHP', '₱', '필리핀 페소', 2, 1], ['IDR', 'Rp', '인도네시아 루피아', 0, 100], ['AUD', 'A$', '호주 달러', 2, 1], ['NZD', 'NZ$', '뉴질랜드 달러', 2, 1],
    ['CAD', 'C$', '캐나다 달러', 2, 1], ['CHF', 'CHF', '스위스 프랑', 2, 1], ['CZK', 'Kč', '체코 코루나', 2, 1], ['HUF', 'Ft', '헝가리 포린트', 0, 1],
    ['PLN', 'zł', '폴란드 즈워티', 2, 1], ['SEK', 'kr', '스웨덴 크로나', 2, 1], ['NOK', 'kr', '노르웨이 크로네', 2, 1], ['DKK', 'kr', '덴마크 크로네', 2, 1],
    ['TRY', '₺', '튀르키예 리라', 2, 1], ['AED', 'AED', 'UAE 디르함', 2, 1], ['SAR', 'SAR', '사우디 리얄', 2, 1], ['QAR', 'QAR', '카타르 리얄', 2, 1],
    ['ILS', '₪', '이스라엘 셰켈', 2, 1], ['EGP', 'E£', '이집트 파운드', 2, 1], ['MAD', 'MAD', '모로코 디르함', 2, 1], ['ZAR', 'R', '남아공 랜드', 2, 1],
    ['INR', '₹', '인도 루피', 2, 1], ['LKR', 'Rs', '스리랑카 루피', 2, 1], ['NPR', 'Rs', '네팔 루피', 2, 1], ['MOP', 'MOP$', '마카오 파타카', 2, 1],
    ['KHR', '៛', '캄보디아 리엘', 0, 100], ['LAK', '₭', '라오스 킵', 0, 100], ['MXN', 'MX$', '멕시코 페소', 2, 1], ['BRL', 'R$', '브라질 헤알', 2, 1],
    ['ARS', 'AR$', '아르헨티나 페소', 2, 1], ['CLP', 'CL$', '칠레 페소', 0, 1], ['COP', 'CO$', '콜롬비아 페소', 0, 1], ['PEN', 'S/', '페루 솔', 2, 1], ['ISK', 'kr', '아이슬란드 크로나', 0, 1]
  ];
  var OCR_URLS = ['https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.1/tesseract.min.js'];
  var FALLBACK_TRIP = { id: 'trip', name: '여행 경비', start: '', end: '', home: 'KRW', currencies: ['JPY'], cutoff_hour: 4, places_file: 'data/places.json',
    categories: [['식사', '🍜'], ['카페·간식', '☕'], ['교통', '🚇'], ['숙박', '🏨'], ['쇼핑', '🛍️'], ['관광·입장', '🎟️'], ['기타', '📌']], payments: ['현금', '신용카드', '교통카드', '모바일결제'] };

  var S = null, CFG = null, PLACES = null, placesLoading = null;
  var form = { mode: 'manual', cat: null, pay: null, editId: null, place: null };
  var currentTab = 'sum';

  /* ===== 유틸 ===== */
  function today() { var t = new Date(); return t.getFullYear() + '-' + C.pad2(t.getMonth() + 1) + '-' + C.pad2(t.getDate()); }
  function nowTime() { var t = new Date(); return C.pad2(t.getHours()) + ':' + C.pad2(t.getMinutes()); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function cinfo(code) {
    var i; for (i = 0; i < CURRENCIES.length; i++) if (CURRENCIES[i][0] === code) { var c = CURRENCIES[i]; return { code: c[0], sym: c[1], name: c[2], dec: c[3], unit: c[4] }; }
    for (i = 0; i < S.custom.length; i++) if (S.custom[i].code === code) return S.custom[i];
    return { code: code, sym: code, name: code, dec: 2, unit: 1 };
  }
  function num(n, dec) { return new Intl.NumberFormat('ko-KR', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n); }
  function money(n, code) { var c = cinfo(code); return c.sym + num(n, c.dec); }
  function roundTo(n, dec) { var p = Math.pow(10, dec); return Math.round(n * p) / p; }
  function homeMoney(n) { var dec = cinfo(S.trip.home).dec; return money(roundTo(n, dec), S.trip.home); }
  /* 참고 표시 통화(선택): 기준 통화 금액을 이 통화로도 환산해 보여준다. 환율은 S.rates[alt](= 1 alt 당 기준 통화)의 역수 */
  function altCode() { return S.alt && S.alt !== S.trip.home && S.rates[S.alt] && S.rates[S.alt].rate > 0 ? S.alt : ''; }
  function altMoney(n) { var a = altCode(); return a ? money(roundTo(n / S.rates[a].rate, cinfo(a).dec), a) : ''; }
  function withAlt(n) { var a = altMoney(n); return homeMoney(n) + (a ? ' (≈ ' + a + ')' : ''); }
  function rateOf(e) {
    if (e.cur === S.trip.home) return 1;
    if (e.homeFixed != null && e.amount > 0) return e.homeFixed / e.amount;
    if (e.rate != null) return e.rate;
    var r = S.rates[e.cur]; return r ? r.rate : null;
  }
  function catIcon(c) { var cs = S.trip.categories; for (var i = 0; i < cs.length; i++) if (cs[i][0] === c) return cs[i][1]; return '📌'; }
  function tripStart() {
    if (S.trip.start) return S.trip.start;
    var min = null; S.expenses.forEach(function (e) { var ed = C.effectiveDate(e.date, e.time, S.trip.cutoff_hour); if (!min || ed < min) min = ed; });
    return min;
  }
  function dayOf(e) {
    if (e.dayOverride != null && e.dayOverride !== '') return +e.dayOverride;
    return C.dayNumber(C.effectiveDate(e.date, e.time, S.trip.cutoff_hour), tripStart());
  }
  function dayLabel(n) { return n == null ? '일차 미정' : (n < 1 ? '여행 전' : n + '일차'); }
  function weekday(ymd) { var p = ymd.split('-'); return '일월화수목금토'[new Date(+p[0], +p[1] - 1, +p[2]).getDay()]; }
  function placeTitle(p) { return p ? (p.ko || p.local || p.name || '') : ''; }

  function save() {
    return Store.set(KEY, S).then(function () { banner('save', null); }, function () {
      banner('save', '저장에 실패했습니다. 설정 탭에서 JSON 백업을 받아 두세요.');
    });
  }
  function fileDownload(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime }), a = d.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name; d.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); return true;
    } catch (e) { return false; }
  }
  function copyText(t) {
    if (root.navigator.clipboard && root.navigator.clipboard.writeText) return root.navigator.clipboard.writeText(t).then(function () { return true; }, function () { return false; });
    return Promise.resolve(false);
  }

  /* ===== 상태 ===== */
  function newState(cfg) {
    return { v: 2, trip: JSON.parse(JSON.stringify(cfg)), markup: 0, rates: {}, used: (cfg.currencies || []).slice(), custom: [], expenses: [], lastCur: (cfg.currencies || [])[0] || cfg.home, lastPay: (cfg.payments || [])[0] || '현금' };
  }
  function normalize(st) {
    var base = newState(CFG);
    st = Object.assign(base, st);
    st.trip = Object.assign(JSON.parse(JSON.stringify(CFG)), st.trip || {});
    st.expenses = (st.expenses || []).map(function (e) {
      return Object.assign({ time: '', dayOverride: null, place: null, trip: st.trip.id }, e);
    });
    return st;
  }
  function migrateV1() {
    try {
      var raw = root.localStorage.getItem('tripExpense.v1'); if (!raw) return null;
      var o = JSON.parse(raw); if (!o || !Array.isArray(o.expenses)) return null;
      return { trip: { name: o.trip && o.trip.name, home: (o.trip && o.trip.home) || 'KRW' }, rates: o.rates || {}, used: o.used || [], custom: o.custom || [], expenses: o.expenses, lastCur: o.lastCur, lastPay: o.lastPay };
    } catch (e) { return null; }
  }

  function loadPlaces() {
    if (PLACES) return Promise.resolve(PLACES);
    if (placesLoading) return placesLoading;
    placesLoading = (Sh.loadPlaces ? Sh.loadPlaces(S.trip.places_file) : Promise.resolve([])).then(function (a) {
      PLACES = Array.isArray(a) ? a : []; return PLACES;
    });
    return placesLoading;
  }

  /* ===== 탭 / 레이아웃 ===== */
  var wideMq = root.matchMedia ? root.matchMedia('(min-width: 700px)') : { matches: false, addEventListener: function () {} };
  function showTab(name) {
    currentTab = name;
    ['sum', 'add', 'list', 'set'].forEach(function (t) { $('tab-' + t).classList.toggle('on', t === name); });
    d.querySelectorAll('#nav-ledger button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === name); });
    if (name === 'sum') renderSummary(); if (name === 'list') renderList(); if (name === 'set') renderSettings();
    renderSide();
    root.scrollTo && root.scrollTo(0, 0);
  }
  function renderSide() {
    var two = !!wideMq.matches && currentTab !== 'set';
    $('cols').classList.toggle('two', two);
    $('cols').classList.toggle('swap', currentTab === 'list');
    if (!two) { $('side').innerHTML = ''; return; }
    $('side').innerHTML = currentTab === 'sum' ? listHTML(true) : summaryHTML();
    bindListButtons($('side'));
  }
  if (wideMq.addEventListener) wideMq.addEventListener('change', renderSide);

  /* ===== 헤더 ===== */
  function renderHeader() {
    if (!S) return;
    var ag = C.aggregate(S.expenses, rateOf, {});
    var t = 0, td = C.effectiveDate(today(), nowTime(), S.trip.cutoff_hour);
    S.expenses.forEach(function (e) { var r = rateOf(e); if (r != null && C.effectiveDate(e.date, e.time, S.trip.cutoff_hour) === td) t += e.amount * r; });
    var dn = C.dayNumber(td, tripStart());
    var sub = (altMoney(ag.total) ? '≈ ' + altMoney(ag.total) + ' · ' : '') + (dn ? dayLabel(dn) + ' · ' : '') + '오늘 ' + homeMoney(t) + ' · ' + S.expenses.length + '건' + (ag.missing ? ' · 환율 미입력 ' + ag.missing + '건 제외' : '');
    if (Sh.setHeader) Sh.setHeader('ledger', S.trip.name, homeMoney(ag.total), sub);
    else { $('tripTitle').textContent = S.trip.name; $('topTotal').textContent = homeMoney(ag.total); $('topSub').textContent = sub; }
  }

  /* ===== 요약 ===== */
  function barList(obj, fmt, order) {
    var keys = Object.keys(obj);
    keys.sort(order || function (a, b) { return obj[b] - obj[a]; });
    if (!keys.length) return '<p class="hint">아직 기록이 없습니다.</p>';
    var max = Math.max.apply(null, keys.map(function (k) { return obj[k]; })) || 1;
    return keys.map(function (k) {
      return '<div style="margin:.5rem 0"><div class="kv"><span>' + fmt(k) + '</span><b>' + homeMoney(obj[k]) + '</b></div><div class="bar"><i style="width:' + Math.max(2, obj[k] / max * 100) + '%"></i></div></div>';
    }).join('');
  }
  function summaryHTML() {
    var ag = C.aggregate(S.expenses, rateOf, {
      day: function (e) { var n = dayOf(e); return n == null ? 'x' : String(n); },
      cat: function (e) { return e.cat; }, pay: function (e) { return e.pay; }
    });
    var days = Object.keys(ag.groups.day).filter(function (k) { return k !== 'x' && +k >= 1; }).length;
    var h = '<div class="card"><div class="kv"><span>총 지출</span><b>' + withAlt(ag.total) + '</b></div>'
      + '<div class="kv"><span>여행 일수(지출 기준) / 하루 평균</span><b>' + days + '일 / ' + withAlt(days ? ag.total / days : 0) + '</b></div>'
      + (S.trip.start ? '' : '<p class="hint">여행 시작일이 없어 첫 지출일을 1일차로 계산합니다. 설정에서 시작일을 넣으세요.</p>')
      + (ag.missing ? '<p class="hint warn">환율이 없는 ' + ag.missing + '건은 합계에서 빠져 있습니다.</p>' : '') + '</div>';
    h += '<div class="card"><h2>일차별</h2>' + barList(ag.groups.day, function (k) { return k === 'x' ? '일차 미정' : dayLabel(+k); }, function (a, b) { return (a === 'x' ? 999 : +a) - (b === 'x' ? 999 : +b); }) + '</div>';
    h += '<div class="card"><h2>카테고리별</h2>' + barList(ag.groups.cat, function (k) { return catIcon(k) + ' ' + esc(k); }) + '</div>';
    var ck = Object.keys(ag.byCur);
    h += '<div class="card"><h2>통화별</h2>' + (ck.length ? '<table><tr><th>통화</th><th>현지 합계</th><th>환산</th></tr>' + ck.map(function (k) {
      var c = ag.byCur[k]; return '<tr><td>' + esc(k) + ' <span class="hint">(' + c.n + '건)</span></td><td>' + money(roundTo(c.orig, cinfo(k).dec), k) + '</td><td>' + homeMoney(c.home) + '</td></tr>';
    }).join('') + '</table>' : '<p class="hint">아직 기록이 없습니다.</p>') + '</div>';
    h += '<div class="card"><h2>결제수단별</h2>' + barList(ag.groups.pay, function (k) { return esc(k); }) + '</div>';
    return h;
  }
  function renderSummary() { $('tab-sum').innerHTML = summaryHTML(); }

  /* ===== 내역 ===== */
  function listHTML(compact) {
    if (!S.expenses.length) return '<div class="card"><p class="hint">아직 기록이 없습니다. 입력 탭에서 추가하세요.</p></div>';
    var by = {};
    S.expenses.forEach(function (e) { var n = dayOf(e); var k = n == null ? 'x' : String(n); (by[k] = by[k] || []).push(e); });
    var keys = Object.keys(by).sort(function (a, b) { return (a === 'x' ? 1e9 : +a) - (b === 'x' ? 1e9 : +b); });
    return keys.map(function (k) {
      var items = by[k].slice().sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')) || (a.ts || 0) - (b.ts || 0); });
      var sum = 0; items.forEach(function (e) { var r = rateOf(e); if (r != null) sum += e.amount * r; });
      var dates = items.map(function (e) { return e.date; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
      var dl = dates.length ? dates[0].slice(5).replace('-', '/') + '(' + weekday(dates[0]) + ')' + (dates.length > 1 ? '~' : '') : '';
      return '<div class="card"><div class="dayhead"><span>' + (k === 'x' ? '일차 미정' : dayLabel(+k)) + ' <span class="hint">' + esc(dl) + '</span></span><span>' + withAlt(sum) + '</span></div>'
        + items.map(function (e) {
          var r = rateOf(e), h = r == null ? null : e.amount * r, p = e.place;
          var title = placeTitle(p) || e.memo || e.cat;
          var sub = [];
          if (p && p.ko && p.local) sub.push(esc(p.local));
          sub.push(esc(e.cat) + ' · ' + esc(e.pay) + (e.time ? ' · ' + esc(e.time) : ''));
          if (p && e.memo) sub.push(esc(e.memo));
          return '<div class="item"><div class="ic">' + catIcon(e.cat) + '</div><div style="min-width:0"><div class="t">' + esc(title)
            + (p && p.src === 'guide' ? ' <span class="badge">가이드</span>' : '') + (e.homeFixed != null ? ' <span class="badge gray">청구액</span>' : '') + '</div>'
            + '<div class="s">' + sub.join('<br>') + '</div>'
            + (compact ? '' : '<div style="margin-top:.35rem"><button class="btn ghost sm" data-edit="' + esc(e.id) + '">수정</button> <button class="btn danger sm" data-del="' + esc(e.id) + '">삭제</button>'
              + (p && p.url ? ' <a class="btn ghost sm" href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">지도</a>' : '') + '</div>')
            + '</div><div class="r"><div><b>' + money(e.amount, e.cur) + '</b></div><div class="s ' + (h == null ? 'warn' : '') + '">' + (h == null ? '환율 필요' : (e.cur === S.trip.home ? (altMoney(h) ? '≈ ' + altMoney(h) : '') : '≈ ' + homeMoney(h) + (altMoney(h) ? ' · ' + altMoney(h) : ''))) + '</div></div></div>';
        }).join('') + '</div>';
    }).join('');
  }
  function bindListButtons(box) {
    box.querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { startEdit(b.dataset.edit); }; });
    box.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.del;
        modal('이 지출을 삭제할까요?', [{ label: '취소' }, { label: '삭제', cls: 'danger', fn: function () {
          S.expenses = S.expenses.filter(function (e) { return e.id !== id; }); save(); refresh(); toast('삭제했습니다');
        } }]);
      };
    });
  }
  function renderList() { $('tab-list').innerHTML = listHTML(false); bindListButtons($('tab-list')); }
  function refresh() { renderHeader(); if (currentTab === 'sum') renderSummary(); if (currentTab === 'list') renderList(); renderSide(); }

  /* ===== 입력 폼 ===== */
  function fillCurSelect() {
    var sel = $('cur'), seen = {}, mine = S.used.slice();
    if (mine.indexOf(S.trip.home) < 0) mine.push(S.trip.home);
    var o = '<optgroup label="내 여행 통화">' + mine.map(function (c) { seen[c] = 1; return '<option value="' + esc(c) + '">' + esc(c) + ' · ' + esc(cinfo(c).name) + '</option>'; }).join('') + '</optgroup><optgroup label="전체 통화">';
    CURRENCIES.concat(S.custom.map(function (c) { return [c.code, c.sym, c.name]; })).forEach(function (c) { if (!seen[c[0]]) o += '<option value="' + esc(c[0]) + '">' + esc(c[0]) + ' · ' + esc(c[2]) + '</option>'; });
    var keep = sel.value || S.lastCur; sel.innerHTML = o + '</optgroup>';
    sel.value = keep; if (sel.value !== keep) sel.value = mine[0];
  }
  function buildChips() {
    if (!form.cat) form.cat = S.trip.categories[0][0];
    if (!form.pay) form.pay = S.lastPay || S.trip.payments[0];
    $('cats').innerHTML = S.trip.categories.map(function (c) { return '<button type="button" class="chip' + (form.cat === c[0] ? ' on' : '') + '" data-cat="' + esc(c[0]) + '">' + c[1] + ' ' + esc(c[0]) + '</button>'; }).join('');
    $('pays').innerHTML = S.trip.payments.map(function (p) { return '<button type="button" class="chip' + (form.pay === p ? ' on' : '') + '" data-pay="' + esc(p) + '">' + esc(p) + '</button>'; }).join('');
    $('cats').querySelectorAll('[data-cat]').forEach(function (b) { b.onclick = function () { form.cat = b.dataset.cat; buildChips(); }; });
    $('pays').querySelectorAll('[data-pay]').forEach(function (b) { b.onclick = function () { form.pay = b.dataset.pay; buildChips(); }; });
  }
  function updateDayHint() {
    var e = { date: $('date').value || today(), time: $('time').value, dayOverride: $('dayOverride').value === '' ? null : +$('dayOverride').value };
    var n = dayOf(e), eff = C.effectiveDate(e.date, e.time, S.trip.cutoff_hour);
    $('dayHint').textContent = dayLabel(n) + (eff !== e.date ? ' (새벽 ' + S.trip.cutoff_hour + '시 전이라 전날로 계산)' : '') + (S.trip.start ? '' : ' · 시작일 미설정');
  }
  function updateConv() {
    var amt = C.evalExpr($('amt').value), cur = $('cur').value, home = S.trip.home, ci = cinfo(cur);
    var isExpr = /[+\-*/×÷xX()]/.test($('amt').value.replace(/^\s*-/, ''));
    $('exprHint').textContent = (isExpr && amt > 0) ? '= ' + num(amt, ci.dec) : '';
    $('fixedLabel').textContent = '실제 청구 금액 (' + home + ')';
    var ir = $('inlineRate'); ir.hidden = true;
    if (cur === home) { $('conv').innerHTML = amt > 0 && altMoney(amt) ? '<b>≈ ' + altMoney(amt) + '</b>' : ''; return; }
    var r = S.rates[cur] ? S.rates[cur].rate : null;
    if (r == null) {
      $('conv').innerHTML = '<span class="warn">' + esc(cur) + ' 환율이 없습니다. 저장은 되지만 합계에는 환율 입력 후 반영됩니다.</span>';
      ir.hidden = false;
      ir.innerHTML = '<button type="button" class="btn ghost block" id="inlineAutoBtn" style="margin-top:.5rem">최신 환율 자동으로 받기</button>'
        + '<label class="f" for="inlineRateIn">또는 직접 입력: ' + ci.unit + ' ' + esc(cur) + ' = ? ' + esc(home) + '</label><div class="row"><input id="inlineRateIn" type="text" inputmode="decimal" placeholder="환전·카드 앱 기준"><button type="button" class="btn sm" id="inlineRateBtn">환율 저장</button></div>';
      $('inlineRateBtn').onclick = function () { setRate(cur, $('inlineRateIn').value, true); };
      $('inlineAutoBtn').onclick = function () { manualAuto(cur); };
      return;
    }
    $('conv').innerHTML = (amt > 0 ? '<b>≈ ' + homeMoney(amt * r) + (altMoney(amt * r) ? ' (≈ ' + altMoney(amt * r) + ')' : '') + '</b> · ' : '') + ci.unit + ' ' + esc(cur) + ' = ' + num(r * ci.unit, 2) + ' ' + esc(home) + ' <span class="hint">(' + esc(rateSrc(S.rates[cur])) + ')</span>';
  }

  /* --- 장소 --- */
  function renderPlaceBox() {
    var p = form.place, box = $('placeBox');
    if (!p) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    var src = { guide: '가이드북', share: '구글맵', manual: '직접 입력', receipt: '영수증' }[p.src] || '';
    var confirmed = p.src === 'guide' || p.src === 'share';
    var gmName = C.mapsSearchUrl(p, false), gmTel = p.phone ? C.mapsSearchUrl(p, true) : '';
    box.innerHTML = '<div class="row"><div class="grow"><div class="t">' + esc(placeTitle(p)) + ' <span class="badge' + (p.src === 'guide' ? '' : ' gray') + '">' + src + '</span></div>'
      + (p.ko && p.local ? '<div class="s">' + esc(p.local) + '</div>' : '') + (p.addr ? '<div class="s">' + esc(p.addr) + '</div>' : '') + (p.phone ? '<div class="s">☎ ' + esc(p.phone) + '</div>' : '') + '</div>'
      + '<button type="button" class="btn danger sm" id="placeClr">빼기</button></div>'
      + '<details style="margin-top:.3rem"' + (p.src === 'share' || p.src === 'receipt' ? ' open' : '') + '><summary>이름·주소 고치기</summary>'
      + '<label class="f" for="pKo">한국어 이름</label><input id="pKo" value="' + esc(p.ko || '') + '">'
      + '<label class="f" for="pLocal">현지 이름</label><input id="pLocal" value="' + esc(p.local || '') + '">'
      + '<label class="f" for="pAddr">주소</label><input id="pAddr" value="' + esc(p.addr || '') + '">'
      + '<label class="f" for="pPhone">전화번호</label><input id="pPhone" inputmode="tel" value="' + esc(p.phone || '') + '"></details>'
      + '<div class="row" style="margin-top:.4rem;flex-wrap:wrap">'
      + (p.url ? '<a class="btn ghost sm" data-gm href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">구글맵에서 보기</a>' : '')
      + (!p.url && gmName ? '<a class="btn ghost sm" data-gm href="' + esc(gmName) + '" target="_blank" rel="noopener noreferrer">구글맵에서 찾기</a>' : '')
      + (!p.url && gmTel ? '<a class="btn ghost sm" data-gm href="' + esc(gmTel) + '" target="_blank" rel="noopener noreferrer">전화번호로 찾기</a>' : '')
      + '</div>'
      + (confirmed ? '' : '<p class="hint">구글맵에서 맞는 매장을 열고 <b>공유 → 이 앱</b>을 누르면 정확한 이름·주소·지도 링크로 바뀝니다. 입력 중인 금액은 그대로 남습니다.</p>');
    $('placeClr').onclick = function () { form.place = null; $('placeQ').value = ''; renderPlaceBox(); };
    ['pKo', 'pLocal', 'pAddr', 'pPhone'].forEach(function (id) {
      $(id).oninput = function () { var k = { pKo: 'ko', pLocal: 'local', pAddr: 'addr', pPhone: 'phone' }[id]; form.place[k] = this.value.trim(); };
      $(id).onchange = function () { renderPlaceBox(); };
    });
    box.querySelectorAll('[data-gm]').forEach(function (a) { a.addEventListener('click', saveDraft); });
  }

  /* ===== 입력 중인 내용 임시 보관: 구글맵에 다녀와 공유로 돌아오면 이어서 쓴다 ===== */
  var DRAFT_KEY = 'ledger.draft', DRAFT_TTL = 2 * 3600 * 1000;
  function saveDraft() {
    var dr = { at: Date.now(), editId: form.editId, cat: form.cat, pay: form.pay, place: form.place };
    ['amt', 'cur', 'date', 'time', 'memo', 'fixed', 'dayOverride'].forEach(function (id) { dr[id] = $(id).value; });
    /* 다른 앱으로 넘어가는 순간 페이지가 멈출 수 있어, 즉시 끝나는 localStorage에도 함께 쓴다 */
    try { root.localStorage.setItem('ta.' + DRAFT_KEY, JSON.stringify(dr)); } catch (e) {}
    return Store.set(DRAFT_KEY, dr).catch(function () {});
  }
  function clearDraft() { try { root.localStorage.removeItem('ta.' + DRAFT_KEY); } catch (e) {} return Store.set(DRAFT_KEY, null).catch(function () {}); }
  function loadDraft() {
    return Store.get(DRAFT_KEY).catch(function () { return null; }).then(function (dr) {
      var ls = null; try { ls = JSON.parse(root.localStorage.getItem('ta.' + DRAFT_KEY) || 'null'); } catch (e) {}
      if (ls && (!dr || (ls.at || 0) > (dr.at || 0))) return ls;
      return dr;
    });
  }
  function hasDraftContent() { return !!($('amt').value.trim() || form.place); }
  function restoreDraft(dr) {
    form.editId = dr.editId || null; form.cat = dr.cat || form.cat; form.pay = dr.pay || form.pay; form.place = dr.place || null;
    ['amt', 'cur', 'date', 'time', 'memo', 'fixed', 'dayOverride'].forEach(function (id) { if (dr[id] != null) $(id).value = dr[id]; });
    if (form.editId) { $('formTitle').textContent = '지출 수정'; $('saveBtn').textContent = '수정 저장'; $('cancelBtn').hidden = false; }
    buildChips(); updateConv(); updateDayHint();
  }
  function searchPlaces(q) {
    var list = $('plist');
    q = q.trim().toLowerCase();
    if (!q) { list.classList.remove('on'); list.innerHTML = ''; return; }
    loadPlaces().then(function (P) {
      if ($('placeQ').value.trim().toLowerCase() !== q) return;
      var hits = P.filter(function (p) { return (p.name + ' ' + p.ko + ' ' + p.local + ' ' + p.region + ' ' + p.type).toLowerCase().indexOf(q) >= 0; }).slice(0, 8);
      var h = hits.map(function (p, i) {
        return '<button type="button" data-i="' + i + '"><div>' + esc(p.ko || p.local) + (p.ko && p.local ? ' <span class="s">' + esc(p.local) + '</span>' : '') + '</div><div class="s">' + esc(p.region) + ' · ' + esc(p.type) + (p.grade ? ' · ' + esc(p.grade) + '등급' : '') + '</div></button>';
      }).join('');
      h += '<button type="button" data-manual="1"><div>“' + esc($('placeQ').value.trim()) + '” 직접 입력으로 쓰기</div><div class="s">가이드북에 없는 곳</div></button>';
      list.innerHTML = h; list.classList.add('on');
      list.querySelectorAll('[data-i]').forEach(function (b) {
        b.onclick = function () {
          var p = hits[+b.dataset.i];
          form.place = { src: 'guide', gid: p.id, ko: p.ko, local: p.local, addr: p.addr || '', url: p.gmap || '' };
          if (!form.editId) { var c = guessCat(p.type); if (c) { form.cat = c; buildChips(); } }
          $('placeQ').value = ''; list.classList.remove('on'); renderPlaceBox();
        };
      });
      list.querySelector('[data-manual]').onclick = function () { setManualPlace($('placeQ').value); list.classList.remove('on'); };
    });
  }
  function setManualPlace(text) {
    text = String(text || '').trim(); if (!text) return;
    var sp = C.splitPlaceName(text), hasKo = /[가-힣]/.test(text);
    form.place = { src: 'manual', ko: sp.ko || (hasKo ? text : ''), local: sp.ko ? sp.local : (hasKo ? '' : text), addr: '', url: '' };
    $('placeQ').value = ''; renderPlaceBox();
  }
  function guessCat(type) {
    var map = { '음식점': '식사', '카페': '카페·간식', '디저트': '카페·간식', '주점': '주점', '쇼핑': '쇼핑', '관광지': '관광·입장', '문화·체험': '관광·입장', '숙박·실무': '숙박' };
    var c = map[type]; return S.trip.categories.some(function (x) { return x[0] === c; }) ? c : null;
  }

  function resetForm(keepDate) {
    form.editId = null; form.place = null;
    ['amt', 'memo', 'fixed', 'placeQ', 'dayOverride'].forEach(function (id) { $(id).value = ''; });
    if (!keepDate) $('date').value = today();
    $('time').value = nowTime();
    $('formTitle').textContent = '지출 입력'; $('saveBtn').textContent = '저장'; $('cancelBtn').hidden = true;
    $('cands').innerHTML = ''; $('plist').classList.remove('on');
    renderPlaceBox(); updateConv(); updateDayHint();
  }
  function startEdit(id) {
    var e = S.expenses.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    showTab('add'); setMode('manual');
    form.editId = id; form.cat = e.cat; form.pay = e.pay; form.place = e.place ? JSON.parse(JSON.stringify(e.place)) : null; buildChips();
    fillCurSelect(); $('cur').value = e.cur; $('amt').value = e.amount; $('date').value = e.date; $('time').value = e.time || '';
    $('memo').value = e.memo || ''; $('fixed').value = e.homeFixed != null ? e.homeFixed : ''; $('dayOverride').value = e.dayOverride != null ? e.dayOverride : '';
    $('formTitle').textContent = '지출 수정'; $('saveBtn').textContent = '수정 저장'; $('cancelBtn').hidden = false;
    renderPlaceBox(); updateConv(); updateDayHint();
  }
  function saveExpense() {
    var cur = $('cur').value, ci = cinfo(cur), amount = C.evalExpr($('amt').value);
    if (!(amount > 0)) { toast('금액을 확인하세요'); return; }
    amount = roundTo(amount, ci.dec);
    var fixed = null, fx = $('fixed').value.trim();
    if (fx) { var f = C.evalExpr(fx); if (!(f > 0)) { toast('청구 금액을 확인하세요'); return; } fixed = roundTo(f, cinfo(S.trip.home).dec); }
    if ($('placeQ').value.trim() && !form.place) setManualPlace($('placeQ').value);
    var orig = form.editId ? S.expenses.filter(function (x) { return x.id === form.editId; })[0] : null;
    var rate = null;
    if (cur !== S.trip.home) {
      if (orig && orig.cur === cur && orig.rate != null) rate = orig.rate;
      else if (S.rates[cur]) rate = S.rates[cur].rate;
    }
    var dov = $('dayOverride').value.trim();
    var exp = {
      id: orig ? orig.id : uid(), trip: S.trip.id, date: $('date').value || today(), time: $('time').value || '',
      dayOverride: dov === '' ? null : parseInt(dov, 10), amount: amount, cur: cur, rate: rate,
      homeFixed: cur === S.trip.home ? null : fixed, cat: form.cat, pay: form.pay, memo: $('memo').value.trim(),
      place: form.place, ts: orig ? orig.ts : Date.now()
    };
    if (orig) S.expenses[S.expenses.indexOf(orig)] = exp; else S.expenses.push(exp);
    if (S.used.indexOf(cur) < 0 && cur !== S.trip.home) S.used.push(cur);
    S.lastCur = cur; S.lastPay = form.pay; save(); clearDraft();
    var wasEdit = !!orig; resetForm(true); fillCurSelect(); refresh();
    toast(wasEdit ? '수정했습니다' : '저장했습니다');
    if (wasEdit) showTab('list');
  }
  function setMode(m) {
    form.mode = m;
    d.querySelectorAll('.seg button').forEach(function (b) { b.classList.toggle('on', b.dataset.mode === m); });
    $('receiptBox').hidden = m !== 'receipt';
  }

  /* ===== 환율 ===== */
  function setRate(cur, input, fromForm) {
    var ci = cinfo(cur), v = C.evalExpr(input);
    if (!(v > 0)) { toast('환율을 숫자로 입력하세요'); return; }
    var perOne = v / ci.unit, prev = S.rates[cur] ? S.rates[cur].rate : null;
    S.rates[cur] = { rate: perOne, updated: today(), src: 'manual', at: Date.now() };
    if (S.used.indexOf(cur) < 0) S.used.push(cur);
    var nullRated = 0, otherRated = 0;
    S.expenses.forEach(function (e) {
      if (e.cur !== cur || e.homeFixed != null) return;
      if (e.rate == null) nullRated++; else if (Math.abs(e.rate - perOne) > 1e-12) otherRated++;
    });
    S.expenses.forEach(function (e) { if (e.cur === cur && e.homeFixed == null && e.rate == null) e.rate = perOne; });
    save(); refresh(); updateConv();
    if (!fromForm && otherRated > 0 && prev != null) {
      modal('이전 환율로 저장된 ' + otherRated + '건이 있습니다. 새 환율을 그 내역에도 적용할까요?', [
        { label: '새 입력부터만' },
        { label: '모두 적용', cls: '', fn: function () { S.expenses.forEach(function (e) { if (e.cur === cur && e.homeFixed == null) e.rate = perOne; }); save(); refresh(); toast('적용했습니다'); } }
      ]);
    } else toast('환율을 저장했습니다' + (nullRated ? ' (환율 없던 ' + nullRated + '건 반영)' : ''));
  }

  /* ===== 환율 자동 조회 =====
     공개 참고 환율(하루 1~수 회 갱신)이라 카드사·환전소 적용 환율과 다릅니다.
     직접 입력한 환율은 자동으로 덮어쓰지 않고, 저장된 지출의 환율도 바꾸지 않습니다(환율이 없던 건만 채움). */
  var RATE_TTL = 6 * 3600 * 1000;
  function rateSrc(r) {
    if (!r) return '';
    if (r.src !== 'auto') return '직접 입력 · ' + (r.updated || '');
    var via = r.via === 'er-api' ? ' · ExchangeRate-API' : '';
    return '자동 · ' + (r.asof || r.updated) + ' 기준' + via + (+S.markup ? ' · +' + S.markup + '%' : '');
  }
  function fetchJSON(url) {
    var ctl = root.AbortController ? new root.AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : undefined).then(function (r) {
      if (t) clearTimeout(t); if (!r.ok) throw new Error('http ' + r.status); return r.json();
    }, function (e) { if (t) clearTimeout(t); throw e; });
  }
  function fetchRate(cur) {
    var home = S.trip.home;
    return fetchJSON('https://api.frankfurter.dev/v2/rates?base=' + encodeURIComponent(cur) + '&quotes=' + encodeURIComponent(home)).then(function (a) {
      var x = Array.isArray(a) ? a[0] : null;
      if (!x || !(x.rate > 0)) throw new Error('no rate');
      return { raw: x.rate, asof: x.date, via: 'frankfurter' };
    }).catch(function () {
      return fetchJSON('https://open.er-api.com/v6/latest/' + encodeURIComponent(cur)).then(function (o) {
        var v = o && o.rates && o.rates[home];
        if (!(v > 0)) throw new Error('no rate');
        var asof = today();
        try { if (o.time_last_update_utc) asof = new Date(o.time_last_update_utc).toISOString().slice(0, 10); } catch (e) {}
        return { raw: v, asof: asof, via: 'er-api' };
      });
    });
  }
  function applyAuto(cur) {
    return fetchRate(cur).then(function (f) {
      var rate = f.raw * (1 + (+S.markup || 0) / 100), filled = 0;
      S.rates[cur] = { rate: rate, raw: f.raw, updated: today(), asof: f.asof, src: 'auto', via: f.via, at: Date.now() };
      if (S.used.indexOf(cur) < 0) S.used.push(cur);
      S.expenses.forEach(function (e) { if (e.cur === cur && e.homeFixed == null && e.rate == null) { e.rate = rate; filled++; } });
      save(); return filled;
    });
  }
  /* only 지정 + force 이면 직접 입력값도 자동값으로 교체(버튼을 눌렀을 때만) */
  function autoRefresh(force, only) {
    var list = (only ? [only] : S.used).filter(function (c) { return c !== S.trip.home; });
    var jobs = list.filter(function (c) {
      var r = S.rates[c];
      if (!r) return true;
      if (r.src !== 'auto') return !!only && !!force;
      return !!force || !r.at || Date.now() - r.at > RATE_TTL;
    });
    var ok = 0, fail = 0;
    return jobs.reduce(function (p, c) {
      return p.then(function () { return applyAuto(c).then(function () { ok++; }, function () { fail++; }); });
    }, Promise.resolve()).then(function () {
      if (ok) { refresh(); updateConv(); if (currentTab === 'set') renderSettings(); }
      return { ok: ok, fail: fail, total: jobs.length };
    });
  }
  function manualAuto(cur) {
    toast('환율을 받아오는 중…');
    autoRefresh(true, cur).then(function (r) {
      toast(r.ok ? '최신 환율을 반영했습니다' : '환율을 받지 못했습니다. 인터넷 연결을 확인하거나 직접 입력하세요');
    });
  }

  /* ===== 설정 ===== */
  function csvText() {
    var rows = [['일차', '날짜', '시간', '금액', '통화', '적용환율', '환산(' + S.trip.home + ')', '카테고리', '결제수단', '장소(한국어)', '장소(현지)', '주소', '전화', '장소 출처', '가이드 장소ID', '지도 링크', '메모']];
    S.expenses.slice().sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')) || (a.ts || 0) - (b.ts || 0); }).forEach(function (e) {
      var r = rateOf(e), p = e.place || {}, n = dayOf(e);
      rows.push([n == null ? '' : n, e.date, e.time || '', e.amount, e.cur, r == null ? '' : r, r == null ? '' : roundTo(e.amount * r, cinfo(S.trip.home).dec), e.cat, e.pay, p.ko || '', p.local || '', p.addr || '', p.phone || '', p.src || '', p.gid || '', p.url || '', e.memo || '']);
    });
    return '﻿' + C.toCSV(rows);
  }
  function stamp() { return today().replace(/-/g, ''); }
  function renderSettings() {
    var h = '';
    h += '<div class="card"><h2>여행 정보</h2><label class="f" for="setName">여행 이름</label><input id="setName" value="' + esc(S.trip.name) + '" maxlength="40">'
      + '<div class="row"><div class="grow"><label class="f" for="setStart">시작일 (1일차)</label><input id="setStart" type="date" value="' + esc(S.trip.start || '') + '"></div>'
      + '<div class="grow"><label class="f" for="setEnd">종료일</label><input id="setEnd" type="date" value="' + esc(S.trip.end || '') + '"></div></div>'
      + '<label class="f" for="setCut">하루 구분 시각 (이 시각 전은 전날로 계산)</label><select id="setCut">' + [0, 2, 3, 4, 5, 6].map(function (x) { return '<option value="' + x + '"' + (+S.trip.cutoff_hour === x ? ' selected' : '') + '>' + (x === 0 ? '자정(구분 안 함)' : '새벽 ' + x + '시') + '</option>'; }).join('') + '</select>'
      + '<label class="f" for="setHome">기준 통화</label><select id="setHome"' + (S.expenses.length ? ' disabled' : '') + '>'
      + CURRENCIES.map(function (c) { return '<option value="' + c[0] + '"' + (c[0] === S.trip.home ? ' selected' : '') + '>' + c[0] + ' · ' + esc(c[2]) + '</option>'; }).join('') + '</select>'
      + (S.expenses.length ? '<p class="hint">내역이 있어 기준 통화는 바꿀 수 없습니다.</p>' : '') + '</div>';
    var curs = S.used.filter(function (c) { return c !== S.trip.home; });
    h += '<div class="card"><h2>환율</h2><p class="hint">인터넷이 되면 최신 참고 환율을 자동으로 받습니다(앱을 열 때, 6시간 이상 지났을 때). 오프라인에서는 마지막으로 받은 값을 씁니다. 공개 참고 환율이라 카드사·환전소 환율과 차이가 날 수 있으니, 아래 가산(%)을 쓰거나 지출마다 "카드 실제 청구액"을 넣어 맞추세요. 직접 입력한 환율은 자동으로 덮어쓰지 않습니다.</p>';
    if (!curs.length) h += '<p class="hint">입력 탭에서 통화를 고르면 여기에 나타납니다.</p>';
    else h += '<button type="button" class="btn ghost block" id="autoAll" style="margin-top:.4rem">모든 환율 최신값 받기</button>';
    h += '<label class="f" for="setMk">자동 환율 가산 (%) · 카드·환전 수수료 반영용</label><input id="setMk" type="text" inputmode="decimal" value="' + esc(String(+S.markup || 0)) + '" placeholder="0">';
    h += '<label class="f" for="setAlt">참고 표시 통화 (선택) · 합계 옆에 이 통화로도 환산해 보여줍니다</label><select id="setAlt"><option value="">표시 안 함</option>'
      + curs.map(function (c) { return '<option value="' + esc(c) + '"' + (c === S.alt ? ' selected' : '') + '>' + esc(c) + ' · ' + esc(cinfo(c).name) + '</option>'; }).join('') + '</select>'
      + (S.alt && !altCode() ? '<p class="hint warn">' + esc(S.alt) + ' 환율이 없어 표시되지 않습니다. 아래에서 환율을 받거나 입력하세요.</p>' : '<p class="hint">참고용이며 저장된 지출 금액은 바뀌지 않습니다.</p>');
    curs.forEach(function (c) {
      var ci = cinfo(c), r = S.rates[c], n = S.expenses.filter(function (e) { return e.cur === c; }).length;
      h += '<label class="f" for="rate-' + esc(c) + '">' + ci.unit + ' ' + esc(c) + ' (' + esc(ci.name) + ') = ? ' + esc(S.trip.home) + (r ? ' · ' + esc(rateSrc(r)) : '') + '</label>'
        + '<div class="row"><input id="rate-' + esc(c) + '" data-rate="' + esc(c) + '" type="text" inputmode="decimal" value="' + (r ? esc(String(roundTo(r.rate * ci.unit, 4))) : '') + '" placeholder="미입력">'
        + '<button type="button" class="btn ghost sm" data-auto="' + esc(c) + '">자동</button>'
        + (n ? '' : '<button type="button" class="btn danger sm" data-rm="' + esc(c) + '">삭제</button>') + '</div>';
    });
    h += '<label class="f" for="addCur">통화 추가</label><div class="row"><select id="addCur" class="grow">' + CURRENCIES.map(function (c) { return '<option value="' + c[0] + '">' + c[0] + ' · ' + esc(c[2]) + '</option>'; }).join('') + '</select><button type="button" class="btn sm" id="addCurBtn">추가</button></div>'
      + '<label class="f" for="customCode">목록에 없는 통화 (영문 3글자)</label><div class="row"><input id="customCode" maxlength="3" placeholder="예: XYZ" style="text-transform:uppercase"><button type="button" class="btn sm" id="customBtn">추가</button></div>'
      + '<p class="hint">환율 출처: Frankfurter (1차) · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">Rates By Exchange Rate API</a> (대체)</p></div>';
    h += '<div class="card"><h2>영수증 AI 인식 (선택)</h2>'
      + '<p class="hint">Google AI Studio(aistudio.google.com)에서 무료로 받은 Gemini API 키를 넣으면, 영수증에서 가게 이름·지점·주소·전화번호·결제 시각·합계를 읽습니다. 키가 없거나 인터넷이 없으면 기기 안 인식을 씁니다.</p>'
      + '<p class="hint warn">주의: 무료 등급에서는 보낸 사진과 결과를 Google이 서비스 개선에 쓰고 사람이 검토할 수 있습니다. 카드 번호 등 민감한 부분이 찍힌 영수증은 가리고 찍거나 이 기능을 끄세요. 키는 이 기기에만 저장되고 백업 파일에는 들어가지 않습니다.</p>'
      + '<label class="f" for="aiKey">Gemini API 키</label><div class="row"><input id="aiKey" type="password" autocomplete="off" value="' + esc(AI.key) + '" placeholder="미입력 = 사용 안 함"><button type="button" class="btn ghost sm" id="aiTest">확인</button></div>'
      + '<label class="f" for="aiModel">모델</label><select id="aiModel">' + AI_MODELS.map(function (m) { return '<option' + (m === AI.model ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>'
      + '<p class="hint" id="aiInfo">' + (AI.key ? '사용 중' : '사용 안 함') + '</p></div>';
    h += '<div class="card"><h2>저장 상태</h2><p class="hint" id="persistInfo">확인 중…</p>'
      + '<div class="row" style="margin-top:.5rem"><button class="btn grow" type="button" id="expCsv">CSV 저장</button><button class="btn ghost grow" type="button" id="cpCsv">CSV 복사</button></div>'
      + '<div class="row" style="margin-top:.5rem"><button class="btn grow" type="button" id="expJson">JSON 백업 저장</button><button class="btn ghost grow" type="button" id="cpJson">JSON 복사</button></div>'
      + '<label class="f" for="impFile">백업 불러오기</label><input id="impFile" type="file" accept="application/json,.json">'
      + '<textarea id="impBox" rows="2" placeholder="또는 복사해 둔 JSON 붙여넣기" style="margin-top:.4rem"></textarea>'
      + '<button class="btn ghost block" type="button" id="impBtn" style="margin-top:.5rem">붙여넣은 백업 불러오기 (현재 데이터 대체)</button></div>';
    h += '<div class="card"><h2>앱 정보</h2><div class="kv"><span>앱 버전</span><b>' + esc((Sh && Sh.version) || '?') + '</b></div><p class="hint">새 버전은 앱을 열 때와 다시 돌아올 때 자동으로 확인합니다. 바로 확인하려면 아래 버튼을 누르세요. 기록은 그대로 남습니다.</p><button type="button" class="btn ghost block" id="chkUpd">업데이트 확인</button></div>';
    h += '<div class="card"><h2>새 여행 시작</h2><p class="hint">모든 내역과 환율을 지우고 여행 설정 파일(trip.json) 값으로 되돌립니다. 먼저 백업하세요.</p><button class="btn danger block" type="button" id="resetBtn">모든 데이터 지우기</button></div>';
    $('tab-set').innerHTML = h;

    Store.persisted().then(function (p) {
      var m = Store.mode();
      var where = m === 'indexeddb' ? '기기 저장소(IndexedDB)' : m === 'localstorage' ? '브라우저 저장소(localStorage)' : '메모리 (창을 닫으면 사라짐)';
      $('persistInfo').innerHTML = '저장 위치: ' + where + '<br>삭제 방지: ' + (p === true ? '켜짐' : p === false ? '<span class="warn">꺼짐 (기기 공간이 부족하면 지워질 수 있음)</span> <button type="button" class="btn ghost sm" id="persistBtn">요청</button>' : '확인 불가') + '<br>그래도 여행 중 가끔 백업해 두세요.';
      var pb = $('persistBtn'); if (pb) pb.onclick = function () { Store.persist().then(function (r) { toast(r ? '삭제 방지를 켰습니다' : '브라우저가 거절했습니다. 홈 화면에 설치하면 켜질 수 있습니다'); renderSettings(); }); };
    });
    $('aiKey').onchange = function () { AI.key = this.value.trim(); saveAI(); $('aiInfo').textContent = AI.key ? '키를 저장했습니다. "확인"으로 작동을 시험하세요.' : '사용 안 함'; };
    $('aiModel').onchange = function () { AI.model = this.value; saveAI(); };
    $('aiTest').onclick = function () {
      AI.key = $('aiKey').value.trim(); saveAI();
      if (!AI.key) { $('aiInfo').textContent = '키를 먼저 넣으세요.'; return; }
      $('aiInfo').textContent = '확인 중…';
      var c = d.createElement('canvas'); c.width = 64; c.height = 64; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64);
      aiRecognize(canvasJpeg(c, 64)).then(function () { $('aiInfo').textContent = '작동합니다 (' + AI.model + ').'; renderSettingsModelOnly(); }, function (e) { $('aiInfo').textContent = aiErrMsg(e); });
    };
    function renderSettingsModelOnly() { var m = $('aiModel'); if (m) m.value = AI.model; }
    $('setName').onchange = function () { S.trip.name = this.value.trim() || '여행 경비'; save(); renderHeader(); };
    $('setStart').onchange = function () { S.trip.start = this.value; save(); refresh(); updateDayHint(); };
    $('setEnd').onchange = function () { S.trip.end = this.value; save(); };
    $('setCut').onchange = function () { S.trip.cutoff_hour = +this.value; save(); refresh(); updateDayHint(); };
    var sh = $('setHome'); if (sh) sh.onchange = function () { S.trip.home = this.value; S.rates = {}; S.used = S.used.filter(function (c) { return c !== S.trip.home; }); save(); refresh(); fillCurSelect(); renderSettings(); };
    $('tab-set').querySelectorAll('[data-rate]').forEach(function (i) {
      i.onchange = function () { if (i.value.trim() === '') { delete S.rates[i.dataset.rate]; save(); refresh(); return; } setRate(i.dataset.rate, i.value, false); };
    });
    $('tab-set').querySelectorAll('[data-auto]').forEach(function (b) { b.onclick = function () { manualAuto(b.dataset.auto); }; });
    var aa = $('autoAll'); if (aa) aa.onclick = function () { toast('환율을 받아오는 중…'); autoRefresh(true).then(function (r) { toast(r.ok ? '최신 환율을 반영했습니다' + (r.fail ? ' (' + r.fail + '개 실패)' : '') : (r.total ? '환율을 받지 못했습니다. 인터넷 연결을 확인하세요' : '자동으로 바꿀 환율이 없습니다. 통화 옆 "자동" 버튼을 쓰세요')); }); };
    $('chkUpd').onclick = function () {
      toast('확인 중…');
      Sh.checkUpdate().then(function (r) {
        toast({ applying: '새 버전을 적용합니다. 잠시 후 화면이 새로고침됩니다', installing: '새 버전을 받는 중입니다. 잠시 뒤 다시 눌러 주세요', latest: '이미 최신 버전입니다 (' + Sh.version + ')', offline: '확인하지 못했습니다. 인터넷 연결을 확인하세요', unsupported: '이 환경에서는 자동 업데이트를 쓸 수 없습니다' }[r] || r);
      });
    };
    $('setAlt').onchange = function () { S.alt = this.value; save(); refresh(); updateConv(); renderSettings(); };
    $('setMk').onchange = function () {
      var m = C.evalExpr(this.value); if (!(m >= 0 && m <= 10)) { if (this.value.trim() === '') m = 0; else { toast('0~10 사이 숫자를 입력하세요'); this.value = String(+S.markup || 0); return; } }
      S.markup = m; Object.keys(S.rates).forEach(function (c) { var r = S.rates[c]; if (r.src === 'auto' && r.raw) r.rate = r.raw * (1 + m / 100); });
      save(); refresh(); updateConv(); renderSettings(); toast('가산 ' + m + '%를 적용했습니다 (앞으로의 지출부터)');
    };
    $('tab-set').querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { var c = b.dataset.rm; S.used = S.used.filter(function (x) { return x !== c; }); delete S.rates[c]; save(); fillCurSelect(); renderSettings(); }; });
    $('addCurBtn').onclick = function () { var c = $('addCur').value; if (S.used.indexOf(c) < 0 && c !== S.trip.home) S.used.push(c); save(); fillCurSelect(); renderSettings(); };
    $('customBtn').onclick = function () {
      var c = $('customCode').value.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(c)) { toast('영문 3글자 코드를 입력하세요'); return; }
      if (!S.custom.some(function (x) { return x.code === c; }) && !CURRENCIES.some(function (x) { return x[0] === c; })) S.custom.push({ code: c, sym: c, name: c, dec: 2, unit: 1 });
      if (S.used.indexOf(c) < 0) S.used.push(c);
      save(); fillCurSelect(); renderSettings();
    };
    function copyThen(t) { copyText(t).then(function (ok) { toast(ok ? '복사했습니다' : '복사가 막혔습니다. 저장 버튼을 쓰세요'); }); }
    $('expCsv').onclick = function () { if (fileDownload('여행경비_클로드_' + stamp() + '.csv', csvText(), 'text/csv;charset=utf-8')) toast('CSV를 저장했습니다'); else copyThen(csvText()); };
    $('expJson').onclick = function () { var j = JSON.stringify(S); if (fileDownload('여행경비백업_클로드_' + stamp() + '.json', j, 'application/json')) toast('백업을 저장했습니다'); else copyThen(j); };
    $('cpCsv').onclick = function () { copyThen(csvText()); };
    $('cpJson').onclick = function () { copyThen(JSON.stringify(S)); };
    function importText(raw) {
      var o; try { o = JSON.parse(raw); } catch (e) { toast('JSON 형식이 올바르지 않습니다'); return; }
      if (!o || !Array.isArray(o.expenses) || !o.trip) { toast('이 앱의 백업 형식이 아닙니다'); return; }
      modal('현재 데이터를 이 백업(' + o.expenses.length + '건)으로 대체할까요?', [{ label: '취소' }, { label: '대체', cls: 'danger', fn: function () {
        S = normalize(o); save(); fillCurSelect(); buildChips(); refresh(); renderSettings(); toast('불러왔습니다');
      } }]);
    }
    $('impBtn').onclick = function () { importText($('impBox').value.trim()); };
    $('impFile').onchange = function () { var f = this.files[0]; if (!f) return; f.text().then(importText); this.value = ''; };
    $('resetBtn').onclick = function () {
      modal('모든 내역과 환율을 지웁니다. 되돌릴 수 없습니다.', [{ label: '취소' }, { label: '지우기', cls: 'danger', fn: function () {
        S = newState(CFG); save(); fillCurSelect(); buildChips(); resetForm(); refresh(); renderSettings(); toast('초기화했습니다');
      } }]);
    };
  }

  /* ===== 영수증 OCR (기기 안에서 처리) ===== */
  function setStatus(t) { $('ocrStatus').textContent = t; }
  function loadScript(src) {
    return new Promise(function (res, rej) { var s = d.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('load')); }; d.head.appendChild(s); });
  }
  function loadTesseract() {
    if (root.Tesseract) return Promise.resolve();
    var i = 0;
    function next() { if (i >= OCR_URLS.length) return Promise.reject(new Error('engine')); return loadScript(OCR_URLS[i++]).then(function () { if (!root.Tesseract) return next(); }, next); }
    return next();
  }
  function ocrLang(cur) {
    if (cur === 'JPY') return 'jpn+eng'; if (cur === 'KRW') return 'kor+eng';
    if (cur === 'CNY') return 'chi_sim+eng'; if (cur === 'TWD' || cur === 'HKD' || cur === 'MOP') return 'chi_tra+eng';
    return 'eng';
  }
  /* 사진 → { bin: 종이만 잘라 흑백 이진화(1차 시도), gray: 대비만 높인 원본/잘라낸 그림(2차 시도) } */
  function prepImage(file) {
    var p = root.createImageBitmap ? createImageBitmap(file, { imageOrientation: 'from-image' }) : Promise.reject();
    return p.catch(function () { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = URL.createObjectURL(file); }); })
      .then(function (bmp) {
        var w = bmp.width, h = bmp.height, sc = Math.min(1, 1800 / Math.max(w, h));
        var cw = Math.round(w * sc), ch = Math.round(h * sc);
        var cv = d.createElement('canvas'); cv.width = cw; cv.height = ch;
        var ctx = cv.getContext('2d'); ctx.drawImage(bmp, 0, 0, cw, ch);
        var id = ctx.getImageData(0, 0, cw, ch), px = id.data, g = new Uint8Array(cw * ch), i;
        for (i = 0; i < g.length; i++) g[i] = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]);
        var box = C.paperBox(g, cw, ch) || { x: 0, y: 0, w: cw, h: ch };
        function crop(binarize) {
          var o = d.createElement('canvas'); o.width = box.w; o.height = box.h;
          var octx = o.getContext('2d'), oid = octx.createImageData(box.w, box.h), od = oid.data, cg = new Uint8Array(box.w * box.h), x, y;
          for (y = 0; y < box.h; y++) for (x = 0; x < box.w; x++) cg[y * box.w + x] = g[(box.y + y) * cw + box.x + x];
          var th = binarize ? C.otsuThreshold(cg) * 0.9 : 0;
          for (i = 0; i < cg.length; i++) {
            var v = binarize ? (cg[i] > th ? 255 : 0) : Math.max(0, Math.min(255, (cg[i] - 128) * 1.3 + 128));
            od[i * 4] = od[i * 4 + 1] = od[i * 4 + 2] = v; od[i * 4 + 3] = 255;
          }
          octx.putImageData(oid, 0, 0); return o;
        }
        return { bin: crop(true), gray: crop(false) };
      });
  }
  /* 1차: 이진화 + 한 단(PSM 6). 합계를 확실히 못 찾으면 2차: 대비 보정 + 자동 분할(PSM 3) */
  function recognizeBest(worker, imgs, dec) {
    function txt(r) { return (r && r.data && r.data.text) || ''; }
    return worker.setParameters({ tessedit_pageseg_mode: '6' }).then(function () { return worker.recognize(imgs.bin); }).then(function (r1) {
      if (C.parseReceipt(txt(r1), { decimals: dec }).confident) return r1;
      return worker.setParameters({ tessedit_pageseg_mode: '3' }).then(function () { return worker.recognize(imgs.gray); }).then(function (r2) {
        return C.parseReceipt(txt(r2), { decimals: dec }).confident ? r2 : (C.parseReceipt(txt(r2), { decimals: dec }).best != null ? r2 : r1);
      });
    });
  }

  /* ===== 영수증 AI 인식 (선택 기능: 사용자가 자기 Gemini API 키를 넣었을 때만) =====
     키는 이 기기 저장소에만 두고 백업(JSON)에도 넣지 않는다. 실패하면 기기 안 인식으로 넘어간다. */
  var AI_KEY = 'ai.settings';
  var AI_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-2.5-flash'];
  var AI = { key: '', model: AI_MODELS[0] };
  function aiReady() { return !!AI.key && root.navigator.onLine !== false; }
  function saveAI() { return Store.set(AI_KEY, AI).catch(function () {}); }
  var AI_PROMPT = '이 사진은 가게 영수증입니다. 인쇄된 내용만 근거로 아래 항목을 JSON으로 답하세요. 보이지 않거나 확실하지 않으면 빈 문자열 또는 null로 두고 추측하지 마세요.\n'
    + '- store_name: 영수증에 인쇄된 가게(상호) 이름, 원문 언어 그대로\n- branch: 지점명(예: 難波店), 없으면 빈값\n- store_name_ko: store_name을 한국어로 읽은 이름(음차 또는 번역). 원문이 한국어면 빈값\n'
    + '- address: 가게 주소, 원문 그대로\n- phone: 가게 전화번호(TEL). 카드번호·승인번호·회원번호는 절대 넣지 마세요\n'
    + '- date: 결제일 YYYY-MM-DD\n- time: 결제 시각 HH:MM (24시간)\n- total: 실제로 낸 최종 합계 금액(세금 포함, 숫자만). 소계·받은 돈·거스름돈·세금액이 아님\n- currency: ISO 통화코드(예: JPY)\n'
    + '품목 목록은 필요 없습니다.';
  var AI_SCHEMA = { type: 'OBJECT', properties: {
    store_name: { type: 'STRING' }, branch: { type: 'STRING' }, store_name_ko: { type: 'STRING' }, address: { type: 'STRING' },
    phone: { type: 'STRING' }, date: { type: 'STRING' }, time: { type: 'STRING' }, total: { type: 'NUMBER', nullable: true }, currency: { type: 'STRING' }
  } };
  function canvasJpeg(cv, maxSide) {
    var sc = Math.min(1, maxSide / Math.max(cv.width, cv.height)), o = cv;
    if (sc < 1) { o = d.createElement('canvas'); o.width = Math.round(cv.width * sc); o.height = Math.round(cv.height * sc); o.getContext('2d').drawImage(cv, 0, 0, o.width, o.height); }
    return o.toDataURL('image/jpeg', 0.82).split(',')[1];
  }
  function aiCall(model, b64) {
    var ctl = root.AbortController ? new root.AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 30000) : null;
    var body = { contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: b64 } }, { text: AI_PROMPT }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: AI_SCHEMA, temperature: 0 } };
    return fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': AI.key }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      if (t) clearTimeout(t);
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error((j.error && j.error.message) || ('http ' + r.status)); e.status = r.status; throw e; }
        var txt = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts.map(function (x) { return x.text || ''; }).join('');
        if (!txt) throw new Error('empty');
        return JSON.parse(txt.replace(/^```(?:json)?\s*|\s*```$/g, ''));
      });
    }, function (e) { if (t) clearTimeout(t); throw e; });
  }
  /* 설정한 모델이 없어졌으면(404) 다음 모델로 */
  function aiRecognize(b64) {
    var list = [AI.model].concat(AI_MODELS.filter(function (m) { return m !== AI.model; })), i = 0;
    function next(lastErr) {
      if (i >= list.length) return Promise.reject(lastErr || new Error('no model'));
      var m = list[i++];
      return aiCall(m, b64).then(function (o) { if (m !== AI.model) { AI.model = m; saveAI(); } return o; }, function (e) {
        if (e.status === 404) return next(e);
        throw e;
      });
    }
    return next();
  }
  function aiErrMsg(e) {
    var st = e && e.status;
    if (st === 400 || st === 401 || st === 403) return 'AI 키가 올바르지 않거나 권한이 없습니다(' + st + '). 설정에서 키를 확인하세요.';
    if (st === 429) return 'AI 무료 사용 한도를 넘었습니다(429). 잠시 후 다시 하거나 기기 안 인식을 씁니다.';
    if (e && e.name === 'AbortError') return 'AI 응답이 너무 늦습니다.';
    return 'AI 인식에 실패했습니다' + (st ? '(' + st + ')' : '') + '.';
  }
  function applyAiResult(r, cur) {
    if (r.currency && r.currency !== cur && (CURRENCIES.some(function (c) { return c[0] === r.currency; }))) {
      if (S.used.indexOf(r.currency) < 0 && r.currency !== S.trip.home) { S.used.push(r.currency); save(); }
      fillCurSelect(); $('cur').value = r.currency;
    }
    if (r.total != null) $('amt').value = String(r.total);
    if (r.date) $('date').value = r.date;
    if (r.time) $('time').value = r.time;
    if ((r.local || r.ko) && !form.place) {
      form.place = { src: 'receipt', ko: r.ko, local: r.local, addr: r.addr, phone: r.phone, url: '' };
      $('placeQ').value = ''; renderPlaceBox();
    }
    $('cands').innerHTML = '';
    updateConv(); updateDayHint();
  }
  function runOCR(file) {
    if (!file) return;
    var pv = $('preview'); pv.src = URL.createObjectURL(file); pv.style.display = 'block';
    $('cands').innerHTML = ''; $('rawBox').hidden = true;
    var prog = $('ocrProg'), bar = prog.firstElementChild; prog.hidden = false; bar.style.width = '3%';
    var cur = $('cur').value, dec = cinfo(cur).dec, cv, aiNote = '';
    setStatus('이미지 준비 중…');
    prepImage(file).then(function (c) {
      cv = c;
      if (!aiReady()) return null;
      setStatus('AI로 영수증 읽는 중… (사진을 Google에 보냅니다)'); bar.style.width = '30%';
      return aiRecognize(canvasJpeg(c.gray, 1600)).then(function (o) { return C.normalizeAiReceipt(o, dec); }, function (e) { aiNote = aiErrMsg(e) + ' 기기 안 인식으로 바꿉니다. '; return null; });
    }).then(function (ai) {
      if (ai && (ai.total != null || ai.local)) {
        applyAiResult(ai, cur);
        setStatus('AI 인식 완료. 금액·가게를 확인하세요.' + (form.place && form.place.src === 'receipt' ? ' 구글맵에서 매장을 찾아 공유하면 정확한 정보로 바뀝니다.' : '') + (ai.date ? '' : ' 날짜는 읽지 못해 오늘 날짜로 두었으니 확인하세요.') + (ai.total == null ? ' 합계는 찾지 못해 비워 두었습니다.' : ''));
        throw { done: true };
      }
      setStatus(aiNote + '인식 엔진 불러오는 중… (처음엔 인터넷 필요)'); return loadTesseract();
    })
      .then(function () {
        return root.Tesseract.createWorker(ocrLang(cur), 1, { logger: function (m) { if (m && typeof m.progress === 'number') { bar.style.width = Math.max(5, Math.round(m.progress * 100)) + '%'; setStatus('인식 중… (' + (m.status || '') + ')'); } } });
      })
      .then(function (worker) { return recognizeBest(worker, cv, dec).then(function (r) { worker.terminate(); return r; }, function (e) { worker.terminate(); throw e; }); })
      .then(function (r) {
        var text = (r && r.data && r.data.text) || '', p = C.parseReceipt(text, { decimals: dec });
        $('rawText').textContent = text; $('rawBox').hidden = false;
        if (p.confident) $('amt').value = String(p.best); /* 합계 키워드·¥ 표시가 붙은 후보일 때만 자동 입력 */
        if (p.date) $('date').value = p.date;
        if (p.time) $('time').value = p.time;
        var phone = C.findPhone(text);
        if (p.merchant && !form.place && !$('placeQ').value) {
          var sp = C.splitPlaceName(p.merchant), hasKo = /[\uac00-\ud7a3]/.test(p.merchant);
          form.place = { src: 'receipt', ko: hasKo ? (sp.ko || p.merchant) : '', local: hasKo ? sp.local : p.merchant, addr: '', phone: phone, url: '' };
          renderPlaceBox();
        } else if (phone && form.place && !form.place.phone && form.place.src !== 'guide' && form.place.src !== 'share') { form.place.phone = phone; renderPlaceBox(); }
        $('cands').innerHTML = p.candidates.map(function (c, i) { return '<button type="button" class="chip' + (i === 0 && p.confident ? ' on' : '') + '" data-v="' + c.value + '">' + num(c.value, dec) + '</button>'; }).join('');
        $('cands').querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { $('amt').value = b.dataset.v; $('cands').querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); updateConv(); }; });
        var dateNote = p.date ? '' : ' 날짜는 읽지 못해 오늘 날짜로 두었으니 확인하세요.';
        setStatus(p.confident ? '인식 완료. 합계가 맞는지 꼭 확인하세요. 틀리면 후보를 누르거나 직접 고치세요.' : (p.best != null ? '합계를 확실히 찾지 못해 금액은 비워 두었습니다. 아래 후보를 누르거나 직접 입력하세요.' : '금액을 찾지 못했습니다. 원문을 보고 직접 입력하세요.') + dateNote);
        updateConv(); updateDayHint();
      })
      .catch(function (e) { if (e && e.done) return; setStatus(aiNote + (e && e.message === 'engine' ? '인식 엔진을 불러오지 못했습니다(인터넷 필요). 사진을 보며 직접 입력하세요.' : '인식에 실패했습니다. 사진을 보며 직접 입력하세요.')); })
      .then(function () { prog.hidden = true; });
  }

  /* ===== 다른 앱에서 공유받기 (설치된 PWA의 공유 대상) ===== */
  function handleShare() {
    var q;
    try { q = new URLSearchParams(root.location.search); } catch (e) { return; }
    var title = q.get('title') || '', text = q.get('text') || '', url = q.get('url') || '';
    if (!title && !text && !url) return;
    try { root.history.replaceState(null, '', root.location.pathname); } catch (e) {}
    var p = C.parseShare(title, text, url);
    if (!p.name && !p.url) { toast('공유받은 내용에서 장소를 찾지 못했습니다'); return Promise.resolve(); }
    return loadDraft().then(function (dr) {
      if (Sh.switchModule) Sh.switchModule('ledger');
      resetForm(); showTab('add');
      var fresh = dr && dr.at && Date.now() - dr.at < DRAFT_TTL;
      if (fresh) restoreDraft(dr);
      var prev = fresh && dr.place ? dr.place : {};
      form.place = { src: 'share', ko: p.ko || prev.ko || '', local: p.local || p.name || prev.local || '', addr: p.address || prev.addr || '', phone: prev.phone || '', url: p.url };
      renderPlaceBox();
      clearDraft();
      toast(fresh ? '구글맵 매장으로 바꿨습니다. 금액 등 입력은 그대로입니다' : '공유받은 장소를 넣었습니다. 이름·주소를 확인하세요');
    });
  }

  /* ===== 시작 ===== */
  function bindStatic() {
    d.querySelectorAll('#nav-ledger button').forEach(function (b) { b.onclick = function () { showTab(b.dataset.tab); }; });
    d.querySelectorAll('.seg button').forEach(function (b) { b.onclick = function () { setMode(b.dataset.mode); }; });
    d.querySelectorAll('.ops [data-op]').forEach(function (b) {
      b.onclick = function () {
        var el = $('amt'), s = el.selectionStart == null ? el.value.length : el.selectionStart, e2 = el.selectionEnd == null ? s : el.selectionEnd;
        el.value = el.value.slice(0, s) + b.dataset.op + el.value.slice(e2); el.focus();
        try { el.setSelectionRange(s + 1, s + 1); } catch (x) {} updateConv();
      };
    });
    $('opClear').onclick = function () { $('amt').value = ''; $('amt').focus(); updateConv(); };
    $('amt').oninput = updateConv; $('cur').onchange = updateConv;
    $('date').onchange = updateDayHint; $('time').onchange = updateDayHint; $('dayOverride').oninput = updateDayHint;
    var t; $('placeQ').oninput = function () { var v = this.value; clearTimeout(t); t = setTimeout(function () { searchPlaces(v); }, 150); };
    $('placeQ').onfocus = function () { loadPlaces(); };
    $('placeQ').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); setManualPlace(this.value); $('plist').classList.remove('on'); } };
    $('saveBtn').onclick = saveExpense;
    d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden' && hasDraftContent()) saveDraft(); });
    root.addEventListener('pagehide', function () { if (hasDraftContent()) saveDraft(); });
    $('cancelBtn').onclick = function () { resetForm(); clearDraft(); showTab('list'); };
    $('fileCam').onchange = function () { runOCR(this.files[0]); this.value = ''; };
    $('fileGal').onchange = function () { runOCR(this.files[0]); this.value = ''; };
  }

  function start() {
    return Store.init().then(function (mode) {
      if (mode === 'memory') banner('mem', '이 브라우저는 저장을 막고 있습니다. 창을 닫으면 기록이 사라집니다. 설정에서 백업을 자주 받으세요.');
      return fetch('config/trip.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).catch(function () { return FALLBACK_TRIP; });
    }).then(function (cfg) {
      CFG = Object.assign({}, FALLBACK_TRIP, cfg);
      return Store.get(KEY);
    }).then(function (st) {
      if (st) S = normalize(st);
      else {
        var old = migrateV1();
        S = normalize(old || newState(CFG));
        save();
        if (old) toast('이전 가계부 기록 ' + old.expenses.length + '건을 가져왔습니다');
      }
      Store.persisted().then(function (p) { if (p === false) Store.persist(); });
      return Store.get(AI_KEY).catch(function () { return null; });
    }).then(function (ai) {
      if (ai && typeof ai.key === 'string') AI = { key: ai.key, model: AI_MODELS.indexOf(ai.model) >= 0 ? ai.model : AI_MODELS[0] };
      bindStatic(); fillCurSelect(); buildChips(); resetForm(); setMode('manual');
      renderHeader(); showTab('sum');
      handleShare();
      autoRefresh(false);
    }).catch(function (e) {
      banner('fatal', '앱을 시작하지 못했습니다: ' + esc(e && e.message || e));
    });
  }

  function prefillPlace(ref) {
    if (!ref) return;
    resetForm();
    showTab('add');
    setMode('manual');
    form.place = {
      src: 'guide', gid: ref.gid || '', ko: ref.ko || '',
      local: ref.local || '', addr: ref.addr || '', phone: ref.phone || '', url: ref.url || ''
    };
    renderPlaceBox();
    if (ref.type) guessCat(ref.type);
    toast('장소 정보를 지출 입력에 채웠습니다');
  }

  if (Sh.registerModule) {
    Sh.registerModule('ledger', {
      onShow: function () { renderHeader(); renderSide(); },
      renderHeader: renderHeader
    });
  }

  root.Ledger = { start: start, _state: function () { return S; }, prefillPlace: prefillPlace, showTab: showTab };
  start();
})(this);
