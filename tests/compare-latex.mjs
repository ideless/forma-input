// Run from the repository root with Playwright Chromium, TeX Live and Poppler (pdftocairo) installed.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, copyFileSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { compareInk, MIN_INK, TILE_SIZE } from './compare-ink.mjs';

const read = (path) => readFileSync(path, 'utf8');
const cases = [];
let group;
for (const line of read('tests/latex-formulas.txt').split(/\r?\n/)) {
  if (line.startsWith('# ')) group = line.slice(2);
  else if (line) cases.push({ group, tex: line, number: cases.length + 1 });
}
const samples = [true, false].flatMap((display) => cases.map((c) => ({ ...c, display })));
const cwd = mkdtempSync(join(tmpdir(), 'forma-tex-'));
try {
  const preamble = String.raw`\usepackage[mathbf=sym]{unicode-math}
\setmainfont[IgnoreFontspecFile]{NewCM10-Book.otf}
\setmathfont{NewCMMath-Book.otf}
% Use the embedded bold italic alphabet. The legacy mapstochar slot
% in mathtools is a digit in Unicode fonts, so draw the vertical bar.
\renewcommand{\boldsymbol}[1]{\symbfit{#1}}
\renewcommand{\mapstochar}{\mathrel{\mkern1mu\vrule height.51em depth.01em width.048em\mkern-1mu}}`;
  // Give each TeX box a page of its own with 2pt for overhanging ink.
  const doc = String.raw`\documentclass{article}
\usepackage{mathtools,extarrows,braket}
${preamble}
\hoffset=-1in \voffset=-1in
\begin{document}
\newcommand{\sample}[1]{\setbox0=\hbox{$#1$}%
\typeout{BOX \the\wd0 \the\ht0 \the\dp0}%
\pagewidth=\dimexpr\wd0+4pt\relax
\pageheight=\dimexpr\ht0+\dp0+4pt\relax
\shipout\vbox{\kern2pt\hbox{\kern2pt\box0}}\stepcounter{page}}
`;
  const lines = samples.map(
    ({ tex, display }) => '\\sample{' + (display ? '\\displaystyle ' : '') + tex + '}',
  );
  writeFileSync(join(cwd, 'formulas.tex'), doc + lines.join('\n') + '\n\\end{document}');
  const run = (command, args) => execFileSync(command, args, { cwd, encoding: 'utf8' });
  for (const font of ['NewCM10-Book.otf', 'NewCMMath-Book.otf'])
    copyFileSync('src/fonts/' + font, join(cwd, font));
  const log = run('lualatex', [
    '-no-shell-escape',
    '-interaction=nonstopmode',
    '-halt-on-error',
    'formulas.tex',
  ]);
  if (log.includes('Missing character:')) throw new Error('Missing glyph in LuaLaTeX reference');
  const boxes = [...log.matchAll(/BOX ([\d.]+)pt([\d.]+)pt([\d.]+)pt/g)];
  // 578.16 dpi gives exactly 80 pixels per 10pt em.
  run('pdftocairo', ['-png', '-transp', '-r', '578.16', 'formulas.pdf', 'formula']);
  if (boxes.length !== samples.length) throw new Error('Expected one TeX box per formula');
  samples.forEach((sample, i) => {
    const page = String(i + 1).padStart(String(samples.length).length, '0');
    sample.image = readFileSync(join(cwd, 'formula-' + page + '.png')).toString('base64');
    sample.width = Number(boxes[i][1]) / 10;
    sample.ascent = Number(boxes[i][2]) / 10;
    sample.depth = Number(boxes[i][3]) / 10;
  });
} finally {
  rmSync(cwd, { recursive: true });
}

const [{ output }] = await build({
  build: { write: false, lib: { entry: 'src/index.ts', name: 'forma', formats: ['iife'] } },
});
const formaCss = read('src/style.css').replace(
  /\.\/fonts\/[\w-]+\.otf/g,
  (font) => 'data:font/otf;base64,' + readFileSync('src/' + font).toString('base64'),
);
// On macOS, Chromium's default smoothing adds stroke coverage that the
// benchmark counts as excess ink against Poppler. Keep this out of the package CSS.
const css = `${formaCss}
.fm-math { -webkit-font-smoothing: antialiased; }`;

await compareInk(samples, css, output[0].code);

function percent(value) {
  return value === null ? 'n/a' : (100 * value).toFixed(2) + '%';
}

function metrics(samples) {
  const scores = samples.map((s) => s.ink).filter((n) => n !== null).sort((a, b) => a - b);
  const mean = (values) => values.reduce((sum, n) => sum + n, 0) / values.length;
  return {
    count: scores.length,
    local: scores.length ? percent(mean(scores)) : 'n/a',
    p95: percent(scores[Math.ceil(scores.length * 0.95) - 1] ?? null),
    max: percent(scores.at(-1) ?? null),
    whole: percent(mean(samples.map((s) => s.globalInk))),
  };
}

function show(tileSize, samples) {
  const list = document.querySelector('main');
  const controls = document.querySelector('form');
  const group = document.querySelector('#group');
  const sort = document.querySelector('#sort');
  const zoom = document.querySelector('#zoom');
  const guide = document.querySelector('#guide');
  document.querySelector('#help').onclick = () => guide.showModal();
  for (const dialog of [zoom, guide]) {
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclick = (event) => {
      if (event.target === dialog) dialog.close();
    };
  }
  zoom.querySelector('canvas').onclick = () => zoom.close();
  for (const name of new Set(samples.map((s) => s.group))) group.add(new Option(name));

  function image(data, baseline, alt) {
    const img = new Image();
    img.alt = alt;
    img.onload = () => {
      img.style.width = img.naturalWidth / 80 + 'em';
      img.style.verticalAlign = (baseline - img.naturalHeight) / 80 + 'em';
    };
    img.src = 'data:image/png;base64,' + data;
    return img;
  }

  function difference(text, element = document.createElement('span')) {
    element.textContent = text;
    element.classList.toggle('high-difference', parseFloat(text) > 10);
    return element;
  }

  function score(value, label) {
    const cell = difference(percent(value));
    cell.classList.add('score');
    cell.dataset.label = label;
    cell.style.setProperty('--score', percent(value ?? 0));
    return cell;
  }

  function render() {
    list.replaceChildren();
    const display = controls.elements.mathStyle.value === 'Display';
    const visible = samples.filter(
      (s) => s.display === display && (!group.value || s.group === group.value),
    );
    if (sort.value) visible.sort((a, b) => (b[sort.value] ?? -1) - (a[sort.value] ?? -1));
    const stats = metrics(visible);
    for (const field of document.querySelectorAll('output [data-stat]')) {
      difference(stats[field.dataset.stat], field);
    }
    document.querySelector('#total').textContent = visible.length;
    document.querySelector('#coverage').textContent =
      stats.count === visible.length ? '' : stats.count + ' with local scores';
    for (const s of visible) {
      const row = document.createElement('article');
      const label = document.createElement('div');
      label.className = 'source';
      const number = document.createElement('span');
      number.textContent = s.number;
      const code = document.createElement('code');
      code.textContent = s.tex;
      label.append(number, code);
      const views = document.createElement('div');
      views.className = 'views';
      const math = forma.renderLatex(s.tex, s.display);
      const reference = image(s.image, 16 + s.ascent * 80, 'LuaLaTeX rendering of ' + s.tex);
      const overlay = image(s.overlay, s.baseline, 'Enlarge comparison for ' + s.tex);
      const button = document.createElement('button');
      button.append(overlay);
      button.onclick = async () => {
        await overlay.decode();
        const canvas = zoom.querySelector('canvas');
        // A square centered near an edge can extend past any side of the image.
        const pad = Math.ceil(tileSize / 2);
        canvas.width = overlay.naturalWidth + 2 * pad;
        canvas.height = overlay.naturalHeight + 2 * pad;
        const ctx = canvas.getContext('2d');
        ctx.translate(pad, pad);
        ctx.drawImage(overlay, 0, 0);
        if (s.tile) {
          ctx.strokeStyle = '#8c24bd';
          ctx.lineWidth = 2;
          ctx.strokeRect(s.tile.x + 1, s.tile.y + 1, tileSize - 2, tileSize - 2);
        }
        zoom.querySelector('code').textContent = s.tex;
        zoom.querySelector('p').replaceChildren(
          difference(percent(s.ink)), ' max local · ',
          difference(percent(s.globalInk)), ' whole formula',
          s.tile ? ' · ' + s.tile.coverage.toFixed(1) + ' px combined ink' : '',
        );
        zoom.querySelector('.tile').hidden = !s.tile;
        zoom.showModal();
      };
      for (const [name, content] of [
        ['Forma Input', math],
        ['LuaLaTeX', reference],
        ['Overlay', button],
      ]) {
        const cell = document.createElement('div');
        cell.dataset.label = name;
        cell.append(content);
        views.append(cell);
      }
      row.append(label, views, score(s.ink, 'Max local'), score(s.globalInk, 'Whole'));
      row.dataset.width = s.width;
      row.dataset.ascent = s.ascent;
      row.dataset.depth = s.depth;
      list.append(row);
    }
    document.fonts.ready.then(measure);
  }

  function measure() {
    const dimensions = (box) =>
      ['width', 'ascent', 'depth'].map((key) => Number(box[key]).toFixed(3)).join(' / ') + ' em';
    // Size each triplet together. Only oversized formulas need stacked comparisons.
    const sizes = [];
    for (const row of list.children) {
      const views = row.querySelector('.views');
      const math = row.querySelector('math');
      const em = parseFloat(getComputedStyle(math).fontSize);
      const bounds = math.firstElementChild.getBoundingClientRect();
      const baseline = math.querySelector('mspace').getBoundingClientRect().top;
      const width = bounds.width / em;
      const ascent = (baseline - bounds.top) / em;
      const depth = (bounds.bottom - baseline) / em;
      row.title =
        'Width / ascent / depth\nForma Input   ' +
        dimensions({ width, ascent, depth }) +
        '\nLuaLaTeX   ' +
        dimensions(row.dataset) +
        '\nWidth difference   ' +
        percent(width / Number(row.dataset.width) - 1);
      const available = views.clientWidth / 3 - 20;
      const extent = Math.max(width, Number(row.dataset.width)) + 0.5;
      const normal = parseFloat(getComputedStyle(views).fontSize);
      sizes.push({ views, extent, stack: extent * normal > available });
    }
    for (const { views, extent, stack } of sizes) {
      views.classList.toggle('stack', stack);
      views.style.setProperty('--extent', extent);
    }
  }
  controls.onchange = () => {
    render();
    window.scrollTo(0, 0);
  };
  render();
  new ResizeObserver(measure).observe(list);
}

const icon = 'data:image/svg+xml,' + encodeURIComponent(read('forma.svg'));
const legend = `<div class="legend">
  <span>Matched</span><span class="forma">Forma Input only</span><span class="tex">LuaLaTeX only</span>
</div>`;
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Forma Input · LaTeX comparison</title>
<link rel="icon" type="image/svg+xml" href="${icon}">
<style>${css}
${read('tests/latex-report.css')}</style>
<header><div class="wrap">
  <a class="brand" href="https://ideless.github.io/forma-input/" aria-label="Forma Input playground">
    <img src="${icon}" alt="">Forma Input
  </a>
  <h1>LaTeX comparison</h1>
  <button id="help" aria-label="Scoring guide">
    <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 9v5M10 6v.2"/></svg>
    <span>Scoring guide</span>
  </button>
</div></header>
<div class="wrap">
  <output aria-label="Summary for visible formulas">
    <span>Formulas<strong id="total"></strong><small id="coverage"></small></span>
    <span>Mean local<strong data-stat="local"></strong></span>
    <span>Local p95<strong data-stat="p95"></strong></span>
    <span>Max local<strong data-stat="max"></strong></span>
    <span>Mean whole<span class="detail"> formula</span><strong data-stat="whole"></strong></span>
  </output>
  <section aria-label="Formula comparisons">
    <div class="sticky">
      <form>
        <div class="switch" role="radiogroup" aria-label="Math style">
          <label><input type="radio" name="mathStyle" value="Display" checked><span>Display</span></label>
          <label><input type="radio" name="mathStyle" value="Inline"><span>Inline</span></label>
        </div>
        <select aria-label="Formula group" id="group"><option value="">All groups</option></select>
        <select aria-label="Sort by" id="sort">
          <option value="">Formula order</option>
          <option value="ink">Max local ↓</option>
          <option value="globalInk">Whole formula ↓</option>
        </select>
        ${legend}
      </form>
      <div class="columns">
        <div class="source"><span>#</span>LaTeX source</div>
        <div class="views"><div>Forma Input</div><div>LuaLaTeX</div><div>Overlay
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8" cy="8" r="5.6"/><path d="m12 12 5 5M8 5.5v5M5.5 8h5"/></svg>
        </div></div>
        <div>Max local</div><div>Whole</div>
      </div>
    </div>
    <main></main>
  </section>
</div>
<dialog id="guide" aria-labelledby="guide-title">
  <button aria-label="Close">×</button><h2 id="guide-title">Scoring guide</h2>
  <p>Forma Input uses live MathML. LuaLaTeX supplies the reference image. Both use New Computer Modern Book at 80 pixels per em, aligned on the left edge and baseline.</p>
  <p><b>Lower is better.</b> Scores measure unmatched ink after a 1 px blur and 1 px spatial tolerance. <b>Whole</b> counts unmatched ink across the entire formula.</p>
  <p><b>Max local</b> is the largest difference in any ${TILE_SIZE} × ${TILE_SIZE} px square centered on ink. Squares need at least ${MIN_INK} px of combined ink to count.</p>
  <p><b>Local p95</b> is the nearest-rank 95th percentile of these maxima. The summary covers the visible formulas. Local statistics exclude formulas without qualifying squares.</p>
  <p>Hover over a row for dimensions in em. Select an overlay to inspect the worst square.</p>
  ${legend}
</dialog>
<dialog id="zoom" aria-label="Overlay detail">
  <button aria-label="Close">×</button><code></code><p></p>
  <canvas aria-label="Enlarged overlay"></canvas>
  <footer>${legend}<span class="tile">Worst tile · ${TILE_SIZE} × ${TILE_SIZE} px</span></footer>
</dialog>
<script>${output[0].code.replaceAll('</script', '<\\/script')}</script>
<script>${percent}
${metrics}
(${show})(${TILE_SIZE}, ${JSON.stringify(samples).replaceAll('<', '\\u003c')})</script>
<!-- ${read('src/fonts/README-New-Computer-Modern.txt')}
${read('src/fonts/GUST-FONT-LICENSE.txt')}-->`;
mkdirSync('playwright-report', { recursive: true });
const report = 'playwright-report/latex.html';
writeFileSync(report, html);
console.log(samples.length + ' comparisons with 1 px spatial tolerance in ' + report);
const stats = metrics(samples);
console.log(
  'Local (' + stats.count + '/' + samples.length + ') · mean ' + stats.local +
  ' · p95 ' + stats.p95 + ' · max ' + stats.max + '\nWhole formula · mean ' + stats.whole,
);
