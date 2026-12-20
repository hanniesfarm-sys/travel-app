/* 순수 계산 로직: 화면·저장소와 무관. 브라우저(window.Core)와 Node 테스트 모두에서 사용 */
(function (root) {
  'use strict';

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function toHalfWidth(s) {
    return String(s == null ? '' : s).replace(/[０-９]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
    });
  }

  /* 금액 계산식: 1200+850×2 → 2900. 숫자·사칙연산·괄호 외 입력은 NaN */
  function evalExpr(src) {
    if (src == null) return NaN;
    var s = toHalfWidth(src)
      .replace(/[,\s]/g, '')
      .replace(/[×xX＊*]/g, '*').replace(/[÷／]/g, '/')
      .replace(/[－−]/g, '-').replace(/＋/g, '+')
      .replace(/（/g, '(').replace(/）/g, ')');
    if (!s || !/^[0-9+\-*/().]+$/.test(s)) return NaN;
    var i = 0;
    function num() { var st = i; while (i < s.length && /[0-9.]/.test(s[i])) i++; if (st === i) return NaN; return parseFloat(s.slice(st, i)); }
    function factor() {
      if (s[i] === '-') { i++; return -factor(); }
      if (s[i] === '+') { i++; return factor(); }
      if (s[i] === '(') { i++; var v = expr(); if (s[i] !== ')') return NaN; i++; return v; }
      return num();
    }
    function term() { var v = factor(); while (s[i] === '*' || s[i] === '/') { var op = s[i++]; var r = factor(); v = op === '*' ? v * r : v / r; } return v; }
    function expr() { var v = term(); while (s[i] === '+' || s[i] === '-') { var op = s[i++]; var r = term(); v = op === '+' ? v + r : v - r; } return v; }
    var v = expr();
    if (i !== s.length || !isFinite(v)) return NaN;
    return v;
  }

  function normText(t) {
    return toHalfWidth(t).replace(/[，､]/g, ',').replace(/[．]/g, '.').replace(/[￥]/g, '¥')
      .replace(/(\d),[ \t]+(\d{3})(?!\d)/g, '$1,$2');
  }

  function findDate(text) {
    var t = normText(text), m, y, mo, d;
    function ok(y, mo, d) { return y >= 2015 && y <= 2099 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31; }
    m = t.match(/(20\d{2})\s*[\/.\-年]\s*(\d{1,2})\s*[\/.\-月]\s*(\d{1,2})/);
    if (m && ok(+m[1], +m[2], +m[3])) return m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]);
    /* OCR이 年·月·日을 'A'·공백 등으로 잘못 읽은 경우(예: "2026 11A30A 15:26"): 같은 줄 안에서 연·월·일 사이 1~3자 비숫자 허용.
       단, 같은 줄에 시각(HH:MM)이 함께 있을 때만 인정해 전화·등록번호 오인을 막는다 */
    var lines = t.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      m = lines[i].match(/(?:^|\D)(20\d{2})[^\d\n]{1,3}(\d{1,2})[^\d\n]{1,3}(\d{1,2})(?!\d)/);
      if (m && /\d{1,2}\s*[:時]\s*\d{2}/.test(lines[i].slice(m.index + m[0].length)) && ok(+m[1], +m[2], +m[3])) return m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]);
    }
    return null;
  }

  function findTime(text) {
    var m = normText(text).match(/(?:^|[^\d])([01]?\d|2[0-3])\s*[:時]\s*([0-5]\d)/);
    return m ? pad2(+m[1]) + ':' + m[2] : null;
  }

  /* 영수증 OCR 원문 → 합계 후보. 합계/TOTAL 줄 우선, 소계·받은돈·거스름·세금 줄은 감점 */
  function parseReceipt(raw, o) {
    o = o || {};
    var dec = o.decimals || 0;
    var text = normText(raw);
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var KEY = /(合\s*計|総\s*計|合\s*计|總\s*計|总\s*计|お?\s*会\s*計|ご?\s*請\s*求|税\s*込|TOTAL|AMOUNT\s*DUE|BALANCE\s*DUE|金\s*額|お?\s*支\s*払|決\s*済|합\s*계|총\s*액|결제\s*금액|청구\s*금액)/i;
    /* 금액이 아닌 번호·코드가 적힌 줄(카드 매출표의 단말/승인/전표번호 등) */
    var IDL = /(番\s*号|番\s*号|会\s*員|端\s*末|TERM|MERCHANT|ACCT|APP\s*CODE|TRAN\s*N|承\s*認|処\s*理|伝\s*票|有\s*効\s*期\s*限|区\s*分|\bARC\b|\bATC\b|\bAID\b|電\s*話|\bTEL\b)/i;
    var BAD = /(小\s*計|小\s*计|SUB\s*-?\s*TOTAL|預\s*り|預\s*かり|お?\s*釣|つり|CHANGE|TENDER|CASH|現\s*金|소\s*계|받은\s*금액|거스름|ポイント|POINT|消費税|内\s*税|税\s*額|\bTAX\b|\bVAT\b)/i;
    var DATEL = /(20\d{2})\s*[\/.\-年]\s*\d{1,2}\s*[\/.\-月]/;
    var NUM = /(¥|\$|€|£|₩|\\|Y(?=\s?\d))?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(円|원|yen|JPY|KRW)?/gi;
    function nums(line) {
      var out = [], m; NUM.lastIndex = 0;
      while ((m = NUM.exec(line))) {
        var prev = line[m.index - 1] || '', next = line[m.index + m[0].length] || '';
        var hasSym = !!(m[1] || m[4]);
        if (/[\d\/\-:.]/.test(prev) && !hasSym) continue;
        if (/[\/:\-]/.test(next)) continue;
        if (/[*＊]/.test(prev) || /[*＊]/.test(next)) continue;
        var digits = m[2].replace(/,/g, '');
        if (digits.length >= 7 && !hasSym) continue;
        if (digits.length >= 6 && m[2].indexOf(',') < 0 && !hasSym) continue;
        var v = parseInt(digits, 10);
        if (dec > 0 && m[3]) v = parseFloat(digits + '.' + m[3]);
        if (!(v > 0)) continue;
        out.push({ value: v, sym: hasSym });
      }
      return out;
    }
    var cands = [];
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li];
      if (DATEL.test(line)) continue;
      var ns = nums(line), isBad = BAD.test(line) || IDL.test(line), isKey = KEY.test(line) && !isBad;
      if (isKey && !ns.length && li + 1 < lines.length) { ns = nums(lines[li + 1]); ns.forEach(function (n) { n.next = true; }); }
      if (!ns.length) continue;
      if (isKey) ns.forEach(function (n, k) { cands.push({ value: n.value, score: (k === 0 ? 10 : 1) + (n.sym ? 2 : 0) + (n.next ? -1 : 0) }); });
      else if (isBad) ns.forEach(function (n) { cands.push({ value: n.value, score: -5 }); });
      else ns.forEach(function (n) { cands.push({ value: n.value, score: n.sym ? 3 : 0 }); });
    }
    cands.sort(function (a, b) { return b.score - a.score || b.value - a.value; });
    var seen = {}, uniq = [];
    cands.forEach(function (c) { if (!seen[c.value]) { seen[c.value] = 1; uniq.push(c); } });
    var merchant = '';
    for (var k = 0; k < lines.length; k++) {
      var L = lines[k];
      if (L.length >= 3 && /[A-Za-z぀-ヿ㐀-鿿가-힣]/.test(L) && !KEY.test(L) && !DATEL.test(L)) { merchant = L.slice(0, 40); break; }
    }
    return { candidates: uniq.slice(0, 6), best: uniq.length ? uniq[0].value : null, confident: uniq.length > 0 && uniq[0].score >= 3, date: findDate(text), time: findTime(text), merchant: merchant };
  }

  /* ===== 영수증 사진 전처리 (순수 함수: 흑백 픽셀 배열 기준) ===== */
  /* Otsu 임계값: 밝은 종이와 어두운 배경(나무 탁자 등)을 가르는 값 */
  function otsuThreshold(gray) {
    var hist = new Array(256).fill(0), i, n = gray.length;
    for (i = 0; i < n; i++) hist[gray[i]]++;
    var sum = 0; for (i = 0; i < 256; i++) sum += i * hist[i];
    var sumB = 0, wB = 0, best = -1, th = 128;
    for (var t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue;
      var wF = n - wB; if (!wF) break;
      sumB += t * hist[t];
      var mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > best) { best = v; th = t; }
    }
    return th;
  }
  /* 종이 영역: 밝은 픽셀이 25% 넘는 행·열의 바깥 범위. 너무 작거나(8% 미만) 사진 전체(92% 이상)면 null → 자르지 않음 */
  function paperBox(gray, w, h) {
    var th = otsuThreshold(gray), colN = new Array(w).fill(0), rowN = new Array(h).fill(0), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (gray[y * w + x] > th) { colN[x]++; rowN[y]++; }
    var x0 = -1, x1 = -1, y0 = -1, y1 = -1;
    for (x = 0; x < w; x++) if (colN[x] / h > 0.25) { if (x0 < 0) x0 = x; x1 = x; }
    for (y = 0; y < h; y++) if (rowN[y] / w > 0.25) { if (y0 < 0) y0 = y; y1 = y; }
    if (x0 < 0 || y0 < 0) return null;
    var pad = Math.round(0.02 * Math.max(x1 - x0, y1 - y0));
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    var frac = ((x1 - x0 + 1) * (y1 - y0 + 1)) / (w * h);
    if (frac < 0.08 || frac > 0.92) return null;
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  /* 가이드북 핀 이름 → 한국어/현지 이름. "[A] 돈카츠 야스시로 (康四郎) (とんかつ 康四郎)" */
  var HANGUL = /[가-힣]/;
  function splitPlaceName(raw) {
    var n = String(raw || '').replace(/^\s*\[[^\]]*\]\s*/, '').trim();
    var parens = [], m, re = /\(([^()]*)\)/g;
    while ((m = re.exec(n))) parens.push(m[1].trim());
    var base = n.replace(/\s*\([^()]*\)/g, '').trim();
    if (HANGUL.test(base)) return { ko: base, local: parens.length ? parens[parens.length - 1] : '' };
    return { ko: '', local: n };
  }

  /* 구글맵 등 다른 앱의 "공유" 내용 → 장소 정보. 형식이 앱마다 달라 추정값이며 화면에서 확인받는다 */
  var URL_RE = /https?:\/\/[^\s]+/g;
  function parseShare(title, text, url) {
    var all = [title, text, url].filter(function (x) { return x && String(x).trim(); }).join('\n');
    var urls = all.match(URL_RE) || [];
    var mapUrl = '';
    urls.forEach(function (u) { if (!mapUrl && /(maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]+\/maps|maps\.google\.)/i.test(u)) mapUrl = u; });
    if (!mapUrl && urls.length) mapUrl = urls[0];
    var lines = all.replace(URL_RE, '\n').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var seen = {}; lines = lines.filter(function (l) { if (seen[l]) return false; seen[l] = 1; return true; });
    var ADDR = /(〒|\d+\s*-\s*\d+|丁目|番地|[市区町村]|번지|[시구동로길]\s*\d|\d+\s*[A-Za-z]*\s+(St|Street|Ave|Road|Rd)\b|Japan|日本|Osaka|Kyoto|Tokyo)/i;
    var STRONG = /(〒|丁目|番地|\d+\s*[-−]\s*\d+|번지)/;
    var name = '', address = '', i;
    for (i = 0; i < lines.length; i++) if (!STRONG.test(lines[i])) { name = lines[i]; break; }
    for (i = 0; i < lines.length; i++) if (lines[i] !== name && (STRONG.test(lines[i]) || ADDR.test(lines[i]))) { address = lines[i]; break; }
    var sp = splitPlaceName(name);
    return { name: name.slice(0, 80), ko: sp.ko, local: sp.ko ? sp.local : (HANGUL.test(name) ? '' : name.slice(0, 80)), address: address.slice(0, 120), url: mapUrl };
  }

  /* 일차 계산: 새벽 cutoff 시 이전은 전날로 본다 */
  function ymdToUTC(ymd) { var p = String(ymd).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function utcToYmd(t) { var d = new Date(t); return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()); }
  function effectiveDate(date, time, cutoffHour) {
    if (!date) return date;
    var h = time ? parseInt(String(time).split(':')[0], 10) : 12;
    if (cutoffHour > 0 && h < cutoffHour) return utcToYmd(ymdToUTC(date) - 86400000);
    return date;
  }
  function dayNumber(effDate, startDate) {
    if (!effDate || !startDate) return null;
    return Math.round((ymdToUTC(effDate) - ymdToUTC(startDate)) / 86400000) + 1;
  }

  /* 집계: keyFns = {이름: 지출→키}. rateOf(지출) = 기준통화 환율 또는 null */
  function aggregate(exps, rateOf, keyFns) {
    var out = { total: 0, missing: 0, byCur: {}, groups: {} };
    Object.keys(keyFns || {}).forEach(function (k) { out.groups[k] = {}; });
    exps.forEach(function (e) {
      var cc = out.byCur[e.cur] = out.byCur[e.cur] || { orig: 0, home: 0, n: 0 };
      cc.orig += e.amount; cc.n++;
      var r = rateOf(e);
      if (r == null) { out.missing++; return; }
      var h = e.amount * r;
      out.total += h; cc.home += h;
      Object.keys(keyFns || {}).forEach(function (k) {
        var key = keyFns[k](e); var g = out.groups[k];
        g[key] = (g[key] || 0) + h;
      });
    });
    return out;
  }

  function csvCell(v) { var s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function toCSV(rows) { return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'); }

  /* 영수증 원문에서 전화번호 추출 (일본 0X-XXXX-XXXX, 한국 0XX-XXX(X)-XXXX, 국제 +81 등) */
  function findPhone(text) {
    var t = normText(text).replace(/[‐‑–—−ー－]/g, '-');
    var lines = t.split(/\r?\n/);
    var RE = /(\+?\d{1,3}[\s-]?)?\(?0\d{1,4}\)?[\s-]?\d{1,4}[\s-]\d{3,4}/;
    var i, m;
    for (i = 0; i < lines.length; i++) {
      if (!/(TEL|Tel|tel|電話|☎|℡|전화)/.test(lines[i])) continue;
      m = lines[i].match(RE); if (m) return m[0].replace(/\s+/g, '').replace(/[()]/g, '');
    }
    for (i = 0; i < lines.length; i++) {
      if (/(20\d{2}\s*[\/.\-年])|カード|CARD|承認|No\.|伝票|\d{4}-\d{4}-\d{4}/i.test(lines[i])) continue;
      m = lines[i].match(/(?:^|[^\d])(0\d{1,4}-\d{1,4}-\d{3,4})(?!\d)/); if (m) return m[1];
    }
    return '';
  }

  /* AI가 돌려준 영수증 JSON을 앱 형식으로 정리. 모르면 빈값 */
  function normalizeAiReceipt(o, decimals) {
    o = o || {};
    function str(v, n) { return typeof v === 'string' ? v.trim().slice(0, n || 120) : ''; }
    var total = typeof o.total === 'number' ? o.total : evalExpr(String(o.total == null ? '' : o.total).replace(/[^\d.,]/g, ''));
    if (!(total > 0)) total = null; else { var p = Math.pow(10, decimals || 0); total = Math.round(total * p) / p; }
    var date = str(o.date, 10); if (!/^20\d{2}-\d{2}-\d{2}$/.test(date)) date = '';
    var time = str(o.time, 5); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) time = '';
    var cur = str(o.currency, 8).toUpperCase(); cur = { YEN: 'JPY', '円': 'JPY', '¥': 'JPY', WON: 'KRW', '원': 'KRW', '₩': 'KRW' }[cur] || cur; if (!/^[A-Z]{3}$/.test(cur)) cur = '';
    var phone = str(o.phone, 20).replace(/[^\d+\-]/g, '');
    var local = str(o.store_name, 60), branch = str(o.branch, 40);
    if (branch && local.indexOf(branch) < 0) local = (local + ' ' + branch).trim();
    var ko = str(o.store_name_ko, 60);
    if (ko && ko === local) ko = '';
    return { total: total, date: date, time: time, currency: cur, phone: phone, local: local, ko: ko, addr: str(o.address, 120) };
  }

  /* 구글맵 검색 주소: 전화번호가 있으면 전화번호, 아니면 이름+주소 */
  function mapsSearchUrl(p, byPhone) {
    p = p || {};
    var q = byPhone && p.phone ? p.phone : [p.local || p.ko || p.name || '', p.addr || ''].join(' ').trim();
    return q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '';
  }

  /* v2.5.0: 장소 검색·정렬·거리·가계부 연결 순수 함수 */
  function normalizeQuery(s) {
    return String(s == null ? '' : s)
      .replace(/\u3000/g, ' ')
      .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function gradeRank(g) {
    var m = { 'A+': 5, 'A': 4, 'B+': 3, 'B': 2, 'C': 1, 'U': 0 };
    return Object.prototype.hasOwnProperty.call(m, g) ? m[g] : -1;
  }

  function filterPlaces(places, opts) {
    opts = opts || {};
    var incRes = !!opts.includeReserve;
    var incBrf = opts.includeBrief !== false;
    var verOnly = !!opts.verifiedOnly;
    var reg = opts.region || '';
    var typ = opts.type || '';
    var grd = opts.grade || '';
    var q = normalizeQuery(opts.q || '');
    var toks = q ? q.split(' ') : [];

    return (places || []).filter(function (p) {
      if (!p) return false;
      if (p.status === 'reserve' && !incRes) return false;
      if (p.status === 'brief' && !incBrf) return false;
      if (verOnly && p.coordQuality !== 'verified') return false;
      if (reg && p.region !== reg) return false;
      if (typ) {
        if (Array.isArray(typ)) { if (typ.indexOf(p.type) < 0) return false; }
        else if (p.type !== typ) return false;
      }
      if (grd) {
        if (grd === 'A_UP') { if (p.grade !== 'A+' && p.grade !== 'A') return false; }
        else if (grd === 'B_GROUP') { if (p.grade !== 'B+' && p.grade !== 'B') return false; }
        else if (grd === 'C_GROUP') { if (p.grade !== 'C' && p.grade !== 'U') return false; }
        else if (p.grade !== grd) return false;
      }
      if (toks.length) {
        var hay = normalizeQuery([p.id, p.name, p.ko, p.local, p.region, p.type, p.subtype, p.feat, p.addr, p.menu, p.tip].join(' '));
        for (var i = 0; i < toks.length; i++) {
          if (hay.indexOf(toks[i]) < 0) return false;
        }
      }
      return true;
    });
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    var nums = [lat1, lon1, lat2, lon2];
    for (var i = 0; i < 4; i++) {
      if (typeof nums[i] !== 'number' || !isFinite(nums[i])) return null;
    }
    if (lat1 < -90 || lat1 > 90 || lat2 < -90 || lat2 > 90 || lon1 < -180 || lon1 > 180 || lon2 < -180 || lon2 > 180) return null;
    var rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad;
    var dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var d = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(d * 100) / 100;
  }

  function sortPlaces(places, sortBy, originCoord) {
    var arr = (places || []).slice();
    var stRank = { active: 0, brief: 1, reserve: 2 };
    function st(p) { return Object.prototype.hasOwnProperty.call(stRank, p.status) ? stRank[p.status] : 9; }
    function nm(p) { return p.ko || p.local || p.name || ''; }
    function cq(p) { return p.coordQuality === 'verified' ? 0 : p.coordQuality === 'approx' ? 1 : 2; }
    var hasOrigin = Array.isArray(originCoord) && originCoord.length === 2 && typeof originCoord[0] === 'number' && typeof originCoord[1] === 'number' && isFinite(originCoord[0]) && isFinite(originCoord[1]);
    var mode = (sortBy === 'dist' && !hasOrigin) ? 'default' : (sortBy || 'default');

    arr.sort(function (a, b) {
      if (mode === 'name') return nm(a).localeCompare(nm(b));
      if (mode === 'grade') return (gradeRank(b.grade) - gradeRank(a.grade)) || (st(a) - st(b)) || nm(a).localeCompare(nm(b));
      if (mode === 'dist') {
        var cqa = cq(a), cqb = cq(b);
        if (cqa !== cqb) return cqa - cqb;
        if (cqa < 2 && Array.isArray(a.coord) && Array.isArray(b.coord)) {
          var da = haversineKm(originCoord[0], originCoord[1], a.coord[0], a.coord[1]);
          var db = haversineKm(originCoord[0], originCoord[1], b.coord[0], b.coord[1]);
          if (da != null && db != null && da !== db) return da - db;
        }
        return (gradeRank(b.grade) - gradeRank(a.grade)) || nm(a).localeCompare(nm(b));
      }
      return (st(a) - st(b)) || (gradeRank(b.grade) - gradeRank(a.grade)) || nm(a).localeCompare(nm(b));
    });
    return arr;
  }

  function placeMapUrl(place) {
    if (!place || place.coordQuality !== 'verified' || !Array.isArray(place.coord) || place.coord.length !== 2) return '';
    var lat = place.coord[0], lon = place.coord[1];
    if (typeof lat !== 'number' || typeof lon !== 'number' || !isFinite(lat) || !isFinite(lon)) return '';
    return 'https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lon;
  }

  function placeToLedgerRef(place) {
    place = place || {};
    return {
      src: 'guide',
      gid: place.id || '',
      ko: place.ko || '',
      local: place.local || '',
      addr: place.addr || '',
      url: place.gmap || ''
    };
  }

  var Core = {
    findPhone: findPhone, normalizeAiReceipt: normalizeAiReceipt, mapsSearchUrl: mapsSearchUrl,
    pad2: pad2, evalExpr: evalExpr, normText: normText, findDate: findDate, findTime: findTime,
    parseReceipt: parseReceipt, otsuThreshold: otsuThreshold, paperBox: paperBox, splitPlaceName: splitPlaceName, parseShare: parseShare,
    effectiveDate: effectiveDate, dayNumber: dayNumber, aggregate: aggregate, toCSV: toCSV,
    normalizeQuery: normalizeQuery, gradeRank: gradeRank, filterPlaces: filterPlaces,
    haversineKm: haversineKm, sortPlaces: sortPlaces, placeMapUrl: placeMapUrl, placeToLedgerRef: placeToLedgerRef
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  else root.Core = Core;
})(this);
