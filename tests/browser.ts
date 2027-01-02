import { FormulaInput, Formula, commands, renderLatex } from '../src/index.js';
import { Layout } from '../src/render.js';
import { expandable } from '../src/model.js';
import { arrows, glyphs } from '../src/latex.js';
async function check() {
  const log = document.createElement('pre');
  document.body.prepend(log);
  function verify(label: string, result: boolean) {
    if (!result) throw Error(label);
    log.textContent += 'PASS ' + label + '\n';
  }
  try {
    for (const font of [
      'FormaMath',
      'FormaText',
      'FormaScript',
      'FormaScriptScript',
      'FormaMathFallback',
      'FormaTextFallback',
    ]) {
      const faces = await document.fonts.load('32px ' + font);
      verify(font + ' loaded', faces.length === 1 && faces[0].status === 'loaded');
    }
    await document.fonts.ready;
    const host = document.getElementById('input')!;
    const area = host.querySelector('textarea')!;
    const source = document.getElementById('output')!;
    const click = (selector: string) =>
      document.querySelector<HTMLButtonElement>(selector)!.click();
    const key = (key: string, shiftKey = false) =>
      area.dispatchEvent(
        new KeyboardEvent('keydown', { key, shiftKey, cancelable: true, bubbles: true }),
      );
    const type = (str: string) => {
      for (const ch of str) {
        area.value = ch;
        area.dispatchEvent(new InputEvent('input', { data: ch, bubbles: true }));
      }
    };
    const box = (s: string) => host.querySelector('.fm-field ' + s)!.getBoundingClientRect();
    const caret = () => box('.fm-caret');
    const row = (id: string) => box('[data-row="' + id + '"]');
    const baseline = (id: string) => box('[data-row="' + id + '"] > mspace').top;
    const caretBaseline = () => caret().top + caret().height * (0.74 / 0.95);
    // Compare baselines in em, independent of the viewport and device scale.
    const sample = document.createElement('div');
    // Use the report's 80 px/em to limit the impact of pixel rounding on Linux.
    sample.style.cssText = 'position:absolute;visibility:hidden;font-size:80px';
    document.body.append(sample);
    for (const display of [true, false]) {
      const mode = display ? 'display' : 'inline';
      const math = renderLatex('x_i+x^2+y_j^2+a^{b^{c^d}}', display);
      sample.replaceChildren(math);
      const slots = Array.from(math.querySelectorAll('[data-row]'));
      const size = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
      const y = (i: number) => slots[i].firstElementChild!.getBoundingClientRect().top;
      const shift = (i: number) => (y(i) - y(0)) / size(math);
      const rise = 0.363;
      verify(
        mode + ' lone and paired scripts follow TeX baselines',
        Math.abs(shift(1) - 0.247) < 0.025 &&
          Math.abs(shift(2) + rise) < 0.025 &&
          Math.abs(shift(3) - 0.247) < 0.025 &&
          Math.abs(shift(4) + rise) < 0.025,
      );
      verify(
        mode + ' nested powers stop shrinking at scriptscript size',
        slots.slice(-3).map(size).join() === '56,40,40',
      );
      const powers = renderLatex('x^n+(x+y)^n+\\left(\\frac{a}{b}\\right)^n', display);
      sample.replaceChildren(powers);
      const [plain, grouped, tall] = Array.from(
        powers.querySelectorAll('msup > :last-child > mspace:first-child'),
        (marker) => marker.getBoundingClientRect().top,
      );
      verify(
        mode + ' a simple parenthesis takes a normal power, while a tall fence raises it',
        Math.abs(grouped - plain) < 0.02 * size(powers) && tall < grouped - 0.05 * size(powers),
      );
      const manual = renderLatex('\\bigl(x\\bigr)^2', display);
      sample.replaceChildren(manual);
      const manualSigns = Array.from(manual.querySelectorAll('[data-bracket]'), (sign) =>
        sign.getBoundingClientRect(),
      );
      const power = manual.querySelector('msup > :last-child > mspace')!.getBoundingClientRect();
      const origin = manual.querySelector('mspace')!.getBoundingClientRect();
      verify(
        mode + ' manual fences keep the same variant and raise the power on the closing side',
        manualSigns.length === 2 &&
          manualSigns.every((r) => Math.abs(r.width / size(manual) - 0.422) < 0.01) &&
          Math.abs(manualSigns[0].top - manualSigns[1].top) < 1 &&
          Math.abs((origin.top - power.top) / size(manual) - 0.598) < 0.02,
      );
      const primes = renderLatex("T''_i+T_i'+\\text{it's}", display);
      sample.replaceChildren(primes);
      verify(
        mode + ' math primes share a script with indices and leave text alone',
        Array.from(primes.querySelectorAll('msubsup > :last-child'), (s) => s.textContent).join() ===
          '′′,′' && primes.querySelector('.fm-text')?.textContent === "it's",
      );
      verify(
        mode + ' Greek capitals default to upright and retain explicit italics',
        renderLatex('\\Delta\\mitDelta\\mathit{\\Delta}', display).textContent === 'Δ𝛥𝛥',
      );
      const digits = renderLatex('2^{2^2}', display);
      sample.replaceChildren(digits);
      const advances = Array.from(
        digits.querySelectorAll('mn'),
        (n) => n.getBoundingClientRect().width / size(n),
      );
      verify(
        mode + ' optical digit widths follow the New CM script alternates (' + advances.join(', ') + ')',
        [0.5, 0.569, 0.681].every((width, i) => Math.abs(width - advances[i]) < 0.005),
      );
      const fraction = renderLatex('\\frac{a}{b}+\\tfrac{a}{b}+\\dfrac{a}{b}', display);
      sample.replaceChildren(fraction);
      verify(
        mode + ' fraction styles',
        Array.from(fraction.querySelectorAll('mfrac > :first-child'), size).join() ===
          (display ? '80,56,80' : '56,56,80'),
      );
      const binomials = renderLatex('\\binom{n}{k}+\\binom{n-1}{2}', display);
      sample.replaceChildren(binomials);
      const [short, tallDigits] = Array.from(
        binomials.querySelectorAll('.fm-binom > mo:first-child'),
        (sign) => sign.getBoundingClientRect().height,
      );
      verify(
        mode + ' digits do not enlarge simple binomial delimiters',
        short > size(binomials) && Math.abs(short - tallDigits) < 1,
      );
      const roots = renderLatex(
        'x+\\sqrt{x}+\\sqrt{y}+\\sqrt[3]{x}+\\sqrt[12]{x}+\\sqrt[123]{x}',
        display,
      );
      sample.replaceChildren(roots);
      const base = roots.querySelector('mspace')!.getBoundingClientRect().top;
      // Measure the space reserved in the line, independently of the
      // paint offset applied to the radical sign.
      const depth = (tex: string) => {
        const formula = renderLatex(tex, display);
        sample.append(formula);
        const line = formula.firstElementChild!;
        const baseline = line.firstElementChild!.getBoundingClientRect().top;
        return (line.getBoundingClientRect().bottom - baseline) / size(formula);
      };
      // TeX leaves about 0.19em below x in display math and 0.24em inline.
      // A descender shifts the same radical down by half its extra depth.
      const xDepth = display ? 0.1865 : 0.2355;
      verify(
        mode + ' radicals center short contents on the surrounding baseline',
        Math.abs(depth('\\sqrt{x}') - xDepth) < 0.02 &&
          Math.abs(depth('\\sqrt{y}') - xDepth - 0.1) < 0.02 &&
          Math.abs(depth('\\sqrt[3]{x}') - xDepth) < 0.02 &&
          Math.abs(roots.querySelector('msqrt mspace')!.getBoundingClientRect().top - base) < 1,
      );
      const gaps = Array.from(roots.querySelectorAll('mroot'), (root) => {
        const [body, index] = root.children;
        return (
          (body.getBoundingClientRect().left - index.getBoundingClientRect().right) / size(root)
        );
      });
      verify(
        mode + ' wider root indices grow left from the same position above the hook',
        gaps.length === 3 && gaps.every((gap) => Math.abs(gap - 0.277) < 0.03),
      );
      const integral = renderLatex('\\oint_C F+\\int\\limits_0^1 f', display);
      sample.replaceChildren(integral);
      const [contour, stacked] = integral.querySelectorAll('msub, munderover');
      const [symbol, sub] = Array.from(contour.children, (el) => el.getBoundingClientRect());
      const correction = display ? 0.45 : 0.18;
      const center = (el: Element) => {
        const r = el.getBoundingClientRect();
        return (r.left + r.right) / 2;
      };
      const [sign, lower, upper] = Array.from(stacked.children, center);
      verify(
        mode + ' integral bounds follow the italic correction',
        Math.abs((symbol.right - sub.left) / size(integral) - correction) < 0.01 &&
          Math.abs(lower - sign) / size(integral) < 0.01 &&
          Math.abs((upper - sign) / size(integral) - correction) < 0.01,
      );
      const labels = renderLatex('A\\xleftarrow[i]{\\text{inverse}}B', display);
      sample.replaceChildren(labels);
      const word = labels.querySelector('.fm-text')!;
      verify(
        mode + ' kerning preserves separate text targets in arrow labels',
        word.querySelectorAll('mtext').length === 7 &&
          Math.abs(word.getBoundingClientRect().width / size(labels) - 2.086) < 0.005,
      );
      // Spot-check 10pt New Computer Modern Book boxes from compare:latex
      // without requiring a TeX installation in CI.
      const widths: [string, number][] = [
        ['1/2', 1.5],
        ['[0,1]', 2.007],
        ['(x^2)', 1.804],
        ['(a_i)^2', 2.1],
        ['\\mathcal F_n', 1.104],
        ['\\sigma_i^2', 1.049],
        ["f'(x)", 2.271],
        ["T''", 1.241],
        ['\\sim x', 1.623],
        ['\\frac1x\\sin y', display ? 2.891 : 2.773],
        ['\\bra{a}\\ket{b}', 2.473],
        ['H_p\\ket{\\psi_0}', 3.218],
        ['\\ket{\\psi}', 1.33],
        ['\\bra{\\psi}', 1.33],
        ['\\operatorname{alg}(I,B_G,P_G)\\ket{+}^{\\otimes n}', 8.704],
        ['\\dim\\!\\left(\\operatorname{alg}(I,B_T,P_T,X_v)\\ket{+}^{\\otimes |T|}\\right)', 13.494],
        ['\\mathbf 1_{\\{|T_v|>K\\}}', 3.821],
        ['\\ell\\left(0\\right)=0,\\qquad\\ell\\left(u\\right)', 8.092],
        ['H(T):=\\sum_{u\\in T}h(T_u)', display ? 8.146 : 9.258],
        ['\\sum_i\\bigl(1+\\log_2 d_{T_i,\\rho_i}\\bigr)', display ? 8.202 : 8.153],
        ['A\\xrightarrow[g]{f}B', 3.09],
        ['A\\xRightarrow{f}B\\xLeftarrow{g}C', 5.714],
        ['X\\xleftarrow{a+b+c}Y', 5.01],
        ['A\\xrightarrow[a+b+c]{x}B', 4.875],
        ['X\\xrightarrow{\\text{composition}}Y', 6.448],
        ['A\\xLeftrightarrow[b]{a+b}B', 4.474],
        ['A\\xrightleftharpoons[k_2]{k_1}B', 3.439],
        ['a^2+b^2=c^2', 5.349],
        ['2^{2^{2^x}}', 1.758],
        ['f^2+T_i+V_n^2+Y^k', 8.117],
        ['\\frac{\\frac{a}{b}}{\\frac{c}{d}}', display ? 0.914 : 0.867],
        ['\\sqrt{x}+\\sqrt{y}+\\sqrt{2}', 6.534],
        ['x=-y+3(-z)', 6.975],
        ['a:b=c:d', 4.975],
        ['x>0\\quad\\text{for all }x\\in A', 8.87],
        ['\\lim_{x\\to0}\\frac{\\sin x}{x}=1', display ? 5.759 : 6.667],
        ['\\binom{n}{k}=\\frac{n!}{k!(n-k)!}', display ? 8.152 : 5.797],
        ['a\\cdot b\\times c\\div d', 5.141],
        ['\\left\\langle u,v\\right\\rangle', 2.291],
        ['\\left(\\frac{a}{b}\\right)^2', display ? 2.417 : 1.972],
        ['\\left[\\frac{1}{1+x}\\right]_0^1', display ? 3.994 : 2.925],
        ['\\left(\\sum_{k=1}^n a_k\\right)^2', display ? 4.825 : 5.157],
        ['\\oint_C F\\cdot dr=0', display ? 5.722 : 5.658],
        ['\\begin{aligned}a&=b+c\\\\d&=e-f\\end{aligned}', 4.146],
        ['\\left(\\begin{smallmatrix}a&b\\\\c&d\\end{smallmatrix}\\right)', 2.311],
      ];
      for (const [tex, expected] of widths) {
        const formula = renderLatex(tex, display);
        sample.replaceChildren(formula);
        const width = formula.firstElementChild!.getBoundingClientRect().width / size(formula);
        verify(mode + ' TeX width of ' + tex, Math.abs(width / expected - 1) < 0.02);
      }
      for (const [name, glyph] of Object.entries(arrows)) {
        const formula = renderLatex('A\\' + name + '[a+b+c]{f}B', display);
        sample.replaceChildren(formula);
        const em = size(formula);
        const axis = formula.querySelector('mspace')!.getBoundingClientRect().top - 0.25 * em;
        const arrow = formula.querySelector('.fm-arrow')!;
        const [mark, lower, upper] = Array.from(arrow.children, (el) => el.getBoundingClientRect());
        verify(
          mode + ' ' + name + ' spans the wider label on the math axis',
          arrow.firstElementChild!.textContent === glyph &&
            Math.abs((mark.top + mark.bottom) / 2 - axis) < 0.02 * em &&
            mark.left < lower.left &&
            mark.right > lower.right &&
            upper.bottom < mark.top + 0.05 * em &&
            lower.top > mark.bottom,
        );
      }
      const mapsto = renderLatex('X\\xmapsto{f}Y', display);
      sample.replaceChildren(mapsto);
      const bar = mapsto.querySelector('.fm-arrow path')!.getBoundingClientRect();
      const axis = mapsto.querySelector('mspace')!.getBoundingClientRect().top - 0.25 * size(mapsto);
      verify(
        mode + ' mapsto bar spans the math axis with room for round caps',
        Math.abs(bar.height / size(mapsto) - 0.48) < 0.01 &&
          Math.abs((bar.top + bar.bottom) / 2 - axis) < 0.02 * size(mapsto),
      );
      const lowerOnly = renderLatex('\\xrightarrow[0]{}', display);
      sample.replaceChildren(lowerOnly);
      verify(
        mode + ' lower-only arrow omits empty upper placeholder',
        lowerOnly.querySelector('.fm-empty')!.getBoundingClientRect().width === 0,
      );
      const spaces = renderLatex('a\\!b+a\\,b', display);
      sample.replaceChildren(spaces);
      const letters = Array.from(spaces.querySelectorAll('mi'), (el) => el.getBoundingClientRect());
      verify(
        mode + ' positive and negative thin spaces use three mu',
        Math.abs((letters[1].left - letters[0].right) / size(spaces) + 1 / 6) < 0.01 &&
          Math.abs((letters[3].left - letters[2].right) / size(spaces) - 1 / 6) < 0.01,
      );
      const nested = renderLatex('\\sqrt{\\sqrt{x}}', display);
      sample.replaceChildren(nested);
      const [outer, inner] = Array.from(nested.querySelectorAll('msqrt'), (el) =>
        el.getBoundingClientRect(),
      );
      const extra = (inner.top - outer.top - (outer.bottom - inner.bottom)) / size(nested);
      verify(
        mode + ' nested root shares excess height above and below',
        Math.abs(extra - (display ? 0.23 : 0.13)) < 0.02,
      );
      const limits = renderLatex(
        '\\lim_{x\\to 0}+\\sum_{i=1}^n+\\sum\\limits_i^n+\\sum\\nolimits_i^n+\\int_0^1+\\frac{\\sum_i x_i}{n}',
        display,
      );
      sample.replaceChildren(limits);
      const signs = Array.from(limits.querySelectorAll('[data-operator]'));
      verify(
        mode + ' default, forced and nested limit placement',
        signs.map((s) => s.parentElement!.localName).join() ===
          (display ? 'munder,munderover' : 'msub,msubsup') + ',munderover,msubsup,msubsup,msub',
      );
      const forced = signs[2];
      verify(
        mode + ' forced limits remain stacked',
        forced.getBoundingClientRect().top >=
          forced.parentElement!.lastElementChild!.getBoundingClientRect().bottom - 1,
      );
    }
    sample.remove();
    click('#new');
    verify('focus and caret', document.activeElement === area && caret().height > 12);
    type('x/y');
    verify('literal slash', source.textContent === 'x/y');
    click('#new');
    type('\\mathfrak');
    key('Enter');
    type('ACHIRZgz');
    verify('Fraktur source', source.textContent === '\\mathfrak{ACHIRZgz}');
    verify(
      'Fraktur letters including Unicode exceptions',
      host.querySelector('.fm-field math')?.textContent === '𝔄ℭℌℑℜℨ𝔤𝔷',
    );
    click('#new');
    type('Z_p');
    key('ArrowRight');
    type('+\\mathbb{Z}');
    key('Enter');
    type('_p');
    verify(
      'blackboard and plain Z have aligned subscripts',
      source.textContent === 'Z_{p}+\\mathbb{Z}_{p}' &&
        Math.abs(baseline('1,0') - baseline('4,0')) < 1,
    );
    key('Home');
    key('ArrowLeft');
    key('ArrowLeft');
    verify(
      'styled letter caret uses the main baseline',
      Math.abs(caretBaseline() - baseline('')) < 1,
    );
    type('X');
    verify('styled base remains editable', source.textContent === 'Z_{p}+\\mathbb{ZX}_{p}');
    click('#new');
    type('\\fr');
    verify(
      'query kept separate',
      source.textContent === '' &&
        host.querySelector('[aria-selected=true] .fm-name')?.textContent === '\\frac',
    );
    key('Enter');
    verify('two placeholders', host.querySelectorAll('.fm-field .fm-empty').length === 2);
    type('a');
    key('Tab');
    type('b');
    verify('fraction', source.textContent === '\\frac{a}{b}' && row('0,0').bottom < row('0,1').top);
    verify(
      'denominator caret',
      Math.abs(caretBaseline() - baseline('0,1')) < 1 &&
        Math.abs(caret().left + 1 - row('0,1').right) < 2,
    );
    key('ArrowRight');
    type('c');
    key('ArrowLeft', true);
    type('\\sq');
    key('Enter');
    type('z');
    verify('wrap selection before c', source.textContent === '\\frac{a}{b}\\sqrt{zc}');
    key('ArrowRight');
    key('ArrowRight');
    key('ArrowLeft', true);
    type('\\fr');
    key('Escape');
    verify('cancel preserves selection', !!host.querySelector('.fm-selected'));
    click('[data-command="undo"]');
    verify('undo', source.textContent === '\\frac{a}{b}\\sqrt{c}');
    click('[data-command="redo"]');
    const a = row('0,0');
    // Untrusted events cannot capture a pointer, so use the layout via a real click in the Playwright test.
    verify('numerator geometry', a.width > 5 && a.height > 5);
    click('#new');
    click('[data-command="matrix"]');
    type('1');
    key('Tab');
    type('2');
    key('Tab');
    type('3');
    key('Tab');
    type('4');
    click('[data-action="row+"]');
    verify('matrix slots', host.querySelectorAll('.fm-field mtd').length === 6);
    click('[data-action="bmatrix"]');
    verify('brackets', source.textContent!.includes('bmatrix'));
    click('#new');
    type('\\sq');
    verify(
      'root variants',
      [...host.querySelectorAll('.fm-name')]
        .slice(0, 3)
        .map((b) => b.textContent)
        .join(' ')
        .includes('cuberoot'),
    );
    key('Enter', true);
    type('3');
    key('Tab');
    type('x');
    verify('expanded radical', source.textContent === '\\sqrt[3]{x}');
    click('#new');
    type('\\');
    key('ArrowRight');
    key('ArrowRight');
    verify(
      'Greek symbols',
      host.querySelector('.fm-menu [aria-selected=true] .fm-name')?.textContent === '\\alpha',
    );
    key('Enter');
    type('x');
    verify('symbol insertion', source.textContent === '\\alpha x');
    click('#new');

    const mouse = (target: Element, event: string, opts: MouseEventInit = {}) => {
      const rect = target.getBoundingClientRect();
      target.dispatchEvent(
        new PointerEvent(event, {
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
          bubbles: true,
          cancelable: true,
          ...opts,
        }),
      );
    };
    const find = (selector: string) => host.querySelector<HTMLElement>('.fm-field ' + selector)!;
    const value = () => source.textContent;
    const place = (x: number, y: number) => {
      const field = host.querySelector('.fm-viewport')!;
      for (const event of ['pointerdown', 'pointerup'])
        mouse(field, event, { clientX: x, clientY: y });
    };
    type('1(2');
    verify(
      'no automatic closer or nested slot',
      value() === '1(2' && !find('.fm-active') && !find('.fm-empty'),
    );
    const plainParenWidth = box('[data-row=""] > mo').width;
    type(')3');
    verify('matching pair in outer row', value() === '1\\left(2\\right)3' && !!find('[data-pair]'));
    verify(
      'matching a simple pair keeps both parentheses at their natural width',
      ['first', 'last'].every(
        (side) => Math.abs(box('[data-pair] > mo:' + side + '-child').width - plainParenWidth) < 1,
      ),
    );
    key('ArrowLeft');
    key('Backspace');
    verify('delete only the close', value() === '1(23' && !find('[data-pair]'));
    click('[data-command=undo]');
    key('ArrowLeft', true);
    verify('select only closing parenthesis', find('.fm-selected')?.textContent === ')');
    key('ArrowRight');
    const endParen = box('[data-pair] > mo:last-child');
    place(endParen.left + 1, endParen.top + endParen.height / 2);
    type('7');
    verify('click inside closing parenthesis', value() === '1\\left(27\\right)3');
    const closeParen = box('[data-pair] > mo:last-child');
    place(closeParen.right - 1, closeParen.top + closeParen.height / 2);
    type('8');
    verify('click outside closing parenthesis', value() === '1\\left(27\\right)83');
    click('#new');
    type('789');
    key('Home', true);
    type('[4');
    verify('wrap and resume outside', value() === '\\left[789\\right]4');
    click('#new');
    type('\\paren');
    verify(
      'parenthesis pair leads suggestions',
      host.querySelector('[aria-selected=true] .fm-name')?.textContent === '\\parenthesis-pair',
    );
    key('Enter');
    type('x');
    key('ArrowRight');
    type('+');
    verify('pair command puts caret inside', value() === '\\left(x\\right)+');
    type('(');
    click('[data-command=frac]');
    type('1');
    key('Tab');
    type('2');
    key('ArrowRight');
    const unmatchedHeight = box('[data-row=""] > mo:last-of-type').height;
    type(')');
    const pairHeights = () =>
      Array.from(
        host.querySelectorAll('.fm-field [data-pair] > mo:first-child'),
        (sign) => sign.getBoundingClientRect().height,
      );
    const heights = pairHeights();
    verify(
      'only matched tall contents stretch the pair',
      heights.length === 2 && heights[1] > heights[0] * 1.3 && heights[1] > unmatchedHeight * 1.3,
    );
    type('^2');
    verify('script follows entire parenthesized fraction', !!find('msup > [data-pair] > mfrac'));
    key('ArrowRight');
    key('Backspace');
    key('Backspace');
    verify(
      'removing one side cancels stretch',
      pairHeights().length === 1 && !!find('mfrac') && value() === '\\left(x\\right)+(\\frac{1}{2}',
    );
    click('#new');
    click('[data-command=paren]');
    type('x');
    key('ArrowRight');
    type('y');
    verify('parenthesis toolbar shortcut', value() === '\\left(x\\right)y');
    click('#new');
    type('(-x)');
    const minus = box('[data-pair] > mo:nth-child(2)');
    verify(
      'unary minus has no extra space inside parentheses',
      Math.abs(minus.left - box('[data-pair] > mo:first-child').right) < 1 &&
        Math.abs(box('[data-pair] > mi').left - minus.right) < 1,
    );
    click('#new');
    type('\\underbrace');
    verify('underbrace offers expansion', !!host.querySelector('[aria-selected=true] .fm-expand'));
    key('Enter');
    type('a+b');
    const addLabel = find('.fm-add-label');
    const brace = box('.fm-underbrace');
    const centerX = (rect: DOMRect) => rect.left + rect.width / 2;
    const addBox = addLabel.getBoundingClientRect();
    verify(
      'plus centered below the active underbrace',
      !addLabel.hidden &&
        addBox.top >= brace.bottom &&
        Math.abs(centerX(addBox) - centerX(brace)) < 1,
    );
    key('Tab');
    verify('plus hidden outside the brace', addLabel.hidden === true);
    place(centerX(brace), brace.bottom - 1);
    verify('clicking the brace reactivates its body', !addLabel.hidden);
    addLabel.click();
    verify(
      'plus opens only the label',
      addLabel.hidden && !!find('[data-row="0,1"].fm-active') && value() === '\\underbrace{a+b}_{}',
    );
    type('abcdefghij');
    const mark = box('.fm-underbrace');
    const label = row('0,1');
    verify(
      'a wide label is centered below the original brace',
      label.top >= mark.bottom &&
        label.width > mark.width &&
        Math.abs(mark.width - brace.width) < 1 &&
        Math.abs(centerX(label) - centerX(mark)) < 1,
    );
    key('Home');
    key('Backspace');
    verify('only label marked for removal', !!find('[data-row="0,1"].fm-danger'));
    key('Backspace');
    verify('remove label and keep brace', value() === '\\underbrace{a+b}' && !addLabel.hidden);
    click('#new');
    type('\\overbrace');
    key('Enter');
    type('a+b');
    const over = box('.fm-overbrace');
    const overPlus = addLabel.getBoundingClientRect();
    verify(
      'plus above the overbrace',
      !addLabel.hidden &&
        overPlus.bottom <= over.top &&
        Math.abs(centerX(overPlus) - centerX(over)) < 1,
    );
    addLabel.click();
    type('n');
    verify(
      'overbrace label above and centered',
      value() === '\\overbrace{a+b}^{n}' &&
        row('0,1').bottom <= box('.fm-overbrace').top &&
        Math.abs(centerX(row('0,1')) - centerX(row('0,0'))) < 1,
    );
    for (const name of ['rightarrow', 'xleftrightarrows', 'xrightleftarrows']) {
      click('#new');
      type('\\' + name);
      key('Enter', true);
      type('abc');
      key('Tab');
      type('x');
      const expanded = name === 'rightarrow' ? 'xrightarrow' : name;
      verify(
        'expanded labels for ' + name,
        value() === '\\' + expanded + '[x]{abc}' && row('0,0').bottom < row('0,1').top,
      );
      for (const id of ['0,0', '0,1']) {
        const label = row(id);
        place(centerX(label), label.top + label.height / 2);
        verify('reenter ' + name + ' label ' + id, !!find('[data-row="' + id + '"].fm-active'));
      }
    }
    click('#new');
    type('\\xmapsto');
    key('Enter');
    verify('arrow starts without labels', value() === '\\mapsto' && !find('.fm-active'));
    const arrow = find('[data-arrow]');
    const leftEdge = arrow.getBoundingClientRect().left + 1;
    mouse(arrow, 'pointerdown', { clientX: leftEdge });
    mouse(arrow, 'pointerup', { clientX: leftEdge });
    verify(
      'arrow plus and caret before arrow',
      !find('.fm-add-arrow').hidden && caret().left < leftEdge,
    );
    click('.fm-add-arrow');
    type('a');
    key('Tab');
    type('b');
    verify(
      'clicking plus opens both arrow labels',
      value() === '\\xmapsto[b]{a}' && row('0,0').bottom < row('0,1').top,
    );
    key('Tab', true);
    key('Home');
    key('Backspace');
    verify(
      'removing the required label previews both labels',
      !!find('[data-row="0,0"].fm-danger') &&
        !!find('[data-row="0,1"].fm-danger') &&
        !!host.querySelector('.fm-warning')?.textContent?.includes('both arrow labels'),
    );
    key('Escape');
    verify('cancel keeps both labels', value() === '\\xmapsto[b]{a}' && !find('.fm-danger'));
    key('Backspace');
    key('Backspace');
    verify('removing both labels keeps the arrow', value() === '\\mapsto' && !!find('[data-arrow]'));
    click('#new');
    type('\\tallymarks');
    key('Enter');
    type('7');
    verify('five tally marks then baseline', value() === '\\tallymarks{5}7' && !!find('.fm-five'));
    click('#new');
    type('\\longdivision');
    key('Enter');
    verify(
      'long division starts in quotient',
      !!find('[data-row="0,1"].fm-active') &&
        row('0,1').bottom <= row('0,2').top &&
        row('0,3').bottom <= row('0,4').top,
    );
    type('1');
    key('Tab');
    type('2');
    verify('tab exits long division', value() === '\\longdivision{}{1}{}{}{}2');
    click('#new');
    type('\\anchor-tag');
    key('Enter');
    type('eq_1');
    key('Tab');
    type('\\anchor-tag-ref');
    key('Enter');
    click('[aria-label="Reference eq_1"]');
    verify('insert a reference to a local tag', value() === '\\label{eq_1}\\ref{eq_1}');
    mouse(find('[data-reference]'), 'pointerdown');
    type('a');
    verify(
      'jump to tag and update its reference',
      value() === '\\label{eq_1a}\\ref{eq_1a}' && !!find('[data-row="0,0"].fm-active'),
    );
    click('#new');
    type('\\matrix');
    key('Enter');
    verify(
      'plain matrix has no surrounding delimiters',
      value()?.startsWith('\\begin{matrix}') === true && !find('mo[fence]'),
    );
    click('#new');
    type('\\labeled-matrix');
    key('Enter');
    type('m');
    const matrixBrace = box('.fm-matrix-brace');
    verify(
      'matrix brace spans the two body rows below the header',
      !!find('[data-row="0,0"].fm-active') &&
        matrixBrace.top >= row('0,1,0,0').bottom &&
        matrixBrace.bottom >= row('0,1,0,5').bottom &&
        matrixBrace.left >= row('0,0').right,
    );
    key('Tab');
    type('z');
    verify(
      'tab from matrix label returns to baseline',
      value()?.endsWith('\\end{matrix}}z') === true,
    );
    click('#new');
    type('\\ce');
    key('Enter');
    type('2C12H22O11');
    verify(
      'chemical counts exclude coefficients',
      value() === '\\ce{2C12H22O11}' &&
        host.querySelectorAll('.fm-field msub.fm-count').length === 3 &&
        find('.fm-count').textContent === 'C12',
    );
    click('#new');
    type('\\checkbox');
    key('Enter');
    mouse(find('[data-checkbox]'), 'pointerdown');
    verify(
      'toggle checkbox',
      value() === '\\checkbox{1}' && find('[data-checkbox]').textContent === '☑',
    );
    click('#new');
    type('\\boldsymbol');
    key('Enter');
    type('\\alpha');
    key('Enter');
    key('Tab');
    type('\\mathrm');
    key('Enter');
    type('\\alpha');
    key('Enter');
    verify('bold and upright Greek', find('math').textContent === '𝜶α');
    click('#new');
    type('\\bigl');
    key('Enter');
    mouse(find('[data-bracket]'), 'pointerdown');
    click('[aria-label="Size Bigg"]');
    click('[aria-label="Closing bracket"]');
    key('Escape');
    verify('manual bracket controls', value() === '\\Biggr)');
    click('#new');
    type('\\underbrace');
    key('Enter', true);
    type('x');
    key('Tab');
    type('n');
    key('Tab');
    type('y');
    verify('expanded underbrace', value() === '\\underbrace{x}_{n}y' && !!find('munder > munder'));
    click('#new');
    const plus = () => find('.fm-add-degree');
    // Compare with the left end of the bar and the tip of the hook. A
    // multi-digit index changes the left edge of the whole MathML box.
    function checkButton(label: string) {
      const body = find('.fm-active');
      const sign = body.closest('msqrt')!;
      const em = parseFloat(getComputedStyle(sign).fontSize);
      const add = plus().getBoundingClientRect();
      const dx = body.getBoundingClientRect().left - (add.left + add.width / 2);
      const dy = sign.getBoundingClientRect().top - (add.top + add.height / 2);
      verify(
        label,
        !plus().hidden &&
          add.width >= 13 &&
          Math.abs(dx / em - 0.5) < 0.05 &&
          Math.abs(dy / em - 0.16) < 0.05,
      );
    }
    function checkIndex(label: string, sign = find('mroot')) {
      const [body, index] = sign.children;
      const mark = sign.getBoundingClientRect();
      const degree = index.getBoundingClientRect();
      const em = parseFloat(getComputedStyle(sign).fontSize);
      const dx = (body.getBoundingClientRect().left - degree.right) / em;
      // The stretched glyph has a wider hook. Measure from the radicand
      // so a wider degree cannot move its right edge toward the stroke.
      const gap = mark.height > 1.1 * em ? 0.444 : 0.277;
      const rise = (mark.bottom - degree.bottom) / mark.height;
      verify(
        label,
        degree.left >= sign.parentElement!.getBoundingClientRect().left - 1 &&
          degree.top >= mark.top - 1 &&
          Math.abs(parseFloat(getComputedStyle(index).fontSize) / em - 0.5) < 0.01 &&
          Math.abs(dx - gap) < 0.03 &&
          Math.abs(rise - 0.58) < 0.03,
      );
    }
    click('[data-command=sqrt]');
    type('123');
    const stop = caret();
    const rightEdge = stop.left + stop.width / 2;
    const centerY = stop.top + stop.height / 2;
    place(rightEdge - 2, centerY);
    verify('last digit under the radical remains editable', !plus().hidden);
    place(Math.round(rightEdge), centerY);
    type('7');
    verify('click at the rounded end of the bar', value() === '\\sqrt{123}7');
    click('#new');
    click('[data-command=sqrt]');
    type('ab');
    checkButton('plus aligned with the start of the bar');
    const widthBefore = row('').width;
    plus().click();
    verify(
      'degree slot focused',
      value() === '\\sqrt[]{ab}' && !!find('[data-row="0,1"].fm-active') && plus().hidden === true,
    );
    checkIndex('empty index sits above the hook');
    type('4');
    checkIndex('digit sits above the hook');
    // A .3405em digit between the +.278em and -.556em degree kerns.
    const em = parseFloat(getComputedStyle(find('mroot')).fontSize);
    verify(
      'adding one digit uses the font degree kern',
      Math.abs((row('').width - widthBefore) / em - 0.0625) < 0.01,
    );
    key('ArrowRight');
    type('5');
    key('Tab');
    type('6');
    verify('degree to body to baseline', value() === '\\sqrt[4]{5ab}6');
    key('ArrowLeft');
    key('ArrowLeft');
    type('7');
    verify('reenter body from right', value() === '\\sqrt[4]{5ab7}6');
    const degree = row('0,1');
    place(degree.left + degree.width / 2, degree.top + degree.height / 2);
    key('End');
    key('Backspace');
    key('Backspace');
    verify(
      'only degree marked for removal',
      !!find('[data-row="0,1"].fm-danger') && !find('mroot.fm-danger'),
    );
    key('Backspace');
    verify('remove degree and keep body', value() === '\\sqrt{5ab7}6' && !plus().hidden);
    // In Chrome the MathML box can extend past the painted bar by several pixels.
    const y = row('0,0').top + row('0,0').height / 2;
    const ink = row('0,0').right;
    place(ink - 2, y);
    const inside = caret().left;
    verify('inside right edge', !!find('[data-row="0,0"].fm-active'));
    place(ink + 1, y);
    verify('outside right edge is distinct', caret().left > inside + 2 && plus().hidden === true);
    type('x');
    verify('type immediately outside', value() === '\\sqrt{5ab7}x6');
    click('#new');
    click('[data-command=sqrt]');
    click('[data-command=sqrt]');
    type('a');
    const inner = box('msqrt msqrt'),
      outer = box('msqrt');
    const mid = row('0,0,0,0').top + row('0,0,0,0').height / 2;
    place(inner.right + 1, mid);
    verify(
      'click between two root edges',
      !!find('[data-row="0,0"].fm-active') && outer.right > inner.right + 2,
    );
    type('b');
    verify('type outside inner root', value() === '\\sqrt{\\sqrt{a}b}');
    place(box('msqrt').right + 45, mid);
    type('c');
    verify('click in blank space after nested radicals', value() === '\\sqrt{\\sqrt{a}b}c');
    const sign = box('msqrt msqrt');
    place(sign.left + 3, sign.top + sign.height / 2);
    verify(
      'click on radical activates innermost body',
      !!find('[data-row="0,0,0,0"].fm-active') && !plus().hidden,
    );
    plus().click();
    type('3');
    verify('index belongs to inner root only', value() === '\\sqrt{\\sqrt[3]{a}b}c');
    click('#new');

    for (const zoom of [50, 100, 200]) {
      click('#reset');
      for (let step = 0; step < Math.abs(100 - zoom); step += 10)
        click(zoom < 100 ? '#out' : '#in');
      click('[data-command=frac]');
      click('[data-command=sqrt]');
      type('45');
      checkButton('plus position at ' + zoom + '%');
      const r = row('0,0,0,0');
      place(r.right + 1, r.top + r.height / 2);
      type('6');
      verify('after root within numerator at ' + zoom + '%', value() === '\\frac{\\sqrt{45}6}{}');
      key('ArrowLeft');
      key('ArrowLeft');
      plus().click();
      type('3');
      checkIndex('index position at ' + zoom + '%');
      key('Tab');
      key('Tab');
      type('7');
      verify('indexed root in numerator at ' + zoom + '%', value() === '\\frac{\\sqrt[3]{45}76}{}');
      click('#new');
    }
    click('#reset');
    click('[data-command=sqrt]');
    click('[data-command=frac]');
    type('a');
    key('Tab');
    type('b');
    key('ArrowRight');
    checkButton('plus at top of tall root');
    plus().click();
    type('1');
    checkIndex('tall root index stays near the hook');
    type('23');
    checkIndex('wide index expands to the left');
    key('Tab');
    key('Tab');
    key('ArrowLeft', true);
    click('[data-command=frac]');
    key('Tab');
    click('[data-command=sqrt]');
    type('x');
    plus().click();
    type('5');
    checkIndex('denominator index is inside the line box', find('[data-row="0,1"] mroot'));
    verify('index stays below the fraction line', row('0,1,0,1').top >= row('0,1').top - 1);
    click('#new');
    for (const shortcut of ['^', '_']) {
      type('x_i' + shortcut + '2');
      verify(
        'nested ' + shortcut,
        value() === 'x_{i' + shortcut + '{2}}' && !!find(shortcut === '^' ? 'msub msup' : 'msub msub'),
      );
      click('#new');
    }
    type('\\prod');
    key('Enter', true);
    type('n');
    key('Tab');
    type('i');
    key('Home');
    key('Backspace');
    verify('preview lower limit deletion', !!find('.fm-danger'));
    key('Backspace');
    verify('retain upper limit', value() === '\\prod^{n}' && !!find('.fm-optional'));
    key('Backspace');
    key('Backspace');
    verify('preview empty upper limit', value() === '\\prod^{}' && !!find('.fm-danger'));
    key('Backspace');
    verify('retain operator', value() === '\\prod' && !!find('[data-operator]'));
    click('#new');
    type('\\sum');
    key('Enter', true);
    type('n');
    key('Tab');
    type('i');
    key('Tab');
    type('x');
    verify('expanded sum', value() === '\\sum_{i}^{n}x' && !!find('munderover'));
    mouse(find('[data-operator]'), 'pointerdown');
    click('[data-operator-action="nolimits"]');
    verify('move limits to the side', value() === '\\sum\\nolimits_{i}^{n}x' && !!find('msubsup'));
    click('#new');
    type('\\int');
    key('Enter');
    mouse(find('[data-operator]'), 'pointerdown');
    click('[data-operator-action="larger"]');
    click('[data-operator-action="add"]');
    type('1');
    key('Tab');
    type('0');
    verify('resize integral and add limits', value() === '\\bigintss_{0}^{1}');
    click('#new');
    type('8');
    click('[data-command=frac]');
    type('9');
    key('Tab');
    type('456');
    mouse(find('[data-row="1,1"]'), 'dblclick');
    verify(
      'double click selects the whole slot',
      host.querySelectorAll('.fm-field .fm-selected').length === 3,
    );
    type('\\frac');
    key('Enter');
    type('7');
    verify('nested fraction wrap', value() === '8\\frac{9}{\\frac{7456}{}}');
    key('Home');
    key('Backspace');
    verify(
      'inside deletion is previewed',
      !!find('.fm-danger') && value() === '8\\frac{9}{\\frac{7456}{}}',
    );
    key('Escape');
    type('2');
    verify('cancel and continue inside numerator', value() === '8\\frac{9}{\\frac{27456}{}}');
    key('End');
    key('ArrowRight');
    key('Backspace');
    verify('outside deletion is immediate', value() === '8\\frac{9}{}');
    click('#new');
    click('[data-command=matrix]');
    type('1');
    key('Tab');
    type('2');
    key('Tab');
    type('3');
    key('Tab');
    type('4');
    key('Home');
    key('Backspace');
    key('Tab');
    verify('preview selected column', host.querySelectorAll('mtd.fm-danger').length === 2);
    key('Backspace');
    verify('delete selected column', value() === '\\begin{pmatrix}1 \\\\ 3\\end{pmatrix}');
    click('[data-command=undo]');
    mouse(find('[data-row="0,1"]'), 'contextmenu', { button: 2 });
    click('[data-grid-action=before]');
    verify(
      'insert to left via mouse menu',
      value() === '\\begin{pmatrix}1 &  & 2 \\\\ 3 &  & 4\\end{pmatrix}',
    );
    mouse(find('[data-row="0,0"]'), 'pointerdown');
    mouse(find('[data-row="0,4"]'), 'pointerup');
    verify('rectangular cell selection', host.querySelectorAll('mtd.fm-selected').length === 4);
    key('ArrowLeft', true);
    verify('keyboard narrows range', host.querySelectorAll('mtd.fm-selected').length === 2);
    key('ArrowRight', true);
    key('Delete');
    verify(
      'unselected cells survive',
      value() === '\\begin{pmatrix} &  & 2 \\\\  &  & 4\\end{pmatrix}',
    );
    click('#new');
    type('\\sqtr');
    key('Enter');
    type('a');
    verify('mistyped root search', value() === '\\sqrt{a}');
    click('#new');
    const suggestions = () =>
      [...host.querySelectorAll<HTMLButtonElement>('.fm-results [role=option]')].map(
        (b) => b.title,
      );
    type('\\al');
    click('.fm-results [title=alpha]');
    click('[data-command=frac]');
    type('\\');
    verify('recent commands lead the menu', suggestions().slice(0, 2).join() === 'frac,alpha');
    type('al');
    verify('recent prefix match leads', suggestions()[0] === 'alpha');
    key('Enter');
    verify('Enter inserts the displayed match', value() === '\\alpha\\frac{\\alpha}{}');
    type('\\');
    verify(
      'reusing a command moves it to the front once',
      suggestions().slice(0, 2).join() === 'alpha,frac' &&
        suggestions().filter((name) => name === 'alpha').length === 1,
    );
    key('Escape');
    click('#new');
    const el = document.createElement('div');
    document.body.appendChild(el);
    const input = new FormulaInput(el, { value: '\\sqrt{x}', toolbar: false, display: false });
    input.selectAll();
    input.execute('frac');
    verify('second instance', input.value === '\\frac{\\sqrt{x}}{}' && source.textContent === '');
    input.value = '';
    input.execute('from-latex');
    const sourceDialog = el.querySelector<HTMLDialogElement>('dialog')!;
    sourceDialog.querySelector('textarea')!.value = 'x^2-1';
    sourceDialog.querySelector<HTMLButtonElement>('[aria-label=Insert]')!.click();
    verify('import dialog inserts parsed math', input.value === 'x^{2}-1');
    input.execute('cas-dialog');
    const cas = el.querySelector<HTMLDialogElement>('dialog[open]')!;
    cas.querySelector('select')!.value = 'Factor';
    cas.querySelector<HTMLButtonElement>('[aria-label=Run]')!.click();
    verify(
      'factor from the calculation dialog',
      input.value === '\\left(x-1\\right)\\left(x+1\\right)',
    );
    input.execute('undo');
    verify('undo calculation', input.value === 'x^{2}-1');
    input.execute('inline-drawing');
    verify('drawing dialog', !!el.querySelector('dialog[open] canvas'));
    el.querySelector<HTMLDialogElement>('dialog[open]')!.close();
    input.execute('inline-diagram');
    verify('diagram alias opens drawing tool', !!el.querySelector('dialog[open] canvas'));
    el.querySelector<HTMLDialogElement>('dialog[open]')!.close();
    input.execute('more');
    verify(
      'only confirmed dialog commands enter this field’s history',
      el.querySelector('[aria-selected=true]')?.getAttribute('title') === 'cas-dialog',
    );
    input.value =
      '\\begin{tikzpicture}[x=0.01cm,y=-0.01cm]\\draw[->](0,20) -- (80,100);\\end{tikzpicture}';
    verify(
      'drawing occupies one editable position',
      input.selection.offset === 1 && !!el.querySelector('.fm-drawing'),
    );
    input.value = 'x_i^2';
    for (const path of ['1,0', '2,0']) {
      const slot = el.querySelector('[data-row="' + path + '"]')!;
      mouse(slot, 'pointerdown');
      mouse(slot, 'pointerup');
      verify('click selects inline script ' + path, input.selection.path.join() === path);
    }
    input.value = '\\sum_i^n';
    mouse(el.querySelector('[data-operator]')!, 'pointerdown');
    verify(
      'inline operator menu reflects side limits',
      !!el.querySelector('[data-operator-action="nolimits"][aria-pressed="true"]'),
    );
    el.querySelector<HTMLButtonElement>('[data-operator-action="limits"]')!.click();
    verify(
      'inline limits can be stacked explicitly',
      !!el.querySelector('.fm-field munderover') &&
        !!el.querySelector('[data-operator-action="limits"][aria-pressed="true"]'),
    );
    input.destroy();
    el.remove();
    verify('destroy', !el.children.length);
    // Render in a single layout pass. A successful serialization alone cannot
    // detect a missing row, a collapsed slot or a literal command in the UI.
    const gallery = document.createElement('div');
    gallery.className = 'fm-input';
    gallery.style.cssText = 'position:absolute;visibility:hidden;top:0;left:0;font-size:24px';
    const checks = [];
    for (const name of commands) {
      for (const expand of expandable(name) ? [false, true] : [false]) {
        const f = new Formula();
        if (f.command(name, expand)) continue;
        const layout = new Layout(true);
        const math = layout.render(f.state.root);
        if (!expand && Object.hasOwn(glyphs, name) && math.textContent !== glyphs[name])
          throw Error('Unexpected glyph for ' + name + ' ' + math.textContent);
        gallery.append(math);
        checks.push({ name, layout, math });
      }
    }
    document.body.append(gallery);
    for (const { name, layout, math } of checks) {
      if (math.textContent === '\\' + name && name.length > 1)
        throw Error('Literal command ' + name);
      for (const line of layout.lines.values()) {
        if (!line.base.isConnected || !layout.caret({ path: line.path, offset: 0 }).height)
          throw Error('Missing caret row ' + name);
      }
    }
    gallery.remove();
    verify(
      'rendered ' + checks.length + ' template and expansion combinations',
      checks.length > 2600,
    );
    log.textContent += 'Browser checks passed';
    document.title = 'Passed ' + String(log.textContent.split('PASS ').length - 1) + ' · Forma Input';
  } catch (e) {
    log.textContent += 'FAIL ' + String(e);
    document.title = 'Failed · Forma Input · ' + String(e);
  }
}
check();
