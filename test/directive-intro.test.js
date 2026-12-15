// What stands where the label of tabs, of cards that lead on and of a list of logos is written (issue #78;
// docs/spec/directives.md, `tabs`, `type="navigation"` and `type="logos"`): a line of text first is the label, and every
// other block there is drawn as what it is, between the label and the row of tabs, the cards or the logos. The check
// has no reason for any of it, and a table of contents keeps its two.
import test, { after, before as beforeAll } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright-core';
import { renderMarkdown } from './helpers/konzilo-body.js';
import { componentProblems } from '../src/directives/checks.js';
import { derive, defaultInputs } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';

const md = String.raw;
// A body's Markdown drawn as a page draws it, without the line break a body ends with.
const page = (markdown, options = {}) => renderMarkdown(markdown, options).trim();
// The HTML from a component's start to where its row of tabs, its cards or its logos begin.
const before = (html, row) => html.slice(0, html.indexOf(row));
const CARDS = '<ul class="kn-card-grid kn-cards"';
const LOGOS = '<ul class="kn-logos-list"';

test('tabs whose intro is a list draw the list as a list above the row of tabs, with no label and no name taken from one', () => {
  const html = page(md`:::tabs

- A list in the label
- Second

## One

Text one.

:::`);
  assert.equal(html, [
    '<div class="kn-tabs">',
    '<div class="kn-tabs-intro"><ul>\n<li>A list in the label</li>\n<li>Second</li>\n</ul></div>',
    '<details class="kn-tabs-item" name="tabs-1" open><summary class="kn-tabs-tab">One</summary><div class="kn-tabs-panel"><p>Text one.</p></div></details>',
    '</div>',
  ].join(''));
});

// A navigation landmark takes a name (APG, Landmark Regions), and before issue #78 any intro gave these cards theirs.
// With no line of text to take it from, the landmark is named by the page's context's word, in the site's language, as
// a table of contents with no label is by `contents`.
test('cards that lead on whose intro is a quotation draw it as a quotation above the cards, with no label, and are named by the site\'s word', () => {
  const markdown = md`:::cards{type="navigation"}

> A quote in the label

### [A page](/a/)

:::`;
  assert.equal(before(page(markdown), CARDS), '<nav class="kn-cards-nav" aria-label="See also"><div class="kn-cards-intro"><blockquote>\n<p>A quote in the label</p>\n</blockquote></div>');
  assert.match(page(markdown, { words: { seeAlso: 'Se även' } }), /^<nav class="kn-cards-nav" aria-label="Se även"><div class="kn-cards-intro">/);
  // A label names them, and the word stands nowhere.
  assert.doesNotMatch(page(':::cards{type="navigation"}\n\nWhere next\n\n> A quotation\n\n### [A page](/a/)\n\n:::'), /aria-label=/);
});

test('a list of logos whose intro is a heading draws it as a heading of its level above the logos, with no label', () => {
  const html = page(md`:::list{type="logos"}

### Trusted by

- ![A name](/media/a.svg)

:::`);
  assert.equal(before(html, LOGOS), '<div class="kn-logos"><div class="kn-logos-intro"><h3 id="trusted-by">Trusted by</h3></div>');
  assert.match(html, /<ul class="kn-logos-list" role="list"><li>/, 'the list takes no name from a label');
});

// One body for each of the three, its intro written in place of `INTRO`, and where its row begins.
const THREE = {
  tabs: { markdown: ':::tabs\n\nINTRO\n\n## One\n\nText one.\n\n:::', row: '<details class="kn-tabs-item"' },
  cards: { markdown: ':::cards{type="navigation"}\n\nINTRO\n\n### [A page](/a/)\n\n:::', row: CARDS },
  logos: { markdown: ':::list{type="logos"}\n\nINTRO\n\n- ![A name](/media/a.svg)\n\n:::', row: LOGOS },
};
// What each draws before its row for an intro, its label named `<name>-1` where it has one.
const drawn = (name, intro, options) => before(page(THREE[name].markdown.replace('INTRO', intro), options), THREE[name].row);
// Each one's start tag, named by its label or not, and its label.
const START = {
  tabs: (named) => (named ? '<div class="kn-tabs" role="group" aria-labelledby="tabs-1">' : '<div class="kn-tabs">'),
  cards: (named) => (named ? '<nav class="kn-cards-nav" aria-labelledby="navigation-1">' : '<nav class="kn-cards-nav">'),
  logos: () => '<div class="kn-logos">',
};
const LABEL = {
  tabs: (words) => `<div class="kn-tabs-label" id="tabs-1"><p data-kn-type="label">${words}</p></div>`,
  cards: (words) => `<div class="kn-cards-label" id="navigation-1"><p data-kn-type="label">${words}</p></div>`,
  logos: (words) => `<p class="kn-logos-label" id="logos-1" data-kn-type="label">${words}</p>`,
};
const INTRO = { tabs: 'kn-tabs-intro', cards: 'kn-cards-intro', logos: 'kn-logos-intro' };

// A styled list draws the first Markdown list it holds, so a list written before a list of logos is that list, and no
// intro of one holds a list: a quotation stands there in its place.
test('a paragraph and then a list, or a quotation over logos, are the label, naming the component, and the block as what it is under it', () => {
  for (const name of ['tabs', 'cards']) {
    assert.equal(drawn(name, 'Our plans\n\n- First\n- Second'),
      `${START[name](true)}${LABEL[name]('Our plans')}<div class="${INTRO[name]}"><ul>\n<li>First</li>\n<li>Second</li>\n</ul></div>`, name);
  }
  assert.equal(drawn('logos', 'Our plans\n\n> Words.'), `${START.logos()}${LABEL.logos('Our plans')}<div class="kn-logos-intro"><blockquote>\n<p>Words.</p>\n</blockquote></div>`);
  assert.match(page(THREE.logos.markdown.replace('INTRO', 'Our plans\n\n> Words.')), /<ul class="kn-logos-list" role="list" aria-labelledby="logos-1">/, 'the logos are named by the label');
});

test('in each of the three, two paragraphs are the label and a paragraph', () => {
  for (const name of Object.keys(THREE)) {
    assert.equal(drawn(name, 'Our plans\n\nEach has its own *page*.'),
      `${START[name](true)}${LABEL[name]('Our plans')}<div class="${INTRO[name]}"><p>Each has its own <em>page</em>.</p></div>`, name);
  }
});

// An eyebrow right before a card's heading is that card's own (directives.md, `cards`), so one that is a label has a
// block after it.
test('in each of the three, an eyebrow or small print first is the label, with its marks', () => {
  for (const name of Object.keys(THREE)) {
    assert.equal(drawn(name, '::eyebrow[Our **plans**]\n\nMore words.'),
      `${START[name](true)}${LABEL[name]('Our <strong>plans</strong>')}<div class="${INTRO[name]}"><p>More words.</p></div>`, `${name}: an eyebrow`);
    assert.equal(drawn(name, '::small[Our [plans](/plans/)]'), `${START[name](true)}${LABEL[name]('Our <a href="/plans/">plans</a>')}`, `${name}: small print`);
  }
  assert.equal(drawn('tabs', '::eyebrow[Our plans]'), `${START.tabs(true)}${LABEL.tabs('Our plans')}`, 'an eyebrow alone over tabs');
});

// What 0.33.0 drew, to the byte, each literal taken from that release's own rendering.
test('an intro of one paragraph, and no intro, are drawn as in 0.33.0, in each of the three, in the live preview too', () => {
  const arrow = '<svg class="kn-icon kn-card-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" focusable="false"><path d="M5 12h14" />\n  <path d="m12 5 7 7-7 7" /></svg>';
  const tab = '<details class="kn-tabs-item" name="tabs-1" open><summary class="kn-tabs-tab">One</summary><div class="kn-tabs-panel"><p>Text one.</p></div></details></div>';
  const card = `<ul class="kn-card-grid kn-cards" role="list"><li><article class="kn-card" data-kn-variant="link" data-kn-surface="raised"><h3 class="kn-card-heading" data-kn-type="heading-5" id="a-page"><a class="kn-card-link" href="/a/">A page</a></h3><p class="kn-card-text" data-kn-type="small">Its text.</p>${arrow}</article></li></ul></nav>`;
  const logo = '<li><span class="kn-logo kn-one-color" style="--kn-one-color-shape: url(&quot;/media/a.svg&quot;)"><img src="/media/a.svg" alt="A name"></span></li></ul></div>';
  const cases = [
    [':::tabs\n\nOur **plans**\n\n## One\n\nText one.\n\n:::', `<div class="kn-tabs" role="group" aria-labelledby="tabs-1"><div class="kn-tabs-label" id="tabs-1"><p data-kn-type="label">Our <strong>plans</strong></p></div>${tab}`],
    [':::tabs\n\n## One\n\nText one.\n\n:::', `<div class="kn-tabs">${tab}`],
    [':::cards{type="navigation"}\n\nWhere [next](/next/)\n\n### [A page](/a/)\n\nIts text.\n\n:::', `<nav class="kn-cards-nav" aria-labelledby="navigation-1"><div class="kn-cards-label" id="navigation-1"><p data-kn-type="label">Where <a href="/next/">next</a></p></div>${card}`],
    [':::cards{type="navigation"}\n\n### [A page](/a/)\n\nIts text.\n\n:::', `<nav class="kn-cards-nav">${card}`],
    [':::list{type="logos"}\n\nTrusted *by*\n\n- ![A name](/media/a.svg)\n\n:::', `<div class="kn-logos"><p class="kn-logos-label" id="logos-1" data-kn-type="label">Trusted <em>by</em></p><ul class="kn-logos-list" role="list" aria-labelledby="logos-1">${logo}`],
    [':::list{type="logos"}\n\n- ![A name](/media/a.svg)\n\n:::', `<div class="kn-logos"><ul class="kn-logos-list" role="list">${logo}`],
  ];
  for (const [markdown, html] of cases) assert.equal(page(markdown), html, markdown);
  assert.equal(page(cases[0][0], { preview: true }), '<div data-konzilo-block="0" class="kn-tabs" role="group" aria-labelledby="tabs-1"><div class="kn-tabs-label" id="tabs-1"><p data-kn-type="label" data-konzilo-block="0.0">Our <strong>plans</strong></p></div><details class="kn-tabs-item" name="tabs-1" open><summary class="kn-tabs-tab" data-konzilo-block="0.1">One</summary><div class="kn-tabs-panel"><p data-konzilo-block="0.2">Text one.</p></div></details></div>');
  assert.equal(before(page(cases[2][0], { preview: true }), CARDS), '<nav data-konzilo-block="0" class="kn-cards-nav" aria-labelledby="navigation-1"><div class="kn-cards-label" id="navigation-1"><p data-kn-type="label" data-konzilo-block="0.0">Where <a href="/next/">next</a></p></div>');
  assert.equal(before(page(cases[4][0], { preview: true }), LOGOS), '<div data-konzilo-block="0" class="kn-logos"><p class="kn-logos-label" id="logos-1" data-kn-type="label" data-konzilo-block="0.0">Trusted <em>by</em></p>');
});

test('in the live preview each element drawn for a block of the intro keeps the block\'s mark, and none carries two', () => {
  const unmarked = (html) => html.replace(/ data-konzilo-block="[^"]*"/g, '');
  for (const name of Object.keys(THREE)) {
    const intro = name === 'logos' ? 'Our plans\n\n### A heading\n\n> Words.' : 'Our plans\n\nMore words.\n\n- First\n- Second';
    const markdown = THREE[name].markdown.replace('INTRO', intro);
    const preview = page(markdown, { preview: true });
    assert.equal(unmarked(preview), page(markdown), name);
    const inside = before(preview, THREE[name].row);
    const marks = [...inside.matchAll(/<(p|ul|h3|blockquote)\b[^>]*? data-konzilo-block="(0\.\d)"/g)].map((match) => `${match[1]} ${match[2]}`);
    assert.deepEqual(marks, name === 'logos' ? ['p 0.0', 'h3 0.1', 'blockquote 0.2'] : ['p 0.0', 'p 0.1', 'ul 0.2'], name);
    assert.doesNotMatch(preview, /data-konzilo-block="[^"]*"[^>]*data-konzilo-block=/, name);
  }
});

// A block the core draws, a component, a post list, a form and a picture standing alone, is taken through its block's
// slot, as an item's block is: the stand-ins of the core's own rendering, and the picture with its lightbox.
test('a block of the intro that the core draws is taken through its slot, in each of the three', () => {
  for (const name of Object.keys(THREE)) {
    const warnings = [];
    const html = drawn(name, 'Our plans\n\n![A bed](/media/bed.webp)\n\n::form{name="contact"}\n\n::post-list{type="article" presentation="cards"}\n\n::note[A note of the site\'s own]', { warn: (message) => warnings.push(message) });
    assert.deepEqual(warnings, [], name);
    assert.equal(html, [
      `${START[name](true)}${LABEL[name]('Our plans')}<div class="${INTRO[name]}">`,
      '<figure><img src="/media/bed.webp" alt="A bed"></figure><dialog class="konzilo-modal konzilo-lightbox" id="konzilo-modal-1"><ul class="konzilo-lightbox-strip"><li><figure><img loading="lazy" src="/media/bed.webp" alt="A bed"></figure></li></ul></dialog>',
      '<form class="konzilo-form" data-name="contact"></form><div class="test-post-list" data-presentation="cards"></div><p class="test-own" data-component="note">A note of the site\'s own</p></div>',
    ].join(''), name);
  }
  // A picture standing alone first is a picture, and no label.
  assert.match(drawn('tabs', '![A bed](/media/bed.webp)'), /^<div class="kn-tabs"><div class="kn-tabs-intro"><figure><img src="\/media\/bed\.webp" alt="A bed"><\/figure><dialog /);
});

// Only a list of logos can hold a heading where its label is written, since tabs and cards begin an item at each. An
// eyebrow first there is the label, as any line of text first is, and names the list, as it did in 0.33.0; the heading
// after it is drawn as a heading, under the label. An eyebrow further down, right before a heading, is the heading's
// own, in a heading group, as in every part.
test('an eyebrow first over logos is the label also where a heading follows it, which is drawn as a heading under it', () => {
  const NAMED = /<ul class="kn-logos-list" role="list" aria-labelledby="logos-1">/;
  const headed = THREE.logos.markdown.replace('INTRO', '::eyebrow[Our customers]\n\n### Trusted by');
  assert.equal(before(page(headed), LOGOS), `<div class="kn-logos">${LABEL.logos('Our customers')}<div class="kn-logos-intro"><h3 id="trusted-by">Trusted by</h3></div>`);
  assert.match(page(headed), NAMED, 'the logos are named by the eyebrow');
  assert.equal(drawn('logos', '::eyebrow[Our customers]\n\nMore words.\n\n### Trusted by'),
    `<div class="kn-logos">${LABEL.logos('Our customers')}<div class="kn-logos-intro"><p>More words.</p><h3 id="trusted-by">Trusted by</h3></div>`);
  // Small print first is the label over a heading too.
  assert.equal(drawn('logos', '::small[Our customers]\n\n### Trusted by'), `<div class="kn-logos">${LABEL.logos('Our customers')}<div class="kn-logos-intro"><h3 id="trusted-by">Trusted by</h3></div>`);
  // Of two eyebrows before a heading the first is the label and the second the heading's own.
  assert.equal(drawn('logos', '::eyebrow[Our customers]\n\n::eyebrow[Since 2011]\n\n### Trusted by'),
    `<div class="kn-logos">${LABEL.logos('Our customers')}<div class="kn-logos-intro"><hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">Since 2011</p><h3 class="kn-heading-group-heading" id="trusted-by">Trusted by</h3></hgroup></div>`);
  // An eyebrow after the first block, right before a heading, is the heading's own.
  assert.equal(drawn('logos', 'Trusted by\n\n::eyebrow[Our customers]\n\n### Those who plant'),
    `<div class="kn-logos">${LABEL.logos('Trusted by')}<div class="kn-logos-intro"><hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">Our customers</p><h3 class="kn-heading-group-heading" id="those-who-plant">Those who plant</h3></hgroup></div>`);
  // In the live preview the label keeps the eyebrow's mark, and the heading its own.
  assert.equal(before(page(headed, { preview: true }), LOGOS), '<div data-konzilo-block="0" class="kn-logos"><p class="kn-logos-label" id="logos-1" data-kn-type="label" data-konzilo-block="0.0">Our customers</p><div class="kn-logos-intro"><h3 id="trusted-by" data-konzilo-block="0.1">Trusted by</h3></div>');
});

// A block element straight inside a paragraph, or a list item outside a list, is no valid HTML: what 0.33.0 drew for a
// list and for a quotation where the label is written.
test('what is drawn for an intro is valid HTML: no block inside a paragraph and no list item outside a list', () => {
  const intros = ['- A list\n- Second', '> A quotation', '| A | table |\n|---|---|\n| one | two |', '```\ncode\n```', 'Words\n\n- A list', '1. First\n2. Second\n\nWords', '::small[Small print]\n\n> A quotation\n\n- A list'];
  for (const name of Object.keys(THREE)) for (const intro of intros) {
    const html = page(THREE[name].markdown.replace('INTRO', intro));
    assert.doesNotMatch(html, /<p\b[^>]*>(?:(?!<\/p>)[^])*<(?:p|ul|ol|li|blockquote|table|pre|h[1-6]|div)\b/, `${name}: ${intro}`);
    assert.doesNotMatch(html.replace(/<(ul|ol)\b[^]*?<\/\1>/g, ''), /<li\b/, `${name}: ${intro}`);
  }
});

// The core's body model of a block (its src/format/body.js), as the check is handed it.
const words = (value) => [{ type: 'text', value }];
const paragraph = (value) => ({ type: 'paragraph', children: words(value) });
const heading = (level, value, href) => ({ type: 'heading', level, anchor: null, children: href ? [{ type: 'link', href, target: null, rel: null, children: words(value) }] : words(value) });
const listOf = (...items) => ({ type: 'list', ordered: false, items: items.map((value) => ({ checked: null, children: words(value), list: null })) });
const quotation = (value) => ({ type: 'quote', children: [paragraph(value)] });
const picture = (alt) => ({ type: 'image', alt, src: '../media/example.webp', caption: null });
const textRole = (name, value) => ({ type: 'directive', element: name, name, attributes: {}, label: words(value) });
const logosList = () => ({ type: 'list', ordered: false, items: [{ checked: null, children: [{ type: 'image', alt: 'A name', src: '../media/a.svg' }], list: null }] });

test('the check has no reason for what stands where the label of the three is written, and a table of contents keeps its two', () => {
  const intros = [
    [listOf('A list', 'Second')], [quotation('A quotation')], [picture('A bed')], [paragraph('Words'), listOf('A list')], [paragraph('Words'), paragraph('More words')],
    [textRole('eyebrow', 'An eyebrow'), quotation('A quotation')], [textRole('small', 'Small print')], [quotation('A quotation'), paragraph('Words'), picture('A bed')],
  ];
  for (const intro of intros) {
    assert.deepEqual(componentProblems('tabs', {}, [...intro, heading(2, 'One'), paragraph('Text one.')]), []);
    assert.deepEqual(componentProblems('cards', { type: 'navigation' }, [...intro, heading(3, 'A page', '/a/')]), []);
  }
  // A list written before the logos is the list that is drawn, so a list of logos' intro holds none.
  for (const intro of [[heading(3, 'Trusted by')], [quotation('A quotation')], [paragraph('Words'), heading(3, 'Trusted by'), paragraph('More words')], [textRole('eyebrow', 'An eyebrow'), heading(2, 'Trusted by')], [picture('A bed')]]) {
    assert.deepEqual(componentProblems('list', { type: 'logos' }, [...intro, logosList()]), []);
  }
  assert.deepEqual(componentProblems('toc', {}, [listOf('A list'), paragraph('More words'), heading(3, 'One')]), [{ name: 'label-not-paragraph', block: '1' }, { name: 'before-first-heading', block: '2' }]);
  assert.deepEqual(componentProblems('toc', {}, [textRole('small', 'In depth'), heading(3, 'One')]), []);
});

// ---------- The stylesheets, in every engine Playwright has here ----------

const LONG = 'A paragraph under the label, drawn as a paragraph and long enough to run past the reading measure on a wide window, so that where its line ends says which measure it keeps, however wide the component around it stands.';
const LAID_OUT = md`::::::section

:::::tabs

Our plans

${LONG}

- First
- Second

A last paragraph.

## One

Text one.

## Two

Text two.

:::::

:::::cards{type="navigation"}

Where next

${LONG}

> A quotation under the label.

### [A page](/a/)

### [Another](/b/)

:::::

:::::list{type="logos"}

Trusted by

### A heading over the logos

${LONG}

::eyebrow[A line of its own]

> A quotation over the logos.

- ![A name](/media/a.svg)

:::::

::::::`;

const BROWSERS = Object.entries({ chromium, firefox, webkit }).filter(([, type]) => existsSync(type.executablePath()));
const browsers = [];
let styles;
beforeAll(async () => {
  styles = `${coreCss(derive(defaultInputs()))}${await componentsCss()}`;
  for (const [name, type] of BROWSERS) browsers.push([name, await type.launch()]);
}, { timeout: 120000 });
after(() => Promise.all(browsers.map(([, browser]) => browser.close())));

test('the blocks under a label stand between it and the component\'s row, running text at the reading measure, in every engine', { timeout: 240000 }, async () => {
  const body = page(LAID_OUT);
  for (const [name, browser] of browsers) for (const [width, media] of [[1440, 'screen'], [390, 'screen'], [1440, 'print']]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const tab = await context.newPage();
    await tab.emulateMedia({ media });
    await tab.setContent(`<!doctype html><html lang="en" data-kn-mode="light"><head><style>${styles}</style></head><body data-kn-surface="page">${body}</body></html>`);
    const read = await tab.evaluate(() => {
      const box = (element) => element.getBoundingClientRect();
      // A length of the design's as the browser computes it, in the font size of `within`.
      const length = (value, within) => {
        const probe = within.appendChild(Object.assign(document.createElement('i'), { style: `display: block; position: absolute; inline-size: ${value}` }));
        const found = box(probe).width;
        probe.remove();
        return found;
      };
      // The room between each block and the next, and the same blocks one after another in the section's body text.
      const gaps = (element) => [...element.children].slice(1).map((child, at) => box(child).top - box(element.children[at]).bottom);
      const inFlow = (element) => {
        const flow = document.querySelector('.kn-section-body').appendChild(document.createElement('div'));
        for (const child of element.children) flow.append(child.cloneNode(true));
        return flow;
      };
      const part = (root, label, intro, row) => {
        const [component, top, blocks] = [document.querySelector(root), document.querySelector(label), document.querySelector(intro)];
        const rows = [...component.querySelectorAll(row)].map(box);
        return {
          width: box(component).width,
          label: box(top), intro: box(blocks), row: Math.min(...rows.map((one) => one.top)),
          paragraph: box(blocks.querySelector('p')).width,
          children: [...blocks.children].map((child) => box(child)).map((one) => [one.top, one.bottom]),
          gaps: gaps(blocks), flow: gaps(inFlow(blocks)),
          narrow: length('var(--kn-layout-narrow)', component), component: length('var(--kn-space-component-gap)', component), column: length('var(--kn-space-column-gap)', component), em: length('1em', component),
        };
      };
      const logos = document.querySelector('.kn-logos');
      const centre = (element) => (box(element).left + box(element).right) / 2;
      return {
        tabs: part('.kn-tabs', '.kn-tabs-label', '.kn-tabs-intro', '.kn-tabs-tab'),
        cards: part('.kn-cards-nav', '.kn-cards-label', '.kn-cards-intro', '.kn-cards'),
        logos: part('.kn-logos', '.kn-logos-label', '.kn-logos-intro', '.kn-logos-list'),
        middle: { logos: centre(logos), heading: centre(logos.querySelector('h3')), paragraph: centre(logos.querySelector('.kn-logos-intro > p')), quotation: centre(logos.querySelector('blockquote')) },
        align: Object.fromEntries(['h3', '.kn-logos-intro > p', '.kn-logos-intro > p[data-kn-type="label"]', 'blockquote', 'blockquote p'].map((selector) => [selector, getComputedStyle(logos.querySelector(selector)).textAlign])),
      };
    });
    const where = `${name} at ${width} in ${media}`;
    const near = (found, wanted, what) => assert.ok(Math.abs(found - wanted) < 1, `${where}: ${what}: ${found}, not ${wanted}`);
    for (const [component, one] of Object.entries({ tabs: read.tabs, cards: read.cards, logos: read.logos })) {
      assert.ok(one.intro.top >= one.label.bottom - 0.5, `${where}: ${component}: the blocks under the label`);
      assert.ok(one.row >= one.intro.bottom - 0.5, `${where}: ${component}: the row under the blocks`);
      near(one.intro.width, one.width, `${component}: the blocks have the component's whole width`);
      near(one.paragraph, Math.min(one.narrow, one.width), `${component}: a paragraph keeps the reading measure`);
      near(one.children[0][0], one.intro.top, `${component}: the first block at the top`);
      near(one.children.at(-1)[1], one.intro.bottom, `${component}: the last block at the foot`);
      assert.equal(one.gaps.length, one.flow.length, `${where}: ${component}`);
      one.gaps.forEach((gap, at) => near(gap, one.flow[at], `${component}: block ${at + 2} follows the one before it as in body text`));
    }
    // The row of tabs stands as far under the blocks as tabs stand under a paragraph before them, 1.5em, and the blocks
    // as far under the label as the row of tabs would.
    near(read.tabs.row - read.tabs.intro.bottom, 1.5 * read.tabs.em, 'the row of tabs 1.5em under the blocks');
    near(read.tabs.intro.top - read.tabs.label.bottom, 0.5 * read.tabs.em, 'the blocks 0.5em under the tabs\' label');
    // Cards stand a column gap under the blocks, as a series under its intro, and logos the band's own gap.
    near(read.cards.row - read.cards.intro.bottom, read.cards.column, 'the cards a column gap under the blocks');
    near(read.cards.intro.top - read.cards.label.bottom, read.cards.component, 'the blocks a component gap under the cards\' label');
    near(read.logos.row - read.logos.intro.bottom, read.logos.component, 'the logos a component gap under the blocks');
    near(read.logos.intro.top - read.logos.label.bottom, read.logos.component, 'the blocks a component gap under the logos\' label');
    // Over logos each block stands in the middle. A heading and an eyebrow on a line of its own are centred, as the
    // label is, short lines of display text; a paragraph and a quotation are running text, and read from their start
    // edge.
    for (const block of ['heading', 'paragraph', 'quotation']) near(read.middle[block], read.middle.logos, `the ${block} in the middle over the logos`);
    assert.deepEqual(read.align, { h3: 'center', '.kn-logos-intro > p': 'start', '.kn-logos-intro > p[data-kn-type="label"]': 'center', blockquote: 'start', 'blockquote p': 'start' }, where);
    await context.close();
  }
});
