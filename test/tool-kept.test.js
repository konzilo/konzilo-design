// Values that a design's file sets and no setting gives, in the tool's window: drawn as they are saved, listed, told of
// before a setting replaces them, reset with it, and brought back by a step back; and what the window says where the
// design is changed beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startTool } from '../tool/server.js';
import { writePlainDesign } from './helpers/plain-design.js';

const GROUND = 'url("grain.svg") #fefefe';
const OWN = { '--kz-page-fill-light': GROUND, '--kz-radius-card': '1.5rem 0', '--kz-easing-standard': 'ease-out' };

const DRAWING = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="1" fill="#ccc"/></svg>';
// The tool with a plain design whose file sets `own` of its values, in a window of Chromium's.
const inWindow = (name, own, work) => test(name, { timeout: 180000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'konzilo-kept-'));
  const path = join(folder, 'example.design.json');
  await writePlainDesign(path);
  const design = JSON.parse(await readFile(path, 'utf8'));
  const given = { ...design.values };
  Object.assign(design.values, own);
  await writeFile(join(folder, 'grain.svg'), DRAWING);
  await writeFile(path, JSON.stringify(design));
  const tool = await startTool({ designFile: path, port: 0, open: false });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const settled = () => page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    const drawn = (property, value) => page.waitForFunction(([wanted, pattern]) => {
      const { documentElement, defaultView } = document.getElementById('preview').contentDocument;
      return new RegExp(pattern).test(defaultView.getComputedStyle(documentElement).getPropertyValue(wanted).trim());
    }, [property, value instanceof RegExp ? value.source : `^${RegExp.escape(value)}$`]);
    const file = async () => JSON.parse(await readFile(path, 'utf8'));
    const open = () => page.waitForFunction(() => document.getElementById('preview').contentDocument?.querySelector('.kz-hero h1'));
    await work({ page, folder, path, given, file, settled, drawn }, page.goto(tool.url).then(open));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
    await rm(folder, { recursive: true, force: true });
  }
});

inWindow('values that no setting gives are drawn, listed and saved, are replaced with the setting they belong to, and come back', OWN, async ({ page, given, file, settled, drawn }, opened) => {
  const saved = async () => {
    const { values } = await file();
    return Object.fromEntries(Object.keys(OWN).map((name) => [name, values[name]]));
  };
  const pictures = [];
  page.on('response', (response) => response.url().includes('/design-files/pictures/own/') && pictures.push(response.status()));
  await opened;

  // It is told at once, and what it tells of leads to the list, which says what each belongs to.
  assert.match(await page.locator('#notice').innerText(), /This design has 3 values that were set in its file and not here\. They are kept\./);
  await page.locator('.notice-action', { hasText: 'Show values' }).press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Values of the design’s own', 'the focus goes along to what is shown');
  const rows = page.locator('[data-kept-rows] li');
  assert.deepEqual(await rows.evaluateAll((all) => all.map((one) => [one.querySelector('b').textContent, one.querySelector('.kept-value').textContent, one.querySelector('.kept-of').textContent.trim()])), [
    ['--kz-radius-card', '1.5rem 0', 'Belongs to Corners and frame'],
    ['--kz-page-fill-light', GROUND, 'Belongs to Page'],
    ['--kz-easing-standard', 'ease-out', 'Belongs to no setting'],
  ]);

  // The preview has what the file has, the picture too.
  await drawn('--kz-radius-card', '1.5rem 0');
  await page.waitForFunction(() => {
    const { contentDocument, contentWindow } = document.getElementById('preview');
    return /design-files\/pictures\/own\/\w+\.svg/.test(contentWindow.getComputedStyle(contentDocument.querySelector('.kz-page'), '::before').backgroundImage);
  });
  while (!pictures.length) await page.waitForTimeout(50);
  assert.deepEqual([...new Set(pictures)], [200]);

  // The page of its setting says so, and marks that setting alone.
  await page.locator('.kept-of button', { hasText: 'Corners' }).click();
  const [note, corners, frame] = [page.locator('[data-page="corners"] [data-kept-note]'), page.locator('[data-path="inputs.corner-profile"]'), page.locator('[data-path="inputs.frame.width"]')];
  assert.match(await note.innerText(), /^--kz-radius-card is set in the design’s file\. Changing a setting marked\s+may replace it, and Undo brings it back\.$/);
  assert.match(await corners.evaluate((one) => one.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent).join(' ')), /may replace a value set in the design’s file/);
  assert.deepEqual([await corners.evaluate((one) => Boolean(one.closest('[data-kept]'))), await frame.evaluate((one) => Boolean(one.closest('[data-kept]')))], [true, false]);

  // Another setting leaves it alone, and so does its own where it is put back before the pointer lets go.
  await frame.fill('2');
  await settled();
  assert.deepEqual(await saved(), OWN);
  const top = await corners.evaluate((one) => one.getBoundingClientRect().top);
  const box = await corners.boundingBox();
  await page.mouse.move(box.x + 6, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await drawn('--kz-radius-card', /^[\d.]+rem$/);
  await page.mouse.move(box.x + 1, box.y + box.height / 2);
  await page.mouse.up();
  await settled();
  assert.deepEqual(await saved(), OWN);

  // Changed, it replaces the value, says so, moves nothing on the page, and a step back brings both back.
  await corners.fill('60');
  await page.locator('#notice', { hasText: '--kz-radius-card now follows its setting.' }).waitFor();
  assert.equal(await note.innerText(), 'A value set in the file was replaced by a setting. Undo brings it back.');
  assert.equal(await corners.evaluate((one) => one.getBoundingClientRect().top), top);
  await settled();
  const without = await saved();
  assert.deepEqual([without['--kz-page-fill-light'], without['--kz-easing-standard']], [GROUND, 'ease-out']);
  assert.match(without['--kz-radius-card'], /^[\d.]+rem$/);
  await drawn('--kz-radius-card', without['--kz-radius-card']);
  await page.locator('.notice-action', { hasText: 'Undo' }).click();
  await drawn('--kz-radius-card', '1.5rem 0');
  await settled();
  assert.deepEqual(await saved(), OWN);
  assert.equal(await corners.inputValue(), '0');
  assert.match(await note.innerText(), /--kz-radius-card/);

  // One that belongs to no setting is reset in the list, and all of them at once.
  await page.locator('.chapter').first().click();
  await page.getByRole('button', { name: 'Reset --kz-easing-standard' }).click();
  await page.locator('#notice', { hasText: '--kz-easing-standard is reset.' }).waitFor();
  await settled();
  assert.deepEqual(await saved(), { ...OWN, '--kz-easing-standard': given['--kz-easing-standard'] });
  await page.getByRole('button', { name: 'Reset all' }).click();
  await settled();
  assert.deepEqual(await saved(), Object.fromEntries(Object.keys(OWN).map((name) => [name, given[name]])));
  assert.equal(await page.locator('[data-kept-list]').isVisible(), false);
  await page.locator('#undo').click();
  await page.locator('#undo').click();
  await settled();
  assert.deepEqual(await saved(), OWN);
  assert.equal(await rows.count(), 3);

  // Loaded again, the window has them still, and nothing it asked for went wrong.
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('[data-kept-rows] li').length === 3);
});

// The words' and the ground's colours where an element stands, whoever of those it lies in gives the ground.
const coloursOf = (locator) => locator.evaluate((one) => {
  let ground = one;
  while (getComputedStyle(ground).backgroundColor === 'rgba(0, 0, 0, 0)') ground = ground.parentElement;
  return [getComputedStyle(one).color, getComputedStyle(ground).backgroundColor];
});
const DARK = { '--kz-page-background-light': '#222222', '--kz-page-background-alt-light': '#222222', '--kz-page-text-muted-light': '#2a2a2a', '--kz-page-link-light': '#00ff00', '--kz-radius-card': '1.5rem 0' };
inWindow('the window is drawn in what the settings give, whatever colours the file sets, and the samples and the preview in what the file has', DARK, async ({ page, given, drawn }, opened) => {
  await opened;
  await drawn('--kz-page-background-light', '#222222');
  const hex = (value) => `rgb(${value.match(/[0-9a-f]{2}/gi).map((part) => parseInt(part, 16)).join(', ')})`;
  const [ground, text, muted] = ['background', 'text', 'text-muted'].map((name) => hex(given[`--kz-page-${name}-light`]));
  const notice = page.locator('#notice');
  assert.deepEqual(await coloursOf(notice), [ground, text]);
  await page.locator('.notice-action', { hasText: 'Show values' }).click();
  for (const [what, colours] of [['.chapter:not([aria-current="true"])', [text, ground]], ['[data-kept-rows] li b', [text, ground]], ['[data-kept-rows] .plain', [text, ground]], ['.kept-of', [muted, ground]]]) {
    assert.deepEqual(await coloursOf(page.locator(what).first()), colours, what);
  }

  // The note, the settings and the figures of the page of colours are the window's, and each Surface's sample the design's.
  await page.locator('.kept-of button', { hasText: 'Colour' }).first().click();
  const colours = page.locator('[data-page="colour-scale"]');
  assert.deepEqual(await coloursOf(colours.locator('[data-kept-note]')), [text, ground]);
  assert.deepEqual(await coloursOf(colours.locator('[data-surface-fine="page"] b')), [text, ground]);
  const sample = colours.locator('.surface-tile[data-konzilo-surface="page"]');
  assert.deepEqual([await coloursOf(sample.locator('a:not(.kz-action)')), await sample.evaluate((one) => getComputedStyle(one).borderTopLeftRadius)], [['rgb(0, 255, 0)', 'rgb(34, 34, 34)'], '24px']);

  // Each setting it is said of has a dot to see, a field that can have none itself in what stands round it.
  const dots = await colours.locator('[aria-describedby~="kept-mark"]').evaluateAll((all) => all.filter((one) => one.checkVisibility()).map((one) => {
    const { width, backgroundColor } = getComputedStyle(one.closest('[data-kept]'), '::after');
    return [one.closest('[data-kept]').matches('input, select'), Math.round(parseFloat(width)), backgroundColor].join();
  }));
  assert.ok(dots.length > 3 && dots.every((dot) => dot === `false,7,${text}`), dots.join(' '));
});

inWindow('a design changed beside the window is shown as it is, and says nothing that is not so', { '--kz-page-fill-light': GROUND, '--kz-radius-card': '1.5rem 0' }, async ({ page, folder, path, file, settled, drawn }, opened) => {
  await opened;
  const notice = page.locator('#notice');
  const redrawn = page.waitForResponse(async (response) => response.url().includes('/design-files/pictures/own/') && (await response.text()).includes('#c00'));
  await writeFile(join(folder, 'grain.svg'), DRAWING.replace('#ccc', '#c00'));
  await notice.filter({ hasText: 'The design, or a file beside it, was changed outside the tool.' }).waitFor();
  await redrawn;
  await page.locator('[data-path="project.name"]').fill('Another');
  await page.waitForFunction(() => document.getElementById('status-text').textContent !== 'Saved');
  await settled();
  assert.equal((await file()).values['--kz-page-fill-light'], GROUND);
  assert.match(await readFile(join(folder, 'grain.svg'), 'utf8'), /#c00/);
  assert.deepEqual((await readdir(folder)).filter((name) => name.startsWith('grain')), ['grain.svg']);

  // A value taken out of the file by hand: no setting took it, and no step back has it.
  await page.locator('[data-chapter="space"]').click();
  await page.locator('.page-link', { hasText: 'Corners' }).click();
  const note = page.locator('[data-page="corners"] [data-kept-note]');
  await note.waitFor();
  const design = await file();
  delete design.values['--kz-radius-card'];
  await writeFile(path, JSON.stringify(design));
  await drawn('--kz-radius-card', /^0/);
  await note.waitFor({ state: 'hidden' });

  // A picture and a logo that are gone are told of where they are chosen, and the file goes on naming them.
  await rename(join(folder, 'logo.svg'), join(folder, 'moved.svg'));
  await rm(join(folder, 'grain.svg'));
  await page.locator('.chapter').first().click();
  const tile = page.locator('.logo-tile').first();
  await tile.filter({ hasText: 'logo.svg cannot be shown' }).waitFor();
  assert.match(await notice.innerText(), /The design’s logo, logo\.svg, is not beside it\./);
  await page.locator('[data-kept-rows] li', { hasText: 'Its picture cannot be shown' }).waitFor();
  await page.locator('[data-path="project.name"]').fill('A third');
  await page.waitForFunction(() => document.getElementById('status-text').textContent !== 'Saved');
  await settled();
  const names = async () => { const { assets, values } = await file(); return [assets.logo, values['--kz-page-fill-light']]; };
  assert.deepEqual(await names(), ['logo.svg', GROUND]);

  // Removed, it is gone from the file too, until a step back; and once it is there again it is shown.
  await tile.getByRole('button', { name: 'Remove' }).click();
  await page.waitForFunction(() => document.querySelector('[data-logo-word="logo"]').textContent === 'Click to add a logo');
  await settled();
  assert.deepEqual(await names(), [undefined, GROUND]);
  await page.locator('#undo').click();
  await tile.filter({ hasText: 'logo.svg cannot be shown' }).waitFor();
  await settled();
  assert.deepEqual(await names(), ['logo.svg', GROUND]);
  await rename(join(folder, 'moved.svg'), join(folder, 'logo.svg'));
  await page.waitForFunction(() => document.querySelector('[data-logo-image="logo"]').src.startsWith('data:image/svg'));
});
