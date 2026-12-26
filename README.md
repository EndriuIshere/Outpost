# Outpost Chess

A free chess site in plain HTML, CSS and JavaScript. No build step, no accounts, nothing to install.

**Run it:** double-click `index.html`, or serve the folder with `python3 -m http.server` and open the address it prints.

| Path | What it does |
| --- | --- |
| `vendor/stockfish/` | Stockfish 19 (lite), used for reviews, analysis, hints and endgame drills |
| `js/core.js`, `js/engine.js` | Rules of chess, and a built-in engine that plays the birds and steps in if Stockfish cannot load |
| `js/pool.js` | Runs the engine in web workers, several at once for reviews |
| `js/review.js` | Move grades, accuracy, and the written explanations |
| `js/coach.js` | The bird that comments a review: voices, speech bubble, choice of coach |
| `js/board.js`, `js/pieces.js` | Board, piece set, bird opponents |
| `js/page-*.js` | One file per area of the site |
| `js/i18n.js`, `js/it.js` | Language switch (English, Italian), Italian piece letters, and the Italian texts |
| `js/openings.js`, `js/lessons.js`, `js/puzzles.js` | Content |
| `tools/` | Tests and generators. The site never loads these. |

**Languages:** the site follows the browser's language and can be switched from the sidebar or Settings. Fixed texts are
translated in `js/it.js`, keyed by the English wording; sentences with values in them hold both versions in `L(english, italian)`.

**Tests** (macOS includes the `jsc` shell; run from this folder):

    JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
    $JSC tools/test-core.js       # move generation against known counts, engine sanity
    $JSC tools/test-lessons.js    # every lesson answer is legal and good

`tools/click-test.js` presses every button at random in a local copy and lists errors; how to start it is at the top of the file.

**Publishing a change:** in `index.html`, change the `?v=` value everywhere, and upload `index.html` too. Browsers then fetch
all the new files at once instead of mixing them with saved old ones.

**More puzzles:** run `$JSC tools/gen-puzzles.js -- 600 >> tools/puzzles-raw.txt`, then `python3 tools/build-puzzles.py tools/puzzles-raw.txt`.
Check the result with `$JSC tools/test-puzzles.js` and delete any puzzle it reports.

**Stockfish licence:** Stockfish is free software under the GPL v3. If you publish or share this site, keep
`vendor/stockfish/NOTICE.txt` and `Copying.txt` with it. To update it, unpack a newer `stockfish` package from npm
and run `python3 tools/pack-stockfish.py <folder>`.

Everything you do is stored in your browser. Settings has a backup button.
