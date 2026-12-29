// Integer coefficients in ascending order. Reject unsupported expressions
// before changing the editor. No execution of user-provided TeX or JavaScript.
export const operations = [
  'Simplify',
  'Expand',
  'Factor',
  'Differentiate',
  'Integrate',
  'Substitute',
] as const;
type Polynomial = number[];
function check(x: number) {
  if (!Number.isSafeInteger(x))
    throw new RangeError('Coefficient exceeds the exact integer range.');
  return x;
}
function trim(p: Polynomial) {
  while (p.length > 1 && !p.at(-1)) p.pop();
  return p;
}
function product(a: Polynomial, b: Polynomial) {
  if (a.length + b.length > 66) throw new RangeError('Maximum polynomial degree is 64.');
  const p = new Array<number>(a.length + b.length - 1).fill(0);
  for (const [i, x] of a.entries())
    for (const [j, y] of b.entries()) p[i + j] = check(p[i + j] + check(x * y));
  return trim(p);
}
function parse(source: string, variable: string) {
  const s = source
    .replace(/\\(?:left|right)(?=[()])/g, '')
    .replace(/\\(?:cdot|times)\b/g, '*')
    .replace(/\^\{(\d+)\}/g, '^$1')
    .replace(/\s/g, '');
  if (s.length > 2000) throw new RangeError('Expression too long.');
  let i = 0;
  const fail = () => {
    throw new SyntaxError('Enter a polynomial in ' + variable + ' with integer coefficients.');
  };
  function integer() {
    const match = s.slice(i).match(/^\d+/);
    if (!match) return fail();
    i += match[0].length;
    return check(Number(match[0]));
  }
  function expression(depth: number) {
    if (depth > 50) fail();
    const result = [0];
    do {
      let term = [s[i] === '-' ? -1 : 1];
      if (s[i] === '-' || s[i] === '+') i++;
      do {
        let base: Polynomial;
        if (s[i] === '(') {
          i++;
          base = expression(depth + 1);
          if (s[i++] !== ')') fail();
        } else if (s[i] === variable) {
          i++;
          base = [0, 1];
        } else base = [integer()];
        let power = 1;
        if (s[i] === '^') {
          i++;
          power = integer();
          if (power > 64) fail();
        }
        for (let k = 0; k < power; k++) term = product(term, base);
        if (s[i] === '*') i++;
        else if (s[i] !== variable && s[i] !== '(') break;
      } while (true);
      term.forEach((x, j) => (result[j] = check((result[j] ?? 0) + x)));
    } while (s[i] === '-' || s[i] === '+');
    return trim(result);
  }
  const p = expression(0);
  if (i !== s.length) fail();
  return p;
}
function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}
export function calculate(source: string, operation: string, variable = 'x', value = '') {
  if (!/^[a-zA-Z]$/.test(variable)) throw new Error('Choose a single letter for the variable.');
  let p = parse(source, variable);
  if (operation === 'Substitute') {
    if (!/^-?\d+$/.test(value)) throw new Error('Enter an integer replacement.');
    return String(p.reduceRight((sum, c) => check(check(sum * Number(value)) + c), 0));
  }
  let prefix = '';
  if (operation === 'Differentiate') p = p.slice(1).map((x, i) => check(x * (i + 1)));
  if (operation === 'Integrate') p.unshift(0);
  if (operation === 'Factor' && p.length > 1) {
    const common = p.reduce((d, c) => gcd(d, Math.abs(c)), 0) * Math.sign(p.at(-1)!);
    if (common !== 1) prefix = common === -1 ? '-' : String(common);
    p = p.map((x) => x / common);
    while (p[0] === 0) {
      prefix += variable;
      p.shift();
    }
    if (p.length === 3 && p[2] === 1) {
      const d = check(check(p[1] * p[1]) - check(4 * p[0]));
      const root = (-p[1] + Math.sqrt(d)) / 2;
      if (Number.isInteger(root)) {
        const factor = (x: number) => '(' + variable + (x > 0 ? '-' : '+') + Math.abs(x) + ')';
        return prefix + factor(root) + factor(-p[1] - root);
      }
    }
    if (!prefix)
      throw new Error('Factor supports common terms and monic quadratics with integer roots.');
    if (p.length === 1) return prefix;
  }
  let out = '';
  for (let i = p.length - 1; i >= 0; i--) {
    if (!p[i]) continue;
    out += p[i] < 0 ? '-' : out ? '+' : '';
    const x = Math.abs(p[i]),
      den = operation === 'Integrate' ? i : 1,
      d = gcd(x, den);
    if (den !== d) out += '\\frac{' + x / d + '}{' + den / d + '}';
    else if (x !== d || !i) out += String(x / d);
    if (i) out += variable + (i === 1 ? '' : '^{' + i + '}');
  }
  return prefix ? prefix + '(' + out + ')' : out || '0';
}
