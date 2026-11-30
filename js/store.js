/* 저장소: IndexedDB 우선, 안 되면 localStorage, 그것도 안 되면 메모리. 모든 모듈이 공유 */
(function (root) {
  'use strict';
  var DB_NAME = 'travel-app', STORE = 'kv', dbp = null, mode = 'memory', mem = {};

  function openDB() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!root.indexedDB) { rej(new Error('no-idb')); return; }
      var rq;
      try { rq = root.indexedDB.open(DB_NAME, 1); } catch (e) { rej(e); return; }
      rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
    return dbp;
  }
  function idb(method, key, val) {
    return openDB().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, method === 'get' ? 'readonly' : 'readwrite');
        var st = tx.objectStore(STORE);
        var rq = method === 'get' ? st.get(key) : st.put(val, key);
        rq.onsuccess = function () { if (method === 'get') res(rq.result); };
        tx.oncomplete = function () { if (method !== 'get') res(true); };
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  function lsGet(key) { var r = root.localStorage.getItem('ta.' + key); return r == null ? undefined : JSON.parse(r); }
  function lsSet(key, val) { root.localStorage.setItem('ta.' + key, JSON.stringify(val)); }

  var Store = {
    init: function () {
      return openDB().then(function () { mode = 'indexeddb'; }, function () {
        try { root.localStorage.setItem('ta.__t', '1'); root.localStorage.removeItem('ta.__t'); mode = 'localstorage'; }
        catch (e) { mode = 'memory'; }
      }).then(function () { return mode; });
    },
    mode: function () { return mode; },
    get: function (key) {
      if (mode === 'indexeddb') return idb('get', key);
      if (mode === 'localstorage') { try { return Promise.resolve(lsGet(key)); } catch (e) { return Promise.resolve(undefined); } }
      return Promise.resolve(mem[key] === undefined ? undefined : JSON.parse(mem[key]));
    },
    set: function (key, val) {
      var copy = JSON.parse(JSON.stringify(val));
      if (mode === 'indexeddb') return idb('put', key, copy);
      if (mode === 'localstorage') { try { lsSet(key, copy); return Promise.resolve(true); } catch (e) { return Promise.reject(e); } }
      mem[key] = JSON.stringify(copy); return Promise.resolve(true);
    },
    /* 브라우저에 "지우지 말아 달라"고 요청. 결과는 true/false/null(미지원) */
    persist: function () {
      var s = root.navigator && root.navigator.storage;
      if (!s || !s.persist) return Promise.resolve(null);
      return s.persisted().then(function (p) { return p ? true : s.persist(); }).catch(function () { return null; });
    },
    persisted: function () {
      var s = root.navigator && root.navigator.storage;
      if (!s || !s.persisted) return Promise.resolve(null);
      return s.persisted().catch(function () { return null; });
    }
  };
  root.Store = Store;
})(this);
