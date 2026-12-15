// The header and the footer in HTML and CSS, in Gecko, WebKit and Chromium, with script and without (header.md and
// footer.md, How it is built). A browser that lacks scroll-driven animations or scroll-state queries, or whose style
// queries miss what the first set, gets a polyfill that sets the same flags; with script off it lacks only what the
// polyfill adds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright-core';
import { render } from './helpers/render.js';
import { settle, wheel } from './helpers/settle.js';
import { decodePng } from './helpers/ink.js';
import { derive, defaultInputs } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { FOOTER_CELLS, layoutFooter } from '../src/components/footer.js';
import { footerHtml } from '../src/components/footer-html.js';

// Playwright's Firefox has scroll-driven animations turned off, where a released Firefox has them on (160), and there
// its style queries miss a value such an animation sets (header.md and footer.md, How it is built). So each test runs in
// Firefox with them on too, as a released Firefox runs them.
const firefoxTimelines = { launch: (options = {}) => firefox.launch({ ...options, firefoxUserPrefs: { 'layout.css.scroll-driven-animations.enabled': true } }), executablePath: () => firefox.executablePath() };
const ENGINES = Object.entries({ firefox, 'firefox with scroll timelines': firefoxTimelines, webkit, chromium }).filter(([, type]) => existsSync(type.executablePath()));
// Where the scroll timelines' polyfill stands in: where a browser lacks scroll timelines, and in Firefox, whose style
// queries miss what they set.
const timelinePolyfill = (name, timelines) => !timelines || name.startsWith('firefox');
const ORIGIN = 'http://kn.test';
const logo = (fill) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36"><circle cx="18" cy="18" r="16" fill="${fill}"/></svg>`)}`;
const identity = { label: 'Example', href: '#home', name: 'Example', slogan: 'A made-up slogan', logo: { light: logo('#222222'), dark: logo('#ffffff') } };
const menu = ['Products', 'Services', 'Markets', 'Knowledge'].map((label, i) => ({ label, href: `#m${i}`, linkMenu: i < 3, children: [{ label: `${label} one`, href: `#m${i}a` }] }));
const header = { identity, menu, linkMenu: true, menuButton: { word: 'Menu' }, languages: [{ label: 'English', code: 'en', href: '#en', current: true }, { label: 'Svenska', code: 'sv', href: '#sv' }], search: { action: '#search' }, cta: { label: 'Get in touch', href: '#contact' } };
const footer = { upper: { surface: 'brand', cells: { a1: { text: 'Example' }, b2: { links: [{ label: 'About', href: '#about' }] } } }, lower: { surface: 'inverse', cells: { a1: { text: 'Street 1' }, b2: { links: [{ label: 'Privacy', href: '#privacy' }] } } } };

async function pages() {
  const css = coreCss(derive(defaultInputs())) + await componentsCss();
  const band = async (i, surface) => render('Band', { surface, id: `b${i}` }, { default: `<h2>Band ${i}</h2><p>Some words in band ${i}.</p><p><a href="#b${i}">A link in band ${i}</a></p>` });
  const page = async (headerProps, footerProps = {}, count = 10) => {
    const bands = [];
    for (let i = 0; i < count; i++) bands.push(await band(i, i === 0 ? 'brand' : undefined));
    const body = await render('Page', {}, { header: await render('Header', { ...header, ...headerProps }), default: bands.join(''), footer: await render('Footer', { ...footer, ...footerProps }) });
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Frame</title><style>${css}</style></head><body>${body}</body></html>`;
  };
  return {
    '/flow.html': await page({}),
    '/sticky.html': await page({ attachment: 'sticky' }),
    '/under.html': await page({ attachment: 'sticky', start: 'under' }),
    '/slides.html': await page({ attachment: 'sticky', start: 'under', autohide: true }),
    '/translucent.html': await page({ attachment: 'sticky', start: 'under', autohide: true, translucent: true }),
    '/translucent-below.html': await page({ attachment: 'sticky', translucent: true }),
    '/slides-below.html': await page({ attachment: 'sticky', autohide: true, translucent: true }),
    '/reveal.html': await page({ attachment: 'sticky' }, { attachment: 'reveal' }),
    // An inline logo, whose width is known as it is parsed; an image's is known only once it has loaded.
    '/painted.html': (await page({ identity: { ...identity, logo: { svg: '<svg viewBox="0 0 36 36" width="36" height="36"><circle cx="18" cy="18" r="16" fill="currentColor"/></svg>' } } })).replace('</head>', `<script>window.steps=[];(function look(){var h=document.querySelector('.kn-header');steps.push(h?(h.dataset.knStep||'narrow'):'no header');if(steps.length<120)requestAnimationFrame(look)})();</script></head>`),
    '/long-name.html': await page({ identity: { label: 'A rather long made-up company name', href: '#home', name: 'A rather long made-up company name' } }),
    // The search box's settings: no heading with a magnifier in the field; no heading, no close button and no blur.
    '/search-bare.html': await page({ attachment: 'sticky', start: 'under', search: { action: '#search', heading: false, placeholder: 'icon' } }),
    '/search-plain.html': await page({ attachment: 'sticky', start: 'under', search: { action: '#search', heading: false, close: false, blur: false, placeholder: 'none' } }),
    // The search box with all it may hold: its close button, its heading, its field, its button and its links.
    '/search-links.html': await page({ attachment: 'sticky', search: { action: '#search', links: [{ label: 'Opening hours', href: '#hours' }, { label: 'Contact', href: '#contact' }] } }),
  };
}

async function open(type, files, script = true) {
  const browser = await type.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 700 }, javaScriptEnabled: script });
  const loaded = [];
  await context.route(`${ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/_astro/')) {
      loaded.push(path.slice(8));
      return route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL(`../src/components/${path.slice(8)}`, import.meta.url), 'utf8') });
    }
    return files[path] ? route.fulfill({ contentType: 'text/html', body: files[path] }) : route.fulfill({ status: 404 });
  });
  return { browser, tab: await context.newPage(), loaded };
}
const look = (tab) => tab.evaluate(() => {
  const head = document.querySelector('.kn-header');
  const bar = getComputedStyle(head.querySelector('.kn-header-bar'));
  return { top: Math.round(head.getBoundingClientRect().top), clear: bar.backgroundColor === 'rgba(0, 0, 0, 0)', text: bar.color, line: bar.borderBlockEndColor !== 'rgba(0, 0, 0, 0)' };
});
// A page come to rest once what it loads after its own load, a polyfill, has come too. The network has two minutes to
// fall still, where Playwright gives it 30 seconds, which a browser's first page on a busy machine may not keep: the
// deadline is no part of what a test looks at, and is far beyond what a loaded machine needs, as settle()'s is.
const IDLE_WITHIN = 120000;
const ready = async (tab, { script = true } = {}) => { await tab.waitForLoadState('networkidle', { timeout: IDLE_WITHIN }); await settle(tab, { script }); };

test('a sticky header over the page\'s start is clear at the top, opaque and parted by its line after T, in every engine, loading a polyfill only where one is missing', { timeout: 240000 }, async () => {
  const files = await pages();
  const seen = {};
  for (const [name, type] of ENGINES) {
    const { browser, tab, loaded } = await open(type, files);
    try {
      await tab.goto(`${ORIGIN}/under.html`);
      await ready(tab);
      const top = await look(tab);
      await wheel(tab, 400);
      const down = await look(tab);
      assert.equal(top.clear, true, `${name}: clear at the top`);
      assert.equal(top.line, false, `${name}: no line at the top`);
      assert.equal(down.clear, false, `${name}: opaque past T`);
      assert.equal(down.line, true, `${name}: a line, at shadow strength zero`);
      assert.equal(down.top, 0, `${name}: sticky`);
      seen[name] = { top, down };
      // The polyfill for scroll-driven animations loads where they are missing or style queries miss what they set, and
      // nothing else loads.
      const polyfill = timelinePolyfill(name, await tab.evaluate(() => CSS.supports('animation-timeline: scroll()')));
      assert.deepEqual(loaded.filter((file) => file !== 'header-fit.js'), polyfill ? ['scroll-timeline-polyfill.js'] : [], `${name}: ${loaded}`);
      assert.ok(!loaded.includes('header-fit.js'), `${name}: the giving way's script is inline, not fetched`);
      await tab.goto(`${ORIGIN}/flow.html`);
      await ready(tab);
      assert.deepEqual(loaded.filter((file) => file !== 'header-fit.js'), polyfill ? ['scroll-timeline-polyfill.js'] : [], `${name}: a flow header loads no polyfill`);
    } finally { await browser.close(); }
  }
  const [first, ...rest] = Object.values(seen);
  for (const other of rest) assert.deepEqual(other, first, 'every engine looks the same');
});

test('a header that slides away does so on the way down and comes back on the way up, opaque, in every engine', { timeout: 240000 }, async () => {
  const files = await pages();
  for (const [name, type] of ENGINES) {
    const { browser, tab, loaded } = await open(type, files);
    try {
      await tab.goto(`${ORIGIN}/slides.html`);
      await ready(tab);
      await wheel(tab, 30);
      assert.deepEqual(await look(tab).then(({ top, clear }) => ({ top, clear })), { top: 0, clear: true }, `${name}: clear on its way down, before its own height`);
      await wheel(tab, 400);
      const away = await look(tab);
      assert.ok(away.top < 0 && away.clear, `${name}: away, still clear`);
      await wheel(tab, -40);
      assert.deepEqual(await look(tab).then(({ top, clear }) => ({ top, clear })), { top: 0, clear: false }, `${name}: back, opaque`);
      // An open panel keeps it.
      await tab.click('.kn-header-row [data-kn-trigger="menu"]');
      await tab.mouse.wheel(0, 300);
      await settle(tab);
      assert.equal((await look(tab)).top, 0, `${name}: an open panel keeps it`);
      await tab.keyboard.press('Escape');
      const native = await tab.evaluate(() => [CSS.supports('animation-timeline: scroll()'), CSS.supports('container-type: scroll-state')]);
      assert.deepEqual(loaded.filter((file) => file !== 'header-fit.js').sort(), [timelinePolyfill(name, native[0]) ? ['scroll-timeline-polyfill.js'] : [], native[1] ? [] : ['scroll-state-polyfill.js']].flat().sort(), `${name}: ${loaded}`);
    } finally { await browser.close(); }
  }
});

test('nothing of a header that has slid away shows, its shadow included, and it comes back with its shadow, on a wide window and a phone, in every engine', { timeout: 240000 }, async () => {
  // A fault of 0.5.0, found on a site whose header slides away and casts a shadow: the header moved out of the window by
  // its own height, but its shadow reaches below it, and a grey band a few pixels deep stayed at the window's top.
  const inputs = defaultInputs();
  inputs.shadow.strength = 60;
  const css = coreCss(derive(inputs)) + await componentsCss();
  const bands = [];
  for (let i = 0; i < 10; i++) bands.push(await render('Band', { id: `b${i}` }, { default: `<h2>Band ${i}</h2><p>Some words in band ${i}.</p>` }));
  const files = {};
  for (const [file, start] of [['below', 'below'], ['under', 'under']]) for (const mode of ['light', 'dark']) {
    const body = await render('Page', { shadow: true }, { header: await render('Header', { ...header, attachment: 'sticky', start, autohide: true }), default: bands.join(''), footer: await render('Footer', footer) });
    files[`/${file}-${mode}.html`] = `<!doctype html><html lang="en" data-kn-mode="${mode}"><head><meta charset="utf-8"><title>Away</title><style>${css}</style></head><body>${body}</body></html>`;
  }
  // The window's top rows over the side margin, where the page has nothing but its own colour: the most any pixel there
  // differs from the page's colour further down the same margin.
  const fringe = async (tab) => {
    const { width, pixels, channels } = decodePng(await tab.screenshot({ clip: { x: 0, y: 0, width: 12, height: 300 } }));
    const ground = [...pixels.subarray(299 * width * channels, 299 * width * channels + 3)];
    let most = 0;
    for (let i = 0; i < 24 * width * channels; i += channels) for (let c = 0; c < 3; c++) most = Math.max(most, Math.abs(pixels[i + c] - ground[c]));
    return most;
  };
  for (const [name, type] of ENGINES) for (const width of [1280, 390]) {
    const { browser, tab } = await open(type, files);
    try {
      await tab.setViewportSize({ width, height: 700 });
      const scroll = (by) => wheel(tab, by, { x: width / 2 });
      for (const file of ['below', 'under']) for (const mode of ['light', 'dark']) {
        const what = `${name} at ${width}px, ${file}, ${mode}`;
        await tab.goto(`${ORIGIN}/${file}-${mode}.html`);
        await ready(tab);
        await scroll(900);
        assert.ok((await look(tab)).top < 0, `${what}: away`);
        assert.ok(await fringe(tab) <= 2, `${what}: nothing of it shows at the window's top, ${await fringe(tab)}`);
        await scroll(-40);
        const back = await tab.evaluate(() => getComputedStyle(document.querySelector('.kn-header-bar')).boxShadow);
        assert.equal((await look(tab)).top, 0, `${what}: back`);
        assert.notEqual(back, 'none', `${what}: back with its shadow`);
      }
    } finally { await browser.close(); }
  }
});

test('a sticky header casts its shadow only while something lies under it: none at the top, its shadow once scrolled, none again back at the top, in every engine', { timeout: 240000 }, async () => {
  // A fault of 0.6.0 in a released Firefox, which runs scroll-driven animations but whose style queries miss what they
  // set: a header brought back to the top kept the shadow it had while scrolled, and one that slides away stayed.
  const css = coreCss(derive({ ...defaultInputs(), shadow: { ...defaultInputs().shadow, strength: 50 } })) + await componentsCss();
  const bands = [];
  for (let i = 0; i < 10; i++) bands.push(await render('Band', { id: `b${i}` }, { default: `<h2>Band ${i}</h2><p>Some words in band ${i}.</p>` }));
  const files = {};
  for (const [file, props] of [['sticky', { attachment: 'sticky' }], ['slides', { attachment: 'sticky', autohide: true, translucent: true }]]) {
    const body = await render('Page', {}, { header: await render('Header', { ...header, ...props }), default: bands.join(''), footer: await render('Footer', footer) });
    files[`/${file}.html`] = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Shadow</title><style>${css}</style></head><body>${body}</body></html>`;
  }
  const shadow = (tab) => tab.evaluate(() => getComputedStyle(document.querySelector('.kn-header-bar')).boxShadow !== 'none');
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      for (const file of ['sticky', 'slides']) {
        const what = `${name}, ${file}`;
        await tab.goto(`${ORIGIN}/${file}.html`);
        await ready(tab);
        assert.equal(await shadow(tab), false, `${what}: none at the top`);
        await wheel(tab, 30);
        assert.equal(await shadow(tab), true, `${what}: its shadow once scrolled`);
        await tab.evaluate(() => scrollTo(0, 0));
        await settle(tab);
        assert.equal(await shadow(tab), false, `${what}: none again, back at the top by a jump`);
        await wheel(tab, 30);
        assert.equal(await shadow(tab), true, `${what}: its shadow again`);
        await tab.keyboard.press('Home');
        await tab.waitForFunction(() => scrollY === 0);
        await settle(tab);
        assert.equal(await shadow(tab), false, `${what}: none again, back at the top by the Home key`);
        if (file === 'slides') {
          await wheel(tab, 600);
          assert.ok((await look(tab)).top < 0, `${what}: away on the way down`);
          await wheel(tab, -40);
          assert.deepEqual([(await look(tab)).top, await shadow(tab)], [0, true], `${what}: back on the way up, with its shadow`);
        }
      }
    } finally { await browser.close(); }
  }
});

test('the panels open, close and give focus back by pointer and keyboard, under the bar, with script and without, in every engine', { timeout: 240000 }, async () => {
  const files = await pages();
  for (const [name, type] of ENGINES) {
    for (const script of [true, false]) {
      const { browser, tab } = await open(type, files, script);
      const what = `${name}${script ? '' : ' without script'}`;
      try {
        await tab.goto(`${ORIGIN}/under.html`);
        await ready(tab, { script });
        await wheel(tab, 600, { script });
        const panel = () => tab.evaluate(() => {
          const open = document.querySelector('.kn-header-panel:is([open], :popover-open)');
          const bar = document.querySelector('.kn-header-bar').getBoundingClientRect();
          return open && { name: open.dataset.knPanel, top: Math.round(open.getBoundingClientRect().top), bar: Math.round(bar.bottom), locked: getComputedStyle(document.documentElement).overflow === 'hidden' };
        });
        const trigger = (kind) => `.kn-header-row [data-kn-trigger="${kind}"]`;
        await tab.click(trigger('menu'));
        // Once it has come in: it slides down into place.
        await settle(tab, { script });
        const megamenu = await panel();
        assert.deepEqual(megamenu, { name: 'menu', top: megamenu.bar, bar: megamenu.bar, locked: true }, `${what}: the megamenu hangs under the bar and locks the page`);
        await tab.keyboard.press('Escape');
        assert.equal(await panel(), null, `${what}: Esc closes it`);
        await tab.click(trigger('menu'));
        await tab.mouse.click(300, 30);
        assert.equal(await panel(), null, `${what}: a click outside it, on the bar, closes it`);
        // Without script the bar shows its narrowest step: the search field and the languages stand in the menu.
        if (!script) {
          await tab.click(trigger('menu'));
          assert.equal(await tab.evaluate(() => [...document.querySelectorAll('.kn-megamenu .kn-header-moved > *')].filter((node) => node.getClientRects().length).length), 3, `${what}: the menu holds the moved items`);
          await tab.keyboard.press('Escape');
        }
        if (script) {
        await tab.click(trigger('search'));
        assert.equal((await panel()).name, 'search');
        assert.equal(await tab.evaluate(() => document.activeElement.name), 'q', `${what}: focus moves to the field`);
        await tab.mouse.click(100, 600);
        assert.equal(await panel(), null, `${what}: a click beside the box closes it`);
        await tab.click(trigger('language'));
        await settle(tab, { script });
        const list = await tab.evaluate(() => {
          const globe = document.querySelector('.kn-header-row [data-kn-trigger="language"]').getBoundingClientRect();
          const box = document.querySelector('.kn-header-language-list').getBoundingClientRect();
          return { end: Math.round(box.right - globe.right), below: box.top > globe.bottom };
        });
        assert.deepEqual(list, { end: 0, below: true }, `${what}: the list hangs under the globe, its end on the globe's`);
        await tab.keyboard.press('Escape');
        }
        // By the keyboard: the button opens it, and Esc gives focus back to the button.
        await tab.focus(trigger('menu'));
        await tab.keyboard.press('Enter');
        assert.equal((await panel())?.name, 'menu', `${what}: Enter opens it`);
        await tab.keyboard.press('Escape');
        assert.equal(await tab.evaluate(() => document.activeElement.dataset.knTrigger), 'menu', `${what}: focus is back on the button`);
      } finally { await browser.close(); }
    }
  }
});

test('an open megamenu makes a header over the page\'s start opaque, and it is clear again once the menu closes, in every engine', { timeout: 240000 }, async () => {
  const files = await pages();
  const seen = {};
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      await tab.goto(`${ORIGIN}/under.html`);
      await ready(tab);
      const top = await look(tab);
      await tab.click('.kn-header-row [data-kn-trigger="menu"]');
      await settle(tab);
      const opened = await look(tab);
      await tab.keyboard.press('Escape');
      await settle(tab);
      const closed = await look(tab);
      assert.equal(top.clear, true, `${name}: clear at the top`);
      assert.equal(opened.clear, false, `${name}: opaque while the megamenu is open`);
      assert.notEqual(opened.text, top.text, `${name}: in its own colours, not the first band's`);
      assert.deepEqual(closed, top, `${name}: clear again once it closes`);
      seen[name] = { top, opened, closed };
    } finally { await browser.close(); }
  }
  const [first, ...rest] = Object.values(seen);
  for (const other of rest) assert.deepEqual(other, first, 'every engine looks the same');
});

test('a header at the window\'s edge that slides away keeps its panels under its bar, on a wide window and a phone, in every engine', { timeout: 240000 }, async () => {
  // The owner's header after his review of 2026-11-12: attached to the window's edge, the page below it, sliding away,
  // translucent. Its megamenu and search box open under the bar it came back with, keep it while open, and leave it
  // where it was when they close; then it slides away again on the way down.
  const files = await pages();
  for (const [name, type] of ENGINES) for (const width of [1280, 390]) {
    const { browser, tab } = await open(type, files);
    try {
      await tab.setViewportSize({ width, height: 700 });
      await tab.goto(`${ORIGIN}/slides-below.html`);
      await ready(tab);
      // The pointer within the window, which a phone's is narrower than the others' tests.
      await wheel(tab, 600, { x: width / 2 });
      assert.ok((await look(tab)).top < 0, `${name} at ${width}: away on the way down`);
      await wheel(tab, -40, { x: width / 2 });
      assert.equal((await look(tab)).top, 0, `${name} at ${width}: back on the way up`);
      for (const [trigger, panel] of [['menu', '.kn-megamenu'], ['search', '.kn-header-search-overlay']]) {
        const button = await tab.$(`.kn-header-row [data-kn-trigger="${trigger}"]`);
        if (!(await button.isVisible())) continue;
        const box = await button.boundingBox();
        await tab.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await settle(tab);
        const [bar, opened] = await tab.evaluate((selector) => [document.querySelector('.kn-header-bar').getBoundingClientRect().bottom, document.querySelector(selector).getBoundingClientRect().top], panel);
        assert.ok(Math.abs(bar - opened) <= 1, `${name} at ${width}: the ${trigger} opens under the bar, at ${opened} under ${bar}`);
        await tab.mouse.move(width / 2, 400);
        await tab.mouse.wheel(0, 300);
        await settle(tab);
        assert.equal((await look(tab)).top, 0, `${name} at ${width}: the open ${trigger} keeps the header`);
        await tab.keyboard.press('Escape');
        await settle(tab);
        assert.equal((await look(tab)).top, 0, `${name} at ${width}: and leaves it where it was as it closes`);
      }
      await tab.evaluate(() => document.activeElement?.blur());
      await wheel(tab, 400, { x: width / 2 });
      assert.ok((await look(tab)).top < 0, `${name} at ${width}: away again on the way down`);
    } finally { await browser.close(); }
  }
});

test('a sticky header\'s panels open where the page is, under the bar, and stay under it wherever the page is then scrolled, also when the header had slid away, on a wide window and a phone, in every engine', { timeout: 240000 }, async () => {
  // Issue #27, found in Firefox 160: the megamenu and the search box were placed in the top layer by the sticky bar as
  // their anchor, which Firefox takes at its unscrolled place, the document's top, so the dialog lay there and opening
  // it scrolled the page to the top. Playwright's Firefox 157 places it right as it opens but leaves it behind once the
  // page scrolls, so the page is scrolled under the open panel here; and a header that had slid away misled Chromium's
  // and WebKit's anchor too. A header in the flow scrolls away with its panel under it, as before. The language list
  // keeps its anchor, the globe: a released Firefox keeps it under the globe as the page scrolls (Firefox 161,
  // 2026-11-25), and only Playwright's Firefox 157 leaves it behind under a sticky header, so there it is checked only as
  // it opens. Without motion, so that a panel is in place as soon as it opens, except where the header has slid away: it
  // was on its way back as the panel opened that the anchor misled Chromium and WebKit.
  const files = await pages();
  const PANELS = [['menu', '.kn-megamenu'], ['search', '.kn-header-search-overlay'], ['language', '.kn-header-language-list']];
  const at = (tab, selector) => tab.evaluate((selector) => {
    const box = document.querySelector(selector).getBoundingClientRect();
    const bar = document.querySelector('.kn-header-bar').getBoundingClientRect();
    const globe = document.querySelector('.kn-header-row [data-kn-trigger="language"]').getBoundingClientRect();
    return { y: scrollY, panel: box.top, bar: bar.bottom, globe: [Math.round(box.top - globe.bottom), Math.round(box.right - globe.right)] };
  }, selector);
  const under = (seen) => Math.abs(seen.panel - seen.bar) <= 1;
  const shown = (tab, trigger) => tab.evaluate((trigger) => document.querySelector(`.kn-header-row [data-kn-trigger="${trigger}"]`).getClientRects().length > 0, trigger);
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      for (const width of [1280, 390]) {
        await tab.setViewportSize({ width, height: 700 });
        // Where the page is when the panel opens: 1200px down, or at the top of a header in the flow, or wherever a
        // header that slides away has just gone.
        const cases = [['sticky', 'sticky', 1200], ['over the page\'s start', 'under', 1200], ['sliding away', 'slides-below', 'away'], ['over the page\'s start and sliding away', 'slides', 'away'], ...(width > 400 ? [['in the flow', 'flow', 0]] : [])];
        for (const [variant, file, start] of cases) {
          const away = start === 'away';
          await tab.emulateMedia({ reducedMotion: away ? 'no-preference' : 'reduce' });
          await tab.goto(`${ORIGIN}/${file}.html`);
          await ready(tab);
          for (const [trigger, selector] of PANELS) {
            if (!(await shown(tab, trigger)) || (away && trigger === 'language')) continue;
            const what = `${name} at ${width}px, ${variant}, the ${trigger}`;
            if (away) {
              // Scrolled down by the wheel, so that the header slides away; a panel opened now, as Tab and Enter can open
              // one, brings it back.
              await wheel(tab, 600, { x: width / 2 });
              assert.ok((await look(tab)).top < 0, `${what}: away`);
            } else {
              // A jump down, as a link to a place on the page makes, which would leave a header that slides away in place.
              await tab.evaluate((y) => scrollTo(0, y), start);
              await settle(tab);
            }
            const before = await tab.evaluate(() => scrollY);
            if (away) await tab.evaluate((trigger) => document.querySelector(`.kn-header-row [data-kn-trigger="${trigger}"]`).click(), trigger);
            else {
              const button = await tab.locator(`.kn-header-row [data-kn-trigger="${trigger}"]`).boundingBox();
              await tab.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
            }
            await settle(tab);
            const opened = await at(tab, selector);
            assert.equal(opened.y, before, `${what}: opening it scrolls nothing`);
            if (away) assert.equal((await look(tab)).top, 0, `${what}: the header is back`);
            if (trigger === 'language') assert.deepEqual(opened.globe, [10, 0], `${what}: the list hangs 0.625rem under the globe, its end on the globe's`);
            else assert.ok(under(opened), `${what}: it opens under the bar, at ${opened.panel} under ${opened.bar}`);
            // The page scrolled under the open panel, as a script may scroll it though the root's overflow is hidden.
            await tab.evaluate((y) => { document.documentElement.scrollTop = y; }, start === 0 ? 300 : before - 500);
            await settle(tab);
            const moved = await at(tab, selector);
            assert.notEqual(moved.y, before, `${what}: the page has scrolled`);
            if (trigger !== 'language') assert.ok(under(moved), `${what}: scrolled to ${moved.y}, it stays under the bar, at ${moved.panel} under ${moved.bar}`);
            else if (start === 0 || !name.startsWith('firefox')) assert.deepEqual(moved.globe, opened.globe, `${what}: scrolled to ${moved.y}, the list still hangs under the globe`);
            await tab.keyboard.press('Escape');
            await tab.evaluate(() => document.activeElement?.blur());
          }
        }
      }
    } finally { await browser.close(); }
  }
});

test('a translucent header shows a hint of the page through its bar and its panels, blurred, and stays clear over the page\'s start, in every engine', { timeout: 240000 }, async () => {
  // The owner's hint of the page under the header and the megamenu (2026-11-12). Headless Firefox and WebKit paint no
  // backdrop-filter, so the blur is read from the computed style; the colours are the generator's checked ones.
  const files = await pages();
  const glass = (tab, selector) => tab.$eval(selector, (element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, blur: style.backdropFilter ?? style.webkitBackdropFilter, role: getComputedStyle(element).getPropertyValue('--kn-background-translucent').trim() };
  });
  const alpha = (colour) => Number(colour.match(/[\d.]+/g)[3] ?? 1);
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      await tab.goto(`${ORIGIN}/translucent.html`);
      await ready(tab);
      const top = await glass(tab, '.kn-header-bar');
      assert.deepEqual([top.background, top.blur], ['rgba(0, 0, 0, 0)', 'none'], `${name}: clear over the page's start`);
      await wheel(tab, 300);
      await wheel(tab, -60);
      const past = await glass(tab, '.kn-header-bar');
      assert.ok(alpha(past.background) >= 0.85 && alpha(past.background) < 1, `${name}: a hint of the page through the bar, ${past.background}`);
      assert.match(past.blur, /blur\(16px\)/, `${name}: blurred`);
      await tab.click('.kn-header-row [data-kn-trigger="menu"]');
      await settle(tab);
      const menu = await glass(tab, '.kn-megamenu');
      assert.ok(alpha(menu.background) >= 0.85 && alpha(menu.background) < 1 && /blur\(16px\)/.test(menu.blur), `${name}: and through the megamenu, ${menu.background}`);
      await tab.keyboard.press('Escape');
      // Below the header, opaque at once, and the same in the page's Surface as the role says.
      await tab.goto(`${ORIGIN}/translucent-below.html`);
      await ready(tab);
      const below = await glass(tab, '.kn-header-bar');
      assert.ok(alpha(below.background) < 1 && /blur/.test(below.blur), `${name}: translucent from the start where the page starts below it`);
      await tab.goto(`${ORIGIN}/under.html`);
      await ready(tab);
      await wheel(tab, 300);
      const opaque = await glass(tab, '.kn-header-bar');
      assert.deepEqual([alpha(opaque.background), opaque.blur], [1, 'none'], `${name}: a header that is not translucent stays opaque`);
    } finally { await browser.close(); }
  }
});

test('the search box fades and blurs the whole window behind it, the header bar included, and closes by Esc and by a click outside it with its close button or without, in every engine', { timeout: 240000 }, async () => {
  const files = await pages();
  const trigger = '.kn-header-row [data-kn-trigger="search"]';
  const isOpen = (tab) => tab.evaluate(() => document.querySelector('.kn-header-search-overlay').open);
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      // The backdrop that blurs and the layer that fades lie over the whole window: what is under the bar's middle is
      // the dialog, not the bar. The fading layer is the page's translucent background, fixed to the window, which a
      // click passes (its opacity is held with the megamenu's, below).
      const behind = () => tab.evaluate(() => {
        const dialog = document.querySelector('.kn-header-search-overlay');
        const backdrop = getComputedStyle(dialog, '::backdrop');
        const fade = getComputedStyle(dialog, '::before');
        const bar = document.querySelector('.kn-header-bar').getBoundingClientRect();
        return {
          blur: [backdrop.position, backdrop.top, backdrop.width === `${innerWidth}px`, backdrop.backdropFilter],
          fade: [fade.position, fade.top, fade.left, fade.opacity, fade.pointerEvents],
          colour: fade.backgroundColor.match(/[\d.]+/g).map(Number),
          page: getComputedStyle(document.documentElement).backgroundColor.match(/\d+/g).slice(0, 3).map(Number),
          overBar: document.elementFromPoint(bar.left + bar.width / 2, bar.top + bar.height / 2) === dialog,
        };
      });
      // A point of the bar with nothing on it, over the first band, as the screen shows it.
      const pixel = async () => [...decodePng(await tab.screenshot({ clip: { x: 500, y: 32, width: 1, height: 1 } })).pixels.subarray(0, 3)];
      await tab.goto(`${ORIGIN}/under.html`);
      await ready(tab);
      const band = await pixel();
      await tab.click(trigger);
      await settle(tab);
      const seen = await behind();
      assert.deepEqual(seen.blur, ['fixed', '0px', true, 'blur(16px)'], `${name}: the whole window blurred`);
      assert.deepEqual(seen.fade, ['fixed', '0px', '0px', '1', 'none'], `${name}: the whole window faded`);
      const [alpha] = seen.colour.slice(3);
      assert.ok(alpha < 1, `${name}: by a translucent layer, ${seen.colour}`);
      assert.deepEqual(seen.colour.slice(0, 3), seen.page, `${name}: in the page's colour`);
      assert.equal(seen.overBar, true, `${name}: the bar under it`);
      const faded = await pixel();
      faded.forEach((value, i) => assert.ok(Math.abs(value - (alpha * seen.page[i] + (1 - alpha) * band[i])) <= 4, `${name}: the bar faded to ${faded}, from ${band} towards ${seen.page}`));
      await tab.mouse.click(300, 30);
      assert.equal(await isOpen(tab), false, `${name}: a click on the bar closes it`);

      // No heading: the close button keeps its room above the field, and the field shows a magnifier until typed in.
      await tab.goto(`${ORIGIN}/search-bare.html`);
      await ready(tab);
      await tab.click(trigger);
      await settle(tab);
      const field = () => tab.evaluate(() => {
        const box = document.querySelector('.kn-header-search-overlay');
        const input = box.querySelector('input[name="q"]');
        const icon = box.querySelector('.kn-search-field > .kn-icon');
        const close = box.querySelector('.kn-header-search-close')?.getBoundingClientRect();
        const middle = (rect) => rect.top + rect.height / 2;
        return { room: close ? input.getBoundingClientRect().top - close.bottom : null, word: input.getAttribute('placeholder'), icon: icon && getComputedStyle(icon).display !== 'none', centred: icon ? Math.abs(middle(icon.getBoundingClientRect()) - middle(input.getBoundingClientRect())) < 1 : null };
      });
      const empty = await field();
      assert.ok(empty.room >= 8, `${name}: the field begins ${empty.room}px under the close button`);
      assert.deepEqual([empty.word, empty.icon, empty.centred], [' ', true, true], `${name}: a magnifier in the empty field`);
      await tab.keyboard.type('walks');
      assert.equal((await field()).icon, false, `${name}: the magnifier goes as the visitor types`);
      await tab.keyboard.press('Escape');

      // No close button, no blur: Esc closes it and gives focus back to the magnifier, and so does a click beside it.
      await tab.goto(`${ORIGIN}/search-plain.html`);
      await ready(tab);
      await tab.focus(trigger);
      await tab.keyboard.press('Enter');
      await settle(tab);
      assert.equal(await tab.evaluate(() => !document.querySelector('.kn-header-search-close') && document.activeElement.name), 'q', `${name}: no close button, and focus in the field`);
      assert.deepEqual(await behind().then(({ blur, fade, overBar }) => [blur[3], fade[3], overBar]), ['none', '1', true], `${name}: only faded, the bar too`);
      assert.equal(await tab.evaluate(() => document.querySelector('.kn-header-search-overlay input[name="q"]').hasAttribute('placeholder')), false, `${name}: nothing in the field`);
      await tab.keyboard.press('Escape');
      assert.deepEqual([await isOpen(tab), await tab.evaluate(() => document.activeElement.dataset.knTrigger)], [false, 'search'], `${name}: Esc closes it, focus on the magnifier`);
      await tab.keyboard.press('Enter');
      await settle(tab);
      await tab.mouse.click(100, 600);
      assert.deepEqual([await isOpen(tab), await tab.evaluate(() => document.activeElement.dataset.knTrigger)], [false, 'search'], `${name}: a click beside the box closes it, focus on the magnifier`);
      await tab.keyboard.press('Enter');
      await settle(tab);
      await tab.mouse.click(300, 30);
      assert.equal(await isOpen(tab), false, `${name}: and a click on the bar`);
    } finally { await browser.close(); }
  }
});

test('the search box gives its field the focus with no autofocus, on a page of its own and in a frame from another origin, where no line about a blocked focus comes in the console, and Tab goes through the box in its order, in every engine', { timeout: 240000 }, async () => {
  // Issue #80: Konzilo's live preview draws a page in a frame from another origin than the editor's, where a browser
  // gives no focus by `autofocus`, and Chromium and WebKit say so in the console for each page drawn. So the field is
  // the first thing in the dialog that takes a focus, which a dialog gives it as it opens (header.md, Panels).
  const files = await pages();
  const EDITOR = 'http://editor.test';
  const host = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Preview</title><style>html, body { block-size: 100%; margin: 0; } iframe { display: block; inline-size: 100%; block-size: 100%; border: 0; }</style></head><body><iframe title="The page" src="${ORIGIN}/search-links.html"></iframe></body></html>`;
  const trigger = '.kn-header-row [data-kn-trigger="search"]';
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      await tab.context().route(`${EDITOR}/**`, (route) => route.fulfill({ contentType: 'text/html', body: host }));
      const said = [];
      tab.on('console', (message) => said.push(message.text()));
      for (const where of ['a page of its own', 'a frame from another origin']) {
        const what = `${name}, ${where}`;
        await tab.goto(where === 'a page of its own' ? `${ORIGIN}/search-links.html` : `${EDITOR}/preview.html`);
        const page = where === 'a page of its own' ? tab.mainFrame() : tab.frames().find((frame) => frame.url().startsWith(ORIGIN));
        // A tab's network is idle once its frames' is; the page in the frame comes to rest by itself.
        await ready(tab);
        await settle(page);
        // What has the focus, as a visitor would name it.
        const focused = () => page.evaluate(() => {
          const at = document.activeElement;
          if (at === document.body) return 'nothing';
          if (at.dataset.knTrigger === 'search') return 'the magnifier';
          if (!at.closest('.kn-header-search-box')) return `outside the box: ${at.outerHTML.slice(0, 120)}`;
          if (at.name === 'q') return 'the field';
          if (at.matches('button[type="submit"]')) return 'the search button';
          if (at.matches('.kn-header-search-close')) return 'the close button';
          return at.matches('.kn-header-search-links a') ? at.textContent.trim() : at.outerHTML.slice(0, 120);
        });
        const isOpen = () => page.evaluate(() => document.querySelector('.kn-header-search-overlay').open);
        // Safari goes by Tab to fields alone, and to every control by Option and Tab, until its user asks for more.
        const key = name === 'webkit' ? 'Alt+Tab' : 'Tab';
        const tabs = async (count) => { const reached = []; for (let i = 0; i < count; i++) { await tab.keyboard.press(key); reached.push(await focused()); } return reached; };

        // By the pointer: the field has the focus, and Tab goes on from it through the box, the close button last.
        await page.click(trigger);
        await settle(page);
        assert.deepEqual([await isOpen(), await focused()], [true, 'the field'], `${what}: opened by the magnifier, the field has the focus`);
        assert.deepEqual(await tabs(4), ['the search button', 'Opening hours', 'Contact', 'the close button'], `${what}: Tab from the field`);
        await tab.keyboard.press('Enter');
        assert.equal(await isOpen(), false, `${what}: the close button closes it`);

        // The button behind the box that closes it lies behind it: a click in the box lands on what the box holds.
        await page.click(trigger);
        await settle(page);
        const heading = await page.evaluate(() => { const { left, top, width, height } = document.querySelector('.kn-header-search-box > :is(h1, h2, h3, h4, h5, h6)').getBoundingClientRect(); return { x: left + width / 2, y: top + height / 2 }; });
        await tab.mouse.click(heading.x, heading.y);
        assert.equal(await isOpen(), true, `${what}: a click on the box's heading leaves it open`);
        await tab.keyboard.press('Escape');

        // By the keyboard, from the magnifier, where the focus goes back however the box closes: by its close button,
        // by Esc and by a click beside it. A click gives a button no focus in Safari on a Mac, so there the focus has
        // nowhere to go back to after the pointer opened the box.
        await page.focus(trigger);
        await tab.keyboard.press('Enter');
        await settle(page);
        assert.deepEqual([await isOpen(), await focused()], [true, 'the field'], `${what}: opened by the keyboard, the field has the focus`);
        await tabs(4);
        await tab.keyboard.press('Enter');
        assert.deepEqual([await isOpen(), await focused()], [false, 'the magnifier'], `${what}: the close button closes it, focus on the magnifier`);
        await tab.keyboard.press('Enter');
        await settle(page);
        await tab.keyboard.press('Escape');
        assert.deepEqual([await isOpen(), await focused()], [false, 'the magnifier'], `${what}: Esc closes it, focus on the magnifier`);
        await tab.keyboard.press('Enter');
        await settle(page);
        await tab.mouse.click(100, 600);
        assert.deepEqual([await isOpen(), await focused()], [false, 'the magnifier'], `${what}: a click beside the box closes it, focus on the magnifier`);
        // Tab past the close button reaches nothing of the page outside the box: a browser goes round to the field,
        // leaves the page for its own window or for the page round the frame, or stays, as one with no window does.
        await tab.keyboard.press('Enter');
        await settle(page);
        const [past] = (await tabs(5)).slice(4);
        assert.ok(['the field', 'nothing', 'the close button'].includes(past), `${what}: Tab past the close button reaches ${past}`);
        // Last in the box's order, the close button stands where it stood: 0.75rem inside the box's border at its top end
        // corner, in a language written from the right too.
        const corner = () => page.evaluate(() => {
          const box = document.querySelector('.kn-header-search-box').getBoundingClientRect();
          const close = document.querySelector('.kn-header-search-close').getBoundingClientRect();
          const rtl = getComputedStyle(document.documentElement).direction === 'rtl';
          return [close.top - box.top, rtl ? close.left - box.left : box.right - close.right].map((gap) => Math.round(gap * 100) / 100);
        });
        assert.deepEqual(await corner(), [13, 13], `${what}: the close button at the box's top end corner`);
        await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
        await settle(page);
        assert.deepEqual(await corner(), [13, 13], `${what}: and at its top end corner from the right`);
      }
      assert.deepEqual(said.filter((line) => /focus/i.test(line)), [], `${name}: no line in the console about a focus`);
    } finally { await browser.close(); }
  }
});

test('the search box and a translucent header share one veil: the page Surface\'s translucent background, translucent or not, over the page blurred by one value, in light and dark mode, in every engine', { timeout: 240000 }, async () => {
  // The owner, 2026-11-23 and 2026-11-25 (issue #26): the search box fades and blurs the page as a translucent megamenu
  // does, and takes the translucent background whether or not the header is translucent. Headless Firefox and WebKit
  // paint no backdrop-filter, so the blur is read from the computed style; the colours expected are the generator's.
  const resolved = derive(defaultInputs());
  const css = coreCss(resolved) + await componentsCss();
  const bands = [];
  for (let i = 0; i < 6; i++) bands.push(await render('Band', { id: `b${i}` }, { default: `<h2>Band ${i}</h2><p>Some words in band ${i}.</p>` }));
  const doc = async (mode, props, style = '') => `<!doctype html><html lang="en" data-kn-mode="${mode}"><head><meta charset="utf-8"><title>Veil</title><style>${css}${style}</style></head><body>${await render('Page', {}, { header: await render('Header', { ...header, attachment: 'sticky', ...props }), default: bands.join(''), footer: await render('Footer', footer) })}</body></html>`;
  const files = { '/wider.html': await doc('light', { translucent: true }, '.kn-header { --kn-header-veil-blur: 2rem; }') };
  for (const mode of ['light', 'dark']) {
    files[`/${mode}-translucent.html`] = await doc(mode, { translucent: true });
    files[`/${mode}-opaque.html`] = await doc(mode, { translucent: false });
    // A header and a search box on other Surfaces: the panels and the fade stay on the page's.
    files[`/${mode}-brand.html`] = await doc(mode, { translucent: true, surface: 'brand', search: { action: '#search', surface: 'tint' } });
  }
  const veil = (kind, mode) => {
    const { roles: { background }, translucent } = resolved.surfaces[kind][mode];
    return [...[1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16)), translucent];
  };
  const parts = (colour) => { const [r, g, b, a = 1] = colour.match(/[\d.]+/g).map(Number); return [r, g, b, Math.round(a * 100) / 100]; };
  const read = (tab, selector, pseudo = null) => tab.$eval(selector, (element, pseudo) => {
    const style = getComputedStyle(element, pseudo);
    return { background: style.backgroundColor, opacity: style.opacity, blur: style.backdropFilter ?? style.webkitBackdropFilter };
  }, pseudo);
  const opened = async (tab, trigger, selector, pseudo) => {
    await tab.click(`.kn-header-row [data-kn-trigger="${trigger}"]`);
    await settle(tab);
    const seen = await read(tab, selector, pseudo);
    await tab.keyboard.press('Escape');
    return seen;
  };
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      for (const mode of ['light', 'dark']) {
        const page = veil('page', mode);
        for (const look of ['translucent', 'opaque', 'brand']) {
          const what = `${name}, ${mode} mode, ${look}`;
          await tab.goto(`${ORIGIN}/${mode}-${look}.html`);
          await ready(tab);
          const bar = await read(tab, '.kn-header-bar');
          const fade = await opened(tab, 'search', '.kn-header-search-overlay', '::before');
          assert.deepEqual([parts(fade.background), fade.opacity], [page, '1'], `${what}: the search box fades the page in its translucent background, at full opacity`);
          assert.equal((await opened(tab, 'search', '.kn-header-search-overlay', '::backdrop')).blur, 'blur(16px)', `${what}: over the page blurred by 1rem`);
          const menu = await opened(tab, 'menu', '.kn-megamenu');
          if (look === 'opaque') {
            assert.deepEqual([parts(menu.background), menu.blur], [[...page.slice(0, 3), 1], 'none'], `${what}: the megamenu is opaque`);
            continue;
          }
          assert.deepEqual([parts(menu.background), menu.blur], [page, 'blur(16px)'], `${what}: the megamenu is the same veil`);
          const list = await opened(tab, 'language', '.kn-header-language-list');
          assert.deepEqual([parts(list.background), list.blur], [page, 'blur(16px)'], `${what}: and the language list`);
          assert.deepEqual([parts(bar.background), bar.blur], [veil(look === 'brand' ? 'brand' : 'page', mode), 'blur(16px)'], `${what}: the bar on its own Surface, blurred alike`);
        }
      }
      // One value blurs them all: set once, it changes the search box's blur and the translucent bar's and panels'.
      await tab.goto(`${ORIGIN}/wider.html`);
      await ready(tab);
      const blurs = [(await read(tab, '.kn-header-bar')).blur];
      blurs.push((await opened(tab, 'search', '.kn-header-search-overlay', '::backdrop')).blur);
      blurs.push((await opened(tab, 'menu', '.kn-megamenu')).blur);
      blurs.push((await opened(tab, 'language', '.kn-header-language-list')).blur);
      assert.deepEqual(blurs, Array(4).fill('blur(32px)'), `${name}: one blur for the bar, the search box, the megamenu and the language list`);
    } finally { await browser.close(); }
  }
});

test('a footer at the edge of the screen lies under the page while it fits in the window, and is in the flow when it does not or without script', { timeout: 300000 }, async () => {
  const files = await pages();
  for (const [name, type] of ENGINES) {
    for (const script of [true, false]) {
      const { browser, tab, loaded } = await open(type, files, script);
      const what = `${name}${script ? '' : ' without script'}`;
      try {
        await tab.goto(`${ORIGIN}/reveal.html`);
        await ready(tab, { script });
        if (script) assert.ok(loaded.includes('footer-fit.js'), `${what}: the footer loads its script`);
        const height = await tab.evaluate(() => document.querySelector('.kn-footer').getBoundingClientRect().height);
        // The window a pixel taller than the footer, as tall, and a pixel shorter; the page scrolled so that the footer's
        // place in the flow starts 40px above the window's bottom edge.
        for (const [room, fits] of [[Math.ceil(height) + 1, true], [Math.ceil(height), true], [Math.floor(height) - 1, false]]) {
          await tab.setViewportSize({ width: 1280, height: room });
          await settle(tab, { script });
          const seen = await tab.evaluate(() => {
            const footer = document.querySelector('.kn-footer');
            const main = document.querySelector('.kn-page-main');
            scrollTo(0, main.getBoundingClientRect().bottom + scrollY - innerHeight + 40);
            const box = footer.getBoundingClientRect();
            return { bottom: Math.round(box.bottom), top: Math.round(box.top), place: Math.round(main.getBoundingClientRect().bottom), window: innerHeight, fit: footer.dataset.knFit ?? null };
          });
          if (script && fits) assert.equal(seen.bottom, seen.window, `${what}, a window of ${room}px for ${height}px: the footer lies still at the window's bottom edge`);
          else assert.equal(seen.top, seen.place, `${what}, a window of ${room}px for ${height}px: the footer is in the flow`);
          assert.equal(seen.fit, script ? String(fits) : null, `${what}: data-kn-fit`);
        }
        if (!script) continue;
        await tab.setViewportSize({ width: 1280, height: 700 });
        await tab.evaluate(() => scrollTo(0, 0));
        await tab.focus('#b9 a');
        await tab.keyboard.press(name === 'webkit' ? 'Alt+Tab' : 'Tab');
        const focus = await tab.evaluate(() => {
          const node = document.activeElement;
          const box = node.getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + 2, box.top + 2);
          return { inFooter: !!node.closest('.kn-footer'), seen: node === hit || node.contains(hit), inside: box.top >= 0 && box.bottom <= innerHeight };
        });
        assert.deepEqual(focus, { inFooter: true, seen: true, inside: true }, `${what}: focus in the footer is shown, not under the page`);
      } finally { await browser.close(); }
    }
  }
});

test('the page casts its shadow on the footer in the ink of the band it falls on, so it shows on a dark footer too, in every engine', { timeout: 240000 }, async () => {
  // A shadow on a dark plate is black at three times the opacity (tool.md, point 2); in the page's own ink it hardly
  // showed on the default footer's dark band. Found with a footer at the window's edge under the page's shadow and a
  // header that sticks, slides away and is translucent (the assistant, 2026-11-12).
  const inputs = { ...defaultInputs(), shadow: { ...defaultInputs().shadow, strength: 50, hardness: 20 } };
  const r = derive(inputs);
  const css = coreCss(r) + await componentsCss();
  const page = async (surface) => {
    const bands = [];
    for (let i = 0; i < 6; i++) bands.push(await render('Band', { surface: i % 2 ? 'tint' : undefined, id: `b${i}` }, { default: `<h2>Band ${i}</h2><p>Some words in band ${i}.</p>` }));
    const body = await render('Page', { shadow: true }, { header: await render('Header', { ...header, attachment: 'sticky', autohide: true, translucent: true }), default: bands.join(''), footer: await render('Footer', { ...footer, upper: { ...footer.upper, surface }, attachment: 'reveal' }) });
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Ink</title><style>${css}</style></head><body>${body}</body></html>`;
  };
  const files = { '/brand.html': await page('brand'), '/inverse.html': await page('inverse'), '/raised.html': await page('raised') };
  // Each colour of a shadow, but those of the clear hairline at its head (since 0.6.0).
  const ink = (value) => value.match(/rgba?\([^)]*\)/g).filter((colour) => !/^rgba\([^)]*,\s*0\)$/.test(colour));
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      for (const [file, ground] of [['brand', 'brand'], ['inverse', 'inverse'], ['raised', 'page']]) {
        await tab.goto(`${ORIGIN}/${file}.html`);
        // Where the polyfill says the page covers the footer, once it has run.
        await ready(tab);
        const [cast, band, own] = await tab.evaluate(() => [
          getComputedStyle(document.querySelector('.kn-page-main')).boxShadow,
          getComputedStyle(document.querySelector('.kn-footer-band')).getPropertyValue('--kn-shadow-page'),
          getComputedStyle(document.querySelector('.kn-page')).getPropertyValue('--kn-shadow-page'),
        ]);
        const want = ground === 'page' ? own : band;
        assert.notEqual(cast, 'none', `${name}, ${file}`);
        // Each shadow's colour, as the engine writes it, compared as numbers.
        const numbers = (value) => ink(value).map((colour) => colour.match(/[\d.]+/g).map(Number));
        const probe = await tab.evaluate((value) => { const node = document.body.appendChild(document.createElement('i')); node.style.boxShadow = value; const found = getComputedStyle(node).boxShadow; node.remove(); return found; }, want);
        assert.deepEqual(numbers(cast), numbers(probe), `${name}, a footer on ${file}: the page's shadow in ${ground}'s ink, ${cast}`);
      }
      // On a dark band it is black, on a light one the page's own text colour.
      await tab.goto(`${ORIGIN}/brand.html`);
      await ready(tab);
      assert.match(await tab.evaluate(() => getComputedStyle(document.querySelector('.kn-page-main')).boxShadow), /^rgba\(0, 0, 0, /, name);
    } finally { await browser.close(); }
  }
  // Only a band whose ink differs from the page's needs a rule, and with no shadow there is none.
  assert.match(coreCss(r), /\[data-kn-surface\]:has\(> footer > \[data-kn-surface="brand"\]:first-child\) > main \{\n  --kn-shadow-page: [^}]*rgb\(0 0 0 \//);
  assert.doesNotMatch(coreCss(r), /\[data-kn-surface="(raised|tint)"\]:first-child\) > main/);
  assert.doesNotMatch(coreCss(derive(defaultInputs())), /:has\(> footer/);
});

// A test for each engine, 300 s each: on a loaded machine one engine's run takes minutes.
for (const [name, type] of ENGINES) test(`the page casts its shadow on a footer at the edge of the screen only while it covers part of it, and lies in one plane with it at the end, wide and on a phone, in ${name}`, { timeout: 300000 }, async () => {
  // The owner, 2026-11-12: the footer's reveal mirrors the header. As the header casts its shadow only once the page
  // slides under it, the page casts its shadow on the footer only while it lies over part of it; scrolled to the very
  // end, the whole footer showing, page and footer lie in one plane, with no shadow, and scrolling back brings it back.
  // What stands for the shadow, the page's edge line, does the same. A footer that does not fit is as before.
  const css = async (strength) => coreCss(derive({ ...defaultInputs(), shadow: { ...defaultInputs().shadow, strength, hardness: 20 } })) + await componentsCss();
  const [shadows, none] = [await css(50), await css(0)];
  const doc = async (styles, { count = 8, last = 'tint', page = { shadow: true }, mode = 'light', head = { attachment: 'sticky', autohide: true } } = {}) => {
    const bands = [];
    for (let i = 0; i < count; i++) bands.push(await render('Band', { surface: i === count - 1 ? last : undefined, id: `b${i}` }, { default: `<h2>Band ${i}</h2><p>Some words in band ${i}.</p>` }));
    const body = await render('Page', page, { header: await render('Header', { ...header, ...head }), default: bands.join(''), footer: await render('Footer', { ...footer, attachment: 'reveal' }) });
    return `<!doctype html><html lang="en" data-kn-mode="${mode}"><head><meta charset="utf-8"><title>Edge</title><style>${styles}</style></head><body>${body}</body></html>`;
  };
  const files = {
    '/shadow.html': await doc(shadows),
    '/dark.html': await doc(shadows, { mode: 'dark' }),
    '/line.html': await doc(none, { page: { edgeLine: true } }),
    // The page's last band of the footer's first band's colour, and no shadow or line chosen: the edge needs one.
    '/same.html': await doc(shadows, { last: 'brand', page: {} }),
    '/short.html': await doc(shadows, { count: 1 }),
    // A header in the flow, so that nothing but the footer could load a script.
    '/alone.html': await doc(shadows, { head: {} }),
  };
  // What the page's main draws at its foot: a shadow that shows, and a hairline, a shadow of 1px offset with no blur.
  const edge = (tab) => tab.evaluate(() => {
    const main = getComputedStyle(document.querySelector('.kn-page-main'));
    const parts = main.boxShadow === 'none' ? [] : main.boxShadow.split(/,(?![^(]*\))/).map((part) => part.trim()).filter((part) => !/rgba\([^)]*,\s*0\)/.test(part));
    const line = parts.filter((part) => /\b0px 1px 0px 0px$/.test(part.replace(/^rgba?\([^)]*\)\s*/, '')));
    return { shadow: parts.length > line.length, line: line.length > 0 || main.borderBlockEndStyle === 'solid', fit: document.querySelector('.kn-footer').dataset.knFit, transition: [main.transitionProperty, main.transitionDuration, main.transitionTimingFunction] };
  });
  for (const width of [1280, 390]) {
    const { browser, tab, loaded } = await open(type, files);
    try {
      await tab.setViewportSize({ width, height: 800 });
      const to = async (left) => {
        const [target, height] = await tab.evaluate((short) => [document.documentElement.scrollHeight - innerHeight - short, innerHeight], left);
        for (let step = 0; step < 40; step++) {
          const gap = target - await tab.evaluate(() => scrollY);
          if (Math.abs(gap) < 1) break;
          // The pointer within the window, however low it is.
          await wheel(tab, Math.sign(gap) * Math.min(400, Math.abs(gap)), { x: width / 2, y: Math.min(400, height / 2) });
        }
        return edge(tab);
      };
      for (const [file, covered, end] of [['shadow', { shadow: true, line: false }, { shadow: false, line: false }], ['dark', { shadow: true, line: true }, { shadow: false, line: false }], ['line', { shadow: false, line: true }, { shadow: false, line: false }], ['same', { shadow: true, line: false }, { shadow: false, line: true }], ['alone', { shadow: true, line: false }, { shadow: false, line: false }]]) {
        const what = `${name} at ${width}px, ${file}`;
        const before = loaded.length;
        await tab.goto(`${ORIGIN}/${file}.html`);
        await ready(tab);
        // Under a header in the flow the footer needs no script for it where the browser has scroll timelines, Firefox's
        // included: the page's edge follows the scrolling by CSS alone.
        if (file === 'alone') {
          const timelines = await tab.evaluate(() => CSS.supports('animation-timeline: scroll()'));
          assert.deepEqual(loaded.slice(before).filter((script) => script.startsWith('scroll-')), timelines ? [] : ['scroll-timeline-polyfill.js'], `${what}: ${loaded.slice(before)}`);
        }
        const ending = await to(120);
        assert.equal(ending.fit, 'true', `${what}: the footer fits`);
        assert.deepEqual({ shadow: ending.shadow, line: ending.line }, covered, `${what}: a little short of the end, the page over the footer, ${JSON.stringify(ending)}`);
        const atEnd = await to(0);
        assert.deepEqual({ shadow: atEnd.shadow, line: atEnd.line }, end, `${what}: at the very end, one plane, ${JSON.stringify(atEnd)} ${await tab.evaluate(() => getComputedStyle(document.querySelector(".kn-page-main")).boxShadow)}`);
        assert.deepEqual({ shadow: (await to(60)).shadow, line: (await edge(tab)).line }, covered, `${what}: back up, over the footer again`);
        // The change is at once, as the header's shadow comes and goes: no transition fades it.
        const [property, duration] = ending.transition;
        assert.ok(!/\b(box-shadow|all)\b/.test(property) || /^0s(, 0s)*$/.test(duration), `${what}: at once, ${ending.transition}`);
      }
      // A page with no room to scroll is at its end: the whole footer shows, and no shadow.
      await tab.goto(`${ORIGIN}/short.html`);
      await ready(tab);
      assert.deepEqual(await edge(tab).then(({ shadow, line }) => ({ shadow, line })), { shadow: false, line: false }, `${name} at ${width}px: a short page`);
      // A footer taller than the window follows the page, as before: the page's shadow at its edge whatever the scroll.
      await tab.setViewportSize({ width, height: 200 });
      await tab.goto(`${ORIGIN}/shadow.html`);
      await ready(tab);
      const flow = await to(0);
      assert.deepEqual([flow.fit, flow.shadow], ['false', true], `${name} at ${width}px: a footer that does not fit`);
    } finally { await browser.close(); }
  }
});

test('on a phone the upper band stacks column by column and the lower band row by row, in document order, and the wide footer lies as before, in every engine', { timeout: 240000 }, async () => {
  // Every combination of cells under both fills, each written twice: as the footer writes it now, and with its cells
  // in the old order, column by column. Wide, the two must lie alike to the pixel; narrow, the lower band stacks row by
  // row (the owner, 2026-11-11).
  const words = { a1: '12 Example Street, 123 45 Sampleton', b1: 'Registration no. 000000-0000. Registered office: Sampleton, a little longer.', a2: 'Cookie policy and privacy policy', b2: 'Change privacy settings, revoke consents' };
  const combos = [];
  for (let bits = 1; bits < 16; bits++) for (const fill of ['column', 'row']) combos.push({ names: FOOTER_CELLS.filter((_, i) => bits & (1 << i)), fill });
  const footers = combos.map(({ names, fill }, i) => {
    const band = (upper) => ({ surface: upper ? 'brand' : 'inverse', cells: Object.fromEntries(names.map((name) => [name, { text: `${upper ? 'Upper' : 'Lower'} ${name}: ${words[name]}` }])) });
    const props = { upper: band(true), lower: band(false), fill, horizontalRules: true, verticalRule: true };
    const now = layoutFooter(props);
    const before = structuredClone(now);
    for (const each of before.bands) each.cells.sort((one, other) => FOOTER_CELLS.indexOf(one.name) - FOOTER_CELLS.indexOf(other.name));
    return `<section data-combo="${i}"><div data-written="now">${footerHtml(now)}</div><div data-written="before">${footerHtml(before)}</div></section>`;
  });
  const css = coreCss(derive(defaultInputs())) + await componentsCss();
  const files = { '/stacking.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Stacking</title><style>${css}</style></head><body>${footers.join('')}</body></html>` };
  const read = (tab) => tab.evaluate(() => [...document.querySelectorAll('section[data-combo]')].map((section) => Object.fromEntries(['now', 'before'].map((written) => {
    const footer = section.querySelector(`[data-written="${written}"] .kn-footer`);
    const top = footer.getBoundingClientRect().top;
    return [written, [...footer.querySelectorAll('.kn-footer-band')].map((band) => ({
      band: band.dataset.knBand,
      written: [...band.querySelectorAll('.kn-footer-cell')].map((cell) => cell.dataset.knCell),
      seen: [...band.querySelectorAll('.kn-footer-cell')].sort((one, other) => one.getBoundingClientRect().top - other.getBoundingClientRect().top).map((cell) => cell.dataset.knCell),
      boxes: Object.fromEntries([...band.querySelectorAll('.kn-footer-cell, .kn-footer-rule, .kn-footer-vertical-rule')].map((node, j) => {
        const box = node.getBoundingClientRect();
        return [node.dataset.knCell ?? `line-${j}`, [box.left, box.top - top, box.width, box.height].map((value) => Math.round(value * 100) / 100)];
      })),
    }))];
  }))));
  const seen = {};
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      await tab.goto(`${ORIGIN}/stacking.html`);
      for (const width of [1280, 820]) {
        await tab.setViewportSize({ width, height: 800 });
        await settle(tab);
        (await read(tab)).forEach(({ now, before }, i) => {
          const what = `${name} at ${width}px, [${combos[i].names.join(' ')}] ${combos[i].fill}`;
          assert.deepEqual(now.map((band) => Object.entries(band.boxes).filter(([key]) => !key.startsWith('line')).sort()), before.map((band) => Object.entries(band.boxes).filter(([key]) => !key.startsWith('line')).sort()), `${what}: each cell where it was`);
          assert.deepEqual(now.map((band) => Object.entries(band.boxes).filter(([key]) => key.startsWith('line')).map(([, box]) => box).sort()), before.map((band) => Object.entries(band.boxes).filter(([key]) => key.startsWith('line')).map(([, box]) => box).sort()), `${what}: each line where it was`);
        });
      }
      await tab.setViewportSize({ width: 390, height: 800 });
      await settle(tab);
      (await read(tab)).forEach(({ now }, i) => {
        const { names, fill } = combos[i];
        const what = `${name} at 390px, [${names.join(' ')}] ${fill}`;
        const [upper, lower] = now;
        assert.deepEqual(upper.seen, ['a1', 'a2', 'b1', 'b2'].filter((cell) => names.includes(cell)), `${what}: the upper band column by column`);
        assert.deepEqual(lower.seen, ['a1', 'b1', 'a2', 'b2'].filter((cell) => names.includes(cell)), `${what}: the lower band row by row`);
        for (const band of now) assert.deepEqual(band.written, band.seen, `${what}: written as it stacks`);
      });
      seen[name] = await read(tab);
    } finally { await browser.close(); }
  }
  const orders = (all) => all.map(({ now }) => now.map((band) => band.seen));
  const [first, ...rest] = Object.values(seen);
  for (const other of rest) assert.deepEqual(orders(other), orders(first), 'every engine stacks alike');
});

test('column B\'s text stands at the end where the design says so, its rows of links wrapping from the end with no separator at a line\'s end, and at the start on a phone, in every engine', { timeout: 240000 }, async () => {
  // The owner's wish of 2026-11-12 (footer.md, Column B's text). The Konzilo core's consent links in a slot of column B
  // follow the cell's links (konzilo.css).
  const links = ['Products', 'Services and support', 'Markets', 'Knowledge', 'About us', 'Careers', 'Contact', 'Press'].map((label, i) => ({ label, href: `#l${i}` }));
  const consent = '<div class="konzilo-consent-controls"><div class="konzilo-consent-buttons"><button type="button" class="konzilo-consent-secondary">Change privacy settings</button><button type="button" class="konzilo-consent-secondary">Withdraw consent</button></div></div>';
  const props = (bAlign) => ({
    upper: { surface: 'brand', cells: { a1: { text: 'A brand' }, a2: { text: 'A statement of what the brand stands for.' }, b2: { links } } },
    lower: { surface: 'inverse', cells: { a1: { text: 'Street 1' }, b1: { content: '<p class="kn-footer-muted">Registered office: Sampleton<br>A made-up company.<br>A third line, a little longer than the others.</p>' }, b2: { content: consent } } },
    bAlign,
  });
  const konzilo = await readFile(new URL('../src/konzilo/konzilo.css', import.meta.url), 'utf8');
  const css = coreCss(derive(defaultInputs())) + await componentsCss() + konzilo;
  const page = (bAlign, dir = 'ltr') => `<!doctype html><html lang="en" dir="${dir}"><head><meta charset="utf-8"><title>Column B</title><style>${css}</style></head><body>${footerHtml(layoutFooter(props(bAlign)), props(bAlign))}</body></html>`;
  const files = { '/end.html': page('end'), '/start.html': page('start'), '/end-rtl.html': page('end', 'rtl') };
  // Each line of the lower band's B1 and of each row in column B: where it starts and ends, against its box.
  const read = (tab) => tab.evaluate(() => {
    const lines = (node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const byTop = new Map();
      for (const box of range.getClientRects()) if (box.width > 0) { const key = Math.round(box.top); const [l, r] = byTop.get(key) ?? [Infinity, -Infinity]; byTop.set(key, [Math.min(l, box.left), Math.max(r, box.right)]); }
      return [...byTop.values()];
    };
    const cell = (band, name) => document.querySelector(`[data-kn-band="${band}"] [data-kn-cell="${name}"]`);
    const box = (band, name) => cell(band, name).querySelector('.kn-footer-box').getBoundingClientRect();
    // A row's items by line, each line's outermost items, and the separator's width.
    const row = (list) => {
      const items = [...list.children].map((item) => item.getBoundingClientRect());
      const byTop = new Map();
      for (const item of items) { const key = Math.round(item.top); const [l, r] = byTop.get(key) ?? [Infinity, -Infinity]; byTop.set(key, [Math.min(l, item.left), Math.max(r, item.right)]); }
      return { lines: [...byTop.values()], separator: parseFloat(getComputedStyle(list).getPropertyValue('--kn-footer-separator')) * parseFloat(getComputedStyle(list).fontSize) || null, clip: getComputedStyle(list).clipPath };
    };
    return {
      align: getComputedStyle(cell('lower', 'b1').querySelector('.kn-footer-box')).textAlign,
      text: { box: [box('lower', 'b1').left, box('lower', 'b1').right], cell: [cell('lower', 'b1').getBoundingClientRect().left, cell('lower', 'b1').getBoundingClientRect().right], lines: lines(cell('lower', 'b1').querySelector('p')) },
      links: { box: [box('upper', 'b2').left, box('upper', 'b2').right], ...row(cell('upper', 'b2').querySelector('.kn-footer-links')) },
      consent: { box: [box('lower', 'b2').left, box('lower', 'b2').right], ...row(cell('lower', 'b2').querySelector('.konzilo-consent-buttons')) },
    };
  });
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      for (const width of [820, 1280]) {
        await tab.setViewportSize({ width, height: 800 });
        await tab.goto(`${ORIGIN}/end.html`);
        const found = await read(tab);
        const what = `${name} at ${width}px`;
        assert.equal(found.align, 'end', what);
        assert.ok(Math.abs(found.text.box[1] - found.text.cell[1]) < 1, `${what}: the box at the column's end`);
        assert.ok(found.text.lines.length === 3 && found.text.lines.every(([, right]) => Math.abs(right - found.text.box[1]) < 1), `${what}: every line ends at the box's end, ${JSON.stringify(found.text)}`);
        assert.ok(new Set(found.text.lines.map(([left]) => Math.round(left))).size > 1, `${what}: and starts where it must`);
        for (const part of ['links', 'consent']) {
          const { box, lines, clip } = found[part];
          // Each line's last item, its separator after it, overhangs the box's end by one separator, which is clipped.
          assert.ok(lines.every(([, right]) => right > box[1] + 4 && right < box[1] + 40), `${what}, ${part}: every line ends at the box's end, its separator past it, ${JSON.stringify(found[part])}`);
          assert.ok(lines.every(([left]) => left >= box[0] - 1), `${what}, ${part}: no line starts before the box`);
          assert.match(clip, /^inset\(/, `${what}, ${part}`);
        }
        if (width === 820) assert.ok(found.links.lines.length > 1, `${what}: the row of links wraps`);
      }
      // The default keeps the text at the start, and a phone, where every box stands at the start, too.
      await tab.setViewportSize({ width: 1280, height: 800 });
      await tab.goto(`${ORIGIN}/start.html`);
      assert.equal((await read(tab)).align, 'start', `${name}: start by default`);
      await tab.setViewportSize({ width: 390, height: 800 });
      await tab.goto(`${ORIGIN}/end.html`);
      const phone = await read(tab);
      assert.equal(phone.align, 'start', `${name} on a phone`);
      assert.ok(phone.text.lines.every(([left]) => Math.abs(left - phone.text.box[0]) < 1), `${name} on a phone: every line starts at the box's start`);
      // Right to left, the end is the left.
      await tab.setViewportSize({ width: 1280, height: 800 });
      await tab.goto(`${ORIGIN}/end-rtl.html`);
      const rtl = await read(tab);
      assert.ok(rtl.text.lines.every(([left]) => Math.abs(left - rtl.text.box[0]) < 1), `${name}, right to left: every line ends at the box's left`);
      assert.ok(rtl.links.lines.every(([left]) => left < rtl.links.box[0] - 4), `${name}, right to left: the separators past the box's end`);
    } finally { await browser.close(); }
  }
});

test('a link in a line of the footer\'s text is underlined without the pointer, on every Surface a band may take, while its rows of links are not, in every engine', { timeout: 240000 }, async () => {
  // A fault of 0.5.0, found on a site whose lower band, on `inverse`, ended in a line with a link in it: the link was
  // the text colour and underlined only under the pointer, beside muted words, about 2:1 from them where a link told
  // apart by colour alone needs 3:1 and a further cue. A link in running text is now underlined at rest, its line thicker
  // under the pointer, as in body text; a row of links, which holds nothing else, stays as it was.
  const surfaces = ['page', 'raised', 'tint', 'brand', 'inverse'];
  const text = '<p class="kn-footer-muted">Registered office: Sampleton<br>Made with <a href="#k" data-running>a made-up product</a>.</p>';
  const props = (surface) => ({
    upper: { surface, cells: { a1: { content: text }, b2: { links: [{ label: 'About', href: '#about' }] } } },
    lower: { surface, cells: { a1: { text: 'Street 1' }, b1: { content: `<address>Street 1, <a href="mailto:a@example.com" data-running>a@example.com</a></address>` }, a2: { links: [{ label: 'Privacy', href: '#privacy' }] } } },
  });
  const css = coreCss(derive(defaultInputs())) + await componentsCss();
  const files = {};
  for (const surface of surfaces) for (const mode of ['light', 'dark']) files[`/${surface}-${mode}.html`] = `<!doctype html><html lang="en" data-kn-mode="${mode}"><head><meta charset="utf-8"><title>Links</title><style>${css}</style></head><body data-kn-surface="page">${footerHtml(layoutFooter(props(surface)), props(surface))}</body></html>`;
  const read = (tab) => tab.evaluate(() => {
    const luminance = (colour) => { const [r, g, b] = colour.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const contrast = (one, other) => { const [a, b] = [luminance(one), luminance(other)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); };
    const look = (link) => {
      const style = getComputedStyle(link);
      const ground = getComputedStyle(link.closest('.kn-footer-band')).backgroundColor;
      return { line: style.textDecorationLine, colour: style.color, under: style.textDecorationColor, thickness: style.textDecorationThickness, contrast: contrast(style.color, ground) };
    };
    return { running: [...document.querySelectorAll('[data-running]')].map(look), rows: [...document.querySelectorAll('.kn-footer-links a')].map(look) };
  });
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      for (const surface of surfaces) for (const mode of ['light', 'dark']) {
        const what = `${name}, a footer on ${surface}, ${mode}`;
        await tab.goto(`${ORIGIN}/${surface}-${mode}.html`);
        const found = await read(tab);
        assert.equal(found.running.length, 2, what);
        for (const link of found.running) {
          assert.ok(link.line.includes('underline') && link.under === link.colour, `${what}: a link in running text is underlined in its own colour at rest, ${JSON.stringify(link)}`);
          assert.ok(link.contrast >= 4.5, `${what}: and its colour, and so its line, stands from the band, ${JSON.stringify(link)}`);
        }
        for (const link of found.rows) assert.equal(link.under, 'rgba(0, 0, 0, 0)', `${what}: a row of links keeps its line for the pointer`);
        // Under the pointer the line grows thicker, a further cue.
        const rest = found.running[0].thickness;
        await tab.hover('[data-running] >> nth=0');
        await settle(tab);
        const hover = (await read(tab)).running[0].thickness;
        assert.ok(parseFloat(hover) > parseFloat(rest), `${what}: thicker under the pointer, ${rest} to ${hover}`);
        await tab.mouse.move(0, 0);
      }
    } finally { await browser.close(); }
  }
});

test('the bar gives way in order as the window narrows, never overflows, and comes back as it widens, in every engine', { timeout: 240000 }, async () => {
  const files = await pages();
  const order = ['slogan', 'name', 'links', 'word', 'language', 'cta', 'search'];
  const named = {};
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      await tab.goto(`${ORIGIN}/flow.html`);
      named[name] = {};
      await tab.waitForFunction(() => document.querySelector('.kn-header').dataset.knStep);
      for (let width = 320; width <= 1600; width += 40) {
        await tab.setViewportSize({ width, height: 700 });
        // The script measures when the browser says the window has changed, which WebKit says a little later.
        await settle(tab);
        const { gone, over, scroll } = await tab.evaluate(() => {
          const row = document.querySelector('.kn-header-row');
          const shown = (selector) => !!row.querySelector(selector)?.getClientRects().length;
          const gone = Object.entries({ slogan: '.kn-header-slogan', name: '.kn-brand-name', links: '.kn-header-link-menu', word: '.kn-header-menu-word', language: '.kn-header-group > .kn-header-language', cta: '.kn-header-group > .kn-header-cta', search: '.kn-header-group > .kn-header-search-trigger' }).filter(([, selector]) => !shown(selector)).map(([step]) => step);
          const inner = document.querySelector('.kn-header-inner').getBoundingClientRect();
          const groups = [...row.querySelectorAll(':scope > .kn-header-group')].map((group) => group.getBoundingClientRect());
          return { gone, over: Math.max(...groups.map((box) => box.right)) - inner.right, scroll: document.documentElement.scrollWidth > innerWidth };
        });
        assert.deepEqual(gone, order.slice(0, gone.length), `${name} at ${width}: the steps are taken in order`);
        assert.ok(over <= 0.01 && !scroll, `${name} at ${width}: the bar overflows by ${over}`);
        if ([360, 760, 1040, 1440].includes(width)) named[name][width] = gone.join(' ');
      }
      // Wide again, the whole bar is back, and the menu holds no moved item.
      await tab.setViewportSize({ width: 1600, height: 700 });
      await settle(tab);
      assert.equal(await tab.evaluate(() => getComputedStyle(document.querySelector('.kn-header-row .kn-header-moved')).display), 'none', name);
      // Narrow, what went from the bar stands at the menu's top. The menu is closed, so its parts are read from style.
      await tab.setViewportSize({ width: 320, height: 700 });
      await settle(tab);
      const moved = await tab.evaluate(() => [...document.querySelectorAll('.kn-header-row .kn-header-moved > *')].filter((node) => getComputedStyle(node).display !== 'none').map((node) => node.dataset.knMoved));
      const left = await tab.evaluate(() => ['search', 'language', 'cta'].filter((item) => !document.querySelector(`.kn-header-row .kn-header-group > .kn-header-${item === 'search' ? 'search-trigger' : item}`).getClientRects().length));
      assert.ok(left.length > 0, `${name}: something has moved at 320`);
      assert.deepEqual(moved, ['search', 'language', 'cta'].filter((item) => left.includes(item)), `${name}: what went from the bar stands at the menu's top`);
    } finally { await browser.close(); }
  }
  const [first, ...rest] = Object.values(named);
  for (const other of rest) assert.deepEqual(other, first, 'every engine gives way alike at the widths that matter');
});

test('at 20rem the last resort wraps a long name to two lines, never cut, with the menu button in the bar, in every engine', { timeout: 240000 }, async () => {
  const files = await pages();
  const seen = {};
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      await tab.setViewportSize({ width: 320, height: 600 });
      await tab.goto(`${ORIGIN}/long-name.html`);
      await tab.waitForFunction(() => document.querySelector('.kn-header').dataset.knStep);
      seen[name] = await tab.evaluate(() => {
        const row = document.querySelector('.kn-header-row');
        const inner = document.querySelector('.kn-header-inner').getBoundingClientRect();
        const button = row.querySelector('.kn-header-menu-button').getBoundingClientRect();
        const words = row.querySelector('.kn-brand-name > span');
        const bar = document.querySelector('.kn-header-bar').getBoundingClientRect();
        const box = words.getBoundingClientRect();
        const lines = Math.round(box.height / parseFloat(getComputedStyle(words).lineHeight));
        return { scale: getComputedStyle(row).getPropertyValue('--kn-header-identity-scale'), button: button.right <= inner.right + 0.01, lines, whole: words.scrollWidth <= words.clientWidth + 0.5 && box.top >= bar.top && box.bottom <= bar.bottom, size: Math.round(parseFloat(getComputedStyle(words).fontSize)) };
      });
      assert.deepEqual(seen[name], { scale: '0.8', button: true, lines: 2, whole: true, size: 15 }, name);
    } finally { await browser.close(); }
  }
});

test('without script the header shows its narrowest step, and its panels and identity still work, in every engine', { timeout: 240000 }, async () => {
  const files = await pages();
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files, false);
    try {
      for (const [file, width] of [['flow.html', 1600], ['flow.html', 320], ['long-name.html', 320]]) {
        await tab.setViewportSize({ width, height: 700 });
        await tab.goto(`${ORIGIN}/${file}`);
        const seen = await tab.evaluate(() => {
          const row = document.querySelector('.kn-header-row');
          const shown = [...row.querySelectorAll(':scope > .kn-header-group > *')].filter((node) => node.getClientRects().length).map((node) => node.className.split(' ').find((name) => /^kn-header-(identity|menu-button|link-menu|cta|language|search-trigger)$/.test(name)));
          const inner = document.querySelector('.kn-header-inner').getBoundingClientRect();
          const button = row.querySelector('.kn-header-menu-button').getBoundingClientRect();
          return { step: document.querySelector('.kn-header').dataset.knStep ?? null, shown, button: button.right <= inner.right + 0.01 };
        });
        assert.deepEqual(seen, { step: null, shown: ['kn-header-identity', 'kn-header-menu-button'], button: true }, `${name}, ${file} at ${width}px`);
      }
      await tab.click('.kn-header-row [data-kn-trigger="menu"]');
      assert.equal(await tab.evaluate(() => document.querySelector('.kn-megamenu').open), true, `${name}: the menu opens`);
      assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.kn-megamenu .kn-header-moved > *')].filter((node) => node.getClientRects().length).map((node) => node.dataset.knMoved)), ['search', 'language', 'cta'], `${name}: with everything that is not in the bar`);
    } finally { await browser.close(); }
  }
});

test('the header has its step before the page first paints, wide or narrow, in every engine', { timeout: 240000 }, async () => {
  const files = await pages();
  for (const [name, type] of ENGINES) {
    for (const width of [1440, 390]) {
      const { browser, tab } = await open(type, files);
      try {
        await tab.setViewportSize({ width, height: 800 });
        await tab.goto(`${ORIGIN}/painted.html`);
        // Each animation frame notes the step before it paints, for 120 frames: none may paint without one, or with another.
        await tab.waitForFunction(() => window.steps.length >= 120);
        const steps = (await tab.evaluate(() => window.steps)).filter((step) => step !== 'no header');
        assert.ok(steps.length > 0, name);
        assert.deepEqual([...new Set(steps)], [steps.at(-1)], `${name} at ${width}px: ${[...new Set(steps)]}`);
        assert.notEqual(steps.at(-1), 'narrow', name);
      } finally { await browser.close(); }
    }
  }
});

// A shadow does not show on a dark page, so in dark mode the header, its open menu and the page over the footer keep
// their hairline beside the shadow (owner, 2026-11-11). And at the top, before anything lies under it, a header casts no
// shadow, so a first band of its own colour is parted from it by the line in either mode.
test('in dark mode a hairline stands with every shadow, and a header at the top keeps its line over a band of its colour, in every engine', { timeout: 240000 }, async () => {
  const inputs = defaultInputs();
  inputs.shadow.strength = 60;
  const css = coreCss(derive(inputs)) + await componentsCss();
  const bands = [];
  for (let i = 0; i < 8; i++) bands.push(await render('Band', { id: `b${i}` }, { default: `<h2>Band ${i}</h2><p>Some words in band ${i}.</p>` }));
  const body = await render('Page', { shadow: true }, { header: await render('Header', { ...header, attachment: 'sticky' }), default: bands.join(''), footer: await render('Footer', footer) });
  const doc = (mode) => `<!doctype html><html lang="en" data-kn-mode="${mode}"><head><meta charset="utf-8"><title>Lines</title><style>${css}</style></head><body>${body}</body></html>`;
  const files = { '/light.html': doc('light'), '/dark.html': doc('dark') };
  const edges = (tab) => tab.evaluate(() => {
    const bar = getComputedStyle(document.querySelector('.kn-header-bar'));
    return { shadow: bar.boxShadow !== 'none', line: bar.borderBlockEndColor !== 'rgba(0, 0, 0, 0)', page: getComputedStyle(document.querySelector('.kn-page-main')).borderBlockEndStyle };
  });
  for (const [name, type] of ENGINES) {
    const { browser, tab } = await open(type, files);
    try {
      for (const mode of ['light', 'dark']) {
        const dark = mode === 'dark';
        await tab.goto(`${ORIGIN}/${mode}.html`);
        await ready(tab);
        const top = await edges(tab);
        assert.deepEqual([top.shadow, top.line], [false, true], `${name} ${mode}: at the top no shadow, and a line over the first band of its colour`);
        await wheel(tab, 400);
        const down = await edges(tab);
        assert.deepEqual([down.shadow, down.line], [true, dark], `${name} ${mode}: over content the shadow, and the line only in dark mode`);
        assert.equal(down.page, dark ? 'solid' : 'none', `${name} ${mode}: the page's edge over the footer`);
        await tab.locator('[data-kn-trigger="menu"]').first().click();
        await settle(tab);
        const menu = await tab.evaluate(() => getComputedStyle(document.querySelector('.kn-megamenu')).borderBlockEndStyle);
        assert.equal(menu, dark ? 'solid' : 'none', `${name} ${mode}: the open menu's lower edge`);
        await tab.keyboard.press('Escape');
      }
    } finally { await browser.close(); }
  }
});
