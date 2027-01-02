# Editing formulas

The [catalogue](./commands.txt) has 2,718 unique names, including aliases and styled letters. Try **fr** for fractions, **∫** for integrals or **mathbb{R}** for the real numbers. Search also accepts descriptions and tolerates some single-character errors. The [Mathcha command audit](./editor-comparison.md#mathcha-command-audit) records coverage and differences.

Each field remembers the last 20 distinct commands you used until the field is destroyed. Open search to see the most recent first. As you type, recent matches lead other suggestions of similar relevance. An exact command name still takes priority.

For Fraktur, type `\mathfrak`, press Enter, type `sl`, then press Tab to leave the group. The editor shows 𝔰𝔩 and exports `\mathfrak{sl}`. You can also select existing letters and apply `\mathfrak`, or type `\mathfrak{g}` and press Enter to insert 𝔤 in one step.

| Gesture | Result |
| --- | --- |
| Backslash | Open command search at the caret. Type a prefix or description. Up and Down select results. Left and Right switch categories. |
| Enter, Tab or Space in search | Insert the highlighted item. Escape cancels and preserves the selection. |
| Shift+Enter or Shift-click on a suggestion | Add a root index, a brace label, arrow labels or both limits on an operator. For a sum, enter the upper limit, Tab, lower limit, Tab, then continue on the baseline. |
| **\underbrace** then Enter | Type the expression or wrap a selection. Click **+** below the brace to add a centered label. Typing **_** just after the brace also opens the label. |
| **\underbrace** then Shift+Enter | Start with both rows open. Type the expression, press Tab, type the label and press Tab to continue on the baseline. Backspace twice at the start of the label removes just the label. |
| **\overbrace** then Enter | Click **+** above the brace or type **^** just after it to open the upper label. |
| **\xmapsto** then Enter | Click the inserted arrow and click **+**. Type the upper label, Tab, lower label, Tab. Shift+Enter opens both labels immediately. |
| **\matrix** or **\pmatrix** | Insert a plain or parenthesized matrix respectively. The toolbar button still inserts **\pmatrix**. |
| **\array** | Right-click a cell to change column alignment or toggle border rules. |
| **\anchor-tag** and **\anchor-tag-ref** | Give the tag a name. Pick a name when creating a reference. Click its arrow to return to the tag. Names resolve within one field. |
| **\from-latex** | Preview LaTeX and insert it. Ctrl+Enter or Cmd+Enter confirms. |
| **\inline-drawing** | Drag to draw a line, arrow, rectangle or ellipse. Double-click an inserted drawing to edit it. |
| **\cas-dialog** | Run a polynomial operation on the selection or the entire formula. Unsupported input leaves the formula unchanged. |
| Click the **+** near the left end of the radical bar | Add an index to the active root and start typing there. The expression under the bar stays intact. |
| Tab in an indexed root | Move from the index to the beginning of the radicand, then out to the enclosing row. Shift+Tab reverses this. Shift+Enter on **sqrt** starts in the index. |
| Click just past the radical bar | Continue outside the root. For nested roots, the space between bar ends targets the enclosing radicand. |
| Backspace twice at the start of a root index | Preview and remove the index, leaving the square root intact. Escape cancels the preview. |
| Click an operator sign | Add limits or move them between side and stacked positions. A single integral also has four height settings from 100% to 200%. |
| Type an opening or closing parenthesis | Insert just that character. Matched parentheses scale to the enclosed math. Move across, select or delete either side independently. |
| Type an opening parenthesis, bracket or brace with a selection | Surround the selection and continue after the closing delimiter. |
| Parentheses button or **\paren** then Enter | Insert a pair with the caret between the two sides. Use Right Arrow to cross the closing parenthesis. |
| **\lparen** and **\rparen** | Insert individual fixed-height parentheses. |
| ^ or _ | Open a superscript or subscript inside the current expression. To pair scripts on the same base, press Right at the end of the first script before typing the second shortcut. |
| / | Keep a literal slash. The fraction button and **\frac** create a stacked fraction. |
| Tab or Shift+Tab | Navigate slots. At the outer row, follow normal browser focus order. |
| Arrows | Navigate nested expressions. Move vertically between fraction rows, paired scripts or matrix cells. |
| Click, drag or Shift+Arrow | Position the caret or select content. Dragging between numerator and denominator selects the fraction. |
| Double-click | Select the current row, such as one numerator or one matrix cell. Applying **\frac** wraps that content and places the caret before it. |
| Backspace at the start of an operator limit | Press twice to remove just that limit, even when empty. Removing the last limit leaves the operator in place. |
| Backspace at the start of an empty or filled slot | Preview removing the enclosing structure. Repeat to confirm or press Escape to cancel. Backspace just after a structure removes it immediately. |
| Enter or Shift+Enter in a matrix | Add a row below or a column to the right. Tab advances across cells in row order. |
| Backspace at the start of a matrix cell | Preview deletion. Tab switches between row and column when both are available. Backspace confirms. |
| Drag or Shift-click across cells | Select a rectangle. Shift+Up or Shift+Down starts a range from the keyboard. Shift+Arrow adjusts it. Right-click for row, column and clearing actions. |
| Copy or paste a cell range | Copy a rectangular submatrix as LaTeX. Paste a matrix into a range or empty cell to fill from its upper left, growing the grid if necessary. |
| Ctrl or Cmd with A, C, X, V, Z or Shift+Z | Select all, copy, cut, paste, undo or redo. Copy and paste use LaTeX. |

Matched parentheses, square brackets and braces export as **\left** and **\right** in math. Unmatched characters remain editable. Each side occupies one row position, including in imported pairs. A labeled underbrace such as **\underbrace{a+b}_{n}** occupies one position, with the body in slot 0 and the optional label in slot 1. A host storing caret offsets from earlier versions should recompute them when loading a formula.

For callers upgrading from the earlier catalogue, use `ceil-pair` for both ceiling signs. `ceil` inserts the closing sign. Use `pmatrix` for the earlier parenthesized matrix default. A headless `Formula.command(name)` returns `{ dialog: name }` for interactive tools and leaves the model unchanged. `FormulaInput.execute(name)` handles those requests in the browser.
