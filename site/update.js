// 新しい版が出ていれば読み込み直す(#59、#74)。
// ホーム画面のアプリは裏で一時停止しているだけのことがあり、手前に戻っても古い JS のまま動き続ける。
// しばらく裏にあったときだけ、サーバーの index.html の版(?v= のコミットの ID)を今の版と比べる。
// ブラウザでは globalThis.Update として使う。
(function (root) {
  'use strict';

  const CHECK_AFTER_MS = 5 * 60 * 1000;
  // 配信で ?v=__BUILD__ がコミットの ID に置き換わる(pages.yml)。手元で開いたときは __BUILD__ のまま。
  const UNBUILT = '__BUILD__';
  const BUILD_ID = /app\.js\?v=([^"'&]+)/;

  // HTML(または app.js の URL)から版の ID を取り出す。配信されていない版や見つからないときは null。
  function parseBuild(text) {
    const id = (String(text || '').match(BUILD_ID) || [])[1];
    return id && id !== UNBUILT ? id : null;
  }

  // 今動いている版の ID。読み込んだ app.js の URL から読む。
  const currentBuild = (doc) => parseBuild(doc.querySelector('script[src*="app.js?v="]')?.getAttribute('src'));

  // 読み込み直すときは true を返す。オフラインなどで確かめられなければ、今の版のまま使い続ける。
  async function reloadIfUpdated({ current, fetch, url, reload, logError = () => {} }) {
    if (!current) return false;
    try {
      // GitHub Pages は index.html を10分キャッシュするので、ブラウザのキャッシュは使わない。
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return false;
      const latest = parseBuild(await res.text());
      if (!latest || latest === current) return false;
      reload();
      return true;
    } catch (err) {
      logError(err);
      return false;
    }
  }

  // The view of the map across the automatic reload (#174). Without a place in the URL, the zoom is not in
  // the URL either, so the page would open again at the default zoom. Kept in sessionStorage, for that tab only.
  const VIEW_KEY = 'finestella:view';
  // The opened place is the same as the remembered one when it is within this (about 1 m).
  const SAME_PLACE = 1e-5;

  // place: the selected place ({ lat, lon }). center: the center of the map ({ lat, lng }). zoom: the map's zoom.
  function saveView(storage, place, center, zoom) {
    if (!storage || !place) return;
    try {
      storage.setItem(VIEW_KEY, JSON.stringify({ lat: place.lat, lon: place.lon, center: [center.lat, center.lng], zoom }));
    } catch {
      // Without storage the page opens at the place, as before.
    }
  }

  // The remembered view, used once: it is removed even when it is not used. Only for the same place, so
  // a place opened another way (e.g. a URL edited before the reload) is not shown somewhere else.
  // Returns { center: [lat, lon], zoom }, or null.
  function takeView(storage, place) {
    if (!storage) return null;
    let view;
    try {
      view = JSON.parse(storage.getItem(VIEW_KEY));
      storage.removeItem(VIEW_KEY);
    } catch {
      return null;
    }
    const numbers = view && [view.lat, view.lon, view.zoom, ...(Array.isArray(view.center) ? view.center : [])];
    if (!place || !numbers || numbers.length !== 5 || !numbers.every(Number.isFinite)) return null;
    if (Math.abs(view.lat - place.lat) > SAME_PLACE || Math.abs(view.lon - place.lon) > SAME_PLACE) return null;
    return { center: view.center, zoom: view.zoom };
  }

  root.Update = { CHECK_AFTER_MS, parseBuild, currentBuild, reloadIfUpdated, saveView, takeView };
})(globalThis);
