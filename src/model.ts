import {
  type Row,
  type Structure,
  type Atom,
  latex,
  parseLatex,
  token,
  textCommands,
  structure,
  fence,
  delimiters,
  functions,
  glyphs,
  accents,
  styles,
  stacks,
  operators,
  heights,
  grids,
  arrows,
  arrowToken,
  arrowNames,
  braceScript,
  enclosures,
  argumentsPerCommand,
} from './latex.js';
import { alternateNames } from './symbols.js';

export interface Point {
  path: number[];
  offset: number;
}
export interface GridRange {
  start: number;
  end: number;
}
interface State extends Point {
  cells?: GridRange;
  root: Row;
  anchor: number;
}
export const point = (path: number[], offset: number): Point => ({ path, offset });
export function at(root: Row, path: number[]): Row {
  let current = root;
  for (let i = 0; i < path.length; i += 2)
    current = (current[path[i]] as Structure).slots[path[i + 1]];
  return current;
}
function arraySpec(item: Structure) {
  const spec = item.columns ?? 'c'.repeat(item.cols!);
  return { cols: spec.match(/\|*[lcr]/g)!, end: spec.endsWith('|') ? '|' : '' };
}
// Tag names are local to one formula. Never resolve duplicate targets by guessing.
function tags(root: Row) {
  const labels = new Map<string, number[] | undefined>();
  const refs: Structure[] = [];
  function visit(row: Row, path: number[]) {
    row.forEach((item, i) => {
      if (typeof item === 'string') return;
      if (item.name === 'ref') refs.push(item);
      else if (item.name === 'label') {
        const key = latex(item.slots[0]);
        if (key) labels.set(key, labels.has(key) ? undefined : [...path, i, 0]);
      } else item.slots.forEach((slot, j) => visit(slot, [...path, i, j]));
    });
  }
  visit(root, []);
  return { labels, refs };
}
export const shortcuts: Record<string, string> = {
  '<=>': 'Leftrightarrow',
  '<->': 'leftrightarrow',
  '->': 'rightarrow',
  '<-': 'leftarrow',
  '=>': 'Rightarrow',
  '<=': 'leqslant',
  '>=': 'geqslant',
  '!=': 'ne',
  '+-': 'pm',
  '-+': 'mp',
  '...': 'ldots',
  '~=': 'simeq',
  ':-': 'div',
  '-:': 'div',
  '~/': 'nsim',
  '=~': 'eqsim',
  '~~': 'approx',
  '=/': 'neq',
  '==': 'equiv',
  '<<': 'll',
  '>>': 'gg',
  '</': 'nless',
  '>/': 'ngtr',
  '<~': 'lesssim',
  '>~': 'gtrsim',
  '><': 'gtrless',
};
const continuations: Record<string, string> = {
  '\\leqslant>': 'Leftrightarrow',
  '\\leftarrow>': 'leftrightarrow',
  '\\simeq=': 'cong',
  '\\cong/': 'ncong',
  '\\approx/': 'napprox',
  '\\equiv/': 'nequiv',
  '\\ll<': 'lll',
  '\\gg>': 'ggg',
};
const pairs: Record<string, string> = {
  paren: '(',
  bracket: '[',
  brace: '\\{',
  abs: '|',
  norm: '\\Vert',
  floor: '\\lfloor',
  ceiling: '\\lceil',
  anglebrackets: '\\langle',
};
const namedPairs: Record<string, string> = {
  'paren-pair': 'paren',
  'parenthesis-pair': 'paren',
  'bracket-pair': 'bracket',
  'brace-pair': 'brace',
  'angle-pair': 'anglebrackets',
  'vert-pair': 'abs',
  'Vert-pair': 'norm',
  'floor-pair': 'floor',
  'ceil-pair': 'ceiling',
};
const styledLetters = [
  'mathbb',
  'mathcal',
  'mathscr',
  'mathbf',
  'mathit',
  'mathsf',
  'mathfrak',
  'mathtt',
  'boldsymbol',
].flatMap((style) =>
  Array.from(
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' +
      (['mathbb', 'mathbf', 'mathsf', 'mathtt'].includes(style) ? '0123456789' : ''),
    (c) => style + '{' + c + '}',
  ),
);
const sameCommand: Record<string, string> = {
  ring: 'mathring',
  ocirc: 'mathring',
  leftharpoonaccent: 'lvec',
  'over-left-right-arrow': 'overleftrightarrow',
  'underline-double': 'uuline',
  'dirac-bracket': 'bra',
  'bra\\ket': 'braket',
  SI: 'qty',
  si: 'unit',
  'math-mode-group': 'group',
  'raw-latex': 'rawlatex',
  'anchor-tag': 'label',
  'anchor-tag-ref': 'ref',
  'labeled-matrix': 'labeledmatrix',
  'sqrt[3]': 'cuberoot',
  'sqrt[4]': 'fourthroot',
  'small-hat': 'sphat',
  'small-tilde': 'tildeaccent',
  align: 'aligned',
  gather: 'gathered',
  multiline: 'gathered',
  'super-script': 'power',
  'sub-script': 'index',
  'text-mode-group-inline': 'text',
  'text-mode-group': 'text',
  'inline-boxed': 'boxed',
  'boxed-container': 'boxed',
  'cross-ref': 'ref',
  'tag-select': 'ref',
  'math-tag-ref': 'ref',
  'inline-math': 'textstyle',
  'math-container': 'displaystyle',
  'ce-display': 'cedisplay',
};
const fixed: Record<string, string> = {
  'Big|': '\\Big|',
  'Big{': '\\Big\\{',
  'Big}': '\\Big\\}',
  'Big[': '\\Big[',
  'Big]': '\\Big]',
  tallymarks: '\\tallymarks{5}',
  checkbox: '\\checkbox{0}',
  LaTeX: '\\LaTeX',
  bigl: '\\bigl(',
  bigr: '\\bigr)',
  '*': '*',
  '~': '~',
  '\\': '\\backslash',
  '^': '\\caret',
  _: '\\underscore',
};
const arrowsAsPairs = [
  'uparrow',
  'downarrow',
  'updownarrow',
  'Uparrow',
  'Downarrow',
  'Updownarrow',
];
const sides: Record<string, string> = {};
for (const [left, right] of Object.entries({
  ...delimiters,
  '.': '.',
  '/': '\\backslash',
  ...Object.fromEntries(arrowsAsPairs.map((k) => ['\\' + k, '\\' + k])),
})) {
  sides['left' + (left === '\\{' ? '{' : left === '\\langle' ? '\\angle' : left)] = '\\left' + left;
  sides['right' + (right === '\\}' ? '}' : right === '\\rangle' ? '\\angle' : right)] =
    '\\right' + right;
}
const arrowAliases: Record<string, string> = {
  leftarrow: 'xleftarrow',
  rightarrow: 'xrightarrow',
  to: 'xrightarrow',
};
const letterSet = new Set(styledLetters);
export const dialogCommands = [
  'inline-diagram',
  'inline-drawing',
  'diagram',
  'drawing',
  'cas-dialog',
  'from-latex',
];
const templates = [
  'sqrt',
  'frac',
  'power',
  'index',
  'root',
  'cuberoot',
  'fourthroot',
  'cfrac',
  'dfrac',
  'tfrac',
  'binom',
  ...Object.keys(pairs),
  'matrix',
  'cases',
  'aligned',
  ...grids.filter((s) => !['matrix', 'cases', 'aligned'].includes(s)),
  ...Object.keys(accents),
  ...styles,
  ...stacks,
  ...Object.keys(namedPairs),
  'brace-empty-pair',
  'left.',
  'right.',
  'middle|',
  ...Object.keys(arrows),
  ...Object.keys(argumentsPerCommand),
  ...enclosures,
  ...Object.keys(sameCommand),
  ...Object.keys(sides),
  ...Object.keys(fixed),
  ...arrowsAsPairs.map((k) => k + '-pair'),
  'empty-brace-pair',
  'power-index',
  ...dialogCommands,
];
export const commands = [
  ...new Set([
    ...templates,
    ...Object.keys(glyphs).filter((k) => k !== ' '),
    ...functions,
    ...styledLetters,
  ]),
];
const templateSet = new Set(templates);
const aliases: Record<string, string> = {
  bigintss: 'integral 125%',
  bigints: 'integral 150%',
  bigint: 'integral 200%',
  iint: 'double integral',
  iiint: 'triple integral',
  oint: 'contour integral',
  mathcal: 'calligraphic',
  mathfrak: 'blackletter fraktur',
  mathbf: 'bold',
  mathit: 'italic',
  mathrm: 'roman',
  mathsf: 'sans serif',
  'left.': 'empty left delimiter',
  'right.': 'empty right delimiter',
  'middle|': 'middle vertical bar',
  smallmatrix: 'compact matrix',
  drcases: 'cases right',
  sqcases: 'cases square brackets',
  power: 'superscript exponent ^',
  index: 'subscript _',
  frac: 'fraction divide',
  sqrt: 'square root radical',
  cuberoot: 'sqrt[3] cube root',
  fourthroot: 'sqrt[4] fourth root',
  root: 'nth root',
  sum: 'summation',
  int: 'integral',
  prod: 'product',
  infty: 'infinity',
  lim: 'limit',
  pm: 'plus minus',
  pmatrix: 'matrix parentheses',
  bmatrix: 'matrix square brackets',
  cases: 'piecewise',
  aligned: 'align equations',
  mathbb: 'blackboard bold',
  paren: 'parentheses',
};
export const categories = [
  'All',
  'Structures',
  'Greek',
  'Operators',
  'Functions',
  'Letters',
] as const;
export type Category = (typeof categories)[number];
export function search(query: string, category: Category = 'All', recent: readonly string[] = []) {
  const candidates = commands.filter((c) => {
    if (category === 'All') return true;
    if (letterSet.has(c)) return category === 'Letters';
    if (templateSet.has(c)) return category === 'Structures';
    if (functions.includes(c)) return category === 'Functions';
    if (/^[Α-ωϐ-Ͽ\u{1d6a8}-\u{1d7cb}]$/u.test(glyphs[c])) return category === 'Greek';
    return category === 'Operators';
  });
  const q = query.toLowerCase().trim();
  if (!q && !recent.length) return candidates;
  const recency = new Map(recent.map((name, i) => [name, i]));
  const rank = (name: string) => {
    if (!q) return 2;
    if (name === query) return 0;
    if (query === 'fr') {
      const index = ['frac', 'fracslash', 'frown', 'cfrac', 'dfrac', 'tfrac'].indexOf(name);
      if (index >= 0) return index - 6;
    }
    if (q === 'paren') {
      const index = ['parenthesis-pair', 'lparen', 'rparen'].indexOf(name);
      if (index >= 0) return index - 3;
    }
    const n = name.toLowerCase(),
      alias = aliases[name] ?? '';
    if (alternateNames[name] === query) return 1;
    if (glyphs[name] === query) return 1;

    if (name.startsWith(query) || (alias.startsWith('sqrt[') && alias.startsWith(q))) return 2;
    if (n.startsWith(q)) return 3;
    if (alias.startsWith(q)) return 4;
    if (n.includes(q)) return 5;
    if (alias.includes(q)) return 6;
    if (q.length < 3 || q.length > n.length + 1 || n.includes('{')) return Infinity;
    // Permit one insertion, deletion, substitution or transposition.
    let k = 0;
    while (k < q.length && q[k] === n[k]) k++;
    if (
      q.slice(k + 1) === n.slice(k + 1) ||
      q.slice(k + 1) === n.slice(k) ||
      q.slice(k) === n.slice(k + 1) ||
      (q[k] === n[k + 1] && q[k + 1] === n[k] && q.slice(k + 2) === n.slice(k + 2))
    )
      return 7;
    return Infinity;
  };
  return candidates
    .map((name) => {
      const score = rank(name);
      // Keep exact names first (except the paren shortcut) and weak matches below prefixes.
      const group = score === 0 && q !== 'paren' ? 0 : score <= 4 ? 1 : 2;
      return { name, score, group, order: recency.get(name) ?? recent.length };
    })
    .filter((m) => isFinite(m.score))
    .sort((a, b) => a.group - b.group || a.order - b.order || a.score - b.score)
    .map((m) => m.name);
}
export function expandable(name: string) {
  return (
    name === 'sqrt' ||
    !!braceScript(name) ||
    operators.includes(name) ||
    Object.hasOwn(arrows, name) ||
    Object.hasOwn(arrowAliases, name)
  );
}
export function template(name: string, expand = false): Atom {
  if (Object.hasOwn(sides, name)) return sides[name];
  if (Object.hasOwn(fixed, name)) return fixed[name];
  if (Object.hasOwn(sameCommand, name)) name = sameCommand[name];
  if (name === 'group') return structure('group');
  if (name === 'power-index') return structure('^');
  if (name === 'empty-brace-pair') return fence('.', '\\}');
  if (name.endsWith('-pair') && arrowsAsPairs.includes(name.slice(0, -5)))
    return fence('\\' + name.slice(0, -5), '\\' + name.slice(0, -5));
  if (expand && Object.hasOwn(arrowAliases, name)) name = arrowAliases[name];
  if (expand && name === 'sqrt') return structure('root');
  if (expand && (braceScript(name) || Object.hasOwn(arrows, name)))
    return { name, slots: [[], []] };
  if (Object.hasOwn(arrows, name)) return arrowToken(name);
  if (expand && operators.includes(name)) return structure(name);
  if (letterSet.has(name)) return parseLatex('\\' + name)[0];
  if (Object.hasOwn(namedPairs, name)) return fence(pairs[namedPairs[name]]);
  if (name === 'brace-empty-pair') return fence('\\{', '.');
  if (name === 'middle|') return '\\middle|';
  if (Object.hasOwn(pairs, name)) return fence(pairs[name]);
  if (name === 'cuberoot' || name === 'fourthroot')
    return { name: 'root', slots: [[], [name === 'cuberoot' ? '3' : '4']] };
  if (name === 'power' || name === 'index') return structure(name === 'power' ? '^' : '_');
  if (templateSet.has(name)) return structure(name);
  return '\\' + name;
}

function initial(root: Row): State {
  return { root, path: [], offset: root.length, anchor: root.length };
}
export class Formula {
  state: State;
  pending?: { dir: number; action: 'parent' | 'degree' | 'label' | 'limit' | 'row-' | 'col-' };
  private past: State[] = [];
  private future: State[] = [];
  constructor(value = '') {
    this.state = initial(parseLatex(value));
  }
  get value() {
    return latex(this.state.root);
  }
  get row() {
    return at(this.state.root, this.state.path);
  }
  get lo() {
    return Math.min(this.state.anchor, this.state.offset);
  }
  get hi() {
    return Math.max(this.state.anchor, this.state.offset);
  }
  get selected() {
    return this.row.slice(this.lo, this.hi);
  }
  get parent() {
    const { path, root } = this.state;
    return path.length ? (at(root, path.slice(0, -2))[path.at(-2)!] as Structure) : undefined;
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  get cursor() {
    return point(this.state.path, this.state.offset);
  }
  private save() {
    this.pending = undefined;
    this.past.push(this.state);
    if (this.past.length > 150) this.past.shift();
    this.future = [];
    this.state = structuredClone(this.state);
  }
  history(redo = false) {
    this.pending = undefined;
    const [from, to] = redo ? [this.future, this.past] : [this.past, this.future];
    if (from.length) {
      to.push(this.state);
      this.state = from.pop()!;
    }
  }
  set(value: string) {
    const next = initial(parseLatex(value));
    this.save();
    this.state = next;
  }
  move(p: Point, extend = false) {
    const s = this.state;
    this.pending = undefined;
    delete s.cells;
    s.path = p.path;
    s.offset = p.offset;
    if (!extend) s.anchor = p.offset;
  }
  // When a drag leaves a slot, expand the selection to whole structures
  // in the nearest row shared by both endpoints.
  select(start: Point, end: Point) {
    let d = 0;
    const a = start.path,
      b = end.path;
    while (d < a.length && d < b.length && a[d] === b[d] && a[d + 1] === b[d + 1]) d += 2;
    if (d < a.length && d < b.length && a[d] === b[d]) {
      const grid = at(this.state.root, a.slice(0, d))[a[d]];
      if (typeof grid === 'object' && grid.cols) {
        this.move(point(b.slice(0, d + 2), 0));
        this.state.cells = { start: a[d + 1], end: b[d + 1] };
        return;
      }
    }
    const x = a[d] ?? start.offset,
      y = b[d] ?? end.offset;
    const reverse = x > y || (x === y && d < a.length && d === b.length);
    this.move(point(a.slice(0, d), x + Number(d < a.length && reverse)));
    this.move(point(a.slice(0, d), y + Number(d < b.length && !reverse)), true);
  }
  selectRow(path = this.state.path) {
    this.move(point(path, 0));
    this.move(point(path, this.row.length), true);
  }
  get anchorPoint() {
    const start = this.state.cells?.start;
    return start === undefined
      ? point(this.state.path, this.state.anchor)
      : point([...this.matrix!.path, start], 0);
  }
  extendCells(dx: number, dy: number) {
    const g = this.matrix;
    if (!g) return;
    const cols = g.item.cols!,
      next = g.cell + dy * cols + dx;
    if (
      next < 0 ||
      next >= g.item.slots.length ||
      Math.abs((next % cols) - (g.cell % cols)) !== Math.abs(dx)
    )
      return;
    const start = this.state.cells?.start ?? g.cell;
    this.move(point([...g.path, next], 0));
    this.state.cells = { start, end: next };
  }
  get gridSelection() {
    const g = this.matrix;
    if (!g) return;
    const n = g.item.cols!;
    const active = this.pending?.action;
    if (active === 'row-' || active === 'col-') {
      return g.item.slots.flatMap((_, i) =>
        (active === 'row-' ? Math.floor(i / n) === Math.floor(g.cell / n) : i % n === g.cell % n)
          ? [i]
          : [],
      );
    }
    return this.range?.indices;
  }
  get range() {
    const cells = this.state.cells,
      grid = this.matrix;
    if (!grid || !cells) return;
    const cols = grid.item.cols!;
    const a = cells.start,
      b = cells.end;
    const top = Math.floor(Math.min(a, b) / cols),
      bottom = Math.floor(Math.max(a, b) / cols);
    const left = Math.min(a % cols, b % cols),
      right = Math.max(a % cols, b % cols);
    const indices: number[] = [];
    for (let i = top; i <= bottom; i++)
      for (let j = left; j <= right; j++) indices.push(i * cols + j);
    return { top, bottom, left, right, indices };
  }
  get clipboard() {
    const range = this.range;
    if (!range) return this.selected.length ? latex(this.selected) : this.value;
    const item = this.matrix!.item;
    const spec = arraySpec(item);
    return latex([
      {
        ...item,
        slots: range.indices.map((i) => item.slots[i]),
        cols: range.right - range.left + 1,
        columns:
          spec.cols.slice(range.left, range.right + 1).join('') +
          (range.right === item.cols! - 1 ? spec.end : ''),
        rules: item.rules
          ?.filter((r) => r >= range.top && r <= range.bottom + 1)
          .map((r) => r - range.top),
      },
    ]);
  }
  private clearRange() {
    const range = this.range;
    if (!range) return;
    const { item, path } = this.matrix!;
    for (const i of range.indices) item.slots[i] = [];
    this.move(point([...path, range.indices[0]], 0));
  }
  paste(nodes: Row) {
    const grid = this.matrix,
      source = nodes[0];
    if (
      !grid ||
      nodes.length !== 1 ||
      typeof source !== 'object' ||
      !source.cols ||
      (!this.range && (this.row.length || !this.parent?.cols))
    ) {
      this.insert(nodes);
      return;
    }
    const start = this.range?.indices[0] ?? grid.cell;
    this.save();
    const { item, path } = this.matrix!;
    const old = item.cols!,
      x = start % old,
      y = Math.floor(start / old);
    const cols = Math.max(old, x + source.cols),
      rows = Math.max(item.slots.length / old, y + source.slots.length / source.cols);
    const slots: Row[] = Array.from({ length: cols * rows }, () => []);
    item.slots.forEach((row, i) => (slots[Math.floor(i / old) * cols + (i % old)] = row));
    source.slots.forEach(
      (row, i) => (slots[(y + Math.floor(i / source.cols!)) * cols + x + (i % source.cols!)] = row),
    );
    if (item.columns && cols > old) item.columns += 'c'.repeat(cols - old);
    item.cols = cols;
    item.slots = slots;
    this.move(point([...path, y * cols + x], 0));
  }
  all() {
    this.move(point([], 0));
    this.move(point([], this.state.root.length), true);
  }
  get anchors() {
    return [...tags(this.state.root).labels].flatMap(([key, path]) =>
      path ? [{ key, path }] : [],
    );
  }
  followReference(path: number[]) {
    const key = latex(at(this.state.root, path));
    const target = this.anchors.find((anchor) => anchor.key === key);
    if (!target) return false;
    this.move(point(target.path, at(this.state.root, target.path).length));
    return true;
  }
  private replace(nodes: Row) {
    this.clearRange();
    const n = this.lo;
    const key = this.parent?.name === 'label' ? latex(this.row) : '';
    const links = key ? tags(this.state.root) : undefined;
    this.row.splice(n, this.hi - n, ...nodes);
    if (links?.labels.get(key) && this.row.length) {
      for (const ref of links.refs) {
        if (latex(ref.slots[0]) === key) ref.slots[0] = structuredClone(this.row);
      }
    }
    this.move(point(this.state.path, n + nodes.length));
  }
  insert(nodes: Row) {
    this.save();
    this.replace(nodes);
  }
  operator(index: number, action: 'add' | 'larger' | 'smaller' | 'limits' | 'nolimits', slot = 0) {
    const old = this.row[index];
    if (!old) return;
    const name = typeof old === 'string' ? old.slice(1) : old.name;
    if (!operators.includes(name)) return;
    const size = heights.indexOf(name);
    this.save();
    if (action === 'larger' || action === 'smaller') {
      const next = heights[size + (action === 'larger' ? 1 : -1)];
      if (!next || size < 0) return;
      if (typeof old === 'string') this.row[index] = '\\' + next;
      else (this.row[index] as Structure).name = next;
    } else {
      if (typeof old === 'string') this.row[index] = structure(name);
      const target = this.row[index] as Structure;
      if (action === 'add') {
        delete target.omitted;
        this.move(point([...this.state.path, index, slot], 0));
      } else target.placement = action;
    }
  }
  command(name: string, expand = false) {
    if (!commands.includes(name)) throw new RangeError('Unknown command ' + name);
    if (dialogCommands.includes(name)) return { dialog: name };
    if (name === 'super-script' || name === 'sub-script') name = sameCommand[name];
    if (name === 'power-index') {
      this.save();
      this.clearRange();
      const content = this.selected;
      const pos = this.lo + Number(!!content.length);
      this.replace([
        ...(content.length ? [{ name: 'group', slots: [content] }] : []),
        structure('^'),
        structure('_'),
      ]);
      this.move(point([...this.state.path, pos, 0], 0));
      return;
    }
    if (name === 'power' || name === 'index') {
      const previous = this.row[this.lo - 1];
      const slot = name === 'power' ? 0 : 1;
      if (
        !this.state.cells &&
        this.lo === this.hi &&
        typeof previous === 'object' &&
        braceScript(previous.name) === (slot === 0 ? '^' : '_')
      ) {
        this.addLabel([...this.state.path, this.lo - 1]);
        return;
      }
      if (
        !this.state.cells &&
        this.lo === this.hi &&
        previous &&
        operators.includes(typeof previous === 'string' ? previous.slice(1) : previous.name)
      ) {
        this.operator(this.lo - 1, 'add', slot);
        return;
      }
      if (
        this.parent &&
        operators.includes(this.parent.name) &&
        this.state.path.at(-1) !== slot &&
        this.lo === this.hi &&
        this.hi === this.row.length
      ) {
        this.move(point([...this.state.path.slice(0, -1), slot], 0));
        return;
      }
    }
    const item = template(name, expand);
    if (typeof item === 'string' || letterSet.has(name)) {
      this.insert([item]);
      return;
    }
    if (
      item.name === 'fence' &&
      delimiters[item.left!] === item.right &&
      item.left !== item.right
    ) {
      this.insertPair(item.left!);
      return;
    }
    if (item.name === 'rawlatex') {
      item.slots[0] = Array.from(latex(this.selected));
      this.insert([item]);
      this.move(point([...this.state.path, this.lo - 1, 0], item.slots[0].length));
    } else this.wrap(item);
  }
  private insertPair(left: string) {
    this.save();
    this.clearRange();
    const content = this.selected;
    this.replace([left, ...content, delimiters[left]]);
    if (!content.length) this.move(point(this.state.path, this.state.offset - 1));
  }
  private wrap(item: Structure) {
    if (this.state.path.length >= 160) throw new RangeError('Formula nesting is too deep');
    this.save();
    this.clearRange();
    const content = this.selected;
    const index = this.lo;
    const script = item.name === '^' || item.name === '_';
    if (script && content.length) {
      this.replace([{ name: 'group', slots: [content] }, item]);
    } else {
      item.slots[0] = content;
      this.replace([item]);
    }
    const slot =
      (item.name === 'root' && !item.slots[1].length) || item.name === 'longdivision' ? 1 : 0;
    this.move(point([...this.state.path, index + Number(script && !!content.length), slot], 0));
  }
  expandArrow(index: number, path = this.state.path) {
    const atom = at(this.state.root, path)[index];
    if (typeof atom !== 'string') return;
    const name = arrowNames.get(atom);
    if (!name) return;
    this.save();
    at(this.state.root, path)[index] = { name, slots: [[], []] };
    this.move(point([...path, index, 0], 0));
  }
  addRootIndex() {
    if (this.parent?.name !== 'sqrt') return;
    this.save();
    const radical = this.parent!;
    radical.name = 'root';
    radical.slots.push([]);
    this.move(point([...this.state.path.slice(0, -1), 1], 0));
  }
  addUnderbraceLabel(path = this.state.path.slice(0, -1)) {
    this.addLabel(path);
  }
  addLabel(path = this.state.path.slice(0, -1)) {
    const row = path.slice(0, -1);
    const index = path.at(-1);
    if (index === undefined) return;
    const brace = at(this.state.root, row)[index];
    if (
      typeof brace !== 'object' ||
      (!braceScript(brace.name) && !Object.hasOwn(arrows, brace.name))
    )
      return;
    if (!brace.slots[1]) {
      this.save();
      (at(this.state.root, row)[index] as Structure).slots.push([]);
    }
    this.move(point([...path, 1], 0));
  }
  type(c: string) {
    if (this.parent?.name === 'rawlatex') {
      this.insert([c]);
      return;
    }
    if (textCommands.includes(this.parent?.name ?? '')) {
      this.insert([c === ' ' ? ' ' : token(c)]);
      return;
    }
    if (c === '^' || c === '_') {
      this.command(c === '^' ? 'power' : 'index');
      return;
    }
    const key = token(c);
    if (
      this.parent?.name === 'fence' &&
      this.parent.right === key &&
      this.state.offset === this.row.length &&
      this.lo === this.hi
    ) {
      this.exit(1);
      return;
    }
    if (Object.hasOwn(delimiters, key) && this.lo !== this.hi && !this.state.cells) {
      this.insertPair(key);
      return;
    }
    if (!this.state.cells && this.lo === this.hi) {
      const previous = this.row[this.lo - 1];
      const continuation = typeof previous === 'string' && continuations[previous + c];
      if (continuation) {
        this.save();
        this.row[this.lo - 1] = '\\' + continuation;
        return;
      }
      const left = this.row.slice(Math.max(0, this.lo - 2), this.lo);
      const input = left.map((n) => (typeof n === 'string' ? n : ' ')).join('') + c;
      for (const [match, name] of Object.entries(shortcuts)) {
        if (input.endsWith(match)) {
          this.save();
          this.state.anchor = this.state.offset - (match.length - 1);
          this.replace(['\\' + name]);
          return;
        }
      }
    }
    this.insert([c === ' ' ? '\\ ' : key]);
  }
  exit(dir: number) {
    const p = this.state.path;
    if (!p.length) return false;
    this.move(point(p.slice(0, -2), p.at(-2)! + Number(dir > 0)));
    return true;
  }
  horizontal(dir: number, extend = false, word = false) {
    const { path, offset } = this.state;
    if (!extend && this.lo !== this.hi) {
      this.move(point(path, dir < 0 ? this.lo : this.hi));
      return true;
    }
    const idx = offset - Number(dir < 0),
      item = this.row[idx];
    if (item === undefined) {
      if (!path.length) return false;
      if (extend) {
        this.exit(-dir);
        this.move(point(this.state.path, this.state.offset + dir), true);
      } else if (!word && this.parent?.name === 'root' && path.at(-1) === (dir > 0 ? 1 : 0)) {
        this.stepRoot(dir);
      } else this.exit(dir);
    } else if (!extend && !word && typeof item !== 'string') {
      const slot = item.name === 'root' ? Number(dir > 0) : dir < 0 ? item.slots.length - 1 : 0;
      this.move(point([...path, idx, slot], dir < 0 ? item.slots[slot].length : 0));
    } else {
      let pos = offset + dir;
      if (word && typeof item === 'string' && /^[a-z0-9]$/i.test(item)) {
        while (/^[a-z0-9]$/i.test(String(this.row[pos - Number(dir < 0)] ?? ''))) pos += dir;
      }
      this.move(point(path, pos), extend);
    }
    return true;
  }
  // MathML stores [radicand, degree], but the degree comes first visually.
  private stepRoot(dir: number) {
    const slot = this.state.path.at(-1)! - dir;
    const row = this.parent!.slots[slot];
    if (!row) return this.exit(dir);
    this.move(point([...this.state.path.slice(0, -1), slot], dir < 0 ? row.length : 0));
    return true;
  }
  tab(dir: number) {
    if (this.parent?.name === 'longdivision') return this.exit(dir);
    if (this.parent?.name === 'root') return this.stepRoot(dir);
    if (this.parent?.name === 'sqrt') return this.exit(dir);
    if (this.pending?.action === 'row-' || this.pending?.action === 'col-') {
      const { item } = this.matrix!;
      if (item.cols! > 1 && item.slots.length > item.cols!)
        this.pending.action = this.pending.action === 'row-' ? 'col-' : 'row-';
      return true;
    }
    const { root, path } = this.state;
    if (!path.length) return false;
    for (let d = path.length; d > 0; d -= 2) {
      const parent = path.slice(0, d - 2);
      const item = at(root, parent)[path[d - 2]] as Structure;
      if (item.name === 'labeledmatrix') {
        this.move(point(parent, path[d - 2] + Number(dir > 0)));
        return true;
      }
      if (item.name === (dir > 0 ? '^' : '_')) {
        const other = path[d - 2] + dir,
          sibling = at(root, parent)[other];
        if (typeof sibling === 'object' && sibling.name === (dir > 0 ? '_' : '^')) {
          this.move(point([...parent, other, 0], dir > 0 ? 0 : sibling.slots[0].length));
          return true;
        }
      }
      const next = path[d - 1] + (item.name === 'root' ? -dir : dir);
      if (item.slots[next]) {
        this.move(point([...parent, path[d - 2], next], dir < 0 ? item.slots[next].length : 0));
        return true;
      }
    }
    return this.exit(dir);
  }
  vertical(dir: number, nearest?: (path: number[]) => number) {
    const { root, path, offset } = this.state;
    for (let d = path.length; d > 0; d -= 2) {
      const p = path.slice(0, d);
      const siblings = at(root, p.slice(0, -2));
      const item = siblings[p[d - 2]] as Structure;
      // Paired scripts share a base but are stored in TeX order.
      if (item.name === (dir < 0 ? '_' : '^')) {
        for (const shift of [-1, 1]) {
          const candidate = siblings[p[d - 2] + shift];
          if (typeof candidate !== 'object' || candidate.name !== (dir < 0 ? '^' : '_')) continue;
          p[d - 2] += shift;
          this.move(point(p, nearest ? nearest(p) : Math.min(candidate.slots[0].length, offset)));
          return true;
        }
      }
      p[d - 1] += dir * (item.name === 'root' || item.name === 'overbrace' ? -1 : (item.cols ?? 1));
      const row = item.slots[p[d - 1]];
      if (row) {
        this.move(point(p, nearest ? nearest(p) : Math.min(row.length, offset)));
        return true;
      }
    }
    return false;
  }
  remove(dir: number) {
    if (this.lo !== this.hi || this.state.cells) {
      this.insert([]);
      return;
    }
    const { path, offset } = this.state;
    const index = offset - Number(dir < 0);
    if (this.row[index] !== undefined) {
      this.save();
      this.move(point(path, index));
      this.move(point(path, index + 1), true);
      this.replace([]);
      return;
    }
    const parent = this.parent;
    if (!parent) return;
    if (operators.includes(parent.name)) {
      if ((dir < 0 || this.row.length) && this.pending?.dir !== dir) {
        this.pending = { dir, action: 'limit' };
        return;
      }
      this.save();
      const op = this.parent!;
      const slot = path.at(-1)!;
      const other = 1 - slot;
      if (op.omitted === other && !op.slots[other].length) {
        this.exit(1);
        this.row[this.state.offset - 1] = '\\' + op.name;
      } else {
        op.slots[slot] = [];
        op.omitted = slot;
        this.move(point([...path.slice(0, -1), other], op.slots[other].length));
      }
      return;
    }
    if (this.pending?.dir === dir) {
      if (this.pending.action === 'degree' || this.pending.action === 'label') {
        this.save();
        // The upper arrow label is required, so removing it also drops any lower label.
        if (path.at(-1) === 0 && Object.hasOwn(arrows, parent.name)) {
          this.exit(1);
          this.row[this.state.offset - 1] =
            parent.name === 'xrightarrow' ? '\\to' : arrowToken(parent.name);
          return;
        }
        const item = this.parent!;
        item.slots.pop();
        if (item.name === 'root') item.name = 'sqrt';
        this.move(point([...path.slice(0, -1), 0], 0));
        return;
      }
      if (this.pending.action === 'row-' || this.pending.action === 'col-') {
        this.grid(this.pending.action);
        return;
      }
    } else if (parent.name === 'root' && path.at(-1) === 1) {
      this.pending = { dir, action: 'degree' };
      return;
    } else if (
      Object.hasOwn(arrows, parent.name) ||
      (braceScript(parent.name) && path.at(-1) === 1)
    ) {
      this.pending = { dir, action: 'label' };
      return;
    } else if (dir < 0 || parent.slots.some((row) => row.length) || parent.cols) {
      const cols = parent.cols;
      this.pending = {
        dir,
        action: cols && parent.slots.length > cols ? 'row-' : cols && cols > 1 ? 'col-' : 'parent',
      };
      return;
    }
    this.save();
    this.exit(-1);
    this.row.splice(this.state.offset, 1);
  }
  get matrix() {
    const { path, root } = this.state;
    for (let i = path.length - 2; i >= 0; i -= 2) {
      const item = at(root, path.slice(0, i))[path[i]] as Structure;
      if (item.cols) return { item, cell: path[i + 1], path: path.slice(0, i + 1) };
    }
  }
  grid(action: string) {
    if (!this.matrix) return;
    const range = this.range;
    this.save();
    const { item, cell, path } = this.matrix!;
    const cols = item.cols!,
      slots = item.slots,
      rows = slots.length / cols;
    const top = range?.top ?? Math.floor(cell / cols),
      bottom = range?.bottom ?? top;
    const left = range?.left ?? cell % cols,
      right = range?.right ?? left;
    let cursor = cell;
    const spec = arraySpec(item);
    const alignment = action.match(/^align-([lcr])$/);
    if (item.name === 'array' && alignment) {
      for (let k = left; k <= right; k++) spec.cols[k] = spec.cols[k].slice(0, -1) + alignment[1];
    } else if (item.name === 'array' && (action === 'rule-left' || action === 'rule-right')) {
      const edge = action === 'rule-left' ? left : right + 1;
      const toggle = (s: string) => (s.startsWith('|') ? s.slice(1) : '|' + s);
      if (edge === cols) spec.end = toggle(spec.end);
      else spec.cols[edge] = toggle(spec.cols[edge]);
    } else if (item.name === 'array' && (action === 'rule-above' || action === 'rule-below')) {
      const edge = action === 'rule-above' ? top : bottom + 1;
      const rules = new Set(item.rules);
      if (!rules.delete(edge)) rules.add(edge);
      item.rules = [...rules];
    }
    if (action === 'row+' || action === 'above') {
      cursor = (action === 'above' ? top : bottom + 1) * cols;
      item.rules = item.rules?.map((i) => (i > cursor / cols ? i + 1 : i));
      slots.splice(cursor, 0, ...Array.from({ length: cols }, () => []));
    } else if (action === 'row-' && bottom - top + 1 < rows) {
      slots.splice(top * cols, (bottom - top + 1) * cols);
      item.rules = item.rules
        ?.filter((i) => i <= top || i > bottom)
        .map((i) => (i > bottom ? i - (bottom - top + 1) : i));
      cursor = Math.min(top, slots.length / cols - 1) * cols + left;
    } else if (action === 'col+' || action === 'before') {
      const column = action === 'before' ? left : right + 1;
      spec.cols.splice(column, 0, 'c');
      for (let i = rows - 1; i >= 0; i--) slots.splice(i * cols + column, 0, []);
      item.cols = cols + 1;
      cursor = top * item.cols + column;
    } else if (action === 'col-' && right - left + 1 < cols) {
      const count = right - left + 1;
      spec.cols.splice(left, count);
      for (let i = rows - 1; i >= 0; i--) slots.splice(i * cols + left, count);
      item.cols = cols - count;
      cursor = top * item.cols + Math.min(left, item.cols - 1);
    } else if (grids.includes(action)) item.name = action;
    if (item.name === 'array') item.columns = spec.cols.join('') + spec.end;
    else {
      delete item.columns;
      delete item.rules;
    }
    this.move(point([...path, cursor], 0));
  }
}
