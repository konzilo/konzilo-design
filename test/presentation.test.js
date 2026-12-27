// The presentation as a client gets it: the words a design may have of its own, and its one file, opened from a folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { unzip } from '../node_modules/@konzilo/core/src/design/zip.js';
import { copyFor } from '../presentation/copy-override.js';
import { saveOwnPicture } from '../presentation/own-pictures.js';
import { openFile, saveFile } from '../tool/design.js';
import { createPresentation } from '../tool/presentation.js';
import { startTool } from '../tool/server.js';
import { writePlainDesign } from './helpers/plain-design.js';

const copy = JSON.parse(await readFile(new URL('../presentation/copy.json', import.meta.url), 'utf8'));
// A real 2x1 JPEG, the smallest thing a browser will decode as one.
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAIBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');
const opened = (bytes) => {
  const [[filename, content]] = [...unzip(bytes)];
  return { filename, html: content.toString('utf8') };
};

test('copy overrides reject unknown keys and fall back to English', { timeout: 30000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-copy-'));
  try {
    const design = join(directory, 'example.design.json');
    await writeFile(design, await readFile('examples/example.design.json'));
    const override = join(directory, 'example.design.copy.json');
    // A key an earlier version had, as a file written for it still holds, does no harm.
    await writeFile(override, JSON.stringify({ lang: 'en-GB', 'document.filename': 'design-guide', 'header.title': 'Navigation', 'breadcrumbs.first-band': 'Words for a page that has gone' }));
    const output = join(directory, 'example.zip');
    await createPresentation(design, output);
    const { filename, html } = opened(await readFile(output));
    assert.equal(filename, 'example-design-guide.html');
    assert.match(html, /lang="en-GB"/);
    assert.match(html, />Navigation</);
    assert.match(html, />The colour scale</);
    assert.doesNotMatch(html, /Words for a page that has gone/);
    // One that never was is refused, in a message that names the file and the key and holds no build log.
    await writeFile(override, JSON.stringify({ unknown: 'Not allowed' }));
    await assert.rejects(createPresentation(design, output), { message: `Unknown copy key "unknown" in ${override}` });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('a copy file may hold a key that has left copy.json, which is ignored, and none that never was', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-copy-'));
  try {
    const design = join(directory, 'words.design.json');
    const words = join(directory, 'words.design.copy.json');
    const write = (value) => writeFile(words, typeof value === 'string' ? value : JSON.stringify(value));
    assert.deepEqual(await copyFor(design), copy, 'without a file, the English');
    await write({ 'breadcrumbs.first-band': 'Old words', 'specimen.headers': 'Old words', 'header.title': 'Navigation' });
    const read = await copyFor(design);
    assert.equal(read['header.title'], 'Navigation');
    assert.equal(Object.hasOwn(read, 'breadcrumbs.first-band') || Object.hasOwn(read, 'specimen.headers'), false, 'retired keys are ignored');
    for (const [wrong, told] of [
      [{ 'header.titel': 'Navigation' }, `Unknown copy key "header.titel" in ${words}`],
      [{ 'header.title': 3 }, `Copy key "header.title" in ${words} must be a string`],
      [['header.title'], `The copy file ${words} must hold one object of copy keys`],
    ]) {
      await write(wrong);
      await assert.rejects(copyFor(design), { message: told });
    }
    await write('{ "header.title": ');
    await assert.rejects(copyFor(design), (error) => error.message.startsWith(`The copy file ${words} is not valid JSON: `));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('the tool refuses a copy file the presentation would refuse, at its start and when it makes one, by file and key', { timeout: 120000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-copy-'));
  const design = join(directory, 'words.design.json');
  const words = join(directory, 'words.design.copy.json');
  let tool;
  try {
    await writeFile(words, JSON.stringify({ 'header.titel': 'Navigation' }));
    await assert.rejects(startTool({ designFile: design, port: 0, open: false }), { message: `Unknown copy key "header.titel" in ${words}` });
    await writeFile(words, JSON.stringify({ 'breadcrumbs.first-band': 'Old words', 'colour-scale.title': 'Colours' }));
    tool = await startTool({ designFile: design, port: 0, open: false });
    const state = await fetch(`${tool.url}/api/state`).then((answer) => answer.json());
    assert.equal(state.copy['colour-scale.title'], 'Colours');
    assert.equal(Object.hasOwn(state.copy, 'breadcrumbs.first-band'), false);
    // A file changed while the tool runs: Create presentation says what to fix in one line, without the build's log.
    await writeFile(words, JSON.stringify({ 'header.titel': 'Navigation' }));
    const answer = await fetch(`${tool.url}/api/presentation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Konzilo-Token': state.token, 'X-Konzilo-Base': state.revision },
      body: JSON.stringify({ inputs: state.inputs, project: state.project }),
    });
    assert.equal(answer.status, 400);
    assert.deepEqual(await answer.json(), { error: `Unknown copy key "header.titel" in ${words}` });
  } finally {
    await tool?.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('a client opens it from a folder, turns its pages, sees each component as chosen, and leaves comments', { timeout: 240000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-presentation-'));
  const browser = await chromium.launch();
  try {
    const design = join(directory, 'lantern.design.json');
    const document = await writePlainDesign(design, { name: 'Lantern Row', introduction: 'A useful introduction.', contact: { name: 'Alex', email: 'review@example.invalid' } });
    document.inputs['brand-colors'].secondary = '#c76532';
    await saveFile(design, document, await openFile(design));
    await saveOwnPicture(design, 'landscape-1', JPEG);
    const { filename, html } = opened((await createPresentation(design, join(directory, 'out.zip'), { date: '2026-01-15' }), await readFile(join(directory, 'out.zip'))));
    assert.equal(filename, 'lantern-row-design-system.html');
    // Each picture is in it once, however many frames show it, and the design's own in place of the sample.
    const times = (bytes) => html.split(bytes.toString('base64')).length - 1;
    assert.equal(times(await readFile(new URL('../presentation/pictures/hero.webp', import.meta.url))), 1);
    assert.equal(times(await readFile(new URL('../presentation/pictures/landscape-1.webp', import.meta.url))), 0);
    assert.ok(times(JPEG) > 0);
    const file = join(directory, 'lantern.html');
    await writeFile(file, html);

    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const wrong = [];
    page.on('pageerror', (error) => wrong.push(error.message));
    page.on('request', (request) => { if (!/^(?:file|data|about|blob):/.test(request.url())) wrong.push(request.url()); });
    await page.goto(pathToFileURL(file).href);
    const { pages } = JSON.parse(await page.locator('#document-data').textContent());
    const current = () => page.evaluate(() => document.querySelector('.document-page.is-current').id);
    assert.equal(await current(), 'start');
    assert.match(await page.locator('#start').textContent(), /A useful introduction\./);
    // By its own button, by the arrow keys and by the menu.
    await page.locator('#start .kz-action').click();
    await page.waitForFunction((id) => document.querySelector('.document-page.is-current').id === id, pages[1].id);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((id) => document.querySelector('.document-page.is-current').id === id, pages[2].id);
    const turnTo = async (id) => {
      await page.evaluate((to) => { location.hash = to; }, id);
      await page.waitForFunction((to) => document.querySelector('.document-page.is-current').id === to, id);
    };
    const frame = async (id) => {
      const shown = page.locator(`.document-page.is-current [data-specimen-frame="${id}"]`);
      await page.waitForFunction((name) => document.querySelector(`.document-page.is-current [data-specimen-frame="${name}"]`)?.contentDocument?.querySelector('[class*="kz-"]'), id);
      return (await shown.elementHandle()).contentFrame();
    };

    // Every frame of every page holds its component, drawn in the design, and nothing in it is wider than the page.
    for (const { id } of pages) {
      await turnTo(id);
      for (const name of await page.locator('.document-page.is-current [data-specimen-frame]').evaluateAll((frames) => frames.map((node) => node.dataset.specimenFrame))) {
        const shown = await frame(name);
        const seen = await shown.evaluate(() => ({ font: getComputedStyle(document.body).fontFamily, height: document.body.getBoundingClientRect().height, broken: [...document.images].filter((image) => image.getClientRects().length && image.complete && !image.naturalWidth).map((image) => image.getAttribute('src').slice(0, 60)) }));
        assert.match(seen.font, /^"?Mona Sans/, name);
        assert.ok(seen.height > 20, `${name} is ${seen.height} px tall`);
        assert.deepEqual(seen.broken, [], name);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${id} is no wider than the window`);
    }

    // The toolbar turns every frame of its page: its width, its mode and its pictures.
    await turnTo('opening');
    const first = await page.locator('#opening [data-specimen-frame]').first().getAttribute('data-specimen-frame');
    const opening = await frame(first);
    await page.locator('#opening [data-frame-mode] [data-value="dark"]').click();
    await opening.waitForFunction(() => document.documentElement.dataset.konziloMode === 'dark');
    await page.locator('#opening [data-frame-width] [data-value="390"]').click();
    await opening.waitForFunction(() => innerWidth === 390);
    const pictures = () => opening.evaluate(() => [...document.images].filter((image) => image.getClientRects().length && image.closest('.kz-band')).length);
    const withThem = await pictures();
    assert.ok(withThem > 0);
    await page.locator('#opening [data-frame-pictures] [data-value="off"]').click();
    await opening.waitForFunction(() => document.documentElement.dataset.pictures === 'off');
    assert.ok(await pictures() < withThem, 'the photos go');

    // A picture opens large at a click, a gallery's at the one clicked.
    await turnTo('media');
    const media = await frame('picture');
    const opener = media.locator('.kz-gallery .kz-lightbox-open').nth(1);
    assert.equal(await opener.evaluate((button) => getComputedStyle(button).borderTopWidth), '0px', 'no frame of a button’s');
    await opener.click();
    await media.waitForFunction(() => {
      const strip = document.querySelector('dialog.kz-lightbox[open] .kz-lightbox-strip');
      return strip && Math.abs(strip.scrollLeft - strip.clientWidth) < 2;
    });
    await media.locator('dialog[open] .kz-modal-close').click();
    await media.waitForFunction(() => !document.querySelector('dialog.kz-lightbox[open]'));

    // The type scale follows the window chosen.
    await turnTo('type-scale');
    const size = () => page.locator('[data-scale-style="display"]').evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    await page.locator('#type-window').fill('390');
    const small = await size();
    await page.locator('#type-window').fill('1440');
    assert.ok(await size() > small);

    // A comment on the page and one on a component, which the last page gathers and the mail carries.
    await turnTo('colour-scale');
    await page.locator('#comment-toggle').click();
    await page.locator('#comment-text').fill('A calmer green, please.');
    await page.locator('#comment-add').click();
    await page.locator('#comment-close').click();
    await turnTo('opening');
    await page.locator('#opening [data-specimen-comment]').first().click();
    await page.locator('#comment-text').fill('A larger heading.');
    await page.locator('#comment-add').click();
    await turnTo('comments');
    assert.match(await page.locator('#all-comments').textContent(), /A calmer green, please\.[\s\S]*A larger heading\./);
    const mail = decodeURIComponent(await page.locator('#mail-comments').getAttribute('href'));
    assert.match(mail, /^mailto:review@example\.invalid\?/);
    assert.match(mail, /A calmer green, please\./);
    await page.reload();
    assert.match(await page.locator('#all-comments').textContent(), /A larger heading\./, 'kept in the reader’s browser');

    // On a phone the menu opens over the page.
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('#sidebar').isVisible(), false);
    await page.locator('#menu-toggle').click();
    assert.equal(await page.locator('#sidebar').isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#sidebar').isVisible(), false);
    assert.deepEqual(wrong, []);
  } finally {
    await browser.close();
    await rm(directory, { recursive: true, force: true });
  }
});
