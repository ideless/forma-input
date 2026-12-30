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
\usepackage{mathtools,extarrows}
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
const css = read('src/style.css').replace(
  /\.\/fonts\/[\w-]+\.otf/g,
  (font) => 'data:font/otf;base64,' + readFileSync('src/' + font).toString('base64'),
);

await compareInk(samples, css, output[0].code);

function percent(value) {
  return value === null ? 'n/a' : (100 * value).toFixed(2) + '%';
}

function summary(samples) {
  const scores = samples.map((s) => s.ink).filter((n) => n !== null).sort((a, b) => a - b);
  const mean = (values) => values.reduce((sum, n) => sum + n, 0) / values.length;
  const local = scores.length
    ? 'mean ' + percent(mean(scores)) + ' · p95 ' + percent(scores[Math.ceil(scores.length * 0.95) - 1]) +
      ' · max ' + percent(scores.at(-1))
    : 'n/a';
  return 'Local (' + scores.length + '/' + samples.length + ') · ' + local +
    '\nWhole formula · mean ' + percent(mean(samples.map((s) => s.globalInk)));
}

function show(tileSize, samples) {
  const list = document.querySelector('main');
  const group = document.querySelector('#group');
  const style = document.querySelector('#style');
  const sort = document.querySelector('#sort');
  const zoom = document.querySelector('dialog');
  zoom.onclick = () => zoom.close();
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

  function render() {
    list.replaceChildren();
    const visible = samples.filter(
      (s) =>
        s.display === (style.value === 'Display') &&
        (group.value === 'All groups' || s.group === group.value),
    );
    if (sort.checked) visible.sort((a, b) => (b.ink ?? -1) - (a.ink ?? -1));
    document.querySelector('output').textContent = summary(visible);
    for (const s of visible) {
      const row = document.createElement('article');
      const label = document.createElement('code');
      label.textContent = s.number + '  ' + s.tex;
      const score = document.createElement('small');
      score.textContent = percent(s.ink) + ' max local · ' + percent(s.globalInk) + ' whole formula';
      label.append(score);
      const math = forma.renderLatex(s.tex, s.display);
      const reference = document.createElement('span');
      reference.append(image(s.image, 16 + s.ascent * 80, 'LuaLaTeX rendering of ' + s.tex));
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
        zoom.querySelector('code').textContent =
          s.tex + ' · ' + score.textContent +
          (s.tile ? ' · ' + s.tile.coverage.toFixed(1) + ' px combined ink' : '');
        zoom.showModal();
      };
      row.append(label, math, reference, button);
      row.dataset.width = s.width;
      row.dataset.ascent = s.ascent;
      row.dataset.depth = s.depth;
      list.append(row);
    }
    measure();
  }
  function measure() {
    const dimensions = (box) =>
      ['width', 'ascent', 'depth'].map((key) => Number(box[key]).toFixed(3)).join(' / ') + ' em';
    for (const row of list.children) {
      const math = row.querySelector('math');
      const em = parseFloat(getComputedStyle(math).fontSize);
      const bounds = math.firstElementChild.getBoundingClientRect();
      const baseline = math.querySelector('mspace').getBoundingClientRect().top;
      const width = bounds.width / em;
      const ascent = (baseline - bounds.top) / em;
      const depth = (bounds.bottom - baseline) / em;
      row.title =
        'Width / ascent / depth\nForma   ' +
        dimensions({ width, ascent, depth }) +
        '\nLuaLaTeX   ' +
        dimensions(row.dataset) +
        '\nWidth difference   ' +
        percent(width / Number(row.dataset.width) - 1);
    }
  }
  document.querySelector('header').onchange = render;
  render();
  document.fonts.ready.then(measure);
  new ResizeObserver(measure).observe(list);
}

const html = `<!doctype html><meta charset="utf-8"><title>Forma and LaTeX</title>
<style>${css}
body{margin:0;color:#172438;font:14px system-ui;display:grid;min-width:1100px;
  grid-template-columns:270px repeat(3,1fr);column-gap:16px}
main,article,header{display:grid;grid-column:1/-1;grid-template-columns:subgrid}
header{position:sticky;top:0;background:#eff4fb;z-index:1;font-weight:600}
header span{font-size:16px}
small,output{display:block;font:13px/1.5 system-ui;color:#425675;margin-top:4px}
output{white-space:pre-line}
select{padding:5px;margin-right:8px;background:white;border:1px solid #bccadf;border-radius:5px}
article,header{align-items:baseline;padding:12px 24px;border-bottom:1px solid #dee4ef}
article{font-size:clamp(16px,calc((100vw - 390px) / 47),30px);color:black}
article:hover{background:#f7faff}
article>*{justify-self:start}
article>math{width:max-content}
article img{margin-left:-0.2em}
article code{align-self:center}
button{border:0;padding:0;background:none;font:inherit;cursor:zoom-in}
button:focus-visible img{outline:2px solid #2465bf}
label{display:block;margin-top:8px;font-size:13px}
dialog{max-width:92vw;padding:24px;border:0;border-radius:8px;cursor:zoom-out}
dialog canvas{display:block;max-width:100%;margin:16px auto}
dialog::backdrop{background:#10203077}
.blue{color:#0056cb}
.orange{color:#bf4800}
.purple{color:#8c24bd}
code{font:13px/1.4 monospace;color:#425675;overflow-wrap:anywhere;white-space:pre-wrap}
</style>
<header><div><select aria-label="Math style" id="style"><option>Display</option><option>Inline</option></select>
<select aria-label="Formula group" id="group"><option>All groups</option></select>
<label><input type="checkbox" id="sort"> Largest local differences first</label></div>
<span>Forma<small>New Computer Modern Book · live MathML</small>
<small>${TILE_SIZE} × ${TILE_SIZE} px tiles centered on ink · ≥ ${MIN_INK} px combined ink</small></span>
<span>LuaLaTeX<small>Hover for width, ascent and depth</small><small>1 px blur · 1 px spatial tolerance</small></span>
<span>Overlay · click to enlarge<small><b class="blue">Forma</b> · <b class="orange">LuaLaTeX</b> · black matches within 1 px</small>
<output title="Local scores use the worst qualifying tile per formula. The 95th percentile uses nearest rank. Whole-formula scores include all ink."></output></span></header>
<dialog><code></code><canvas aria-label="Enlarged overlay"></canvas><small><b class="purple">Worst tile (${TILE_SIZE} × ${TILE_SIZE} px)</b> · <b class="blue">Forma</b> · <b class="orange">LuaLaTeX</b> · black matches within 1 px · click or press Esc to close</small></dialog>
<main></main><script>${output[0].code.replaceAll('</script', '<\\/script')}</script>
<script>${percent}
${summary}
(${show})(${TILE_SIZE}, ${JSON.stringify(samples).replaceAll('<', '\\u003c')})</script>
<!-- ${read('src/fonts/README-New-Computer-Modern.txt')}
${read('src/fonts/GUST-FONT-LICENSE.txt')}-->`;
mkdirSync('playwright-report', { recursive: true });
const report = 'playwright-report/latex.html';
writeFileSync(report, html);
console.log(samples.length + ' comparisons with 1 px spatial tolerance in ' + report);
console.log(summary(samples));
