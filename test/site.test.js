const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// index.html とマニフェストが参照するファイルが site/ にあり、配信(pages.yml)で site/ がまるごと配られるかを確かめる。
const site = path.join(__dirname, '../site');
const read = (f) => fs.readFileSync(path.join(site, f), 'utf8');
const html = read('index.html');
const manifest = JSON.parse(read('manifest.webmanifest'));
const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');

const localRefs = [
  ...[...html.matchAll(/(?:src|href)="(?!https?:|\/\/|#)([^"?]+)(?:\?[^"]*)?"/g)].map((m) => m[1]),
  ...manifest.icons.map((i) => i.src),
];

test('index.html とマニフェストが参照するファイルがすべて site/ にある', () => {
  assert.ok(localRefs.length >= 8);
  for (const ref of localRefs) assert.ok(fs.existsSync(path.join(site, ref)), `${ref} がない`);
});

// Files are no longer listed one by one in pages.yml (#166), so a new file cannot be left out of the deploy.
test('配信では site/ をまるごと配る', () => {
  assert.match(workflow, /^\s*cp -r site _site$/m);
  assert.match(workflow, /upload-pages-artifact/);
});

// robots.txt は HTML から参照されないので、上のテストでは漏れに気づけない。
// ないと GitHub Pages がまれに 503 を返し、Facebook が共有のプレビューを取れなくなる。
test('robots.txt が site/ にある', () => {
  assert.ok(fs.existsSync(path.join(site, 'robots.txt')));
});

test('共有のプレビュー画像は絶対 URL で、公開サイトの配信先を指す', () => {
  const image = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
  assert.equal(image, 'https://finestella.com/assets/og-image.png');
  assert.ok(fs.existsSync(path.join(site, 'assets/og-image.png')));
});
