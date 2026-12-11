// 地名検索の結果と、地点を表す URL を扱う処理。UIに依存しない。ブラウザでは globalThis.Places として使う。
(function (root) {
  'use strict';

  const PREFS = ['北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県',
    '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県',
    '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県',
    '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県',
    '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'];

  // 市区町村コードは先頭の0が落ちて返ることがある(「3203」は岩手県)。
  function prefFromCode(code) {
    const s = String(code || '');
    if (s.length < 4) return '';
    return PREFS[Number(s.slice(0, s.length - 3)) - 1] || '';
  }

  const normalize = (s) => String(s).normalize('NFKC').replace(/\s+/g, '');

  // Numbers up to 9999 in kanji, the way GSI writes them in addresses (11 → 十一, 105 → 百五).
  const KANJI_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  function toKanjiNumber(digits) {
    const n = Number(digits);
    if (n === 0 || n > 9999 || digits.startsWith('0')) return digits;
    return [[1000, '千'], [100, '百'], [10, '十'], [1, '']].map(([unit, name]) => {
      const d = Math.floor(n / unit) % 10;
      if (!d) return '';
      return (d === 1 && unit > 1 ? '' : KANJI_DIGITS[d]) + name;
    }).join('');
  }
  // For comparing the input with GSI's titles only (#141). GSI treats these spellings as the same and
  // returns, e.g., "駒ヶ根市" for "駒ケ根" and "梅田一丁目" for "梅田1丁目". Both sides are converted the same way,
  // so the shown names stay as GSI returns them.
  const matchKey = (s) => normalize(s).replace(/[ヶケがガ]/g, 'ヶ').replace(/\d+/g, toKanjiNumber);

  const stripPref = (title) => {
    const pref = PREFS.find((p) => title.startsWith(p));
    return pref ? title.slice(pref.length) : title;
  };
  // 住所(dataSource なし)を先に、施設や郵便局を後にする。
  const SOURCE_ORDER = { '': 0, 4: 1, 5: 2, 1: 3, 3: 4 };

  // 施設(1)と郵便局(3)は、名前の一部が合うだけのことが多い(「ハッピーバレーGC札幌」など)。
  const isFacility = (source) => source === '1' || source === '3';
  // 4以下なら入力と合う地名として扱う。
  const STRONG_KEY = 4;

  function rankKey(title, isAddress, source, q) {
    if (isAddress && title.endsWith(`${q}市`)) return 0;
    if (title === q || (isAddress && title.endsWith(q))) return 1;
    if (isAddress && /[区町村]$/.test(title) && title.slice(0, -1).endsWith(q)) return 2;
    if (isFacility(source)) return 5;
    if (title.endsWith(q)) return 3;
    if (title.startsWith(q)) return 4;
    return 5;
  }

  // 国土地理院の地名検索は、入力の一部(「高縄山」に対する「高」など)だけが合う地名も返す。
  // 入力をそのまま含むものに絞り、市や名前が一致する地名を上にして、ほぼ同じ地点の重複を除く。
  function rankGsiResults(features, query, limit = 6) {
    const q = matchKey(query);
    if (!q) return [];
    const literal = normalize(query);
    const ranked = (features || [])
      .map((f, i) => {
        const props = f.properties || {};
        const title = normalize(props.title || '');
        const key = matchKey(title);
        const isAddress = props.dataSource == null;
        const [lon, lat] = f.geometry.coordinates;
        return {
          title, isAddress, lat, lon, i, matched: key.includes(q),
          key: rankKey(key, isAddress, props.dataSource, q),
          // Among the places that match (strong) and among the others, the ones spelled as typed come first,
          // so "自由が丘" keeps the same places as before above the many "自由ケ丘" (#141).
          spelled: title.includes(literal) ? 0 : 1,
          source: SOURCE_ORDER[props.dataSource ?? ''] ?? 5,
          pref: isAddress ? '' : prefFromCode(props.addressCode),
        };
      })
      .filter((r) => r.matched && Number.isFinite(r.lat) && Number.isFinite(r.lon))
      .sort((a, b) => (a.key > STRONG_KEY) - (b.key > STRONG_KEY) || a.spelled - b.spelled
        || a.key - b.key || a.source - b.source || a.i - b.i);

    const picked = [];
    for (const r of ranked) {
      if (picked.some((p) => Math.abs(p.lat - r.lat) < 0.01 && Math.abs(p.lon - r.lon) < 0.01)) continue;
      picked.push({
        name: r.isAddress ? stripPref(r.title) : r.title,
        label: r.isAddress ? r.title : [r.title, r.pref].filter(Boolean).join('、'),
        lat: r.lat,
        lon: r.lon,
        strong: r.key <= STRONG_KEY,
      });
      if (picked.length >= limit) break;
    }
    return picked;
  }

  // --- Narrowing down by words (#140) ---
  // GSI searches "府中 広島" mostly by its first word, and returns none that contain the whole input.
  // So a query split by spaces or commas is searched word by word here, and the prefectures are used to
  // narrow the results down, in any order ("広島 府中", "府中、広島県", "浅間温泉 松本").
  const SEPARATORS = /[\s,、，]+/;
  // At most this many place words (prefectures not counted), one GSI request each.
  const MAX_PLACE_WORDS = 2;
  // "広島" or "広島県", "東京" or "東京都", "北海道".
  const prefOf = (word) => PREFS.find((p) => p === word || p.replace(/[都府県]$/, '') === word) || null;

  // { places, prefs } for a query of 2 words or more, with 1 or 2 place words; otherwise null
  // (searched as before).
  function splitWords(query) {
    const words = String(query).normalize('NFKC').split(SEPARATORS).filter(Boolean);
    if (words.length < 2) return null;
    const prefs = words.map(prefOf).filter(Boolean);
    const places = words.filter((w) => !prefOf(w));
    if (!places.length || places.length > MAX_PLACE_WORDS) return null;
    return { places, prefs };
  }

  // featureLists[i]: GSI's results for places[i]. Each list is ranked by its own word, and only the places
  // whose label has the other place words and one of the prefectures are kept. Then the lists are merged:
  // the matching places (strong) first, then the others, dropping places within about 1 km of one above.
  function rankGsiByWords(featureLists, { places, prefs }, limit = 6) {
    const ranked = places.flatMap((word, i) => {
      const others = places.filter((_, j) => j !== i).map(matchKey);
      return rankGsiResults(featureLists[i], word, Infinity).filter((r) => {
        const label = matchKey(r.label);
        return others.every((o) => label.includes(o)) && (!prefs.length || prefs.some((p) => r.label.includes(p)));
      });
    });
    const picked = [];
    for (const r of [...ranked.filter((r) => r.strong), ...ranked.filter((r) => !r.strong)]) {
      if (picked.some((p) => Math.abs(p.lat - r.lat) < 0.01 && Math.abs(p.lon - r.lon) < 0.01)) continue;
      picked.push(r);
      if (picked.length >= limit) break;
    }
    return picked;
  }

  // --- 地点の URL ---
  // ?lat=35.953&lon=138.473&name=野辺山&z=8 の形式。name と z は省略できる。
  // 以前の #35.953,138.473 の形式も読めるようにする(ブックマーク済みの URL のため)。
  // ?pluscode=8Q5JFXFX%2BW3 も読む(#158)。開いたあとは lat と lon の形に書き換わる。
  // The zoom range of the map, also used for the URL and the saved home (#162).
  // 5 shows most of Japan, and the English map shows city names from 5; below it, the clouds
  // (about ±200 km) are only a dot and the map has no names, which looks broken.
  // 12 makes a tap land within about 30 m; the forecast itself is fetched for about 1 km (#68).
  const ZOOM_MIN = 5;
  const ZOOM_MAX = 12;
  const NAME_MAX = 100;
  const NUMBER = /^-?\d+(?:\.\d+)?$/;

  function parsePlaceUrl(search, hash) {
    const q = new URLSearchParams(search || '');
    let lat;
    let lon;
    if (q.has('lat') || q.has('lon')) {
      if (!NUMBER.test(q.get('lat') || '') || !NUMBER.test(q.get('lon') || '')) return null;
      lat = Number(q.get('lat'));
      lon = Number(q.get('lon'));
    } else if (q.has('pluscode')) {
      // ?pluscode=8Q5JFXFX%2BW3 (#158). lat and lon win when both are given.
      const p = urlPlusCode(q.get('pluscode'));
      if (!p) return null;
      ({ lat, lon } = p);
    } else {
      const m = (hash || '').match(/^#(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
      if (!m) return null;
      lat = Number(m[1]);
      lon = Number(m[2]);
    }
    if (Math.abs(lat) > 85 || Math.abs(lon) > 180) return null;
    const name = (q.get('name') || '').trim().slice(0, NAME_MAX) || null;
    const z = q.get('z');
    const zoom = z != null && /^\d+$/.test(z) ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(z))) : null;
    return { lat, lon, name, zoom };
  }

  function placeQuery({ lat, lon, name }, zoom) {
    const q = new URLSearchParams({ lat: lat.toFixed(3), lon: lon.toFixed(3) });
    if (name) q.set('name', name);
    if (zoom != null) q.set('z', String(zoom));
    return `?${q}`;
  }

  // --- 地点を外で使う ---
  // 小数点以下4桁(約10m)。観測地の位置を地図で確かめるのに十分な精度。
  const formatCoords = (lat, lon) => `${lat.toFixed(4)}, ${lon.toFixed(4)}`;

  // 検索欄に入れた「緯度, 経度」を読む。コピーした緯度・経度や Google マップの値をそのまま貼れるように、
  // 全角の数字や読点、空白だけの区切りも受け付ける。緯度・経度の形でなければ null(地名として探す)。
  const COORDS = /^(-?\d+(?:\.\d+)?)\s*(?:[,、]\s*|\s+)(-?\d+(?:\.\d+)?)$/;
  function parseCoords(text) {
    const m = String(text).normalize('NFKC').trim().replace(/[−ー]/g, '-').match(COORDS);
    if (!m) return null;
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    if (Math.abs(lat) > 85 || Math.abs(lon) > 180) return null;
    return { lat, lon };
  }

  // --- Plus Codes (#158) ---
  // Google Maps shares a place without an address as a Plus Code (Open Location Code), either full
  // (8Q5JFXFX+W3) or short with a place name (FXFX+W3 津野町、高知県). The decoding follows the published
  // specification (https://github.com/google/open-location-code), without the library.
  // Codes padded with 0 (8Q5J0000+) are not read: Google Maps does not share them.
  const OLC_ALPHABET = '23456789CFGHJMPQRVWX';
  const OLC_DIGIT = `[${OLC_ALPHABET}]`;
  // 8 digits before "+" for a full code, 4 or 6 for a short one; after it, none or 2 to 7.
  // The first two digits of a full code are at most 9 (latitude) and 18 (longitude) in 20° steps.
  const OLC_FULL = new RegExp(`^[2-9C][2-9CFGHJMPQRV]${OLC_DIGIT}{6}\\+(?:${OLC_DIGIT}{2,7})?$`);
  const OLC_SHORT = new RegExp(`^(?:${OLC_DIGIT}{2})?${OLC_DIGIT}{4}\\+${OLC_DIGIT}{2,7}$`);
  const olcValue = (c) => OLC_ALPHABET.indexOf(c);

  // The south-west corner and the size of the area a full code stands for.
  function decodeOlcArea(code) {
    const digits = code.replace('+', '');
    let lat = -90;
    let lon = -180;
    let latSize = 400;
    let lonSize = 400;
    // Pairs of latitude and longitude, from 20° down to 0.000125°.
    for (let i = 0; i < Math.min(digits.length, 10); i += 2) {
      latSize /= 20;
      lonSize /= 20;
      lat += olcValue(digits[i]) * latSize;
      lon += olcValue(digits[i + 1]) * lonSize;
    }
    // Beyond 10 digits, each digit picks one cell of a 5 (rows) × 4 (columns) grid.
    for (let i = 10; i < digits.length; i++) {
      latSize /= 5;
      lonSize /= 4;
      lat += Math.floor(olcValue(digits[i]) / 4) * latSize;
      lon += (olcValue(digits[i]) % 4) * lonSize;
    }
    return { lat, lon, latSize, lonSize };
  }

  function olcCenter(code) {
    const a = decodeOlcArea(code);
    return { lat: Math.min(a.lat + a.latSize / 2, 90), lon: Math.min(a.lon + a.lonSize / 2, 180) };
  }

  // The first digits of the full code for a point (2 or 4 digits: the 20° and 1° cells).
  function olcPrefix(lat, lon, length) {
    let la = Math.min(Math.max(lat, -90) + 90, 180 - 1e-9);
    let lo = (((lon + 180) % 360) + 360) % 360;
    let size = 20;
    let prefix = '';
    for (let i = 0; i < length; i += 2) {
      const a = Math.floor(la / size);
      const b = Math.floor(lo / size);
      prefix += OLC_ALPHABET[a] + OLC_ALPHABET[b];
      la -= a * size;
      lo -= b * size;
      size /= 20;
    }
    return prefix;
  }

  // A short code means the place nearest to the reference point: take the missing digits from the
  // reference, then move by one cell if that puts the place more than half a cell away
  // (the specification's recoverNearest). With 4 digits missing, the place is within 0.5° of the reference.
  function recoverOlc(shortCode, refLat, refLon) {
    const missing = 8 - shortCode.indexOf('+');
    const size = 20 ** (2 - missing / 2);
    const p = olcCenter(olcPrefix(refLat, refLon, missing) + shortCode);
    if (refLat + size / 2 < p.lat && p.lat - size >= -90) p.lat -= size;
    else if (refLat - size / 2 > p.lat && p.lat + size <= 90) p.lat += size;
    if (refLon + size / 2 < p.lon) p.lon -= size;
    else if (refLon - size / 2 > p.lon) p.lon += size;
    p.lon = (((p.lon + 180) % 360) + 360) % 360 - 180;
    return p;
  }

  const inRange = (p) => (Math.abs(p.lat) <= 85 && Math.abs(p.lon) <= 180 ? p : null);

  // Read a Plus Code typed in the search box. Returns null when the text does not start with one.
  // A full code gives { lat, lon }. A short code gives { code, place } (place may be ''), to be
  // recovered with plusCodePlace() once the place is found.
  function parsePlusCode(text) {
    const m = String(text).normalize('NFKC').trim().match(/^(\S+?)(?:[\s,、]+(.*))?$/);
    if (!m) return null;
    const code = m[1].toUpperCase();
    if (OLC_FULL.test(code)) return inRange(olcCenter(code)); // a place name after it is not needed
    if (!OLC_SHORT.test(code)) return null;
    // The separators of the place name are made spaces for the place search (#140).
    return { code, place: (m[2] || '').replace(/[,、]/g, ' ').replace(/\s+/g, ' ').trim() };
  }

  // The point of a short code, near the place found for its place name. null outside the map's range.
  const plusCodePlace = (code, ref) => inRange(recoverOlc(code, ref.lat, ref.lon));

  // A full code in the URL (?pluscode=8Q5JFXFX%2BW3). A "+" left unescaped reads as a space, so a space
  // is taken as "+".
  function urlPlusCode(value) {
    const code = String(value).trim().replace(' ', '+').toUpperCase();
    return OLC_FULL.test(code) ? inRange(olcCenter(code)) : null;
  }

  // Google の公開している URL の形式(API キー不要)。スマホでは Google マップのアプリで開く。
  const googleMapsUrl = (lat, lon) =>
    `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(4)},${lon.toFixed(4)}`;

  // --- The current location (#130) ---
  // Rounded to 2 decimals (about 1 km), since the place goes into the URL: sharing the URL should not tell
  // where the user lives. The forecast is fetched with 2 decimals anyway (api.js, #68).
  // null outside the range the map and the URL can show. "+ 0" turns -0 into 0.
  function roundLocation(lat, lon) {
    const place = { lat: Number(lat.toFixed(2)) + 0, lon: Number(lon.toFixed(2)) + 0 };
    return Math.abs(place.lat) <= 85 && Math.abs(place.lon) <= 180 ? place : null;
  }

  // --- 初期位置 ---
  // ブラウザに保存した初期位置を読む。壊れた値や範囲外の値なら null。
  function parseHome(json) {
    let v;
    try {
      v = JSON.parse(json);
    } catch {
      return null;
    }
    if (!v || typeof v !== 'object') return null;
    const { lat, lon } = v;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return null;
    const name = typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, NAME_MAX) : null;
    const zoom = Number.isInteger(v.zoom) ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom)) : null;
    return { lat, lon, name, zoom };
  }

  const serializeHome = ({ lat, lon, name }, zoom) => JSON.stringify({ lat, lon, name: name || null, zoom });

  // URL と同じ小数点以下3桁(約100m)まで同じなら、同じ地点とみなす。
  // 初期位置にした地点を URL から開き直しても、同じ地点と判定できるようにするため。
  const isSamePlace = (a, b) => Boolean(a && b) && a.lat.toFixed(3) === b.lat.toFixed(3) && a.lon.toFixed(3) === b.lon.toFixed(3);

  root.Places = {
    rankGsiResults, splitWords, rankGsiByWords, prefFromCode, parsePlaceUrl, placeQuery, formatCoords, parseCoords, googleMapsUrl,
    parsePlusCode, plusCodePlace, ZOOM_MIN, ZOOM_MAX,
    roundLocation, parseHome, serializeHome, isSamePlace,
  };
})(globalThis);
