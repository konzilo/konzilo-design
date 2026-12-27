// The left side of the tool in a real browser: nothing moves there when a control is pressed, the
// pages keep one order and one menu, every control says what it does and shows what the model holds.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright-core';
import { openFile } from '../tool/design.js';
import { startTool } from '../tool/server.js';
import { contrast, derive, rgbToHex } from '../src/generator/index.js';
import { pageWidths, SKETCH_WINDOWS } from '../presentation/page-sketch.js';
import { failContrastOn, failingColour } from './helpers/failing-contrast.js';
import { writePlainDesign } from './helpers/plain-design.js';

let directory;
let path;
let tool;
let browser;
let STEP_ROWS;
let SCALE_ROWS;
let CHAPTERS;
before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'konzilo-controls-'));
  path = join(directory, 'controls.design.json');
  await writePlainDesign(path);
  tool = await startTool({ designFile: path, port: 0, open: false });
  browser = await chromium.launch();
  // The tool's own lists, as the browser has them: the module's imports only resolve there.
  const page = await browser.newPage();
  await page.goto(tool.url);
  ({ STEP_ROWS, SCALE_ROWS, CHAPTERS } = await page.evaluate(async () => {
    const pages = await import('/tool/pages.js');
    return { STEP_ROWS: pages.STEP_ROWS, SCALE_ROWS: pages.SCALE_ROWS, CHAPTERS: pages.CHAPTERS };
  }));
  await page.close();
}, { timeout: 180000 });
after(async () => {
  await browser?.close();
  await tool?.close();
  await rm(directory, { recursive: true, force: true });
});

const STORE = 'konzilo-tool-ui';
async function opened({ width = 1440, height = 900, stored, engine = browser } = {}) {
  const context = await engine.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  await failContrastOn(page);
  if (stored) await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [STORE, JSON.stringify(stored)]);
  await page.goto(tool.url);
  await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
  // A typeface arriving late changes widths, which is not what is measured here.
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const pagesOf = () => CHAPTERS.flatMap(([chapter, pages]) => pages.map((id) => [chapter, id]));
async function turnTo(page, chapter, id) {
  await page.locator(`.chapter[data-chapter="${chapter}"]`).click();
  await page.locator(`.page-link[data-go="${id}"]`).click();
}
const settled = (page) => page.waitForFunction(() => document.getElementById('status').dataset.state === 'saved');
// A turn of the page's own timers, waited for in the page, so that a timer the page set before it with a delay no
// longer than `ms` has run, however late a loaded machine runs them: a step of the history closes on a timer of no
// delay, and a change waits for a pause before it is saved. The load these waits are proved under is in
// test/helpers/settle.js.
const turn = (page, ms = 0) => page.evaluate((ms) => new Promise((done) => setTimeout(done, ms)), ms);
const onDisk = async () => openFile(path);

// Where every control on the shown page stands, in the document rather than on the screen.
const controlsNow = (page) => page.evaluate(() => {
  const host = document.querySelector('#form > [data-page]:not([hidden])');
  const scroll = document.getElementById('document').scrollTop;
  const name = (node, index) => {
    const { path: p, step, delta, ratio, lineBase, linePx, arrow, go } = node.dataset;
    return p ?? (step && `${step} ${delta}`) ?? (ratio && `menu ${ratio}`) ?? (lineBase && `base ${lineBase}`) ?? (linePx && `width ${linePx}`) ?? (arrow && `arrow ${arrow}`) ?? (go && `next ${go}`) ?? `${node.tagName} ${index}`;
  };
  return Object.fromEntries([...host.querySelectorAll('button, input:not([type="file"]), select, textarea, [role="slider"]')]
    .filter((node) => node.getClientRects().length)
    .map((node, index) => {
      const box = node.getBoundingClientRect();
      return [name(node, index), [box.left, box.top + scroll, box.width, box.height].map((value) => Math.round(value * 10) / 10)];
    }));
});
function assertStill(before, now, what, own = []) {
  assert.deepEqual(Object.keys(now).sort(), Object.keys(before).sort(), what);
  for (const [key, place] of Object.entries(before)) {
    if (own.includes(key)) continue;
    assert.ok(place.every((value, index) => Math.abs(value - now[key][index]) <= 0.5), `${what}: ${key} went from ${place} to ${now[key]}`);
  }
}

test('on the type scale nothing moves, whichever control is pressed or dragged to whichever end, and the samples keep their true size', { timeout: 180000 }, async () => {
  const page = await opened();
  await turnTo(page, 'typography', 'type-scale');
  await page.waitForFunction(() => document.querySelector('[data-arrow="min"]').style.left);
  const start = await controlsNow(page);
  const rows = () => page.locator('[data-page="type-scale"] .step').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
  assert.deepEqual(await rows(), SCALE_ROWS.map(([, , height]) => height * 16));
  // Body text stands in the table as the base, step 0, between the lead and small text, with nothing to press.
  const names = await page.locator('[data-page="type-scale"] .step-name').allTextContents();
  assert.deepEqual(names.slice(names.indexOf('Lead'), names.indexOf('Lead') + 3), ['Lead', 'Body', 'Small']);
  const body = page.locator('.step', { has: page.locator('[data-step-sample="body"]') });
  assert.equal(await body.locator('button').count(), 0);
  assert.equal(await body.locator('[data-step-value="body"]').textContent(), '0');
  const samplesTrue = async (what) => {
    for (const [key] of SCALE_ROWS) {
      const shown = Number.parseInt(await page.locator(`[data-size="${key}"]`).textContent());
      const real = await page.locator(`[data-step-sample="${key}"]`).evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));
      assert.equal(Math.round(real), shown, `${what}: ${key} is shown at the size it says`);
    }
  };
  await samplesTrue('as it starts');
  // At the design's own sizes every sample stands whole in its row.
  for (const [key] of SCALE_ROWS) {
    const [text, row] = await page.locator(`[data-step-sample="${key}"]`).evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return [range.getBoundingClientRect().height, node.getBoundingClientRect().height];
    });
    assert.ok(text <= row, `${key} takes ${text} in a row of ${row}`);
  }
  const still = async (what, own) => {
    assertStill(start, await controlsNow(page), what, own);
    assert.deepEqual(await rows(), SCALE_ROWS.map(([, , height]) => height * 16), what);
  };
  const drag = async (locator, targets, what, own) => {
    const box = await locator.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    for (const x of targets) {
      await page.mouse.move(x, box.y + box.height / 2, { steps: 4 });
      await still(`${what}, held at ${x}`, own);
      await samplesTrue(`${what}, held at ${x}`);
    }
    await page.mouse.up();
    await still(`${what}, let go`, own);
  };

  // The two body sizes, by the pointer, to both ends and held there.
  for (const end of ['min', 'max']) {
    const slider = page.locator(`[data-path="inputs.type.body-size.${end}"]`);
    const box = await slider.boundingBox();
    await drag(slider, [box.x - 40, box.x + box.width + 40], `body ${end}`);
    assert.equal(await slider.inputValue(), await slider.getAttribute('max'));
    await page.locator('#undo').click();
  }

  // Each stepper, pressed all the way in both directions, by the pointer for the largest and as fast as the rest allow.
  const plus = page.locator('[data-step="display"][data-delta="1"]');
  await plus.click();
  await still('display one step up');
  for (const [key] of STEP_ROWS) {
    for (const delta of [1, -1]) {
      const pressed = await page.evaluate(([style, way]) => {
        const button = document.querySelector(`[data-step="${style}"][data-delta="${way}"]`);
        let count = 0;
        while (!button.disabled && count < 30) {
          button.click();
          count += 1;
        }
        return count;
      }, [key, delta]);
      await still(`${key} ${delta > 0 ? 'up' : 'down'} ${pressed} steps`);
      await samplesTrue(`${key} ${delta > 0 ? 'up' : 'down'}`);
      if (key === 'display' && delta > 0) assert.notEqual(await page.locator('#scale-warning').textContent(), '', 'the warning has come, and moved nothing');
    }
  }

  // The named scales at both ends, and a base of no name.
  for (const end of ['min', 'max']) {
    for (const value of ['1.067', '2']) {
      await page.locator(`[data-ratio="${end}"]`).selectOption(value);
      await still(`menu ${end} on ${value}`);
    }
    for (const typed of ['1', '2', '1.173']) {
      await page.locator(`[data-line-base="${end}"]`).fill(typed);
      await page.keyboard.press('Enter');
      await still(`base ${end} typed ${typed}`);
    }
    assert.equal(await page.locator(`[data-line-name="${end}"]`).textContent(), 'Custom');
    await page.locator(`[data-ratio="${end}"]`).selectOption('1.414');
    await still(`menu ${end} on the longest name`);
    await page.locator(`[data-ratio="${end}"]`).selectOption(end === 'min' ? '1.067' : '1.125');
    await turn(page);
    await still(`menu ${end} back`);
  }

  // The arrows, each to both ends of the line. Only an arrow's own labels go with it, even past where they would meet.
  const line = await page.locator('[data-line-track]').boundingBox();
  const lineEnds = [line.x - 40, line.x + line.width + 40];
  const ownOf = (end) => [`arrow ${end}`, `base ${end}`, `menu ${end}`, `width ${end}`];
  await drag(page.locator('[data-arrow="min"]'), lineEnds, 'left arrow', ownOf('min'));
  await page.locator('#undo').click();
  await page.locator('[data-arrow="view"]').evaluate((node) => node.focus());
  await drag(page.locator('[data-arrow="view"]'), lineEnds, 'width shown', ['arrow view', 'width view']);
  await page.locator('[data-line-px="view"]').fill('1440');
  await page.keyboard.press('Enter');
  await drag(page.locator('[data-arrow="max"]'), lineEnds, 'right arrow', ownOf('max'));
  await page.locator('#undo').click();

  // The widths typed: the same again.
  await page.locator('[data-line-px="min"]').fill('1400');
  await page.keyboard.press('Enter');
  await still('left width typed', ownOf('min'));
  await page.locator('#undo').click();
  await page.locator('[data-line-px="max"]').fill('1400');
  await page.keyboard.press('Enter');
  await still('right width typed', ownOf('max'));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('what a setting does to a sample or a typeface moves nothing below it on the other pages either', { timeout: 60000 }, async () => {
  const page = await opened();
  const toEnds = async (selector, what) => {
    const start = await controlsNow(page);
    const slider = page.locator(selector);
    const value = await slider.inputValue();
    for (const end of ['min', 'max']) {
      await slider.evaluate((node, name) => {
        node.value = node[name];
        node.dispatchEvent(new Event('input', { bubbles: true }));
      }, end);
      assertStill(start, await controlsNow(page), `${what} at its ${end}`);
    }
    await slider.evaluate((node, was) => {
      node.value = was;
      node.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
  };
  await turnTo(page, 'space', 'space');
  await toEnds('[data-path="inputs.density-profile"]', 'density');
  await turnTo(page, 'space', 'corners');
  await toEnds('[data-path="inputs.frame.width"]', 'the frame');
  await toEnds('[data-path="inputs.corner-profile"]', 'the corners');
  await turnTo(page, 'typography', 'main-typeface');
  for (const role of ['main', 'display', 'label']) {
    await page.locator(`[data-role-tab="${role}"]`).click();
    await toEnds('[data-axis="spacing"]', `the spacing of ${role}`);
    await toEnds('[data-axis="wght"]', `the weight of ${role}`);
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('every chapter\'s page runs heading, controls, explanation and next, and the first page does too', { timeout: 60000 }, async () => {
  const page = await opened();
  for (const [index, [, id]] of pagesOf().entries()) {
    const order = await page.locator(`[data-page="${id}"]`).evaluate((host) => [...host.children].map((node) => node.className.split(' ')[0]));
    assert.equal(order[0], 'page-head', id);
    const last = pagesOf().length - 1;
    if (index < last) assert.equal(order.at(-1), 'next', `${id} ends with the way on`);
    const firstWhy = order.indexOf('why');
    if (firstWhy >= 0) assert.ok(order.slice(firstWhy).every((name) => name === 'why' || name === 'next'), `${id}: an explanation comes after the controls and examples: ${order}`);
  }
  await page.locator('[data-page="start"] .next').click();
  assert.equal(await page.locator('#form > [data-page]:not([hidden])').getAttribute('data-page'), 'colour-scale');
  await page.context().close();
});

test('the Surfaces stand where the colours are set, follow Light and Dark, and a colour moves nothing there', { timeout: 60000 }, async () => {
  assert.deepEqual(CHAPTERS.find(([chapter]) => chapter === 'colour')[1], ['colour-scale']);
  // A window that remembers the page the Surfaces had opens where they are now.
  const page = await opened({ stored: { page: 'colour-together' } });
  const shown = page.locator('#form > [data-page]:not([hidden])');
  assert.equal(await shown.getAttribute('data-page'), 'colour-scale');
  assert.equal(await page.locator('.page-link').count(), 1, 'the chapter has one page');
  const order = await shown.locator('.colour-sets > *').evaluateAll((nodes) => nodes.map((node) => node.className));
  assert.deepEqual(order, ['colour-work', 'colour-together'], 'the colours, then what they make');
  const figures = () => page.locator('[data-surface-fine="page"] [data-ratio]').allTextContents();
  const light = await figures();
  assert.ok(light.every((figure) => /^\d+\.\d$/.test(figure)), light.join(' '));
  const background = () => page.locator('[data-surface-case="page"] .surface-tile').evaluate((node) => getComputedStyle(node).backgroundColor);
  const lightBackground = await background();
  // The words of the button on each are the button's, and not the link's beside it, once its colours have come to rest.
  await page.waitForFunction(() => [...document.querySelectorAll('.surface-tile .kz-action')].every((button) => !button.getAnimations().length));
  for (const [surface, ...colours] of await page.locator('.surface-tile').evaluateAll((tiles) => tiles.map((tile) => {
    const { color, backgroundColor } = getComputedStyle(tile.querySelector('.kz-action'));
    return [tile.dataset.konziloSurface, color, backgroundColor];
  }))) {
    const [words, ground] = colours.map((colour) => rgbToHex(colour.match(/[\d.]+/g).slice(0, 3).map((part) => part / 255)));
    assert.ok(contrast(words, ground) >= 4.5, `${surface}: ${words} on ${ground}`);
  }
  await page.locator('[data-mode="dark"]').first().click();
  assert.notDeepEqual(await figures(), light, 'the ratios of the mode shown');
  assert.notEqual(await background(), lightBackground);
  await page.locator('[data-mode="light"]').first().click();
  assert.deepEqual(await figures(), light);

  // The ratios change with the colour, and nothing on the page moves for it, the explanation and the way on included.
  const hex = page.locator('[data-hex="primary"]');
  const good = await hex.inputValue();
  const temperature = page.locator('[data-path="inputs.gray-temperature"]');
  const warmth = await temperature.inputValue();
  const set = (slider, value) => slider.evaluate((node, to) => {
    node.value = to in node ? node[to] : to;
    node.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  const start = await controlsNow(page);
  for (const path of ['lch.primary.H', 'lch.primary.L', 'inputs.gray-temperature']) {
    for (const end of ['min', 'max']) {
      await set(page.locator(`[data-path="${path}"]`), end);
      assertStill(start, await controlsNow(page), `${path} at its ${end}`);
    }
  }
  assert.notDeepEqual(await figures(), light);
  await set(temperature, warmth);
  await hex.fill(good);
  await settled(page);
  assert.deepEqual(await figures(), light);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a further colour brings its plates to every Surface choice and takes them along when it goes, none disabled', { timeout: 60000 }, async () => {
  const page = await opened();
  await turnTo(page, 'colour', 'colour-scale');
  const choices = (path) => page.locator(`[data-path="inputs.${path}"]`).evaluate((select) => ({ value: select.value, options: [...select.options].map((option) => option.value), disabled: [...select.options].filter((option) => option.disabled).length }));
  const add = () => page.locator('[data-add-colour]').click();
  // A design of one colour offers no other colour's plates.
  assert.equal((await onDisk()).inputs['brand-colors'].secondary, undefined);
  assert.deepEqual((await choices('footer.upper.surface')).options, ['page', 'raised', 'tint', 'brand', 'inverse']);
  await add();
  await settled(page);
  for (const [path, offered] of [['header.surface', ['page', 'brand', 'brand-secondary']], ['header.search-surface', ['page', 'raised', 'tint', 'brand', 'inverse', 'tint-secondary', 'brand-secondary']],
    ['footer.upper.surface', ['page', 'raised', 'tint', 'brand', 'inverse', 'tint-secondary', 'brand-secondary']], ['hero.surface', ['none', 'page', 'raised', 'tint', 'brand', 'inverse', 'tint-secondary', 'brand-secondary', 'accent', 'accent-secondary']]]) {
    const now = await choices(path);
    assert.deepEqual(now.options, offered, path);
    assert.equal(now.disabled, 0, `${path}: nothing disabled`);
  }
  // Its plates on the colour page, and a choice of one reaches the file.
  for (const kind of ['tint-secondary', 'brand-secondary', 'accent-secondary']) assert.equal(await page.locator(`[data-surface-case="${kind}"]`).isVisible(), true, kind);
  // The footer's page is another page, so its select is chosen as the browser would.
  await page.locator('[data-path="inputs.footer.upper.surface"]').evaluate((select) => {
    select.value = 'brand-secondary';
    for (const type of ['input', 'change']) select.dispatchEvent(new Event(type, { bubbles: true }));
  });
  assert.equal((await onDiskSoon(page)).inputs.footer.upper.surface, 'brand-secondary');
  // Removed, the colour takes its plates along, and the choice turns to the primary's kind it repeated.
  await page.locator('[data-remove-colour="secondary"]').click();
  assert.equal((await onDiskSoon(page)).inputs.footer.upper.surface, 'brand');
  assert.deepEqual(await choices('footer.upper.surface'), { value: 'brand', options: ['page', 'raised', 'tint', 'brand', 'inverse'], disabled: 0 });
  assert.equal(await page.locator('[data-surface-case="brand-secondary"]').isVisible(), false);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a design with a second colour chooses which colour takes accents and focus, offered only with that colour and reset when it goes', { timeout: 60000 }, async () => {
  const page = await opened();
  await turnTo(page, 'colour', 'colour-scale');
  const control = page.locator('[data-path="inputs.accent-color"]');
  const job = page.locator('[data-colour-block="secondary"] .colour-job');
  // A design of one colour has nothing to choose.
  assert.equal((await onDisk()).inputs['brand-colors'].secondary, undefined);
  assert.equal(await control.isVisible(), false);
  await page.locator('[data-add-colour]').click();
  await settled(page);
  assert.equal(await control.isVisible(), true);
  assert.equal(await control.isDisabled(), false);
  assert.deepEqual(await control.evaluate((select) => [...select.options].map((option) => [option.value, option.textContent, option.disabled])), [['default', 'Secondary', false], ['primary', 'Primary', false]]);
  assert.equal(await control.inputValue(), 'default');
  assert.match(await job.textContent(), /^Accents and focus/);
  await control.selectOption('primary');
  assert.equal((await onDiskSoon(page)).inputs['accent-color'], 'primary');
  assert.doesNotMatch(await job.textContent(), /Accents and focus/);
  // The shadow in the second colour, chosen as the browser would, since its page is another.
  const shadowColour = page.locator('[data-path="inputs.shadow.color"]');
  await shadowColour.evaluate((select) => {
    select.value = 'secondary';
    for (const type of ['input', 'change']) select.dispatchEvent(new Event(type, { bubbles: true }));
  });
  assert.equal((await onDiskSoon(page)).inputs.shadow.color, 'secondary');
  // Removed, the second colour takes the choice along, and every control that named it shows its default.
  await page.locator('[data-remove-colour="secondary"]').click();
  const saved = await onDiskSoon(page);
  assert.equal(saved.inputs['accent-color'], 'default');
  assert.equal(saved.inputs.shadow.color, 'default');
  assert.equal(await control.isVisible(), false);
  assert.equal(await shadowColour.inputValue(), 'default');
  assert.equal(await control.inputValue(), 'default');
  // Added again, it starts from the rank.
  await page.locator('[data-add-colour]').click();
  await settled(page);
  assert.equal(await control.inputValue(), 'default');
  assert.match(await job.textContent(), /^Accents and focus/);
  await page.locator('[data-remove-colour="secondary"]').click();
  await settled(page);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the menu has one height on every page at any pane width, and a page\'s heading always stands in the same place', { timeout: 180000 }, async () => {
  const widths = [[1040, 490], [1440, 540], [1900, 700], [1900, 1000]];
  for (const [window, pane] of widths) {
    const page = await opened({ width: window, stored: { controls: pane, atOptimal: false } });
    assert.equal(await page.locator('.controls').evaluate((node) => node.offsetWidth), pane);
    const seen = new Map();
    const links = new Map();
    for (const [chapter, id] of pagesOf()) {
      await turnTo(page, chapter, id);
      const place = await page.evaluate((shown) => {
        const box = (node) => node.getBoundingClientRect();
        return {
          menu: box(document.querySelector('.menu')).height,
          heading: box(document.querySelector(`[data-page="${shown}"] h1`)).top,
          export: box(document.getElementById('design-md')).top,
          firstLink: box(document.querySelector('.page-link')).top,
        };
      }, id);
      const lines = await page.locator('.page-link').evaluateAll((nodes) => new Set(nodes.map((node) => node.getBoundingClientRect().top)).size);
      assert.ok(lines <= 2, `${id} at ${pane}: ${lines} lines of links`);
      seen.set(JSON.stringify(place), id);
      // Becoming current wraps nothing: each link stays where it was and as wide.
      const boxes = await page.locator('.page-link').evaluateAll((nodes) => JSON.stringify(nodes.map((node) => {
        const { left, top, width } = node.getBoundingClientRect();
        return [left, top, width];
      })));
      links.set(chapter, (links.get(chapter) ?? new Set()).add(boxes));
    }
    assert.equal(seen.size, 1, `at ${pane}: ${[...seen.keys()].join(' ')}`);
    for (const [chapter, boxes] of links) assert.equal(boxes.size, 1, `${chapter} at ${pane}`);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
  // The panes one above the other, in a small window, hold to it as well.
  for (const window of [800, 600]) {
    const page = await opened({ width: window });
    const places = new Set();
    for (const [chapter, id] of pagesOf()) {
      await turnTo(page, chapter, id);
      places.add(await page.evaluate((shown) => {
        document.scrollingElement.scrollTop = 0;
        return document.querySelector(`[data-page="${shown}"] h1`).getBoundingClientRect().top;
      }, id));
    }
    assert.equal(places.size, 1, `in a window of ${window}: ${[...places]}`);
    await page.context().close();
  }
  // A setting that fails the contrast check shows its status in the menu, and that takes no height either.
  for (const width of [1040, 1440, 1900]) {
    const page = await opened({ width, stored: width === 1900 ? { controls: 700, atOptimal: false } : undefined });
    await turnTo(page, 'colour', 'colour-scale');
    const before = await page.locator('.menu').evaluate((node) => node.offsetHeight);
    const chapters = () => page.locator('.chapter').evaluateAll((nodes) => new Set(nodes.map((node) => node.getBoundingClientRect().top)).size);
    await page.locator('[data-hex="primary"]').fill(failingColour);
    await page.waitForFunction(() => document.getElementById('status').dataset.state === 'error');
    assert.equal(await page.locator('.menu').evaluate((node) => node.offsetHeight), before);
    assert.equal(await chapters(), 1);
    // With room for them, the words are there.
    if (width === 1900) assert.equal(await page.locator('#status-text').evaluate((node) => node.getBoundingClientRect().width > 20), true);
    await page.locator('#undo').click();
    await settled(page);
    await page.context().close();
  }
});

test('every control has a tooltip, and turning pages leaves none behind', { timeout: 60000 }, async () => {
  const page = await opened();
  const bare = () => page.evaluate(() => [...document.querySelectorAll('#tool button, #tool input:not([type="file"]), #tool select, #tool textarea, #tool [role="slider"]')]
    // What is only a sample of a component is not a control of the tool, and the exports say what they are where they stand.
    .filter((node) => !node.closest('[inert], .surface-tile, #exports'))
    .filter((node) => !document.getElementById(node.closest('[data-g-tooltip]')?.dataset.gTooltip)?.textContent.trim())
    .map((node) => node.outerHTML.slice(0, 80)));
  for (const [chapter] of CHAPTERS) {
    await page.locator(`.chapter[data-chapter="${chapter}"]`).click();
    assert.deepEqual(await bare(), [], chapter);
  }
  await turnTo(page, 'typography', 'main-typeface');
  await page.locator('[data-role-tab="main"]').click();
  assert.ok(await page.locator('[data-axes] [data-set]').count() > 0, 'the typeface has alternate letters');
  assert.deepEqual(await bare(), []);
  const shows = async (locator, words) => {
    await page.mouse.move(0, 0);
    await locator.hover();
    assert.match(await page.locator('.g-control-tip:not([hidden])').textContent(), words);
  };
  await shows(page.locator('.page-link[data-go="type-scale"]'), /The type scale/);
  await shows(page.locator('[data-page="main-typeface"] .next'), /next page: The type scale/);
  // On the words beside the box as well as on the box.
  await shows(page.locator('[data-axes] .axis-sets label').first(), /alternate/);
  await shows(page.locator('[data-axes] [data-set]').first(), /alternate/);
  await page.locator('[data-axes] [data-set]').first().focus();
  assert.match(await page.locator('.g-control-tip:not([hidden])').textContent(), /alternate/);
  // The notice's own button, and the real-size button, whose words follow what it does.
  await shows(page.locator('#fit'), /Scaled so the whole page fits/);
  await page.locator('#fit').click();
  await shows(page.locator('#fit'), /Real size/);
  await page.locator('#fit').click();

  const count = () => page.locator('.g-control-tip').count();
  const tips = await count();
  for (const [chapter] of [...CHAPTERS, ...CHAPTERS]) await page.locator(`.chapter[data-chapter="${chapter}"]`).click();
  for (const role of ['heading', 'label', 'main']) {
    await turnTo(page, 'typography', 'main-typeface');
    await page.locator(`[data-role-tab="${role}"]`).click();
  }
  assert.equal(await count(), tips);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a label stands as far above its control on every page, and group titles and fields keep one size', { timeout: 60000 }, async () => {
  const page = await opened();
  const gaps = [];
  for (const [chapter, id] of pagesOf()) {
    await turnTo(page, chapter, id);
    const found = await page.evaluate((shown) => {
      const host = document.querySelector(`[data-page="${shown}"]`);
      const shownNodes = (selector) => [...host.querySelectorAll(selector)].filter((node) => node.getClientRects().length);
      const textBottom = (node) => {
        const range = document.createRange();
        range.selectNode(node);
        return range.getBoundingClientRect().bottom;
      };
      return {
        gaps: shownNodes('.field').map((field) => textBottom(field.firstChild) - field.lastElementChild.getBoundingClientRect().top),
        titles: shownNodes('.setting-title').map((node) => {
          const style = getComputedStyle(node);
          return `${style.fontSize} ${style.fontWeight}`;
        }),
        heights: shownNodes('.input, .choice select').filter((node) => !node.closest('.small')).map((node) => node.getBoundingClientRect().height),
      };
    }, id);
    for (const gap of found.gaps) gaps.push(gap);
    for (const title of found.titles) assert.equal(title, '13px 600', id);
    for (const height of found.heights) assert.equal(height, 34, id);
  }
  assert.ok(gaps.length > 15, `${gaps.length} labels`);
  assert.equal(new Set(gaps.map((gap) => Math.round(gap))).size, 1, `gaps of ${[...new Set(gaps)]}`);
  await page.context().close();
});

test('the identity has its four controls besides the logo\'s height, none disabled, nothing on the left moves, and the header and footer follow live', { timeout: 120000 }, async () => {
  const page = await opened();
  await turnTo(page, 'frame', 'header');
  const preview = await (await page.locator('#preview').elementHandle()).contentFrame();
  const control = (key) => page.locator(`[data-path="inputs.header.${key}"]`);
  for (const gone of ['brand-align', 'identity-axis', 'identity-align']) assert.equal(await control(gone).count(), 0, `${gone} has gone`);
  const options = (key) => control(key).locator('option').allTextContents();
  assert.deepEqual(await options('identity'), ['Logo', 'Name', 'Logo and name']);
  assert.deepEqual(await options('brand-axis'), ['Side by side', 'Stacked']);
  assert.deepEqual(await options('slogan-place'), ['Beside', 'Below']);
  await page.locator('[data-path="project.slogan"]').fill('Calm and clear');
  await preview.waitForFunction(() => document.querySelector('.kz-header-slogan')?.textContent === 'Calm and clear');
  const start = await controlsNow(page);
  const before = await preview.evaluate(() => {
    window.keptFooter = document.querySelector('.kz-footer');
    return !!window.keptFooter;
  });
  assert.ok(before);
  for (const [identity, logo, name] of [['logo', true, false], ['name', false, true], ['both', true, true]]) {
    for (const place of ['beside', 'below']) {
      for (const axis of ['row', 'column']) {
        await control('identity').selectOption(identity);
        await control('slogan-place').selectOption(place);
        await control('brand-axis').selectOption(axis);
        const what = `${identity} ${place} ${axis}`;
        await preview.waitForFunction(([i, p, a, hasLogo, hasName]) => {
          const link = document.querySelector('.kz-header-identity');
          const a1 = document.querySelector('.kz-footer [data-konzilo-cell="a1"] .kz-brand');
          return link.dataset.konziloSloganPlace === p && link.querySelector('.kz-brand').dataset.konziloAxis === a && !!link.querySelector('.kz-brand-logo') === hasLogo && !!link.querySelector('.kz-brand-name') === hasName && a1?.dataset.konziloAxis === a && !!a1.querySelector('.kz-brand-logo') === hasLogo && !!a1.querySelector('.kz-brand-name') === hasName;
        }, [identity, place, axis, logo, name]);
        assertStill(start, await controlsNow(page), what);
        for (const key of ['identity', 'brand-axis', 'slogan-place']) assert.equal(await control(key).isDisabled(), false, what);
        assert.equal(await page.locator('[data-path="project.slogan"]').isDisabled(), false, what);
        const seen = await preview.evaluate(() => {
          const rect = (selector) => { const box = document.querySelector(selector)?.getBoundingClientRect(); return box && { left: box.left, right: box.right, top: box.top, bottom: box.bottom, middle: (box.top + box.bottom) / 2 }; };
          const brand = document.querySelector('.kz-header-identity .kz-brand');
          return {
            sameFooter: document.querySelector('.kz-footer') === window.keptFooter,
            slogan: rect('.kz-header-slogan'),
            brand: rect('.kz-header-identity .kz-brand'),
            name: rect('.kz-header-identity .kz-brand-name'),
            logo: rect('.kz-header-identity .kz-brand-logo'),
            contents: getComputedStyle(brand).display === 'contents',
            // What has given way: what the visible row no longer shows.
            collapsed: ['.kz-header-slogan', '.kz-brand-name', '.kz-header-link-menu', '.kz-header-group > .kz-header-cta'].filter((selector) => document.querySelector(`.kz-header-row ${selector}`) && !document.querySelector(`.kz-header-row ${selector}`).getClientRects().length).join(' '),
            bar: document.querySelector('.kz-header-bar').getBoundingClientRect().height,
            // Registered as a length, so the browser gives it in pixels.
            published: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kz-header-height')),
            footerSlogan: !!document.querySelector('.kz-footer .kz-header-slogan'),
          };
        });
        assert.equal(seen.sameFooter, true, `${what}: the footer stays the same element`);
        assert.equal(seen.footerSlogan, false, `${what}: the footer has no slogan`);
        assert.equal(seen.collapsed, '', `${what}: there is room for all of it`);
        assert.ok(Math.abs(seen.bar - seen.published) < 0.1, `${what}: the bar is ${seen.bar}, published as ${seen.published}`);
        const first = name ? seen.name : seen.logo;
        if (place === 'beside') {
          assert.ok(seen.slogan.left > (seen.contents ? first.right : seen.brand.right), `${what}: the slogan stands at the end side`);
          assert.ok(Math.abs(seen.slogan.middle - seen.brand.middle) <= 1, `${what}: slogan and brand share a middle`);
        } else {
          assert.ok(Math.abs(seen.slogan.left - first.left) <= 0.05, `${what}: the slogan starts where the ${name ? 'name' : 'logo'} starts`);
          assert.ok(seen.slogan.top >= first.bottom, `${what}: the slogan stands under it`);
        }
        if (logo && name && axis === 'row') assert.ok(Math.abs(seen.logo.middle - (place === 'below' ? (seen.name.top + seen.slogan.bottom) / 2 : seen.name.middle)) <= 1, `${what}: the logo is centred on what stands beside it`);
        if (logo && name && axis === 'column') assert.ok(Math.abs(seen.logo.left - seen.name.left) <= 0.05, `${what}: logo and name start together`);
      }
    }
  }
  // A change that leaves the logo showing moves the images over, so neither of them blinks.
  await control('brand-axis').selectOption('row');
  await control('slogan-place').selectOption('beside');
  await control('identity').selectOption('logo');
  await preview.waitForFunction(() => !document.querySelector('.kz-footer [data-konzilo-cell="a1"] .kz-brand-name') && document.querySelector('.kz-header-identity').dataset.konziloSloganPlace === 'beside');
  await preview.evaluate(() => {
    window.keptImages = [...document.querySelectorAll('.kz-header-identity img, .kz-footer [data-konzilo-cell="a1"] img')];
  });
  await control('identity').selectOption('both');
  await preview.waitForFunction(() => !!document.querySelector('.kz-footer [data-konzilo-cell="a1"] .kz-brand-name') && !!document.querySelector('.kz-header-identity .kz-brand-name'));
  const kept = await preview.evaluate(() => {
    const now = [...document.querySelectorAll('.kz-header-identity img, .kz-footer [data-konzilo-cell="a1"] img')];
    return now.length && now.every((image, index) => image === window.keptImages[index]);
  });
  assert.equal(kept, true, 'the logos are the same elements');
  // An arrangement and a toggle change the header where it stands: the same element, and logos that are neither moved
  // in from another document nor given their address again, so neither loads again.
  await preview.evaluate(() => {
    window.keptHeader = document.querySelector('.kz-page > .kz-header');
    window.keptLogos = [...window.keptHeader.querySelectorAll('img')];
    window.logoLoads = 0;
    for (const image of window.keptLogos) image.addEventListener('load', () => { window.logoLoads += 1; });
  });
  const pick = (value) => page.locator(`[data-pick="inputs.header.arrangement"][data-value="${value}"]`);
  const arrangement = await page.locator('[data-pick="inputs.header.arrangement"][aria-pressed="true"]').getAttribute('data-value');
  const cta = page.locator('[data-flag="inputs.header.cta"]');
  const hasCta = async () => (await cta.getAttribute('aria-pressed')) === 'true';
  const ctaBefore = await hasCta();
  for (const [step, value] of [[() => pick(arrangement === 'B' ? 'C' : 'B').click(), null], [() => cta.click(), !ctaBefore], [() => cta.click(), ctaBefore], [() => pick(arrangement).click(), null]]) {
    await step();
    await preview.waitForFunction(([wanted, shows]) => document.querySelector('.kz-page > .kz-header').dataset.konziloArrangement === wanted && (shows === null || !!document.querySelector('.kz-header-bar .kz-header-cta') === shows), [await page.locator('[data-pick="inputs.header.arrangement"][aria-pressed="true"]').getAttribute('data-value'), value]);
    const still = await preview.evaluate(() => {
      const header = document.querySelector('.kz-page > .kz-header');
      return { header: header === window.keptHeader, logos: [...header.querySelectorAll('img')].every((image) => window.keptLogos.includes(image)), loads: window.logoLoads };
    });
    assert.deepEqual(still, { header: true, logos: true, loads: 0 }, 'the header changes where it stands');
  }
  // Beside, the slogan goes first. Below a wider name it frees no width, stays until the name goes, and goes with it.
  const narrow = await (await page.locator('#preview-narrow').elementHandle()).contentFrame();
  const name = await page.evaluate(() => document.querySelector('[data-path="project.name"]').value);
  await turnTo(page, 'start', 'start');
  await page.locator('[data-path="project.name"]').fill('A rather long made-up company name');
  await turnTo(page, 'frame', 'header');
  await page.locator('[data-path="project.slogan"]').fill('Calm');
  await narrow.waitForFunction(() => document.querySelector('.kz-header-slogan')?.textContent === 'Calm');
  // A step taken in the visible row: its container query on the slack named for it holds.
  const taken = (step) => narrow.evaluate((step) => getComputedStyle(document.querySelector('.kz-header-row')).getPropertyValue(`--kz-header-gone-${step}`) === '1', step);
  await narrow.waitForFunction(() => getComputedStyle(document.querySelector('.kz-header-row')).getPropertyValue('--kz-header-gone-slogan') === '1');
  assert.ok(await taken('name'));
  await control('slogan-place').selectOption('below');
  // Below a wider name the slogan frees no width: its copy is as wide as the one before it, so its step is taken
  // together with the name's.
  await narrow.waitForFunction(() => document.querySelector('.kz-header-identity').dataset.konziloSloganPlace === 'below');
  assert.ok(await taken('name'), 'the name still goes');
  assert.equal(await narrow.locator('.kz-header-row .kz-header-slogan').isVisible(), false, 'and the slogan goes with it');
  assert.equal(await narrow.locator('.kz-header-row .kz-header-identity .kz-brand-logo').isVisible(), true, 'the logo stays');
  // Below with no slogan to stand there, logo and name are still centred on each other.
  await page.locator('[data-path="project.slogan"]').fill('');
  await preview.waitForFunction(() => !document.querySelector('.kz-header-slogan') && !!document.querySelector('.kz-header-identity .kz-brand-name'));
  const middles = await preview.evaluate(() => ['.kz-brand-logo', '.kz-brand-name'].map((selector) => { const box = document.querySelector(`.kz-header-identity ${selector}`).getBoundingClientRect(); return (box.top + box.bottom) / 2; }));
  assert.ok(Math.abs(middles[0] - middles[1]) <= 0.5, `logo and name stand at ${middles}`);
  // As it was, for the tests after this one.
  await control('slogan-place').selectOption('beside');
  await control('identity').selectOption('logo');
  await turnTo(page, 'start', 'start');
  await page.locator('[data-path="project.name"]').fill(name);
  await settled(page);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the logo\'s height has a slider by the identity, off where the brand has no logo, and the header and footer follow it live', { timeout: 60000 }, async () => {
  const page = await opened();
  await turnTo(page, 'frame', 'header');
  const preview = await (await page.locator('#preview').elementHandle()).contentFrame();
  const slider = page.locator('[data-path="inputs.header.logo-height"]');
  const identity = page.locator('[data-path="inputs.header.identity"]');
  assert.deepEqual(await slider.evaluate((node) => [node.min, node.max, node.step, node.value]), ['24', '64', '4', '36']);
  assert.equal(await page.locator('[data-output="inputs.header.logo-height"]').textContent(), '36 px');
  // Off, not hidden, where it cannot apply, so nothing below it moves.
  for (const [value, on] of [['name', false], ['both', true], ['logo', true]]) {
    await identity.selectOption(value);
    assert.equal(await slider.isVisible(), true, `with the brand ${value}`);
    assert.equal(await slider.isEnabled(), on, `with the brand ${value}`);
  }
  const start = await controlsNow(page);
  const set = (to) => slider.evaluate((node, value) => { node.value = value; node.dispatchEvent(new Event('input', { bubbles: true })); }, to);
  const logos = () => preview.evaluate(() => ['.kz-header-identity', '.kz-footer [data-konzilo-cell="a1"]'].map((scope) => [...document.querySelectorAll(`${scope} .kz-brand-logo img`)].find((image) => image.getClientRects().length).getBoundingClientRect().height));
  for (const height of [64, 24, 48]) {
    await set(height);
    await preview.waitForFunction((height) => Math.abs(document.querySelector('.kz-header-identity .kz-brand-logo img').getBoundingClientRect().height - height) < 0.1, height);
    assert.deepEqual((await logos()).map(Math.round), [height, height], `at ${height}`);
    assert.equal(await page.locator('[data-output="inputs.header.logo-height"]').textContent(), `${height} px`);
    assertStill(start, await controlsNow(page), `at ${height}`);
  }
  await settled(page);
  assert.equal((await onDisk()).inputs.header['logo-height'], 48);
  await set(36);
  await settled(page);
  // With no logo uploaded the brand is the name, whatever it asks for, so there is no logo to size either.
  await turnTo(page, 'start', 'start');
  const removed = [];
  for (const key of ['logo', 'logo-dark']) {
    const remove = page.locator(`[data-remove-logo="${key}"]`);
    if (await remove.isVisible()) { await remove.click(); removed.push(key); }
  }
  assert.ok(removed.length > 0, 'the design has a logo to remove');
  await turnTo(page, 'frame', 'header');
  assert.equal(await identity.inputValue(), 'logo');
  assert.equal(await slider.isEnabled(), false, 'off with no logo');
  for (const key of removed) await page.locator('#undo').click();
  await settled(page);
  assert.equal(await slider.isEnabled(), true, 'on with the logo back');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

// Each engine opens a modal dialog and moves the focus in its own way, so this runs in all three.
test('the Header page shows the large menu and the search box open, each in a frame of its own at both ends, following every setting', { timeout: 300000 }, async () => {
  for (const [name, launch] of [['chromium', null], ['firefox', firefox], ['webkit', webkit]]) {
    const engine = launch ? await launch.launch() : browser;
    try {
      await headerFrames(await opened({ engine }), name);
    } catch (error) {
      throw new Error(`${name}: ${error.message}\n${error.stack}`, { cause: error });
    } finally {
      if (launch) await engine.close();
    }
  }
});
async function headerFrames(page, name) {
  const framesOf = async (window, panel) => Promise.all(['#view-wide', '#view-narrow'].map(async (view) => (await window.locator(`${view} [data-panel-frame="${panel}"]`).elementHandle()).contentFrame()));
  const inAll = (ends, check, arg) => Promise.all(ends.map((end) => end.waitForFunction(check, arg)));
  // Open as a modal dialog, and the same element as when it opened: a setting never closes it to open it again.
  const held = (kind) => {
    const dialog = document.querySelector(`.kz-page > .kz-header dialog[data-konzilo-panel="${kind}"]`);
    window.konziloHeld ??= dialog;
    return !!dialog?.matches(':modal') && dialog === window.konziloHeld && document.querySelectorAll('.kz-header-panel:is([open], :popover-open)').length === 1;
  };
  const flag = (name) => page.locator(`[data-flag="inputs.header.${name}"]`);
  // The control last used has the focus, and no frame takes it from it. WebKit focuses no button on a click, so there a
  // button's click leaves it with the page, unless a panel opening in a frame took it, which gives it to the button.
  const kept = (control) => page.waitForFunction(([wanted, webkit]) => {
    const here = document.activeElement;
    return here?.dataset.flag === wanted || here?.dataset.path === wanted || (webkit && here === document.body && !wanted.startsWith('project.'));
  }, [control, name === 'webkit']);
  await turnTo(page, 'frame', 'header');
  const arrangement = (await onDisk()).inputs.header.arrangement;
  const surface = page.locator('[data-path="inputs.header.search-surface"]');
  const surfaceBefore = await surface.inputValue();
  const menus = await framesOf(page, 'menu');
  const searches = await framesOf(page, 'search');
  await inAll(menus, held, 'menu');
  await inAll(searches, held, 'search');
  // At the ends' own widths, under the page, which holds nothing open itself.
  assert.deepEqual(await Promise.all([...menus, ...searches].map((end) => end.evaluate(() => innerWidth))), [1440, 390, 1440, 390]);
  for (const selector of ['#preview', '#preview-narrow']) {
    const end = await (await page.locator(selector).elementHandle()).contentFrame();
    assert.equal(await end.evaluate(() => document.querySelectorAll('.kz-header-panel:is([open], :popover-open)').length), 0);
  }
  const order = await page.locator('#view-wide').evaluate((view) => [...view.children].filter((node) => node.getClientRects().length).map((node) => node.querySelector('iframe')?.dataset.panelFrame ?? (node.querySelector('iframe') ? 'page' : node.textContent.trim())));
  assert.deepEqual(order, ['The page', 'page', 'The large menu, open', 'menu', 'The search box, open', 'search']);

  // The large menu follows its settings, and the control pressed keeps the focus.
  await flag('numbered').click();
  await inAll(menus, () => document.querySelector('dialog[data-konzilo-panel="menu"]').open && !!document.querySelector('.kz-megamenu-number'));
  await kept('inputs.header.numbered');
  await flag('menu-above').click();
  await flag('menu-below').click();
  await inAll(menus, () => !!document.querySelector('.kz-megamenu-above') && !!document.querySelector('.kz-megamenu-below'));
  assert.ok(await menus[0].evaluate(() => getComputedStyle(document.querySelector('.kz-megamenu-above')).display !== 'none'), 'a desktop shows the row above');
  await flag('menu-above').click();
  await flag('menu-below').click();
  await inAll(menus, () => !document.querySelector('.kz-megamenu-above') && !document.querySelector('.kz-megamenu-below'));
  const other = arrangement === 'B' ? 'C' : 'B';
  await page.locator(`[data-pick="inputs.header.arrangement"][data-value="${other}"]`).click();
  await inAll(menus, (wanted) => document.querySelector('.kz-header').dataset.konziloArrangement === wanted, other);
  await inAll(menus, held, 'menu');

  // So does the search box, in the box and in the menu alike.
  const placeholder = page.locator('[data-path="inputs.header.search-placeholder"]');
  const field = (wanted) => {
    const fields = [...document.querySelectorAll('.kz-search-field')];
    return document.querySelector('dialog[data-konzilo-panel="search"]').open && fields.length === 2 && fields.every((node) => node.querySelector('input').getAttribute('placeholder') === wanted.placeholder && !!node.querySelector('.kz-icon') === wanted.icon);
  };
  await inAll(searches, field, { placeholder: 'Search', icon: false });
  await placeholder.selectOption('icon');
  await inAll(searches, field, { placeholder: ' ', icon: true });
  await placeholder.selectOption('word');
  await surface.selectOption('tint');
  await inAll(searches, () => document.querySelector('.kz-header-search-box').dataset.konziloSurface === 'tint');
  await flag('search-links').click();
  await inAll(searches, () => !document.querySelector('.kz-header-search-links'));
  await kept('inputs.header.search-links');
  await flag('search-links').click();
  await flag('search-close').click();
  await inAll(searches, () => !document.querySelector('.kz-header-search-close') && !!document.querySelector('.kz-header-search-links'));
  await flag('search-close').click();
  await inAll(searches, held, 'search');
  // Typing keeps its focus and every letter, while the header in each frame follows the slogan.
  const slogan = page.locator('[data-path="project.slogan"]');
  await slogan.click();
  await page.keyboard.type('Calm and clear', { delay: 40 });
  await inAll([...menus, ...searches], () => document.querySelector('.kz-header-slogan')?.textContent === 'Calm and clear');
  assert.equal(await slogan.inputValue(), 'Calm and clear');
  await kept('project.slogan');
  await slogan.fill('');
  await inAll(menus, held, 'menu');
  await inAll(searches, held, 'search');

  // Without a magnifier there is no search box to show; with it back, the box opens again and the control keeps the focus.
  await flag('search').click();
  await inAll(searches, () => !document.querySelector('dialog[data-konzilo-panel="search"]'));
  await flag('search').click();
  await inAll(searches, () => !!document.querySelector('dialog[data-konzilo-panel="search"]')?.matches(':modal'));
  await kept('inputs.header.search');
  // Esc in a frame does not close what it holds open.
  await searches[0].locator('dialog[data-konzilo-panel="search"] input').focus();
  // Esc closes a dialog as the key is handled, and pressing it ends once it is, so a dialog still open now stays.
  await page.keyboard.press('Escape');
  assert.ok(await searches[0].evaluate(() => document.querySelector('dialog[data-konzilo-panel="search"]').matches(':modal')));

  // Another page has no such frames, and they come back with the Header page.
  await turnTo(page, 'frame', 'footer');
  assert.deepEqual(await page.locator('.view').evaluateAll((views) => views.map((view) => view.hasAttribute('data-panels'))), [false, false]);
  assert.equal(await page.locator('[data-panel-frame]:visible').count(), 0);
  assert.deepEqual(await page.locator('[data-panel-frame]').evaluateAll((frames) => frames.map((frame) => frame.contentWindow.location.href)), Array(4).fill('about:blank'));
  await turnTo(page, 'frame', 'header');
  await inAll(await framesOf(page, 'menu'), held, 'menu');

  // The preview's own window shows them too, and follows this one.
  const [own] = await Promise.all([page.context().waitForEvent('page'), page.locator('#own-window').click()]);
  await own.waitForFunction(() => document.querySelectorAll('[data-panel-frame]').length === 4 && [...document.querySelectorAll('[data-panel-frame]')].every((frame) => frame.contentDocument?.querySelector('dialog[data-konzilo-panel]:modal')));
  const far = await framesOf(own, 'menu');
  await flag('numbered').click();
  await inAll(far, () => !document.querySelector('.kz-megamenu-number') && document.querySelector('dialog[data-konzilo-panel="menu"]').open);
  await page.locator('#bring-back').click();
  await page.locator('#preview-pane').waitFor({ state: 'visible' });
  // As it was, for the tests after this one.
  await page.locator(`[data-pick="inputs.header.arrangement"][data-value="${arrangement}"]`).click();
  await surface.selectOption(surfaceBefore);
  await settled(page);
  assert.deepEqual(page.errors, []);
  await page.context().close();
}

test('the footer is said to be fixed to the end of the page or the bottom of the window, with how the page meets it beside that', { timeout: 60000 }, async () => {
  const page = await opened();
  await turnTo(page, 'frame', 'footer');
  const attachment = page.locator('[data-path="inputs.footer.attachment"]');
  assert.equal((await attachment.evaluate((select) => select.closest('label').firstChild.textContent)).trim(), 'The footer is fixed to');
  assert.deepEqual(await attachment.locator('option').evaluateAll((options) => options.map((option) => [option.value, option.textContent])), [['flow', 'The end of the page'], ['reveal', 'The bottom of the window']]);
  assert.match(await page.locator(`#${await attachment.getAttribute('data-g-tooltip')}`).textContent(), /Fixed to the end of the page.*Fixed to the bottom of the window/);
  // The next setting after the attachment, on the Footer page alone.
  const titles = await page.locator('[data-page="footer"] .setting-title').allTextContents();
  assert.equal(titles[titles.indexOf('Attachment') + 1], 'Where the page meets the footer');
  assert.equal(await page.locator('[data-page="footer"] [data-flag="inputs.page.shadow"], [data-page="footer"] [data-flag="inputs.page.edge-line"]').count(), 2);
  assert.deepEqual(await page.locator('[data-page="page"] [data-flag^="inputs.page."]').evaluateAll((flags) => flags.map((flag) => flag.dataset.flag)), ['inputs.page.band-line']);
  await page.context().close();
});

// Issue #30 (the owner, 2026-11-25): the sample page holds two bands on the page and two on tint, which share one band's
// space, and the Page page's Line between bands parts them, live, and saves.
test('the Page page parts two bands on one background with a hairline, live in the preview, and saves it', { timeout: 120000 }, async () => {
  const page = await opened();
  await turnTo(page, 'frame', 'page');
  const preview = await (await page.locator('#preview').elementHandle()).contentFrame();
  const flag = page.locator('[data-page="page"] [data-flag="inputs.page.band-line"]');
  assert.equal((await flag.textContent()).trim(), 'Line between bands');
  assert.match(await page.locator(`#${await flag.getAttribute('data-g-tooltip')}`).textContent(), /share one band's space/);
  // Each pair in the sample page: the space between their contents, and whether a hairline stands where they meet.
  const pairs = () => preview.evaluate(() => {
    const bands = [...document.querySelectorAll('.kz-page-main > .kz-band')];
    const kind = (band) => band.dataset.konziloSurface ?? 'none';
    return bands.slice(1).flatMap((band, i) => (kind(band) === kind(bands[i]) ? [{
      kind: kind(band),
      space: band.querySelector('.kz-band-content').getBoundingClientRect().top - bands[i].querySelector('.kz-band-content').getBoundingClientRect().bottom,
      line: getComputedStyle(band, '::before').borderTopStyle === 'solid',
    }] : []));
  });
  // The band space at the preview's window, as a band between two others of other colours has it.
  const band = await preview.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#services')).paddingBlockStart));
  assert.ok(band >= 50, `the band space, ${band}`);
  const off = await pairs();
  assert.deepEqual(off.map(({ kind }) => kind).sort(), ['none', 'tint'], 'two bands on the page, and two on tint');
  for (const pair of off) assert.ok(Math.abs(pair.space - band) < 1.5 && !pair.line, `${pair.kind}: one band's space, ${pair.space}`);
  assert.equal(await flag.getAttribute('aria-pressed'), 'false');
  await flag.click();
  assert.equal(await flag.getAttribute('aria-pressed'), 'true');
  await preview.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--kz-page-band-line').trim() === 'true');
  for (const pair of await pairs()) assert.ok(Math.abs(pair.space - 2 * band) < 1.5 && pair.line, `${pair.kind}: each its own space, with a hairline`);
  assert.equal((await onDiskSoon(page)).inputs.page['band-line'], true);
  await flag.click();
  assert.equal((await onDiskSoon(page)).inputs.page['band-line'], false);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

// What the Page page's drawing says for a design, in the tool's figures.
function sketchFigures(inputs) {
  const resolved = derive(inputs);
  const px = (value) => `${Math.round(value)} px`;
  const figures = {};
  for (const [kind, width] of SKETCH_WINDOWS) {
    const w = pageWidths(resolved, width);
    figures[`${kind} content`] = `Content width · ${px(w.content)}`;
    figures[`${kind} narrow`] = `Reading width · ${px(w.narrow)}`;
    figures[`${kind} aside`] = `Aside · ${px(w.aside)}`;
  }
  const { twoFrom } = pageWidths(resolved, 1440);
  figures.columns = twoFrom ? `Text and Aside side by side from a window of ${px(twoFrom)}` : '';
  return figures;
}

test('the Page page draws the widths to scale and follows Content width and Reading width as they move, and nothing moves on the left', { timeout: 60000 }, async () => {
  const page = await opened();
  await turnTo(page, 'frame', 'page');
  const inputs = (await onDisk()).inputs;
  const drawn = () => page.locator('[data-page="page"] [data-page-sketch]').evaluate((sketch) => {
    const { top, height } = sketch.getBoundingClientRect();
    const figures = Object.fromEntries([...sketch.querySelectorAll('[data-figure]')].map((node) => [`${node.closest('[data-sketch]')?.dataset.sketch ?? ''} ${node.dataset.figure}`.trim(), node.textContent]));
    return { place: [top, height], figures };
  });
  const assertDrawn = async (layout, what) => {
    const { figures } = await drawn();
    for (const [key, text] of Object.entries(sketchFigures({ ...inputs, layout }))) assert.equal(figures[key], text, `${what}: ${key}`);
  };
  const start = await controlsNow(page);
  const first = await drawn();
  const layout = { wide: 1200, narrow: 720, ...inputs.layout };
  await assertDrawn(layout, 'as the design has it');
  const set = (path, value) => page.locator(`[data-path="${path}"]`).evaluate((node, to) => {
    node.value = to;
    node.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  // Each end of each slider, and a reading width wider than the content width, where one column is all there is.
  for (const [wide, narrow] of [[800, layout.narrow], [1800, layout.narrow], [layout.wide, 480], [layout.wide, 960], [800, 960]]) {
    await set('inputs.layout.wide', wide);
    await set('inputs.layout.narrow', narrow);
    await assertDrawn({ wide, narrow }, `at ${wide} and ${narrow}`);
    assertStill(start, await controlsNow(page), `at ${wide} and ${narrow}`);
    assert.deepEqual((await drawn()).place, first.place, `the drawing keeps its place and height at ${wide} and ${narrow}`);
  }
  assert.equal((await drawn()).figures.columns, '', 'no room for the Aside beside 960 px of text in 800 px');
  await set('inputs.layout.wide', layout.wide);
  await set('inputs.layout.narrow', layout.narrow);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the footer\'s lines are said to end where they end', { timeout: 60000 }, async () => {
  const page = await opened();
  const option = page.locator('[data-path="inputs.footer.rule-extent"] option[value="full"]');
  assert.equal(await option.textContent(), 'At the window\'s edge');
  const id = await page.locator('[data-path="inputs.footer.rule-extent"]').getAttribute('data-g-tooltip');
  assert.match(await page.locator(`#${id}`).textContent(), /edge of the window/);
  await page.context().close();
});

test('undo and redo return to where the change was made on the same page as well', { timeout: 60000 }, async () => {
  const page = await opened({ height: 600 });
  await turnTo(page, 'frame', 'header');
  const far = page.locator('[data-path="inputs.header.search-surface"]');
  const original = await far.inputValue();
  await far.scrollIntoViewIfNeeded();
  const scroll = () => page.locator('#document').evaluate((node) => node.scrollTop);
  const scrolled = await scroll();
  assert.ok(scrolled > 200);
  await far.selectOption('tint');
  await settled(page);
  const inView = () => far.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight;
  });
  const top = () => page.locator('#document').evaluate((node) => { node.scrollTop = 0; });
  await top();
  await page.locator('#undo').click();
  assert.equal(await scroll(), scrolled, 'undone');
  assert.equal(await inView(), true);
  assert.equal((await onDiskSoon(page)).inputs.header['search-surface'], original);
  await top();
  await page.locator('#redo').click();
  assert.equal(await scroll(), scrolled, 'redone');
  assert.equal(await far.inputValue(), 'tint');
  await settled(page);
  // The keys as well, and scrolled further down than the change was made.
  await page.locator('#document').evaluate((node) => { node.scrollTop = node.scrollHeight; });
  await page.keyboard.press('ControlOrMeta+z');
  assert.equal(await scroll(), scrolled, 'with the key');
  await settled(page);
  assert.deepEqual(page.errors, []);
  await page.context().close();

  // With the panes one above the other, it is the window that scrolls.
  const small = await opened({ width: 800, height: 600 });
  await turnTo(small, 'frame', 'header');
  const low = small.locator('[data-path="inputs.header.search-surface"]');
  const lowOriginal = await low.inputValue();
  await low.scrollIntoViewIfNeeded();
  const windowScroll = () => small.evaluate(() => document.scrollingElement.scrollTop);
  const scrolledThere = await windowScroll();
  assert.ok(scrolledThere > 200);
  await low.selectOption(lowOriginal === 'tint' ? 'raised' : 'tint');
  await settled(small);
  await small.evaluate(() => { document.scrollingElement.scrollTop = 0; });
  await small.locator('#undo').click();
  assert.equal(await windowScroll(), scrolledThere);
  await settled(small);
  await small.context().close();
});
// A change marks the status busy as it is made, and the file is written before the save is answered, so once the status
// says saved again the file holds the change.
async function onDiskSoon(page) {
  await settled(page);
  return onDisk();
}

test('a colour that fails the contrast check leaves every control showing the model, while the preview keeps the last good design', { timeout: 90000 }, async () => {
  const page = await opened();
  await turnTo(page, 'colour', 'colour-scale');
  const hex = page.locator('[data-hex="primary"]');
  const good = await hex.inputValue();
  const failing = failingColour;
  const failed = () => page.waitForFunction(() => document.getElementById('status').dataset.state === 'error');
  const frameCss = () => page.frameLocator('#preview').locator('html').evaluate((node) => getComputedStyle(node).getPropertyValue('--kz-link'));
  const goodLink = await frameCss();
  await hex.fill(failing);
  await failed();
  assert.match(await page.locator('#notice').textContent(), /link-hover/);
  const exact = () => page.locator('[data-ramp="primary"] [data-exact="true"]').evaluate((node) => node.lastElementChild.textContent);
  assert.equal(await exact(), failing, 'the ramp shows the colour it was given');
  assert.equal(await page.locator('[data-path="lch.primary.H"]').inputValue() !== '', true);

  // Controls clicked in this state show their new value at once, on any page.
  await turnTo(page, 'frame', 'footer');
  const cell = page.locator('[data-flag="inputs.footer.upper.cells.a1"]');
  const was = await cell.getAttribute('aria-pressed');
  await cell.click();
  assert.equal(await cell.getAttribute('aria-pressed'), String(was !== 'true'), 'the footer\'s miniature');
  // Each its own step, as no hand could be quicker than a step closes.
  await turn(page);
  await page.locator('[data-path="inputs.footer.upper.surface"]').selectOption('inverse');
  const onCell = page.locator('[data-flag="inputs.footer.upper.cells.b1"]');
  assert.equal(await onCell.getAttribute('data-konzilo-surface'), 'inverse', 'its colours');
  await turnTo(page, 'frame', 'header');
  const pick = page.locator('[data-pick="inputs.header.arrangement"][data-value="B"]');
  assert.equal(await pick.getAttribute('aria-pressed'), 'false');
  await pick.click();
  assert.equal(await pick.getAttribute('aria-pressed'), 'true', 'a pick');
  const chip = page.locator('[data-flag="inputs.header.cta"]');
  const chipWas = await chip.getAttribute('aria-pressed');
  await chip.click();
  assert.equal(await chip.getAttribute('aria-pressed'), String(chipWas !== 'true'), 'a chip');
  const mini = page.locator('[data-pick="inputs.header.arrangement"][data-value="B"] [data-mini="cta"]').first();
  assert.equal(await mini.evaluate((node) => node.hasAttribute('data-off')), chipWas === 'true', 'a drawing');
  await turnTo(page, 'space', 'shadow');
  const target = page.locator('[data-target="header"]');
  const targetWas = await target.getAttribute('aria-pressed');
  await target.click();
  assert.equal(await target.getAttribute('aria-pressed'), String(targetWas !== 'true'), 'a shadow target');
  await turn(page);
  await page.locator('[data-path="shadow-direction"]').evaluate((node) => { node.value = 30; node.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.match(await page.locator('[data-dial]').getAttribute('transform'), /rotate\(-30 /, 'the dial');
  await turnTo(page, 'typography', 'type-scale');
  const stepValue = page.locator('[data-step-value="display"]');
  const stepWas = Number(await stepValue.textContent());
  // Either way will do, and a step at the end of the scale has only one to go.
  const down = page.locator('[data-step="display"][data-delta="-1"]');
  await (await down.isDisabled() ? page.locator('[data-step="display"][data-delta="1"]') : down).click();
  const stepNow = Number(await stepValue.textContent());
  assert.equal(Math.abs(stepNow - stepWas), 1, 'a stepper');
  // The width shown is written from the design too, and must not bring the last good one back.
  await page.locator('[data-line-px="view"]').fill('800');
  await page.keyboard.press('Enter');
  assert.equal(Number(await stepValue.textContent()), stepNow);
  await page.locator('[data-line-px="view"]').fill('1440');
  await page.keyboard.press('Enter');
  await turnTo(page, 'colour', 'colour-scale');
  assert.equal(await hex.inputValue(), failing);

  // The preview keeps the last good design, and is still looked at as chosen.
  assert.equal(await frameCss(), goodLink);
  assert.equal((await onDisk()).inputs['brand-colors'].primary, good, 'never written');
  await page.locator('[data-mode="dark"]').first().click();
  await page.waitForFunction(() => document.getElementById('preview').contentDocument.documentElement.dataset.konziloMode === 'dark');
  await page.locator('[data-mode="light"]').first().click();
  await failed();
  assert.equal(await page.locator('#design-md').isDisabled(), true);

  // Undoing into it, and out of it: the controls follow each step.
  await page.locator('#undo').click();
  assert.equal(await stepValue.textContent(), String(stepWas), 'undone on a failing state');
  await page.locator('#undo').click();
  await page.locator('#undo').click();
  assert.equal(await target.getAttribute('aria-pressed'), targetWas);
  await page.locator('#undo').click();
  assert.equal(await chip.getAttribute('aria-pressed'), chipWas);
  await page.locator('#undo').click();
  assert.equal(await pick.getAttribute('aria-pressed'), 'false');
  await page.locator('#undo').click();
  assert.equal(await onCell.getAttribute('data-konzilo-surface'), (await onDisk()).inputs.footer.upper.surface);
  await page.locator('#undo').click();
  assert.equal(await cell.getAttribute('aria-pressed'), was);
  await failed();
  await page.locator('#undo').click();
  await settled(page);
  assert.equal(await hex.inputValue(), good, 'out of it');
  assert.equal(await page.locator('#notice').isHidden(), true);
  await page.locator('#redo').click();
  await failed();
  assert.equal(await hex.inputValue(), failing, 'into it');
  assert.equal(await exact(), failing);
  await page.locator('#redo').click();
  assert.equal(await cell.getAttribute('aria-pressed'), String(was !== 'true'));
  await page.locator('#undo').click();
  await page.locator('#undo').click();
  await settled(page);
  assert.equal((await onDisk()).inputs['brand-colors'].primary, good);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a change waiting for the pause when a setting then fails is not sent, and the notice stays the contrast notice', { timeout: 30000 }, async () => {
  const page = await opened();
  await turnTo(page, 'colour', 'colour-scale');
  const hex = page.locator('[data-hex="primary"]');
  const good = await hex.inputValue();
  await hex.fill('#00be59');
  await hex.fill(failingColour);
  await page.waitForFunction(() => document.getElementById('status').dataset.state === 'error');
  // Past the pause a change waits before it is sent (tool/app.js, scheduleSave), on the page's own timers.
  await turn(page, 600);
  assert.equal(await page.locator('#status').getAttribute('data-state'), 'error');
  assert.match(await page.locator('#notice').textContent(), /fails the contrast check/);
  await hex.fill(good);
  await settled(page);
  assert.equal(await page.locator('#notice').isHidden(), true);
  await page.context().close();
});

test('the frame can be a quiet edge, each card in its own border colour and a filled button in its hover fill, which the shadow cannot take', { timeout: 30000 }, async () => {
  const page = await opened();
  await turnTo(page, 'space', 'corners');
  const colour = page.locator('[data-path="inputs.frame.color"]');
  assert.deepEqual(await colour.locator('option').evaluateAll((options) => options.map((option) => [option.value, option.textContent])).then((pairs) => pairs.slice(0, 2)), [['default', 'Text'], ['border', 'Quiet edge']]);
  assert.match(await page.locator(`#${await colour.getAttribute('aria-describedby')}`).textContent(), /Quiet edge gives each card its own border colour/);
  assert.equal(await page.locator('[data-path="inputs.shadow.color"] option[value="border"]').count(), 0);
  await page.locator('[data-path="inputs.frame.width"]').evaluate((node) => {
    node.value = 1;
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await colour.selectOption('border');
  await settled(page);
  assert.deepEqual((await onDisk()).inputs.frame, { width: 1, color: 'border' });
  // What the sample draws, against the roles of the Surface each stands on.
  const drawn = () => page.evaluate(() => {
    const host = document.querySelector('[data-page="corners"]');
    const card = host.querySelector('.kz-card[data-konzilo-surface]'), button = host.querySelector('.kz-action');
    const probe = (inside, value) => {
      const node = inside.appendChild(document.createElement('i'));
      node.style.color = value;
      const seen = getComputedStyle(node).color;
      node.remove();
      return seen;
    };
    return { card: getComputedStyle(card).borderTopColor, border: probe(card, 'var(--kz-border)'), ring: getComputedStyle(button).boxShadow, hover: probe(button, 'var(--kz-button-background-hover)') };
  });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-page="corners"] .kz-card[data-konzilo-surface]')).borderTopWidth === '1px');
  const seen = await drawn();
  assert.equal(seen.card, seen.border);
  assert.ok(seen.ring.includes(seen.hover), `${seen.ring} rings in ${seen.hover}`);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('every role loosens or tightens its line heights with one slider, which shows the line heights it gives, saves and shows in the preview', { timeout: 60000 }, async () => {
  const page = await opened();
  await turnTo(page, 'typography', 'main-typeface');
  const preview = await (await page.locator('#preview').elementHandle()).contentFrame();
  const slider = page.locator('[data-axes] [data-axis="line-height"]');
  const shown = page.locator('[data-axes] [data-axis-reset="line-height"]');
  const heights = page.locator('[data-axes] [data-line-heights]');
  const slide = (value) => slider.evaluate((node, to) => {
    node.value = to;
    node.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  const lineHeight = (style) => preview.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(`--kz-type-${name}-line-height`).trim(), style);
  const plain = {
    main: 'Body 1.55 · Lead 1.4 · Small 1.55',
    heading: 'Headings 2–6 1.3',
    'heading-1': 'First heading 1.3',
    display: 'Display 1.1',
    label: 'Labels 1.4',
    monospace: 'Code 1.55',
  };
  for (const [role, words] of Object.entries(plain)) {
    await page.locator(`[data-role-tab="${role}"]`).click();
    assert.deepEqual(await slider.evaluate((node) => [node.min, node.max, node.step, node.value]), ['-0.2', '0.3', '0.05', '0'], role);
    assert.equal((await shown.textContent()).trim(), '0.00', role);
    assert.equal((await heights.textContent()).trim(), words, role);
    assert.match(await page.locator(`#${await slider.getAttribute('data-g-tooltip')}`).textContent(), /between the lines/, role);
  }

  await page.locator('[data-role-tab="main"]').click();
  await slide('0.1');
  assert.equal((await shown.textContent()).trim(), '+0.10');
  assert.equal(await shown.getAttribute('data-changed'), '');
  assert.equal((await heights.textContent()).trim(), 'Body 1.65 · Lead 1.5 · Small 1.65');
  assert.equal((await onDiskSoon(page)).inputs.type.roles.main['line-height-shift'], 0.1);
  await preview.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--kz-type-body-line-height').trim() === '1.65');
  assert.deepEqual([await lineHeight('lead'), await lineHeight('small'), await lineHeight('heading-2')], ['1.5', '1.65', '1.3']);
  // Back to no change, by the slider or by the value, leaves no key behind.
  await slide('0');
  assert.equal((await shown.textContent()).trim(), '0.00');
  assert.equal((await onDiskSoon(page)).inputs.type.roles.main, undefined);
  await slide('-0.15');
  assert.equal((await shown.textContent()).trim(), '−0.15');
  assert.equal((await heights.textContent()).trim(), 'Body 1.4 · Lead 1.25 · Small 1.4');
  await shown.click();
  assert.equal((await onDiskSoon(page)).inputs.type.roles.main, undefined);
  assert.equal((await heights.textContent()).trim(), plain.main);

  // The first heading follows the headings, until it is given its own.
  await page.locator('[data-role-tab="heading"]').click();
  await slide('0.1');
  assert.equal((await heights.textContent()).trim(), 'Headings 2–6 1.4');
  await page.locator('[data-role-tab="heading-1"]').click();
  assert.equal((await heights.textContent()).trim(), 'First heading 1.4');
  assert.equal((await shown.textContent()).trim(), '+0.10');
  assert.equal(await shown.getAttribute('data-changed'), null, 'followed, not its own');
  await slide('-0.05');
  assert.equal((await heights.textContent()).trim(), 'First heading 1.25');
  const saved = (await onDiskSoon(page)).inputs.type.roles;
  assert.deepEqual([saved.heading['line-height-shift'], saved['heading-1']['line-height-shift']], [0.1, -0.05]);
  await preview.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--kz-type-heading-1-line-height').trim() === '1.25');
  assert.equal(await lineHeight('heading-3'), '1.4');
  // Its own zero is a shift of its own while the headings have one: the first heading goes back to 1.3, the rest stay.
  await slide('0');
  assert.equal((await shown.textContent()).trim(), '0.00');
  assert.equal(await shown.getAttribute('data-changed'), '', 'its own, though zero');
  assert.equal((await heights.textContent()).trim(), 'First heading 1.3');
  assert.deepEqual((await onDiskSoon(page)).inputs.type.roles['heading-1'], { 'line-height-shift': 0 });
  await preview.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--kz-type-heading-1-line-height').trim() === '1.3');
  assert.equal(await lineHeight('heading-3'), '1.4');
  // Brought to the shift it follows, it has none of its own.
  await slide('0.1');
  assert.equal(await shown.getAttribute('data-changed'), null);
  assert.equal((await onDiskSoon(page)).inputs.type.roles['heading-1'], undefined);
  await slide('-0.05');
  await shown.click();
  await page.locator('[data-role-tab="heading"]').click();
  await shown.click();
  assert.equal((await onDiskSoon(page)).inputs.type.roles.heading, undefined);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the exports stand in one menu below their button, each saying what it is for, and no button covers the links to the pages', { timeout: 60000 }, async () => {
  const page = await opened();
  // With no file yet, the design has one button more.
  await page.evaluate(() => { document.getElementById('save-as').hidden = false; });
  for (const width of [1440, 1024, 700, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [chapter] of CHAPTERS) {
      await page.locator(`.chapter[data-chapter="${chapter}"]`).click();
      const covered = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('#pages .page-link, .menu-row:last-child .menu-end button')].filter((node) => node.offsetParent).map((node) => [node.textContent, node.getBoundingClientRect()]);
        const over = (one, other) => Math.min(one.right, other.right) - Math.max(one.left, other.left) > 1 && Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > 1;
        const menu = document.querySelector('.menu').getBoundingClientRect();
        return boxes.flatMap(([name, box], index) => [...boxes.slice(index + 1).filter(([, other]) => over(box, other)).map(([other]) => `${name} and ${other}`), ...(box.bottom > menu.bottom || box.right > menu.right ? [`${name} outside`] : [])]);
      });
      assert.deepEqual(covered, [], `${chapter} at ${width}`);
    }
    await page.locator('#exports-open').click();
    const menu = await page.locator('#exports').boundingBox();
    const button = await page.locator('#exports-open').boundingBox();
    assert.ok(menu.x >= 0 && menu.x + menu.width <= width && menu.y >= button.y + button.height, `the menu at ${width}`);
    assert.equal(await page.locator('#exports button').count(), 3);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#exports').isVisible(), false);
  }
});
