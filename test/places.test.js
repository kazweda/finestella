const test = require('node:test');
const assert = require('node:assert/strict');
require('../site/places.js');
const P = globalThis.Places;

const feature = (title, lon, lat, props = {}) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lon, lat] },
  properties: { title, addressCode: '', ...props },
});

test('入力の一部しか合わない地名を除き、一致する地名を上にする', () => {
  const results = P.rankGsiResults([
    feature('千葉県成田市高', 140.37, 35.88),
    feature('奈良県香芝市高', 135.70, 34.55),
    feature('高縄半島', 132.87, 33.98, { addressCode: '38201', dataSource: '4' }),
    feature('高縄山', 132.85, 33.94, { addressCode: '38201', dataSource: '4' }),
  ], '高縄山');
  assert.deepEqual(results, [{ name: '高縄山', label: '高縄山、愛媛県', lat: 33.94, lon: 132.85, strong: true }]);
});

test('市を最上位にし、同じ地点の重複をまとめる', () => {
  const results = P.rankGsiResults([
    feature('青森県横浜', 141.247, 41.083),
    feature('青森県上北郡横浜町', 141.247, 41.083),
    feature('神奈川県横浜市', 139.634, 35.45),
    feature('横浜水道', 139.506, 35.366, { addressCode: '14110', dataSource: '4' }),
  ], '横浜');
  assert.deepEqual(results.map((r) => r.label), ['神奈川県横浜市', '青森県横浜', '横浜水道、神奈川県']);
  assert.equal(results[0].name, '横浜市');
});

test('住所の末尾が一致する地名を同名の別の地名より上にし、約1km以内の施設はまとめる', () => {
  const results = P.rankGsiResults([
    feature('野辺山原', 138.462, 35.966, { addressCode: '20305', dataSource: '4' }),
    feature('野辺山', 141.779, 39.918, { addressCode: '3484', dataSource: '4' }),
    feature('長野県南牧村野辺山', 138.467, 35.949),
    feature('野辺山駅', 138.475, 35.955, { addressCode: '20305', dataSource: '1' }),
  ], '野辺山');
  assert.deepEqual(results.map((r) => r.label), ['長野県南牧村野辺山', '野辺山、岩手県', '野辺山原、長野県']);
});

test('施設名は地名より下にし、施設しか合わないときは弱い一致とする', () => {
  const results = P.rankGsiResults([
    feature('ハッピーバレーＧＣ札幌', 141.5, 42.9, { addressCode: '1217', dataSource: '1' }),
    feature('札幌岳', 141.201, 42.9, { addressCode: '1106', dataSource: '4' }),
  ], '札幌');
  assert.deepEqual(results.map((r) => [r.label, r.strong]), [['札幌岳、北海道', true], ['ハッピーバレーGC札幌、北海道', false]]);
});

test('全角英数字や空白の違いを無視し、件数を絞る', () => {
  const many = Array.from({ length: 10 }, (_, i) => feature(`八ヶ岳ＣＣ${i}`, 138 + i, 36, { dataSource: '1' }));
  assert.equal(P.rankGsiResults(many, ' 八ヶ岳CC ').length, 6);
  assert.deepEqual(P.rankGsiResults(many, ''), []);
});

test('国土地理院と同じく、ヶ・ケ・が・ガと、算用数字・漢数字の違いを無視する(#141)', () => {
  const komagane = [
    feature('長野県駒ヶ根市', 137.934, 35.729),
    feature('駒ケ根警察署', 137.93, 35.74, { addressCode: '20210', dataSource: '3' }),
  ];
  assert.deepEqual(P.rankGsiResults(komagane, '駒ケ根').map((r) => [r.label, r.strong]),
    [['長野県駒ヶ根市', true], ['駒ケ根警察署、長野県', false]]);
  assert.equal(P.rankGsiResults([feature('東京都千代田区霞が関', 139.75, 35.675)], '霞ヶ関')[0].name, '千代田区霞が関');
  assert.equal(P.rankGsiResults([feature('猪の鼻ガ岳', 133.9, 34.0, { addressCode: '36489', dataSource: '4' })], '猪の鼻ヶ岳').length, 1);
  // ヵ is not the same for GSI either.
  assert.deepEqual(P.rankGsiResults([feature('八ヶ岳', 138.37, 35.97, { addressCode: '20303', dataSource: '4' })], '八ヵ岳'), []);

  // Among the places that match, the ones spelled as typed come first, even if ranked lower.
  const jiyugaoka = [
    feature('北海道千歳市自由ケ丘', 141.65, 42.82),
    feature('東京都目黒区自由が丘', 139.67, 35.61),
    feature('自由が丘本町三丁目', 134.9, 34.8, { addressCode: '28214', dataSource: '5' }),
    feature('東京都目黒区自由ケ丘駅前', 139.668, 35.607, { addressCode: '13110', dataSource: '1' }),
  ];
  assert.deepEqual(P.rankGsiResults(jiyugaoka, '自由が丘').map((r) => r.label),
    ['東京都目黒区自由が丘', '自由が丘本町三丁目、兵庫県', '北海道千歳市自由ケ丘']);
  assert.deepEqual(P.rankGsiResults(jiyugaoka, '自由ケ丘').map((r) => r.label),
    ['北海道千歳市自由ケ丘', '東京都目黒区自由が丘', '自由が丘本町三丁目、兵庫県']);

  const umeda = [feature('大阪府大阪市北区梅田一丁目', 135.497, 34.70), feature('北海道札幌市中央区北十一条西', 141.35, 43.07)];
  assert.equal(P.rankGsiResults(umeda, '大阪市北区梅田1丁目')[0].label, '大阪府大阪市北区梅田一丁目');
  assert.equal(P.rankGsiResults(umeda, '北11条西')[0].label, '北海道札幌市中央区北十一条西');
  assert.equal(P.rankGsiResults([feature('西１１丁目駅', 141.34, 43.06, { addressCode: '1101', dataSource: '1' })], '西十一丁目')[0].name, '西11丁目駅');
});

test('市区町村コードから都道府県を求める', () => {
  assert.equal(P.prefFromCode('3203'), '岩手県');
  assert.equal(P.prefFromCode(1106), '北海道');
  assert.equal(P.prefFromCode('47201'), '沖縄県');
  assert.equal(P.prefFromCode(''), '');
});

test('URL のパラメータから地点、地名、ズームを読む', () => {
  assert.deepEqual(P.parsePlaceUrl('?lat=35.953&lon=138.473&name=%E9%87%8E%E8%BE%BA%E5%B1%B1&z=9', ''),
    { lat: 35.953, lon: 138.473, name: '野辺山', zoom: 9 });
  assert.deepEqual(P.parsePlaceUrl('?lat=-33.9&lon=151.2', ''), { lat: -33.9, lon: 151.2, name: null, zoom: null });
});

test('以前の #緯度,経度 の形式も読む', () => {
  assert.deepEqual(P.parsePlaceUrl('', '#35.953,138.473'), { lat: 35.953, lon: 138.473, name: null, zoom: null });
});

test('検索欄の「緯度, 経度」を読む', () => {
  for (const text of ['35.6812, 139.7671', '35.6812,139.7671', ' 35.6812 139.7671 ', '35.6812、139.7671', '３５．６８１２，１３９．７６７１']) {
    assert.deepEqual(P.parseCoords(text), { lat: 35.6812, lon: 139.7671 }, text);
  }
  assert.deepEqual(P.parseCoords('-33.9, 151.2'), { lat: -33.9, lon: 151.2 });
  assert.deepEqual(P.parseCoords('19.82 −155.47'), { lat: 19.82, lon: -155.47 });
  // 地名や範囲外の値は緯度・経度として扱わない。
  for (const text of ['野辺山', '35.6812', '86, 139', '35, 181', '35.6812, 139.7671, 10', '1e2, 0']) {
    assert.equal(P.parseCoords(text), null, text);
  }
});

test('不正な値は地点として扱わず、ズームと地名は範囲に収める', () => {
  for (const search of ['?lat=abc&lon=138', '?lat=35', '?lat=86&lon=138', '?lat=35&lon=181', '?lat=1e2&lon=0']) {
    assert.equal(P.parsePlaceUrl(search, ''), null, search);
  }
  assert.equal(P.parsePlaceUrl('', ''), null);
  assert.equal(P.parsePlaceUrl('?lat=35&lon=138&z=20', '').zoom, 12);
  assert.equal(P.parsePlaceUrl('?lat=35&lon=138&z=0', '').zoom, 5);
  assert.equal(P.parsePlaceUrl('?lat=35&lon=138&z=2', '').zoom, 5); // the old minimum
  assert.equal(P.parsePlaceUrl('?lat=35&lon=138&z=8.5', '').zoom, null);
  assert.equal(P.parsePlaceUrl(`?lat=35&lon=138&name=${'あ'.repeat(150)}`, '').name.length, 100);
  assert.equal(P.parsePlaceUrl('?lat=35&lon=138&name=%20%20', '').name, null);
});

// 期待値は公式ライブラリ(open-location-code)の decode / recoverNearest で求めた値。
const near = (actual, lat, lon, message) => {
  assert.ok(actual && Math.abs(actual.lat - lat) < 1e-9 && Math.abs(actual.lon - lon) < 1e-9,
    `${message}: ${JSON.stringify(actual)}`);
};

test('検索欄の長い Plus Code は、そのまま位置にする', () => {
  for (const text of ['8Q5JFXFX+W3', ' 8q5jfxfx+w3 ', '８Ｑ５ＪＦＸＦＸ＋Ｗ３', '8Q5JFXFX+W3 高知県']) {
    near(P.parsePlusCode(text), 33.4748125, 132.9976875, text);
  }
  near(P.parsePlusCode('8Q5JFXFX+'), 33.47375, 132.99875, '8 digits');
  near(P.parsePlusCode('8Q5JFXFX+W3X'), 33.4748625, 132.997734375, '11 digits');
  near(P.parsePlusCode('73F6RGCJ+7Q'), 19.8206875, -155.4680625, 'Mauna Kea');
});

test('短い Plus Code は、地名を探してから、その近くの位置に戻す', () => {
  assert.deepEqual(P.parsePlusCode('FXFX+W3 津野町、高知県'), { code: 'FXFX+W3', place: '津野町 高知県' });
  assert.deepEqual(P.parsePlusCode('FXFX+W3, Tsuno, Kochi, Japan'), { code: 'FXFX+W3', place: 'Tsuno Kochi Japan' });
  assert.deepEqual(P.parsePlusCode('5JFXFX+W3'), { code: '5JFXFX+W3', place: '' });
  // 津野町の役場あたりを基準にすると、経度を1度ずらして天狗高原に戻る。
  near(P.plusCodePlace('FXFX+W3', { lat: 33.44, lon: 133.08 }), 33.4748125, 132.9976875, 'Tsuno');
  near(P.plusCodePlace('5JFXFX+W3', { lat: 33.44, lon: 133.08 }), 33.4748125, 132.9976875, '6 digits');
  // 経度180度をまたぐ。
  near(P.plusCodePlace('2222+22', { lat: 10, lon: 179.9 }), 10.0000625, -179.9999375, '180°');
});

test('Plus Code でないものは Plus Code として扱わない', () => {
  for (const text of ['野辺山', 'Mauna Kea', '35.6812, 139.7671', 'FXFX+W', 'FXF+W3', '8Q5J0000+', 'X2222222+22', 'FXFX+W3津野町', '1234+56']) {
    assert.equal(P.parsePlusCode(text), null, text);
  }
});

test('URL の pluscode を読み、lat と lon があればそちらを使う', () => {
  for (const search of ['?pluscode=8Q5JFXFX%2BW3', '?pluscode=8Q5JFXFX+W3', '?pluscode=8q5jfxfx%2Bw3&z=10']) {
    const p = P.parsePlaceUrl(search, '');
    assert.equal(p.lat, 33.4748125, search);
    assert.equal(p.lon, 132.9976875, search);
  }
  assert.equal(P.parsePlaceUrl('?pluscode=8Q5JFXFX%2BW3&z=10&name=%E5%A4%A9%E7%8B%97%E9%AB%98%E5%8E%9F', '').name, '天狗高原');
  assert.deepEqual(P.parsePlaceUrl('?lat=35&lon=138&pluscode=8Q5JFXFX%2BW3', ''), { lat: 35, lon: 138, name: null, zoom: null });
  // 短いコードは URL では読まない(開くたびに地名を探すことになるため)。
  for (const search of ['?pluscode=FXFX%2BW3', '?pluscode=', '?pluscode=8Q5J0000%2B']) {
    assert.equal(P.parsePlaceUrl(search, ''), null, search);
  }
});

test('地点を URL のパラメータにし、読み戻すと同じになる', () => {
  const q = P.placeQuery({ lat: 33.9457, lon: 132.85, name: '高縄山' }, 10);
  assert.equal(q, '?lat=33.946&lon=132.850&name=%E9%AB%98%E7%B8%84%E5%B1%B1&z=10');
  assert.deepEqual(P.parsePlaceUrl(q, ''), { lat: 33.946, lon: 132.85, name: '高縄山', zoom: 10 });
  assert.equal(P.placeQuery({ lat: 35, lon: 138, name: null }, 8), '?lat=35.000&lon=138.000&z=8');
});

test('緯度・経度を小数点以下4桁にし、Google マップの URL を作る', () => {
  assert.equal(P.formatCoords(35.95301, 138.473), '35.9530, 138.4730');
  assert.equal(P.formatCoords(-33.86882, 151.20929), '-33.8688, 151.2093');
  assert.equal(P.googleMapsUrl(33.94574, 132.84996), 'https://www.google.com/maps/search/?api=1&query=33.9457,132.8500');
});

test('現在地は小数点以下2桁(約1km)に丸め、地図や URL で扱えない位置は使わない', () => {
  assert.deepEqual(P.roundLocation(35.681236, 139.767125), { lat: 35.68, lon: 139.77 });
  assert.deepEqual(P.roundLocation(-33.86882, 151.20929), { lat: -33.87, lon: 151.21 });
  assert.deepEqual(P.roundLocation(-0.001, -0.001), { lat: 0, lon: 0 });
  assert.equal(P.roundLocation(89.5, 0), null);
  // URL に入れて読み戻しても、丸めた位置のまま
  const p = P.roundLocation(35.681236, 139.767125);
  assert.deepEqual(P.parsePlaceUrl(P.placeQuery(p, 10), ''), { ...p, name: null, zoom: 10 });
});

test('保存した初期位置を読み、壊れた値や範囲外の値は無視する', () => {
  const json = P.serializeHome({ lat: 33.9457, lon: 132.85, name: '高縄山' }, 10);
  assert.deepEqual(P.parseHome(json), { lat: 33.9457, lon: 132.85, name: '高縄山', zoom: 10 });
  assert.deepEqual(P.parseHome(P.serializeHome({ lat: 35, lon: 138, name: null }, 8)), { lat: 35, lon: 138, name: null, zoom: 8 });
  for (const bad of [null, '', '{', '[]', '"x"', '{"lat":"35","lon":138}', '{"lat":90,"lon":138}', '{"lat":35}']) {
    assert.equal(P.parseHome(bad), null, String(bad));
  }
  assert.equal(P.parseHome('{"lat":35,"lon":138,"zoom":30}').zoom, 12);
  assert.equal(P.parseHome('{"lat":35,"lon":138,"zoom":2}').zoom, 5); // saved before #162
  assert.equal(P.parseHome('{"lat":35,"lon":138,"zoom":"8"}').zoom, null);
});

test('URL と同じ小数点以下3桁まで同じなら同じ地点とみなす', () => {
  // 検索で選んだ細かい座標と、URL から読んだ3桁の座標
  assert.ok(P.isSamePlace({ lat: 33.94574, lon: 132.84996 }, { lat: 33.946, lon: 132.85 }));
  assert.ok(!P.isSamePlace({ lat: 33.9457, lon: 132.85 }, { lat: 33.9477, lon: 132.85 }));
  assert.ok(!P.isSamePlace(null, { lat: 1, lon: 1 }));
});

test('入力を地名の語と県名に分ける。分けないときは null(#140)', () => {
  assert.deepEqual(P.splitWords('府中 広島'), { places: ['府中'], prefs: ['広島県'] });
  assert.deepEqual(P.splitWords('東京、府中'), { places: ['府中'], prefs: ['東京都'] });
  assert.deepEqual(P.splitWords('札幌,北海道'), { places: ['札幌'], prefs: ['北海道'] });
  assert.deepEqual(P.splitWords('京都府　宇治'), { places: ['宇治'], prefs: ['京都府'] });
  assert.deepEqual(P.splitWords('浅間温泉 松本 長野'), { places: ['浅間温泉', '松本'], prefs: ['長野県'] });
  assert.deepEqual(P.splitWords('札幌 ドーム'), { places: ['札幌', 'ドーム'], prefs: [] });
  // 1 word, prefectures only, or 3 place words or more.
  for (const q of ['府中', ' 府中 ', '長野 東京', '松本 浅間温泉 公園']) assert.equal(P.splitWords(q), null, q);
});

test('語ごとの候補を、ほかの語と県名を含むものに絞り、合う地名を先にしてまとめる(#140)', () => {
  const split = { places: ['松本', '浅間温泉'], prefs: ['長野県'] };
  const results = P.rankGsiByWords([
    [feature('山形県新庄市松本', 140.3, 38.76), feature('松本警察署松本市浅間温泉交番', 137.99, 36.262, { addressCode: '20202', dataSource: '3' })],
    [feature('長野県松本市浅間温泉', 137.99, 36.26), feature('浅間温泉', 138.5, 36.4, { addressCode: '10421', dataSource: '4' })],
  ], split);
  // The police box (weak, from 松本) is within 1 km of the town (strong, from 浅間温泉), which comes first.
  assert.deepEqual(results.map((r) => [r.label, r.strong]), [['長野県松本市浅間温泉', true]]);
  // Other spellings of the words are kept (#141).
  assert.deepEqual(P.rankGsiByWords([[feature('長野県駒ヶ根市', 137.93, 35.73)]], { places: ['駒ケ根'], prefs: ['長野県'] })
    .map((r) => r.label), ['長野県駒ヶ根市']);
});
