// Values that a design's file has and no setting gives, in the tool's window: drawn as they are saved, listed, told of
// before a setting lets them go, let go with it, and brought back by a step back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startTool } from '../tool/server.js';
import { writePlainDesign } from './helpers/plain-design.js';

const GROUND = 'url("grain.svg") #fefefe';
const OWN = { '--kz-page-fill-light': GROUND, '--kz-radius-card': '1.5rem 0', '--kz-easing-standard': 'ease-out' };

test('values that no setting gives are drawn, listed and saved, go with the setting they belong to, and come back', { timeout: 180000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'konzilo-kept-'));
  const path = join(folder, 'example.design.json');
  await writePlainDesign(path);
  const design = JSON.parse(await readFile(path, 'utf8'));
  const given = { ...design.values };
  Object.assign(design.values, OWN);
  await writeFile(join(folder, 'grain.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="1" fill="#ccc"/></svg>');
  await writeFile(path, JSON.stringify(design));
  const saved = async () => {
    const { values } = JSON.parse(await readFile(path, 'utf8'));
    return Object.fromEntries(Object.keys(OWN).map((name) => [name, values[name]]));
  };
  const tool = await startTool({ designFile: path, port: 0, open: false });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const pictures = [];
    page.on('response', (response) => response.url().includes('/design-files/pictures/own/') && pictures.push(response.status()));
    const settled = () => page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    const drawn = (name, value) => page.waitForFunction(([property, wanted]) => {
      const { documentElement, defaultView } = document.getElementById('preview').contentDocument;
      return new RegExp(wanted).test(defaultView.getComputedStyle(documentElement).getPropertyValue(property).trim());
    }, [name, value instanceof RegExp ? value.source : `^${RegExp.escape(value)}$`]);
    await page.goto(tool.url);
    await page.waitForFunction(() => document.getElementById('preview').contentDocument?.querySelector('.kz-hero h1'));

    // It is told at once, and what it tells of leads to the list, which says what each belongs to.
    assert.match(await page.locator('#notice').innerText(), /3 values of its own/);
    await page.locator('.notice-action', { hasText: 'See them' }).click();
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
    assert.match(await note.innerText(), /--kz-radius-card/);
    assert.match(await corners.evaluate((one) => one.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent).join(' ')), /lets go of/);
    assert.deepEqual([await corners.evaluate((one) => Boolean(one.closest('[data-kept]'))), await frame.evaluate((one) => Boolean(one.closest('[data-kept]')))], [true, false]);

    // Another setting leaves it alone, and so does its own while it is put back before it is let go of.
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

    // Changed, it takes the value with it, says so, moves nothing on the page, and a step back brings both back.
    await corners.fill('60');
    await page.locator('#notice', { hasText: '--kz-radius-card' }).waitFor();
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

    // One that belongs to no setting is let go of in the list, and all of them at once.
    await page.locator('.chapter').first().click();
    await page.locator('[data-let-go="--kz-easing-standard"]').click();
    await settled();
    assert.deepEqual(await saved(), { ...OWN, '--kz-easing-standard': given['--kz-easing-standard'] });
    await page.locator('[data-let-go-all]').click();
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
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
    await rm(folder, { recursive: true, force: true });
  }
});
