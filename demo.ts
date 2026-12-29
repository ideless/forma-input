import { FormulaInput, renderLatex } from './src/index.js';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const samples = [
  ['Gaussian integral', '\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx=\\sqrt{\\pi}'],
  ['Euler’s identity', 'e^{i\\pi}+1=0'],
  [
    'Rotation matrix',
    '\\begin{bmatrix}\\cos\\theta&-\\sin\\theta\\\\\\sin\\theta&\\cos\\theta\\end{bmatrix}',
  ],
  ['Geometric series', '\\sum_{n=0}^{\\infty}r^n=\\frac{1}{1-r}'],
];
const source = $<HTMLTextAreaElement>('source');
const output = $('output');
const editLabel = $('editSource').querySelector('span')!;
function editing(on: boolean) {
  $('error').hidden = true;
  source.hidden = $('cancel').hidden = !on;
  output.hidden = $('copySource').hidden = on;
  editLabel.textContent = on ? 'Apply' : 'Edit';
  if (on) {
    source.value = field.value;
    source.focus();
    source.select();
  }
}
function error(e: Error) {
  $('error').hidden = false;
  $('error').textContent = e.message;
}
function show(value: string) {
  editing(false);
  output.replaceChildren();
  for (const s of value.split(/(\\[a-zA-Z]+|\\.)/)) {
    if (!s.startsWith('\\')) output.append(s);
    else {
      const highlight = document.createElement('span');
      highlight.textContent = s;
      output.append(highlight);
    }
  }
}
const field = new FormulaInput($('input'), {
  value: 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}',
  inlineFractions: 'full',
  onChange: show,
  onError: error,
});
show(field.value);
$('new').onclick = () => {
  editing(false);
  field.value = '';
  field.focus();
};
$('cancel').onclick = () => {
  editing(false);
  field.focus();
};
$('editSource').onclick = () => {
  if (source.hidden) editing(true);
  else
    try {
      field.value = source.value;
      editing(false);
      field.focus();
    } catch (e) {
      error(e as Error);
    }
};
source.onkeydown = (e) => {
  if (e.key === 'Escape') $('cancel').click();
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('editSource').click();
};
$('copySource').onclick = async () => {
  try {
    await navigator.clipboard.writeText(field.value);
    const label = $('copySource').querySelector('span')!;
    label.textContent = 'Copied';
    setTimeout(() => (label.textContent = 'Copy'), 1400);
  } catch {
    editing(true);
    error(new Error('Copy the selected LaTeX with Ctrl+C or ⌘C.'));
  }
};
const sampleRenderers = samples.map(([name, value]) => {
  const b = document.createElement('button');
  b.onclick = () => {
    editing(false);
    field.value = value;
    field.focus();
  };
  $('samples').append(b);
  return () => b.replaceChildren(name, renderLatex(value, field.display, 'full'));
});
const inline = $<HTMLInputElement>('inline');
function updateMode() {
  field.display = !inline.checked;
  for (const render of sampleRenderers) render();
}
inline.onchange = updateMode;
updateMode();
const help = $<HTMLDialogElement>('help');
$('keys').onclick = () => help.showModal();
$('close').onclick = () => help.close();
let zoom = 100;
function scale(z: number) {
  zoom = Math.max(50, Math.min(200, z));
  $('input')
    .querySelector<HTMLElement>('.fm-input')!
    .style.setProperty(
      '--fm-size',
      'clamp(' + zoom * 0.28 + 'px,' + zoom * 0.065 + 'vw,' + zoom * 0.42 + 'px)',
    );
  $('reset').textContent = zoom + '%';
  $<HTMLButtonElement>('out').disabled = zoom === 50;
  $<HTMLButtonElement>('in').disabled = zoom === 200;
}
$('out').onclick = () => scale(zoom - 10);
$('in').onclick = () => scale(zoom + 10);
$('reset').onclick = () => scale(100);
scale(100);
