# Forma Input

An embeddable TypeScript formula editor with no runtime package dependencies. A structured expression tree drives editing, native MathML handles layout, and bundled New Computer Modern fonts provide the math and text glyphs. The host receives LaTeX.

## Try it

Open the [formula playground](https://ideless.github.io/forma/) in Chrome. Select **New formula**, type **\fr** and press Enter. Type **a**, Tab, **b**, Right, **c**. Press Shift+Left to select the last letter. Type **\sq**, press Enter, then type **z**. The result should be a fraction followed by the square root of **zc**.

Toggle **Inline math** below the editor to switch the formula and examples between display and inline styles. The playground keeps the same font sizes and LaTeX in both modes.

The playground is temporary. Copy the LaTeX before refreshing or closing. Undo can recover an expression replaced by a preset during the same session.

Open the [LuaLaTeX comparison](https://ideless.github.io/forma/latex.html) to compare Forma and LuaLaTeX side by side. Select an overlay to inspect the differences up close.

## Embed with a bundler

Install directly from GitHub in your application directory.

~~~sh
npm install github:ideless/forma
~~~

Append `#` and a commit SHA or tag to pin a revision. Git installs use npm's `prepare` script to compile TypeScript. If your project disables install scripts, run `npm ci` and `npm pack` in a trusted checkout, then install the resulting `.tgz` in your application.

Add `<div id="formula"></div>` to your page. Import the editor and stylesheet in an ES module after the element mounts. Your bundler must support CSS imports and resolve the font URLs in the stylesheet.

~~~ts
import { FormulaInput } from 'forma-input'
import 'forma-input/style.css'

const field = new FormulaInput(document.querySelector<HTMLElement>('#formula')!, {
  value: '\\frac{1}{1+x^2}',
  toolbar: true,
  onChange(value) { console.log(value) },
  onExit(direction) { console.log('Reached boundary', direction) },
  onError(error) { console.warn(error.message) }
})

field.focus()
~~~

| Member | Behavior |
| --- | --- |
| value | Read normalized LaTeX or replace the formula. Invalid structures can throw before replacement. |
| display | Read or set the math style. Use `false` for inline math and `true` for display math. |
| selection | Read the active row path, anchor and offset. Each path pair addresses an atom and its slot. For a rectangular selection, **cells** holds zero-based **start** and **end** cell indices in row order. |
| insertLatex(source) | Replace the selection with a parsed expression. |
| execute(name, expand = false) | Insert a command, open its dialog or run **undo**, **redo** or **more**. Use **execute("sum", true)** for both limits or **execute("sqrt", true)** for an indexed root. |
| focus(), blur(), selectAll() | Manage editing focus and selection. |
| destroy() | Remove the field, observer and external event listeners. Call on unmount. |

Options include **label** for the accessible input name, **display** for display-style math and **toolbar** to hide the built-in tools when false. The host can listen for bubbling **formula-change**, **formula-submit** and **formula-error** events. Changes and submissions expose **event.detail.value**. Use the **onExit** callback to hand focus to an adjacent control, with −1 at the left edge and 1 at the right edge.

Use **renderLatex(source)** to create a static MathML element. Both the editor and static renderer default to display math. For inline math, use `{ display: false }` in the editor or `renderLatex(source, false)`. Inline fractions are smaller and sums and limits put their bounds to the side. Explicit `\limits` and `\nolimits` override the default placement.

To keep the same fraction font sizes as display math, use `{ display: false, inlineFractions: 'full' }` or `renderLatex(source, false, 'full')`. Explicit `\tfrac` and `\dfrac` still control their own sizes.

The package also exports **Formula**, **commands**, **search**, **parseLatex** and **latex**. Customize the CSS variables **--fm-size**, **--fm-height**, **--fm-accent**, **--fm-border** and **--fm-light** on the field.

## Editing

| Gesture | Result |
| --- | --- |
| Backslash | Search commands by name, symbol or description. Use the arrow keys to browse results. |
| Enter in search | Insert the highlighted command or wrap a selection. Shift+Enter opens extra slots such as a root index or both limits of a sum. |
| Tab or Shift+Tab | Visit the next or previous slot. In the outer row, move focus between controls. |
| `^` or `_` | Add a superscript or subscript. |
| `/` | Insert a literal slash. Use `\frac` for a stacked fraction. |
| Escape | Cancel search or a deletion preview, or leave a structure. |
| Ctrl or Cmd with Z or Shift+Z | Undo or redo. |

See the [editing guide](https://github.com/ideless/forma/blob/main/docs/editing.md) for selections, matrices, drawings and keyboard shortcuts. The [command catalogue](https://github.com/ideless/forma/blob/main/docs/commands.txt) lists all 2,718 names. The [Markdown compatibility notes](https://github.com/ideless/forma/blob/main/docs/markdown-compatibility.txt) cover KaTeX and MathJax support.

## Development

Run **npm ci** in this directory with Node.js 24, then choose a script. For browser tests, install Chromium with `npx playwright install chromium`.

| Script | Output |
| --- | --- |
| npm run build | ESM and TypeScript declarations in dist |
| npm test | Build and run the model, command catalogue and image comparison tests |
| npm run test:package | Pack and install the archive in a temporary project, then type-check and bundle the example above |
| npm run dev | Start the Vite development server |
| npm run demo:build | Generate the offline playground.html and an identical demo-dist/index.html for GitHub Pages |
| npm run check:build | Generate browser-check.html. Open it in Chrome to read the in-page assertions. |
| npm run test:browser | Run the in-page checks and Playwright interaction and layout tests in Chromium |
| npm run compare:latex | Generate a [visual comparison with LuaLaTeX](https://github.com/ideless/forma/blob/main/docs/latex-comparison.md) using Chromium, TeX Live and Poppler |
| npm pack | Create the installable local archive |

### GitHub Pages

In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**. The [workflow](https://github.com/ideless/forma/blob/main/.github/workflows/pages.yml) runs the Node, package and browser tests on pull requests and pushes to `main`. Successful runs on `main` also generate the LuaLaTeX report and deploy the playground and report from `demo-dist/`. To redeploy, run **Test and deploy demo** manually on `main` from the Actions tab.

## Scope

Forma covers a subset of TeX math. Some commands, including the larger integral variants, need additional TeX packages or definitions in the receiving application. Unknown control words are kept as literal tokens, unsupported environments can fail to parse, and formatting may normalize on export. It does not expand arbitrary macros or run TeX. The editor currently redraws the expression after structural edits and retains up to 150 undo snapshots. Very large expressions, touch selection, IME composition and screen reader behavior need more testing. Desktop Chrome is the verified browser. See [the comparison notes](https://github.com/ideless/forma/blob/main/docs/editor-comparison.md) for the tested Mathcha interactions and remaining gaps.

## Fonts

Forma and the LuaLaTeX benchmark use New Computer Modern Math Book and New Computer Modern 10 Book. Two subsets expose the math font’s optical script sizes to browsers. Two small Regular subsets cover characters missing from Book. The font files are checked in. To rebuild them with TeX Live 2026 and fontTools 4.69.1, run `python3 scripts/build-fonts.py`. See [font credits](https://github.com/ideless/forma/blob/main/src/fonts/README-New-Computer-Modern.txt) and the [GUST Font License](https://github.com/ideless/forma/blob/main/src/fonts/GUST-FONT-LICENSE.txt).
