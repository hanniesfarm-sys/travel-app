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
    return toHalfWidth(t).replace(/[，､]/g, ',').replace(/[．]/g, '.').replace(/[￥]/g, '¥');
  }

  function findDate(text) {
    var m = normText(text).match(/(20\d{2})\s*[\/.\-年]\s*(\d{1,2})\s*[\/.\-月]\s*(\d{1,2})/);
    if (m) {
      var y = +m[1], mo = +m[2], d = +m[3];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return y + '-' + pad2(mo) + '-' + pad2(d);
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
    var KEY = /(合\s*計|総\s*計|合\s*计|總\s*計|总\s*计|お?\s*会\s*計|ご?\s*請\s*求|税\s*込|TOTAL|AMOUNT\s*DUE|BALANCE\s*DUE|합\s*계|총\s*액|결제\s*금액|청구\s*금액)/i;
    var BAD = /(小\s*計|小\s*计|SUB\s*-?\s*TOTAL|預\s*り|預\s*かり|お?\s*釣|つり|CHANGE|TENDER|CASH|現\s*金|소\s*계|받은\s*금액|거스름|ポイント|POINT|消費税|内\s*税|税\s*額|\bTAX\b|\bVAT\b)/i;
    var DATEL = /(20\d{2})\s*[\/.\-年]\s*\d{1,2}\s*[\/.\-月]/;
    var NUM = /(¥|\$|€|£|₩)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(円|원|yen|JPY|KRW)?/gi;
    function nums(line) {
      var out = [], m; NUM.lastIndex = 0;
      while ((m = NUM.exec(line))) {
        var prev = line[m.index - 1] || '', next = line[m.index + m[0].length] || '';
        var hasSym = !!(m[1] || m[4]);
        if (/[\d\/\-:.]/.test(prev) && !hasSym) continue;
        if (/[\/:\-]/.test(next)) continue;
        var digits = m[2].replace(/,/g, '');
        if (digits.length >= 7 && !hasSym) continue;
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
      var ns = nums(line), isKey = KEY.test(line), isBad = BAD.test(line);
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
    return { candidates: uniq.slice(0, 6), best: uniq.length ? uniq[0].value : null, date: findDate(text), time: findTime(text), merchant: merchant };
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

  var Core = {
    pad2: pad2, evalExpr: evalExpr, normText: normText, findDate: findDate, findTime: findTime,
    parseReceipt: parseReceipt, splitPlaceName: splitPlaceName, parseShare: parseShare,
    effectiveDate: effectiveDate, dayNumber: dayNumber, aggregate: aggregate, toCSV: toCSV
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  else root.Core = Core;
})(this);
