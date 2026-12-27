// The tool's window in a real browser: every control reaches the preview live and the file by itself, the typefaces with
// their axes, the type scale's line, and a window that outlives the tool it was opened by.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { judgeDesign } from '../src/design-file/index.js';
import { openFile, saveFile } from '../tool/design.js';
import { startTool } from '../tool/server.js';
import { plainDocument, writePlainDesign } from './helpers/plain-design.js';

test('tool saves presentation prose, keeps controls still and serves the exported HTML', { timeout: 120000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-window-'));
  await writePlainDesign(join(directory, 'example.design.json'));
  const tool = await startTool({ designFile: join(directory, 'example.design.json'), port: 0, open: false });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(tool.url);
    await page.waitForFunction(() => document.querySelector('#preview')?.contentDocument?.querySelector('.kz-card'));
    await page.waitForFunction(() => document.querySelector('#preview-narrow')?.contentDocument?.querySelector('.kz-card'));
    const preview = await (await page.locator('#preview').elementHandle()).contentFrame();
    const mobile = await (await page.locator('#preview-narrow').elementHandle()).contentFrame();
    const openPage = async (chapter, name) => {
      await page.locator('.chapter', { hasText: chapter }).click();
      if (name) await page.locator('.page-link', { hasText: name }).click();
    };
    await page.locator('[data-path="project.introduction"]').fill('A useful introduction.');
    await page.locator('[data-path="project.contact.name"]').fill('Design owner');
    await page.locator('[data-path="project.contact.email"]').fill('review@example.invalid');
    await openPage('Colour');
    await page.locator('[data-path="project.explanations.colour"]').fill('Chosen for clarity.');

    // The controls stand above the examples on every page.
    for (const [chapter, name, control, example] of [
      ['Colour', 'The colour scale', '[data-path="lch.primary.H"]', '[data-ramp="primary"]'],
      ['Typography', 'The main typeface', '[data-font="main"]', '.specimen'],
      ['Typography', 'The type scale', '[data-arrow="min"]', '[data-step-sample="display"]'],
      ['Shape', 'Space', '[data-path="inputs.density-profile"]', '.sample-band'],
      ['Shape', 'Corners', '[data-path="inputs.corner-profile"]', '.sample-cards'],
      ['Shape', 'Shadow', '[data-path="inputs.shadow.strength"]', '.shadow-stage'],
    ]) {
      await openPage(chapter, name);
      const scope = page.locator('[data-page]:visible');
      assert.ok((await scope.locator(control).first().boundingBox()).y < (await scope.locator(example).first().boundingBox()).y, name);
    }

    // Each end of the preview answers its own type scale, and nothing moves while dragging.
    await openPage('Typography', 'The type scale');
    const heading = (frame) => frame.locator('.kz-hero h1').evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    const before = { mobile: await heading(mobile), desktop: await heading(preview) };
    await page.locator('[data-line-base="min"]').fill('1.2');
    await page.locator('[data-line-base="min"]').press('Enter');
    await mobile.waitForFunction((size) => parseFloat(getComputedStyle(document.querySelector('.kz-hero h1')).fontSize) > size, before.mobile);
    assert.ok(Math.abs((await heading(preview)) - before.desktop) < 0.5);
    assert.match(await page.locator('[data-end="narrow"] .end-follows').textContent(), /Follows 100 %/);
    assert.match(await page.locator('[data-end="wide"] .end-follows').textContent(), /Follows 0 %/);
    const line = page.locator('[data-line-track]');
    const place = await line.boundingBox();
    const arrow = await page.locator('[data-arrow="view"]').boundingBox();
    await page.mouse.move(arrow.x + arrow.width / 2, arrow.y + arrow.height - 4);
    await page.mouse.down();
    await page.mouse.move(place.x + place.width * 0.1, arrow.y + arrow.height - 4, { steps: 12 });
    assert.deepEqual(await line.boundingBox(), place);
    await page.mouse.up();

    // The frame's settings reach the preview without a build, and the rest of the page stays.
    await openPage('Frame', 'Header');
    const flag = (name) => page.locator(`[data-flag="inputs.${name}"]`);
    await flag('header.search').click();
    await preview.waitForFunction(() => !document.querySelector('.kz-header-search-trigger'));
    assert.equal(await page.locator('.mini-item[data-mini="search"]').first().getAttribute('data-off'), '');
    await flag('header.search').click();
    await page.locator('[data-pick="inputs.header.arrangement"][data-value="C"]').click();
    await preview.waitForFunction(() => document.querySelector('.kz-header-group[data-konzilo-group="start"] .kz-header-search-trigger'));
    await flag('header.language').click();
    await preview.waitForFunction(() => document.querySelector('.kz-header-bar .kz-header-language'));
    await page.locator('[data-path="inputs.header.menu-button"]').selectOption('icon');
    await preview.waitForFunction(() => !document.querySelector('.kz-header-bar .kz-header-menu-word') && document.querySelector('[data-konzilo-trigger="menu"]').dataset.konziloIcon === 'menu');
    await page.locator('[data-path="inputs.header.attachment"]').selectOption('flow');
    assert.equal(await page.locator('[data-path="inputs.header.start"]').isDisabled(), true);
    assert.equal(await flag('header.autohide').isDisabled(), true);
    await preview.waitForFunction(() => document.querySelector('.kz-header').dataset.konziloAttachment === 'flow');
    await page.locator('[data-path="inputs.header.attachment"]').selectOption('sticky');
    await page.locator('[data-path="project.slogan"]').fill('Calm and clear');
    await preview.waitForFunction(() => document.querySelector('.kz-header-slogan')?.textContent === 'Calm and clear');
    assert.equal(await page.locator('[data-path="project.slogan"]').evaluate((node) => node === document.activeElement), true);

    // The search box and the large menu stand open in frames of their own while they are set, and the control keeps the focus.
    const searchFrame = await (await page.locator('#view-wide [data-panel-frame="search"]').elementHandle()).contentFrame();
    const menuFrame = await (await page.locator('#view-wide [data-panel-frame="menu"]').elementHandle()).contentFrame();
    await searchFrame.waitForFunction(() => document.querySelector('[data-konzilo-panel="search"]')?.matches(':modal'));
    await page.locator('[data-path="inputs.header.search-surface"]').selectOption('tint');
    await searchFrame.waitForFunction(() => document.querySelector('.kz-header-search-box').dataset.konziloSurface === 'tint' && document.querySelector('[data-konzilo-panel="search"]').open);
    await flag('header.search-blur').click();
    await searchFrame.waitForFunction(() => document.querySelector('[data-konzilo-panel="search"]').dataset.konziloBlur === 'false');
    await flag('header.search-links').click();
    await searchFrame.waitForFunction(() => !document.querySelector('.kz-header-search-links'));
    await page.waitForFunction(() => document.activeElement?.dataset.flag === 'inputs.header.search-links');
    assert.equal(await preview.evaluate(() => document.querySelectorAll('.kz-header-panel:is([open], :popover-open)').length), 0, 'the page itself holds nothing open');
    await flag('header.numbered').click();
    await menuFrame.waitForFunction(() => document.querySelector('[data-konzilo-panel="menu"]').open && document.querySelector('.kz-megamenu-number'));

    // The footer's cells turn on and off where they stand, in the same footer, and no control is off.
    await openPage('Frame', 'Footer');
    await preview.waitForFunction(() => document.querySelector('.kz-header-panel:is([open], :popover-open)') === null);
    const footerPage = page.locator('[data-page="footer"]');
    assert.equal(await footerPage.locator('button:disabled, select:disabled, input:disabled').count(), 0);
    const cell = (band, name) => flag(`footer.${band}.cells.${name}`);
    const miniature = await footerPage.locator('.footer-mini').boundingBox();
    assert.equal(await footerPage.locator('.footer-mini-cell').count(), 8);
    assert.equal(await cell('upper', 'a1').getAttribute('aria-pressed'), 'true');
    assert.ok(await cell('upper', 'a1').getAttribute('aria-label'));
    assert.ok(await cell('upper', 'a1').getAttribute('data-g-tooltip'));
    const widths = await footerPage.locator('[data-mini-band="upper"] .footer-mini-cell').evaluateAll((cells) => cells.map((node) => node.getBoundingClientRect().width));
    assert.ok(Math.abs(widths[1] / widths[0] - 2) < 0.1, 'the miniature has the real 1/3 and 2/3');
    const bandHeights = await footerPage.locator('.footer-mini-band').evaluateAll((bands) => bands.map((node) => node.getBoundingClientRect().height));
    assert.ok(bandHeights[0] > bandHeights[1], 'the upper band is taller');
    await preview.waitForFunction(() => document.querySelectorAll('.kz-footer-cell').length === 8);
    await preview.evaluate(() => { window.__footer = document.querySelector('.kz-footer'); window.__logo = document.querySelector('.kz-footer img'); });
    await cell('upper', 'b1').click();
    assert.equal(await cell('upper', 'b1').getAttribute('aria-pressed'), 'false');
    // On is filled with the band's colour and says so; off stands empty and says so, and no cell names itself.
    const look = (node) => node.evaluate((button) => ({ word: getComputedStyle(button, '::before').content, background: getComputedStyle(button).backgroundColor, surface: button.dataset.konziloSurface, text: button.textContent }));
    const [on, off] = [await look(cell('upper', 'a1')), await look(cell('upper', 'b1'))];
    assert.deepEqual([on.word, on.surface, on.text], ['"On"', 'brand', '']);
    assert.deepEqual([off.word, off.surface, off.text], ['"Off"', undefined, '']);
    assert.equal(off.background, 'rgba(0, 0, 0, 0)');
    assert.notEqual(on.background, off.background);
    await preview.waitForFunction(() => !document.querySelector('[data-konzilo-band="upper"] [data-konzilo-cell="b1"]'));
    assert.equal(await preview.evaluate(() => document.querySelector('.kz-footer') === window.__footer && document.querySelector('.kz-footer img') === window.__logo), true, 'the footer and its logo stay the same elements');
    assert.equal((await footerPage.locator('.footer-mini').boundingBox()).y, miniature.y, 'nothing moves');
    // By column, the cell below the empty one takes its column; by row, the cell beside it takes its row.
    assert.equal(await preview.evaluate(() => document.querySelector('[data-konzilo-band="upper"] [data-konzilo-cell="b2"]').dataset.konziloRow), 'all');
    await page.locator('[data-path="inputs.footer.fill"]').selectOption('row');
    await preview.waitForFunction(() => document.querySelector('[data-konzilo-band="upper"] [data-konzilo-cell="a1"]').dataset.konziloColumns === '2');
    await page.locator('[data-path="inputs.footer.fill"]').selectOption('column');
    // Column B's text at the end, and back (the owner, 2026-11-12): the same footer element takes it.
    await page.locator('[data-path="inputs.footer.b-align"]').selectOption('end');
    await preview.waitForFunction(() => document.querySelector('.kz-footer').dataset.konziloBAlign === 'end' && document.querySelector('.kz-footer') === window.__footer);
    assert.deepEqual(await preview.evaluate(() => [getComputedStyle(document.querySelector('[data-konzilo-band="lower"] [data-konzilo-cell="b1"] .kz-footer-box')).textAlign, document.querySelector('.kz-footer').getBoundingClientRect().width > 600]), ['end', true], 'the wide preview\'s column B ends its lines at its end');
    await page.locator('[data-path="inputs.footer.b-align"]').selectOption('start');
    await preview.waitForFunction(() => !('konziloBAlign' in document.querySelector('.kz-footer').dataset));
    await cell('upper', 'b1').click();
    await preview.waitForFunction(() => document.querySelector('[data-konzilo-band="upper"] [data-konzilo-cell="b1"]'));
    await flag('footer.horizontal-rules').click();
    await preview.waitForFunction(() => document.querySelectorAll('.kz-footer-rule').length === 2);
    await flag('footer.vertical-rule').click();
    await preview.waitForFunction(() => document.querySelectorAll('.kz-footer-vertical-rule').length === 2);
    await flag('footer.horizontal-rules').click();
    await flag('footer.vertical-rule').click();
    await page.locator('[data-path="inputs.footer.upper.surface"]').selectOption('page');
    await preview.waitForFunction(() => document.querySelector('.kz-footer-band').dataset.konziloSurface === 'page');
    assert.equal(await cell('upper', 'a1').getAttribute('data-konzilo-surface'), 'page');
    await page.locator('[data-path="inputs.footer.attachment"]').selectOption('reveal');
    await preview.waitForFunction(() => document.querySelector('.kz-footer').dataset.konziloAttachment === 'reveal');
    await page.locator('[data-path="inputs.footer.attachment"]').selectOption('flow');
    // Where the page meets the footer is set beside the attachment, though the design file keeps it with the page.
    assert.deepEqual(await footerPage.locator('[data-flag^="inputs.page."]').evaluateAll((flags) => flags.map((node) => node.dataset.flag)), ['inputs.page.shadow', 'inputs.page.edge-line']);
    await flag('page.shadow').click();
    await preview.waitForFunction(() => document.querySelector('.kz-page-main').dataset.konziloShadow === 'true');
    // A band without a cell is gone, and without any cell so is the footer, until one comes back.
    for (const name of ['a1', 'b1', 'a2', 'b2']) await cell('lower', name).click();
    await preview.waitForFunction(() => document.querySelectorAll('.kz-footer-band').length === 1);
    for (const name of ['a1', 'b1', 'a2', 'b2']) await cell('upper', name).click();
    await preview.waitForFunction(() => !document.querySelector('.kz-footer'));
    await cell('lower', 'b1').click();
    await preview.waitForFunction(() => document.querySelector('.kz-page-main + .kz-footer [data-konzilo-cell="b1"]'));
    await cell('lower', 'b1').click();
    for (const name of ['a1', 'b1', 'a2', 'b2']) { await cell('upper', name).click(); await cell('lower', name).click(); }
    await preview.waitForFunction(() => document.querySelectorAll('.kz-footer-cell').length === 8);

    // The page's widths, its surface and the line between bands; how it meets the footer is on the Footer page.
    await openPage('Frame', 'Page');
    assert.deepEqual(await page.locator('[data-page="page"] [data-flag^="inputs.page."]').evaluateAll((flags) => flags.map((node) => node.dataset.flag)), ['inputs.page.band-line']);
    await page.locator('[data-path="inputs.layout.wide"]').fill('1000');
    await preview.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--kz-layout-wide').trim() === '62.5rem');
    assert.equal(await preview.evaluate(() => document.querySelector('.kz-page-main').dataset.konziloShadow), 'true', 'the shadow set on the Footer page holds');
    await page.locator('[data-path="inputs.page.fill-light"]').fill('linear-gradient(#ffffff');
    await page.locator('[data-path="inputs.page.fill-light"]').fill('linear-gradient(#ffffff, #eeeeee)');
    await preview.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--kz-page-fill-light').includes('gradient'));
    await page.locator('[data-path="inputs.page.fill-light"]').fill('');
    await page.locator('[data-path="inputs.layout.wide"]').fill('1200');

    // How the trail shows: where it stands, its mark and first step, and whether it shows at all.
    await openPage('Frame', 'Breadcrumbs');
    const trail = () => document.querySelector('.kz-breadcrumbs');
    // It stands directly above the page's H1, here the hero's, above the eyebrow, and there is no choice of place.
    await preview.waitForFunction(() => document.querySelector('.kz-hero-text > .kz-breadcrumbs:first-child + .kz-heading-group > .kz-heading-group-eyebrow + h1'));
    assert.equal(await page.locator('[data-path="inputs.breadcrumbs.placement"]').count(), 0);
    await page.locator('[data-pick="inputs.breadcrumbs.separator"][data-value="chevron"]').click();
    await preview.waitForFunction(() => getComputedStyle(document.querySelector('.kz-breadcrumbs-separator'), '::before').content.includes('\u203A'));
    await page.locator('[data-path="inputs.breadcrumbs.home"]').selectOption('icon');
    await preview.waitForFunction(() => getComputedStyle(document.querySelector('.kz-breadcrumbs-house')).display !== 'none');
    assert.equal((await preview.locator('.kz-breadcrumbs a').first().textContent()).trim(), 'Home', 'the word stays for those who hear the page');
    await page.locator('[data-path="inputs.breadcrumbs.home"]').selectOption('word');
    await flag('breadcrumbs.current').click();
    await preview.waitForFunction(() => getComputedStyle(document.querySelector('.kz-breadcrumbs li:last-child')).display === 'none');
    await flag('breadcrumbs.current').click();
    await page.locator('[data-path="inputs.breadcrumbs.narrow"]').selectOption('parent');
    await mobile.waitForFunction(() => [...document.querySelectorAll('.kz-breadcrumbs li')].filter((item) => getComputedStyle(item).display !== 'none').length === 1);
    assert.ok(await preview.evaluate(() => [...document.querySelectorAll('.kz-breadcrumbs li')].filter((item) => getComputedStyle(item).display !== 'none').length > 1), 'a wide window keeps the whole trail');
    // As much as fits, from the end: one line on a phone, every step still there, and the whole trail on a wide window.
    await page.locator('[data-path="inputs.breadcrumbs.narrow"]').selectOption('fit');
    await mobile.waitForFunction(() => { const list = document.querySelector('.kz-breadcrumbs[data-konzilo-narrow="fit"] > ol'); return list && getComputedStyle(list).flexDirection === 'row-reverse' && [...list.children].every((item) => getComputedStyle(item).display !== 'none'); });
    assert.equal(await preview.evaluate(() => getComputedStyle(document.querySelector('.kz-breadcrumbs > ol')).flexDirection), 'row', 'a wide window keeps the whole trail');
    await page.locator('[data-path="inputs.breadcrumbs.narrow"]').selectOption('whole');
    await flag('breadcrumbs.show').click();
    await preview.waitForFunction(() => !document.querySelector('.kz-breadcrumbs'));
    assert.equal(await page.locator('[data-path="inputs.breadcrumbs.home"]').isDisabled(), true);
    await flag('breadcrumbs.show').click();
    await preview.waitForFunction(trail);

    // Every component has its page, and the preview shows the real ones, in the design as it is.
    await openPage('Components', 'Cards');
    for (const frame of [preview, mobile]) await frame.waitForFunction(() => document.querySelector('[data-specimen="cards"] .kz-cards'));
    for (const name of ['Opening', 'Sections', 'Text', 'Buttons', 'Cards', 'Media', 'Finding', 'Forms'])
      assert.equal(await page.locator('.page-link', { hasText: name }).count(), 1, name);
    await preview.waitForFunction((css) => document.getElementById('design').textContent === css, await page.locator('#design').textContent());
    assert.ok(await preview.locator('[data-specimen]').count() >= 1);
    await page.locator('[data-page="cards"] .next').click();
    await page.waitForFunction(() => document.querySelector('.page-link[aria-current="true"]').textContent === 'Media');
    await openPage('Frame', 'Header');
    await preview.waitForFunction(() => document.querySelector('.kz-page'));
    await preview.waitForFunction(() => document.querySelector('.kz-header-slogan')?.textContent === 'Calm and clear');
    const savedFrame = await (async () => {
      await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
      return openFile(tool.path);
    })();
    assert.equal(savedFrame.inputs.header.arrangement, 'C');
    assert.equal(savedFrame.inputs.header['search-surface'], 'tint');
    assert.equal(savedFrame.inputs.footer.upper.surface, 'page');
    assert.equal(savedFrame.project.slogan, 'Calm and clear');

    // A change is saved without being asked.
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved' && document.getElementById('status').dataset.state === 'saved');

    // The grey temperature and a third colour both reach the preview.
    await openPage('Colour', 'The colour scale');
    const greyBand = () => preview.locator('.kz-band[data-konzilo-surface="raised"]').evaluate((node) => getComputedStyle(node).backgroundColor);
    const grey = await greyBand();
    await page.locator('[data-path="inputs.gray-temperature"]').fill('90');
    await preview.waitForFunction((before) => getComputedStyle(document.querySelector('.kz-band[data-konzilo-surface="raised"]')).backgroundColor !== before, grey);
    const thirdCard = preview.locator('.kz-band[data-konzilo-surface="tint-tertiary"]');
    await thirdCard.waitFor({ state: 'hidden' });
    await page.locator('[data-add-colour]').click();
    await page.locator('[data-add-colour]').click();
    await thirdCard.waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-colour-block="tertiary"]').isVisible(), true);
    // Its Surface stands on the same page as the colours.
    assert.equal(await page.locator('[data-surface-case="tint-tertiary"]').isVisible(), true);
    await page.locator('[data-remove-colour="tertiary"]').click();
    await thirdCard.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('[data-colour-block="tertiary"]').isVisible(), false);
    assert.equal(await page.locator('[data-surface-case="tint-tertiary"]').isVisible(), false);

    // The arrow points where the shadow falls.
    await openPage('Shape', 'Shadow');
    await page.locator('[data-path="inputs.shadow.strength"]').fill('48');
    assert.equal(await page.locator('[data-path="inputs.shadow.strength"]').inputValue(), '50', 'it catches at 50');
    await page.locator('[data-path="shadow-direction"]').fill('45');
    assert.equal(await page.locator('[data-dial]').getAttribute('transform'), 'rotate(-45 22 22)');
    assert.match(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--kz-shadow-box')), /^\s*0\.\d+px/);
    await page.locator('[data-path="shadow-direction"]').fill('0');

    // A chosen typeface reaches both frames, with its real italic.
    await openPage('Typography', 'The main typeface');
    await page.locator('[data-font="main"]').selectOption('Lora, Georgia, serif');
    for (const frame of [preview, mobile]) {
      await frame.waitForFunction(() => getComputedStyle(document.body).fontFamily.startsWith('Lora'));
      assert.ok(await frame.evaluate(() => document.fonts.load('italic 16px Lora').then((faces) => faces.some((face) => face.style === 'italic'))));
    }
    await page.locator('[data-font="main"]').selectOption('Mona Sans');

    // Dragging touches only what changed: the logo stays the same element, and so does the picture.
    const stable = (frame) => frame.evaluate(() => {
      window.__stable = { hero: document.querySelector('.kz-hero .kz-band-picture')?.getAttribute('src') };
      window.__mutations = 0;
      new MutationObserver((list) => {
        for (const change of list) if (change.type === 'childList' && change.target.id !== 'design') window.__mutations += 1;
        for (const change of list) if (change.type === 'attributes' && change.attributeName === 'src') window.__mutations += 1;
      }).observe(document, { subtree: true, childList: true, attributes: true });
    });
    await openPage('Shape', 'Corners');
    await stable(preview);
    await stable(mobile);
    await page.locator('[data-path="inputs.corner-profile"]').fill('60');
    await page.locator('[data-path="inputs.corner-profile"]').fill('40');
    await page.locator('[data-path="inputs.corner-profile"]').fill('25');
    await page.waitForTimeout(250);
    assert.equal(await preview.evaluate(() => window.__mutations), 0);
    assert.equal(await mobile.evaluate(() => window.__mutations), 0);

    // Scrolling one end takes the other to the same section.
    const scrolled = await mobile.locator('.kz-footer').evaluate((node) => {
      window.scrollTo({ top: node.getBoundingClientRect().top + scrollY, behavior: 'instant' });
      return scrollY;
    });
    await new Promise((done) => setTimeout(done, 900));
    await mobile.evaluate((top) => window.scrollTo({ top: top - 40, behavior: 'instant' }), scrolled);
    await preview.waitForFunction(() => scrollY > 200);

    // Light and Dark reach the whole interface.
    const interfaceColour = () => page.locator('.menu').evaluate((node) => getComputedStyle(node).backgroundColor);
    const light = await interfaceColour();
    await page.locator('.menu [data-mode="dark"]').click();
    assert.notEqual(await interfaceColour(), light);
    await preview.locator('html[data-konzilo-mode="dark"]').waitFor({ state: 'attached' });
    await page.locator('.menu [data-mode="light"]').click();

    // The divider catches at its best position and goes back to it.
    const divider = page.locator('#divider');
    const drag = async (x) => {
      const box = await divider.boundingBox();
      await page.mouse.move(box.x + 4, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(x, box.y + box.height / 2, { steps: 8 });
      await page.mouse.up();
      return page.locator('.controls').evaluate((node) => node.getBoundingClientRect().width);
    };
    assert.equal(await drag(700), 696);
    assert.equal(await divider.getAttribute('data-optimal'), 'false');
    assert.equal(await drag(552), 540);
    assert.equal(await divider.getAttribute('data-optimal'), 'true');
    await drag(700);
    await divider.dblclick();
    assert.equal(await page.locator('.controls').evaluate((node) => node.getBoundingClientRect().width), 540);

    // The preview can fill the window, or move to a window of its own and come back.
    await page.locator('#full-window').click();
    assert.equal(await page.locator('.controls').isVisible(), false);
    await page.locator('#full-window').click();
    const [second] = await Promise.all([page.context().waitForEvent('page'), page.locator('#own-window').click()]);
    await second.waitForFunction(() => document.querySelector('#preview')?.contentDocument?.querySelector('.kz-card'));
    assert.equal(await page.locator('#preview-pane').isVisible(), false);
    await second.locator('.preview-end [data-mode="dark"]').click();
    await page.waitForFunction(() => document.documentElement.dataset.konziloMode === 'dark');
    await page.locator('.menu [data-mode="light"]').click();
    await second.waitForFunction(() => document.documentElement.dataset.konziloMode === 'light');
    await page.locator('#bring-back').click();
    await page.locator('#preview-pane').waitFor({ state: 'visible' });

    const control = page.locator('[data-path="inputs.corner-profile"]');
    await openPage('Shape', 'Corners');
    await control.scrollIntoViewIfNeeded();
    const held = await control.boundingBox();
    await page.mouse.move(held.x + 8, held.y + held.height / 2);
    await page.mouse.down();
    await page.mouse.move(held.x + held.width * 0.92, held.y + held.height / 2, { steps: 12 });
    await page.mouse.up();
    assert.deepEqual(await control.boundingBox(), held);
    await page.waitForFunction(() => {
      const child = document.querySelector('#preview').contentDocument;
      return parseFloat(child.defaultView.getComputedStyle(child.querySelector('.kz-card')).borderRadius) > 15;
    });
    const response = page.waitForResponse((response) => response.url().endsWith('/api/presentation') && response.request().method() === 'POST');
    await page.locator('#exports-open').click();
    await page.locator('#presentation').click();
    const report = await (await response).json();
    assert.match(report.path, /example-presentation-\d{4}-\d{2}-\d{2}\.zip$/);
    const saved = await openFile(tool.path);
    assert.equal(saved.project.introduction, 'A useful introduction.');
    assert.equal(saved.project.contact.name, 'Design owner');
    assert.equal(saved.project.explanations.colour, 'Chosen for clarity.');
    const served = await fetch(tool.url + '/api/presentation-file').then((response) => response.text());
    assert.match(served, /Chosen for clarity/);
    assert.equal(await page.locator('#notice a').getAttribute('href'), '/api/presentation-file');
    const refused = await fetch(tool.url + '/api/presentation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(refused.status, 403);
    assert.match(await preview.locator('.kz-header-row .kz-header-identity').getAttribute('aria-label'), /Example/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('each role chooses a typeface and turns the axes that typeface has', { timeout: 120000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-window-'));
  // A hero in the display style, so that the preview has a text in it.
  const document = plainDocument();
  document.inputs.hero.type = 'display';
  await saveFile(join(directory, 'role.design.json'), document);
  const tool = await startTool({ designFile: join(directory, 'role.design.json'), port: 0, open: false });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(tool.url);
    await page.waitForFunction(() => document.querySelector('#preview')?.contentDocument?.querySelector('.kz-card'));
    const preview = await (await page.locator('#preview').elementHandle()).contentFrame();
    await page.locator('.chapter', { hasText: 'Typography' }).click();
    const style = (selector, property) => preview.locator(selector).first().evaluate((node, name) => getComputedStyle(node)[name], property);
    const saved = async () => {
      await page.waitForFunction(() => document.querySelector('#status-text').textContent === 'Saved');
      return (await openFile(tool.path)).inputs;
    };
    const drag = (axis, value) => page.locator(`[data-axis="${axis}"]`).evaluate((node, next) => {
      node.value = next;
      node.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    const axes = () => page.locator('[data-axis]').evaluateAll((nodes) => nodes.map((node) => node.dataset.axis));

    // A new design: Mona Sans everywhere, its axes giving display text and labels their look.
    assert.deepEqual(await axes(), ['wght', 'wdth', 'opsz', 'spacing', 'line-height']);
    await page.locator('[data-role-tab="display"]').click();
    assert.equal(await page.locator('[data-axis="wght"]').inputValue(), '260');
    assert.equal(await style('h1[data-konzilo-type="display"]', 'fontStretch'), '112%');
    assert.equal(await style('[data-konzilo-type="label"]', 'fontStretch'), '75%');

    // A slider moves the display text, and stays the same element while it does.
    await page.locator('[data-axis="wght"]').evaluate((node) => { window.__slider = node; });
    await drag('wght', '500');
    assert.equal(await page.locator('[data-axis="wght"]').evaluate((node) => node === window.__slider), true);
    await preview.waitForFunction(() => getComputedStyle(document.querySelector('h1[data-konzilo-type="display"]')).fontWeight === '500');
    assert.equal((await saved()).type.roles.display.weight, 500);
    await page.locator('[data-axis-reset="wght"]').click();
    await preview.waitForFunction(() => getComputedStyle(document.querySelector('h1[data-konzilo-type="display"]')).fontWeight === '600');
    assert.equal((await saved()).type.roles.display.weight, undefined);

    // The letter spacing shows in the specimen as well as in the preview.
    const spacing = () => page.locator('.specimen-name').evaluate((node) => parseFloat(getComputedStyle(node).letterSpacing));
    const tightest = await spacing();
    const held = await page.locator('[data-axis="spacing"]').boundingBox();
    await drag('spacing', '0.3');
    assert.deepEqual(await page.locator('[data-axis="spacing"]').boundingBox(), held, 'the page heading never breaks to push the slider');
    await page.waitForFunction((before) => parseFloat(getComputedStyle(document.querySelector('.specimen-name')).letterSpacing) > before + 1, tightest);
    await preview.waitForFunction(() => parseFloat(getComputedStyle(document.querySelector('h1[data-konzilo-type="display"]')).letterSpacing) > 1);
    await page.locator('[data-axis-reset="spacing"]').click();

    // Another typeface brings its own axes, and settings it has no axis for go.
    await page.locator('[data-font="display"]').selectOption('Roboto Flex');
    await page.waitForFunction(() => document.querySelector('[data-axis="XTRA"]'));
    assert.ok((await axes()).includes('slnt'));
    assert.equal(await page.locator('[data-axis="wdth"]').getAttribute('max'), '151');
    await drag('XTRA', '500');
    await preview.waitForFunction(() => getComputedStyle(document.querySelector('h1[data-konzilo-type="display"]')).fontVariationSettings.includes('XTRA'));
    await page.locator('[data-font="display"]').selectOption('Fraunces, Georgia, serif');
    await page.waitForFunction(() => document.querySelector('[data-axis="SOFT"]'));
    const inputs = await saved();
    assert.equal(inputs.typefaces.display, 'Fraunces, Georgia, serif');
    assert.equal(inputs.type.roles.display.axes?.XTRA, undefined);

    // A display typeface is offered only for the first heading and larger.
    await page.locator('[data-role-tab="heading"]').click();
    assert.equal(await page.locator('[data-font="heading"] option', { hasText: 'Playfair' }).count(), 0);
    await page.locator('[data-role-tab="main"]').click();
    assert.equal(await page.locator('[data-font="main"] option', { hasText: 'Playfair' }).count(), 0);
    assert.equal(await page.locator('[data-font="main"] option', { hasText: 'Red Hat Text' }).count(), 1);

    // The first heading follows either role.
    await page.locator('[data-role-tab="heading-1"]').click();
    assert.equal(await page.locator('[data-font="heading-1"] option', { hasText: 'Playfair' }).count(), 1);
    await page.locator('[data-font="heading-1"]').selectOption('@display');
    await preview.waitForFunction(() => getComputedStyle(document.querySelector('.kz-hero h1')).fontFamily.startsWith('Fraunces'));
    assert.equal((await saved()).type['heading-1-role'], 'display');

    // Labels can take any face, a monospace too, and alternate letters come from the face.
    await page.locator('[data-role-tab="label"]').click();
    assert.equal(await page.locator('[data-set="ss02"]').isChecked(), true);
    await page.locator('[data-font="label"]').selectOption('Geist Mono');
    await preview.waitForFunction(() => getComputedStyle(document.querySelector('[data-konzilo-type="label"]')).fontFamily.includes('Geist Mono'));
    assert.equal((await saved()).typefaces.label, 'Geist Mono');
    await page.locator('[data-font="label"]').selectOption('@monospace');
    await preview.waitForFunction(() => getComputedStyle(document.querySelector('[data-konzilo-type="label"]')).fontFamily.includes('Mona Sans Mono'));
    assert.equal((await saved()).type.label, 'monospace');

    // A breakpoint takes a named scale from a menu or a base typed by hand, and says Custom off the list.
    await page.locator('.page-link', { hasText: 'The type scale' }).click();
    const list = page.locator('[data-ratio="max"]');
    const base = page.locator('[data-line-base="max"]');
    const name = page.locator('[data-line-name="max"]');
    assert.equal(await list.locator('option:not([hidden])').count(), 13);
    await list.selectOption('1.333');
    assert.equal(await base.inputValue(), '1.333');
    assert.equal(await name.textContent(), 'Perfect fourth');
    assert.equal((await saved()).type.ratio.max, 1.333);
    await base.click();
    assert.equal(await base.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), '1.333', 'a click selects the figure, ready to be typed over');
    await page.keyboard.type('1,3');
    await page.keyboard.press('Enter');
    assert.equal(await base.inputValue(), '1.30');
    assert.equal(await name.textContent(), 'Custom');
    assert.equal(await list.evaluate((node) => node.selectedOptions[0].textContent), 'Custom (1.30)');
    assert.equal((await saved()).type.ratio.max, 1.3);
    await base.fill('nonsense');
    await base.press('Enter');
    assert.equal(await base.inputValue(), '1.30', 'what is no number changes nothing');
    await base.fill('1.5');
    await base.press('Escape');
    assert.equal(await base.inputValue(), '1.30', 'Escape takes back what was typed');
    await list.selectOption('1.25');
    assert.equal(await list.locator('option[value="custom"]').evaluate((node) => node.hidden), true);
    assert.equal(await name.textContent(), 'Major third');
    assert.equal((await saved()).type.ratio.max, 1.25);

    // The breakpoints go anywhere on the line, as long as left is not above right, and may share a width.
    const track = await page.locator('[data-line-track]').boundingBox();
    const leftX = (width) => track.x + track.width * (width - 320) / 1600;
    const widthField = (key) => page.locator(`[data-line-px="${key}"]`);
    const breakpoints = async () => (await saved()).type.breakpoints;
    assert.deepEqual(await breakpoints(), { min: 390, max: 1440 });
    await widthField('min').fill('690');
    await widthField('min').press('Enter');
    assert.deepEqual(await breakpoints(), { min: 690, max: 1440 });
    await widthField('min').fill('5000');
    await widthField('min').press('Enter');
    assert.equal(await widthField('min').inputValue(), '1440');
    assert.deepEqual(await breakpoints(), { min: 1440, max: 1440 });
    for (const end of ['min', 'max']) {
      const stack = await page.locator(`[data-stack="${end}"]`).boundingBox();
      const other = await page.locator(`[data-stack="${end === 'min' ? 'max' : 'min'}"]`).boundingBox();
      assert.ok(stack.x + stack.width <= other.x || other.x + other.width <= stack.x, 'the labels of one width stand side by side');
    }
    const atLine = await page.locator('[data-arrow="max"]').boundingBox();
    const dragArrow = async (from, to) => {
      await page.mouse.move(from, atLine.y + atLine.height / 2);
      await page.mouse.down();
      await page.mouse.move(to, atLine.y + atLine.height / 2, { steps: 8 });
      await page.mouse.up();
    };
    await dragArrow(leftX(1440), leftX(1024));
    assert.deepEqual(await breakpoints(), { min: 1024, max: 1440 }, 'dragged left, the left one came along');
    await dragArrow(leftX(1024), leftX(1800));
    assert.deepEqual(await breakpoints(), { min: 1440, max: 1440 }, 'the left one stops at the right one');
    await dragArrow(leftX(1440), leftX(1920));
    assert.deepEqual(await breakpoints(), { min: 1440, max: 1920 }, 'dragged right, the right one came along');
    await page.locator('[data-arrow="max"]').focus();
    await page.keyboard.press('Home');
    assert.deepEqual(await breakpoints(), { min: 1440, max: 1440 }, 'the keys keep the same limit');
    assert.equal(await page.locator('[data-arrow="max"]').evaluate((node) => getComputedStyle(node).outlineStyle + getComputedStyle(node.querySelector('svg')).outlineStyle), 'nonenone', 'an arrow has no focus ring');
    // Name, base and width stay centred on an arrow, also at the very ends of the line.
    await widthField('min').fill('320');
    await widthField('min').press('Enter');
    await widthField('max').fill('1920');
    await widthField('max').press('Enter');
    const centre = async (selector) => {
      const place = await page.locator(selector).boundingBox();
      return place.x + place.width / 2;
    };
    for (const end of ['min', 'max']) {
      const at = await centre(`[data-arrow="${end}"]`);
      for (const part of [`.line-stack[data-stack="${end}"] .line-name`, `[data-line-base="${end}"]`, `[data-line-label="${end}"]`])
        assert.ok(Math.abs(await centre(part) - at) < 1, `${part} on the arrow`);
    }
    await widthField('max').fill('1440');
    await widthField('max').press('Enter');
    await widthField('min').fill('390');
    await widthField('min').press('Enter');
    await breakpoints();

    // The hollow arrow says which width the rows show; it changes nothing in the design.
    const shown = (key) => page.locator(`[data-step-sample="${key}"]`).evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    const wide = await shown('display');
    await widthField('view').fill('390');
    await widthField('view').press('Enter');
    assert.ok(await shown('display') < wide);
    assert.equal(await page.locator('[data-size="lead"]').textContent(), `${Math.round(await shown('lead'))} px`);
    await widthField('view').fill('1440');
    await widthField('view').press('Enter');

    // However large the scale, a sample keeps its true size and its row its height, and a step leaves the button under the pointer.
    const rowOf = (key) => page.locator('.step', { has: page.locator(`[data-step-sample="${key}"]`) });
    const rowsBefore = await Promise.all(['display', 'heading-1', 'heading-2'].map(async (key) => (await rowOf(key).boundingBox()).height));
    await page.locator('[data-ratio="min"]').selectOption('1.25');
    await list.selectOption('1.5');
    await page.waitForFunction(() => parseFloat(getComputedStyle(document.querySelector('[data-step-sample="display"]')).fontSize) > 150);
    for (const [index, key] of ['display', 'heading-1', 'heading-2'].entries()) {
      const [font, height] = await page.locator(`[data-step-sample="${key}"]`).evaluate((node) => [parseFloat(getComputedStyle(node).fontSize), node.getBoundingClientRect().height]);
      assert.ok(font > height, `${key}: larger than its row, at ${font} in ${height}`);
      assert.equal((await rowOf(key).boundingBox()).height, rowsBefore[index], key);
    }
    const plus = page.locator('[data-step="heading-1"][data-delta="1"]');
    await plus.scrollIntoViewIfNeeded();
    const before = await plus.boundingBox();
    await plus.click();
    await page.waitForTimeout(200);
    assert.deepEqual(await plus.boundingBox(), before);

    // What it saved is a design Konzilo takes in.
    judgeDesign(JSON.parse(await readFile(tool.path, 'utf8')));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('the menu never runs its two parts together, and a restarted tool keeps the work in a window', { timeout: 180000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-window-'));
  const path = join(directory, 'one.design.json');
  const other = join(directory, 'other.design.json');
  const browser = await chromium.launch();
  try {
    const first = await startTool({ designFile: path, port: 0, open: false });
    const port = first.server.address().port;
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.goto(first.url);
    await page.locator('.chapter', { hasText: 'Shape' }).click();
    await page.locator('.page-link', { hasText: 'Corners' }).click();

    // Words in the status take room only where there is room: here the dot says it, and the row stays as it is.
    const apart = () => page.evaluate(() => {
      const [row] = document.querySelectorAll('.menu-row');
      const left = document.getElementById('chapters').getBoundingClientRect();
      const right = row.querySelector('.menu-end').getBoundingClientRect();
      const inside = [...document.querySelectorAll('#chapters .chapter')].every((button) => button.getBoundingClientRect().right <= right.left + 0.5);
      return { inside, separate: left.right <= right.left + 0.5, height: row.getBoundingClientRect().height };
    });
    const oneLine = await apart();
    assert.deepEqual([oneLine.inside, oneLine.separate], [true, true]);
    await page.evaluate(() => {
      document.getElementById('status').dataset.state = 'error';
      document.getElementById('status-text').textContent = 'A long message about the save';
    });
    const withWords = await apart();
    assert.deepEqual([withWords.inside, withWords.separate], [true, true]);
    assert.equal(withWords.height, oneLine.height, 'the row keeps its height');
    await page.evaluate(() => {
      document.getElementById('status').dataset.state = 'saved';
      document.getElementById('status-text').textContent = 'Saved';
    });

    await first.close();
    const second = await startTool({ designFile: path, port, open: false });
    const corners = page.locator('[data-path="inputs.corner-profile"]');
    await corners.fill('40');
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved' && document.getElementById('status').dataset.state === 'saved');
    await page.waitForTimeout(100);
    assert.equal((await openFile(path)).inputs['corner-profile'], 40, 'the new session took over');
    await second.close();

    const third = await startTool({ designFile: other, port, open: false });
    const untouched = await readFile(other, 'utf8');
    await corners.fill('60');
    await page.waitForFunction(() => document.getElementById('status').dataset.state === 'error');
    assert.match(await page.locator('#notice').textContent(), /another design open/);
    assert.equal(await readFile(other, 'utf8'), untouched, 'another design is not overwritten');
    assert.equal((await openFile(path)).inputs['corner-profile'], 40);
    await third.close();
  } finally {
    await browser.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('the tool makes a missing file, writes nothing on opening, and backs up once before the first change', { timeout: 120000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'konzilo-window-'));
  const path = join(directory, 'name.design.json');
  const backup = join(directory, 'name.design.bak.json');
  const browser = await chromium.launch();
  try {
    const first = await startTool({ designFile: path, port: 0, open: false });
    assert.equal(first.created, true);
    const original = await readFile(path, 'utf8');
    await assert.rejects(readFile(backup, 'utf8'), { code: 'ENOENT' });
    const taken = first.server.address().port;
    await assert.rejects(startTool({ designFile: path, port: taken, open: false }), /Port \d+ is in use/);
    await first.close();

    const tool = await startTool({ designFile: path, port: 0, open: false });
    try {
      assert.equal(tool.created, false);
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      await page.goto(tool.url);
      await page.waitForFunction(() => document.querySelector('#preview')?.contentDocument?.querySelector('.kz-card'));
      await page.waitForTimeout(800);
      assert.equal(await readFile(path, 'utf8'), original);
      await assert.rejects(readFile(backup, 'utf8'), { code: 'ENOENT' });

      const change = async (text) => {
        await page.locator('[data-path="project.introduction"]').fill(text);
        await page.waitForFunction(() => document.querySelector('#status-text').textContent === 'Saved');
      };
      await change('First change.');
      assert.equal(await readFile(backup, 'utf8'), original);
      assert.equal((await openFile(path)).project.introduction, 'First change.');
      await change('Second change.');
      assert.equal(await readFile(backup, 'utf8'), original);
      assert.equal((await openFile(path)).project.introduction, 'Second change.');
    } finally {
      await tool.close();
    }
  } finally {
    await browser.close();
    await rm(directory, { recursive: true, force: true });
  }
});
