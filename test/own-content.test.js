// A client's own menu, call to action and footer: typed or pasted on the tool's Start page, kept in the design file's
// `project` as what they come to, and shown in place of the samples wherever the tool's preview and the presentation show
// the header and the footer, cell by cell. None of it is design. The content here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox } from 'playwright-core';
import { drawnDesign } from '../src/design-file/index.js';
import { withDefaults } from '../src/generator/defaults.js';
import { validateProject } from '../src/generator/index.js';
import { frameOf } from '../src/samples/frame.js';
import { LINK, linkMarkdown } from '../src/samples/links.js';
import { SAMPLE_FOOTER, SAMPLE_MENU } from '../src/samples/words.js';
import { newDocument } from '../tool/design.js';
import { parseMenu, menuText, parseList, parseText, parseNetworks, parseOwn, ownText, setOwn, ownValue, outlineText, OWN_FOOTER_CELLS } from '../tool/logic.js';
import { startTool } from '../tool/server.js';

const EXAMPLE = 'examples/example.design.json';
const OWN_MENU = [
  { label: 'Lamps', items: [{ label: 'Desk lamps', description: 'For the late hours' }, { label: 'Floor lamps' }] },
  { label: 'Workshop', items: [{ label: 'Repairs', description: 'Old lamps made new', items: [{ label: 'Rewiring' }] }] },
  { label: 'Öppettider' },
];
const OWN_FOOTER = {
  upper: { b1: ['Instagram', 'Mastodon'], a2: 'Lamps for reading & <rest>. [Our hours](/hours/)' },
  lower: { a1: '1 Lantern Row\n999 99 Nowhere', a2: ['Lamp care'] },
};
const OWN_CTA = { label: 'Book a lamp', href: '/visit' };
const design = drawnDesign(newDocument());
const frame = (project) => frameOf(design, project);

test('the menu reads an outline indented by spaces or tabs, with descriptions after a dash, and skips blank lines', () => {
  assert.deepEqual(parseMenu('Lamps\n  Desk lamps - For the late hours\n  Floor lamps\n\n\nWorkshop\n\tRepairs – Old lamps made new\n\t\tRewiring\nÖppettider\r\n'), OWN_MENU);
  // However wide a level is set in, a line set in further is a child, and one set in less goes back up.
  assert.deepEqual(parseMenu('A\n      B\n      C\n   D\nE'), [{ label: 'A', items: [{ label: 'B' }, { label: 'C' }, { label: 'D' }] }, { label: 'E' }]);
  assert.deepEqual(parseMenu('A\n    B\n        C\n  D'), [{ label: 'A', items: [{ label: 'B', items: [{ label: 'C' }] }, { label: 'D' }] }]);
  assert.deepEqual(parseMenu('A — the long dash\nB - \nSpare-parts\n  Ask   us  -  now'), [{ label: 'A', description: 'the long dash' }, { label: 'B -' }, { label: 'Spare-parts', items: [{ label: 'Ask us', description: 'now' }] }]);
  assert.deepEqual(parseMenu(''), []);
  assert.deepEqual(parseMenu('\n  \n\t\n'), []);
});

test('pasted bullets, numbers and drawn trees count as indentation, so an outline or a site map keeps its levels', () => {
  const lamps = [{ label: 'Lamps', items: [{ label: 'Desk lamps' }, { label: 'Floor lamps' }] }, { label: 'Workshop' }];
  // A document's bullets, Word's plain text with its tabs, Markdown, numbers and a terminal's tree.
  for (const outline of [
    '• Lamps\n\to\tDesk lamps\n\to\tFloor lamps\n• Workshop',
    '- Lamps\n  - Desk lamps\n  - Floor lamps\n- Workshop',
    '* Lamps\n    * Desk lamps\n    * Floor lamps\n* Workshop',
    '1. Lamps\n   1.1 Desk lamps\n   1.2 Floor lamps\n2. Workshop',
    '1. Lamps\n   a) Desk lamps\n   b) Floor lamps\n2. Workshop',
    '├── Lamps\n│   ├── Desk lamps\n│   └── Floor lamps\n└── Workshop',
    '|-- Lamps\n|   |-- Desk lamps\n|   `-- Floor lamps\n`-- Workshop',
    // A heading with its items bulleted under it, as one writes it without indenting.
    'Lamps\n- Desk lamps\n- Floor lamps\nWorkshop',
  ]) assert.deepEqual(parseMenu(outline), lamps, outline);
  // A number that is part of the words stays.
  assert.deepEqual(parseMenu('2026 Catalogue\n3D prints'), [{ label: '2026 Catalogue' }, { label: '3D prints' }]);
  // A line of bullets alone is no item.
  assert.deepEqual(parseMenu('Lamps\n  -\n  •\n  Desk lamps'), [{ label: 'Lamps', items: [{ label: 'Desk lamps' }] }]);
});

test('the menu is written back two spaces a level, and reads again as it was', () => {
  const text = menuText(OWN_MENU);
  assert.equal(text, 'Lamps\n  Desk lamps - For the late hours\n  Floor lamps\nWorkshop\n  Repairs - Old lamps made new\n    Rewiring\nÖppettider');
  assert.deepEqual(parseMenu(text), OWN_MENU);
  assert.equal(menuText([]), '');
  assert.equal(outlineText([{ depth: 0, words: 'Lamps' }, { depth: 1, words: 'Desk lamps' }, { depth: 2, words: 'Bulbs' }]), 'Lamps\n  Desk lamps\n    Bulbs');
});

test('links are one a line, text keeps its lines, and networks go by their names or addresses', () => {
  assert.deepEqual(parseList('• Lamp care\n\n- Returns\n  Terms | Privacy · Cookies\n'), ['Lamp care', 'Returns', 'Terms', 'Privacy', 'Cookies']);
  assert.deepEqual(parseList(''), []);
  assert.equal(parseText('  1 Lantern   Row \n\n\t999 99 Nowhere\n'), '1 Lantern Row\n999 99 Nowhere');
  assert.equal(parseText(' \n '), '');
  assert.deepEqual(parseNetworks('linkedin\nTWITTER\nhttps://www.instagram.com/lantern.row\nyoutu.be/abc\nopen.spotify.com/show/1\nm.facebook.com/lantern\nhello@lantern.invalid\nmailto:shop@lantern.invalid\nhttps://lantern.invalid/feed\nE-post\nMastodon\nLinkedIn'),
    ['LinkedIn', 'X', 'Instagram', 'YouTube', 'Spotify', 'Facebook', 'Email', 'RSS', 'Mastodon']);
  for (const [, , kind] of OWN_FOOTER_CELLS) assert.ok(['networks', 'text', 'links'].includes(kind));
  assert.deepEqual(OWN_FOOTER_CELLS.map(([band, cell]) => `${band}.${cell}`), ['upper.b1', 'upper.a2', 'upper.b2', 'lower.a1', 'lower.b1', 'lower.a2', 'lower.b2'], 'the order of the Footer page\'s miniature, without the brand');
  // What a field shows reads again as what the file holds.
  for (const [kind, value] of [['menu', OWN_MENU], ['networks', ['LinkedIn', 'Mastodon']], ['links', ['Lamp care']], ['text', 'One\nTwo']]) assert.deepEqual(parseOwn(kind, ownText(kind, value)), value);
  assert.equal(ownText('text', undefined), '');
  assert.equal(ownText('links', undefined), '');
});

test('what is emptied leaves the project, with any group it leaves empty, so an old file stays as it was', () => {
  const project = { name: 'Lantern Row' };
  setOwn(project, 'footer.lower.a1', '');
  assert.deepEqual(project, { name: 'Lantern Row' }, 'nothing to keep makes no group');
  setOwn(project, 'menu', OWN_MENU);
  setOwn(project, 'footer.lower.a1', 'One');
  setOwn(project, 'footer.upper.b1', ['Instagram']);
  assert.deepEqual(project, { name: 'Lantern Row', menu: OWN_MENU, footer: { lower: { a1: 'One' }, upper: { b1: ['Instagram'] } } });
  assert.equal(ownValue(project, 'footer.upper.b1')[0], 'Instagram');
  assert.equal(ownValue(project, 'footer.upper.a2'), undefined);
  setOwn(project, 'footer.lower.a1', '');
  assert.deepEqual(project.footer, { upper: { b1: ['Instagram'] } });
  setOwn(project, 'footer.upper.b1', []);
  setOwn(project, 'menu', []);
  assert.deepEqual(project, { name: 'Lantern Row' });
});

test('a design keeps the content beside its other sample content, and it is no part of the design', () => {
  const plain = newDocument();
  const drawn = (project) => {
    const { values, settings } = drawnDesign({ ...plain, project });
    return { values, settings };
  };
  assert.deepEqual(drawn({ name: 'Lantern Row', menu: OWN_MENU, footer: OWN_FOOTER, cta: OWN_CTA }), drawn({ name: 'Lantern Row' }));
  const check = (project) => validateProject({ name: 'Lantern Row', ...project });
  check({ menu: OWN_MENU, footer: OWN_FOOTER });
  for (const project of [
    { menu: [{ title: 'Lamps' }] },
    { menu: [{ label: '' }] },
    { menu: [{ label: 'Lamps', href: '#lamps' }] },
    { menu: [{ label: 'Lamps', items: [{ label: 'Desk', url: '/desk' }] }] },
    { menu: 'Lamps' },
    { footer: { upper: { a1: 'The brand comes from the identity' } } },
    { footer: { lower: { a2: 'Lamp care' } } },
    { footer: { lower: { a1: ['1 Lantern Row'] } } },
    { footer: { lower: { b2: [''] } } },
    { footer: { middle: {} } },
  ]) assert.throws(() => check(project), JSON.stringify(project));
  for (const cta of [OWN_CTA, { label: 'Book a lamp' }, { href: '/visit' }, {}]) check({ cta });
  for (const cta of [
    'Book a lamp',
    { label: '' },
    { href: '' },
    { label: 'Book a lamp', url: '/visit' },
    { label: 'Book a lamp', dialog: 'booking' },
    { label: ['Book a lamp'] },
  ]) assert.throws(() => check({ cta }), JSON.stringify(cta));
});

test('the frame shows the design\'s own menu and footer where it has them, and the sample cell by cell where it has not', () => {
  // Without content, the sample, exactly.
  const sample = frame({ name: 'A' });
  assert.equal(sample.menu, SAMPLE_MENU);
  // The design's own, whole: every top item in the bar, and the descriptions.
  const own = frame({ name: 'A', menu: OWN_MENU, footer: OWN_FOOTER });
  assert.deepEqual(own.menu, [
    { title: 'Lamps', url: '#lamps', items: [{ title: 'Desk lamps', url: '#desk-lamps', description: 'For the late hours' }, { title: 'Floor lamps', url: '#floor-lamps' }] },
    { title: 'Workshop', url: '#workshop', items: [{ title: 'Repairs', url: '#repairs', description: 'Old lamps made new', items: [{ title: 'Rewiring', url: '#rewiring' }] }] },
    { title: 'Öppettider', url: '#öppettider' },
  ]);
  assert.equal(own.linkMenu, undefined);
  // Upper B1: a network the core has an icon for is that icon, any other the icon of a link, each named.
  assert.deepEqual([...own.footer.upper.b1.content.matchAll(/aria-label="([^"]+)"/g)].map((match) => match[1]), ['Instagram', 'Mastodon']);
  assert.equal(own.footer.upper.a2.content, '<p class="kz-footer-muted">Lamps for reading &amp; &lt;rest&gt;. <a href="/hours/">Our hours</a></p>');
  // Upper B2 has no links of its own here, so it is the top level of the menu shown, the design's own.
  assert.deepEqual(own.footer.upper.b2.links.map((link) => link.label), ['Lamps', 'Workshop', 'Öppettider']);
  assert.deepEqual(sample.footer.upper.b2.links.map((link) => link.label), SAMPLE_MENU.map((item) => item.title));
  // A text of several lines keeps them, escaped.
  assert.equal(own.footer.lower.a1.content, '<p class="kz-footer-muted">1 Lantern Row<br>999 99 Nowhere</p>');
  assert.deepEqual(own.footer.lower.a2.links, [{ label: 'Lamp care', href: '#lamp-care' }]);
  // The cells it leaves empty keep the sample's.
  assert.deepEqual([own.footer.lower.b1, own.footer.lower.b2], [sample.footer.lower.b1, sample.footer.lower.b2]);
  assert.ok(own.footer.lower.b2.links.every((link) => link.consentOpen));
  // Links of its own for navigation take the menu's place, and an empty list is as none.
  const links = frame({ name: 'A', menu: OWN_MENU, footer: { upper: { b2: ['Shop', 'Visit'] }, lower: { a2: [] } } }).footer;
  assert.deepEqual(links.upper.b2.links.map((link) => link.label), ['Shop', 'Visit']);
  assert.deepEqual(links.lower.a2, sample.footer.lower.a2);
});

test('a text cell\'s words carry a link written [words](address) to an address Konzilo takes, and show all else as typed', () => {
  const shown = (words, band = 'upper', cell = 'a2') => frame({ name: 'A', footer: { [band]: { [cell]: words } } }).footer[band][cell].content;
  const paragraph = (html) => `<p class="kz-footer-muted">${html}</p>`;
  // Each kind of address the tool writes a link to is one the core draws a link to, and what the one refuses the other
  // shows as typed.
  for (const address of ['https://lantern.invalid/a?b=1', 'HTTP://lantern.invalid/', 'mailto:lamps@lantern.invalid', 'tel:+46000000000', '/privacy/', '#hours']) {
    assert.equal(linkMarkdown('Lamps', address), `[Lamps](${address})`);
    assert.equal(shown(`[Lamps](${address})`), paragraph(`<a href="${address}">Lamps</a>`), address);
  }
  for (const address of ['javascript:alert', 'JavaScript:alert', 'data:text/html,hi', '//lantern.invalid/', '\\\\lantern.invalid/', '\\/lantern.invalid/', 'privacy/', '../terms', '?page=2']) {
    assert.equal(linkMarkdown('Lamps', address), null, address);
    assert.equal(shown(`[Lamps](${address})`), paragraph(`[Lamps](${address})`), address);
  }
  // A line break still breaks the line, beside a link or not, and each text cell takes links.
  assert.equal(shown('[One](/one) and [two](#two)\nThree'), paragraph('<a href="/one">One</a> and <a href="#two">two</a><br>Three'));
  for (const [band, cell] of [['upper', 'a2'], ['lower', 'a1'], ['lower', 'b1']]) assert.equal(shown('[x](/y)', band, cell), paragraph('<a href="/y">x</a>'), `${band} ${cell}`);
  // The sample's words for each text cell hold a link, so the field's grey text shows how one is written.
  for (const words of [SAMPLE_FOOTER.upper.a2, SAMPLE_FOOTER.lower.a1, SAMPLE_FOOTER.lower.b1]) assert.match(words, /\[[^\]]+\]\([^)]+\)/);
});

test('a link is written [words](address) by the module that reads it, its words without brackets and its address encoded as UTF-8', () => {
  assert.equal(linkMarkdown(' Read  our\nterms ', ' /terms/ '), '[Read our terms](/terms/)');
  assert.equal(linkMarkdown('mail [us]', 'mailto:x@example.org'), '[mail us](mailto:x@example.org)');
  // A space, a control character or a round bracket would end the address, so each is written as its UTF-8 bytes.
  assert.equal(linkMarkdown('odd', '/a b(c)'), '[odd](/a%20b%28c%29)');
  for (const [href, address] of [['/our terms/', '/our%C2%A0terms/'], ['/a b', '/a%E2%80%A8b'], ['/a　b', '/a%E3%80%80b']]) {
    const written = linkMarkdown('terms', href);
    assert.equal(written, `[terms](${address})`, JSON.stringify(href));
    assert.equal(decodeURIComponent(address), href, 'the address reads back as it was');
  }
  // What makes no link gives null: no words, no address, or one not accepted.
  for (const [words, href] of [['', '/x'], ['x', ''], ['x', 'javascript:alert(1)'], ['x', '//host/'], ['x', '/\\host/'], ['x', '\\\\host'], ['x', '\\/host']]) {
    assert.equal(linkMarkdown(words, href), null, `${words} ${href}`);
  }
  // What it writes, the reader reads back as one link to the same address.
  const written = linkMarkdown('terms', '/our terms/');
  assert.deepEqual([...written.matchAll(LINK)].map((match) => [match[1], match[2]]), [['terms', '/our%C2%A0terms/']]);
});

test('the header\'s call to action is the design\'s own where it has one, its words and its address each', () => {
  const cta = (own) => frame({ name: 'A', cta: own }).cta;
  assert.deepEqual(cta(), { label: 'Contact', href: '#contact' });
  assert.deepEqual(cta(OWN_CTA), { label: 'Book a lamp', href: '/visit' });
  // Words without an address lead to a fragment named for them, as the menu's do; an address alone keeps the sample's words.
  assert.deepEqual(cta({ label: 'Visit the Workshop' }), { label: 'Visit the Workshop', href: '#visit-the-workshop' });
  assert.deepEqual(cta({ href: 'https://lantern.invalid/visit' }), { label: 'Contact', href: 'https://lantern.invalid/visit' });
});

// The preview's frames, the wide end's first: the page at each end, and the large menu held open under it. The tests
// read them from the tool's own page, which reaches into its frames, and not through Playwright's handles on them: the
// Start page sends each panel frame to about:blank and back, and under load Firefox may leave the handle on it where
// nothing evaluated ever returns, though the frame itself is live and right.
const END_NAMES = ['wide', 'narrow'];
const PAGES = ['#preview', '#preview-narrow'];
const MENUS = END_NAMES.map((end) => `#view-${end} [data-panel-frame="menu"]`);
// What each frame shows, for a wait that failed: its address, whether it has a header and the large menu's entries in
// it, which say whether it has taken the design typed yet, and whether the large menu's dialog is there, open and modal.
const framesSaid = async (page, frames) => (await Promise.race([
  page.evaluate((selectors) => selectors.map((selector) => {
    const shown = document.querySelector(selector)?.contentDocument;
    if (!shown) return { error: 'no document' };
    const header = shown.querySelector('.kz-page > .kz-header');
    const dialog = header?.querySelector('dialog[data-konzilo-panel="menu"]');
    const words = (within) => [...(header?.querySelectorAll(within) ?? [])].map((node) => node.textContent.replace(/^\d+ \//, '').trim());
    return {
      address: shown.location.href,
      ready: shown.readyState,
      header: Boolean(header),
      menu: [...words('.kz-megamenu-heading'), ...words('.kz-megamenu-links a')].join(', '),
      dialog: dialog ? { open: dialog.open, modal: dialog.matches(':modal') } : 'none',
    };
  }), frames),
  new Promise((_, reject) => { setTimeout(() => reject(new Error('no answer in 10 s')), 10000).unref(); }),
]).catch((error) => frames.map(() => ({ error: error.message.split('\n')[0] })))).map((state, index) => `${END_NAMES[index]}: ${JSON.stringify(state)}`).join('\n');
// Whether `check` holds in the frame `selector` names, run in that frame's own window, where `document` is its own.
const holds = ([selector, source, arg]) => {
  const shown = document.querySelector(selector)?.contentWindow;
  try {
    return Boolean(shown && shown.Function('arg', `return (${source})(arg);`)(arg));
  } catch {
    return false;
  }
};
// Waits for `check` in each frame, and when one does not come, says which end, after `what`, and what every frame shows.
// A frame takes each design the tool sends in turn, and on a loaded machine falls seconds behind, so the deadline is a
// minute: past it, what was waited for is not coming. The load it is proved under is in test/helpers/settle.js.
const inAll = (page, frames, check, arg, { what, timeout = 60000 } = {}) => Promise.all(frames.map(async (frame, index) => {
  try {
    await page.waitForFunction(holds, [frame, check.toString(), arg], { timeout });
  } catch (error) {
    throw new Error(`${[what, `${END_NAMES[index]} end`].filter(Boolean).join(', ')}: ${error.message.split('\n')[0]}\n${await framesSaid(page, frames)}`, { cause: error });
  }
}));

test('the Start page takes the client\'s own menu and footer, saves them with undo, and the preview follows as they are typed', { timeout: 240000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-own-tool-'));
  const path = join(directory, 'lantern.design.json');
  await copyFile(EXAMPLE, path);
  const tool = await startTool({ designFile: path, port: 0, open: false });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(tool.url);
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    const onDisk = async () => JSON.parse(await readFile(path, 'utf8')).tool;
    const settled = async () => {
      await page.waitForFunction(() => document.getElementById('status').dataset.state === 'saved');
      return onDisk();
    };
    // Opening writes nothing, and each field says the sample shows, with the sample in grey.
    assert.equal(await readFile(path, 'utf8'), await readFile(EXAMPLE, 'utf8'));
    const field = (path) => page.locator(`[data-own="${path}"]`);
    const state = (path) => page.locator(`[data-own-state="${path}"]`);
    assert.equal(await field('menu').inputValue(), '');
    assert.match(await field('menu').getAttribute('placeholder'), /^Products\n {2}Compact series - For where space is short\n/);
    assert.match(await state('menu').textContent(), /sample/i);
    assert.equal(await state('footer.lower.a1').textContent(), 'Sample');
    assert.equal(await field('footer.lower.a1').getAttribute('placeholder'), SAMPLE_FOOTER.lower.a1);
    assert.equal(await field('footer.upper.b2').getAttribute('placeholder'), SAMPLE_MENU.map((item) => item.title).join('\n'));
    assert.equal(await page.locator('[data-own="footer.upper.a1"]').count(), 0, 'the brand has no field');
    // Every field says what it takes.
    for (const own of await page.locator('[data-own]').all()) assert.ok((await page.locator(`#${await own.getAttribute('data-g-tooltip')}`).textContent()).length > 40);

    await inAll(page, MENUS, () => document.querySelector('.kz-page > .kz-header dialog[data-konzilo-panel="menu"]')?.matches(':modal'));

    // The menu, with a tab and pasted bullets, takes effect as it is typed: in the link menu and the large menu.
    await field('menu').click();
    await page.keyboard.type('Lamps\n\t- Desk lamps - For the late hours\n\t- Floor lamps\nWorkshop\n  Repairs');
    await inAll(page, PAGES, () => [...document.querySelectorAll('.kz-page > .kz-header .kz-header-link-menu a')].map((link) => link.textContent).join() === 'Lamps,Workshop');
    await inAll(page, MENUS, () => {
      const columns = [...document.querySelectorAll('.kz-page > .kz-header .kz-megamenu-column')];
      return columns.map((column) => column.querySelector('.kz-megamenu-heading').textContent.replace(/^\d+ \//, '')).join() === 'Lamps,Workshop'
        && columns[0].querySelector('.kz-megamenu-description')?.textContent === 'For the late hours'
        && columns[0].querySelectorAll('li').length === 2 && columns[1].querySelectorAll('li').length === 1
        && !document.querySelector('.kz-page > .kz-header .kz-megamenu-links')
        && document.querySelector('dialog[data-konzilo-panel="menu"]').matches(':modal');
    });
    assert.equal(await page.evaluate(() => document.activeElement.dataset.own), 'menu', 'the large menu opening took no focus');
    // The footer's links for navigation follow the menu where the design has none of its own.
    await inAll(page, PAGES, () => [...document.querySelectorAll('.kz-footer [data-konzilo-band="upper"] [data-konzilo-cell="b2"] a')].map((link) => link.textContent).join() === 'Lamps,Workshop');
    assert.equal(await state('footer.upper.b2').textContent(), 'From the menu');
    assert.equal(await field('footer.upper.b2').getAttribute('placeholder'), 'Lamps\nWorkshop');

    // A footer cell of the client's, of two lines; the others keep the sample.
    await field('footer.lower.a1').click();
    await page.keyboard.type('1 Lantern Row\n999 99 Nowhere');
    await field('footer.upper.b1').click();
    await page.keyboard.type('instagram\nMastodon');
    await page.locator('[data-page="start"] h1').click();
    let saved = await settled();
    assert.deepEqual(saved.project.menu, [{ label: 'Lamps', items: [{ label: 'Desk lamps', description: 'For the late hours' }, { label: 'Floor lamps' }] }, { label: 'Workshop', items: [{ label: 'Repairs' }] }]);
    assert.deepEqual(saved.project.footer, { lower: { a1: '1 Lantern Row\n999 99 Nowhere' }, upper: { b1: ['Instagram', 'Mastodon'] } });
    // The choices are the example's, as the tool writes any design's, with its defaults.
    assert.deepEqual(saved.inputs, withDefaults(JSON.parse(await readFile(EXAMPLE, 'utf8')).tool.inputs));
    await inAll(page, PAGES, () => {
      const cell = (band, name) => document.querySelector(`.kz-footer [data-konzilo-band="${band}"] [data-konzilo-cell="${name}"]`);
      return cell('lower', 'a1')?.innerHTML.includes('1 Lantern Row<br>999 99 Nowhere')
        && cell('lower', 'b1')?.textContent.includes('Registration no.')
        && cell('upper', 'b1')?.querySelector('a[aria-label="Instagram"] svg') && cell('upper', 'b1')?.textContent.includes('Mastodon')
        && cell('upper', 'a2')?.textContent.includes('Clear information');
    });
    // Left, a field shows what it came to: the bullets and the tab gone, a network by its name.
    assert.equal(await field('menu').inputValue(), 'Lamps\n  Desk lamps - For the late hours\n  Floor lamps\nWorkshop\n  Repairs');
    assert.equal(await field('footer.upper.b1').inputValue(), 'Instagram\nMastodon');
    assert.equal(await state('menu').textContent(), 'The client’s own, in the header and the large menu');
    assert.equal(await state('footer.lower.a1').textContent(), 'Client’s');

    // Undo takes each burst back, field and file and preview; redo brings it again.
    await page.locator('#undo').click();
    saved = await settled();
    assert.equal(saved.project.footer.upper, undefined);
    assert.equal(await field('footer.upper.b1').inputValue(), '');
    await page.locator('#undo').click();
    saved = await settled();
    assert.equal(saved.project.footer, undefined);
    await inAll(page, PAGES, () => document.querySelector('.kz-footer [data-konzilo-band="lower"] [data-konzilo-cell="a1"]')?.textContent.includes('Example Street'));
    await page.locator('#undo').click();
    saved = await settled();
    assert.equal(saved.project.menu, undefined);
    assert.equal(await field('menu').inputValue(), '');
    await inAll(page, PAGES, () => [...document.querySelectorAll('.kz-page > .kz-header .kz-header-link-menu a')].map((link) => link.textContent).join() === 'Products,Services,Markets');
    await page.locator('#redo').click();
    saved = await settled();
    assert.equal(saved.project.menu.length, 2);
    assert.match(await field('menu').inputValue(), /^Lamps\n/);

    // An outline pasted from a document or a site comes as a list, and keeps its levels as indentation.
    await field('menu').fill('');
    await field('menu').focus();
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', 'Lamps\nDesk lamps\nWorkshop');
      data.setData('text/html', '<meta charset="utf-8"><ul><li><a href="/lamps">Lamps</a><ul><li><span>Desk lamps</span></li><li>Floor <b>lamps</b></li></ul></li><li>Workshop</li></ul>');
      document.querySelector('[data-own="menu"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    assert.equal(await field('menu').inputValue(), 'Lamps\n  Desk lamps\n  Floor lamps\nWorkshop');
    // A Google Docs list says each item's level, and Word writes its levels in a style, its bullets in a span it ignores.
    for (const html of [
      '<ul><li aria-level="1"><p><span>Lamps</span></p></li><ul><li aria-level="2"><p><span>Desk lamps</span></p></li></ul><li aria-level="1"><p><span>Workshop</span></p></li></ul>',
      '<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">·<span> </span></span>Lamps</p><p class="MsoListParagraph" style="margin-left:1in;mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">o<span> </span></span>Desk lamps</p><p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">·</span>Workshop</p>',
      // A site's large menu, its headings over lists.
      '<div><h2><a>Lamps</a></h2><ul><li><a><span>Desk lamps</span></a></li></ul><h2>Workshop</h2></div>',
    ]) {
      await field('menu').fill('');
      await page.evaluate((markup) => {
        const data = new DataTransfer();
        data.setData('text/html', markup);
        document.querySelector('[data-own="menu"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, html);
      assert.equal(await field('menu').inputValue(), 'Lamps\n  Desk lamps\nWorkshop', html);
    }
    // Plain text, with no list in it, is pasted as the browser pastes it.
    await field('menu').fill('');
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/html', '<p>Just words</p>');
      const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
      document.querySelector('[data-own="menu"]').dispatchEvent(event);
      window.konziloTestPasteTaken = event.defaultPrevented;
    });
    assert.equal(await page.evaluate(() => window.konziloTestPasteTaken), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('a footer text field tells how a link is written, takes a pasted link in that form, and the preview shows it without following it', { timeout: 240000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-own-links-'));
  const path = join(directory, 'lantern.design.json');
  await copyFile(EXAMPLE, path);
  const tool = await startTool({ designFile: path, port: 0, open: false });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(tool.url);
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    const field = (path) => page.locator(`[data-own="${path}"]`);
    const settled = async () => {
      await page.waitForFunction(() => document.getElementById('status').dataset.state === 'saved');
      return JSON.parse(await readFile(path, 'utf8')).tool;
    };
    // Each text cell's tooltip says the syntax, and its grey text, the sample's words, holds a link.
    for (const own of ['footer.upper.a2', 'footer.lower.a1', 'footer.lower.b1']) {
      assert.match(await page.locator(`#${await field(own).getAttribute('data-g-tooltip')}`).textContent(), /\[words\]\(address\)/, own);
      assert.match(await field(own).getAttribute('placeholder'), /\[[^\]]+\]\([^)]+\)/, own);
    }

    // Typed, a link is drawn as one in the preview, and stored as typed.
    await field('footer.upper.a2').click();
    await page.keyboard.type('Read our [privacy policy](/privacy/).');
    await page.locator('[data-page="start"] h1').click();
    assert.equal((await settled()).project.footer.upper.a2, 'Read our [privacy policy](/privacy/).');
    await inAll(page, PAGES, () => {
      const links = [...document.querySelectorAll('.kz-footer [data-konzilo-band="upper"] [data-konzilo-cell="a2"] a')];
      return links.length === 1 && links[0].getAttribute('href') === '/privacy/' && links[0].textContent === 'privacy policy';
    });
    // Clicked, it does not take the preview away from the sample page.
    const clicked = await page.evaluate(() => {
      const shown = document.querySelector('#preview').contentWindow;
      const link = shown.document.querySelector('.kz-footer [data-konzilo-band="upper"] [data-konzilo-cell="a2"] a');
      const event = new shown.MouseEvent('click', { bubbles: true, cancelable: true });
      link.dispatchEvent(event);
      return event.defaultPrevented;
    });
    assert.equal(clicked, true);

    // Pasted HTML: an accepted link comes in the field's own syntax, any other link as its words, all else plain.
    const paste = (own, data) => page.evaluate(([selector, types]) => {
      const transfer = new DataTransfer();
      for (const [type, value] of Object.entries(types)) transfer.setData(type, value);
      const event = new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true });
      document.querySelector(selector).dispatchEvent(event);
      return event.defaultPrevented;
    }, [`[data-own="${own}"]`, data]);
    await field('footer.lower.b1').fill('');
    await field('footer.lower.b1').focus();
    assert.equal(await paste('footer.lower.b1', {
      'text/plain': 'Visit our site. Not this. Bold.',
      'text/html': '<meta charset="utf-8"><p>Visit <b>our</b> <a href="https://example.org/">site</a>. Not <a href="javascript:alert(1)">this</a>, nor <a>that</a>.</p><p><strong>Bold</strong> <a href="/a b(c)">odd</a><br><a href="mailto:x@example.org">mail [us]</a></p>',
    }), true);
    assert.equal(await field('footer.lower.b1').inputValue(), 'Visit our [site](https://example.org/). Not this, nor that.\nBold [odd](/a%20b%28c%29)\n[mail us](mailto:x@example.org)');
    assert.equal((await settled()).project.footer.lower.b1, 'Visit our [site](https://example.org/). Not this, nor that.\nBold [odd](/a%20b%28c%29)\n[mail us](mailto:x@example.org)');
    // A sentence keeps one line where its source wraps, as the browser draws it, and only a <pre> keeps its line breaks;
    // an address that leaves the host by a backslash is no link, and one with a no-break space is written as UTF-8.
    await field('footer.lower.b1').fill('');
    await field('footer.lower.b1').focus();
    assert.equal(await paste('footer.lower.b1', {
      'text/plain': 'Read our privacy policy before you sign up.',
      'text/html': '<p>Read our\n<a href="/privacy/">privacy\n  policy</a> before\r\n\tyou sign up. <a href="/\\evil.example/">Not here</a>, <a href="/our&nbsp;terms/">terms</a>.</p><pre>Line one\nLine two</pre>',
    }), true);
    assert.equal(await field('footer.lower.b1').inputValue(), 'Read our [privacy policy](/privacy/) before you sign up. Not here, [terms](/our%C2%A0terms/).\nLine one\nLine two');
    // HTML with no link to take, and plain text, are pasted as the browser pastes them; a Links cell and the call to
    // action's words take no links.
    assert.equal(await paste('footer.lower.a1', { 'text/plain': 'Plain', 'text/html': '<p>Not <a href="javascript:x">a link</a> <b>here</b></p>' }), false);
    assert.equal(await paste('footer.lower.a1', { 'text/plain': 'Plain [x](/y)' }), false);
    assert.equal(await paste('footer.lower.a2', { 'text/plain': 'Care', 'text/html': '<a href="/care/">Care</a>' }), false);
    assert.equal(await paste('cta.label', { 'text/plain': 'Visit', 'text/html': '<a href="/visit/">Visit</a>' }), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('the Start page takes the client\'s call to action, its words and where it leads, and the preview\'s header shows it as it is typed', { timeout: 240000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-own-cta-'));
  const path = join(directory, 'lantern.design.json');
  await copyFile(EXAMPLE, path);
  const tool = await startTool({ designFile: path, port: 0, open: false });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(tool.url);
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    const settled = async () => {
      await page.waitForFunction(() => document.getElementById('status').dataset.state === 'saved');
      return JSON.parse(await readFile(path, 'utf8')).tool;
    };
    const field = (path) => page.locator(`[data-own="${path}"]`);
    const state = page.locator('[data-own-state="cta"]');
    // Empty, each field shows the sample's in grey, and says the sample shows.
    assert.equal(await field('cta.label').inputValue(), '');
    assert.equal(await field('cta.label').getAttribute('placeholder'), 'Contact');
    assert.equal(await field('cta.href').getAttribute('placeholder'), '#contact');
    assert.match(await state.textContent(), /sample/i);
    for (const own of ['cta.label', 'cta.href']) assert.ok((await page.locator(`#${await field(own).getAttribute('data-g-tooltip')}`).textContent()).length > 40, own);

    // The button in the bar and the one the large menu takes when it gives way, at both ends of the preview.
    const shows = (wanted) => inAll(page, PAGES, ([label, href]) => {
      const buttons = [...document.querySelectorAll('.kz-page > .kz-header .kz-header-cta')];
      return buttons.length === 2 && buttons.some((button) => button.dataset.konziloMoved === 'cta')
        && buttons.every((button) => button.textContent.trim() === label && button.getAttribute('href') === href);
    }, wanted);
    await shows(['Contact', '#contact']);
    await field('cta.label').click();
    await page.keyboard.type('Book  a lamp ');
    await shows(['Book a lamp', '#book-a-lamp']);
    // Without an address of its own the button leads to a fragment named for its words, which the address's grey text says.
    assert.equal(await field('cta.href').getAttribute('placeholder'), '#book-a-lamp');
    await field('cta.href').click();
    await page.keyboard.type(' /visit ');
    await shows(['Book a lamp', '/visit']);
    await page.locator('[data-page="start"] h1').click();
    let saved = await settled();
    assert.deepEqual(saved.project.cta, { label: 'Book a lamp', href: '/visit' });
    // Left, a field shows what it came to.
    assert.equal(await field('cta.label').inputValue(), 'Book a lamp');
    assert.equal(await field('cta.href').inputValue(), '/visit');
    assert.equal(await state.textContent(), 'The client’s own, in the header');
    // The preview does not follow the client's address away from the sample page.
    // A click the preview refuses is cancelled as it is made, so whether it is followed is known at once.
    const followed = await page.evaluate(() => document.getElementById('preview').contentDocument.querySelector('.kz-header-bar .kz-header-cta').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    assert.equal(followed, false, 'the click on the call to action is cancelled');
    assert.equal(await page.evaluate(() => document.getElementById('preview').contentWindow.location.pathname), '/preview.html');

    // A header that shows no call to action says so where its words are written.
    await page.locator('.chapter[data-chapter="frame"]').click();
    await page.locator('.page-link[data-go="header"]').click();
    await page.locator('[data-flag="inputs.header.cta"]').click();
    await page.locator('.chapter[data-chapter="start"]').click();
    await page.waitForFunction(() => /CTA button/.test(document.querySelector('[data-own-state="cta"]').textContent));
    await inAll(page, PAGES, () => !document.querySelector('.kz-page > .kz-header .kz-header-cta'));

    // Undo brings it back, on the page where it was turned off; emptied, the call to action leaves the file, and the
    // sample's shows again.
    await page.locator('#undo').click();
    assert.equal((await settled()).inputs.header.cta, true);
    await page.locator('.chapter[data-chapter="start"]').click();
    assert.equal(await state.textContent(), 'The client’s own, in the header');
    await field('cta.label').fill('');
    await field('cta.href').fill('');
    await page.locator('[data-page="start"] h1').click();
    saved = await settled();
    assert.equal(saved.project.cta, undefined);
    assert.equal(saved.inputs.header.cta, true);
    await shows(['Contact', '#contact']);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
    await rm(directory, { recursive: true, force: true });
  }
});

// Opening the large menu in its frame took the focus from the tool in Firefox, a moment later, and what was typed
// meanwhile was lost; the Start page opens it as it arrives, where a field may already be in use.
test('keys typed on the Start page as the large menu opens under it all arrive, in Firefox too', { timeout: 300000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-own-focus-'));
  const path = join(directory, 'lantern.design.json');
  await copyFile(EXAMPLE, path);
  const tool = await startTool({ designFile: path, port: 0, open: false });
  try {
    for (const engine of [firefox, chromium]) {
      const browser = await engine.launch();
      try {
        const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
        await page.goto(tool.url);
        await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
        for (const round of [1, 2, 3]) {
          await page.locator('.chapter[data-chapter="colour"]').click();
          await page.locator('.chapter[data-chapter="start"]').click();
          const menu = page.locator('[data-own="menu"]');
          await menu.click();
          await page.keyboard.press('ControlOrMeta+a');
          const typed = `Round ${round}\n  Typed at once - as the menu opens\nAnother`;
          await page.keyboard.type(typed);
          // Typing ends once the page has handled every key, so a key lost is lost by now.
          assert.equal(await menu.inputValue(), typed, `${engine.name()}, round ${round}`);
        }
        // A frame takes each design the tool sent as the keys came, in turn, and on a busy machine it falls behind by many
        // seconds. It opens the large menu with the first design it takes, so once it shows the menu typed last, the large
        // menu must be open.
        await inAll(page, MENUS, () => {
          const header = document.querySelector('.kz-page > .kz-header');
          const words = (selector) => [...(header?.querySelectorAll(selector) ?? [])].map((node) => node.textContent.replace(/^\d+ \//, '').trim()).join();
          return words('.kz-megamenu-heading') === 'Round 3' && words('.kz-megamenu-links a') === 'Another'
            && header.querySelector('dialog[data-konzilo-panel="menu"]')?.matches(':modal');
        }, undefined, { what: `${engine.name()}, the menu typed last, with the large menu open`, timeout: 90000 });
      } finally {
        await browser.close();
      }
    }
  } finally {
    await tool.close();
    await rm(directory, { recursive: true, force: true });
  }
});

