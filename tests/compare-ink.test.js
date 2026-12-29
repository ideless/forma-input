import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localInkDifference, MIN_INK, TILE_SIZE } from './compare-ink.mjs';

function compare(width, height, pixels) {
  const a = new Uint8ClampedArray(width * height * 4);
  const b = new Uint8ClampedArray(a.length);
  for (const [x, y, forma, reference] of pixels) {
    const alpha = 4 * (y * width + x) + 3;
    a[alpha] = forma;
    b[alpha] = reference;
  }
  return localInkDifference(a, b, width, height, TILE_SIZE);
}

// An 8 × 8 patch at full opacity contributes 64 pixels of coverage.
function patch(x, y, a, b) {
  return Array.from({ length: 64 }, (_, i) => [x + i % 8, y + Math.floor(i / 8), a, b]);
}

test('distinguish an unscored region from a perfect match', () => {
  assert.deepEqual(compare(1, 1, []), { ink: null, tile: null, globalInk: 0 });
  assert.deepEqual(compare(1, 1, [[0, 0, 0, 1]]), { ink: null, tile: null, globalInk: 1 });
  assert.deepEqual(compare(8, 8, patch(0, 0, 255, 255)), { ink: 0, tile: null, globalInk: 0 });
});

test('a missing mark keeps its local score across grid boundaries and extra padding', () => {
  for (const offset of [0, 1, 37, 76, 80]) {
    const result = compare(170 + offset, 90 + offset, [
      ...patch(offset, offset, 255, 0),
      ...patch(offset + 85, offset, 255, 255),
    ]);
    assert.equal(result.ink, 1);
    assert.equal(result.globalInk, 1 / 3);
    assert.deepEqual(result.tile, { x: offset - 40, y: offset - 40, coverage: MIN_INK });
  }
});

test('use combined coverage and ignore a worse tile just below the cutoff', () => {
  const corner = patch(80, 80, 0, 255);
  const pixels = [...patch(0, 0, 153, 102), ...corner];
  assert.equal(compare(88, 88, pixels).ink, 1);
  corner[0][3]--;
  const result = compare(88, 88, pixels);
  assert.equal(result.ink, 0.2);
  assert.equal(result.tile.coverage, MIN_INK);
});

test('shifting a stroke farther increases the score equally in either direction', () => {
  for (const shift of [1, 2, 4, 8]) {
    const pixels = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8 + shift; x++) {
        pixels.push([x, y, x < 8 ? 255 : 0, x >= shift ? 255 : 0]);
      }
    }
    const forward = compare(16, 8, pixels);
    const reverse = compare(16, 8, pixels.map(([x, y, a, b]) => [x, y, b, a]));
    assert.deepEqual(forward, reverse);
    assert.equal(forward.ink, (shift - 1) / 8);
    assert.equal(forward.globalInk, (shift - 1) / 8);
  }
});

test('match vertical neighbors, excluding diagonals and row wraparound', () => {
  assert.equal(compare(2, 2, [[0, 0, 255, 0], [0, 1, 0, 255]]).globalInk, 0);
  assert.equal(compare(2, 2, [[0, 0, 255, 0], [1, 1, 0, 255]]).globalInk, 1);
  assert.equal(compare(3, 2, [[2, 0, 255, 0], [0, 1, 0, 255]]).globalInk, 1);
});

test('only excess opacity beyond the best nearby match is colored and scored', () => {
  const a = Uint8ClampedArray.of(0, 0, 0, 200, 0, 0, 0, 0);
  const b = Uint8ClampedArray.of(0, 0, 0, 0, 0, 0, 0, 100);
  const overlay = new Uint8ClampedArray(8);
  const result = localInkDifference(a, b, 2, 1, TILE_SIZE, 1, overlay);
  assert.equal(result.ink, 1 / 3);
  assert.equal(result.globalInk, 1 / 3);
  assert.deepEqual([...overlay], [0, 50, 128, 200, 0, 0, 0, 100]);
});
