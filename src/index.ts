import {
  Formula,
  at,
  dialogCommands,
  type Point,
  point,
  search,
  template,
  expandable,
  categories,
  type Category,
} from './model.js';
import {
  parseLatex,
  parseSource,
  glyphs,
  heights,
  operators,
  arrows,
  braceScript,
  sizedBracket,
  bracketSizes,
} from './latex.js';
import { Layout } from './render.js';
import { drawingEditor } from './drawing.js';
import { calculate, operations } from './polynomial.js';

export { parseLatex, latex, type Row, type Structure, type Atom } from './latex.js';
export { Formula, commands, search, type Point } from './model.js';

export interface Options {
  value?: string;
  label?: string;
  toolbar?: boolean;
  display?: boolean;
  inlineFractions?: 'compact' | 'full';
  onChange?: (latex: string) => void;
  onExit?: (direction: -1 | 1) => void;
  onError?: (error: Error) => void;
}
function html<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}
function button(title: string, run: (event: MouseEvent) => void) {
  const b = html('button', 'fm-btn');
  b.type = 'button';
  b.title = title;
  b.setAttribute('aria-label', title);
  b.onmousedown = (e) => e.preventDefault();
  b.onclick = run;
  return b;
}
const toolGroups = [
  ['undo', 'redo'],
  ['frac', 'sqrt', 'power', 'index', 'paren'],
  ['sum', 'int', 'lim', 'matrix', 'cases'],
  ['alpha', 'infty', 'more'],
];
const labels: Record<string, string> = {
  undo: 'Undo',
  redo: 'Redo',
  frac: 'Fraction',
  sqrt: 'Square root',
  power: 'Superscript',
  index: 'Subscript',
  paren: 'Parentheses',
  sum: 'Sum',
  int: 'Integral',
  lim: 'Limit',
  matrix: 'Matrix',
  cases: 'Cases',
  alpha: 'Alpha',
  infty: 'Infinity',
  more: 'Search symbols',
};
function icon(name: string) {
  const span = html('span', 'fm-icon');
  span.setAttribute('aria-hidden', 'true');
  if (dialogCommands.includes(name)) {
    span.textContent = name === 'cas-dialog' ? 'ƒ' : name === 'from-latex' ? 'TeX' : '✎';
  } else if (name === 'undo' || name === 'redo') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', 'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v2');
    if (name === 'redo') svg.style.transform = 'scaleX(-1)';
    svg.append(path);
    span.append(svg);
  } else if (name === 'more') span.textContent = '⋯';
  else {
    const samples: Record<string, string> = {
      frac: '\\frac{a}{b}',
      power: 'x^2',
      index: 'x_i',
      sqrt: '\\sqrt{x}',
      underbrace: '\\underbrace{}_{}',
      overbrace: '\\overbrace{}^{}',
      'power-index': 'x^{}_{}',
      qty: '\\qty{9.8}{m/s^2}',
      unit: '\\unit{m/s^2}',
      tallymarks: '\\tallymarks{5}',
      mathfrak: '\\mathfrak{g}',
      matrix: '\\begin{matrix}a&b\\\\c&d\\end{matrix}',
      cases: '\\begin{cases}x\\\\y\\end{cases}',
      paren: '(x)',
    };
    span.append(
      new Layout().render(samples[name] ? parseLatex(samples[name]) : [template(name)], false),
    );
  }
  return span;
}

export function renderLatex(
  value: string,
  display = true,
  inlineFractions?: Options['inlineFractions'],
) {
  const math = new Layout().render(parseSource(value, true), display, inlineFractions);
  math.classList.add('fm-math');
  return math;
}
let nextId = 0;
export class FormulaInput {
  private model: Formula;
  private displayStyle: boolean;
  private layout = new Layout(true);
  private root = html('div', 'fm-input');
  private bar = html('div', 'fm-bar');
  private viewport = html('div', 'fm-viewport');
  private field = html('div', 'fm-field');
  private keyboard = html('textarea', 'fm-keyboard');
  private selectionBox = html('div', 'fm-selection');
  private caret = html('div', 'fm-caret');
  private addDegree = this.slotButton('Add root index', 'fm-add-degree', () =>
    this.model.addRootIndex(),
  );
  private addLabel = this.slotButton('Add underbrace label', 'fm-add-label', () =>
    this.model.addLabel(),
  );
  private arrow?: MathMLElement;
  private addArrow = this.slotButton('Add arrow labels', 'fm-add-arrow', () => {
    if (!this.arrow) return;
    const path = this.arrow.dataset.arrow!.split(',').map(Number);
    this.model.expandArrow(path.pop()!, path);
  });
  private menu = html('div', 'fm-menu');
  private tools = html('div', 'fm-context');
  private warning = html('div', 'fm-warning');
  private gridBar = html('div', 'fm-gridbar');
  private status = html('div', 'fm-status');
  private observer: ResizeObserver;
  private events = new AbortController();
  private query: string | null = null;
  private category: Category = 'All';
  private recent: string[] = [];
  private matches: string[] = [];
  private active = 0;
  private drag?: { start: Point; id: number; x: number; y: number };
  private composing = false;
  private buttons = new Map<string, HTMLButtonElement>();
  private lastValue: string;
  private menuId = 'fm-options-' + ++nextId;
  constructor(
    container: HTMLElement,
    private options: Options = {},
  ) {
    this.model = new Formula(options.value);
    this.displayStyle = options.display ?? true;
    this.lastValue = this.value;
    this.keyboard.setAttribute('aria-label', options.label ?? 'Formula input');
    this.keyboard.setAttribute('autocomplete', 'off');
    this.keyboard.setAttribute('autocapitalize', 'off');
    this.keyboard.spellcheck = false;
    this.status.setAttribute('role', 'status');
    this.status.id = this.menuId + '-status';
    this.keyboard.setAttribute('aria-describedby', this.status.id);
    this.caret.hidden = true;
    this.menu.hidden = true;
    this.tools.hidden = this.warning.hidden = true;
    this.warning.role = 'status';
    this.gridBar.hidden = true;
    this.field.append(this.selectionBox, this.caret, this.keyboard, this.addDegree, this.addLabel, this.addArrow);
    this.viewport.append(this.field);
    if (options.toolbar !== false) {
      this.buildBar();
      this.root.append(this.bar);
    }
    this.root.append(this.viewport, this.menu, this.tools, this.warning, this.gridBar, this.status);
    container.append(this.root);
    this.bind();
    this.observer = new ResizeObserver(() => this.position());
    this.observer.observe(this.field);
    this.observer.observe(this.viewport);
    this.refresh();
  }
  get value() {
    return this.model.value;
  }
  set value(value: string) {
    this.model.set(value);
    this.closeMenu();
    this.refresh();
  }
  get display() {
    return this.displayStyle;
  }
  set display(display: boolean) {
    if (this.displayStyle === display) return;
    this.displayStyle = display;
    this.refresh();
  }
  get selection() {
    return {
      path: [...this.model.state.path],
      anchor: this.model.state.anchor,
      cells: this.model.state.cells ? { ...this.model.state.cells } : undefined,
      offset: this.model.state.offset,
    };
  }
  focus() {
    this.keyboard.focus({ preventScroll: true });
    this.position();
  }
  blur() {
    this.keyboard.blur();
  }
  selectAll() {
    this.model.all();
    this.refresh(false);
  }
  insertLatex(value: string) {
    this.model.insert(parseLatex(value));
    this.closeMenu();
    this.refresh();
  }
  execute(name: string, expand = false) {
    this.closeMenu();
    if (name === 'undo' || name === 'redo') this.model.history(name === 'redo');
    else if (name === 'more') {
      this.focus();
      this.openMenu();
      return;
    } else {
      if (name.length > 1) name = name.replace(/^\\/, '');
      const request = this.model.command(name, expand);
      if (request) {
        this.openCommand(request.dialog);
        return;
      }
      this.remember(name);
    }
    this.refresh();
    this.focus();
    if (this.model.parent?.name === 'ref' && !this.model.row.length) this.referenceTools();
  }
  private remember(name: string) {
    this.recent = [name, ...this.recent.filter((other) => other !== name)].slice(0, 20);
  }
  private referenceTools() {
    const anchors = this.model.anchors;
    if (!anchors.length) return;
    this.tools.replaceChildren();
    for (const { key, path } of anchors) {
      const option = button('Reference ' + key, () => {
        const value = structuredClone(at(this.model.state.root, path));
        this.model.selectRow();
        this.model.insert(value);
        this.model.exit(1);
        this.refresh();
        this.focus();
      });
      option.textContent = key;
      this.tools.append(option);
    }
    this.popup(this.caret.getBoundingClientRect(), true);
  }
  destroy() {
    this.events.abort();
    this.observer.disconnect();
    this.root.remove();
  }
  private openCommand(name: string, drawing = '') {
    const dialog = html('dialog', 'fm-dialog');
    const cas = name === 'cas-dialog',
      source = name === 'from-latex';
    const title = cas ? 'Computer algebra' : source ? 'Insert LaTeX' : 'Inline drawing';
    dialog.setAttribute('aria-label', title);
    dialog.append(html('h3', '', title));
    const error = html('div', 'fm-error');
    error.role = 'alert';
    const hasSelection = this.model.selected.length > 0 || !!this.model.state.cells;
    let result: () => string;
    if (cas || source) {
      const input = html('textarea', '');
      input.setAttribute('aria-label', 'LaTeX');
      input.value = cas || hasSelection ? this.model.clipboard : '';
      input.placeholder = '\\frac{a}{b}';
      input.spellcheck = false;
      dialog.append(input);
      if (cas) {
        const action = html('select', ''),
          variable = html('input', ''),
          value = html('input', '');
        for (const op of operations) action.add(new Option(op, op));
        action.setAttribute('aria-label', 'Operation');
        variable.setAttribute('aria-label', 'Variable');
        variable.value = 'x';
        variable.size = 3;
        value.setAttribute('aria-label', 'Replacement');
        value.placeholder = 'Integer';
        value.size = 7;
        value.hidden = true;
        action.onchange = () => (value.hidden = action.value !== 'Substitute');
        const fields = html('div', '');
        fields.append(action, variable, value);
        dialog.append(
          html('small', '', 'One variable, integer coefficients and degree up to 64.'),
          fields,
        );
        result = () => calculate(input.value, action.value, variable.value, value.value);
      } else {
        const preview = html('div', 'fm-preview');
        dialog.append(preview);
        const update = () => {
          preview.replaceChildren();
          error.textContent = '';
          try {
            if (input.value) preview.append(renderLatex(input.value));
          } catch (e) {
            error.textContent = (e as Error).message;
          }
        };
        input.oninput = update;
        update();
        result = () => input.value;
      }
    } else result = drawingEditor(dialog, drawing);
    const buttons = html('div', 'fm-dialog-actions');
    const cancel = button('Cancel', () => dialog.close());
    cancel.textContent = cancel.title;
    const apply = button(cas ? 'Run' : drawing ? 'Update' : 'Insert', () => {
      try {
        const text = result();
        if (!text.trim()) throw new Error('Enter an expression.');
        const nodes = parseLatex(text);
        if (cas && !hasSelection) this.model.all();
        this.model.insert(nodes);
        this.remember(name);
        this.refresh();
        dialog.close();
      } catch (e) {
        error.textContent = (e as Error).message;
      }
    });
    apply.textContent = apply.title;
    buttons.append(cancel, apply);
    dialog.append(error, buttons);
    dialog.onclose = () => {
      dialog.remove();
      this.focus();
    };
    dialog.onkeydown = (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        apply.click();
      }
    };
    this.root.append(dialog);
    dialog.showModal();
  }
  private slotButton(title: string, cls: string, add: () => void) {
    const b = button(title, () => {
      this.closeMenu();
      add();
      this.refresh();
      this.focus();
    });
    b.classList.add('fm-add-slot', cls);
    b.hidden = true;
    b.tabIndex = -1;
    b.onpointerdown = b.ondblclick = (e) => e.stopPropagation();
    return b;
  }
  private buildBar() {
    this.bar.role = 'group';
    this.bar.setAttribute('aria-label', 'Formula tools');
    for (const group of toolGroups) {
      const section = html('div', 'fm-group');
      for (const name of group) {
        // Keep the toolbar's parenthesized matrix shortcut.
        const command = name === 'matrix' ? 'pmatrix' : name;
        const b = button(labels[name], (e) => this.execute(command, e.shiftKey));
        if (!['undo', 'redo', 'more'].includes(name)) b.title += '  \\' + command;
        if (expandable(name)) b.title += '   ⇧ Expand';
        b.dataset.command = name;
        b.append(icon(command));
        this.buttons.set(name, b);
        section.append(b);
      }
      this.bar.append(section);
    }
    for (const [action, title] of Object.entries({
      'row+': '+ Row',
      'row-': '− Row',
      'col+': '+ Column',
      'col-': '− Column',
      pmatrix: '( )',
      bmatrix: '[ ]',
      vmatrix: '| |',
      Bmatrix: '{ }',
      Vmatrix: '‖ ‖',
      matrix: 'None',
      array: 'Array',
      cases: 'Cases',
      aligned: 'Align',
    })) {
      const b = button(title, () => {
        this.closeMenu();
        this.model.grid(action);
        this.refresh();
        this.focus();
      });
      b.textContent = title;
      b.dataset.action = action;
      this.gridBar.append(b);
    }
  }
  private popup(anchor: DOMRect, vertical = false) {
    this.tools.classList.toggle('fm-vertical', vertical);
    this.tools.hidden = false;
    const b = this.root.getBoundingClientRect();
    const x = anchor.left + (anchor.width - this.tools.offsetWidth) / 2;
    const y = anchor.top - this.tools.offsetHeight - 10;
    this.tools.style.left =
      Math.max(8, Math.min(x, innerWidth - this.tools.offsetWidth - 8)) - b.left + 'px';
    this.tools.style.top = (y < 8 ? anchor.bottom + 8 : y) - b.top + 'px';
  }
  private operatorTools(sign: MathMLElement) {
    const pos = sign.dataset.position!.split(',').map(Number);
    const index = pos.pop()!;
    const name = sign.dataset.operator!;
    this.model.move(point(pos, index + 1));
    this.refresh(false);
    const atom = this.model.row[index];
    const size = heights.indexOf(name);
    const expanded = typeof atom !== 'string';
    const centered = sign.parentElement?.matches('munder, mover, munderover');
    this.tools.replaceChildren();
    const add = (
      action: 'add' | 'limits' | 'nolimits' | 'larger' | 'smaller',
      title: string,
      text = title,
      disabled = false,
    ) => {
      const b = button(title, () => {
        this.model.operator(index, action);
        this.tools.hidden = true;
        this.refresh();
        this.focus();
        if (action !== 'add') {
          const next = this.field.querySelector<MathMLElement>(
            '[data-position="' + [...pos, index].join() + '"]',
          );
          if (next) this.operatorTools(next);
        }
      });
      b.disabled = disabled;
      b.textContent = text;
      b.dataset.operatorAction = action;
      if (action === 'limits' || action === 'nolimits')
        b.setAttribute('aria-pressed', String(centered === (action === 'limits')));
      this.tools.append(b);
    };
    if (!expanded) add('add', 'Add limits');
    else {
      add('nolimits', 'Side limits');
      add('limits', 'Above and below limits', 'Above / below');
    }
    if (size >= 0) {
      add('smaller', 'Decrease integral height', '−', size === 0);
      this.tools.append(html('span', 'fm-size', [100, 125, 150, 200][size] + '%'));
      add('larger', 'Increase integral height', '+', size === heights.length - 1);
    }
    this.popup(
      sign.parentElement && expanded
        ? sign.parentElement.getBoundingClientRect()
        : sign.getBoundingClientRect(),
    );
  }
  private bracketTools(sign: MathMLElement) {
    const path = sign.dataset.bracket!.split(',').map(Number);
    const i = path.pop()!;
    this.model.move(point(path, i + 1));
    this.refresh(false);
    const [, size, side, delimiter] = sizedBracket.exec(this.model.row[i] as string)!;
    const pairs = [
      ['(', ')'],
      ['[', ']'],
      ['\\{', '\\}'],
      ['\\langle', '\\rangle'],
      ['\\lfloor', '\\rfloor'],
      ['\\lceil', '\\rceil'],
      ['|', '|'],
      ['\\Vert', '\\Vert'],
    ];
    const current = pairs.find((p) => p.includes(delimiter)) ?? pairs[0];
    const right = side === 'r' || (!side && current[1] === delimiter);
    this.tools.replaceChildren();
    const option = (title: string, text: string, next: string, active: boolean) => {
      const b = button(title, () => {
        this.model.move(point(path, i), true);
        this.model.insert(['\\' + next]);
        this.refresh();
        this.focus();
        const updated = this.field.querySelector<MathMLElement>(
          '[data-bracket="' + [...path, i].join() + '"]',
        );
        if (updated) this.bracketTools(updated);
      });
      b.textContent = text;
      b.setAttribute('aria-pressed', String(active));
      this.tools.append(b);
    };
    const display = (s: string) => glyphs[s.slice(1)] ?? s;
    for (const s of bracketSizes) option('Size ' + s, s, s + side + delimiter, s === size);
    for (const pair of pairs) {
      const title = pair.map(display).join('');
      option('Select ' + title, title, size + side + pair[Number(right)], pair === current);
    }
    option('Opening bracket', 'Open', size + 'l' + current[0], !right);
    option('Closing bracket', 'Close', size + 'r' + current[1], right);
    this.popup(sign.getBoundingClientRect());
  }
  private matrixTools(p: Point, x: number, y: number) {
    const s = this.model;
    const range = s.range;
    const g = s.matrix;
    if (
      !range ||
      !g ||
      !g.path.every((v, i) => v === p.path[i]) ||
      !range.indices.includes(p.path[g.path.length])
    )
      s.move(p);
    if (!s.matrix) return false;
    this.closeMenu();
    this.focus();
    this.refresh(false);
    this.tools.replaceChildren();
    for (const [action, title] of Object.entries({
      ...(s.matrix.item.name === 'array'
        ? {
            'align-l': 'Align left',
            'align-c': 'Center column',
            'align-r': 'Align right',
            'rule-left': 'Toggle left rule',
            'rule-right': 'Toggle right rule',
            'rule-above': 'Toggle top rule',
            'rule-below': 'Toggle bottom rule',
          }
        : {}),
      above: 'Insert row above',
      'row+': 'Insert row below',
      before: 'Insert column left',
      'col+': 'Insert column right',
      'row-': 'Delete row',
      'col-': 'Delete column',
      clear: 'Clear cells',
    })) {
      const b = button(title, () => {
        if (action === 'clear') {
          if (!s.range) {
            const { path, cell } = s.matrix!;
            s.selectRow([...path, cell]);
          }
          s.insert([]);
        } else s.grid(action);
        this.tools.hidden = true;
        this.refresh();
        this.focus();
      });
      b.textContent = title;
      b.dataset.gridAction = action;
      b.disabled = this.gridDisabled(action);
      this.tools.append(b);
    }
    this.popup(new DOMRect(x, y), true);
    return true;
  }
  private gridDisabled(action?: string) {
    const grid = this.model.matrix!;
    const c = grid.item.cols!,
      range = this.model.range;
    return (
      (action === 'row-' &&
        (range ? range.bottom - range.top + 1 : 1) === grid.item.slots.length / c) ||
      (action === 'col-' && (range ? range.right - range.left + 1 : 1) === c)
    );
  }
  private refresh(redraw = true) {
    this.arrow = undefined;
    const s = this.model;
    this.tools.hidden = true;
    if (redraw) {
      const math = this.layout.render(s.state.root, this.display, this.options.inlineFractions);
      this.field.querySelector('math')?.remove();
      this.field.prepend(math);
    }
    this.field
      .querySelectorAll('.fm-active,.fm-selected,.fm-danger')
      .forEach((el) => el.classList.remove('fm-active', 'fm-selected', 'fm-danger'));
    const line = this.layout.get(s.cursor);
    if (s.state.path.length) line.el.classList.add('fm-active');
    for (let i = s.lo; i < s.hi; i++) line.items[i].classList.add('fm-selected');
    if (this.options.toolbar !== false) {
      this.buttons.get('undo')!.disabled = !s.canUndo;
      this.buttons.get('redo')!.disabled = !s.canRedo;
    }
    const grid = s.matrix;
    this.warning.hidden = !s.pending;
    if (s.pending) {
      const { action, dir } = s.pending;
      const key = dir < 0 ? 'Backspace' : 'Delete';
      if (action === 'degree' || action === 'label' || action === 'limit') {
        const part =
          action === 'degree'
            ? 'root index'
            : action === 'limit'
              ? 'limit'
              : (braceScript(s.parent!.name) ? s.parent!.name : 'arrow') + ' label';
        const path = s.state.path;
        const both = action === 'label' && path.at(-1) === 0 && s.parent!.slots[1];
        if (both) {
          this.layout.get(point([...path.slice(0, -1), 1], 0)).el.classList.add('fm-danger');
        }
        this.warning.textContent =
          key + ' again to remove ' + (both ? 'both arrow labels' : 'the ' + part) + ' · Esc to cancel';
        line.el.classList.add('fm-danger');
      } else if (action === 'parent') {
        this.warning.textContent = key + ' again to remove this structure · Esc to cancel';
        const p = s.state.path;
        this.layout.get(point(p.slice(0, -2), 0)).items[p.at(-2)!].classList.add('fm-danger');
      } else {
        const part = action === 'col-' ? 'column' : 'row';
        this.warning.textContent = key + ' to remove ' + part + ' · Tab to switch · Esc to cancel';
      }
    }
    if (grid)
      for (const i of s.gridSelection ?? []) {
        const cell = this.layout.get(point([...grid.path, i], 0)).el;
        (cell.closest('mtd') ?? cell).classList.add(s.pending ? 'fm-danger' : 'fm-selected');
      }
    this.gridBar.hidden = !grid || this.options.toolbar === false;
    if (grid) {
      for (const b of this.gridBar.querySelectorAll('button')) {
        const op = b.dataset.action;
        b.disabled = this.gridDisabled(op);
        b.classList.toggle('fm-current', op === grid.item.name);
      }
    }
    this.position();
    if (!redraw) return;
    const value = this.value;
    if (!this.status.textContent || this.lastValue !== value)
      this.status.textContent = value || 'Empty formula';
    if (this.lastValue !== value) {
      this.lastValue = value;
      this.options.onChange?.(value);
      this.root.dispatchEvent(
        new CustomEvent('formula-change', { detail: { value }, bubbles: true }),
      );
    }
  }
  private position() {
    if (!this.root.isConnected || !this.layout.lines.size) return;
    const p = this.model.cursor;
    const box = this.field.getBoundingClientRect();
    const base = this.layout.caret(p);
    const { lo, hi, state } = this.model;
    this.selectionBox.hidden = !!state.cells || lo === hi;
    if (!this.selectionBox.hidden) {
      // Use the caret height even for thin operators, expanding for tall structures.
      const { items, el } = this.layout.get(p);
      const margin = parseFloat(getComputedStyle(el).fontSize) * 0.08;
      let left = Infinity, right = -Infinity, upper = base.top, lower = base.bottom;
      for (let i = lo; i < hi; i++) {
        const rect = items[i].getBoundingClientRect();
        left = Math.min(left, rect.left);
        right = Math.max(right, rect.right);
        upper = Math.min(upper, rect.top);
        lower = Math.max(lower, rect.bottom);
      }
      Object.assign(this.selectionBox.style, {
        left: left - box.left - margin + 'px',
        top: upper - box.top - margin + 'px',
        width: right - left + 2 * margin + 'px',
        height: lower - upper + 2 * margin + 'px',
      });
    }
    const x = this.layout.x(p),
      top = base.top - box.top;
    for (const el of [this.caret, this.keyboard]) {
      el.style.left = x - box.left + 'px';
      el.style.top = top + 'px';
      el.style.height = Math.max(10, base.height) + 'px';
    }
    const focus = this.keyboard === document.activeElement;
    this.caret.hidden = !focus || !!this.model.state.cells || this.model.hi !== this.model.lo;
    const row = this.layout.get(p).el;
    const parent = this.model.parent;
    const show = focus && !this.model.pending;
    this.addArrow.hidden = !show || !this.arrow;
    if (this.arrow && show) {
      const r = this.arrow.getBoundingClientRect();
      this.addArrow.style.setProperty('--fm-slot-size', getComputedStyle(this.arrow).fontSize);
      this.addArrow.style.left = r.left + r.width / 2 - box.left + 'px';
      this.addArrow.style.top = r.top - box.top - this.addArrow.offsetHeight / 2 - 3 + 'px';
    }
    this.addDegree.hidden = !show || parent?.name !== 'sqrt';
    const label =
      parent &&
      (braceScript(parent.name) ? parent.name : Object.hasOwn(arrows, parent.name) ? 'arrow' : '');
    this.addLabel.hidden = !show || !label || !!parent?.slots[1];
    if (!this.addLabel.hidden) {
      this.addLabel.title = 'Add ' + label + ' label';
      this.addLabel.setAttribute('aria-label', this.addLabel.title);
    }
    if (!this.addDegree.hidden || !this.addLabel.hidden) {
      const container = this.addDegree.hidden ? row.parentElement! : row.closest('msqrt')!;
      const sign = container.getBoundingClientRect();
      const body = row.getBoundingClientRect();
      const em = parseFloat(getComputedStyle(container).fontSize);
      const button = this.addLabel.hidden ? this.addDegree : this.addLabel;
      button.style.setProperty('--fm-slot-size', em + 'px');
      const left = this.addLabel.hidden ? body.left - 0.5 * em : sign.left + sign.width / 2;
      const offset = button.offsetHeight / 2 + 3;
      const y = this.addLabel.hidden
        ? sign.top - 0.16 * em
        : label === 'overbrace'
          ? sign.top - offset
          : sign.bottom + offset;
      button.style.left = left - box.left + 'px';
      button.style.top = y - box.top + 'px';
    }
    if (focus) {
      const view = this.viewport.getBoundingClientRect();
      if (x < view.left + 15) this.viewport.scrollLeft += x - view.left - 18;
      if (x > view.right - 15) this.viewport.scrollLeft += x - view.right + 18;
      this.caret.getAnimations().forEach((a) => (a.currentTime = 0));
    }
    if (this.query !== null) this.placeMenu();
  }
  private placeMenu() {
    const box = this.root.getBoundingClientRect(),
      r = this.keyboard.getBoundingClientRect();
    const h = this.menu.offsetHeight;
    const below = innerHeight - r.bottom - 12;
    const flip = below < h && r.top > below;
    const left = Math.max(8, Math.min(r.left - 12, innerWidth - this.menu.offsetWidth - 10));
    this.menu.style.left = left - box.left + 'px';
    this.menu.style.top = (flip ? r.top - h - 9 : r.bottom + 9) - box.top + 'px';
  }
  private closeMenu() {
    this.tools.hidden = true;
    this.menu.replaceChildren();
    this.fillResults = undefined;
    this.matches = [];
    this.query = null;
    this.category = 'All';
    this.menu.hidden = true;
    this.keyboard.removeAttribute('aria-activedescendant');
    this.keyboard.removeAttribute('aria-controls');
    this.root.classList.remove('fm-searching');
  }
  private openMenu(q = '') {
    this.tools.hidden = true;
    this.root.classList.add('fm-searching');
    this.query = q;
    this.active = 0;
    this.menu.hidden = false;
    const header = html('div', 'fm-query');
    header.append(html('span', '', '\\' + q), html('span', 'fm-prompt', q ? '' : 'Search symbols'));
    const list = html('div', 'fm-results');
    list.role = 'listbox';
    list.id = this.menuId;
    this.keyboard.setAttribute('aria-controls', list.id);
    const tabs = html('div', 'fm-tabs');
    for (const name of categories) {
      const tab = button(name, () => {
        this.category = name;
        this.openMenu(q);
      });
      tab.textContent = name;
      tab.tabIndex = -1;
      tab.setAttribute('aria-pressed', String(this.category === name));
      tabs.append(tab);
    }
    const matches = search(q, this.category, this.recent);
    this.matches = matches;
    let count = 0;
    const appendResults = () => {
      const end = Math.min(count + 36, matches.length);
      for (; count < end; count++) {
        const i = count,
          name = matches[i];
        const b = button(name, (e) => this.execute(name, e.shiftKey));
        b.tabIndex = -1;
        b.id = list.id + '-' + i;
        b.role = 'option';
        const title =
          name === 'cuberoot'
            ? 'sqrt[3], \\cuberoot'
            : name === 'fourthroot'
              ? 'sqrt[4], \\fourthroot'
              : name;
        b.append(html('span', 'fm-name', '\\' + title));
        if (expandable(name)) b.append(html('span', 'fm-expand', '⇧'));
        if (i < 12 || !Object.hasOwn(glyphs, name)) b.append(icon(name));
        else b.append(html('span', 'fm-glyph', glyphs[name]));
        b.onpointermove = () => {
          if (this.active !== i) this.highlight(i, false);
        };
        list.append(b);
      }
    };
    appendResults();
    this.fillResults = (index: number) => {
      while (index >= count && count < matches.length) appendResults();
    };
    list.onscroll = () => {
      if (list.scrollTop + list.clientHeight > list.scrollHeight - 160) appendResults();
    };
    if (!matches.length) list.append(html('div', 'fm-none', 'No matching commands'));
    this.menu.replaceChildren(
      header,
      tabs,
      list,
      html('div', 'fm-hint', '↑ ↓  Navigate     ↵  Insert     esc  Cancel'),
    );
    this.placeMenu();
    this.highlight(0);
  }
  private fillResults?: (index: number) => void;
  private highlight(index: number, scroll = true) {
    const length = this.matches.length;
    if (length) index = (index + length) % length;
    this.fillResults?.(index);
    const options = this.menu.querySelectorAll<HTMLButtonElement>('[role=option]');
    if (!options.length) {
      this.keyboard.removeAttribute('aria-activedescendant');
      return;
    }
    this.active = (index + options.length) % options.length;
    this.menu.querySelector('[aria-selected=true]')?.setAttribute('aria-selected', 'false');
    const b = options[this.active];
    b.setAttribute('aria-selected', 'true');
    this.keyboard.setAttribute('aria-activedescendant', b.id);
    this.menu.querySelector('.fm-hint')!.textContent =
      b.title === 'sqrt'
        ? '⇧ Enter  Add root index     esc  Cancel'
        : operators.includes(b.title)
          ? '⇧ Enter  Add limits     esc  Cancel'
          : expandable(b.title)
            ? '⇧ Enter  Add ' +
              (braceScript(b.title) ? b.title + ' label' : 'arrow labels') +
              '     esc  Cancel'
            : '↑ ↓  Navigate     ↵  Insert     esc  Cancel';
    if (scroll) {
      const list = b.parentElement!;
      if (b.offsetTop < list.scrollTop) list.scrollTop = b.offsetTop;
      else if (b.offsetTop + b.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = b.offsetTop + b.offsetHeight - list.clientHeight;
    }
  }
  private key(e: KeyboardEvent) {
    if (e.isComposing || this.composing) return;
    const k = e.key,
      mod = e.ctrlKey || e.metaKey,
      s = this.model;
    const dir = k === 'ArrowLeft' || k === 'ArrowUp' || k === 'Backspace' ? -1 : 1;
    if (!this.tools.hidden) {
      this.tools.hidden = true;
      if (k === 'Escape') {
        e.preventDefault();
        return;
      }
    }
    if (s.pending && !['Tab', 'Backspace', 'Delete'].includes(k)) {
      s.pending = undefined;
      this.refresh(false);
      if (k === 'Escape') {
        e.preventDefault();
        return;
      }
    }
    if (this.query !== null) {
      if (k === 'Escape') this.closeMenu();
      else if (k === 'ArrowUp' || k === 'ArrowDown') this.highlight(this.active + dir);
      else if (k === 'Enter' || k === 'Tab' || k === ' ') {
        const name = this.matches[this.active];
        if (name) this.execute(name, e.shiftKey);
      } else if (k === 'Backspace')
        this.query ? this.openMenu(this.query.slice(0, -1)) : this.closeMenu();
      else if (k === 'ArrowLeft' || k === 'ArrowRight') {
        this.category =
          categories[
            (categories.indexOf(this.category) + dir + categories.length) % categories.length
          ];
        this.openMenu(this.query);
      } else if ((!mod || k.toLowerCase() === 'v') && k.length === 1) return;
      else if (k === 'Shift' || k === 'Meta' || k === 'Control') return;
      else this.closeMenu();
      e.preventDefault();
      return;
    }
    let redraw = false;
    if (mod && k.toLowerCase() === 'a') s.all();
    else if (mod && ['z', 'y'].includes(k.toLowerCase())) {
      s.history(e.shiftKey || k.toLowerCase() === 'y');
      redraw = true;
    } else if (
      k === 'Home' ||
      k === 'End' ||
      (e.metaKey && (k === 'ArrowLeft' || k === 'ArrowRight'))
    ) {
      s.move(point(s.state.path, k === 'Home' || k === 'ArrowLeft' ? 0 : s.row.length), e.shiftKey);
    } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      if (e.shiftKey && s.state.cells) s.extendCells(dir, 0);
      else if (!s.horizontal(dir, e.shiftKey, e.altKey || e.ctrlKey)) this.options.onExit?.(dir);
    } else if (k === 'ArrowUp' || k === 'ArrowDown') {
      const x = this.layout.x(s.cursor);
      if (e.shiftKey && s.parent?.cols) s.extendCells(0, dir);
      else s.vertical(dir, (p) => this.layout.nearest(p, x));
    } else if (k === 'Tab') {
      if (!s.tab(e.shiftKey ? -1 : 1)) return;
    } else if (k === 'Escape') {
      if (!s.exit(1)) this.blur();
    } else if (k === 'Enter') {
      if (s.parent?.cols) {
        s.grid(e.shiftKey ? 'col+' : 'row+');
        redraw = true;
      } else if (!s.exit(1))
        this.root.dispatchEvent(
          new CustomEvent('formula-submit', { bubbles: true, detail: { value: this.value } }),
        );
    } else if (k === 'Backspace' || k === 'Delete') {
      s.remove(dir);
      redraw = true;
    } else return;
    e.preventDefault();
    this.refresh(redraw);
  }
  private input(text: string) {
    this.keyboard.value = '';
    if (!text) return;
    const root = this.model.state.root;
    try {
      for (const c of text) {
        if (this.query !== null) this.openMenu(this.query + c);
        else if (c === '\\' && this.model.parent?.name !== 'rawlatex') this.openMenu();
        else this.model.type(c);
      }
      this.refresh(root !== this.model.state.root);
    } catch (error) {
      this.refresh();
      this.error(error);
    }
  }
  private error(error: unknown) {
    this.options.onError?.(error as Error);
    this.root.dispatchEvent(new CustomEvent('formula-error', { bubbles: true, detail: error }));
  }
  private bind() {
    const k = this.keyboard,
      signal = this.events.signal;
    k.onkeydown = (e) => this.key(e);
    k.onfocus = () => this.position();
    k.onblur = () => {
      this.closeMenu();
      if (this.model.pending) {
        this.model.pending = undefined;
        this.refresh(false);
      }
      this.addArrow.hidden =
        this.addLabel.hidden =
        this.addDegree.hidden =
        this.caret.hidden =
          true;
    };
    k.addEventListener('compositionstart', () => (this.composing = true));
    k.addEventListener('compositionend', () => {
      this.composing = false;
      this.input(k.value);
    });
    k.oninput = () => {
      if (!this.composing) this.input(k.value);
    };
    k.onbeforeinput = (e) => {
      if (this.composing) return;
      if (e.inputType.startsWith('delete')) {
        e.preventDefault();
        if (this.query !== null)
          this.query ? this.openMenu(this.query.slice(0, -1)) : this.closeMenu();
        else this.model.remove(e.inputType.endsWith('Backward') ? -1 : 1);
        this.refresh();
      }
    };
    k.oncopy = k.oncut = (e) => {
      if (!e.clipboardData) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', this.model.clipboard);
      if (e.type === 'cut' && (this.model.selected.length || this.model.state.cells)) {
        this.model.insert([]);
        this.refresh();
      }
    };
    k.onpaste = (e) => {
      e.preventDefault();
      const value = e.clipboardData?.getData('text/plain');
      if (!value) return;
      try {
        if (this.query !== null) this.openMenu(this.query + value);
        else if (this.model.parent?.name === 'rawlatex') {
          this.model.insert(Array.from(value));
          this.refresh();
        } else {
          this.model.paste(parseLatex(value));
          this.refresh();
        }
      } catch (error) {
        this.error(error);
      }
    };
    this.viewport.oncontextmenu = (e) => {
      const p = this.layout.hit(e.clientX, e.clientY);
      const line = this.layout.get(p);
      if (!line.el.closest('mtd')) return;
      if (this.matrixTools(p, e.clientX, e.clientY)) e.preventDefault();
    };
    this.viewport.onpointerdown = (e) => {
      if (e.button !== 0) return;
      this.closeMenu();
      const p = this.layout.hit(e.clientX, e.clientY);
      const check = (e.target as Element).closest<MathMLElement>('[data-checkbox]');
      if (check && !e.shiftKey) {
        e.preventDefault();
        const path = check.dataset.checkbox!.split(',').map(Number);
        const index = path.pop()!;
        this.model.select(point(path, index), point(path, index + 1));
        this.model.insert([
          this.model.row[index] === '\\checkbox{0}' ? '\\checkbox{1}' : '\\checkbox{0}',
        ]);
        this.refresh();
        this.focus();
        return;
      }
      const ref = (e.target as Element).closest<MathMLElement>('[data-reference]');
      if (ref && !e.shiftKey) {
        e.preventDefault();
        const path = ref.dataset.reference!.split(',').map(Number);
        const found = this.model.followReference(path);
        if (!found) this.model.move(point(path, 0));
        this.focus();
        this.refresh(false);
        if (!found) this.referenceTools();
        return;
      }
      const arrow = (e.target as Element).closest<MathMLElement>('[data-arrow]');
      const fixed = (e.target as Element).closest<MathMLElement>('[data-bracket]');
      if (fixed && !e.shiftKey) {
        e.preventDefault();
        this.focus();
        this.bracketTools(fixed);
        return;
      }
      const sign = (e.target as Element).closest<MathMLElement>('[data-operator]');
      if (sign && !e.shiftKey) {
        e.preventDefault();
        this.focus();
        this.operatorTools(sign);
        return;
      }
      const start = e.shiftKey ? this.model.anchorPoint : p;
      this.drag = { start, id: e.pointerId, x: e.clientX, y: e.clientY };
      this.model.select(start, p);
      if (e.isTrusted) this.viewport.setPointerCapture(e.pointerId);
      e.preventDefault();
      this.focus();
      this.refresh(false);
      if (arrow && !e.shiftKey) {
        this.arrow = arrow;
        this.position();
      }
    };
    const extendDrag = (e: PointerEvent) => {
      if (!this.drag || this.drag.id !== e.pointerId) return;
      const { start, x, y } = this.drag;
      if (Math.abs(x - e.clientX) + Math.abs(y - e.clientY) < 2 && e.type === 'pointerup') return;
      this.model.select(start, this.layout.hit(e.clientX, e.clientY));
      this.refresh(false);
    };
    this.viewport.onpointermove = extendDrag;
    // A browser may coalesce all intermediate moves in a short drag.
    this.viewport.onpointerup = (e) => {
      extendDrag(e);
      this.drag = undefined;
    };
    this.viewport.onlostpointercapture = this.viewport.onpointercancel = () => {
      this.drag = undefined;
    };
    this.viewport.ondblclick = (e) => {
      e.preventDefault();
      this.closeMenu();
      const image = (e.target as Element).closest<MathMLElement>('[data-drawing]');
      if (image) {
        const path = image.dataset.drawing!.split(',').map(Number);
        const i = path.pop()!;
        this.model.select(point(path, i), point(path, i + 1));
        this.refresh(false);
        this.openCommand('inline-diagram', this.model.row[i] as string);
        return;
      }
      this.model.selectRow(this.layout.hit(e.clientX, e.clientY).path);
      this.refresh(false);
    };
    window.addEventListener('resize', () => this.position(), { signal });
    window.addEventListener(
      'scroll',
      () => {
        if (this.query !== null) this.placeMenu();
      },
      { signal, capture: true },
    );
    document.fonts.addEventListener('loadingdone', () => this.position(), { signal });
  }
}
