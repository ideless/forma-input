import { chromium } from '@playwright/test';

export const TILE_SIZE = 80; // One em at the benchmark resolution.
export const MIN_INK = TILE_SIZE ** 2 * 0.01; // Combined coverage in opaque pixels.

// The two RGBA buffers share a padded top-left origin. Pixels outside the
// canvas contribute zero to both sums, so edge tiles need no extra allocation.
export function localInkDifference(a, b, width, height, size, minInk = MIN_INK, overlay) {
  // A Euclidean radius of 1 px includes the four direct neighbors. Match
  // across tile boundaries, but never wrap from one image row to the next.
  function nearby(image, j, x, y) {
    return Math.max(
      image[j],
      x > 0 ? image[j - 4] : 0,
      x + 1 < width ? image[j + 4] : 0,
      y > 0 ? image[j - width * 4] : 0,
      y + 1 < height ? image[j + width * 4] : 0,
    );
  }

  // Prefix sums let us measure overlapping squares in constant time each.
  const stride = width + 1;
  const totals = new Float64Array(stride * (height + 1));
  const differences = new Float64Array(totals.length);
  for (let y = 0; y < height; y++) {
    let total = 0;
    let difference = 0;
    for (let x = 0; x < width; x++) {
      const j = 4 * (y * width + x) + 3;
      total += a[j] + b[j];
      // Only the larger coverage can have unmatched ink at this pixel.
      let diff = 0;
      if (a[j] > b[j]) diff = Math.max(0, a[j] - nearby(b, j, x, y));
      if (b[j] > a[j]) diff = -Math.max(0, b[j] - nearby(a, j, x, y));
      difference += Math.abs(diff);
      if (overlay) {
        const alpha = Math.max(a[j], b[j]);
        const weight = alpha ? Math.abs(diff) / alpha : 0;
        overlay[j - 3] = diff < 0 ? 246 * weight : 0;
        overlay[j - 2] = (diff < 0 ? 94 : 100) * weight;
        overlay[j - 1] = diff > 0 ? 255 * weight : 0;
        overlay[j] = alpha;
      }
      const i = (y + 1) * stride + x + 1;
      totals[i] = totals[i - stride] + total;
      differences[i] = differences[i - stride] + difference;
    }
  }

  function sum(table, x, y) {
    const left = Math.max(0, x);
    const right = Math.min(width, x + size);
    const top = Math.max(0, y) * stride;
    const bottom = Math.min(height, y + size) * stride;
    return table[bottom + right] - table[bottom + left] - table[top + right] + table[top + left];
  }

  // Center a square on every nontransparent pixel in either rendering.
  // A shared translation moves every candidate by the same amount.
  let ink = null;
  let tile = null;
  const half = Math.floor(size / 2);
  for (let cy = 0; cy < height; cy++) {
    for (let cx = 0; cx < width; cx++) {
      const alpha = 4 * (cy * width + cx) + 3;
      if (!a[alpha] && !b[alpha]) continue;
      const x = cx - half;
      const y = cy - half;
      const total = sum(totals, x, y);
      if (total < minInk * 255) continue;
      const score = sum(differences, x, y) / total;
      if (ink === null || score > ink) {
        ink = score;
        tile = { x, y, coverage: total / 255 };
      }
    }
  }
  const globalInk = totals.at(-1) ? differences.at(-1) / totals.at(-1) : 0;
  return { ink, tile: ink ? tile : null, globalInk };
}

// Compare the two rasterizations at the same scale, left origin and baseline.
// Pack a batch into one transparent screenshot to avoid one capture per formula.
export async function compareInk(samples, css, script) {
  // Chromium can clip a stretched MathML brace at a 256px paint tile edge.
  // Keep the full width of each benchmark formula in one tile.
  const browser = await chromium.launch({
    args: ['--default-tile-width=2048', '--font-render-hinting=none'],
  });
  try {
    const page = await browser.newPage();
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: script });
    await page.addScriptTag({ content: localInkDifference.toString() });
    for (let i = 0; i < samples.length; i += 16) {
      const batch = samples.slice(i, i + 16);
      const boxes = await page.evaluate(
        layout,
        batch.map(({ image, ...metrics }) => metrics),
      );
      await page.setViewportSize({
        width: Math.max(...boxes.map((b) => b.width)),
        height: boxes.at(-1).bottom,
      });
      const png = await page.screenshot({ omitBackground: true });
      const comparisons = await page.evaluate(compare, {
        boxes,
        tileSize: TILE_SIZE,
        minInk: MIN_INK,
        images: batch.map((s) => s.image),
        png: png.toString('base64'),
      });
      batch.forEach((sample, j) => Object.assign(sample, comparisons[j]));
    }
  } finally {
    await browser.close();
  }
}

async function layout(samples) {
  document.body.replaceChildren();
  document.body.style.margin = '0';
  const formulas = samples.map(({ tex, display }) => {
    const math = forma.renderLatex(tex, display);
    math.style.cssText = 'position:absolute;font-size:80px;width:max-content;margin:0;left:16px';
    document.body.append(math);
    return math;
  });
  await Promise.all([...document.fonts].map((font) => font.load()));
  const bounds = formulas.map((math) => {
    const { top, bottom, width } = math.getBoundingClientRect();
    const baseline = math.querySelector('mspace').getBoundingClientRect().top;
    return { width, ascent: baseline - top, depth: bottom - baseline };
  });
  let y = 0;
  return samples.map((sample, i) => {
    const box = bounds[i];
    // The reference has 16px (2pt) of padding. Extend the shared canvas
    // if the browser's box is larger, without scaling or recentering either.
    const extra = Math.max(0, Math.ceil(box.ascent - sample.ascent * 80));
    const baseline = 16 + extra + sample.ascent * 80;
    const width = 32 + Math.ceil(Math.max(box.width, sample.width * 80));
    const height = 16 + Math.ceil(baseline + Math.max(box.depth, sample.depth * 80));
    formulas[i].style.top = y + baseline - box.ascent + 'px';
    const top = y;
    y += height;
    return { top, bottom: y, width, height, baseline, extra };
  });
}

async function compare({ boxes, images, png, tileSize, minInk }) {
  async function decode(data) {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    return image;
  }
  const sheet = await decode(png);
  return Promise.all(
    boxes.map(async ({ top, width, height, baseline, extra }, index) => {
      const ref = await decode(images[index]);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      // Slightly soften antialiasing differences between Chromium and Poppler.
      function coverage(source, y) {
        ctx.clearRect(0, 0, width, height);
        ctx.filter = 'blur(1px)';
        ctx.drawImage(source, 0, y);
        return ctx.getImageData(0, 0, width, height).data;
      }
      const a = coverage(sheet, -top);
      const b = coverage(ref, extra);
      const overlay = ctx.createImageData(width, height);
      const scores = localInkDifference(a, b, width, height, tileSize, minInk, overlay.data);
      ctx.putImageData(overlay, 0, 0);
      return {
        ...scores,
        overlay: canvas.toDataURL().split(',')[1],
        baseline,
      };
    }),
  );
}
