# ReturnTrip

**Shivang Singh · Second-year B.Tech CSE student**

Find a scheduled one-way bus ride or a same-day round trip with enough time at your destination. This version covers all eight routes in the published Saroma Community Bus snapshot in Hokkaido: 94 physical stops shown as 70 stop groups. Choose **One way** or **Round trip**, or click **Try an example** for a verified Engaru round trip. Click the selected example again to restore your previous input. Direct rides are shown first. If they cannot meet your request, the app checks the shortest total scheduled duration with up to one change each way (8 minutes at the same boarding point, 15 minutes between grouped boarding points). A round trip includes time at the destination and must arrive back that day. Connections are timetable suggestions, not guaranteed transfers. Nearby identical-name boarding points may be grouped, so confirm the boarding point and the town’s reservation rules before travelling. All times are Japan Standard Time. It is a portfolio demo and scheduled-time viewer, not a live journey planner.

## Try it in one minute

1. Select **Try an example** to load a weekday trip between Saroma Bus Terminal and Engaru Kosei Hospital.
2. Choose **Round trip** to see a ride back. Increase the minimum stay and search again to see which departures still leave enough time. Switch to **One way** if you don't need a return.
3. Use **Board on map** (or **Board outward bus on map** for a round trip) to check the boarding pin for that specific ride. Confirm reservations and any service changes with the operator before heading out.

## Themes and help

Use **Theme** to pick Castle, Blue and Gold, or High Contrast. The setting is saved only in your browser. Selected buttons also use text and a checkmark, so colour is not the only cue. **How to use** walks through the form in five steps.

## Screenshots (first release)

**Weekday trip:** an outbound and return with enough time at Engaru.

![ReturnTrip on Windows showing a 13:20 departure and a 17:15 return arrival](docs/weekday-trip.png)

**Holiday exception:** the app correctly reports no service on 30 December 2026.

![ReturnTrip on Windows showing no scheduled service for 30 December 2026](docs/holiday-no-service.png)

## Run on Windows
With Python installed, unzip this project and open a terminal in the project folder. Run `py -m http.server 8000 --bind 127.0.0.1 --directory dist`, then visit `http://127.0.0.1:8000`. On macOS/Linux, use `python3` instead of `py`. Don't open the HTML directly; its modules and JSON need HTTP. Press Ctrl+C in the terminal to stop.

## Verify
With Node.js available, run `node --test tests/*.test.mjs` and `node --check dist/app.mjs`. On 2026-12-16 from Saroma Bus Terminal with 45 minutes minimum, the first option leaves at 08:20, arrives 09:10, returns at 12:15, and gets back at 13:05 JST. A 15:25 outbound fails the 45-minute requirement. 2026-12-30 is a removed service day, not a regular Wednesday. The prototype does not show journeys that arrive home after midnight.

## Boarding points and feed maintenance

Each result links to the published coordinates for its physical boarding and exit points, not a grouped-stop centre. Links open Google Maps only when clicked. A pin does not confirm which side of the road is safe to wait on, a walking connection, or live service.

GitHub Actions runs the Node/Python tests on changes and checks the official feed every Monday. It reports changed archives and approaching expiry; it never modifies or deploys the bundled timetable. Run `python3 tools/check_feed.py --fetch` to check manually. To stage a review copy, run `python3 tools/check_feed.py --fetch --candidate /tmp/saroma-candidate.json` (use a new path). Compare operator notices, coverage, stop counts and route choices before replacing the snapshot. Update the example and date-specific fixtures if the new validity dates require it. Do not publish a candidate based only on a hash change.

The static deployment declares security headers in `dist/_headers`. Verify the final HTTPS response on your hosting provider; the HTML meta policy alone cannot enforce frame restrictions.

## Files
- `dist/index.html` and `dist/style.css`: interface.
- `dist/app.mjs`: loads the timetable, validates form inputs and renders results.
- `dist/engine.mjs`: keeps route logic separate from the screen; no framework or packages.
- `dist/saroma-202612.json`: versioned, read-only timetable subset.
- `tools/import_gtfs.py`: convert the trusted feed ZIP into a browser timetable. The script reads named CSVs without extracting ZIP paths. Feed times with nonzero seconds or unusual time fields are rejected, not silently rounded.
- `tests/engine.test.mjs`: real-snapshot and synthetic regression tests. `tests/ui.test.mjs` checks the example button and results in a simulated browser interface.

## Data
Saroma Community Bus (佐呂間町コミュニティ), timetable published by Jorudan Co., Ltd., via the [Hokkaido Open Data platform (HODA)](https://ckan.hoda.jp/dataset/gtfs-data). [Provider archive URL](https://ckan.hoda.jp/dataset/24d1dd70-5395-4d6b-b41f-0d83e8eabdb9/resource/be66e348-db27-423f-8668-8b90b828c871/download/saromacho_com.zip). [Feed and license record](https://www.transit.land/data/feeds/f-saromacho~com~zip~jp); [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted into a browser-oriented JSON format. Exact normalized stop names within 90 m are grouped; farther same-name stops stay separate. The importer preserves pickup and drop-off restrictions and flags the town routes whose published schedule includes reservations on some runs. Version 2.0, retrieved 2026-12-16 JST; advertised validity 2026-12-01 to 2027-05-31; individual service calendars and exceptions still apply. Original ZIP SHA-256: 8d04aaa427a37444b7c2f1b0cc5c8a3c71b397c54fa5303426dd5d8d40fbe19f. To ingest a new verified snapshot, run `python3 tools/import_gtfs.py path/to/source.zip all dist/saroma-202612.json` in a test copy, then check the dates, filename/version and all expected results before deployment. The timetable data is CC BY 4.0 as described above. No separate license has been applied to the source code.

