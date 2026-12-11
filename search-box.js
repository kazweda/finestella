// The search box (#124). A "latitude, longitude" or a Plus Code (#158) opens that point;
// anything else is searched as a place name (search.js) and the results are listed.
// It touches the page, so it is kept apart from search.js, which can be tested in Node.
// Used as globalThis.SearchBox in the browser.
(function (root) {
  'use strict';

  // form, input, list: the search box, its text field and the list of results.
  // searchPlaces: name → results (Search.create()). coordName: (lat, lon) → the name of a point.
  // errorMessage: the message for a failed search. choose: opens the chosen place.
  // Returns close() for selectPlace().
  function setup({ form, input, list, searchPlaces, t, coordName, errorMessage, choose }) {
    const { parseCoords, parsePlusCode, plusCodePlace } = root.Places;

    // Each search gets a number, so a late result from an earlier search does not overwrite the list.
    let searchSeq = 0;
    // The name being searched. Pressing search again with the same name does not send another
    // request (Nominatim allows one request per second, #82).
    let searchingName = null;

    const messageItem = (text) => {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = text;
      return li;
    };
    const showMessage = (text) => {
      list.replaceChildren(messageItem(text));
      list.hidden = false;
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name || name === searchingName) return;
      const coords = parseCoords(name);
      if (coords) {
        choose({ name: coordName(coords.lat, coords.lon), ...coords, named: false });
        return;
      }
      const plus = parsePlusCode(name);
      if (plus && 'lat' in plus) { // a full Plus Code
        choose({ name: coordName(plus.lat, plus.lon), ...plus, named: false });
        return;
      }
      if (plus && !plus.place) { // a short Plus Code alone cannot be placed
        ++searchSeq;
        showMessage(t('plusCodeNeedsPlace'));
        return;
      }
      const seq = ++searchSeq;
      searchingName = name;
      showMessage(t('searching'));
      try {
        if (plus) {
          // A short Plus Code: it is opened near the first place found for its place name.
          // The place found is not offered as a name, since the point can be far from it.
          const found = await searchPlaces(plus.place);
          if (seq !== searchSeq) return;
          const point = found.length ? plusCodePlace(plus.code, found[0]) : null;
          if (!point) { showMessage(t('plusCodePlaceNotFound')); return; }
          choose({ name: coordName(point.lat, point.lon), ...point, named: false });
          return;
        }
        const results = await searchPlaces(name);
        if (seq !== searchSeq) return;
        const kanjiHint = root.Search.needsKanjiHint(name, results);
        if (!results.length) { showMessage(t(kanjiHint ? 'notFoundKana' : 'notFound')); return; }
        // The hint goes above the results, where it is seen before the keyboard hides the list (#157).
        const hint = kanjiHint ? [messageItem(t('kanjiHint'))] : [];
        list.replaceChildren(...hint, ...results.map((r) => {
          const li = document.createElement('li');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = r.label;
          btn.addEventListener('click', () => {
            choose({ name: r.name, lat: r.lat, lon: r.lon, named: true });
          });
          li.append(btn);
          return li;
        }));
        list.hidden = false;
      } catch (err) {
        console.error(err);
        if (seq !== searchSeq) return;
        showMessage(errorMessage(err));
      } finally {
        if (seq === searchSeq) searchingName = null;
      }
    });

    return {
      // Close the list when a place is chosen in any way (a result, coordinates, the map, the URL), and
      // ignore a search still in progress, so its late result does not open the list again (#106).
      // The search box keeps its text.
      close() {
        ++searchSeq;
        searchingName = null;
        list.hidden = true;
      },
    };
  }

  root.SearchBox = { setup };
})(globalThis);
