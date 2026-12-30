import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';

// Keep fractional glyph advances when measuring TeX metrics on Linux.
test.use({ launchOptions: { args: ['--font-render-hinting=none'] } });

test('browser regression suite', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(pathToFileURL('browser-check.html').href);
  await expect(page.locator('pre')).toContainText('Browser checks passed');
  expect(errors).toEqual([]);
});

test('inline math preserves font sizes in the editor and examples', async ({ page }) => {
  await page.goto(pathToFileURL('playground.html').href);
  const inline = page.getByRole('checkbox', { name: 'Inline math' });
  const sizes = () =>
    page.locator(':is(.fm-field, #samples) math :is(mi, mn, mo)').evaluateAll((glyphs) =>
      glyphs.map((glyph) => getComputedStyle(glyph).fontSize),
    );
  await expect(page.locator('.fm-field mfrac')).toBeVisible();
  const original = await sizes();
  await inline.check();
  expect(await sizes()).toEqual(original);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const zoomed = await sizes();
  expect(zoomed).not.toEqual(original);
  await inline.uncheck();
  expect(await sizes()).toEqual(zoomed);
});

test('inline math preserves LaTeX and undo history', async ({ page }) => {
  await page.goto(pathToFileURL('playground.html').href);
  const inline = page.getByRole('checkbox', { name: 'Inline math' });
  const output = page.locator('#output');
  const initial = await output.textContent();
  const series = page.getByRole('button', { name: /Geometric series/ });
  await series.click();
  const latex = await output.textContent();
  await expect(page.locator('.fm-field munderover')).toHaveCount(1);
  await inline.check();
  await expect(page.locator('.fm-field msubsup')).toHaveCount(1);
  await expect(series.locator('msubsup')).toHaveCount(1);
  await expect(output).toHaveText(latex);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(output).toHaveText(initial);
  await expect(page.locator('.fm-field math')).toHaveAttribute('display', 'inline');
  await inline.uncheck();
  await expect(page.locator('.fm-field math')).toHaveAttribute('display', 'block');
  await expect(series.locator('munderover')).toHaveCount(1);
});

test('keyboard and pointer editing', async ({ page }) => {
  await page.goto(pathToFileURL('playground.html').href);
  const output = page.locator('#output');
  await page.getByRole('button', { name: 'New formula' }).click();
  await page.keyboard.type('\\fr');
  await page.keyboard.press('Enter');
  await page.keyboard.type('a');
  await page.keyboard.press('Tab');
  await page.keyboard.type('b');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('c');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.type('\\sq');
  await page.keyboard.press('Enter');
  await page.keyboard.type('z');
  await expect(output).toHaveText('\\frac{a}{b}\\sqrt{zc}');
  const slot = page.locator('.fm-field [data-row="0,1"]');
  const rect = await slot.boundingBox();
  await page.mouse.click(rect.x + 1, rect.y + rect.height / 2);
  await page.keyboard.type('y');
  await expect(output).toHaveText('\\frac{a}{yb}\\sqrt{zc}');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(output).toHaveText('\\frac{a}{b}\\sqrt{zc}');
});

test('dragging a column, deleting from the context menu and undoing', async ({ page }) => {
  await page.goto(pathToFileURL('playground.html').href);
  await page.getByRole('button', { name: /Rotation matrix/ }).click();
  const output = page.locator('#output');
  const initial = await output.textContent();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const center = async (index) => {
    const rect = await page.locator('.fm-field [data-row="0,' + index + '"]').boundingBox();
    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
  };
  await page.mouse.move(...(await center(0)));
  await page.mouse.down();
  const end = await center(2);
  await page.mouse.move(...end);
  await page.mouse.up();
  await expect(page.locator('.fm-field mtd.fm-selected')).toHaveCount(2);
  await page.mouse.click(...end, { button: 'right' });
  await page.locator('[data-grid-action="col-"]').click();
  await expect(output).toHaveText('\\begin{bmatrix}-\\sin\\theta \\\\ \\cos\\theta\\end{bmatrix}');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(output).toHaveText(initial);
});

test('a click past the bar exits the radical and plus adds a degree', async ({ page }) => {
  await page.goto(pathToFileURL('playground.html').href);
  await page.getByRole('button', { name: 'New formula' }).click();
  await page.getByRole('button', { name: 'Square root' }).click();
  await page.keyboard.type('123');
  const plus = page.getByRole('button', { name: 'Add root index' });
  const output = page.locator('#output');
  await expect(plus).toBeVisible();
  const caret = await page.locator('.fm-caret').boundingBox();
  await page.mouse.click(Math.round(caret.x + caret.width / 2) + 1, caret.y + caret.height / 2);
  await page.keyboard.type('7');
  await expect(output).toHaveText('\\sqrt{123}7');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await plus.click();
  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.keyboard.type('5');
  await page.keyboard.press('Tab');
  await page.keyboard.type('6');
  await expect(output).toHaveText('\\sqrt[4]{5123}67');
});

async function paintedBounds(math) {
  const png = await math.screenshot({ scale: 'css' });
  return math.evaluate(async (math, data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    let left = image.width,
      right = 0,
      top = image.height,
      bottom = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] >= 128) continue;
      const x = (i / 4) % image.width;
      const y = Math.floor(i / 4 / image.width);
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
    if (left >= right) throw new Error('No formula ink detected');
    const origin = math.getBoundingClientRect();
    return {
      left: Math.floor(origin.left) + left,
      right: Math.floor(origin.left) + right,
      top: Math.floor(origin.top) + top,
      bottom: Math.floor(origin.top) + bottom,
    };
  }, png.toString('base64'));
}

test('the painted radical follows the TeX baseline in both styles', async ({ page }) => {
  await page.goto(pathToFileURL('playground.html').href);
  await page.locator('#editSource').click();
  await page.locator('#source').fill(String.raw`\sqrt{x}`);
  await page.locator('#editSource').click();
  await page.addStyleTag({ content: '.fm-field { font-size: 80px } .fm-caret { display: none }' });
  const math = page.locator('.fm-field math');
  await page.evaluate(() => document.fonts.ready);
  for (const inline of [false, true]) {
    await page.getByRole('checkbox', { name: 'Inline math' }).setChecked(inline);
    const { top, bottom } = await paintedBounds(math);
    const baseline = await math
      .locator('mspace')
      .first()
      .evaluate((el) => el.getBoundingClientRect().top);
    const depth = inline ? 0.2355 : 0.1865;
    // The small sign spans one em. TeX reserves another 0.048em above the ink.
    expect(Math.abs(baseline - top - 80 * (1 - depth))).toBeLessThan(2);
    expect(Math.abs(bottom - baseline - 80 * depth)).toBeLessThan(2);
  }
});

test('identity matrix entries are centered between the painted parentheses', async ({ page }) => {
  await page.goto(pathToFileURL('playground.html').href);
  await page.locator('#editSource').click();
  await page.locator('#source').fill(String.raw`\begin{pmatrix}1&0&0\\0&1&0\\0&0&1\end{pmatrix}`);
  await page.locator('#editSource').click();
  await page.addStyleTag({ content: '.fm-field { font-size: 64px } .fm-caret { display: none }' });
  const math = page.locator('.fm-field math');
  await expect(math.locator('mn')).toHaveCount(9);
  await page.evaluate(() => document.fonts.ready);
  for (const inline of [false, true]) {
    await page.getByRole('checkbox', { name: 'Inline math' }).setChecked(inline);
    // A 0.84em / 0.36em row strut centered on the 0.25em math axis
    // puts the middle row's baseline 0.01em above the outer baseline.
    const baselines = await math.evaluate((math) => {
      const base = math.querySelector('mspace').getBoundingClientRect().top;
      const em = parseFloat(getComputedStyle(math).fontSize);
      return Array.from(
        math.querySelectorAll('mtd:first-child > [data-row] > mspace:first-child'),
        (marker) => (marker.getBoundingClientRect().top - base) / em,
      );
    });
    expect(baselines).toHaveLength(3);
    for (const [i, y] of baselines.entries()) {
      expect(Math.abs(y - ((i - 1) * 1.2 - 0.01))).toBeLessThan(0.02);
    }
    // MathML's layout rectangles were symmetric even when both assembled
    // parentheses were painted too far right. Measure the actual ink.
    const { left, right } = await paintedBounds(math);
    const middle = await math.locator('mn').nth(4).boundingBox();
    const offset = middle.x + middle.width / 2 - (left + right) / 2;
    expect(Math.abs(offset)).toBeLessThan(1.5);
  }
});
