# Editor comparison and command coverage

Forma Input is an embeddable formula field. These checks compare command support and editing behavior with Mathcha and MathLive. See the [README](../README.md) for the public API and the [editing guide](./editing.md) for keyboard and pointer controls.

## Mathcha command audit

The December 29, 2026 snapshot covers the built-in [math and text menus](https://www.mathcha.io/documentation/getting-started/basic/) in the [Mathcha guest editor](https://www.mathcha.io/editor). The audit covered both menus from top to bottom, with a separate check of composite commands. It excludes user-defined commands, account-specific extensions and toolbar actions outside these menus.

| Menu | Distinct spellings | Available in Forma Input | Missing |
| --- | ---: | ---: | ---: |
| [Math Mode](../tests/mathcha.tsv) | 2,163 | 2,163 | 0 |
| [Text Mode](../tests/mathcha-text.tsv) | 74 | 36 | 38 |
| Both menus, counting shared names once | 2,222 | 2,184 | 38 |

Available means the exact spelling resolves to an insertion or an interactive tool. This count includes partial implementations. Fifteen names appear in both menus. The Text Mode inventory names the field behavior or missing feature for each entry. Examples still missing include plots, commutative diagrams, citations, images, theorem environments, page breaks and shortcut settings.

### How to reproduce the checks

1. Run `npm test`. The [catalogue tests](../tests/mathcha.test.js) read the saved menu independently of the implementation. Columns in the Math Mode file hold space-separated spellings without their leading backslash, an optional single-symbol preview, an optional Shift marker and the advertised typing shortcuts. The file also includes the bare entries `*`, `~` and `implies`.
2. The tests check exact search rank and dispatch for every recorded Math Mode spelling. They compare 1,839 distinct symbol spellings with the recorded glyphs, exercise all 35 Shift spellings and 30 distinct typing shortcuts, and check editable slots, selection replacement, LaTeX reimport and undo. Text Mode uses separate columns for spellings, availability and behavior.
3. Run `npm run check:build` and open `browser-check.html` in Chrome. The [browser suite](../tests/browser.ts) exercises individual interactions and renders 2,770 normal and expanded command combinations, including Forma Input-specific aliases. It checks glyph text, visible command fallbacks and caret row heights. These checks cannot detect every font substitution or prove identical layout.
4. For an updated comparison, use the guest editor's backslash menu in each mode. Compare new names, previews, Shift markers and shortcuts with the two inventories. Test changed structures with an empty field and a selection, including Tab, arrow navigation, deletion and export.

### Interaction checks and known differences

| Area | Observed or implemented behavior | Limits |
| --- | --- | --- |
| Braces and arrows | Plain braces start with one editable expression. The plus adds a label. A plain `\xmapsto` starts as an arrow. The plus opens both label rows. | The arrow exports as `\mapsto` until expanded. Font metrics and control placement can vary. |
| Matrices | `\matrix` starts as a plain two-by-two grid. `\labeled-matrix` starts in a separate label beside a brace, two column headers and a two-by-two body. Tab from the label exits. | The toolbar retains its parenthesized shortcut. Exact resizing and navigation through nested cells need further comparison. |
| Tally marks and long division | Five marks occupy one position. Long division starts in the quotient with five editable areas. Tab exits. | Long division uses a fixed initial layout. Forma Input imports tally counts from 1 to 99. |
| Symbols and styles | Alternate names keep all recorded single-glyph previews searchable. For the duplicate shortcut `=>`, Forma Input inserts `⇒`. Use `\Longrightarrow` for `⟹`. | Standard LaTeX Greek capitals such as `\Delta` are upright. Search for `\Delta` to also find the italic `\mitDelta`. Ranking of ambiguous queries can differ. Script and calligraphic letters use the same Unicode alphabet. |
| LaTeX | Import includes a preview. Raw input exports its literal contents. | Reimport can turn raw input into parsed math. Some output needs additional packages or macros, including `\longdivision`, `\labeledmatrix`, `\checkbox` and `\tallymarks`. |
| Algebra | Six local actions handle one-variable integer polynomials up to degree 64, subject to exact integer limits. Factoring covers common factors and monic quadratics with integer roots. | [Mathcha's CAS](https://www.mathcha.io/documentation/components/cas-dialog/) supports a wider range of operations and expressions. |
| Drawing | Line, arrow, rectangle and ellipse tools support editing and undo of the latest stroke. | Only Forma Input's own TikZ subset can be imported. The full diagram editor is absent. |
| References and notes | Select a local name, click the arrow to navigate and edit a uniquely named tag to update references. | [Anchor references](https://www.mathcha.io/documentation/components/anchor-tag-ref/) are confined to one field. An empty or duplicate name does not resolve. Footnotes display inline. |
| Quantities and chemistry | Unit names are upright. Simple chemical element and group counts render as subscripts. | Unit assistance and full chemical notation parsing are absent. |

The inventory covers both menus. Live keyboard and pointer comparisons sampled individual commands. Full behavior across every command, selection and nesting combination remains unverified.

## Chrome interaction checks

The comparison used the [Mathcha guest editor](https://www.mathcha.io/editor) and the [MathLive demo](https://mathlive.io/mathfield/demo/) on macOS. The last column describes the expected behavior in Forma Input. The marker `¦` shows the caret.

| Action | Observed in Mathcha | Regression check |
| --- | --- | --- |
| Type `x/y` inside math | Slash stayed on the baseline. | Keep all three characters inline. |
| Open suggestions with `\` and type `fr` | A separate search box ranked `\frac` first and offered other fraction styles. | Keep the query out of the expression. Enter inserts the first result. |
| Accept the fraction, type `a`, Tab, `b` | The two empty slots became numerator and denominator. | Produce `\frac{a}{b¦}`. |
| Reenter math, select `c`, type `\sq`, Enter, then `z` | Search offered square, cube and fourth roots. The new character appeared before the selected term inside the root. | Produce `\sqrt{z¦c}`. Require the same result from the root button. |
| Double-click a populated numerator and type a digit | The digit replaced the numerator only. | Keep all other slots unchanged. |
| Select **456** in a denominator and type **\frac**, Enter, **7** | The new numerator became **7456**. | Keep the caret before the wrapped content on entry. |
| Backspace inside a filled numerator at offset zero | One press preserved the expression. A second press removed the fraction. | Check confirmation, cancellation and typing after one press. |
| Backspace immediately after a filled nested fraction | The whole nested fraction disappeared in one step. | Undo restores the inner structure. |
| Insert **\sum**, then **_** | The sign gained two editable limits. | Starting in the upper limit, Tab visits the lower limit and then the baseline. |
| Tab through a two-by-two matrix | Traversal ran left to right, top to bottom, then left the matrix. | Keep the dimensions unchanged when leaving the final cell. |
| Click the plus on a nested square root | A blank index opened on that root, with the original radicand intact. | Add an index in one undoable step. |
| Type **4**, Right, **5** in the new index | The index was **4** and the body changed from **a** to **5a**. | Traverse the index before the body regardless of MathML storage order. |
| Press Tab within the index, then Tab in the body | The first Tab entered the start of the body. The second exited to the baseline. | Do the same for prefilled cube roots and inside a fraction. |
| Click just past the cube root, type a digit, undo and press Left | The digit appeared after the entire root. Left returned to the end of the radicand. | Check pointer positions against the end of the visible bar at multiple sizes. |
| Press Backspace twice in an empty index | Only the index disappeared. | Keep the body and allow Undo. |

MathLive also filled the fraction correctly with `a`, Tab, `b`. Its dedicated Option+V shortcut wrapped a selected `c`, then typing `z` produced `\sqrt{c}z`. These were different ways to invoke the same transformation. Backslash input in MathLive was inconsistent under automation. Repeat that check manually before drawing conclusions about command support. The standalone field cannot test a full document integration.

## Parentheses

In the Mathcha guest editor, typing an opening parenthesis left the expression open. Backspace after the closing parenthesis removed that side alone. Typing an opening square bracket with **789** selected surrounded the digits and the next digit went after the closing bracket. The input method inserted an extra character on Shift+9 during selection, so Forma Input applies the square-bracket wrapping behavior to round parentheses by analogy. Searching for **paren** offered **\parenthesis-pair**, **\lparen** and **\rparen** first.

Forma Input matches delimiters separately in each math row. The model retains each character as a caret stop. The renderer groups the enclosed span to size the delimiters, including when a script follows the closing side. Tests cover pointer placement on both halves of a closing parenthesis, selection, deletion, undo, imported pairs and adjacent expressions with different heights.

## Radical placement

The plus follows the start of the overbar. Native MathML draws the radical and places the index using New Computer Modern Math’s metrics. The index uses scriptscript size and rises with the stretched radical. The browser suite checks the button and index independently at 50%, 100% and 200% playground zoom, plus index width and fraction clearance.

## Additional reference material

[Mathcha’s integral controls](https://www.mathcha.io/documentation/components/integral/) informed the expanded insertion, sign size and limit placement controls. [Matrix editing](https://www.mathcha.io/documentation/components/matrix/) informed the row and column deletion preview. [Brackets](https://www.mathcha.io/documentation/components/brackets/) and [cases](https://www.mathcha.io/documentation/components/cases/) informed delimiter and environment coverage. These documented behaviors still need broader side-by-side interaction checks.

## Current implementation

- The model owns rows, structured slots, cursor paths, selections and undo snapshots.
- The MathML renderer measures row and glyph bounds for mouse placement, drag selection and vertical movement.
- The input controller handles clipboard events, composition, command suggestions, toolbar actions and callbacks to the host.
- At the outer edge, a horizontal arrow invokes the host's optional onExit callback. All other movement stays in the field.

## Remaining comparison work

1. Compare ambiguous search ordering, custom shortcuts, undo grouping, matrix range selection, manual bracket sizing and the exact step order through nested scripts. Forma Input currently records separate undo steps for individual typed characters.
2. Compare keyboard and pointer actions for a quadratic formula, a matrix with an inserted column, a piecewise function and a multiline derivation. Record extra keystrokes and mismatched caret positions.
3. Expand TeX import coverage and test uncommon constructs against real formulas. Preserve unknown control sequences and flag unsupported environments.
4. Verify keyboard composition, touch handles, screen readers and browser differences. Measure edit latency on large expressions before deciding which subtrees to redraw.

Full interaction parity has yet to be demonstrated.
