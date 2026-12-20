/* 장소 가이드 모듈 (v2.5.0 · 시안 B) */
(function (root) {
  'use strict';
  var d = root.document, C = root.Core, Sh = root.Shell;
  var $ = Sh.$, esc = Sh.esc, toast = Sh.toast;

  var INTENTS = [
    { id: '', label: '전체', types: '' },
    { id: 'eat', label: '🍜 먹을 곳', types: ['음식점', '카페', '디저트', '주점'] },
    { id: 'see', label: '⛩️ 구경', types: ['관광지', '문화·체험'] },
    { id: 'mood', label: '✨ 추억·분위기', types: ['카페', '디저트', '문화·체험'] },
    { id: 'shop', label: '🛍️ 쇼핑', types: '쇼핑' }
  ];

  var allPlaces = [];
  var loaded = false;
  var selectedId = null;
  var mobileDetail = false;
  var limit = 40;
  var originCoord = null;
  var originLabel = '';

  var st = {
    q: '',
    intent: '',
    region: '',
    sort: 'default',
    includeReserve: false,
    includeBrief: true,
    verifiedOnly: false
  };

  var wideMq = root.matchMedia ? root.matchMedia('(min-width: 700px)') : { matches: false, addEventListener: function () {} };

  function getById(id) {
    for (var i = 0; i < allPlaces.length; i++) if (allPlaces[i].id === id) return allPlaces[i];
    return null;
  }

  function gradeBadge(g) {
    if (g === 'A+') return '<span class="badge aplus">A+</span>';
    if (g === 'A') return '<span class="badge grade-a">A</span>';
    return '<span class="badge grade-b">' + esc(g || 'U') + '</span>';
  }

  function statusBadge(p) {
    var out = '';
    if (p.status === 'brief') out += '<span class="badge brief">간략 · 확인필요</span>';
    else if (p.status === 'reserve') out += '<span class="badge brief">예비 후보</span>';
    if (p.coordQuality === 'verified') out += '<span class="badge verified">좌표 검증</span>';
    else if (p.coordQuality === 'approx') out += '<span class="badge approx">근사 위치</span>';
    return out;
  }

  function currentIntentTypes() {
    for (var i = 0; i < INTENTS.length; i++) if (INTENTS[i].id === st.intent) return INTENTS[i].types;
    return '';
  }

  function filteredList() {
    var arr = C.filterPlaces(allPlaces, {
      q: st.q,
      region: st.region,
      type: currentIntentTypes(),
      includeReserve: st.includeReserve,
      includeBrief: st.includeBrief,
      verifiedOnly: st.verifiedOnly
    });
    return C.sortPlaces(arr, st.sort, originCoord);
  }

  function renderHeader(list) {
    list = list || filteredList();
    var act = 0, brf = 0, res = 0;
    list.forEach(function (p) {
      if (p.status === 'active') act++;
      else if (p.status === 'brief') brf++;
      else if (p.status === 'reserve') res++;
    });
    var sub = '가이드 ' + act + ' · 간략 ' + brf + (st.includeReserve ? ' · 예비 ' + res : '');
    Sh.setHeader('places', '오사카·교토 · 장소 가이드', list.length + '곳', sub);
  }

  function distText(p) {
    if (!originCoord || !Array.isArray(p.coord) || p.coordQuality === 'none') return '';
    var km = C.haversineKm(originCoord[0], originCoord[1], p.coord[0], p.coord[1]);
    if (km == null) return '';
    var prefix = p.coordQuality === 'approx' ? '약 ' : '';
    return km < 1 ? prefix + Math.round(km * 1000) + 'm' : prefix + km.toFixed(1) + 'km';
  }

  function detailHTML(p, showBack) {
    if (!p) {
      return '<div class="card"><p class="hint">왼쪽 목록에서 장소를 선택하면 상세 정보와 길찾기·가계부 연결 버튼이 표시됩니다.</p></div>';
    }
    var dirUrl = C.placeMapUrl(p);
    var r = p.rating || {};
    var h = '<div class="card">';
    if (showBack) {
      h += '<button type="button" class="btn ghost sm" id="pBack" style="margin-bottom:.75rem">← 목록으로</button>';
    }
    h += '<div class="detail-hero">'
      + '<div class="chips" style="gap:.35rem;margin-bottom:.3rem">' + gradeBadge(p.grade) + '<span class="badge">' + esc(p.id) + '</span>' + statusBadge(p) + '</div>'
      + '<h2 class="detail-title">' + esc(p.ko || p.local || p.name) + '</h2>'
      + (p.local && p.ko ? '<div class="detail-local">' + esc(p.local) + '</div>' : '')
      + '<div class="hint" style="margin-top:.3rem">' + esc(p.region) + ' · ' + esc(p.type) + (p.subtype ? ' (' + esc(p.subtype) + ')' : '') + (p.day ? ' · ' + esc(p.day) : '') + '</div>'
      + '</div>';

    if (r.g || r.l || r.hyaku || r.mich) {
      h += '<div class="rating-strip">'
        + '<div class="rating-box"><div class="rating-lbl">구글 평점</div><div class="rating-val">' + esc(r.g || '–') + '</div><div class="rating-sub">' + (r.gn ? '리뷰 ' + esc(r.gn) : '참고용') + '</div></div>'
        + '<div class="rating-box"><div class="rating-lbl">' + esc(r.ls || '로컬 평점') + '</div><div class="rating-val">' + esc(r.l || '–') + '</div><div class="rating-sub">현지 기준</div></div>'
        + '<div class="rating-box"><div class="rating-lbl">수상·등급</div><div class="rating-val">' + esc(r.mich ? '미쉐린' : r.hyaku ? '백명점' : p.grade) + '</div><div class="rating-sub">가이드 기준</div></div>'
        + '</div>';
    }

    if (p.tip || p.feat) {
      h += '<div class="callout"><strong>선정 이유 · 현장 팁</strong>' + esc(p.tip || p.feat) + '</div>';
    }

    if (p.status === 'brief') {
      h += '<div class="warn-banner">간략 정보입니다. 영업시간·휴무·정확한 위치는 아래 구글맵에서 확인하세요.</div>';
    } else if (p.coordQuality === 'approx') {
      h += '<div class="warn-banner">좌표가 동(丁目)·거리 기준 근사치(±100m)입니다. 이동 시 아래 "구글맵에서 보기"(상호 검색)를 이용하세요.</div>';
    }

    var specs = [
      ['영업시간', p.hours, false],
      ['정기휴무', p.closed, false],
      ['예산', p.budget, false],
      ['인근 교통', p.transit, false],
      ['대표 메뉴', p.menu, true],
      ['주소', p.addr, true]
    ].filter(function (row) { return !!row[1]; });

    if (specs.length) {
      h += '<div class="spec-list">' + specs.map(function (row) {
        return '<div class="spec-item' + (row[2] ? ' wide' : '') + '"><div class="spec-k">' + esc(row[0]) + '</div><div class="spec-v">' + esc(row[1]) + '</div></div>';
      }).join('') + '</div>';
    }

    h += '<div class="action-row">';
    if (p.gmap) h += '<a class="btn" href="' + esc(p.gmap) + '" target="_blank" rel="noopener noreferrer">구글맵에서 보기</a>';
    if (dirUrl) h += '<a class="btn ghost" href="' + esc(dirUrl) + '" target="_blank" rel="noopener noreferrer">좌표 길찾기</a>';
    h += '<button type="button" class="btn span2" id="pToLedger">📒 이 장소로 가계부 지출 입력</button>';
    if (p.addr) h += '<button type="button" class="btn ghost sm span2" id="pCopyAddr">📋 주소 복사</button>';
    h += '</div></div>';
    return h;
  }

  function bindDetail(container, p, showBack) {
    var back = container.querySelector('#pBack');
    if (back) back.onclick = function () { mobileDetail = false; render(); };
    var toL = container.querySelector('#pToLedger');
    if (toL && p) {
      toL.onclick = function () {
        var ref = C.placeToLedgerRef(p);
        ref.type = p.type;
        Sh.openLedgerWithPlace(ref);
      };
    }
    var cp = container.querySelector('#pCopyAddr');
    if (cp && p && p.addr) {
      cp.onclick = function () {
        if (root.navigator.clipboard && root.navigator.clipboard.writeText) {
          root.navigator.clipboard.writeText(p.addr).then(function () { toast('주소를 복사했습니다'); }, function () { toast(p.addr); });
        } else {
          toast(p.addr);
        }
      };
    }
  }

  function regionsList() {
    var seen = {}, out = [];
    allPlaces.forEach(function (p) { if (p.region && !seen[p.region]) { seen[p.region] = 1; out.push(p.region); } });
    return out;
  }

  function render() {
    if (!loaded) return;
    var two = !!wideMq.matches;
    $('pCols').classList.toggle('two', two);
    var list = filteredList();
    renderHeader(list);

    if (!selectedId && list.length && two) selectedId = list[0].id;
    var sel = selectedId ? getById(selectedId) : null;

    if (!two && mobileDetail && sel) {
      $('pMain').innerHTML = detailHTML(sel, true);
      $('pSide').innerHTML = '';
      bindDetail($('pMain'), sel, true);
      return;
    }

    var regs = regionsList();
    var hasFilter = !!(st.q || st.intent || st.region || st.includeReserve || !st.includeBrief || st.verifiedOnly || st.sort !== 'default');
    var h = '<div class="card">'
      + '<div class="gps-bar"><span>' + (originCoord ? '📍 기준: ' + esc(originLabel || '현재 위치') : '📍 현재 위치 기준으로 가까운 장소를 찾을 수 있습니다') + '</span>'
      + '<button type="button" class="btn ghost sm" id="pGps">' + (originCoord ? '위치 갱신' : '내 위치') + '</button></div>'
      + '<div class="row"><input id="pQ" type="search" value="' + esc(st.q) + '" placeholder="가게 이름, 메뉴, 권역, ID (한글·일본어)">'
      + (st.q ? '<button type="button" class="btn ghost sm" id="pQClr">지우기</button>' : '') + '</div>'
      + '<div class="filter-lbl">지금 뭐 찾으세요?</div>'
      + '<div class="chips" id="pIntents">' + INTENTS.map(function (it) {
        return '<button type="button" class="chip intent' + (st.intent === it.id ? ' on' : '') + '" data-int="' + esc(it.id) + '">' + esc(it.label) + '</button>';
      }).join('') + '</div>'
      + '<div class="filter-grid"><select id="pReg"><option value="">전체 권역</option>' + regs.map(function (r) {
        return '<option value="' + esc(r) + '"' + (st.region === r ? ' selected' : '') + '>' + esc(r) + '</option>';
      }).join('') + '</select>'
      + '<select id="pSort"><option value="default"' + (st.sort === 'default' ? ' selected' : '') + '>추천순</option>'
      + '<option value="grade"' + (st.sort === 'grade' ? ' selected' : '') + '>등급순</option>'
      + '<option value="dist"' + (st.sort === 'dist' ? ' selected' : '') + '>가까운 거리순</option>'
      + '<option value="name"' + (st.sort === 'name' ? ' selected' : '') + '>이름순</option></select></div>'
      + '<div class="chips">'
      + '<button type="button" class="chip' + (st.includeBrief ? ' on' : '') + '" id="pTogBrief">간략 정보 포함</button>'
      + '<button type="button" class="chip' + (st.includeReserve ? ' on' : '') + '" id="pTogRes">예비 후보 포함</button>'
      + '<button type="button" class="chip' + (st.verifiedOnly ? ' on' : '') + '" id="pTogVer">검증 좌표만</button>'
      + (hasFilter ? '<button type="button" class="chip" id="pReset">초기화</button>' : '')
      + '</div></div>';

    var slice = list.slice(0, limit);
    h += '<div class="place-list">';
    if (!slice.length) {
      h += '<div class="card"><p class="hint">조건에 맞는 장소가 없습니다. 필터를 초기화해 보세요.</p></div>';
    } else {
      slice.forEach(function (p) {
        var dt = distText(p);
        h += '<div class="pcard' + (selectedId === p.id ? ' on' : '') + '" data-pid="' + esc(p.id) + '" role="button" tabindex="0">'
          + '<div class="pcard-top"><div><div class="pcard-name">' + esc(p.ko || p.local || p.name) + '</div>'
          + (p.local && p.ko ? '<div class="pcard-local">' + esc(p.local) + '</div>' : '') + '</div>'
          + (dt ? '<span class="pcard-dist">' + esc(dt) + '</span>' : '') + '</div>'
          + (p.feat ? '<div class="pcard-feat">' + esc(p.feat) + '</div>' : '')
          + '<div class="pcard-meta">' + gradeBadge(p.grade) + statusBadge(p) + '<span class="badge gray">' + esc(p.region) + '</span><span class="badge gray">' + esc(p.type) + '</span></div>'
          + '</div>';
      });
    }
    h += '</div>';
    if (list.length > limit) {
      h += '<button type="button" class="btn ghost block" id="pMore" style="margin-top:.8rem">더 보기 (' + (list.length - limit) + '곳 남음)</button>';
    }

    $('pMain').innerHTML = h;

    if (two) {
      $('pSide').innerHTML = detailHTML(sel, false);
      bindDetail($('pSide'), sel, false);
    } else {
      $('pSide').innerHTML = '';
    }

    bindMain(two);
  }

  function bindMain(two) {
    var qEl = $('pQ'), t;
    if (qEl) {
      qEl.oninput = function () {
        var v = this.value;
        clearTimeout(t);
        t = setTimeout(function () { st.q = v; limit = 40; render(); }, 150);
      };
    }
    var qClr = $('pQClr');
    if (qClr) qClr.onclick = function () { st.q = ''; limit = 40; render(); };

    d.querySelectorAll('#pIntents [data-int]').forEach(function (b) {
      b.onclick = function () { st.intent = b.dataset.int; limit = 40; render(); };
    });
    var reg = $('pReg'); if (reg) reg.onchange = function () { st.region = this.value; limit = 40; render(); };
    var srt = $('pSort'); if (srt) srt.onchange = function () {
      st.sort = this.value;
      if (st.sort === 'dist' && !originCoord) requestGps();
      else render();
    };
    var tb = $('pTogBrief'); if (tb) tb.onclick = function () { st.includeBrief = !st.includeBrief; limit = 40; render(); };
    var tr = $('pTogRes'); if (tr) tr.onclick = function () { st.includeReserve = !st.includeReserve; limit = 40; render(); };
    var tv = $('pTogVer'); if (tv) tv.onclick = function () { st.verifiedOnly = !st.verifiedOnly; limit = 40; render(); };
    var rs = $('pReset'); if (rs) rs.onclick = function () {
      st = { q: '', intent: '', region: '', sort: 'default', includeReserve: false, includeBrief: true, verifiedOnly: false };
      limit = 40; render();
    };
    var gps = $('pGps'); if (gps) gps.onclick = requestGps;
    var more = $('pMore'); if (more) more.onclick = function () { limit += 40; render(); };

    d.querySelectorAll('#pMain .pcard[data-pid]').forEach(function (el) {
      function open() {
        selectedId = el.dataset.pid;
        if (!two) mobileDetail = true;
        render();
        if (!two && root.scrollTo) root.scrollTo(0, 0);
      }
      el.onclick = open;
      el.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    });
  }

  function requestGps() {
    if (!root.navigator.geolocation) { toast('이 브라우저는 위치 기능을 지원하지 않습니다'); return; }
    toast('현재 위치를 확인하는 중…');
    root.navigator.geolocation.getCurrentPosition(function (pos) {
      originCoord = [pos.coords.latitude, pos.coords.longitude];
      originLabel = '내 현재 위치';
      st.sort = 'dist';
      toast('현재 위치 기준으로 정렬했습니다');
      render();
    }, function () {
      toast('위치 권한이 없거나 위치를 가져오지 못했습니다');
    }, { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 });
  }

  function openDetail(id) {
    Sh.switchModule('places');
    ensureLoaded().then(function () {
      selectedId = id;
      mobileDetail = !wideMq.matches;
      render();
    });
  }

  function ensureLoaded() {
    if (loaded) return Promise.resolve();
    $('pMain').innerHTML = '<div class="card"><p class="hint">장소 345곳을 불러오는 중…</p></div>';
    return Sh.loadPlaces('data/places.json').then(function (arr) {
      allPlaces = Array.isArray(arr) ? arr : [];
      loaded = true;
    });
  }

  function onShow() {
    ensureLoaded().then(function () { render(); });
  }

  if (wideMq.addEventListener) wideMq.addEventListener('change', function () {
    if (Sh.activeModule && Sh.activeModule() === 'places') render();
  });

  Sh.registerModule('places', { onShow: onShow, renderHeader: function () { renderHeader(); } });
  root.Places = { getById: getById, openDetail: openDetail };
})(this);
