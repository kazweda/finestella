# Changelog

[日本語](CHANGELOG.ja.md)

Notable changes to FineStella for its users. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and version numbers follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This English changelog starts at 0.7.0, the first version with an English interface. For earlier versions, see the [Japanese changelog](CHANGELOG.ja.md).

## [Unreleased]

## [0.16.2] - 2026-12-11

### Fixed

- When the page reloaded itself for a new version, the map could go back to its starting zoom and position. It now opens again showing the same area as before.

## [0.16.1] - 2026-12-11

### Changed

- When a place name typed in hiragana finds no matching place, the search now suggests typing it in kanji. Place names in hiragana often do not find the kanji names of places.

## [0.16.0] - 2026-12-10

### Added

- A "How to use" link at the bottom of the page, before the changelog. It opens the description of the features in the README, including some that are hard to find from the screen, such as entering coordinates or a Plus Code in the search box and opening a place from a URL.

### Changed

- The map now zooms from level 5 to 12. One more level of zoom makes roads and peak names readable, so a spot in the mountains is easier to choose. Zooming out stops at 5, which shows most of Japan; further out, the clouds would be only a dot and the map would show no city names.

## [0.15.0] - 2026-12-10

### Added

- The search box opens Plus Codes copied from Google Maps. Places without an address, such as on a mountain, are shared from Google Maps as a code like “RGCJ+7Q Mauna Kea, Hawaii”. A full code (73F6RGCJ+7Q) opens as it is; a short code is opened near the place named after it.
- `pluscode` in the URL opens a place given as a full Plus Code (e.g. `?pluscode=73F6RGCJ%2B7Q`).

## [0.14.0] - 2026-12-02

### Changed

- Moved “Clouds over 3 days” above “Best observing windows”, so the slider sits close to the total cloud cover. Changes in cloud cover are easier to follow as you move the slider.
- Turned the note under “Clouds over 3 days” into a one-line legend of color swatches. That cloud motion is interpolated is still stated in the credits at the bottom.

## [0.13.0] - 2026-11-29

### Added

- A "Feedback" link at the bottom of the page, next to the changelog. It opens a form for bug reports and requests, which you can send without a GitHub account.

## [0.12.0] - 2026-11-28

### Changed

- Place names typed in Japanese can now be narrowed down with more words separated by spaces or commas, in any order. For example, 府中 広島, 広島 府中 and 府中、広島県 find 府中市 in Hiroshima, and 浅間温泉 松本 finds 浅間温泉 in 松本市. Previously, only a prefecture written right before the name (広島県府中) worked, and other ways of writing found nothing.

## [0.11.1] - 2026-11-28

### Fixed

- Place names typed in Japanese could miss places spelled differently, such as 駒ヶ根 for 駒ケ根 or 梅田一丁目 for 梅田1丁目. These spellings are now treated as the same. Places spelled as typed still come first.

## [0.11.0] - 2026-11-25

### Changed

- On a phone in landscape, the map and the panel are now side by side. On narrower screens they used to be stacked, and the search box and zoom buttons covered most of the low map.
- In the app added to your home screen, the search box and zoom buttons are now closer to the top. On Android the gap above them is gone, and on iPad they sit just below the blurred top edge of the screen.

## [0.10.0] - 2026-11-24

### Added

- A "current location" button at the top left of the map. Press it to see the cloud forecast for where you are. Your location is read only when you press the button, and your browser asks for permission the first time. It is rounded to about 1 km, so sharing the URL does not give away your exact location.

## [0.9.0] - 2026-11-23

### Changed

- In "Clouds over 3 days", the band showing when the Moon is up is now drawn in one color instead of getting brighter with the Moon's phase. A thin moon made the band dark and hard to see against the night. The Moon's phase at the time shown now appears as an emoji (🌒🌓🌔🌕 and so on) next to the heading.

### Fixed

- Different places with the same name in search results could not be told apart (for example, "Mauna Kea, Hawaii" listed the summit on the Big Island and a place on Maui as the same two lines). Only for such results, the county or city is now added, as in "Mauna Kea, Hawaii County, Hawaii, United States".

## [0.8.1] - 2026-11-23

### Fixed

- When the forecast for a newly chosen place failed to load, the cloud cover and the clouds on the map from the previous place stayed on screen under the new place's name. Now the readings show "—" and the clouds are removed from the map. Once the forecast loads, after "Reload" or when the connection comes back, it is shown as usual.
- The list of search results stayed open over the map when a place was chosen by tapping the map instead. It now closes whenever a place is chosen.

## [0.8.0] - 2026-11-23

### Added

- You can now enter coordinates as "latitude, longitude" (e.g. `35.6812, 139.7671`) in the search box to open that location. Coordinates copied from FineStella or Google Maps can be pasted as they are.
- Japanese place names are easier to find in romaji. Town names without hyphens (Aizuwakamatsu), district names (Otemachi, Matsuyama) and places that could not be found before (Yamanakako) are now found through OpenStreetMap's place search (Nominatim). Space-separated "town state" queries such as "Moab Utah" also work. The search box example is now "Mauna Kea, Hawaii", to show that adding a state or prefecture after a comma narrows the results.
- This English changelog. The "Changelog" link at the bottom of the English page now opens it instead of the Japanese one.

### Changed

- A place chosen from search now opens zoomed in to town level (zoom 10). It used to open at a wide view (zoom 8), which on a phone showed a whole region and made the place hard to see. Zoom out to check the surrounding clouds.
- Link previews on social media (description and image) and the description shown in search results are now in both English and Japanese.
- On the English map (OpenFreeMap), roads and rivers are drawn brighter so they stay visible under heavy cloud. Town and village names take priority over peak names, and neighborhood and locality names appear when you zoom in. In wide views, only highways are shown, faintly, so roads don't overlap into a mesh.

## [0.7.0] - 2026-11-20

### Added

- FineStella is now available in English. It opens in Japanese if your browser's language is Japanese, and in English otherwise. Switch with "English / 日本語" at the bottom of the page; your choice is remembered on that device.
- In English, the base map uses OpenFreeMap (OpenStreetMap data) and shows place and peak names in English worldwide, including Japan. Place search also looks up names in English.
- Shared URLs now include the language (e.g. `&lang=en`), so the recipient sees the same language.

### Changed

- When the app added to your home screen is opened after being unused for a while (5 minutes or more), it now reloads automatically if a new version is available. Previously, improvements and fixes might not arrive until you fully closed and reopened the app. The location you were viewing stays open.
- The deployment ID (e.g. `(82d4eef)`) is now shown next to the version number at the bottom of the page, so you can tell which version is running.

[Unreleased]: https://github.com/kazweda/finestella/compare/v0.16.2...HEAD
[0.16.2]: https://github.com/kazweda/finestella/releases/tag/v0.16.2
[0.16.1]: https://github.com/kazweda/finestella/releases/tag/v0.16.1
[0.16.0]: https://github.com/kazweda/finestella/releases/tag/v0.16.0
[0.15.0]: https://github.com/kazweda/finestella/releases/tag/v0.15.0
[0.14.0]: https://github.com/kazweda/finestella/releases/tag/v0.14.0
[0.13.0]: https://github.com/kazweda/finestella/releases/tag/v0.13.0
[0.12.0]: https://github.com/kazweda/finestella/releases/tag/v0.12.0
[0.11.1]: https://github.com/kazweda/finestella/releases/tag/v0.11.1
[0.11.0]: https://github.com/kazweda/finestella/releases/tag/v0.11.0
[0.10.0]: https://github.com/kazweda/finestella/releases/tag/v0.10.0
[0.9.0]: https://github.com/kazweda/finestella/releases/tag/v0.9.0
[0.8.1]: https://github.com/kazweda/finestella/releases/tag/v0.8.1
[0.8.0]: https://github.com/kazweda/finestella/releases/tag/v0.8.0
[0.7.0]: https://github.com/kazweda/finestella/releases/tag/v0.7.0
