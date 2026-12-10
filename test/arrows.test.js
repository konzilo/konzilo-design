// Every arrow the design draws points the way the convention for where it sits says, in each state and in either
// direction of writing, in every engine Playwright has here. The way an arrow points is read from what the browser
// draws: the corner its strokes meet in, or the tip of its icon, turned by its computed transform, scale and rotation.
//
// - A marker before its label is a disclosure triangle: towards the text's end while closed, down while open.
// - A chevron at the end of a row is an accordion's, and a menu button's opens a panel below it: down closed, up open.
// - A select's arrow opens a list below it: down.
// - An arrow that leads on points the way of the writing, and so does a mark between the steps of a trail; the way up
//   a level points back.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';
import { derive, defaultInputs } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { render } from './helpers/render.js';

const BROWSERS = Object.entries({ chromium, firefox, webkit }).filter(([, type]) => existsSync(type.executablePath()));
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const read = (path) => readFileSync(here(path), 'utf8');
const flat = (file) => read(file).replace(/@import "(.+?)";/g, (_, path) => readFileSync(join(dirname(here(file)), path), 'utf8'));
// The core's consent markup, as a built site has it (test/fixtures/konzilo-page.html), with its dialog.
const coreConsent = `${read('fixtures/konzilo-page.html').match(/<div class="konzilo-consent"[\s\S]*?<\/dialog>/)[0]}</div>`;

let sheets, markup;
before(async () => {
  sheets = [coreCss(derive(defaultInputs())), flat('../src/konzilo/body-styles.css'), read('../src/konzilo/konzilo.css'), await componentsCss()].join('\n');
  const options = [{ value: 'a', label: 'One' }, { value: 'b', label: 'Two' }];
  const steps = [{ label: 'Home', href: '/' }, { label: 'Notes', href: '/notes/' }, { label: 'A note' }];
  markup = [
    coreConsent,
    await render('ConsentBanner', {
      categories: [{ id: 'necessary', label: 'Necessary', description: 'What the site needs.', required: true, services: [] }],
      texts: { title: 'A title', description: 'Some words.', acceptAll: 'Accept', rejectAll: 'Reject', settings: 'Settings', settingsTitle: 'Settings', settingsDescription: 'Some words.', save: 'Save', close: 'Close', required: 'Always on' },
    }),
    await render('AccordionItem', { label: 'A question' }, { default: '<p>An answer.</p>' }),
    await render('Header', { identity: { label: 'Example', href: '/', name: 'Example' }, menu: [{ label: 'One', href: '/one', children: [{ label: 'One A', href: '/one/a' }] }], menuButton: { word: 'Menu' } }),
    await render('Field', { name: 'pick', label: 'Pick one', type: 'select', options }),
    await render('Button', { href: '#more', variant: 'arrow' }, { default: 'See every plan' }),
    await render('Card', { variant: 'link', heading: 'Plans', text: 'Where this page leads.', href: '#plans' }),
    '<ul class="kn-cards"><li>A card</li></ul><ul class="kn-actions"><li><a class="kn-action" data-kn-main href="#all">Every card</a></li></ul>',
    await render('Breadcrumbs', { items: steps, separator: 'chevron', id: 'trail-chevron' }),
    await render('Breadcrumbs', { items: steps, separator: 'arrow', id: 'trail-arrow' }),
    await render('Breadcrumbs', { items: steps, narrow: 'parent', id: 'trail-parent' }),
  ].join('');
});

// The way each arrow points, by its selector, as the page draws it now.
const ways = (page) => page.evaluate(() => {
  const name = (x, y) => {
    const angle = Math.atan2(y, x) * 180 / Math.PI;
    const near = (to) => Math.abs(((angle - to + 540) % 360) - 180) < 10;
    return near(0) ? 'right' : near(90) ? 'down' : near(180) ? 'left' : near(-90) ? 'up' : `askew at ${Math.round(angle)}°`;
  };
  // `tip` is where the drawing points before any transform; without it, the corner its strokes meet in.
  const drawn = (element, pseudo, tip) => {
    const style = getComputedStyle(element, pseudo);
    const stroke = (side) => Number.parseFloat(style[`border${side}Width`]) > 0 ? 1 : 0;
    let [x, y] = tip ?? [stroke('Right') - stroke('Left'), stroke('Bottom') - stroke('Top')];
    if (style.transform !== 'none') {
      const [a, b, c, d] = style.transform.slice(style.transform.indexOf('(') + 1).split(',').map(Number);
      [x, y] = [a * x + c * y, b * x + d * y];
    }
    if (style.scale !== 'none') {
      const [sx, sy = sx] = style.scale.split(' ').map(Number);
      [x, y] = [x * sx, y * sy];
    }
    if (style.rotate !== 'none') {
      const turn = Number.parseFloat(style.rotate.match(/(-?[\d.]+)deg$/)[1]) * Math.PI / 180;
      [x, y] = [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
    }
    return name(x, y);
  };
  const glyph = (element, pseudo) => ({ '"›"': 'right', '"‹"': 'left', '"→"': 'right', '"←"': 'left' })[getComputedStyle(element, pseudo).content] ?? getComputedStyle(element, pseudo).content;
  const DOWN = [0, 1], END = [1, 0];
  const one = (selector) => document.querySelector(selector);
  return {
    'core consent services': drawn(one('.konzilo-consent-services > summary'), '::before'),
    'consent category': drawn(one('.kn-consent-chevron'), null, DOWN),
    accordion: drawn(one('.kn-accordion-chevron'), null, DOWN),
    'menu button': drawn(one('.kn-header-chevron'), null, DOWN),
    select: drawn(one('.kn-field-select > .kn-icon'), null, DOWN),
    'arrow button': drawn(one('.kn-button-arrow'), null, END),
    'card that leads on': drawn(one('.kn-card-arrow'), null, END),
    'lone action after a series': drawn(one('.kn-action'), '::after'),
    'chevron between steps': glyph(one('#trail-chevron li:nth-child(2) .kn-breadcrumbs-separator'), '::before'),
    'arrow between steps': glyph(one('#trail-arrow li:nth-child(2) .kn-breadcrumbs-separator'), '::before'),
  };
});

const open = (page) => page.evaluate(() => {
  for (const details of document.querySelectorAll('details')) details.open = true;
  document.querySelector('.kn-megamenu').showModal();
});

for (const [name, type] of BROWSERS) {
  test.describe(name, () => {
    let browser;
    before(async () => { browser = await type.launch(); });
    after(() => browser.close());

    for (const dir of ['ltr', 'rtl']) {
      const end = dir === 'ltr' ? 'right' : 'left', start = dir === 'ltr' ? 'left' : 'right';
      test(`every arrow points the way its convention says, closed and open, ${dir}`, { timeout: 120000 }, async () => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await context.newPage();
        // No arrow is caught halfway through its turn.
        await page.setContent(`<!doctype html><html lang="en" dir="${dir}"><head><meta charset="utf-8"><style>${sheets}</style><style>*, ::before, ::after { transition: none !important; }</style></head><body data-kn-surface="page">${markup}</body></html>`);
        const leading = { 'arrow button': end, 'card that leads on': end, 'lone action after a series': end, 'chevron between steps': end, 'arrow between steps': end, select: 'down' };
        assert.deepEqual(await ways(page), { 'core consent services': end, 'consent category': end, accordion: 'down', 'menu button': 'down', ...leading }, 'closed');
        await open(page);
        assert.deepEqual(await ways(page), { 'core consent services': 'down', 'consent category': 'down', accordion: 'up', 'menu button': 'up', ...leading }, 'open');
        // On a phone a trail may show only the way up a level, which points back.
        await page.setViewportSize({ width: 375, height: 800 });
        const back = await page.$eval('#trail-parent li:nth-last-child(2) a', (link) => getComputedStyle(link, '::before').content);
        assert.equal(back, dir === 'ltr' ? '"←"' : '"→"', `the way up a level points ${start}`);
        await context.close();
      });
    }
  });
}
