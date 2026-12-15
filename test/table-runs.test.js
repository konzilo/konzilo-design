// A run of tables (issue #71): tables that stand one after another in the same part of a page, with only headings and
// text between them, and whose head rows hold the same headings in the same order, line up their columns by themselves,
// at every window width, by a small script the page parts and the Table component write inline after the run. A table
// of another shape, a table alone, and tables in other parts or with another block between them keep their own widths;
// without the script every table is drawn as before. In Chromium, Firefox and WebKit, under the Konzilo core's content
// security policy, which allows the script by its hash and no style attribute.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright-core';
import { derive } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { render } from './helpers/render.js';
import { renderMarkdown } from './helpers/konzilo-body.js';
import { tableRunsScript, withTableRuns } from '../src/components/table-runs.js';

const BROWSERS = Object.entries({ chromium, firefox, webkit }).filter(([, type]) => existsSync(type.executablePath()));
const browsers = [];
let styles;

// Eight five-column tables of products under their group's heading, as a site split one list: the same head row, cells
// of other lengths in each, so that auto layout gave each its own columns.
const WORDS = 'oak birch pine spruce garden hose reaches every bed along the south wall and costs less than a new one'.split(' ');
const phrase = (at, count) => Array.from({ length: count }, (_, k) => WORDS[(at * 5 + k * 3) % WORDS.length]).join(' ');
const HEAD = ['Item', 'Code', 'Description', 'Size', 'Price'];
const GROUPS = Array.from({ length: 8 }, (_, group) => ({
  // One head written with another case and stray spaces, which still makes the same head row.
  head: group === 3 ? HEAD.map((cell) => ` ${cell.toUpperCase()} `) : HEAD,
  rows: Array.from({ length: 2 + group % 3 }, (_, row) => {
    const at = group * 3 + row;
    return [`${WORDS[at % WORDS.length]}${group % 2 ? ' bar stool with a back' : ''}`, `K-${10 ** (1 + (at % 4))}`, phrase(at, 2 + (at * 7) % 9), `${10 + at * (group + 1)} cm`, `${(at * 37) % 900 + 9} kr`];
  }),
}));
const ACCESSORIES = { head: ['Accessory', 'Fits', 'Price'], rows: [['Cushion', 'Every stool', '90 kr'], ['Felt pads, a set of eight', 'Chairs and stools', '35 kr']] };
const cellsOf = ({ head, rows }) => `<thead><tr>${head.map((cell) => `<th>${cell}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody>`;
// As the core writes a table of a body, its box round it, each table given an id.
const boxed = (table, id) => `<div class="konzilo-table"><table id="${id}">${cellsOf(table)}</table></div>`;
const run = () => GROUPS.map((group, at) => `<h3>Group ${at + 1}</h3>${at % 2 ? '<p>Made to order, in four weeks.</p>' : ''}${boxed(group, `run-${at}`)}`).join('');
// A section's body, as the page parts write one: the run, then a table of another shape after it.
const section = (body) => `<section class="kn-band kn-section"><div class="kn-band-content"><div class="kn-section-body kn-body-text">${body}</div></div></section>`;
const PAGE = withTableRuns(section(`<h2>Stools</h2><p>Every stool we make.</p>${run()}<h3>Accessories</h3>${boxed(ACCESSORIES, 'other')}`));

const hash = (script) => `'sha256-${createHash('sha256').update(script, 'utf8').digest('base64')}'`;
const policy = (...scripts) => `default-src 'none'; script-src ${scripts.map(hash).join(' ')}; style-src 'unsafe-inline'; style-src-attr 'none'`;

before(async () => {
  styles = `${coreCss(derive({ 'brand-colors': { primary: '#168b83' } }))}${await componentsCss()}${readFileSync(new URL('../src/konzilo/konzilo.css', import.meta.url), 'utf8')} main { inline-size: min(100% - 2rem, 50rem); margin-inline: auto; }`;
  for (const [name, type] of BROWSERS) browsers.push([name, await type.launch()]);
}, { timeout: 120000 });
after(() => Promise.all(browsers.map(([, browser]) => browser.close())));

async function open(browser, body, { width, height = 900, script = true, print = false, scripts = [] }) {
  const context = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: script });
  const tab = await context.newPage();
  if (print) await tab.emulateMedia({ media: 'print' });
  await tab.setContent(`<!doctype html><html lang="en"><head><meta http-equiv="Content-Security-Policy" content="${policy(tableRunsScript, ...scripts)}"><style>${styles}</style></head><body data-kn-surface="page"><main>${body}</main></body></html>`);
  tab.on('close', () => context.close().catch(() => {}));
  return tab;
}

// Each table with an id: where each column starts and ends, from its table's start, the table's width, and the cells
// whose content runs out of them.
const columns = (tab) => tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('table[id]')].map((table) => {
  const { left, width } = table.getBoundingClientRect();
  const edges = [...table.tHead.rows[0].cells].map((cell) => { const rect = cell.getBoundingClientRect(); return [rect.left - left, rect.right - left]; });
  const overflowing = [...table.querySelectorAll('th, td')].filter((cell) => cell.scrollWidth > cell.clientWidth + 1).map((cell) => cell.textContent);
  return [table.id, { edges, width, overflowing }];
})));
const RUN = GROUPS.map((_, at) => `run-${at}`);
const aligned = (found, ids, label) => {
  const [first, ...rest] = ids.map((id) => found[id]);
  for (const [at, other] of rest.entries()) {
    assert.ok(Math.abs(other.width - first.width) <= 1, `${label}: ${ids[at + 1]} is ${other.width} wide, ${ids[0]} ${first.width}`);
    other.edges.forEach(([start, end], column) => assert.ok(Math.abs(start - first.edges[column][0]) <= 1 && Math.abs(end - first.edges[column][1]) <= 1, `${label}: column ${column + 1} of ${ids[at + 1]} spans ${start}–${end}, of ${ids[0]} ${first.edges[column].join('–')}`));
  }
};

test('eight tables with the same head row under headings in one section line up every column, at 1440 and 390 px, and no cell overflows', { timeout: 240000 }, async () => {
  assert.equal(browsers.length, 3, 'Chromium, Firefox and WebKit');
  for (const [name, browser] of browsers) for (const width of [1440, 390]) {
    const label = `${name} at ${width}px`;
    const before = await columns(await open(browser, PAGE, { width, script: false }));
    // Without the script each table has columns of its own: the fixture is what the issue found.
    assert.ok(RUN.some((id) => before[id].edges.some(([start], column) => Math.abs(start - before['run-0'].edges[column][0]) > 5)), `${label}: the tables differed before`);
    const tab = await open(browser, PAGE, { width });
    const found = await columns(tab);
    aligned(found, RUN, label);
    for (const id of [...RUN, 'other']) assert.deepEqual(found[id].overflowing, [], `${label}: no cell of ${id} overflows`);
    await tab.close();
  }
});

// What makes no run: the same head row in another section, or with a figure, a quotation or a table of another head
// between them; and a table alone. Each pair's tables differ in their cells, so that a run would move their columns.
const APART = withTableRuns([
  section(`<h2>One</h2>${boxed(GROUPS[0], 'section-a')}`),
  section(`<h2>Two</h2>${boxed(GROUPS[1], 'section-b')}`),
  section(`${boxed(GROUPS[2], 'figure-a')}<figure><img alt="" width="40" height="20"><figcaption>A stool.</figcaption></figure>${boxed(GROUPS[3], 'figure-b')}`),
  section(`${boxed(GROUPS[4], 'quote-a')}<blockquote><p>Sturdy.</p></blockquote>${boxed(GROUPS[5], 'quote-b')}`),
  section(`${boxed(GROUPS[6], 'other-a')}${boxed(ACCESSORIES, 'other-b')}<h3>Last</h3>${boxed(GROUPS[7], 'other-c')}`),
  section(`<h2>Alone</h2><p>One table.</p>${boxed(GROUPS[1], 'alone')}<p>Words after it.</p>`),
].join(''));
const APART_IDS = ['section-a', 'section-b', 'figure-a', 'figure-b', 'quote-a', 'quote-b', 'other-a', 'other-b', 'other-c', 'alone'];

test('a table of another shape after a run, tables in other sections or with another block between them, and a table alone keep their own widths', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) for (const width of [1440, 390]) {
    const label = `${name} at ${width}px`;
    const [page, apart] = await Promise.all([PAGE, APART].map(async (page) => [await columns(await open(browser, page, { width, script: false })), await columns(await open(browser, page, { width }))]));
    assert.deepEqual(page[1].other, page[0].other, `${label}: the accessories after the run keep their widths`);
    for (const id of APART_IDS) assert.deepEqual(apart[1][id], apart[0][id], `${label}: ${id} keeps its widths`);
    assert.ok(apart[0]['section-a'].edges.some(([start], column) => Math.abs(start - apart[0]['section-b'].edges[column][0]) > 5), `${label}: the two sections' tables differ`);
  }
});

test('at 390 px the run\'s tables scroll alike, and stay aligned at every scroll position, left to right and right to left', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) for (const dir of ['ltr', 'rtl']) {
    const tab = await open(browser, PAGE.replace('<section', `<section dir="${dir}"`), { width: 390 });
    const label = `${name} ${dir}`;
    const ranges = await tab.evaluate((ids) => ids.map((id) => { const box = document.getElementById(id).parentElement; return [box.scrollWidth, box.clientWidth]; }), RUN);
    assert.ok(ranges[0][0] > ranges[0][1] + 100, `${label}: the run scrolls, ${ranges[0]}`);
    for (const [at, range] of ranges.entries()) assert.ok(Math.abs(range[0] - ranges[0][0]) <= 1, `${label}: ${RUN[at]} scrolls over ${range[0]}, run-0 over ${ranges[0][0]}`);
    for (const share of [0, 0.37, 0.5, 1]) {
      const starts = await tab.evaluate(({ ids, share, dir }) => ids.map((id) => {
        const table = document.getElementById(id);
        const box = table.parentElement;
        box.scrollLeft = (dir === 'rtl' ? -1 : 1) * share * (box.scrollWidth - box.clientWidth);
        return [...table.tHead.rows[0].cells].map((cell) => cell.getBoundingClientRect().left);
      }), { ids: RUN, share, dir });
      for (const [at, row] of starts.entries()) row.forEach((left, column) => assert.ok(Math.abs(left - starts[0][column]) <= 1, `${label}, scrolled ${share}: column ${column + 1} of ${RUN[at]} starts at ${left}, of run-0 at ${starts[0][column]}`));
    }
    await tab.close();
  }
});

test('a run keeps each table\'s semantics: its parts\' display, its text, its scroll region; the boxes it adds are hidden, empty and of no height', { timeout: 240000 }, async () => {
  const read = (tab) => tab.evaluate(() => [...document.querySelectorAll('table[id]')].map((table) => ({
    display: [table, ...table.querySelectorAll('caption, thead, tbody, tr, th, td')].map((part) => getComputedStyle(part).display).join(),
    text: table.textContent, inner: table.innerText, height: table.getBoundingClientRect().height,
    box: [table.parentElement.className, table.parentElement.getAttribute('role'), table.parentElement.tabIndex],
  })));
  for (const [name, browser] of browsers) {
    const tab = await open(browser, PAGE, { width: 1440 });
    const [now, before] = [await read(tab), await read(await open(browser, PAGE, { width: 1440, script: false }))];
    now.forEach((table, at) => {
      assert.equal(table.display, before[at].display, `${name}: table ${at + 1}'s parts`);
      assert.equal(table.text, before[at].text, `${name}: table ${at + 1}'s text`);
      assert.equal(table.inner, before[at].inner, `${name}: table ${at + 1}'s rendered text`);
      assert.deepEqual(table.box, before[at].box, `${name}: table ${at + 1}'s box`);
    });
    const ghosts = await tab.evaluate(() => [...document.querySelectorAll('[data-kn-table-ghost]')].map((ghost) => ({ in: ghost.parentElement.matches('thead th'), hidden: ghost.getAttribute('aria-hidden'), text: ghost.textContent, height: ghost.getBoundingClientRect().height, visibility: getComputedStyle(ghost).visibility })));
    assert.equal(ghosts.length, GROUPS.length * HEAD.length, `${name}: one box in each head cell of the run`);
    for (const ghost of ghosts) assert.deepEqual(ghost, { in: true, hidden: 'true', text: '', height: 0, visibility: 'hidden' }, name);
    await tab.close();
  }
});

test('on paper each table of a run prints as it would alone, within its box', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) {
    const [now, before] = await Promise.all([true, false].map(async (script) => columns(await open(browser, PAGE, { width: 700, script, print: true }))));
    assert.deepEqual(now, before, `${name}: printed as today`);
    const fits = await (await open(browser, PAGE, { width: 700, print: true })).evaluate(() => [...document.querySelectorAll('table[id]')].every((table) => table.getBoundingClientRect().width <= table.parentElement.getBoundingClientRect().width + 1));
    assert.ok(fits, `${name}: no table is wider than its box on paper`);
  }
});

// A script of the page's own, right after the section, which notes where the run's columns stand while the rest of the
// page is unparsed, before the first paint.
const NOTE = 'window.parsed = [...document.querySelectorAll(\'table[id^="run-"]\')].map((table) => [...table.tHead.rows[0].cells].map((cell) => cell.getBoundingClientRect().right));';

test('the run is lined up before the page first paints, and does not move after; run again, as when a font arrives, it lines up anew', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) for (const width of [1440, 390]) {
    const label = `${name} at ${width}px`;
    const tab = await open(browser, `${PAGE}<script>${NOTE}</script><p>${'The rest of the page. '.repeat(400)}</p>`, { width, scripts: [NOTE] });
    await tab.evaluate(() => document.fonts.ready);
    const [parsed, now] = await tab.evaluate(() => [window.parsed, [...document.querySelectorAll('table[id^="run-"]')].map((table) => [...table.tHead.rows[0].cells].map((cell) => cell.getBoundingClientRect().right))]);
    assert.deepEqual(now, parsed, `${label}: where it stood when parsed`);
    assert.ok(parsed.every((row) => row.every((right, column) => Math.abs(right - parsed[0][column]) <= 1)), `${label}: lined up when parsed`);
    // Other type, as a font that arrives gives: the run measured again lines up by it.
    await tab.addStyleTag({ content: 'table[id] { font-family: monospace; letter-spacing: 0.05em; }' });
    await tab.evaluate(() => document[Symbol.for('kn-table-runs')]());
    aligned(await columns(tab), RUN, `${label}, in other type`);
    for (const [id, table] of Object.entries(await columns(tab))) assert.deepEqual(table.overflowing, [], `${label}, in other type: no cell of ${id} overflows`);
    await tab.close();
  }
});

test('Table components with the same head row, one after another, line up, and so do the core\'s tables with a note, in a fact box too', { timeout: 240000 }, async () => {
  const component = async (group, id, note) => (await render('Table', { caption: `Group ${id}`, note, columns: group.head.map((label) => ({ label })), rows: group.rows })).replace('<table class="kn-table"', `<table class="kn-table" id="${id}"`);
  const noted = (group, id) => `<figure class="konzilo-table-figure">${boxed(group, id)}<figcaption>Prices from the spring list.</figcaption></figure>`;
  const components = `<div class="kn-body-text"><h2>Stools</h2>${await component(GROUPS[0], 'c-0')}<h3>More</h3>${await component(GROUPS[1], 'c-1', 'In stock.')}${await component(GROUPS[2], 'c-2')}</div>`;
  const core = withTableRuns(section(`<aside class="kn-fact-box" data-kn-surface="tint">${noted(GROUPS[3], 'f-0')}<p>And more:</p>${noted(GROUPS[4], 'f-1')}${boxed(GROUPS[5], 'f-2')}</aside>`));
  assert.equal(components.split('data-kn-table-runs').length - 1, 3, 'each Table writes the script');
  for (const [name, browser] of browsers) for (const width of [1440, 390]) {
    const label = `${name} at ${width}px`;
    const before = await columns(await open(browser, components + core, { width, script: false }));
    assert.ok(['c-1', 'c-2'].some((id) => before[id].edges.some(([start], column) => Math.abs(start - before['c-0'].edges[column][0]) > 5)), `${label}: the components differed before`);
    const found = await columns(await open(browser, components + core, { width }));
    aligned(found, ['c-0', 'c-1', 'c-2'], `${label}, components`);
    aligned(found, ['f-0', 'f-1', 'f-2'], `${label}, in a fact box`);
  }
});

// A run last in each part a body may end it in, as the core renders the body, with words after the part; and a run
// before a paragraph in a section's body.
const PIPE = '| A | B |\n| --- | --- |\n| 1 | 2 |';
const ENDINGS = Object.entries({
  'a section\'s body': `Before.\n\n${PIPE}\n\n${PIPE}`,
  'words after a run': `Before.\n\n${PIPE}\n\n${PIPE}\n\nAfter.`,
  'a fact box': `:::aside\n\nBefore.\n\n${PIPE}\n\n${PIPE}\n\n:::\n\nAfter.`,
  'a tab': `:::tabs\n\n### Small\n\nBefore.\n\n${PIPE}\n\n${PIPE}\n\n### Large\n\nWords.\n\n:::\n\nAfter.`,
  'a choice\'s panel': `:::choice\n\n### Yes\n\nBefore.\n\n${PIPE}\n\n${PIPE}\n\n### No\n\nWords.\n\n:::\n\nAfter.`,
  'an answer': `:::accordion{first="open"}\n\n### What does it cost?\n\nBefore.\n\n${PIPE}\n\n${PIPE}\n\n### How long?\n\nWords.\n\n:::\n\nAfter.`,
}).map(([part, markdown]) => {
  let at = 0;
  const html = section(renderMarkdown(markdown).replace(/<details class="kn-choice-item"/, '$& open').replace(/<table>[^]*?<\/table>/g, () => boxed(GROUPS[at], `end-${at++}`)));
  return [part, html, withTableRuns(html)];
});

test('the script after a run\'s last table changes no space round it: a part that ends in the run, and the words after it, stand where they would without it (issue #71)', { timeout: 240000 }, async () => {
  const where = (tab) => tab.evaluate(() => [...document.querySelectorAll('main *:not(script)')].map((element) => {
    const { top, bottom } = element.getBoundingClientRect();
    return `${element.tagName.toLowerCase()}.${element.className} ${top.toFixed(2)} ${bottom.toFixed(2)}`;
  }));
  for (const [part, html, scripted] of ENDINGS) assert.match(scripted, /<\/div><script data-kn-table-runs>/, `${part}: the script after the run`);
  for (const [name, browser] of browsers) for (const width of [1440, 390]) for (const [part, html, scripted] of ENDINGS) {
    // Without script, so that the tables stand alike and only the script's element differs.
    const [without, within] = await Promise.all([html, scripted].map(async (page) => where(await open(browser, page, { width, script: false }))));
    assert.deepEqual(within, without, `${name} at ${width}px, ${part}`);
  }
});

// What a reader copies of a head row: its cells' text, a tab between each, as a table's plain text has it.
const copied = (tab) => tab.evaluate(() => [...document.querySelectorAll('table[id] > thead > tr')].map((row) => {
  const range = document.createRange();
  range.selectNodeContents(row);
  getSelection().removeAllRanges();
  getSelection().addRange(range);
  return getSelection().toString();
}));

test('a head row of a run copies as its cells\' text, a tab between each, as without the script', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) {
    const [now, before] = await Promise.all([true, false].map(async (script) => copied(await open(browser, PAGE, { width: 1440, script }))));
    assert.deepEqual(now, before, name);
    for (const row of now.slice(0, RUN.length)) assert.match(row, /^\s*item\s*\tcode\s*\tdescription\s*\tsize\s*\tprice\s*$/i, `${name}: ${JSON.stringify(row)}`);
  }
});

// Many Tables, each pair a run of its own with a head of its own, as a long page of product groups holds them: every
// box writes the script, and each run lines up by work on that run alone, not on every run before it. So the time
// grows with the number of Tables, and is held to that of a quarter as many: four times the Tables take 5 to 6.3 times
// as long in the three engines, a little more than four since a longer page is laid out a little slower for each
// table, where the script before b36d25f, which measured every earlier run again for each run, took 18 times as long
// in Chromium, 14 in Firefox and 16 in WebKit (measured 2026-12-15, at a load of 5 to 17). The bound stands between
// the two. Twice the Tables parted them less, 2.4 to 2.7 times against 4.8. Both pages write the script in every box
// and are taken in the same browser, turn about, so whatever slows the machine, or every Table alike, slows both and
// leaves the bound as sharp as it was; and each time is the least of a few, since a stall makes a page slower and
// never faster.
const PAIRS = 100;
const SAMPLES = 3;
const MOST_TIMES = 9;
const SCRIPT = /<script data-kn-table-runs>[^]*?<\/script>/g;
const many = async (pairs) => {
  const one = await render('Table', { caption: 'Group', columns: HEAD.map((label) => ({ label })), rows: GROUPS[0].rows });
  const other = await render('Table', { caption: 'Group', columns: HEAD.map((label) => ({ label })), rows: GROUPS[1].rows });
  return Array.from({ length: pairs }, (_, pair) => [one, other].map((table, at) => table.replace('<table class="kn-table"', `<table class="kn-table" id="pair-${pair}-${at}"`).replaceAll('>Item<', `>Item ${pair}<`)).join('<p>Words.</p>')).join('<h2>Next</h2>');
};
const START = 'window.started = performance.now();';
const END = 'window.took = performance.now() - window.started;';

test('two hundred Tables in runs of two line up in a time that grows with their number, each run by itself', { timeout: 240000 }, async () => {
  const pages = await Promise.all([PAIRS / 4, PAIRS].map(async (pairs) => ({ pairs, tables: await many(pairs) })));
  for (const { pairs, tables } of pages) assert.equal(tables.match(SCRIPT)?.length, pairs * 2, 'every Table writes the script');
  for (const [name, browser] of browsers) {
    // A page of the Tables, parsed and lined up, every pair of it, and how long that took.
    const timed = async ({ pairs, tables }) => {
      const tab = await open(browser, `<script>${START}</script><div class="kn-body-text">${tables}</div><script>${END}</script>`, { width: 1440, scripts: [START, END] });
      const took = await tab.evaluate(() => window.took);
      const found = await columns(tab);
      for (let pair = 0; pair < pairs; pair += 1) aligned(found, [`pair-${pair}-0`, `pair-${pair}-1`], `${name}, ${pairs * 2} Tables, pair ${pair}`);
      await tab.close();
      return took;
    };
    const [few, all] = [[], []];
    for (let sample = 0; sample < SAMPLES; sample += 1) {
      few.push(await timed(pages[0]));
      all.push(await timed(pages[1]));
    }
    const [least, took] = [Math.min(...few), Math.min(...all)];
    assert.ok(took < MOST_TIMES * least, `${name}: ${Math.round(took)} ms to parse and line up ${PAIRS * 2} Tables that each write the script, ${(took / least).toFixed(1)} times the ${Math.round(least)} ms of ${PAIRS / 2}; the samples were ${all.map(Math.round).join(', ')} and ${few.map(Math.round).join(', ')} ms`);
  }
});

// A run in a part that is closed while the page is parsed, a question's answer and a tab other than the first: its
// tables lay out nothing then, so they are lined up once the part opens.
const CLOSED = Object.entries({
  answer: `:::accordion\n\n### What does it cost?\n\nWords.\n\n### And the stools?\n\n${PIPE}\n\n${PIPE}\n\n:::`,
  tab: `:::tabs\n\n### Small\n\nWords.\n\n### Large\n\n${PIPE}\n\n${PIPE}\n\n:::`,
}).map(([part, markdown]) => {
  let at = 0;
  return [part, withTableRuns(section(renderMarkdown(markdown).replace(/<table>[^]*?<\/table>/g, () => boxed(GROUPS[at + 3], `closed-${at++}`))))];
});

test('a run in an answer or a tab closed at parse lines up when it opens', { timeout: 240000 }, async () => {
  for (const [name, browser] of browsers) for (const width of [1440, 390]) for (const [part, page] of CLOSED) {
    const label = `${name} at ${width}px, ${part}`;
    const tab = await open(browser, page, { width });
    await tab.evaluate(() => { document.querySelector('details:has(table)').open = true; });
    await tab.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const found = await columns(tab);
    const before = await columns(await open(browser, page.replaceAll(' open>', '>').replace(/<details([^>]*)>(?=(?:(?!<details)[^])*<table)/, '<details$1 open>'), { width, script: false }));
    assert.ok(before['closed-1'].edges.some(([start], column) => Math.abs(start - before['closed-0'].edges[column][0]) > 5), `${label}: the tables differed before`);
    aligned(found, ['closed-0', 'closed-1'], label);
    await tab.close();
  }
});
