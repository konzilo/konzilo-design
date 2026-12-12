// A run of tables (components.md, Tables; issue #71): tables that stand one after another in the same part of a page,
// the same parent, with only headings and text between them, and whose head rows hold the same headings in the same
// order, compared by their text, trimmed and in any case, line up their columns. CSS cannot size one table by another,
// and a hidden copy of the other tables' cells is the duplicated markup the design never writes (principles.md), so a
// small script measures each table of a run, its columns' least and greatest widths, and gives every table of the run
// the run's: a box in each head cell, empty, hidden from assistive technology and of no height, whose least and greatest
// widths are the column's across the run (`[data-kn-table-ghost]`, table.css). Auto layout then shares each table's
// width alike, at every window width, with no script on a resize. The widths are in em of the table's type, so a text
// size changes them as it changes the cells, and are measured again when a font arrives. A table alone, or with no
// head row, or whose head row has a cell that spans, is left as it is; without the script every table is drawn as
// before, and on paper too (table.css).
//
// A classic script, written inline after the run, so that it lines the tables up while the rest of the page is still
// unparsed, before the first paint. The page parts write it right after a body's last table, after the core's box or
// its figure, which hold what the core writes and nothing else (withTableRuns()); a part's rule for its last child and
// a section body's space between blocks pass over a script, so it changes no space. The Table component writes it last
// in each of its boxes. Its text is the same wherever it stands, so the Konzilo core's content security
// policy, which takes the SHA-256 of every inline script, needs one hash for it; it writes no style attribute, only
// properties through the CSSOM, which the policy does not govern. Running it again changes nothing.
import { allElements, childElements, hasClass } from '../directives/render/scan.js';

// Runs in the browser, written into the page as its text: it holds no comment and reads nothing from this module.
export function alignTableRuns() {
  const FIGURES = '.konzilo-table-figure, .kn-table-figure';
  const BETWEEN = 'h1, h2, h3, h4, h5, h6, p, ul, ol, script';
  const headOf = (table) => {
    const rows = [...(table.tHead?.rows ?? [])];
    if (rows.length === 0 || rows.some((row) => [...row.cells].some((cell) => cell.colSpan > 1 || cell.rowSpan > 1))) return null;
    return rows.map((row) => [...row.cells].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim().toLowerCase()).join('\t')).join('\n');
  };
  const align = () => {
    const tables = [...document.querySelectorAll(':is(.konzilo-table, .kn-table-scroll) > table')].map((table) => {
      const box = table.parentElement;
      return { table, box, holder: box.parentElement?.matches(FIGURES) ? box.parentElement : box, head: headOf(table) };
    });
    const byHolder = new Map(tables.map((one) => [one.holder, one]));
    const runs = [];
    for (const one of tables) {
      let before = one.holder.previousElementSibling;
      while (before?.matches(BETWEEN)) before = before.previousElementSibling;
      const previous = before ? byHolder.get(before) : undefined;
      const joins = one.head !== null && previous?.head === one.head;
      one.run = joins ? previous.run : [];
      if (!joins) runs.push(one.run);
      one.run.push(one);
    }
    const lined = runs.filter((run) => run.length > 1).flat();
    for (const one of tables) if (!lined.includes(one)) one.table.querySelectorAll('[data-kn-table-ghost]').forEach((ghost) => ghost.remove());
    if (lined.length === 0) return;
    const scrolled = lined.map(({ box }) => box.scrollLeft);
    const measure = (mode) => {
      for (const { table } of lined) table.dataset.knTableMeasure = mode;
      return lined.map(({ table }) => [...table.tHead.rows[0].cells].map((cell) => {
        const style = getComputedStyle(cell);
        return { width: cell.getBoundingClientRect().width, padding: parseFloat(style.paddingInlineStart) + parseFloat(style.paddingInlineEnd), size: parseFloat(style.fontSize) };
      }));
    };
    const least = measure('least');
    const most = measure('most');
    for (const { table } of lined) delete table.dataset.knTableMeasure;
    for (const run of runs.filter((one) => one.length > 1)) {
      const at = run.map((one) => lined.indexOf(one));
      least[at[0]].forEach((_, column) => {
        const low = Math.max(...at.map((index) => least[index][column].width));
        const high = Math.max(low, ...at.map((index) => most[index][column].width));
        for (const index of at) {
          const cell = lined[index].table.tHead.rows[0].cells[column];
          const { padding, size } = most[index][column];
          const min = (low - padding + 0.05) / size;
          const rest = Math.max(0, (high - low) / size);
          const pieces = min > 0 ? Math.min(64, Math.ceil(rest / min - 1e-6)) : 0;
          let ghost = cell.querySelector(':scope > [data-kn-table-ghost]');
          if (!ghost) {
            ghost = document.createElement('span');
            ghost.setAttribute('data-kn-table-ghost', '');
            ghost.setAttribute('aria-hidden', 'true');
            cell.append(ghost);
          }
          ghost.replaceChildren(...[min, ...Array(pieces).fill(rest / pieces)].filter((width) => width > 0).map((width) => {
            const piece = document.createElement('span');
            piece.style.inlineSize = `${width}em`;
            return piece;
          }));
        }
      });
    }
    lined.forEach(({ box }, index) => { box.scrollLeft = scrolled[index]; });
  };
  const key = Symbol.for('kn-table-runs');
  if (!document[key]) {
    document[key] = align;
    document.fonts?.addEventListener('loadingdone', () => document[key]());
  }
  document[key]();
}

// The script's text, as every page writes it, its lines unindented.
export const tableRunsScript = `(${String(alignTableRuns).replace(/\n\s+/g, '\n')})();`;

const TAG = `<script data-kn-table-runs>${tableRunsScript}</script>`;

// A box that scrolls a table, the core's or the Table component's, whose table has a head row.
const headedBox = (html, element) => element.name === 'div' && (hasClass(element, 'konzilo-table') || hasClass(element, 'kn-table-scroll'))
  && childElements(html, element).some((table) => table.name === 'table' && childElements(html, table).some((part) => part.name === 'thead'));

/**
 * A body with the script that lines up its runs of tables (alignTableRuns()), written right after the last of its tables
 * where it holds two or more with a head row and that last one is the Konzilo core's: after its box, `.konzilo-table`, or
 * after the figure that holds the box and a note, `.konzilo-table-figure`, since the core's box and figure hold what the
 * core writes and nothing else (its docs/site-design.md, Tables in a body). Else the body as it is: a Table component's
 * box ends with the script itself. A body that has the script there already, as a part inside another part writes it, is
 * left as it is, so it stands once after each body's last table.
 * @param {string} html A body, as the core's `<Body>` drew it, or a part of one.
 */
export function withTableRuns(html) {
  const source = String(html ?? '');
  const elements = allElements(source);
  const boxes = elements.filter((element) => headedBox(source, element));
  const last = boxes.at(-1);
  if (boxes.length < 2 || !hasClass(last, 'konzilo-table')) return source;
  const figure = elements.find((element) => element.name === 'figure' && hasClass(element, 'konzilo-table-figure') && childElements(source, element).some((child) => child.start === last.start));
  const { end } = figure ?? last;
  if (source.startsWith(TAG, end)) return source;
  return `${source.slice(0, end)}${TAG}${source.slice(end)}`;
}
