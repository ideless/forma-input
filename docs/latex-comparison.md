# Comparing Forma Input with LuaLaTeX

Install the project dependencies with `npm ci` and Chromium with `npx playwright install chromium`. The reference renderer also requires TeX Live with LuaLaTeX, unicode-math, mathtools, extarrows and braket, plus Poppler’s `pdftocairo`.

Run `npm run compare:latex` from the repository root to generate `playwright-report/latex.html`.

Open the offline report in Chrome to compare each [sample formula](../tests/latex-formulas.txt) in display and inline styles. Forma Input and 10pt LuaLaTeX use the same bundled New Computer Modern Math Book and New Computer Modern 10 Book fonts. Click an overlay to enlarge it. Black marks ink matched within 1 px, blue marks excess Forma Input ink and orange marks excess LuaLaTeX ink.

**Font smoothing on macOS.** The [benchmark](../tests/compare-latex.mjs) sets `-webkit-font-smoothing: antialiased` on Forma Input formulas in both the Chromium screenshots and the offline report. Chromium’s default smoothing can make strokes heavier than those in Poppler’s reference images. The score counts that extra pixel coverage as excess Forma Input ink even when the glyphs line up. In one macOS run across 406 comparisons, the mean whole-formula difference was 0.91% with default smoothing and 0.14% with `antialiased`. Keep this setting fixed when comparing runs. The published stylesheet leaves smoothing to the host app.

**Max local ink difference** scores each formula by its worst qualifying tile. Forma Input and LuaLaTeX share a left origin and baseline at 80 pixels per em. After a 1 px blur, every pixel with nonzero coverage in either image centers an 80 × 80 px square in both images. These squares overlap. Adding transparent padding to both images leaves the score unchanged. Pixels beyond any edge count as transparent.

The **1 px spatial tolerance** applies after the blur. For each pixel in each rendering, count only the coverage exceeding the strongest match in the other rendering at the same position or one pixel up, down, left or right. Diagonals are outside the radius. Matching crosses tile boundaries and can reuse a neighboring pixel, so small stroke thickness changes can also be forgiven.

Ignore tiles with less than **64 fully opaque pixels** of combined ink across both images (1% of one tile’s area). For each remaining tile, divide the unmatched ink from both images by their original combined coverage after blur. A missing mark can score 100%. If no tile qualifies, the report shows **n/a** and excludes that formula from local statistics. The whole-formula score uses the same ratio across the entire image, including sparse areas.

Track **p95** (the nearest-rank 95th percentile of local scores) for regressions across the suite. Use the maximum to find isolated defects and the whole-formula mean to track overall agreement. Lower is better. The report summarizes the visible formulas, while the command line summarizes both styles together. Sort by largest local difference and click an overlay to see the worst tile outlined in purple. Hover over a row for width, ascent and depth in em. Pixel scores are sensitive to antialiasing, so inspect overlays before judging visual severity.
