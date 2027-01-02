import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Formula, latex, parseLatex, search, commands } from '../dist/index.js';
import { arrows } from '../dist/latex.js';

test('slash, suggestion ranking, tab and exit', () => {
  const f = new Formula();
  for (const c of 'x/y') f.type(c);
  assert.equal(f.value, 'x/y');
  assert.equal(search('fr')[0], 'frac');
  f.command('frac');
  f.type('a');
  f.tab(1);
  f.type('b');
  assert.equal(f.value, 'x/y\\frac{a}{b}');
  assert.equal(f.horizontal(1), true);
  f.type('c');
  assert.equal(f.horizontal(1), false);
  assert.equal(f.value, 'x/y\\frac{a}{b}c');
});
test('selection wrap resumes inside root, history restores selection', () => {
  const f = new Formula('ab+c');
  f.horizontal(-1, true);
  f.command(search('sq')[0]);
  f.type('z');
  assert.equal(f.value, 'ab+\\sqrt{zc}');
  f.history();
  f.history();
  assert.equal(f.value, 'ab+c');
  assert.deepEqual(f.selected, ['c']);
  f.history(true);
  f.history(true);
  assert.equal(f.value, 'ab+\\sqrt{zc}');
  assert.deepEqual(f.cursor, { path: [3, 0], offset: 1 });
});
test('vertical movement, shift tab, empty and occupied structural deletion', () => {
  const f = new Formula('\\frac{ab}{c}');
  f.horizontal(-1);
  f.vertical(-1);
  assert.equal(f.row.join(''), 'ab');
  f.tab(1);
  f.tab(-1);
  assert.equal(f.state.offset, 2);
  f.exit(1);
  f.remove(-1);
  assert.equal(f.value, '');
  f.history();
  assert.equal(f.value, '\\frac{ab}{c}');
  f.remove(-1);
  f.command('frac');
  f.remove(-1);
  assert.equal(f.pending.action, 'parent');
  f.remove(-1);
  assert.deepEqual(f.state.root, []);
});
test('matrix resize preserves rows, removes current column and undoes', () => {
  const f = new Formula();
  f.command('pmatrix');
  for (const c of 'abc') {
    f.type(c);
    f.tab(1);
  }
  f.type('d');
  f.grid('col+');
  f.grid('row+');
  assert.equal(f.value, '\\begin{pmatrix}a & b &  \\\\ c & d &  \\\\  &  & \\end{pmatrix}');
  f.tab(1);
  f.tab(1); // Select the empty third column in the new row.
  f.grid('col-');
  f.grid('row-');
  f.grid('bmatrix');
  assert.equal(f.value, '\\begin{bmatrix}a & b \\\\ c & d\\end{bmatrix}');
  f.history();
  assert.equal(f.matrix.item.name, 'pmatrix');
  assert.equal(f.matrix.item.slots.length, 4);
});
test('cross-slot drag targets the common structure', () => {
  const f = new Formula('a+\\frac{ab}{c}+d');
  f.select({ path: [2, 0], offset: 1 }, { path: [2, 1], offset: 0 });
  assert.equal(latex(f.selected), '\\frac{ab}{c}');
  f.insert(['y']);
  assert.equal(f.value, 'a+y+d');
});
test('latex round trips and malformed edits preserve history', () => {
  for (const value of [
    'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}',
    '\\sqrt[3]{\\hat{x}}',
    '\\int_{-\\infty}^\\infty e^{-x^2}\\,dx',
    '\\begin{cases}x&\\text{if }x>0\\\\-x&\\text{otherwise}\\end{cases}',
    '\\left(\\frac{a}{b}\\right)^2',
    '\\left\\langle x\\right\\rangle',
    '\\unknown{x}\\alpha y',
    '\\mathbb{R}',
  ]) {
    const once = latex(parseLatex(value));
    assert.equal(latex(parseLatex(once)), once);
  }
  const f = new Formula('a');
  assert.throws(() => f.set('\\frac{a}'));
  assert.throws(() => f.set('\\sqrt{a'));
  assert.equal(f.value, 'a');
  assert.equal(f.canUndo, false);
});
test('all templates are serializable', () => {
  for (const name of commands) {
    const f = new Formula();
    f.command(name);
    assert.equal(latex(parseLatex(f.value)), f.value, name);
  }
});
test('typed fences and nested powers', () => {
  const f = new Formula();
  for (const c of '(x+1)^2') f.type(c);
  f.horizontal(1);
  f.type('+');
  f.type('y');
  assert.equal(f.value, '\\left(x+1\\right)^{2}+y');
});

test('command ranking and category filters', () => {
  assert.deepEqual(search('sq').slice(0, 3), ['sqrt', 'cuberoot', 'fourthroot']);
  assert.deepEqual(search('fr').slice(0, 6), ['frac', 'fracslash', 'frown', 'cfrac', 'dfrac', 'tfrac']);
  assert.ok(search('a', 'Greek').includes('alpha'));
  assert.ok(!search('', 'Greek').includes('matrix'));
  assert.equal(search('fraction')[0], 'frac');
});
test('recent matches lead within the current category without displacing exact names', () => {
  const recent = ['alpha', 'dfrac', 'frac', 'mathfrak'];
  assert.deepEqual(search('', 'All', recent).slice(0, 4), recent);
  assert.deepEqual(search('fr', 'All', recent).slice(0, 3), ['dfrac', 'frac', 'fracslash']);
  assert.equal(search('frac', 'All', recent)[0], 'frac');
  assert.deepEqual(search('fr', 'Greek', recent), search('fr', 'Greek'));
  assert.deepEqual(search('sq', 'All', recent), search('sq'));
  assert.equal(search('fr')[0], 'frac');
});
test('compound shortcuts can be undone and entered after structures', () => {
  const f = new Formula('\\sqrt{x}');
  for (const c of '<->') f.type(c);
  assert.equal(f.value, '\\sqrt{x}\\leftrightarrow');
  f.history();
  assert.equal(f.value, '\\sqrt{x}\\leftarrow');
  f.type('a');
  assert.equal(f.value, '\\sqrt{x}\\leftarrow a');
  assert.equal(f.canRedo, false);
});
test('scripts typed inside a subscript stay nested', () => {
  for (const key of ['^', '_']) {
    const f = new Formula();
    for (const c of 'x_i' + key + '2') f.type(c);
    assert.equal(f.value, 'x_{i' + key + '{2}}');
    f.horizontal(1);
    f.type('j');
    assert.equal(f.value, 'x_{i' + key + '{2}j}');
  }
});

test('removing operator limits preserves the other limit and the operator', () => {
  const f = new Formula('a\\sum_{i}^{n}+b');
  f.move({ path: [1, 1], offset: 0 });
  f.remove(-1);
  assert.equal(f.pending.action, 'limit');
  f.remove(-1);
  assert.equal(f.value, 'a\\sum^{n}+b');
  f.remove(-1);
  assert.equal(f.value, 'a\\sum^{}+b');
  f.remove(-1);
  assert.equal(f.pending.action, 'limit');
  assert.equal(f.value, 'a\\sum^{}+b');
  f.remove(-1);
  assert.equal(f.value, 'a\\sum+b');
  f.history();
  assert.equal(f.value, 'a\\sum^{}+b');
  f.history();
  f.history();
  assert.equal(f.value, 'a\\sum_{i}^{n}+b');
});

test('empty upper limit can be removed without deleting the lower limit', () => {
  const f = new Formula('\\prod\\limits_{k}^{}');
  f.move({ path: [0, 0], offset: 0 });
  f.remove(-1);
  assert.equal(f.pending.action, 'limit');
  assert.equal(f.value, '\\prod\\limits_{k}^{}');
  f.remove(-1);
  assert.equal(f.value, '\\prod\\limits_{k}');
  f.remove(1);
  f.remove(1);
  assert.equal(f.value, '\\prod');
});

test('removing the required arrow label restores a plain, expandable symbol', () => {
  for (const name of Object.keys(arrows)) {
    const plain = name === 'xrightarrow' ? '\\to' : name === 'xlongequal' ? '=' : '\\' + name.slice(1);
    const f = new Formula('a\\' + name + '{f}+b');
    f.move({ path: [1, 0], offset: 0 });
    f.remove(-1);
    assert.equal(f.pending.action, 'label');
    f.remove(-1);
    assert.equal(f.value, 'a' + plain + '+b');
    assert.deepEqual(f.cursor, { path: [], offset: 2 });
    f.expandArrow(1);
    assert.equal(f.value, 'a\\' + name + '[]{}+b');
  }
});

test('removing the upper arrow field drops both labels and undo restores them', () => {
  const f = new Formula('\\sqrt{a\\xrightarrow[g]{f}b}');
  f.move({ path: [0, 0, 1, 0], offset: 1 });
  f.remove(1);
  assert.equal(f.value, '\\sqrt{a\\xrightarrow[g]{f}b}');
  f.remove(1);
  assert.equal(f.value, '\\sqrt{a\\to b}');
  assert.deepEqual(f.cursor, { path: [0, 0], offset: 2 });
  f.history();
  assert.equal(f.value, '\\sqrt{a\\xrightarrow[g]{f}b}');
  f.tab(1);
  f.remove(-1);
  f.remove(-1);
  assert.equal(f.value, '\\sqrt{a\\xrightarrow{f}b}');
});

test('paired script arrows follow their visual positions', () => {
  const f = new Formula('x');
  f.type('_');
  f.type('1');
  f.horizontal(1);
  f.type('^');
  f.type('2');
  f.vertical(1);
  assert.deepEqual(f.row, ['1']);
  f.vertical(-1);
  assert.deepEqual(f.row, ['2']);
  assert.equal(f.value, 'x_{1}^{2}');
});

test('typing a second vertical bar completes a pair', () => {
  const f = new Formula();
  for (const c of '|x|+1') f.type(c);
  assert.equal(f.value, '\\left|x\\right|+1');
  assert.deepEqual(f.state.path, []);
});

test('selecting a complete slot and wrapping it resumes at the front of its numerator', () => {
  const f = new Formula('8\\frac{9}{456}');
  f.selectRow([1, 1]);
  f.command('frac');
  f.type('7');
  assert.equal(f.value, '8\\frac{9}{\\frac{7456}{}}');
  f.tab(1);
  f.type('1');
  f.type('2');
  f.horizontal(1);
  f.remove(-1);
  assert.equal(f.value, '8\\frac{9}{}');
  f.history();
  assert.equal(f.value, '8\\frac{9}{\\frac{7456}{12}}');
  f.selectRow();
  f.type('x');
  assert.equal(f.value, '8\\frac{9}{x}');
});
test('empty placeholders require two Backspaces even when every slot is empty', () => {
  for (const value of ['\\frac{}{}', '\\sqrt{}', 'x^{}']) {
    const f = new Formula(value);
    f.move({ path: [f.row.length - 1, 0], offset: 0 });
    f.remove(-1);
    assert.equal(f.pending.action, 'parent');
    assert.equal(f.value, value);
    f.remove(-1);
    assert.equal(f.value, value.startsWith('x') ? 'x' : '');
    f.history();
    assert.equal(f.value, value);
  }
});

test('inside a filled slot the first Backspace can be cancelled or confirmed', () => {
  const f = new Formula('\\frac{7456}{12}');
  f.move({ path: [0, 0], offset: 0 });
  f.remove(-1);
  assert.equal(f.pending.action, 'parent');
  f.type('6');
  assert.equal(f.value, '\\frac{67456}{12}');
  f.horizontal(-1);
  f.remove(-1);
  f.remove(-1);
  assert.equal(f.value, '');
  f.history();
  assert.equal(f.value, '\\frac{67456}{12}');
  assert.equal(f.pending, undefined);
});
test('upper then lower limits, outer baseline and explicit script shortcuts', () => {
  const f = new Formula();
  f.command('sum', true);
  f.type('n');
  f.tab(1);
  for (const c of 'i=1') f.type(c);
  f.tab(1);
  f.type('x');
  assert.equal(f.value, '\\sum_{i=1}^{n}x');
  f.command('int');
  for (const c of '_0^1') f.type(c);
  f.exit(1);
  assert.equal(f.value, '\\sum_{i=1}^{n}x\\int_{0}^{1}');
  f.operator(2, 'larger');
  f.operator(2, 'limits');
  assert.equal(f.value, '\\sum_{i=1}^{n}x\\bigintss\\limits_{0}^{1}');
  assert.equal(latex(parseLatex(f.value)), f.value);
  f.history();
  assert.ok(f.value.endsWith('\\bigintss_{0}^{1}'));
});
test('imported partial limits, compound expressions and accents stay editable', () => {
  for (const src of [
    '\\lim_{x\\to0}\\frac{\\sin x}{x}',
    '\\int^{\\infty}',
    '\\bigint\\nolimits_{a}^{b}',
    '\\overset{!}{=}',
    '\\left\\{x\\middle|x>0\\right.',
    '\\overbrace{ab}^{c}',
  ]) {
    assert.equal(latex(parseLatex(src)), src);
  }
  const f = new Formula('\\int_{0}');
  f.horizontal(-1);
  f.vertical(-1);
  f.type('9');
  assert.equal(f.value, '\\int_{0}^{9}');
});
test('underbrace imports its label as a row, separate from subscripts inside the body', () => {
  const f = new Formula('\\underbrace{x_i+y} _n+z');
  assert.equal(f.value, '\\underbrace{x_{i}+y}_{n}+z');
  assert.equal(f.state.root.length, 3);
  assert.deepEqual(f.state.root[0].slots[1], ['n']);
  for (const src of [
    '\\underbrace{x}',
    '\\underbrace{x}_{}',
    '\\underbrace{\\underbrace{a+b}_{n}+c}_{\\text{three terms}}',
    '\\underbrace{x}^{2}',
  ]) assert.equal(latex(parseLatex(src)), src);
});
test('underbrace wraps a selection, then adds and removes only the label', () => {
  const f = new Formula('a+b');
  f.all();
  f.command('underbrace');
  assert.equal(f.value, '\\underbrace{a+b}');
  assert.deepEqual(f.cursor, { path: [0, 0], offset: 0 });
  f.addUnderbraceLabel();
  assert.equal(f.value, '\\underbrace{a+b}_{}');
  assert.deepEqual(f.cursor, { path: [0, 1], offset: 0 });
  f.history();
  assert.equal(f.value, '\\underbrace{a+b}');
  f.history(true);
  f.type('n');
  f.vertical(-1);
  assert.deepEqual(f.cursor, { path: [0, 0], offset: 1 });
  f.tab(1);
  f.remove(-1);
  assert.equal(f.pending.action, 'label');
  f.remove(-1);
  assert.equal(f.value, '\\underbrace{a+b}');
  f.history();
  assert.equal(f.value, '\\underbrace{a+b}_{n}');
});
test('expanded insertion and a following underscore create the same underbrace', () => {
  for (const expanded of [false, true]) {
    const f = new Formula();
    f.command('underbrace', expanded);
    f.type('x');
    f.tab(1);
    if (!expanded) f.type('_');
    f.type('n');
    f.tab(1);
    f.type('y');
    assert.equal(f.value, '\\underbrace{x}_{n}y');
    assert.deepEqual(f.state.root, parseLatex(f.value));
  }
});
test('matrix removal switches from row to column using Tab', () => {
  const f = new Formula('\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}');
  f.move({ path: [0, 1], offset: 0 });
  f.remove(-1);
  assert.deepEqual(f.gridSelection, [0, 1]);
  f.tab(1);
  assert.deepEqual(f.gridSelection, [1, 3]);
  f.remove(-1);
  assert.equal(f.value, '\\begin{pmatrix}a \\\\ c\\end{pmatrix}');
  f.history();
  assert.equal(f.matrix.item.slots.length, 4);
  f.grid('above');
  assert.equal(f.matrix.cell, 0);
  f.grid('before');
  assert.equal(f.value, '\\begin{pmatrix} &  &  \\\\  & a & b \\\\  & c & d\\end{pmatrix}');
});
test('rectangular selection copies a submatrix, clears only those cells and pastes with growth', () => {
  const f = new Formula('x\\begin{bmatrix}a&b&c\\\\d&e&f\\end{bmatrix}y');
  f.select({ path: [1, 4], offset: 1 }, { path: [1, 0], offset: 0 });
  assert.deepEqual(f.gridSelection, [0, 1, 3, 4]);
  const copy = f.clipboard;
  assert.equal(copy, '\\begin{bmatrix}a & b \\\\ d & e\\end{bmatrix}');
  f.remove(-1);
  assert.equal(f.value, 'x\\begin{bmatrix} &  & c \\\\  &  & f\\end{bmatrix}y');
  f.history();
  assert.deepEqual(f.gridSelection, [0, 1, 3, 4]);
  f.move({ path: [1, 5], offset: 0 });
  f.selectRow();
  f.insert([]);
  f.paste(parseLatex(copy));
  assert.equal(f.matrix.item.cols, 4);
  assert.deepEqual(f.matrix.item.slots.map(latex), [
    'a',
    'b',
    'c',
    '',
    'd',
    'e',
    'a',
    'b',
    '',
    '',
    'd',
    'e',
  ]);
});
test('search tolerates a transposition and covers common styled letters and fences', () => {
  assert.ok(search('sqtr')[0] === 'sqrt');
  assert.equal(search('mathbb{R}')[0], 'mathbb{R}');
  assert.equal(search('∑')[0], 'sum');
  const f = new Formula();
  f.command('brace-pair');
  f.command('mathbb{R}');
  assert.equal(f.value, '\\left\\{\\mathbb{R}\\right\\}');
});

test('Fraktur supports editable groups, selection wrapping and individual letters', () => {
  for (const query of ['mathfrak', 'frak', 'fraktur', 'blackletter'])
    assert.equal(search(query)[0], 'mathfrak');
  assert.equal(search('mathfrak', 'Letters').length, 52);
  assert.equal(search('mathfrak{g}')[0], 'mathfrak{g}');
  const f = new Formula('l');
  f.selectRow();
  f.command('mathfrak');
  f.type('s');
  assert.equal(f.value, '\\mathfrak{sl}');
  assert.deepEqual(parseLatex(f.value), [{ name: 'mathfrak', slots: [['s', 'l']] }]);
  f.tab(1);
  f.command('mathfrak{g}');
  f.type('+');
  assert.equal(f.value, '\\mathfrak{sl}\\mathfrak{g}+');
});

test('Unicode and natural-language integral queries prefer the standard integral', () => {
  for (const query of ['∫', 'integral', 'int']) assert.equal(search(query)[0], 'int');
  const f = new Formula();
  for (const c of '∫_0^1') f.type(c);
  assert.equal(f.value, '\\int_{0}^{1}');
});
test('pasting a matrix into a nested empty slot preserves its enclosing cell', () => {
  const f = new Formula('\\begin{pmatrix}\\frac{}{b}&c\\end{pmatrix}');
  f.move({ path: [0, 0, 0, 0], offset: 0 });
  f.paste(parseLatex('\\begin{matrix}1&2\\end{matrix}'));
  assert.equal(
    f.value,
    '\\begin{pmatrix}\\frac{\\begin{matrix}1 & 2\\end{matrix}}{b} & c\\end{pmatrix}',
  );
});

test('adding the degree keeps the selected radicand, caret and undo history', () => {
  const f = new Formula('\\sqrt{a+b}');
  f.horizontal(-1);
  f.selectRow();
  f.addRootIndex();
  assert.equal(f.value, '\\sqrt[]{a+b}');
  assert.deepEqual(f.cursor, { path: [0, 1], offset: 0 });
  f.type('3');
  f.tab(1);
  f.type('x');
  f.tab(1);
  f.type('y');
  assert.equal(f.value, '\\sqrt[3]{xa+b}y');
  for (let i = 0; i < 4; i++) f.history();
  assert.equal(f.value, '\\sqrt{a+b}');
  assert.equal(latex(f.selected), 'a+b');
  f.history(true);
  assert.deepEqual(f.cursor, { path: [0, 1], offset: 0 });
});
test('arrows cross the index, radicand and baseline in visual order', () => {
  const f = new Formula('a\\sqrt[3]{xy}b');
  f.move({ path: [], offset: 1 });
  const stops = [
    [[], 1],
    [[1, 1], 0],
    [[1, 1], 1],
    [[1, 0], 0],
    [[1, 0], 1],
    [[1, 0], 2],
    [[], 2],
  ];
  for (const dir of [1, -1]) {
    if (dir < 0) stops.reverse();
    for (const [path, offset] of stops.slice(1)) {
      f.horizontal(dir);
      assert.deepEqual(f.cursor, { path, offset });
    }
  }
});
test('deleting the index leaves its radicand in place', () => {
  const f = new Formula('\\sqrt[3]{x}');
  f.move({ path: [0, 1], offset: 1 });
  f.remove(-1);
  f.remove(-1);
  assert.equal(f.pending.action, 'degree');
  assert.equal(f.value, '\\sqrt[]{x}');
  f.remove(-1);
  assert.equal(f.value, '\\sqrt{x}');
  assert.deepEqual(f.cursor, { path: [0, 0], offset: 0 });
  f.history();
  assert.equal(f.value, '\\sqrt[]{x}');
});
test('tab exits exactly one radical even inside a numerator', () => {
  const f = new Formula('\\frac{\\sqrt{\\sqrt[3]{x}}}{b}');
  f.move({ path: [0, 0, 0, 0, 0, 0], offset: 1 });
  f.tab(-1);
  assert.deepEqual(f.cursor, { path: [0, 0, 0, 0, 0, 1], offset: 1 });
  f.tab(1);
  f.tab(1);
  assert.deepEqual(f.cursor, { path: [0, 0, 0, 0], offset: 1 });
  f.tab(1);
  assert.deepEqual(f.cursor, { path: [0, 0], offset: 1 });
  f.tab(1);
  assert.deepEqual(f.cursor, { path: [0, 1], offset: 0 });
});

test('parentheses are single editable characters even when matched', () => {
  const f = new Formula();
  for (const c of '1(2') f.type(c);
  assert.equal(f.value, '1(2');
  assert.deepEqual(f.cursor, { path: [], offset: 3 });
  f.type(')');
  f.type('3');
  assert.equal(f.value, '1\\left(2\\right)3');
  f.horizontal(-1);
  f.remove(-1);
  assert.equal(f.value, '1(23');
  assert.equal(f.pending, undefined);
  f.type('4');
  assert.equal(f.value, '1(243');
  f.history();
  f.history();
  assert.equal(f.value, '1\\left(2\\right)3');
  f.move({ path: [], offset: 1 });
  f.remove(1);
  assert.equal(f.value, '12)3');
  f.type('(');
  assert.equal(f.value, '1\\left(2\\right)3');
});
test('opening delimiters wrap selected content and continue after the pair', () => {
  for (const [l, r] of [
    ['(', ')'],
    ['[', ']'],
    ['{', '}'],
  ]) {
    const f = new Formula('123');
    f.move({ path: [], offset: 2 });
    f.horizontal(-1, true);
    f.type(l);
    assert.deepEqual(f.cursor, { path: [], offset: 4 });
    f.type('4');
    assert.equal(
      f.value,
      latex(parseLatex('1' + (l === '{' ? '\\{' : l) + '2' + (r === '}' ? '\\}' : r) + '43')),
    );
    f.history();
    f.history();
    assert.deepEqual(f.selected, ['2']);
  }
});
test('the toolbar and parenthesis pair command insert both sides with a single caret between', () => {
  assert.deepEqual(search('paren').slice(0, 3), ['parenthesis-pair', 'lparen', 'rparen']);
  for (const name of ['paren', 'parenthesis-pair']) {
    const f = new Formula('x');
    f.command(name);
    assert.deepEqual(f.cursor, { path: [], offset: 2 });
    f.type('a');
    f.horizontal(1);
    f.type('b');
    assert.equal(f.value, 'x\\left(a\\right)b');
    f.horizontal(-1);
    f.horizontal(-1, true);
    assert.equal(f.clipboard, ')');
    f.remove(-1);
    assert.equal(f.value, 'x(ab');
  }
});
test('matching is local to each row, including imported scalable pairs', () => {
  const f = new Formula('\\left(\\frac{(a}{b)}\\right)');
  assert.equal(f.row.length, 3);
  assert.equal(f.value, '\\left(\\frac{(a}{b)}\\right)');
  f.remove(-1);
  assert.equal(f.value, '(\\frac{(a}{b)}');
  f.type(')');
  f.move({ path: [1, 0], offset: 2 });
  f.type(')');
  assert.equal(f.value, '\\left(\\frac{\\left(a\\right)}{b)}\\right)');
  assert.equal(latex(parseLatex(f.value)), f.value);
});
test('nested groups match inside out and fixed delimiters and text stay literal', () => {
  const f = new Formula('[(x)+P(a|b)]');
  assert.equal(f.value, '\\left[\\left(x\\right)+P\\left(a|b\\right)\\right]');
  f.move({ path: [], offset: 2 });
  f.remove(-1);
  assert.equal(f.value, '\\left[x)+P\\left(a|b\\right)\\right]');
  assert.equal(new Formula('\\text{f(x)}+\\lparen x\\rparen').value, '\\text{f(x)}+\\lparen x\\rparen');
});
