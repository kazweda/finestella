const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../site/i18n.js');
const I = globalThis.I18n;

const root = path.join(__dirname, '../site');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// 画面のスクリプトのうち、t('…') で文言を使うもの。
const scripts = ['app.js', 'render.js', 'search-box.js'].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
const LANGS = Object.keys(I.MESSAGES);

// index.html の data-i18n などに書いたキーと、要素の中身(スクリプトが動く前の表示)。
const textRefs = [...html.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)].map((m) => ({ key: m[1], text: m[2] }));
const htmlRefs = [...html.matchAll(/<(\w+)[^>]*data-i18n-html="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => ({ key: m[2], text: m[3] }));
const attrRefs = [...html.matchAll(/<[^>]*data-i18n-attr="([^"]+)"[^>]*>/g)].flatMap((m) => m[1].split(';').map((pair) => {
  const [attr, key] = pair.split(':').map((s) => s.trim());
  const value = (m[0].match(new RegExp(`\\s${attr}="([^"]*)"`)) || [])[1];
  return { key, text: value };
}));

test('index.html と画面のスクリプトが使う文言は、すべての言語にある', () => {
  const keys = new Set([
    ...[...textRefs, ...htmlRefs, ...attrRefs].map((r) => r.key),
    ...[...scripts.matchAll(/\bt\('(\w+)'/g)].map((m) => m[1]),
  ]);
  assert.ok(keys.size >= 40);
  for (const lang of LANGS) {
    for (const key of keys) assert.ok(key in I.MESSAGES[lang], `${lang} に ${key} がない`);
  }
});

test('index.html の日本語は i18n.js の日本語と同じ(スクリプトが動く前の表示とずれない)', () => {
  const { t } = I.create('ja');
  assert.ok(textRefs.length >= 10 && htmlRefs.length >= 3 && attrRefs.length >= 4);
  for (const { key, text } of [...textRefs, ...htmlRefs, ...attrRefs]) {
    assert.equal(text.trim(), t(key), `${key} が index.html とずれている`);
  }
});

test('日本語の日付・座標・方角の書き方', () => {
  const ja = I.create('ja');
  assert.equal(ja.formatTime('2026-11-20T21:00'), '11/20(金) 21:00');
  assert.equal(ja.formatTime('2026-11-20T21:00', false), '21:00');
  assert.equal(ja.coordName(35.953, 138.473), '北緯 35.95°, 東経 138.47°');
  assert.equal(ja.coordName(-33.87, -70.66), '南緯 33.87°, 西経 70.66°');
  assert.equal(ja.compass(12), '西');
  assert.equal(ja.t('cloudFlow', '中層', '西', '東', 45), '中層の雲が中心で、西から東へ約45 m/sで流れる見込みです。');
});

test('ない文言を使うとすぐ気づけるよう、エラーにする', () => {
  assert.throws(() => I.create('ja').t('noSuchKey'), /noSuchKey/);
});

test('どの言語も、日本語と同じ文言をそろえている', () => {
  const ja = Object.keys(I.MESSAGES.ja).sort();
  for (const lang of LANGS) assert.deepEqual(Object.keys(I.MESSAGES[lang]).sort(), ja, `${lang} の文言が日本語とそろっていない`);
});

test('画面の言語は URL → 端末で選んだ言語 → ブラウザの言語設定の順で決める', () => {
  assert.equal(I.pickLang({ url: 'en', saved: 'ja', browser: ['ja-JP'] }), 'en');
  assert.equal(I.pickLang({ url: 'fr', saved: 'ja', browser: ['en-US'] }), 'ja', '対応しない URL の lang は無視する');
  assert.equal(I.pickLang({ saved: 'en', browser: ['ja-JP'] }), 'en');
  assert.equal(I.pickLang({ browser: ['ja-JP', 'en-US'] }), 'ja');
  assert.equal(I.pickLang({ browser: ['en-GB', 'ja'] }), 'en', '先に挙がっている言語を使う');
  assert.equal(I.pickLang({ browser: ['fr-FR', 'ja'] }), 'ja', '対応しない言語は飛ばす');
  assert.equal(I.pickLang({ browser: ['fr-FR', 'de'] }), 'en', 'どれも対応しなければ英語');
  assert.equal(I.pickLang(), 'en');
});

test('英語の日付・座標・方角・文の書き方', () => {
  const en = I.create('en');
  assert.equal(en.formatTime('2026-11-20T21:00'), 'Fri, Nov 20 21:00');
  assert.equal(en.formatTime('2026-11-20T21:00', false), '21:00');
  assert.equal(en.shortDate(11, 20), 'Nov 20');
  assert.equal(en.coordName(19.821, -155.468), '19.82°N, 155.47°W');
  assert.equal(en.coordName(-33.87, 151.21), '33.87°S, 151.21°E');
  assert.equal(en.compass(12), 'W');
  assert.equal(en.t('cloudFlow', en.t('layerMid'), 'W', 'E', 45), 'Mostly mid-level clouds, moving from W to E at about 45 m/s.');
  assert.equal(en.t('moonPartial', '02:43', ''), 'No moon from 02:43');
  assert.equal(en.t('moonPartial', '', '04:30'), 'No moon until 04:30');
  assert.equal(en.t('moonPartial', '01:00', '04:30'), 'No moon 01:00 – 04:30');
});

// setupPage() に渡すページの代わり。フッターの言語のリンクと、保存先・URL の動きを記録する。
// storage: 保存先(Map)。null なら、読み書きで例外を投げる(サイトのデータを保存できないとき)。
function fakePage({ search = '', hash = '', languages = ['ja-JP'], storage = new Map() } = {}) {
  const links = ['en', 'ja'].map((lang) => {
    const attrs = {};
    const listeners = {};
    return {
      dataset: { lang },
      attrs,
      setAttribute: (name, value) => { attrs[name] = value; },
      addEventListener: (type, fn) => { listeners[type] = fn; },
      click() {
        let prevented = false;
        listeners.click({ preventDefault: () => { prevented = true; } });
        return prevented;
      },
    };
  });
  const assigned = [];
  const doc = {
    documentElement: {},
    querySelectorAll: (selector) => (selector === '.lang-switch [data-lang]' ? links : []),
  };
  const location = { pathname: '/', search, hash, assign: (url) => assigned.push(url) };
  const getStorage = () => {
    if (!storage) throw new Error('blocked');
    return { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) };
  };
  const page = I.setupPage({ doc, location, navigator: { languages }, getStorage });
  return { page, doc, links: Object.fromEntries(links.map((a) => [a.dataset.lang, a])), assigned, storage };
}

test('ページの言語は URL → 保存した言語 → ブラウザの言語設定の順で決まり、URL の lang だけでは保存しない', () => {
  const fromUrl = fakePage({ search: '?lang=en', storage: new Map([['finestella:lang', 'ja']]) });
  assert.equal(fromUrl.page.LANG, 'en');
  assert.equal(fromUrl.page.URL_LANG, 'en');
  assert.equal(fromUrl.doc.documentElement.lang, 'en');
  assert.equal(fromUrl.page.i18n.t('play'), I.create('en').t('play'));
  assert.equal(fromUrl.storage.get('finestella:lang'), 'ja', 'URL の lang で開いただけでは保存しない');

  assert.equal(fakePage({ languages: ['ja-JP'], storage: new Map([['finestella:lang', 'en']]) }).page.LANG, 'en');
  const fromBrowser = fakePage({ languages: ['en-US'] });
  assert.equal(fromBrowser.page.LANG, 'en');
  assert.equal(fromBrowser.page.URL_LANG, null);
  assert.equal(fromBrowser.storage.size, 0);
});

test('今の言語のリンクにだけ aria-current が付く', () => {
  const { links } = fakePage({ search: '?lang=ja' });
  assert.equal(links.ja.attrs['aria-current'], 'true');
  assert.equal(links.en.attrs['aria-current'], undefined);
});

test('言語のリンクを押すと保存し、URL の lang だけを変えて開き直す', () => {
  const { links, assigned, storage } = fakePage({ search: '?lat=43.062&lon=141.354&lang=ja&map=ofm', hash: '#x' });
  assert.equal(links.en.click(), true, 'リンク先(?lang=en)には移らない');
  assert.equal(storage.get('finestella:lang'), 'en');
  assert.deepEqual(assigned, ['/?lat=43.062&lon=141.354&lang=en&map=ofm#x']);
});

test('保存できないときも、言語はブラウザの設定で決まり、リンクで切り替わる', () => {
  const { page, links, assigned } = fakePage({ languages: ['en-US'], storage: null });
  assert.equal(page.LANG, 'en');
  links.ja.click();
  assert.deepEqual(assigned, ['/?lang=ja']);
});
