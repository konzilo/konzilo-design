// A table's least width (issue #70): a table that overflows its box anyway, since its columns' least widths of 6rem do
// not fit, takes 9rem a column, so that auto layout gives its text columns room and a column of codes or numbers stays
// on one line; never more than its cells need to stand on one line each. A table that fits its box keeps filling it, as
// before, at any window width. It holds for a table in the Konzilo core's box, `.konzilo-table`, and in the Table
// component's, in every part a table may stand in; a bare table in body text, its own scrolling box, keeps its width.
// Print is unchanged. In every engine Playwright has here.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright-core';
import { derive } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { render } from './helpers/render.js';
import { renderMarkdown } from './helpers/konzilo-body.js';

const BROWSERS = Object.entries({ chromium, firefox, webkit }).filter(([, type]) => existsSync(type.executablePath()));
const browsers = [];
let styles;
const REM = 16;

// Tables as sites hold them. Phrases: words that wrap, a few to a dozen to a cell.
const WORDS = 'the garden hose reaches every bed along the south wall and costs less than a new one each spring season'.split(' ');
const phrase = (at, count) => Array.from({ length: count }, (_, k) => WORDS[(at * 7 + k * 3) % WORDS.length]).join(' ');
const TABLES = {
  // A comparison of four columns, a phrase or two in each cell.
  comparison: { head: ['Feature', 'Basic plan', 'Standard plan', 'Premium plan'], rows: Array.from({ length: 8 }, (_, at) => [`Feature ${phrase(at, 2)}`, phrase(at, 6 + at % 5), phrase(at + 1, 8 + at % 7), phrase(at + 2, 5 + at % 9)]) },
  // A table of parts: a number, a code, a size, a package described in four to six words, a letter.
  parts: { head: ['No.', 'Code', 'Size', 'Package', 'Class'], rows: Array.from({ length: 8 }, (_, at) => [String(at + 1), `KX-${100 + at}`, `${10 + at} mm`, phrase(at, 4 + at % 3), 'B']), codes: [0, 1, 2, 4] },
  // Six columns, figures and words.
  models: { head: ['Model', 'Year', 'Range', 'Battery', 'Charging', 'Notes'], rows: Array.from({ length: 6 }, (_, at) => [`Model ${WORDS[at]}`, String(2020 + at), `${300 + at * 20} km`, `${60 + at} kWh`, phrase(at, 3), phrase(at + 2, 7 + at % 4)]), codes: [1, 2, 3] },
  // Short cells that fit a phone's column.
  short: { head: ['Plan', 'Price', 'Term'], rows: [['Small', '10', '1 year'], ['Large', '30', '2 years']] },
  // Three columns of phrases, which fit a phone's column by wrapping.
  phrases: { head: ['Name', 'What it does', 'Why it matters'], rows: Array.from({ length: 4 }, (_, at) => [`Part ${WORDS[at]}`, phrase(at, 7), phrase(at + 3, 9)]) },
  // Two short columns.
  pair: { head: ['Plan', 'Price'], rows: [['Small', '10'], ['Large', '30']] },
};
const WIDE = ['comparison', 'parts', 'models'];
const FITTING = ['short', 'phrases', 'pair'];
const rowsOf = ({ head, rows }) => `<thead><tr>${head.map((cell) => `<th>${cell}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody>`;
// As the core writes a table of a body: its box, the table and its caption; and that in body text.
const boxed = (kind) => `<div class="konzilo-table"><table><caption>The ${kind}</caption>${rowsOf(TABLES[kind])}</table></div>`;
const core = (kind) => `<div class="kn-body-text">${boxed(kind)}</div>`;
const bare = (kind) => `<table><caption>The ${kind}</caption>${rowsOf(TABLES[kind])}</table>`;
const components = {};

// Every part a table may stand in, as the core renders a body, the table first in it, as at the top of a body.
const MARKER = '| A | B |\n| --- | --- |\n| 1 | 2 |';
const PARTS = Object.fromEntries(Object.entries({
  'body text': `${MARKER}\n\nAfter.`,
  card: `:::cards\n\n### A card\n\nBefore.\n\n${MARKER}\n\nAfter.\n\n:::`,
  'fact box': `:::aside\n\nBefore.\n\n${MARKER}\n\nAfter.\n\n:::`,
  tab: `:::tabs\n\n### Small\n\nBefore.\n\n${MARKER}\n\nAfter.\n\n### Large\n\nWords.\n\n:::`,
  choice: `:::choice\n\n### Yes\n\nBefore.\n\n${MARKER}\n\nAfter.\n\n### No\n\nWords.\n\n:::`,
  answer: `:::accordion{first="open"}\n\n### What does it cost?\n\nBefore.\n\n${MARKER}\n\nAfter.\n\n### How long?\n\nWords.\n\n:::`,
}).map(([part, markdown], at) => {
  const html = renderMarkdown(markdown);
  // Each copy's details named apart, so that opening one closes none in another, and a choice's first answer chosen.
  return [part, (table, copy) => `<div class="kn-body-text">${html.replace(/="(accordion|tabs|choice)-(\d+)"/g, `="$1-$2-${at}-${copy}"`).replace(/<details class="kn-choice-item"/, '$& open').replace(/<table>[^]*?<\/table>/, () => table)}</div>`];
}));

// Each table as it stood before the least width, a table as wide as its box, set on what holds `data-today`.
const TODAY = '[data-today] :is(.kn-table, .kn-table-scroll > table, .konzilo-table > table) { inline-size: 100% !important; min-inline-size: auto !important; max-inline-size: none !important; }';

before(async () => {
  styles = `${coreCss(derive({ 'brand-colors': { primary: '#168b83' } }))}${await componentsCss()}${readFileSync(new URL('../src/konzilo/konzilo.css', import.meta.url), 'utf8')}${TODAY}`;
  for (const kind of Object.keys(TABLES)) {
    const { head, rows } = TABLES[kind];
    components[kind] = await render('Table', { caption: `The ${kind}`, columns: head.map((label) => ({ label })), rows });
  }
  for (const [name, type] of BROWSERS) browsers.push([name, await type.launch()]);
}, { timeout: 120000 });
after(() => Promise.all(browsers.map(([, browser]) => browser.close())));

async function open(browser, body, { width, height = 844, dir = 'ltr', print = false }) {
  const context = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: false });
  const tab = await context.newPage();
  if (print) await tab.emulateMedia({ media: 'print' });
  await tab.setContent(`<!doctype html><html lang="en" dir="${dir}"><head><style>${styles}</style></head><body data-kn-surface="page"><main style="inline-size: min(100% - 2rem, 40rem); margin-inline: auto">${body}</main></body></html>`);
  tab.on('close', () => context.close().catch(() => {}));
  return tab;
}

// Each table under `[data-at]`: its box's width inside its padding, which a box that reaches across its part's padding
// has (issue #74), and whether it scrolls, the table's width and height, the lines of each
// cell's text, and the display of its parts.
const measure = (tab) => tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-at]')].map((holder) => {
  const table = holder.querySelector('table');
  const box = table.closest('.konzilo-table, .kn-table-scroll') ?? table;
  const lines = (cell) => {
    const range = document.createRange();
    range.selectNodeContents(cell);
    return new Set([...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.top))).size;
  };
  const { width, height } = table.getBoundingClientRect();
  return [holder.dataset.at, {
    box: box.clientWidth - parseFloat(getComputedStyle(box).paddingInlineStart) - parseFloat(getComputedStyle(box).paddingInlineEnd), scrolls: box.scrollWidth > box.clientWidth + 1, width, height,
    lines: [...table.querySelectorAll('tbody tr')].map((row) => [...row.cells].map(lines)),
    display: ['table', 'caption', 'thead', 'tbody', 'tr', 'th', 'td'].map((part) => getComputedStyle(table.matches(part) ? table : table.querySelector(part)).display),
  }];
})));
// The same width and height, to half a pixel, for an engine's layout differs in its last digits from copy to copy.
const same = (one, other, label) => assert.ok(Math.abs(one.width - other.width) <= 0.5 && Math.abs(one.height - other.height) <= 0.5, `${label}: ${one.width} × ${one.height}, where it was ${other.width} × ${other.height}`);
const holders = (forms, copy = '') => forms.map(([at, html]) => `<div data-at="${at}">${html}</div><div data-at="${at} today" data-today>${html.replaceAll(/="(accordion|tabs|choice)-(\d+)-/g, `="$1-$2-today${copy}-`)}</div>`).join('');

test('at a phone\'s width a table of four, five or six columns in the core\'s box takes 9rem a column, or what its cells need on one line, and is markedly shorter', { timeout: 240000 }, async () => {
  assert.equal(browsers.length, 3, 'Chromium, Firefox and WebKit');
  for (const [name, browser] of browsers) for (const dir of ['ltr', 'rtl']) {
    const tab = await open(browser, holders(WIDE.map((kind) => [kind, core(kind)])), { width: 390, dir });
    const found = await measure(tab);
    for (const kind of WIDE) {
      const [now, before] = [found[kind], found[`${kind} today`]];
      const label = `${name} ${dir}, ${kind}`;
      const columns = TABLES[kind].head.length;
      assert.ok(before.scrolls, `${label}: it overflowed its box before`);
      assert.ok(now.scrolls, `${label}: its box scrolls`);
      // 9rem a column, or narrower where every cell then stands on one line.
      const oneLine = now.lines.every((row) => row.every((count) => count === 1));
      assert.ok(Math.abs(now.width - columns * 9 * REM) <= 1 || (now.width < columns * 9 * REM && oneLine), `${label}: ${now.width} wide`);
      assert.ok(now.width <= columns * 9 * REM + 1, `${label}: no wider than 9rem a column, ${now.width}`);
      assert.ok(now.height <= 0.75 * before.height, `${label}: ${now.height} tall, where it was ${before.height}`);
      // A column of codes or figures on one line.
      for (const column of TABLES[kind].codes ?? []) assert.deepEqual(now.lines.map((row) => row[column]).filter((count) => count !== 1), [], `${label}: column ${column + 1} on one line`);
    }
    // The four-column comparison much as a site found: 1,761 to about 951 px, near half.
    assert.ok(found.comparison.height <= 0.65 * found['comparison today'].height, `${name} ${dir}: the comparison ${found.comparison.height} tall, where it was ${found['comparison today'].height}`);
    await tab.close();
  }
});

test('a table no wider than its cells need on one line takes no more, and a table that fits its box keeps filling it, at 390 and 1440 px', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) for (const width of [390, 1440]) {
    const tab = await open(browser, holders([...FITTING, 'parts'].map((kind) => [kind, core(kind)])), { width });
    const found = await measure(tab);
    for (const kind of FITTING) {
      const [now, before] = [found[kind], found[`${kind} today`]];
      const label = `${name} at ${width}px, ${kind}`;
      assert.equal(before.scrolls, false, `${label}: it fitted before`);
      assert.equal(now.scrolls, false, `${label}: it still fits`);
      assert.ok(Math.abs(now.width - now.box) <= 0.5, `${label}: it fills its box, ${now.width} of ${now.box}`);
      same(now, before, `${label}: as before`);
    }
    if (width === 390) {
      // The table of parts needs less than 9rem a column to stand on one line, and takes no more.
      assert.ok(found.parts.width < 5 * 9 * REM - 1, `${name}: the parts ${found.parts.width} wide`);
      assert.deepEqual(found.parts.lines.flat().filter((count) => count !== 1), [], `${name}: each of the parts' cells on one line`);
    }
    await tab.close();
  }
});

test('on a desktop window no table changes width', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) {
    const kinds = Object.keys(TABLES);
    const tab = await open(browser, holders([...kinds.map((kind) => [kind, core(kind)]), ...kinds.map((kind) => [`${kind} component`, components[kind]])]), { width: 1440, height: 900 });
    const found = await measure(tab);
    for (const kind of kinds) for (const form of [kind, `${kind} component`]) {
      same(found[form], found[`${form} today`], `${name}, ${form}`);
    }
    await tab.close();
  }
});

test('the Table component\'s table takes the same least width as the core\'s, and keeps its region, its name and its parts\' display', { timeout: 240000 }, async () => {
  for (const kind of Object.keys(TABLES)) assert.match(components[kind], /<div class="kn-table-scroll" tabindex="0" role="region" aria-labelledby="kn-table-caption-\d+">/, kind);
  for (const [name, browser] of browsers) {
    const kinds = Object.keys(TABLES);
    const tab = await open(browser, holders([...kinds.map((kind) => [kind, core(kind)]), ...kinds.map((kind) => [`${kind} component`, components[kind]])]), { width: 390 });
    const found = await measure(tab);
    for (const kind of kinds) {
      const [one, other] = [found[kind], found[`${kind} component`]];
      assert.ok(Math.abs(other.width - one.width) <= 0.5 && other.scrolls === one.scrolls, `${name}, ${kind}: the component's table as the core's, ${other.width} and ${one.width}`);
      for (const form of [kind, `${kind} component`]) assert.deepEqual(found[form].display, found[`${form} today`].display, `${name}, ${form}: its parts' display`);
      assert.deepEqual(one.display, ['table', 'table-caption', 'table-header-group', 'table-row-group', 'table-row', 'table-cell', 'table-cell'], `${name}, ${kind}`);
    }
    await tab.close();
  }
});

test('a table in a card, a fact box, a tab, a choice\'s panel and an answer behaves as one at the top of a body', { timeout: 240000 }, async () => {
  const forms = Object.entries(PARTS).flatMap(([part, wrap]) => ['comparison', 'short'].map((kind) => [`${part}: ${kind}`, wrap(boxed(kind), kind)]));
  for (const [name, browser] of browsers) {
    const tab = await open(browser, holders(forms), { width: 390 });
    const found = await measure(tab);
    for (const part of Object.keys(PARTS)) {
      const [wide, short] = [found[`${part}: comparison`], found[`${part}: short`]];
      const label = `${name}, ${part}`;
      assert.ok(wide.scrolls && Math.abs(wide.width - 4 * 9 * REM) <= 1, `${label}: the comparison 9rem a column, ${wide.width}`);
      assert.ok(wide.height <= 0.75 * found[`${part}: comparison today`].height, `${label}: the comparison shorter`);
      assert.ok(!short.scrolls && Math.abs(short.width - short.box) <= 0.5, `${label}: the short table fills its box`);
      same(short, found[`${part}: short today`], `${label}: the short table as before`);
    }
    await tab.close();
  }
});

test('a bare table in body text keeps its width, and in print every table is as before', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) {
    const bareTables = holders([...WIDE, ...FITTING].map((kind) => [`${kind} bare`, `<div class="kn-body-text">${bare(kind)}</div>`]));
    const tab = await open(browser, bareTables, { width: 390 });
    const found = await measure(tab);
    for (const kind of [...WIDE, ...FITTING]) same(found[`${kind} bare`], found[`${kind} bare today`], `${name}, ${kind} bare`);
    await tab.close();
    const kinds = Object.keys(TABLES);
    const paper = await open(browser, holders([...kinds.map((kind) => [kind, core(kind)]), ...kinds.map((kind) => [`${kind} component`, components[kind]])]), { width: 390, print: true });
    const printed = await measure(paper);
    for (const kind of kinds) for (const form of [kind, `${kind} component`]) {
      same(printed[form], printed[`${form} today`], `${name} in print, ${form}`);
    }
    await paper.close();
  }
});
