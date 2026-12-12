// A table's title and its note (issue #61): its caption, the table's title, always above it, and a note, such as the
// source of its figures, under it, the `figcaption` of the `figure` the Konzilo core writes round a table with a note
// (the core's ADR 0021) and the Table component's `note`. `table.caption-place`, which once put the caption under the
// table, goes: a design file that still holds it is read as if it did not, with a warning. In Node the design file,
// the CSS, the CLI and the tool's reading of it; in every engine Playwright has here, the tables as a page draws them.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DESIGN_FORMAT, derive, fingerprint, resolve, retiredNotes, validateDesignFile, validateInputs } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { designMd } from '../src/design-md/index.js';
import { withDefaults } from '../src/generator/defaults.js';
import { loadDesign } from '../tool/server.js';
import { fromDesign } from '../src/konzilo/index.js';
import { copyFonts } from '../src/konzilo/fonts.js';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright-core';
import { render } from './helpers/render.js';
import { renderMarkdown } from './helpers/konzilo-body.js';

const inputs = (more = {}) => ({ 'brand-colors': { primary: '#168b83' }, ...more });
const RETIRED = { table: { 'caption-place': 'below' } };
// A design file as 0.24.0 wrote one with the key: in its inputs and in its resolved values.
const oldFile = async (more = RETIRED) => {
  const resolved = { ...await resolve(inputs()), 'inputs-fingerprint': await fingerprint(inputs(more)), ...more };
  return { format: DESIGN_FORMAT, inputs: inputs(more), project: { name: 'Name' }, resolved };
};

test('a design that holds table.caption-place resolves and writes its CSS as one without it', async () => {
  for (const place of ['above', 'below']) {
    const held = inputs({ table: { 'caption-place': place } });
    assert.deepEqual(derive(held), derive(inputs()), place);
    assert.equal(coreCss(derive(held)), coreCss(derive(inputs())), place);
    assert.doesNotMatch(coreCss(derive(held)), /caption-place/);
    assert.deepEqual(validateInputs(held), inputs(), 'its inputs are taken, without the key');
  }
  assert.deepEqual(derive(inputs({ table: {} })), derive(inputs()), 'an empty group too');
  assert.deepEqual(validateInputs(inputs({ table: {} })), inputs(), 'an empty group too');
  const plainInputs = inputs();
  assert.equal(validateInputs(plainInputs), plainInputs, 'inputs without the key are returned as they are');
  assert.throws(() => validateInputs(inputs({ table: { caption: 'below' } })), /unknown property table/);
  const { 'inputs-fingerprint': with_, ...held } = await resolve(inputs(RETIRED));
  const { 'inputs-fingerprint': without, ...plain } = await resolve(inputs());
  assert.deepEqual(held, plain);
  // A file 0.24.0 wrote, the key in its resolved values as well, passes the schema.
  const file = await oldFile();
  assert.equal(validateDesignFile(file), file);
});

test('the generator warns that the key is no longer read, and the CLI and the tool drop it from the file', async () => {
  const file = await oldFile();
  const notes = retiredNotes(file, 'site.design.json');
  assert.equal(notes.length, 1);
  assert.match(notes[0], /^site\.design\.json holds table\.caption-place, which is no longer read: a table's caption always stands above it, and its note under it\. /);
  assert.deepEqual(retiredNotes(await oldFile({}), 'site.design.json'), []);
  assert.deepEqual(retiredNotes({ ...file, inputs: inputs() }, 'site.design.json').length, 1, 'held in the resolved values alone');

  const scratch = await mkdtemp(join(tmpdir(), 'kn-table-note-'));
  try {
    const path = join(scratch, 'site.design.json');
    await writeFile(path, JSON.stringify(file));
    const cli = fileURLToPath(new URL('../bin/konzilo-design.js', import.meta.url));
    const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', cwd: scratch });
    // The tool opens it without the key, so its next save writes none.
    assert.equal(Object.hasOwn((await loadDesign(path)).inputs, 'table'), false);
    // `css` writes what the file's values say, with the warning.
    const css = run('css', path);
    assert.equal(css.status, 0, css.stderr);
    assert.doesNotMatch(css.stdout, /caption-place/);
    assert.match(css.stderr, /holds table\.caption-place, which is no longer read/);
    // `resolve` warns and writes the file as one resolved without the key.
    const resolved = run('resolve', path);
    assert.equal(resolved.status, 0, resolved.stderr);
    assert.match(resolved.stderr, /holds table\.caption-place, which is no longer read/);
    const written = JSON.parse(await readFile(path, 'utf8'));
    assert.deepEqual(written.inputs, inputs());
    assert.deepEqual(written.resolved, await resolve(inputs()));
    assert.equal(run('resolve', path).stderr, '', 'once resolved, no warning');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('the CLI, the tool and fromDesign print the warning in the same words', async (t) => {
  const scratch = await mkdtemp(join(tmpdir(), 'kn-table-note-'));
  try {
    await mkdir(join(scratch, 'design'));
    const path = join(scratch, 'design/site.design.json');
    await writeFile(path, JSON.stringify(await oldFile()));
    await copyFonts(path, join(scratch, 'design/fonts'));
    const cli = fileURLToPath(new URL('../bin/konzilo-design.js', import.meta.url));
    const printed = { cli: spawnSync(process.execPath, [cli, 'css', path], { encoding: 'utf8', cwd: scratch }).stderr.trimEnd() };
    const warn = t.mock.method(console, 'warn', () => {});
    await loadDesign(path);
    printed.tool = warn.mock.calls.map((call) => call.arguments.join(' ')).join('\n');
    warn.mock.resetCalls();
    await fromDesign('./design/site.design.json', { root: scratch });
    printed.fromDesign = warn.mock.calls.map((call) => call.arguments.join(' ')).join('\n');
    const words = new Set();
    for (const [where, line] of Object.entries(printed)) {
      const said = line.match(/^@kntnt\/konzilo-design: \S+ (holds table\.caption-place, which is no longer read: .*)$/);
      assert.ok(said, `${where}: ${line}`);
      words.add(said[1]);
    }
    assert.equal(words.size, 1, [...words].join('\n'));
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('DESIGN.md says a table\'s caption stands above it and its note under it', () => {
  const md = (more) => designMd({ inputs: withDefaults(inputs(more)), project: { name: 'Name' }, resolved: derive(inputs(more)) }, 'name.design.json');
  for (const more of [{}, RETIRED]) {
    assert.match(md(more), /\*\*Table:\*\*[^\n]*The caption, its title, stands above, small, `text-muted`, start-aligned, 0\.75em above the table\. A note, such as the source of its figures, stands under the table as a figure's caption does: small, `text-muted`, the component gap under it, and still while a wide table scrolls\./);
  }
  assert.equal(md(RETIRED), md({}));
});

const BROWSERS = Object.entries({ chromium, firefox, webkit }).filter(([, type]) => existsSync(type.executablePath()));
const browsers = [];
let styles, components;
before(async () => {
  // The small role set apart from body text in weight and features, as a design may set it, so that a note drawn in
  // body type shows.
  const smallApart = ':root { --kn-type-small-weight: 600; --kn-type-small-features: "smcp"; }';
  styles = `${coreCss(derive(inputs()))}${smallApart}${await componentsCss()}${readFileSync(new URL('../src/konzilo/konzilo.css', import.meta.url), 'utf8')}`;
  const columns = [{ label: 'Plan' }, { label: 'Price', numeric: true }];
  const rows = [['Small', '10'], ['Large', '30']];
  components = {
    both: await render('Table', { caption: 'The prices', note: 'Source: the garden survey', columns, rows }),
    caption: await render('Table', { caption: 'The prices', columns, rows }),
    slotted: await render('Table', { caption: 'The prices', note: 'Not drawn', columns, rows }, { note: 'Source: <a href="https://example.com/prices">the price list</a>, 2026' }),
    figure: await render('Figure', { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', alt: 'A dot', caption: 'A dot' }),
  };
  for (const [name, type] of BROWSERS) browsers.push([name, await type.launch()]);
}, { timeout: 120000 });
after(() => Promise.all(browsers.map(([, browser]) => browser.close())));

test('the Table component draws a note as the core\'s table has one: a figure, the scrolling box and the note under it, which describes the box', () => {
  const figure = components.both.match(/^<figure class="kn-table-figure"[^>]*><div class="kn-table-scroll"[^>]*>\s*<table class="kn-table">[^]*<\/table>\s*<script data-kn-table-runs>[^]*?<\/script>\s*<\/div><figcaption class="kn-table-note" id="(kn-table-note-\d+)">Source: the garden survey<\/figcaption><\/figure>$/);
  assert.ok(figure, components.both);
  assert.match(components.both, /<caption id="kn-table-caption-\d+">The prices<\/caption>/);
  // The box is named by its caption and described by its note, as a screen reader meets the region.
  assert.match(components.both, new RegExp(`<div class="kn-table-scroll"[^>]* aria-describedby="${figure[1]}"`));
  assert.doesNotMatch(components.caption.replace(/<script data-kn-table-runs>[^]*?<\/script>/, ''), /figure|figcaption|aria-describedby/, 'no figure without a note');
});

test('the Table component\'s note may hold a link, given in its note slot, as the core\'s note takes what a caption takes', () => {
  const html = components.slotted;
  const figure = html.match(/<\/div><figcaption class="kn-table-note" id="(kn-table-note-\d+)">Source: <a href="https:\/\/example\.com\/prices">the price list<\/a>, 2026<\/figcaption><\/figure>$/);
  assert.ok(figure, html);
  assert.match(html, /^<figure class="kn-table-figure"/);
  assert.match(html, new RegExp(`aria-describedby="${figure[1]}"`));
  assert.doesNotMatch(html, /Not drawn/, 'the slot stands in place of the prop');
});

// A table as the Konzilo core writes one (content-format.md, Tables): with a caption and a note, with a note alone and
// with a caption alone; and a wide one with a note, whose box scrolls.
const ROWS = '<thead><tr><th>Plan</th><th data-align="end">Price</th></tr></thead><tbody><tr><td>Small</td><td data-align="end">10</td></tr><tr><td>Large</td><td data-align="end">30</td></tr></tbody>';
const WIDE = `<thead><tr>${Array.from({ length: 12 }, (_, at) => `<th>Column ${at + 1}</th>`).join('')}</tr></thead><tbody><tr>${Array.from({ length: 12 }, (_, at) => `<td>${at}</td>`).join('')}</tr></tbody>`;
const NOTE = 'Source: <a href="https://example.com/prices">the price list</a>, 2026';
const core = (id, { caption = 'The prices', note = NOTE, rows = ROWS } = {}) => {
  const box = `<div class="konzilo-table"><table id="${id}">${caption ? `<caption>${caption}</caption>` : ''}${rows}</table></div>`;
  return note ? `<figure class="konzilo-table-figure">${box}<figcaption>${note}</figcaption></figure>` : box;
};
const TABLES = { both: core('both'), note: core('note', { caption: '' }), caption: core('caption', { note: '' }), wide: core('wide', { rows: WIDE }) };
// Each in each part a table may stand in, as the core renders a body: body text, a fact box, a tab, a card and an answer.
const MARKER = '| A | B |\n| --- | --- |\n| 1 | 2 |';
const PARTS = Object.fromEntries(Object.entries({
  'body text': `Before.\n\n${MARKER}\n\nAfter.`,
  'fact box': `:::aside\n\nBefore.\n\n${MARKER}\n\nAfter.\n\n:::`,
  tab: `:::tabs\n\n### Small\n\nBefore.\n\n${MARKER}\n\nAfter.\n\n### Large\n\nWords.\n\n:::`,
  card: `:::cards\n\n### A card\n\nBefore.\n\n${MARKER}\n\nAfter.\n\n:::`,
  answer: `:::accordion{first="open"}\n\n### What does it cost?\n\nBefore.\n\n${MARKER}\n\nAfter.\n\n### How long?\n\nWords.\n\n:::`,
}).map(([part, markdown], at) => {
  const html = renderMarkdown(markdown);
  // Each copy's details named apart, so that opening one closes none in another.
  return [part, (table, copy) => `<div class="kn-body-text">${html.replace(/="(accordion|tabs|choice)-(\d+)"/g, `="$1-$2-${at}-${copy}"`).replace(/<table>[^]*?<\/table>/, () => table)}</div>`];
}));

async function open(browser, body, { dir = 'ltr', width = 1024 } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled: false });
  const tab = await context.newPage();
  await tab.setContent(`<!doctype html><html lang="en" dir="${dir}"><head><style>${styles}</style></head><body data-kn-surface="page"><main style="inline-size: min(100% - 2rem, 40rem); margin-inline: auto">${body}</main></body></html>`);
  tab.on('close', () => context.close().catch(() => {}));
  return tab;
}

// Each table's caption, rows, box and note, and the look of its note, its link's and an image's caption's beside it.
const measure = (tab) => tab.evaluate(() => {
  const box = (node) => {
    if (!node) return null;
    const range = document.createRange();
    range.selectNodeContents(node);
    const { top, bottom, left, right } = range.getBoundingClientRect();
    return { top, bottom, left, right };
  };
  const look = (node) => node && (({ color, fontSize, lineHeight, textAlign, fontFamily, fontWeight, fontFeatureSettings, fontStretch, fontVariationSettings }) => ({ color, fontSize, lineHeight, textAlign, fontFamily, fontWeight, fontFeatureSettings, fontStretch, fontVariationSettings }))(getComputedStyle(node));
  return [...document.querySelectorAll('[data-at]')].map((holder) => {
    const table = holder.querySelector('table');
    const scroller = table.closest('.konzilo-table, .kn-table-scroll');
    const note = holder.querySelector('figcaption');
    const rows = [...table.querySelectorAll('tr')].map((row) => row.getBoundingClientRect());
    const own = scroller.getBoundingClientRect();
    return {
      at: holder.dataset.at, caption: box(table.querySelector('caption')), note: box(note), noteLook: look(note),
      link: note?.querySelector('a') && getComputedStyle(note.querySelector('a')).color,
      rows: { top: Math.min(...rows.map((row) => row.top)), bottom: Math.max(...rows.map((row) => row.bottom)) },
      // Its edges inside its padding, which a box that reaches across its part's padding has (issue #74): where its table
      // starts at rest.
      scroller: { bottom: own.bottom, left: own.left + Number.parseFloat(getComputedStyle(scroller).paddingLeft), right: own.right - Number.parseFloat(getComputedStyle(scroller).paddingRight), wide: scroller.scrollWidth > scroller.clientWidth + 1 },
      gap: note ? box(note).top - own.bottom : null,
      figure: note && (({ marginInlineStart, marginInlineEnd }) => ({ marginInlineStart, marginInlineEnd }))(getComputedStyle(note.parentElement)),
    };
  });
});
// An image's figure in body text, and the Figure component, for the look and the space a note takes after them.
const figureLooks = (tab) => tab.evaluate(() => Object.fromEntries(['#image', '.kn-figure'].map((selector) => {
  const caption = document.querySelector(`${selector} figcaption`);
  const { color, fontSize, lineHeight, fontFamily, fontWeight, fontFeatureSettings, fontStretch, fontVariationSettings } = getComputedStyle(caption);
  const range = document.createRange();
  range.selectNodeContents(caption);
  return [selector, { color, fontSize, lineHeight, type: { fontFamily, fontWeight, fontFeatureSettings, fontStretch, fontVariationSettings }, gap: range.getBoundingClientRect().top - caption.previousElementSibling.getBoundingClientRect().bottom, link: getComputedStyle(caption.querySelector('a') ?? caption).color }];
})));
const near = (one, other, words, by = 1) => assert.ok(Math.abs(one - other) <= by, `${words}: ${one} and ${other}`);

test('a table\'s caption stands above it and its note under it, in body text and in every part, as the core writes it and in the Table component', { timeout: 240000 }, async () => {
  assert.equal(browsers.length, 3, 'Chromium, Firefox and WebKit');
  const body = Object.entries(PARTS).map(([part, wrap]) => Object.entries(TABLES).map(([kind, table]) => `<div data-at="${part}: ${kind}">${wrap(table.replaceAll(/id="(\w+)"/g, `id="$1-${part.replace(' ', '-')}"`), kind)}</div>`).join('')).join('')
    + `<div data-at="component: both">${components.both}</div><div data-at="component: caption">${components.caption}</div>`
    + `<div class="kn-body-text"><figure id="image"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="A dot" width="40" height="40"><figcaption>A dot, from <a href="https://example.com">the dots</a></figcaption></figure></div>${components.figure}`;
  for (const [name, browser] of browsers) for (const dir of ['ltr', 'rtl']) {
    const tab = await open(browser, body, { dir });
    const [found, images] = [await measure(tab), await figureLooks(tab)];
    assert.equal(found.length, Object.keys(PARTS).length * Object.keys(TABLES).length + 2, `${name}: every table measured`);
    for (const one of found) {
      const label = `${name} ${dir}, ${one.at}`;
      if (one.caption) assert.ok(one.caption.bottom <= one.rows.top, `${label}: the caption above the rows`);
      if (one.at.endsWith('caption')) {
        assert.equal(one.note, null, `${label}: no note`);
        continue;
      }
      // The note under the box, as far under it as an image's caption under its image, in its caption's look.
      assert.ok(one.note.top >= one.scroller.bottom, `${label}: the note under the box`);
      assert.ok(one.gap > 4, `${label}: the note a gap under the box, ${one.gap}`);
      near(one.gap, images['#image'].gap, `${label}: the space between the box and its note as between an image and its caption`);
      for (const key of ['color', 'fontSize', 'lineHeight']) assert.equal(one.noteLook[key], images['#image'][key], `${label}: the note's ${key} as an image's caption's`);
      // The whole of the small type, its weight and features too, as a Figure's caption, where the small role is not
      // the body's.
      for (const key of Object.keys(images['.kn-figure'].type)) assert.equal(one.noteLook[key], images['.kn-figure'].type[key], `${label}: the note's ${key} as a Figure's caption's`);
      assert.equal(one.noteLook.textAlign, 'start', `${label}: the note at the start`);
      if (one.link) assert.equal(one.link, images['#image'].link, `${label}: a link in the note as one in a caption`);
      assert.deepEqual(one.figure, { marginInlineStart: '0px', marginInlineEnd: '0px' }, `${label}: the figure no wider than its column`);
      // At the start edge of the box.
      if (dir === 'rtl') near(one.note.right, one.scroller.right, `${label}: the note at the start edge`);
      else near(one.note.left, one.scroller.left, `${label}: the note at the start edge`);
    }
    // The Figure component's caption has the same look.
    assert.deepEqual([images['.kn-figure'].color, images['.kn-figure'].fontSize], [images['#image'].color, images['#image'].fontSize], `${name}: the Figure's caption as an image's`);
    assert.deepEqual(images['#image'].type, images['.kn-figure'].type, `${name}: an image's caption in the whole of the small type, as the Figure's`);
    assert.equal(images['.kn-figure'].type.fontWeight, '600', `${name}: the small role's own weight`);
    await tab.close();
  }
});

test('a wide table with a note scrolls in its box while its note stays put under it', { timeout: 180000 }, async () => {
  for (const [name, browser] of browsers) {
    const tab = await open(browser, `<div data-at="wide">${PARTS['body text'](TABLES.wide, 'wide')}</div>`, { width: 390 });
    const [before] = await measure(tab);
    assert.ok(before.scroller.wide, `${name}: the box scrolls`);
    await tab.evaluate(() => { document.querySelector('.konzilo-table').scrollLeft = 200; });
    const [after] = await measure(tab);
    assert.deepEqual(after.note, before.note, `${name}: the note stays put`);
    assert.ok(after.note.right <= 390, `${name}: within the window`);
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth), 390, `${name}: the page does not scroll`);
    await tab.close();
  }
});

test('in print a table\'s note stays whole and with the table\'s end, as the core writes it and in the Table component', { timeout: 120000 }, async () => {
  for (const [name, browser] of browsers) {
    const tab = await open(browser, `${PARTS['body text'](TABLES.both, 'print')}${components.both}`);
    await tab.emulateMedia({ media: 'print' });
    const notes = await tab.evaluate(() => [...document.querySelectorAll('figcaption')].map((note) => (({ breakBefore, breakInside }) => ({ breakBefore, breakInside }))(getComputedStyle(note))));
    assert.equal(notes.length, 2, `${name}: both notes`);
    for (const note of notes) assert.deepEqual(note, { breakBefore: 'avoid', breakInside: 'avoid' }, name);
    await tab.close();
  }
});
