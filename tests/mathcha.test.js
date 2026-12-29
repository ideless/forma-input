import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Formula, commands, latex, parseLatex, search } from '../dist/index.js';
import { glyphs } from '../dist/latex.js';
import { dialogCommands, expandable } from '../dist/model.js';
import { calculate } from '../dist/polynomial.js';

const menu = readFileSync(new URL('./mathcha.tsv', import.meta.url), 'utf8')
  .trimEnd()
  .split('\n')
  .map((line) => {
    const [spellings, glyph, shift, shortcut] = line.split('\t');
    return { names: spellings.split(' '), glyph, expand: shift === '+', shortcut };
  });

test('every observed menu spelling ranks first and dispatches to an insertion or a dialog', () => {
  assert.equal(new Set(commands).size, commands.length);
  const names = new Set(menu.flatMap((r) => r.names));
  assert.equal(names.size, 2163);
  const matches = new Map();
  for (const name of names) {
    assert.ok(commands.includes(name), name);
    const results = search(name);
    assert.equal(results[0], name, name);
    matches.set(name, results);
    const f = new Formula('a');
    const action = f.command(name);
    if (dialogCommands.includes(name)) {
      assert.equal(action.dialog, name);
      assert.equal(f.value, 'a');
      continue;
    }
    assert.equal(action, undefined, name);
    assert.ok(f.canUndo, name);
    if (f.parent) f.type('b');
    const text = f.value;
    assert.notEqual(text, 'a', name);
    assert.equal(latex(parseLatex(text)), text, name);
    while (f.canUndo) f.history();
    assert.equal(f.value, 'a', name);
  }
  for (const { names, glyph } of menu) {
    if (!glyph) continue;
    // Repeated menu names may designate more than one glyph.
    for (const name of names) {
      const cmd = matches.get(name).find((n) => glyphs[n] === glyph);
      assert.ok(cmd, name + ' missing ' + glyph);
      const f = new Formula();
      f.command(cmd);
      assert.equal(glyphs[f.value.slice(1)] ?? f.value, glyph, cmd);
    }
  }
});

test('all Shift entries expose both editable rows and survive save and restore', () => {
  for (const { names, expand } of menu) {
    if (!expand) continue;
    for (const name of names) {
      assert.ok(expandable(name), name);
      const f = new Formula();
      f.command(name, true);
      assert.equal(f.parent.slots.length, 2, name);
      f.type('a');
      f.tab(1);
      f.type('b');
      f.tab(1);
      assert.deepEqual(f.cursor, { path: [], offset: 1 }, name);
      assert.deepEqual(parseLatex(f.value), f.state.root, name);
    }
  }
});

test('menu typing shortcuts, including continuations', () => {
  const seen = new Set();
  for (const { names, shortcut } of menu) {
    if (!shortcut) continue;
    for (const sequence of shortcut.split(' or ')) {
      // Both short and long right arrows advertise =>. Use the first.
      if (seen.has(sequence)) continue;
      seen.add(sequence);
      const f = new Formula();
      for (const ch of sequence) f.type(ch);
      const expected = new Formula();
      expected.command(names[0]);
      assert.equal(f.value, expected.value, sequence);
    }
  }
});

test('script pairing, overbrace labels, annotations, and one-sided delimiters', () => {
  const f = new Formula('x');
  f.command('power-index');
  f.type('2');
  f.tab(1);
  f.type('i');
  f.tab(1);
  assert.equal(f.value, 'x^{2}_{i}');
  f.all();
  f.command('overbrace');
  f.exit(1);
  f.type('^');
  f.type('a');
  assert.equal(f.value, '\\overbrace{x^{2}_{i}}^{a}');
  f.vertical(1);
  assert.deepEqual(f.cursor.path, [0, 0]);
  f.vertical(-1);
  assert.deepEqual(f.cursor.path, [0, 1]);
  f.set('');
  f.command('left.');
  f.type('a');
  f.command('right|');
  assert.equal(f.value, '\\left.a\\right|');
  assert.deepEqual(parseLatex(f.value), f.state.root);
  f.command('xmapsto', true);
  f.type('t');
  f.tab(1);
  f.type('s');
  assert.equal(f.value, '\\left.a\\right|\\xmapsto[s]{t}');
});

test('array alignment and borders survive import, editing and export', () => {
  const f = new Formula();
  f.command('array');
  f.grid('align-l');
  f.grid('rule-left');
  f.grid('rule-above');
  f.type('a');
  f.tab(1);
  f.grid('rule-right');
  f.type('b');
  f.tab(1);
  f.grid('rule-below');
  f.type('c');
  f.tab(1);
  f.type('d');
  assert.equal(f.value, '\\begin{array}{|lc|}\\hline a & b \\\\ c & d \\\\ \\hline \\end{array}');
  assert.equal(latex(parseLatex(f.value)), f.value);
  f.grid('col+');
  f.grid('row+');
  assert.equal(latex(parseLatex(f.value)), f.value);
  f.history();
  f.history();
  assert.equal(f.matrix.item.columns, '|lc|');
});

test('local calculation actions reject unsupported input before editing', () => {
  assert.equal(calculate('x^{2}-1', 'Factor'), '(x-1)(x+1)');
  assert.equal(calculate('\\left(x+2\\right)^{2}', 'Expand'), 'x^{2}+4x+4');
  assert.equal(calculate('x-x', 'Simplify'), '0');
  assert.equal(calculate('3t^{2}-2t', 'Differentiate', 't'), '6t-2');
  assert.equal(calculate('x', 'Integrate'), '\\frac{1}{2}x^{2}');
  assert.equal(calculate('x^{2}+3', 'Substitute', 'x', '5'), '28');
  for (const s of ['\\sin(x)', 'x^{10000}', '2*', 'x+', '9'.repeat(30)])
    assert.throws(() => calculate(s, 'Expand'));
});

test('inline drawing coordinates round trip without interpreting arbitrary TikZ', () => {
  const source =
    '\\begin{tikzpicture}[x=0.01cm,y=-0.01cm]\\draw[->](0,20) -- (80,100);\\end{tikzpicture}';
  assert.deepEqual(parseLatex(source), [source]);
  assert.throws(() => parseLatex(source.replace('80,100', 'injected')));
});

test('every editable menu slot accepts input and survives export, undo and redo', () => {
  for (const name of new Set(menu.flatMap((row) => row.names))) {
    const f = new Formula();
    if (f.command(name)) continue;
    for (const [index, item] of f.state.root.entries()) {
      if (typeof item === 'string') continue;
      for (let slot = 0; slot < item.slots.length; slot++) {
        const before = f.value;
        f.move({ path: [index, slot], offset: 0 });
        f.type('x');
        const after = f.value;
        assert.notEqual(after, before, name);
        assert.equal(latex(parseLatex(after)), after, name);
        f.history();
        assert.equal(f.value, before, name);
        f.history(true);
        assert.equal(f.value, after, name);
      }
    }
  }
});

test('plain arrows expand in place, tally marks stay atomic and division starts at the quotient', () => {
  for (const { names, expand } of menu) {
    if (!expand) continue;
    for (const name of names) {
      const f = new Formula();
      f.command(name);
      if (!name.startsWith('x') && !['leftarrow', 'rightarrow', 'to'].includes(name)) continue;
      const before = f.value;
      assert.equal(typeof f.state.root[0], 'string', name);
      f.expandArrow(0);
      const expanded = new Formula();
      expanded.command(name, true);
      assert.deepEqual(f.state, expanded.state, name);
      f.history();
      assert.equal(f.value, before, name);
    }
  }
  const f = new Formula();
  f.command('tallymarks');
  f.type('7');
  assert.equal(f.value, '\\tallymarks{5}7');
  assert.deepEqual(parseLatex(f.value), f.state.root);
  assert.throws(() => parseLatex('\\tallymarks{100}'));
  f.set('');
  f.command('longdivision');
  assert.equal(f.parent.slots.length, 5);
  assert.deepEqual(f.cursor.path, [0, 1]);
  f.type('q');
  f.tab(1);
  f.type('x');
  assert.equal(f.value, '\\longdivision{}{q}{}{}{}x');
});

test('local references follow a unique nested tag through renames and undo', () => {
  const f = new Formula('\\frac{\\label{eq_1}}{x}\\ref{eq_1}\\ref{eq_1}');
  assert.equal(f.followReference([1, 0]), true);
  assert.deepEqual(f.cursor, { path: [0, 0, 0, 0], offset: 4 });
  f.type('a');
  assert.equal(f.value, '\\frac{\\label{eq_1a}}{x}\\ref{eq_1a}\\ref{eq_1a}');
  f.remove(-1);
  assert.equal(f.value, '\\frac{\\label{eq_1}}{x}\\ref{eq_1}\\ref{eq_1}');
  f.history();
  assert.equal(f.value, '\\frac{\\label{eq_1a}}{x}\\ref{eq_1a}\\ref{eq_1a}');
  f.set('\\label{a}\\label{a}\\ref{a}');
  assert.equal(f.followReference([2, 0]), false);
  f.move({ path: [0, 0], offset: 1 });
  f.type('x');
  assert.equal(f.value, '\\label{ax}\\label{a}\\ref{a}');
});

test('matrix variants keep distinct fences and a labeled matrix has its own label and header', () => {
  for (const name of [
    'matrix',
    'pmatrix',
    'bmatrix',
    'Bmatrix',
    'vmatrix',
    'Vmatrix',
    'smallmatrix',
  ]) {
    const f = new Formula();
    f.command(name);
    assert.equal(f.matrix.item.name, name);
    assert.equal(f.matrix.item.slots.length, 4);
  }
  const f = new Formula();
  f.command('labeled-matrix');
  f.type('m');
  f.tab(1);
  assert.deepEqual(f.cursor, { path: [], offset: 1 });
  f.move({ path: [0, 1, 0, 0], offset: 0 });
  assert.equal(f.matrix.item.slots.length, 6);
  for (const c of 'ab1234') {
    f.type(c);
    f.tab(1);
  }
  assert.equal(
    f.value,
    '\\labeledmatrix{m}{\\begin{matrix}a & b \\\\ 1 & 2 \\\\ 3 & 4\\end{matrix}}',
  );
  assert.deepEqual(parseLatex(f.value), f.state.root);
});

test('Text Mode commands marked as available in a field can be searched and invoked', () => {
  const records = readFileSync(new URL('./mathcha-text.tsv', import.meta.url), 'utf8')
    .trimEnd()
    .split('\n');
  const seen = new Set();
  for (const record of records) {
    const [spellings, status, description] = record.split('\t');
    assert.ok(description && ['field', 'absent'].includes(status), record);
    for (const name of spellings.split(' ')) {
      assert.ok(!seen.has(name), name);
      seen.add(name);
      assert.equal(
        commands.includes(name),
        status === 'field',
        'Update the Text Mode audit for ' + name,
      );
      if (status === 'absent') continue;
      assert.equal(search(name)[0], name, name);
      const f = new Formula();
      const request = f.command(name);
      if (request) {
        assert.ok(dialogCommands.includes(request.dialog));
        continue;
      }
      if (f.parent) f.type('x');
      assert.ok(f.value, name);
      assert.equal(latex(parseLatex(f.value)), f.value, name);
    }
  }
  assert.equal(seen.size, 74);
});

test('a command applied to a selection round trips and undoes as a single operation', () => {
  for (const name of commands) {
    for (const expanded of expandable(name) ? [false, true] : [false]) {
      const f = new Formula('a+b');
      f.all();
      if (f.command(name, expanded)) continue;
      const result = f.value;
      assert.equal(latex(parseLatex(result)), result, name);
      f.history();
      assert.equal(f.value, 'a+b', name);
      assert.deepEqual(f.selected, ['a', '+', 'b'], name);
    }
  }
});
