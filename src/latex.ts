import { glyphs } from './symbols.js';
import { drawingStart, drawingEnd, decode } from './drawing.js';
export type Row = Atom[];
export type Atom = string | Structure;
export interface Structure {
  name: string;
  slots: Row[];
  cols?: number;
  left?: string;
  right?: string;
  placement?: 'limits' | 'nolimits';
  // Imported operators can have a single bound. Slots are always [upper, lower].
  omitted?: number;
  // Array column specifications include alignment and vertical rules.
  columns?: string;
  rules?: number[];
}
export { glyphs } from './symbols.js';
export const functions =
  'arccosh arccoth arccsch arcsech arcsinh arctanh arccot arccsc arcsec arcsin arccos arctan coth csch sech sinh cosh tanh cosec asin acos atan sgn sin cos tan cot sec csc log ln exp lg limsup liminf lim min max sup inf det gcd dim arg ker Pr hom deg bmod mod rank varlimsup varliminf'.split(
    ' ',
  );
export const heights = ['int', 'bigintss', 'bigints', 'bigint'];
export const integrals = [
  ...heights,
  'iint',
  'iiint',
  'iiiint',
  'oint',
  'oiint',
  'oiiint',
  'smallint',
  'sumint',
];
export const operators = [
  ...integrals,
  'sum',
  'prod',
  'coprod',
  'lim',
  'min',
  'max',
  'sup',
  'inf',
  'limsup',
  'liminf',
  'varliminf',
  'varlimsup',
  'intop',
  'bigcup',
  'bigcap',
  'bigoplus',
  'bigotimes',
  'bigodot',
  'biguplus',
  'bigvee',
  'bigwedge',
  'bigsqcup',
];
export const stacks = ['overset', 'underset', 'stackrel'];
export const arrows: Record<string, string> = {
  xleftarrow: '←',
  xrightarrow: '→',
  xleftrightarrow: '↔',
  xRightarrow: '⇒',
  xLeftarrow: '⇐',
  xLeftrightarrow: '⇔',
  xleftrightarrows: '⇆',
  xrightleftarrows: '⇄',
  xlongequal: '=',
  xhookleftarrow: '↩',
  xhookrightarrow: '↪',
  xmapsto: '↦',
  xleftharpoondown: '↽',
  xrightharpoondown: '⇁',
  xleftharpoonup: '↼',
  xrightharpoonup: '⇀',
  xleftrightharpoons: '⇋',
  xrightleftharpoons: '⇌',
};
export function arrowToken(name: string) {
  return name === 'xlongequal' ? '=' : '\\' + name.slice(1);
}
export const arrowNames = new Map(Object.keys(arrows).map((name) => [arrowToken(name), name]));
arrowNames.set('\\to', 'xrightarrow');
export const braceScript = (name: string) =>
  name === 'underbrace' ? '_' : name === 'overbrace' ? '^' : undefined;
export const enclosures = [
  'cancel',
  'bcancel',
  'xcancel',
  'not',
  'boxed',
  'textcircled',
  'enclosecircle',
  'enclosesquare',
  'enclosediamond',
  'enclosetriangle',
  'annuity',
  'vertoverlay',
];
// Additional argument-taking templates in TeX argument order.
export const argumentsPerCommand: Record<string, number> = {
  bra: 1,
  ket: 1,
  braket: 2,
  expval: 3,
  overunderset: 3,
  prescript: 3,
  qty: 2,
  unit: 1,
  fracslashed: 2,
  tfracslashed: 2,
  longdivision: 5,
  footnote: 1,
  label: 1,
  ref: 1,
  rawlatex: 1,
  uuline: 1,
  labeledmatrix: 2,
  textstyle: 1,
  displaystyle: 1,
  ce: 1,
  cedisplay: 1,
};
export const bracketSizes = ['big', 'Big', 'bigg', 'Bigg'];
export const textCommands = ['text', 'footnote', 'label', 'ref'];
export const sizedBracket = /^\\(bigg|Bigg|big|Big)([lr]?)(.+)$/;
export const grids = [
  'matrix',
  'pmatrix',
  'bmatrix',
  'Bmatrix',
  'vmatrix',
  'Vmatrix',
  'smallmatrix',
  'sqcases',
  'drcases',
  'cases',
  'aligned',
  'gathered',
  'array',
];
export const accents: Record<string, string> = {
  overbrace: '⏞',
  underbrace: '⏟',
  overrightarrow: '→',
  overleftarrow: '←',
  overleftrightarrow: '↔',
  underleftarrow: '←',
  underrightarrow: '→',
  widecheck: 'ˇ',
  widetilde: '~',
  breve: '˘',
  check: 'ˇ',
  mathring: '˚',
  acute: '´',
  grave: '`',
  dddot: '⃛',
  hat: 'ˆ',
  widehat: '\u0302',
  bar: '¯',
  overline: '¯',
  tilde: '˜',
  vec: '⃗',
  dot: '˙',
  ddot: '¨',
  underline: '_',
  overparen: '⏜',
  underparen: '⏝',
  overarc: '⏜',
  underarc: '⏝',
  overrightharpoonup: '⇀',
  overrightharpoondown: '⇁',
  underrightharpoondown: '⇁',
  underleftharpoondown: '↽',
  ovhook: '̉',
  candra: '̐',
  oturnedcomma: '̒',
  ocommatopright: '̕',
  droang: '̚',
  utilde: '~',
  wideutilde: '~',
  underbar: '_',
  threeunderdot: '⋯',
  asteraccent: '∗',
  lvec: '↼',
  widebridgeabove: '⃩',
  ddddot: '⃜',
};
export const styles = [
  'mathbf',
  'mathrm',
  'mathit',
  'mathcal',
  'mathbb',
  'mathfrak',
  'mathsf',
  'mathnormal',
  'mathscr',
  'mathtt',
  'boldsymbol',
  'text',
  'operatorname',
];
export const fractions = ['frac', 'tfrac', 'dfrac', 'cfrac', 'binom'];
export const delimiters: Record<string, string> = {
  '(': ')',
  '[': ']',
  '\\{': '\\}',
  '|': '|',
  '\\langle': '\\rangle',
  '\\lfloor': '\\rfloor',
  '\\lceil': '\\rceil',
  '\\Vert': '\\Vert',
};
const closing = new Set(Object.values(delimiters));
export function explicitSide(s: string) {
  return /^\\(left|right)(\\[a-zA-Z]+|\\[{}]|[()[\]|./])$/.exec(s);
}

// Matching affects typesetting only. Each delimiter remains a separate caret
// stop in the row, even when its mate is deleted or pasted in later.
export function matchDelimiters(row: Row) {
  const pairs = new Map<number, number>();
  const stack: number[] = [];
  const explicit: number[] = [];
  for (let i = 0; i < row.length; i++) {
    const token = row[i];
    if (typeof token !== 'string') continue;
    const side = explicitSide(token);
    if (side) {
      if (side[1] === 'left') explicit.push(i);
      else if (explicit.length) {
        const open = explicit.pop()!;
        pairs.set(open, i);
        pairs.set(i, open);
      }
      continue;
    }
    const opens = Object.hasOwn(delimiters, token);
    if (!opens && !closing.has(token)) continue;
    if (!opens) {
      // A lone bar in P(A|B) must not prevent the parentheses from matching.
      while (stack.length) {
        const last = row[stack.at(-1)!] as string;
        if (delimiters[last] !== last) break;
        stack.pop();
      }
    }
    const start = stack.at(-1);
    if (start !== undefined && delimiters[row[start] as string] === token) {
      stack.pop();
      pairs.set(start, i);
      pairs.set(i, start);
    } else if (opens) stack.push(i);
  }
  return pairs;
}
// The first name for a glyph is the canonical spelling for pasted Unicode.
const glyphNames = new Map<string, string>();
for (const [name, glyph] of Object.entries(glyphs)) {
  if (!/^[\x00-\x7f−]$/.test(glyph) && !glyphNames.has(glyph)) glyphNames.set(glyph, '\\' + name);
}
export function token(c: string) {
  if ('|/[]():'.includes(c)) return c;
  if ('{}%#&$'.includes(c)) return '\\' + c;
  return glyphNames.get(c) ?? (c === '−' ? '-' : c);
}
export function structure(name: string): Structure {
  const grid = grids.includes(name);
  const n = Object.hasOwn(argumentsPerCommand, name)
    ? argumentsPerCommand[name]
    : grid
      ? name === 'gathered'
        ? 2
        : 4
      : fractions.includes(name) ||
          stacks.includes(name) ||
          operators.includes(name) ||
          name === 'root'
        ? 2
        : 1;
  const node: Structure = { name, slots: Array.from({ length: n }, () => []) };
  if (grid) node.cols = name === 'gathered' ? 1 : 2;
  if (name === 'labeledmatrix') {
    const grid = structure('matrix');
    grid.slots.unshift([], []);
    node.slots[1].push(grid);
  }
  return node;
}
export function fence(left: string, right = delimiters[left]): Structure {
  return { name: 'fence', left, right, slots: [[]] };
}

function serialize(a: Atom): string {
  if (typeof a === 'string') return a;
  const { name, slots, cols } = a;
  const parts = slots.map((slot) => serializeRow(slot, textCommands.includes(name)));
  if (cols) {
    const rule = (i: number) => (name === 'array' && a.rules?.includes(i) ? '\\hline ' : '');
    const body = parts
      .map(
        (s, i) =>
          (i === 0 ? '' : i % cols ? ' & ' : ' \\\\ ') + (i % cols ? '' : rule(i / cols)) + s,
      )
      .join('');
    const spec = name === 'array' ? '{' + (a.columns ?? 'c'.repeat(cols)) + '}' : '';
    const end = rule(parts.length / cols);
    return (
      '\\begin{' + name + '}' + spec + body + (end ? ' \\\\ ' + end : '') + '\\end{' + name + '}'
    );
  }
  if (operators.includes(name)) {
    const placement = a.placement ? '\\' + a.placement : '';
    const bound = (i: number) =>
      a.omitted === i && !parts[i] ? '' : (i ? '_' : '^') + '{' + parts[i] + '}';
    return '\\' + name + placement + bound(1) + bound(0);
  }
  if (name === 'root') return '\\sqrt[' + parts[1] + ']{' + parts[0] + '}';
  if (braceScript(name))
    return (
      '\\' +
      name +
      '{' +
      parts[0] +
      '}' +
      (slots[1] ? braceScript(name) + '{' + parts[1] + '}' : '')
    );
  if (Object.hasOwn(arrows, name))
    return '\\' + name + (slots[1] ? '[' + parts[1] + ']' : '') + '{' + parts[0] + '}';
  if (name === 'rawlatex') return slots[0].join('');
  if (name === 'textstyle' || name === 'displaystyle') return '{\\' + name + ' ' + parts[0] + '}';
  if (name === 'cedisplay') return '{\\displaystyle \\ce{' + parts[0] + '}}';
  if (name === 'fence')
    return (
      '\\left' +
      a.left +
      (/\\[a-z]+$/i.test(a.left!) && /^[a-z]/i.test(parts[0]) ? ' ' : '') +
      parts[0] +
      '\\right' +
      a.right
    );
  const prefix = name === 'group' ? '' : name === '^' || name === '_' ? name : '\\' + name;
  return prefix + parts.map((s) => '{' + s + '}').join('');
}
export function latex(row: Row): string {
  return serializeRow(row, false);
}
function serializeRow(row: Row, plain: boolean): string {
  const matches = plain ? undefined : matchDelimiters(row);
  let result = '',
    control = false;
  for (const [i, atom] of row.entries()) {
    const mate = matches?.get(i);
    const prefix =
      mate === undefined || explicitSide(atom as string) ? '' : mate > i ? '\\left' : '\\right';
    const part = prefix + serialize(atom);
    if (control && /^[a-zA-Z]/.test(part)) result += ' ';
    control = /\\[a-zA-Z]+$/.test(part);
    result += part;
  }
  return result;
}

// Only consume complete structures. Unknown control sequences remain literal atoms.
export function parseLatex(source: string): Row {
  return parseSource(source, false);
}

// The editor normalizes matching scalable delimiters to individual keys.
// Static rendering needs the original \left and \right for TeX's inner spacing.
export function parseSource(source: string, preserveSides: boolean): Row {
  const input = source
    .trim()
    .replace(/^\$\$([\s\S]*)\$\$$/, '$1')
    .replace(/^\$([\s\S]*)\$$/, '$1')
    .replace(/^\\\(([\s\S]*)\\\)$/, '$1')
    .replace(/^\\\[([\s\S]*)\\\]$/, '$1');
  if (input.length > 50000) throw new RangeError('Formula is too long');
  const t = input.match(/\\[a-zA-Z]+|\\[^]|[^]/gu) ?? [];
  let i = 0;
  const skip = () => {
    while (i < t.length && /\s/.test(t[i][0])) i++;
  };
  function read(until: string[], depth: number, plain = false): Row {
    const row: Row = [];
    const opens: number[] = [];
    while (i < t.length && !until.includes(t[i])) {
      if (!plain) skip();
      if (i === t.length || until.includes(t[i])) break;
      const item = atom(depth + 1, plain);
      // Ordinary matched pairs remain editable character by character.
      // Preserve explicit direction for one-sided or asymmetric fences.
      const side = !preserveSides && typeof item === 'string' && explicitSide(item);
      if (side && side[1] === 'left') opens.push(row.length);
      else if (side && opens.length) {
        const open = opens.pop()!;
        const left = explicitSide(row[open] as string)![2];
        if (delimiters[left] === side[2] && left !== side[2]) {
          row[open] = left;
          row.push(side[2]);
          continue;
        }
      }
      row.push(item);
    }
    return row;
  }
  function expect(c: string) {
    if (t[i++] !== c) throw new SyntaxError('Expected ' + c + ' at token ' + i);
  }
  function argument(depth: number, plain = false): Row {
    skip();
    if (i === t.length || t[i] === '}') throw new SyntaxError('Missing argument');
    if (t[i] !== '{') return [atom(depth + 1, plain)];
    i++;
    const result = read(['}'], depth, plain);
    expect('}');
    return result;
  }
  function atom(depth: number, plain = false): Atom {
    if (depth > 80) throw new RangeError('Formula nesting is too deep');
    const c = t[i++];
    if (c === '{') {
      if (!plain && (t[i] === '\\displaystyle' || t[i] === '\\textstyle')) {
        const name = t[i++].slice(1);
        const body = read(['}'], depth);
        expect('}');
        return { name, slots: [body] };
      }
      const body = read(['}'], depth, plain);
      expect('}');
      return { name: 'group', slots: [body] };
    }
    if (c === '}') throw new SyntaxError('Unmatched closing brace');
    if (plain) return c;
    if (c === '^' || c === '_') return { name: c, slots: [argument(depth)] };
    if (!c.startsWith('\\')) return token(c);
    const name = c.slice(1);
    if (name === 'checkbox' && t[i] === '{') {
      const mark = argument(depth, true).join('');
      if (mark !== '0' && mark !== '1') throw new SyntaxError('Checkbox state must be 0 or 1');
      return c + '{' + mark + '}';
    }
    if (name === 'tallymarks' && t[i] === '{') {
      const count = argument(depth, true).join('');
      if (!/^[1-9]\d?$/.test(count)) throw new SyntaxError('Tally count must be 1–99');
      return c + '{' + count + '}';
    }
    if (/^(big|Big|bigg|Bigg)[lr]?$/.test(name)) {
      skip();
      if (
        i < t.length &&
        /^(?:[()[\]|/]|\\[{}]|\\(?:[lr]?(?:angle|floor|ceil|vert|Vert)|[uU]p(?:down)?arrow|[dD]ownarrow|backslash))$/.test(
          t[i],
        )
      )
        return c + t[i++];
      return c;
    }
    if (Object.hasOwn(arrows, name)) {
      skip();
      let lower: Row | undefined;
      if (t[i] === '[') {
        i++;
        lower = read([']'], depth);
        expect(']');
      }
      const upper = argument(depth);
      return { name, slots: lower ? [upper, lower] : [upper] };
    }
    if (operators.includes(name)) {
      skip();
      const op = structure(name);
      if (t[i] === '\\limits' || t[i] === '\\nolimits')
        op.placement = t[i++] === '\\limits' ? 'limits' : 'nolimits';
      if (t[i] !== '^' && t[i] !== '_') return op.placement ? c + '\\' + op.placement : c;
      const first = t[i++] === '^' ? 0 : 1;
      op.slots[first] = argument(depth);
      skip();
      if (t[i] === (first ? '^' : '_')) {
        i++;
        op.slots[1 - first] = argument(depth);
      } else op.omitted = 1 - first;
      return op;
    }
    if (name === 'begin') {
      const env = latex(argument(depth));
      if (env === 'tikzpicture') {
        const start = i;
        while (i < t.length && t[i] !== '\\end') i++;
        const drawing = '\\begin{tikzpicture}' + t.slice(start, i).join('') + drawingEnd;
        expect('\\end');
        if (latex(argument(depth)) !== env || !drawing.startsWith(drawingStart))
          throw new SyntaxError('Unsupported diagram');
        decode(drawing);
        return drawing;
      }
      if (!grids.includes(env)) throw new SyntaxError('Unsupported environment ' + env);
      const slots: Row[] = [];
      let columns: string | undefined;
      const rules: number[] = [];
      if (env === 'array') {
        columns = argument(depth, true).join('');
        if (!/^[clr|]+$/.test(columns)) throw new SyntaxError('Unsupported array columns');
      }
      let cols = 0,
        line = 0;
      while (true) {
        skip();
        if (env === 'array' && !line && t[i] === '\\hline') {
          i++;
          rules.push(cols ? slots.length / cols : 0);
          skip();
          if (t[i] === '\\end') break;
        }
        slots.push(read(['&', '\\\\', '\\end'], depth));
        line++;
        if (t[i] === '&') {
          i++;
          continue;
        }
        if (!cols) cols = line;
        if (cols !== line) throw new SyntaxError('Unequal matrix row lengths');
        line = 0;
        if (t[i] !== '\\\\') break;
        i++;
        skip();
        if (t[i] === '\\end' && cols > 1) break;
      }
      expect('\\end');
      if (latex(argument(depth)) !== env) throw new SyntaxError('Mismatched matrix environment');
      if (columns && columns.replaceAll('|', '').length !== cols)
        throw new SyntaxError('Array column count mismatch');
      return {
        name: env,
        slots,
        cols,
        ...(columns ? { columns } : {}),
        ...(rules.length ? { rules } : {}),
      };
    }
    if (name === 'left' || name === 'right') {
      skip();
      if (i >= t.length) throw new SyntaxError('Missing right delimiter');
      return c + t[i++];
    }
    if (name === 'middle' && t[i] === '|') {
      i++;
      return '\\middle|';
    }
    if (name === 'sqrt') {
      skip();
      if (t[i] === '[') {
        i++;
        const index = read([']'], depth);
        expect(']');
        return { name: 'root', slots: [argument(depth), index] };
      }
    }
    if (braceScript(name)) {
      const body = argument(depth);
      skip();
      if (t[i] !== braceScript(name)) return { name, slots: [body] };
      i++;
      return { name, slots: [body, argument(depth)] };
    }
    if (Object.hasOwn(argumentsPerCommand, name)) {
      return {
        name,
        slots: Array.from({ length: argumentsPerCommand[name] }, () =>
          argument(depth, textCommands.includes(name)),
        ),
      };
    }
    if (fractions.includes(name) || stacks.includes(name))
      return { name, slots: [argument(depth), argument(depth)] };
    if (
      name === 'sqrt' ||
      Object.hasOwn(accents, name) ||
      styles.includes(name) ||
      enclosures.includes(name)
    )
      return { name, slots: [argument(depth, name === 'text')] };
    return c;
  }
  return read([], 0);
}
