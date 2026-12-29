// A small editable subset of TikZ. Imported coordinates are parsed as numbers,
// never interpolated as markup or passed to a TeX interpreter.
type Stroke = { kind: string; x: number; y: number; u: number; v: number };
const tools: Record<string, string> = {
  Line: '--',
  Arrow: '->',
  Rectangle: 'rectangle',
  Ellipse: 'ellipse',
};
export const drawingStart = '\\begin{tikzpicture}[x=0.01cm,y=-0.01cm]';
export const drawingEnd = '\\end{tikzpicture}';
function serialize(lines: Stroke[]) {
  return (
    drawingStart +
    lines
      .map(({ kind, x, y, u, v }) => {
        const arrow = kind === 'Arrow',
          ellipse = kind === 'Ellipse';
        const end = ellipse
          ? '(' + Math.abs(u - x) + ' and ' + Math.abs(v - y) + ')'
          : '(' + u + ',' + v + ')';
        return (
          '\\draw' +
          (arrow ? '[->]' : '') +
          '(' +
          x +
          ',' +
          y +
          ') ' +
          (arrow ? '--' : tools[kind]) +
          ' ' +
          end +
          ';'
        );
      })
      .join('') +
    drawingEnd
  );
}
export function decode(source: string): Stroke[] {
  if (!source) return [];
  const lines = Array.from(
    source.matchAll(
      /\\draw(\[->\])?\((\d+),(\d+)\) (--|rectangle|ellipse) \((\d+)(?:,| and )(\d+)\);/g,
    ),
    ([, arrow, x, y, kind, u, v]) => ({
      kind: arrow
        ? 'Arrow'
        : kind === '--'
          ? 'Line'
          : kind === 'rectangle'
            ? 'Rectangle'
            : 'Ellipse',
      x: +x,
      y: +y,
      u: +u + (kind === 'ellipse' ? +x : 0),
      v: +v + (kind === 'ellipse' ? +y : 0),
    }),
  );
  if (
    serialize(lines) !== source ||
    lines.some((s) => s.x > 480 || s.y > 240 || s.u > 960 || s.v > 480)
  )
    throw new Error('Unsupported inline drawing.');
  return lines;
}
function paint(ctx: CanvasRenderingContext2D, lines: Stroke[]) {
  ctx.clearRect(0, 0, 480, 240);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#191f31';
  for (const { kind, x, y, u, v } of lines) {
    ctx.beginPath();
    if (kind === 'Ellipse') ctx.ellipse(x, y, Math.abs(u - x), Math.abs(v - y), 0, 0, Math.PI * 2);
    else if (kind === 'Rectangle') ctx.rect(x, y, u - x, v - y);
    else {
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      if (kind === 'Arrow')
        for (const delta of [-0.45, 0.45]) {
          const a = Math.atan2(v - y, u - x) + delta;
          ctx.moveTo(u, v);
          ctx.lineTo(u - 14 * Math.cos(a), v - 14 * Math.sin(a));
        }
    }
    ctx.stroke();
  }
}
function canvas() {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 240;
  return c;
}
export function drawingImage(source: string) {
  const c = canvas();
  paint(c.getContext('2d')!, decode(source));
  return c.toDataURL();
}
export function drawingEditor(box: HTMLElement, source = '') {
  const lines = decode(source),
    c = canvas(),
    ctx = c.getContext('2d')!;
  const bar = document.createElement('div');
  const picker = document.createElement('select');
  picker.setAttribute('aria-label', 'Drawing tool');
  for (const kind of Object.keys(tools)) picker.add(new Option(kind, kind));
  const undo = document.createElement('button');
  undo.textContent = 'Undo stroke';
  undo.type = 'button';
  undo.onclick = () => {
    lines.pop();
    paint(ctx, lines);
  };
  bar.append(picker, undo);
  box.append(bar, c);
  paint(ctx, lines);
  const point = (e: PointerEvent) => {
    const r = c.getBoundingClientRect();
    return {
      x: Math.round(480 * Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))),
      y: Math.round(240 * Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))),
    };
  };
  let pending: Stroke | undefined;
  c.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    c.setPointerCapture(e.pointerId);
    pending = { kind: picker.value, ...point(e), u: 0, v: 0 };
  };
  c.onpointermove = (e) => {
    if (!pending || !e.isPrimary) return;
    const { x, y } = point(e);
    pending.u = x;
    pending.v = y;
    paint(ctx, [...lines, pending]);
  };
  c.onpointerup = (e) => {
    if (!pending || !e.isPrimary) return;
    const { x, y } = point(e);
    lines.push({ ...pending, u: x, v: y });
    pending = undefined;
    paint(ctx, lines);
  };
  c.onpointercancel = () => {
    pending = undefined;
    paint(ctx, lines);
  };
  return () => {
    if (!lines.length) throw new Error('Drag on the canvas to draw a shape.');
    return serialize(lines);
  };
}
