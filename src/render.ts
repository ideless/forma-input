import {
  type Structure,
  type Row,
  textCommands,
  matchDelimiters,
  functions,
  accents,
  glyphs,
  fractions,
  heights,
  integrals,
  operators,
  stacks,
  arrows,
  arrowNames,
  braceScript,
  enclosures,
  bracketSizes,
  sizedBracket,
  explicitSide,
} from './latex.js';
import { type Point, point } from './model.js';
import { drawingStart, drawingImage } from './drawing.js';

const ns = 'http://www.w3.org/1998/Math/MathML';
function m(
  tag: string,
  children: (MathMLElement | string)[] = [],
  attrs: Record<string, string> = {},
) {
  const el = document.createElementNS(ns, tag);
  el.append(...children);
  for (const key in attrs) el.setAttribute(key, attrs[key]);
  return el;
}
const glyph = (s: string) =>
  s.startsWith('\\')
    ? Object.hasOwn(glyphs, s.slice(1))
      ? glyphs[s.slice(1)]
      : s.slice(1).replace(/^([a-z]{2,})$/i, '\\$1')
    : s === '-'
      ? '−'
      : s;
function bracket(s: string, stretchy = true) {
  return m('mo', [s === '.' ? '' : glyph(s)], {
    stretchy: String(stretchy),
    symmetric: 'true',
    fence: 'true',
    lspace: '0em',
    rspace: '0em',
  });
}
// Chromium stretches to the full symmetric height and reserves the widest
// variant. TeX allows 10% shortfall. Cap the height and advance together
// using New CM's vertical variants (widths in thousandths of an em).
const fenceWidths: Record<string, number[]> = {
  '(': [422, 458, 523, 597, 663, 736, 875],
  '[': [340, 417, 444, 472, 499, 528, 667],
  '{': [540, 583, 624, 667, 707, 750, 902],
};
const fenceSizes = [1.09, 1.19, 1.44, 1.79, 2.09, 2.39, 2.99];
const openingSign: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
function setFenceVariant(sign: MathMLElement, variant: number) {
  const char = sign.textContent!;
  const advances = fenceWidths[openingSign[char] ?? char];
  if (!advances) return;
  sign.setAttribute('maxsize', fenceSizes[variant] + 'em');
  sign.style.maxWidth = advances[variant] / 1000 + 'em';
  // New CM's taller left square brackets have an italic correction.
  if (char === '[' && variant >= 3)
    sign.style.marginInlineEnd = [0.004, 0.007, 0.009, 0.008][variant - 3] + 'em';
}

function manualFence(size: string, side: string, token: string, path: number[]) {
  const index = bracketSizes.indexOf(size);
  const sign = bracket(token);
  sign.dataset.bracket = path.join();
  setFenceVariant(sign, [0, 3, 5, 6][index]);
  const limit = sign.getAttribute('maxsize') ?? [1.2, 1.8, 2.4, 3][index] + 'em';
  sign.setAttribute('minsize', limit);
  sign.setAttribute('maxsize', limit);
  // amsmath sizes \big through \Bigg against a centered strut of 1.2
  // through 3 times the normal parenthesis height (0.996em). Scripts
  // attach to that box even when TeX chooses a shorter glyph.
  const half = [0.6, 0.9, 1.2, 1.5][index] * 0.996;
  const strut = m('mspace', [], { height: half + 0.25 + 'em', depth: half - 0.25 + 'em' });
  const box = m('mrow', [strut, sign]);
  if (side === 'l') box.classList.add('fm-open');
  return box;
}

const tallStructures =
  'mtable, msqrt, mroot, mover, munder, munderover, [data-operator], [data-bracket]';
const tallMath = 'msup, msub, msubsup, ' + tallStructures;
function fractionFenceVariant(frac: Element) {
  const [top, bottom] = frac.children;
  const compact = top.getAttribute('data-math-style') === 'script';
  const tall = /[A-Z0-9bdfhkl]/.test(top.textContent!);
  const deep = /[fgjpqy,()]/.test(bottom.textContent!);
  return compact ? (deep ? 2 : tall ? 1 : 0) : deep || tall ? 4 : 3;
}
function sizeFences(pair: MathMLElement) {
  const left = pair.firstElementChild as MathMLElement;
  const right = pair.lastElementChild as MathMLElement;
  if (
    pair.children.length === 3 &&
    left.textContent === '(' &&
    pair.children[1].classList.contains('fm-smallmatrix') &&
    pair.children[1].children.length === 2 &&
    !pair.querySelector('mfrac, mtable mtable, msqrt, mroot, msubsup')
  ) {
    left.setAttribute('maxsize', '1.09em');
    right.setAttribute('maxsize', '1.09em');
    return;
  }
  // Keep ordinary fences at their natural advance around a single line,
  // including simple powers and indices. Chromium otherwise reserves the
  // widest variant and stretches to fit even a small script overhang.
  if (
    ['(', '[', '\\{', '|', '\\Vert'].includes(pair.dataset.pair!) &&
    !pair.querySelector('mfrac, ' + tallStructures)
  ) {
    if (pair.classList.contains('fm-inner')) {
      // A power on a boxed inner atom starts 0.5em above the baseline.
      // A single script line then fits the 1.44em variant.
      if (pair.querySelector('msubsup, :is(msub, msup) :is(msub, msup)')) return;
      if (pair.querySelector(':scope > msup.fm-inner')) {
        for (const sign of [left, right]) setFenceVariant(sign, 2);
        return;
      }
    }
    left.setAttribute('stretchy', 'false');
    right.setAttribute('stretchy', 'false');
    return;
  }
  if (!fenceWidths[left.textContent!]) return;
  const directFractions = pair.querySelectorAll(':scope > mfrac');
  if (!directFractions.length) return;
  if (pair.querySelector('mfrac mfrac, ' + tallMath)) return;
  const variant = Math.max(...Array.from(directFractions, fractionFenceVariant));
  for (const sign of [left, right]) setFenceVariant(sign, variant);
}

const gridBrackets: Record<string, string[]> = {
  pmatrix: ['(', ')'],
  bmatrix: ['[', ']'],
  Bmatrix: ['{', '}'],
  vmatrix: ['|', '|'],
  Vmatrix: ['‖', '‖'],
  cases: ['{', '.'],
  sqcases: ['[', '.'],
  drcases: ['.', '}'],
};
// Full-size inline math uses compact spacing and side limits, but starts
// fractions at the same size as display math.
type MathStyle = 'display' | 'full-inline' | 'text' | 'script' | 'scriptscript';
const scriptStyle = (style: MathStyle): MathStyle =>
  style === 'script' || style === 'scriptscript' ? 'scriptscript' : 'script';
const defaultLimits = (name: string, style: MathStyle) =>
  style === 'display' && operators.includes(name) && !integrals.includes(name);

// NewCMMath-Book MATH italic corrections for normal, script and scriptscript
// in thousandths of the current em. Missing entries are zero.
// TeX adds the overhang to an ordinary letter or a power, but tucks
// subscripts under it using the bottom-right math kern instead.
// prettier-ignore
const italicCorrection: Record<string, number[]> = {
  B: [25], C: [73, 52, 7], D: [4], E: [54, 30], F: [134, 128, 107], H: [78, 52, 7], I: [85, 58, 11],
  J: [106, 85, 46], K: [68, 47], M: [102, 79, 35], N: [106, 83, 41], O: [5], P: [140, 135, 110],
  R: [24, 16], S: [60, 36], T: [148, 143, 123], U: [105, 83, 41], V: [214, 214, 200],
  W: [132, 125, 98], X: [51, 24], Y: [209, 209, 193], Z: [68, 47],
  b: [14], c: [25, 12], d: [24, 8], f: [90, 75, 36], g: [25, 7], j: [13], k: [15], o: [12], p: [15],
  q: [34, 15], r: [13, 10, 9], v: [11], w: [3], y: [28, 9], z: [30, 3],
  '∂': [63, 52, 21], ℓ: [9], 𝛽: [36, 12], 𝛾: [53, 39, 4], 𝛿: [36, 10], 𝜁: [64, 34], 𝜂: [27, 6], 𝜃: [14],
  𝜈: [58, 42], 𝜉: [36, 4], 𝜊: [12], 𝜋: [25, 4], 𝜌: [13], 𝜍: [74, 52, 4], 𝜎: [24, 4],
  𝜏: [102, 83, 39], 𝜐: [12], 𝜓: [12], 𝜔: [10], 𝜙: [5], 𝜚: [13], 𝜛: [17],
};
function italic(char: string, style: MathStyle) {
  const index = style === 'scriptscript' ? 2 : style === 'script' ? 1 : 0;
  return italicCorrection[char]?.[index] ?? 0;
}
// New CM MATH top accent attachment points, measured from the center
// of the letter's advance in thousandths of an em, before italic correction.
// prettier-ignore
const accentOffset: Record<string, number> = {
  a: 22, b: -12, c: 100, d: 182, e: 67, f: 219, g: 78, h: -33, i: 74, j: 153, k: -12, l: 55, m: 17,
  n: 25, o: 72, p: 92, q: 58, r: 22, s: 62, t: 44, u: 19, v: 52, w: 47, x: 43, y: 59, z: 104,
  A: 175, B: 114, C: 138, D: 88, E: 136, F: 182, G: 93, H: 126, I: 127, J: 210, K: 120, L: 20, M: 140,
  N: 140, O: 114, P: 156, Q: 100, R: 84, S: 118, T: 106, U: 80, V: 122, W: 80, X: 114, Y: 108, Z: 144,
};
// prettier-ignore
const subKern: Record<string, number> = {
  B: -50, C: -80, D: -80, F: -110, G: -100, H: -20, I: -50, J: -50,
  K: -30, N: -40, O: -60, P: -100, Q: -20, T: -30, U: -60, V: -100,
  W: -100, X: -20, Y: -80, Z: -20,
  𝒜: -40, ℬ: -60, 𝒞: -100, 𝒟: -150, ℰ: -90, ℱ: -350, 𝒢: -80, ℋ: -160, ℐ: -180,
  𝒥: -150, 𝒦: -150, ℒ: -100, ℳ: -100, 𝒩: -200, 𝒪: -80, 𝒫: -250, 𝒬: -60, ℛ: -60,
  𝒮: -60, 𝒯: -300, 𝒰: -100, 𝒱: -250, 𝒲: -220, 𝒳: -140, 𝒴: -140, 𝒵: -40,
};

// New CM math kerns before punctuation, in thousandths of an em.
// prettier-ignore
const commaKern: Record<string, number> = {
  F: -80, G: -80, H: -80, I: -80, J: -60, K: -80, N: -80, O: -80, P: -60,
  Q: -80, T: -40, U: -80, W: -80,
};
const periodKern: Record<string, number> = {
  ...commaKern, B: -20, C: -20, D: -60, F: -60, G: -40, I: -40,
};

// FormaText GPOS kerning between Latin letters, in thousandths of an em.
// Separate MathML tokens keep caret and selection targets for every letter,
// so the browser cannot kern across them.
const textKern = new Map<string, number>();
for (const [amount, pairs] of [
  [-111, 'AV AW Av FA LV LW RV RW VA WA'],
  [
    -83,
    'AT AY Aw Ay Fa Fc Fd Fe Fg Fm Fn Fo Fp Fr Fs Fu Fv Fw Fy Fz Kv LT LY PA RT RY TA ' +
      'Ta Tc Td Te Tg Tn To Tp Tr Ts Tu Tv Tw Tx Tz Va Vc Vd Ve Vg Vm Vn Vo Vp Vr Vs Vu ' +
      'Vv Vw Vy Vz Wa Wc Wd We Wg Wm Wn Wo Wp Wr Ws Wu Wv Ww Wy Wz YA Ya Yc Yd Ye Yg Yn ' +
      'Yo Yp Yr Ys Yu Yv Yw Yx Yz eV hV hW kV kW mV mW nV nW',
  ],
  [-56, 'va'],
  [
    -28,
    'AC AG AO AQ AU Ac Ad Ae Ao Aq At Au DA DV DW DX DY FC FG FO FQ KC KG KQ Ko Kw OA ' +
      'OV OW OX OY Pa Pe Po RC RG RO RQ RU Rt Ru Rv Rw Ry Ty VC VG VO VQ WC WG WO WQ XC ' +
      'XG XO XQ av aw ay bv bw bx by ch ck hb ht hu hv hw hy kc ke ko mb mt mu mv mw my ' +
      'nb nt nu nv nw ny ov ow ox oy pv pw px py tw ty uw vc ve vo wa wc we wo ya ye yo',
  ],
  [28, 'II aj bc bd be bj bo bq gj oc od oe oj oo oq pc pd pe pj po pq'],
] as const) {
  for (const pair of pairs.split(' ')) textKern.set(pair, amount / 1000);
}

// TeX math spaces are measured in mu (1/18 of the current math em).
const mathSpaces: Record<string, number> = {
  ',': 3,
  thinspace: 3,
  ':': 4,
  ';': 5,
  '!': -3,
  negthinspace: -3,
};
// TeX treats / as an ordinary atom. The long implication macros include
// an additional thick space on each side of the relation.
const operatorSpaces: Record<string, number> = {
  '/': 0,
  ':': 5,
  '\\iff': 10,
  '\\implies': 10,
  '\\cdot': 4,
  '\\times': 4,
  '\\cap': 4,
  '\\cup': 4,
};

// Stretch just the shaft. MathML's horizontal variants can overshoot a
// short label, and some fonts have no stretchy paired arrows at all.
const arrowEnds = {
  head: 'M21 -24 C19 -13 10 -4 0 0 C10 4 19 13 21 24',
  double: 'M12 -25 Q3 -7 -18 0 Q3 7 12 25',
  hook: 'M0 0 A10 10 0 0 1 0 -20 H3',
  bar: 'M0 -24 V24',
  up: 'M0 0 Q14 -5 22 -22',
  down: 'M0 0 Q14 5 22 22',
};
type ArrowEnd = keyof typeof arrowEnds | null;
type Shaft = [ArrowEnd, ArrowEnd];
const shafts: Record<string, Shaft[]> = {
  '→': [[null, 'head']],
  '←': [['head', null]],
  '↔': [['head', 'head']],
  '↪': [['hook', 'head']],
  '↩': [['head', 'hook']],
  '↦': [['bar', 'head']],
  '↼': [['up', null]],
  '↽': [['down', null]],
  '⇀': [[null, 'up']],
  '⇁': [[null, 'down']],
  '⇆': [
    ['head', null],
    [null, 'head'],
  ],
  '⇄': [
    [null, 'head'],
    ['head', null],
  ],
  '⇋': [
    ['up', null],
    [null, 'down'],
  ],
  '⇌': [
    [null, 'up'],
    ['down', null],
  ],
  '=': [
    [null, null],
    [null, null],
  ],
  '⇒': [
    [null, 'double'],
    [null, 'double'],
  ],
  '⇐': [
    ['double', null],
    ['double', null],
  ],
  '⇔': [
    ['double', 'double'],
    ['double', 'double'],
  ],
};

function arrowMark(glyph: string) {
  function svg(tag: string, attrs: Record<string, string>) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const key in attrs) el.setAttribute(key, attrs[key]);
    return el;
  }
  const mark = m('mo', [], { 'aria-label': glyph });
  const drawing = svg('svg', { 'aria-hidden': 'true' });
  const description = svg('desc', {});
  description.textContent = glyph;
  drawing.append(description);
  const lines = shafts[glyph];
  // The centers of New CM's equals strokes are 0.194em apart.
  const offset =
    glyph === '⇄' || glyph === '⇆' ? 34 : lines[0].includes('double') || glyph === '=' ? 19.4 : 20;
  // Inset to the center of each end stroke. New CM's mapsto bar spans
  // 0.52em including the round caps, centered on the math axis.
  const inset = (end: ArrowEnd) => {
    if (end === 'double') return '0.26em';
    if (end === 'hook') return '0.17em';
    if (end === 'bar') return '0.076em';
    if (end === 'head') return '0.07em';
    return '0.055em';
  };
  mark.style.marginInline = inset(lines[0][0]) + ' ' + inset(lines[0][1]);
  lines.forEach((ends, i) => {
    const y = lines.length === 1 ? '50%' : 50 + (i ? offset : -offset) + '%';
    drawing.append(svg('line', { x1: '0', x2: '100%', y1: y, y2: y, 'stroke-width': '0.048em' }));
    ends.forEach((end, right) => {
      if (!end || (end === 'double' && i)) return;
      // Anchor a half-em square at the end of the variable-width line.
      const tip = svg('svg', {
        x: right ? '100%' : '0',
        y: end === 'double' ? '50%' : y,
        width: '0.5em',
        height: '0.5em',
        viewBox: '0 0 50 50',
        overflow: 'visible',
      });
      const path = svg('path', {
        d: arrowEnds[end],
        'stroke-width': end === 'up' || end === 'down' ? '4.2' : '4.8',
      });
      if (right) path.setAttribute('transform', 'scale(-1 1)');
      tip.append(path);
      drawing.append(tip);
    });
  });
  mark.append(drawing);
  return mark;
}

// Follow TeX's style transitions even for slots inside a larger expression.
function slotMathStyle(a: Structure, i: number, style: MathStyle): MathStyle {
  const { name } = a;
  if (name === 'displaystyle' || name === 'cedisplay') return 'display';
  if (name === 'textstyle') return 'text';
  if (fractions.includes(name)) {
    if (name === 'dfrac' || name === 'cfrac') return 'text';
    if (name === 'tfrac') return 'script';
    return style === 'display' || style === 'full-inline' ? 'text' : scriptStyle(style);
  }
  if (a.cols) {
    if (name === 'smallmatrix') return 'script';
    return name === 'aligned' || name === 'gathered' ? 'display' : 'text';
  }
  if (name === 'root' && i === 1) return 'scriptscript';
  if (
    operators.includes(name) ||
    Object.hasOwn(arrows, name) ||
    (stacks.includes(name) && i === 0) ||
    (braceScript(name) && i === 1) ||
    (['prescript', 'overunderset'].includes(name) && i < 2) ||
    ['fracslashed', 'tfracslashed', 'footnote'].includes(name)
  )
    return scriptStyle(style);
  return style;
}

function attachScripts(
  base: MathMLElement,
  sub: MathMLElement | undefined,
  sup: MathMLElement | undefined,
  style: MathStyle,
  limits: boolean,
) {
  const named = base.classList.contains('fm-function');
  const inner = base.classList.contains('fm-inner');
  const integral = /^[∫-∰]$/.test(base.textContent!) && !!base.dataset.operator;
  const scale = style === 'scriptscript' ? 1 : style === 'script' ? 0.5 / 0.7 : 0.7;
  if (limits) {
    // Explicit \limits must also stack in compact math.
    base.setAttribute('movablelimits', 'false');
    // A short lower limit still drops at least 0.6em below the operator.
    // Its 0.167em gap leaves 0.433em for the height of the label.
    if (named && sub)
      sub.firstElementChild!.after(m('mspace', [], { height: 0.433 / scale + 'em' }));
  } else if (
    !named &&
    (base.localName === 'mi' ||
      base.localName === 'mn' ||
      // A fixed pair takes scripts like its closing character.
      (base.dataset.pair && base.lastElementChild?.getAttribute('stretchy') === 'false'))
  ) {
    // TeX ignores a character's descender and ascender for script placement.
    // Let the font set the shifts and minimum gap on this normalized base.
    const char = base.textContent!;
    // An explicit normal variant also wraps pre-styled Unicode letters.
    // Only upright ASCII should skip the italic Latin metrics.
    const upright = base.hasAttribute('mathvariant') && /^[A-Za-z]$/.test(char);
    if (sub && base.localName === 'mi' && !upright) {
      const kern = subKern[char] ?? 0;
      base.style.removeProperty('padding-inline-end');
      if (kern) base.style.marginInlineEnd = kern / 1000 + 'em';
      const shift = italic(char, style) - kern;
      if (sup && shift) sup.style.paddingInlineStart = shift / (1000 * scale) + 'em';
    }
    base = m('mpadded', [base], {
      ...(sub && { depth: '0em' }),
      ...(sup && { height: '.55em' }),
    });
  }
  const tag =
    'm' + (sub ? (limits ? 'under' : 'sub') : '') + (sup ? (limits ? 'over' : 'sup') : '');
  const el = m(tag, [base, ...(sub ? [sub] : []), ...(sup ? [sup] : [])]);
  if (named) el.classList.add('fm-function');
  if (inner) el.classList.add('fm-inner');
  if (integral) {
    // TeX centers stacked limits on the advance including the correction,
    // then offsets them in opposite directions by half that correction.
    const correction = style === 'display' ? 0.45 : 0.18;
    if (limits) {
      el.style.marginInlineEnd = correction + 'em';
      if (sup) sup.style.translate = correction / scale + 'em';
    } else if (sub) {
      // Chromium tucks the subscript under the display variant only.
      if (style !== 'display') sub.style.translate = -correction / scale + 'em';
      sub.style.marginInlineEnd = -correction / scale + 'em';
    }
  }
  return el;
}
const styled: Record<string, number> = {
  mathbb: 0x1d538,
  mathcal: 0x1d49c,
  mathfrak: 0x1d504,
  mathbf: 0x1d400,
  mathit: 0x1d434,
  mathsf: 0x1d5a0,
  mathtt: 0x1d670,
  boldsymbol: 0x1d468,
};
const exceptions: Record<string, string> = {
  mathbbC: 'ℂ',
  mathbbH: 'ℍ',
  mathbbN: 'ℕ',
  mathbbP: 'ℙ',
  mathbbQ: 'ℚ',
  mathbbR: 'ℝ',
  mathbbZ: 'ℤ',
  mathcalB: 'ℬ',
  mathcalE: 'ℰ',
  mathcalF: 'ℱ',
  mathcalH: 'ℋ',
  mathcalI: 'ℐ',
  mathcalL: 'ℒ',
  mathcalM: 'ℳ',
  mathcalR: 'ℛ',
  mathcale: 'ℯ',
  mathcalg: 'ℊ',
  mathcalo: 'ℴ',
  mathfrakC: 'ℭ',
  mathfrakH: 'ℌ',
  mathfrakI: 'ℑ',
  mathfrakR: 'ℜ',
  mathfrakZ: 'ℨ',
  mathith: 'ℎ',
};
// The Greek math alphabets share the same order, including the variant letters.
const greek = 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡϴΣΤΥΦΧΨΩ∇αβγδεζηθικλμνξοπρςστυφχψω∂ϵϑϰϕϱϖ';
const greekStyles: Record<string, number> = {
  mathbf: 0x1d6a8,
  mathit: 0x1d6e2,
  boldsymbol: 0x1d71c,
};
function letter(char: string, style: string) {
  if (style === 'mathrm' || greekStyles[style]) {
    const code = char.codePointAt(0)!;
    const i =
      code >= 0x1d6a8 && code < 0x1d7ca ? (code - 0x1d6a8) % greek.length : greek.indexOf(char);
    if (i >= 0) return style === 'mathrm' ? greek[i] : String.fromCodePoint(greekStyles[style] + i);
  }
  if (style === 'mathscr') style = 'mathcal';
  if (/^\d$/.test(char)) {
    const start: Record<string, number> = {
      mathbb: 0x1d7d8,
      mathbf: 0x1d7ce,
      mathsf: 0x1d7e2,
      mathtt: 0x1d7f6,
      boldsymbol: 0x1d7ce,
    };
    if (start[style]) return String.fromCodePoint(start[style] + Number(char));
  }
  if (styled[style] && /^[A-Za-z]$/.test(char))
    return (
      exceptions[style + char] ??
      String.fromCodePoint(styled[style] + char.charCodeAt(0) - (char < 'a' ? 65 : 71))
    );
  return char;
}
function leaf(a: string, style: string, mathStyle: MathStyle) {
  if (a === '\\LaTeX') return m('mtext', ['LaTeX']);
  if (a === '\\checkbox{0}' || a === '\\checkbox{1}')
    return m('mtext', [a.endsWith('1}') ? '☑' : '☐']);
  const tally = /^\\tallymarks\{(\d+)\}$/.exec(a);
  if (tally) {
    const marks = m('mrow', [], { 'aria-label': tally[1] + ' tally marks' });
    for (let n = Number(tally[1]); n > 0; n -= 5) {
      const width = Math.min(n, 4) * 0.23 + 0.12 + 'em';
      marks.append(
        m('mspace', [], {
          width,
          height: '.74em',
          depth: '.08em',
          class: n >= 5 ? 'fm-tally fm-five' : 'fm-tally',
        }),
      );
    }
    return marks;
  }
  if (a.startsWith(drawingStart)) {
    const image = m('mspace', [], {
      width: '5em',
      height: '2em',
      depth: '.5em',
      class: 'fm-drawing',
    });
    image.style.backgroundImage = 'url(' + drawingImage(a) + ')';
    return image;
  }
  if (style === 'rawlatex') return m('mtext', [a === ' ' ? '\u00a0' : a]);
  if (a === '\\middle|') return bracket('|');
  const side = explicitSide(a);
  if (side) return bracket(side[2]);
  if (a === '\\varlimsup' || a === '\\varliminf')
    return m(
      a.endsWith('sup') ? 'mover' : 'munder',
      [m('mi', ['lim'], { mathvariant: 'normal' }), m('mo', ['¯'], { stretchy: 'true' })],
      { accent: 'true', accentunder: 'true' },
    );
  if (functions.includes(a.slice(1)) && a.startsWith('\\'))
    return m('mi', [a.slice(1)], { mathvariant: 'normal', class: 'fm-function' });
  const c = glyph(a);
  if (a.startsWith('\\') && Object.hasOwn(mathSpaces, a.slice(1))) {
    // Keep the original character for copying and give negative spaces no
    // operator glue. MathML boxes themselves cannot have negative widths.
    const space = m('mtext', [c]);
    const em = mathSpaces[a.slice(1)] / 18;
    space.style.width = Math.max(0, em) + 'em';
    if (em < 0) space.style.marginInlineEnd = em + 'em';
    return space;
  }
  if (style === 'text' && a === ' ') return m('mtext', ['\u00a0'], { class: 'fm-space' });
  if (style === 'text' || /^\s+$/.test(c) || Array.from(c).length > 1)
    return m('mtext', [c.replaceAll(' ', '\u00a0')]);
  if (/[0-9.]/.test(c)) return m('mn', [letter(c, style)]);
  if (/[\p{L}∞∂∇]/u.test(c)) {
    const el = m(
      'mi',
      [letter(c, style)],
      (style && style !== 'mathnormal') ||
        (a.startsWith('\\') && (/[A-ZΑ-Ω∞∇]/.test(c) || a.startsWith('\\up') || c.length > 1))
        ? { mathvariant: 'normal' }
        : {},
    );
    if (!style || style === 'mathnormal') {
      // Chromium measures the upright f before applying math-auto.
      // Reserve the italic descender above fraction rules and arrows.
      if (c === 'f' && !el.hasAttribute('mathvariant')) el.style.paddingBottom = '0.204em';
      const correction = italic(c, mathStyle);
      if (correction) el.style.paddingInlineEnd = correction / 1000 + 'em';
    }
    return el;
  }
  // Center both marks on the math axis. Keep the literal asterisk distinct
  // from \ast for copying. Its ink center is 0.535em above the baseline.
  const el = m('mo', [a === ':' ? '∶' : c], { stretchy: 'false' });
  if (a === '*') el.style.translate = '0 0.285em';
  if (Object.hasOwn(operatorSpaces, a)) {
    const gap = operatorSpaces[a] / 18 + 'em';
    el.setAttribute('lspace', gap);
    el.setAttribute('rspace', gap);
  }
  const size = heights.indexOf(a.slice(1));
  if (size > 0) el.style.fontSize = ['100%', '125%', '150%', '200%'][size];
  return el;
}

interface Line {
  path: number[];
  el: MathMLElement;
  base: MathMLElement;
  items: MathMLElement[];
}
export class Layout {
  constructor(private editable = false) {}
  lines = new Map<string, Line>();
  private row(row: Row, path: number[], mathStyle: MathStyle, style = ''): MathMLElement {
    // A nonempty row needs a baseline marker, not a strut. Extra height and
    // depth here affect the clearance of every enclosing MathML construct.
    const base = m(
      'mspace',
      [],
      row.length ? {} : { width: '.55em', height: '.74em', depth: '.21em' },
    );
    const el = m('mrow', [base], { 'data-math-style': mathStyle });
    const items: MathMLElement[] = [];
    this.lines.set(path.join(), { path, el, items, base });
    el.setAttribute('data-row', path.join());
    if (!row.length) el.classList.add('fm-empty');
    const plain = style === 'text' || style === 'rawlatex';
    const matches = plain ? undefined : matchDelimiters(row);
    const groups: MathMLElement[] = [];
    let target = el;
    for (let i = 0; i < row.length; i++) {
      const a = row[i];
      if (typeof a === 'string' && (plain || a !== "'")) {
        const mate = matches?.get(i);
        if (mate !== undefined) {
          // Only the content between these two delimiters sets their height.
          // Keep the item indices flat for pointer hits, selection and scripts.
          if (mate > i) {
            const side = explicitSide(a);
            const group = m('mrow', [], { 'data-pair': side?.[2] ?? a });
            if (side && mathStyle !== 'script' && mathStyle !== 'scriptscript')
              group.classList.add('fm-inner');
            groups.push(target);
            target.append(group);
            target = group;
          }
          const sign = bracket(explicitSide(a)?.[2] ?? a);
          if (this.editable && !sign.textContent) sign.classList.add('fm-null-delimiter');
          target.append(sign);
          items.push(sign);
          if (mate < i) {
            sizeFences(target);
            target = groups.pop()!;
          }
          continue;
        }
        const fixed = !plain && sizedBracket.exec(a);
        if (fixed && /^(?:[()[\]|/]|\\[\w{}]+)$/.test(fixed[3])) {
          const box = manualFence(fixed[1], fixed[2], fixed[3], [...path, i]);
          items.push(box);
          target.append(box);
          continue;
        }
        const f =
          !style && functions.find((f) => f[0] === a && row.slice(i, i + f.length).join('') === f);
        if (f) {
          for (const char of f) {
            const part = leaf(char, 'mathrm', mathStyle);
            items.push(part);
            target.append(part);
          }
          i += f.length - 1;
          continue;
        }
        const part = leaf(a, style, mathStyle);
        if ((style === 'text' || style === 'operatorname') && typeof row[i - 1] === 'string') {
          const kern = textKern.get(row[i - 1] + a);
          if (kern) part.style.marginInlineStart = kern + 'em';
        }
        if (this.editable && /^\\checkbox\{[01]\}$/.test(a))
          part.dataset.checkbox = [...path, i].join();
        if (style === 'ce' && /^\d$/.test(a)) {
          // Element and group counts are subscripts. Leading coefficients stay full size.
          const previous = row[i - 1];
          const count = typeof previous === 'string' && /^[a-zA-Z)\]]$/.test(previous);
          const last = target.lastElementChild as MathMLElement | null;
          if (count && last) {
            target.append(m('msub', [last, m('mrow', [part])], { class: 'fm-count' }));
            items.push(part);
            continue;
          }
          if (last?.classList.contains('fm-count')) {
            last.lastElementChild!.append(part);
            items.push(part);
            continue;
          }
        }
        if (arrowNames.has(a) && !style) part.dataset.arrow = [...path, i].join();
        if (a.startsWith(drawingStart)) part.dataset.drawing = [...path, i].join();
        if (this.editable && explicitSide(a)?.[2] === '.') part.classList.add('fm-null-delimiter');
        if (a.startsWith('\\') && operators.includes(a.slice(1)))
          this.markOperator(part, [...path, i], a.slice(1));
        const prev = row[i - 1];
        if (!style && typeof prev === 'string' && (a === ',' || a === '.')) {
          const kern = (a === ',' ? commaKern : periodKern)[prev];
          if (kern) part.style.marginInlineStart = kern / 1000 + 'em';
        }
        // Adjacent relation signs share the outer glue in TeX.
        if (!plain && prev === ':' && a === '=') {
          target.lastElementChild!.setAttribute('rspace', '0em');
          part.setAttribute('lspace', '0em');
        }
        // After a relation, binary operator or punctuation, a sign is unary.
        const unary =
          ['-', '+', '\\pm', '\\mp'].includes(a) &&
          (i === 0 ||
            (matches?.get(i - 1) ?? -1) > i ||
            target.lastElementChild?.classList.contains('fm-open') ||
            (typeof prev === 'string' && /^[=<>≤≥≠≈≡→⇒∈,:;(+−±∓×÷⋅]$/.test(glyph(prev))));
        if (unary) part.classList.add('fm-unary');
        // The baseline marker makes a leading relation look like an infix.
        if (!i && !path.length && part.localName === 'mo') part.setAttribute('lspace', '0em');
        const small = mathStyle === 'script' || mathStyle === 'scriptscript';
        if ((part.localName === 'mo' && small) || unary) {
          part.setAttribute('lspace', '0em');
          part.setAttribute('rspace', '0em');
        } else if (part.localName === 'mo' && ['…', '⋯'].includes(part.textContent!)) {
          // Ellipses are inner atoms. Adjacent punctuation and binary
          // operators already contribute their own glue.
          const gap = (neighbor: Row[number]) =>
            neighbor && !(typeof neighbor === 'string' && /^[+−=×÷⋅]$/.test(glyph(neighbor)))
              ? '0.1667em'
              : '0em';
          part.setAttribute('lspace', prev === ',' ? '0em' : gap(prev));
          part.setAttribute('rspace', gap(row[i + 1]));
        }
        items.push(part);
        target.append(part);
      } else if (a === "'" || a.name === '_' || a.name === '^') {
        const left =
          !target.lastElementChild || target.lastElementChild === base
            ? m('mspace', [], { width: '.12em' })
            : (target.lastElementChild as MathMLElement);
        const scripts: Record<string, MathMLElement> = {};
        const size = scriptStyle(mathStyle);
        for (;;) {
          const n = row[i];
          if (n === "'") {
            // Match New CM's double and triple prime advances while keeping
            // each apostrophe a separate caret stop in the parent row.
            const sup = (scripts['^'] ??= m('mrow', [], { 'data-math-style': size }));
            const mark = m('mo', ['′'], { stretchy: 'false', lspace: '0em', rspace: '0em' });
            if (sup.childElementCount)
              mark.style.marginInlineStart = size === 'script' ? '-0.167em' : '-0.189em';
            sup.append(mark);
            items.push(mark);
          } else if (typeof n !== 'string') {
            const child = this.row(n.slots[0], [...path, i, 0], size);
            scripts[n.name] = child;
            items.push(child);
          }
          const next = row[i + 1];
          if (next === "'" && !plain) {
            if (scripts['^'] && n !== "'") break;
          } else if (
            typeof next !== 'object' ||
            (next.name !== '^' && next.name !== '_') ||
            scripts[next.name]
          ) break;
          i++;
        }
        const limits = defaultLimits(left.dataset.operator ?? '', mathStyle);
        target.append(attachScripts(left, scripts['_'], scripts['^'], mathStyle, limits));
      } else {
        const part = this.composite(a, [...path, i], base, mathStyle);
        items.push(part);
        target.append(part);
      }
    }
    return el;
  }
  private markOperator(el: MathMLElement, path: number[], name: string) {
    el.dataset.operator = name;
    el.dataset.position = path.join();
    if (el.localName === 'mo' && path.at(-1) === 0) el.setAttribute('lspace', '0em');
  }
  private composite(a: Structure, path: number[], parentBase: MathMLElement, mathStyle: MathStyle) {
    const { name, cols } = a;
    // Let MathML measure a single styled letter's ink when positioning scripts.
    // Its editable slot shares the parent baseline, so it needs no extra mspace.
    const first = a.slots[0][0];
    if (
      (name.startsWith('math') || name === 'boldsymbol') &&
      a.slots[0].length === 1 &&
      typeof first === 'string' &&
      /^[A-Za-z]$/.test(first)
    ) {
      const el = leaf(first, name, mathStyle);
      const slot = [...path, 0];
      el.setAttribute('data-row', slot.join());
      this.lines.set(slot.join(), { path: slot, el, base: parentBase, items: [el] });
      return el;
    }
    function slotStyle(i: number) {
      if (name === 'ce' || name === 'cedisplay') return 'ce';
      if (textCommands.includes(name)) return 'text';
      if (name.startsWith('math') || ['operatorname', 'boldsymbol', 'rawlatex'].includes(name))
        return name;
      if (name === 'unit' || (name === 'qty' && i === 1)) return 'mathrm';
      return '';
    }
    const children = a.slots.map((s, i) =>
      this.row(s, [...path, i], slotMathStyle(a, i, mathStyle), slotStyle(i)),
    );
    if (name === 'text') {
      children[0].classList.add('fm-text');
      return children[0];
    }
    if (Object.hasOwn(arrows, name)) {
      const glyph = arrows[name];
      const mark = arrowMark(glyph);
      children.forEach((label, i) => {
        if (!this.editable && label.classList.contains('fm-empty')) label.style.display = 'none';
        // Reserve the lower limit's minimum baseline drop.
        if (i) label.firstElementChild!.after(m('mspace', [], { height: '.61em' }));
      });
      return m(
        children[1] ? 'munderover' : 'mover',
        children[1] ? [mark, children[1], children[0]] : [mark, children[0]],
        { class: 'fm-arrow', 'data-glyph': glyph },
      );
    }
    if (enclosures.includes(name)) return m('mrow', children, { class: 'fm-enclose fm-' + name });
    if (name === 'uuline') return m('mrow', children, { class: 'fm-double-line' });
    if (name === 'overunderset') return m('munderover', [children[2], children[1], children[0]]);
    if (name === 'prescript')
      return m('mmultiscripts', [children[2], m('mprescripts'), children[1], children[0]]);
    // The lowercase braket macros use fixed-size delimiters.
    if (name === 'bra' || name === 'ket') {
      const [left, right] = name === 'bra' ? ['\\langle', '|'] : ['|', '\\rangle'];
      const pair = m('mrow', [bracket(left, false), children[0], bracket(right, false)]);
      // TeX suppresses inner-atom spacing in scripts.
      if (mathStyle !== 'script' && mathStyle !== 'scriptscript') pair.classList.add('fm-inner');
      return pair;
    }
    if (name === 'braket' || name === 'expval')
      return m('mrow', [
        bracket('\\langle'),
        ...children.flatMap((el, i) => (i ? [bracket('|'), el] : [el])),
        bracket('\\rangle'),
      ]);
    if (name === 'qty')
      return m('mrow', [children[0], m('mspace', [], { width: '.18em' }), children[1]]);
    if (name === 'fracslashed' || name === 'tfracslashed') {
      const el = m('mrow', [
        m('msup', [m('mspace'), children[0]]),
        bracket('/'),
        m('msub', [m('mspace'), children[1]]),
      ]);
      if (name === 'tfracslashed') el.style.fontSize = '.85em';
      return el;
    }
    if (name === 'longdivision') {
      const bar = m('mrow', [bracket(')'), m('mrow', [children[2]], { class: 'fm-dividend' })]);
      const work = m('munder', [children[3], children[4]], {
        accentunder: 'true',
        class: 'fm-division-work',
      });
      const dividend = m('munderover', [bar, work, children[1]], {
        accent: 'true',
        accentunder: 'true',
      });
      return m('mrow', [children[0], dividend]);
    }
    if (name === 'footnote')
      return m('msup', [m('mspace'), m('mrow', [bracket('('), children[0], bracket(')')])]);
    if (name === 'label' || name === 'ref') {
      const icon = m('mtext', [name === 'label' ? '⚑' : '↗']);
      if (this.editable && name === 'ref') {
        icon.dataset.reference = [...path, 0].join();
        icon.setAttribute('aria-label', 'Go to anchor');
      }
      return m('mrow', [icon, children[0]], { class: 'fm-tag' });
    }
    if (name === 'rawlatex') return m('mrow', children, { class: 'fm-raw' });
    if (operators.includes(name)) {
      const sign = leaf('\\' + name, '', mathStyle);
      this.markOperator(sign, path, name);
      const centered = a.placement ? a.placement === 'limits' : defaultLimits(name, mathStyle);
      const bound = (i: number) => {
        if (a.omitted === i && !a.slots[i].length) {
          if (!this.editable) return;
          children[i].classList.add('fm-optional');
        }
        return children[i];
      };
      return attachScripts(sign, bound(1), bound(0), mathStyle, centered);
    }
    if (stacks.includes(name))
      return m(name === 'underset' ? 'munder' : 'mover', [children[1], children[0]], {
        class: 'fm-stack',
      });
    if (cols) {
      // TeX uses a minimum row strut, so a power or fraction can use
      // the available space before pushing other rows away.
      const cases = name.endsWith('cases');
      const strut = cases
        ? { height: '1.008em', depth: '.432em' }
        : { height: '.84em', depth: '.36em' };
      const rows = [];
      for (let j = 0; j < children.length; j += cols) {
        rows.push(
          m(
            'mtr',
            children.slice(j, j + cols).map((child, k) => {
              const cell = m('mtd', [child]);
              if (name !== 'smallmatrix') cell.prepend(m('mspace', [], strut));
              if (name === 'array') {
                const spec = a.columns ?? 'c'.repeat(cols);
                const prefix = spec.match(/\|*[lcr]/g)?.[k] ?? 'c';
                cell.style.textAlign = prefix.endsWith('l')
                  ? 'left'
                  : prefix.endsWith('r')
                    ? 'right'
                    : 'center';
                const line = '0.05em solid currentColor';
                if (prefix.startsWith('|')) cell.style.borderLeft = line;
                if (k === cols - 1 && spec.endsWith('|')) cell.style.borderRight = line;
                if (a.rules?.includes(j / cols)) cell.style.borderTop = line;
                if (j + cols === children.length && a.rules?.includes(children.length / cols))
                  cell.style.borderBottom = line;
              }
              if (cases || name === 'aligned')
                cell.style.textAlign = name === 'aligned' && k % 2 === 0 ? 'right' : 'left';
              return cell;
            }),
          ),
        );
      }
      const table = m('mtable', rows);
      table.classList.add('fm-' + name);
      const pair = gridBrackets[name];
      if (!pair) return table;
      const [left, right] = pair.map((sign) => bracket(sign));
      // TeX's delimiter factor and shortfall for a centered 10pt array.
      // Leave tall or nested cells to MathML when the strut is insufficient.
      if (!table.querySelector('mfrac, ' + tallMath)) {
        const height = rows.length * (cases ? 1.44 : 1.2);
        const size = Math.max(0.901 * height, height - 0.5) + 'em';
        for (const sign of [left, right]) sign.setAttribute('maxsize', size);
      }
      return m('mrow', [left, table, right]);
    }
    if (name === 'labeledmatrix') {
      const grid = children[1].querySelector(':scope > mtable');
      if (grid && grid.children.length > 1) {
        grid.classList.add('fm-labeled-matrix');
        grid.children[0].prepend(m('mtd'));
        grid.children[1].prepend(
          m('mtd', [], { class: 'fm-matrix-brace', rowspan: String(grid.children.length - 1) }),
        );
      }
      return m('mrow', [m('mpadded', [children[0]], { voffset: '-0.65em' }), children[1]]);
    }
    if (fractions.includes(name)) {
      const fraction = m('mfrac', children, name === 'binom' ? { linethickness: '0' } : {});
      if (name === 'binom') {
        const signs = [bracket('('), bracket(')')];
        if (mathStyle === 'display') {
          for (const sign of signs) sign.setAttribute('minsize', '2.99em');
        } else if (mathStyle !== 'full-inline' && !fraction.querySelector('mfrac, ' + tallMath)) {
          // Unlike a fenced fraction, a compact binomial uses the same
          // 1.09em delimiters for both short and tall letters and digits.
          for (const sign of signs) sign.setAttribute('maxsize', '1.09em');
        }
        return m('mrow', [signs[0], fraction, signs[1]], { class: 'fm-binom' });
      }
      if (name !== 'frac') fraction.dataset.mathStyle = name === 'tfrac' ? 'text' : 'display';
      return fraction;
    }
    if (name === 'sqrt' || name === 'root') {
      children[0] = m('mrow', [children[0]], { class: 'fm-radicand' });
      const sign = m(name === 'root' ? 'mroot' : 'msqrt', children);
      sign.classList.add('fm-radical');
      // A compact radical can fit a single level of powers under the
      // 1em sign when the base row has no descenders.
      if (
        mathStyle !== 'display' &&
        a.slots[0].every((atom) =>
          typeof atom === 'string'
            ? /^[A-Za-z0-9.-]$/.test(atom) && !/[fgjpqyQ]/.test(atom)
            : atom.name === '^' &&
              atom.slots[0].every((x) => typeof x === 'string' && /^[0-9]$/.test(x)),
        )
      )
        sign.classList.add('fm-short-radical');
      // Give each nesting level its own baseline stop, outside the bar.
      return this.editable ? m('mrow', [sign, m('mspace', [], { width: '0.14em' })]) : sign;
    }
    if (name === 'fence') return m('mrow', [bracket(a.left!), children[0], bracket(a.right!)]);
    if (name === 'overline' || name === 'underline' || name === 'widetilde')
      return m('mrow', children, { class: 'fm-' + name });
    if (Object.hasOwn(accents, name)) {
      const under =
        name.startsWith('under') || ['utilde', 'wideutilde', 'threeunderdot'].includes(name);
      const accent = m(
        under ? 'munder' : 'mover',
        [
          children[0],
          m('mo', [accents[name]], {
            ...(name === 'vec' ? { class: 'fm-vector' } : {}),
            stretchy: String(!['hat', 'tilde', 'bar', 'vec', 'utilde', 'underbar'].includes(name)),
          }),
        ],
        { accent: 'true', accentunder: 'true' },
      );
      if (!under) {
        accent.classList.add('fm-accent');
        accent.dataset.accent = name;
        if (
          a.slots[0].length === 1 &&
          typeof first === 'string' &&
          Object.hasOwn(accentOffset, first)
        ) {
          const shift = accentOffset[first] - italic(first, mathStyle) / 2;
          (accent.lastElementChild as MathMLElement).style.setProperty(
            '--fm-accent-shift',
            shift / 1000 + 'em',
          );
        }
      }
      if (name.startsWith('over') && name.endsWith('arrow')) accent.classList.add('fm-overarrow');
      if (braceScript(name)) {
        accent.classList.add('fm-' + name);
        // Only the body sets the stretch width, even when the label is wider.
        if (children[1]) return m(under ? 'munder' : 'mover', [accent, children[1]]);
      }
      return accent;
    }
    return m('mrow', children);
  }
  render(row: Row, display = true, inlineFractions: 'compact' | 'full' = 'compact') {
    this.lines.clear();
    const style = display ? 'display' : inlineFractions === 'full' ? 'full-inline' : 'text';
    return m('math', [this.row(row, [], style)], {
      display: display ? 'block' : 'inline',
    });
  }
  get(p: Point) {
    return this.lines.get(p.path.join())!;
  }
  caret(p: Point) {
    const { base } = this.get(p);
    const marker = base.getBoundingClientRect();
    if (marker.height) return marker;
    const em = parseFloat(getComputedStyle(base).fontSize);
    return new DOMRect(marker.left, marker.top - 0.74 * em, 0, 0.95 * em);
  }
  x(p: Point) {
    const l = this.get(p);
    const left = l.items[p.offset - 1]?.getBoundingClientRect();
    const right = l.items[p.offset]?.getBoundingClientRect();
    if (!left && !right) {
      const b = l.base.getBoundingClientRect();
      return b.left + b.width / 2;
    }
    if (!left) return right.left;
    if (!right) return left.right;
    return (left.right + right.left) / 2;
  }
  nearest(path: number[], x: number) {
    const line = this.lines.get(path.join())!;
    let distance = Infinity,
      index = 0;
    for (let i = 0; i <= line.items.length; i++) {
      const d = Math.abs(this.x(point(path, i)) - x);
      if (d < distance) {
        distance = d;
        index = i;
      }
    }
    return index;
  }
  hit(x: number, y: number) {
    let best = Infinity,
      path: number[] = [];
    for (const line of this.lines.values()) {
      // A matrix cell's padding belongs to the cell, not to the surrounding row.
      const container =
        line.el.parentElement?.localName === 'mtd' ? line.el.parentElement : line.el;
      const b = container.getBoundingClientRect();
      const dx = Math.max(0, b.left - x, x - b.right),
        dy = Math.max(0, b.top - y, y - b.bottom);
      // Only prefer a deeper slot when the pointer is actually inside it.
      // Beyond the formula edge parent and child often have the same distance.
      const distance = Math.hypot(dx, dy);
      if (distance < best || (distance === 0 && line.path.length >= path.length && x < b.right)) {
        best = distance;
        path = line.path;
      }
      const parent = line.el.parentElement;
      if (parent?.matches('.fm-underbrace,.fm-overbrace')) {
        const brace = parent.getBoundingClientRect();
        if (
          x >= brace.left &&
          x < brace.right &&
          y >= brace.top &&
          y <= brace.bottom &&
          (y <= b.top || y >= b.bottom)
        ) {
          best = 0;
          path = line.path;
        }
      }
      if (parent?.classList.contains('fm-radicand')) {
        const sign = parent.parentElement!;
        const r = sign.getBoundingClientRect();
        const wrapper = sign.parentElement!.getBoundingClientRect();
        if (y < r.top || y > r.bottom || x < wrapper.left) continue;
        // Include the last pixel of the bar in the exit target. MathML boxes
        // and the visible ink can round to different device pixels.
        const end = Math.min(b.right, r.right);
        if (x >= end - 1 && x < wrapper.right)
          return point(line.path.slice(0, -2), line.path.at(-2)! + 1);
        // Pressing the check mark or overbar activates the radicand.
        if (x < end && line.path.length > path.length) {
          best = 0;
          path = line.path;
        }
      }
    }
    return point(path, this.nearest(path, x));
  }
}
