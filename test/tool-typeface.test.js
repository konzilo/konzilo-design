// A typeface of one's own, added in the tool's window: its files and its licence chosen, what they hold told, drawn in
// the preview, carried by the export, taken back by a step back, and kept with the design.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { checkDesign } from '../node_modules/@konzilo/core/src/design/index.js';
import { unzip } from '../node_modules/@konzilo/core/src/design/zip.js';
import { startTool } from '../tool/server.js';
import { writePlainDesign } from './helpers/plain-design.js';

const FONT = new URL('../src/fonts/HubotSans-VF.woff2', import.meta.url);
const ITALIC = new URL('../src/fonts/HubotSans-Italic-VF.woff2', import.meta.url);

test('a typeface is added with its licence, drawn in the preview, exported, and taken back', { timeout: 180000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'konzilo-own-'));
  await writePlainDesign(join(folder, 'example.design.json'));
  await writeFile(join(folder, 'licence.txt'), 'Own Grotesk may be used on websites.\n');
  await writeFile(join(folder, 'licence.pdf'), '%PDF-1.7\n%\0\0\n');
  const tool = await startTool({ designFile: join(folder, 'example.design.json'), port: 0, open: false });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(tool.url);
    await page.waitForFunction(() => document.getElementById('preview').contentDocument?.querySelector('.kz-hero h1'));
    await page.locator('.chapter', { hasText: 'Typography' }).click();
    const [dialog, fault, main] = [page.locator('#face'), page.locator('#face .ask-fault'), page.locator('[data-font="main"]')];
    const before = await main.inputValue();
    await page.locator('[data-add-face]').click();
    await dialog.waitFor({ state: 'visible' });

    // Nothing is taken without its files, no file that is no WOFF2, and no typeface without its licence.
    await page.locator('#face-add').click();
    await page.waitForFunction(() => /Choose the typeface’s \.woff2 files/.test(document.querySelector('#face .ask-fault').textContent));
    await page.locator('#face-files').setInputFiles({ name: 'Own.ttf', mimeType: 'font/ttf', buffer: Buffer.from('000100000000000000000000', 'hex') });
    await page.waitForFunction(() => /Own\.ttf is a TrueType font/.test(document.querySelector('#face .ask-fault').textContent));
    await page.locator('#face-files').setInputFiles([{ name: 'OwnGrotesk.woff2', mimeType: 'font/woff2', buffer: await readFile(FONT) }, { name: 'OwnGrotesk-Italic.woff2', mimeType: 'font/woff2', buffer: await readFile(ITALIC) }]);
    await page.waitForFunction(() => document.querySelectorAll('#face-found li').length === 2);
    const found = await page.locator('#face-found li').allInnerTexts();
    assert.match(found[0], /OwnGrotesk\.woff2[^]*Upright · Weight 200–900 · Width 75–125 %[^]*Alternate letters: /);
    assert.match(found[1], /OwnGrotesk-Italic\.woff2[^]*Italic · /);
    assert.equal(await page.locator('#face-family').inputValue(), 'Hubot Sans', 'the name its file has is offered');
    await page.locator('#face-family').fill('Own Grotesk');
    await page.locator('#face-add').click();
    await page.waitForFunction(() => /needs its licence/.test(document.querySelector('#face .ask-fault').textContent));
    await page.locator('#face-licence-file').setInputFiles(join(folder, 'licence.pdf'));
    await page.waitForFunction(() => /licence\.pdf is no text file/.test(document.querySelector('#face .ask-fault').textContent));
    await page.locator('#face-licence-file').setInputFiles(join(folder, 'licence.txt'));
    await page.waitForFunction(() => document.querySelector('#face-licence').value.startsWith('Own Grotesk may'));
    assert.equal(await fault.isVisible(), false);
    await page.locator('#face-add').click();
    await dialog.waitFor({ state: 'hidden' });

    // It is chosen where it was asked for, with its axes, and the preview has fetched it and is drawn in it.
    assert.equal(await main.locator('option:checked').textContent(), 'Own Grotesk');
    assert.deepEqual(await page.locator('[data-axes] [data-axis]').evaluateAll((all) => all.map((one) => one.dataset.axis)), ['wght', 'wdth', 'spacing', 'line-height']);
    assert.equal(await page.locator('[data-axes] [data-axis="wdth"]').inputValue(), '100', 'the width a page has without a setting');
    assert.match(await page.locator('[data-own-faces] li').innerText(), /Own Grotesk[^]*Weight 200–900 · Width 75–125 % · Italic/);
    await page.waitForFunction(async () => {
      const preview = document.getElementById('preview').contentDocument;
      return /^"?Own Grotesk/.test(preview.defaultView.getComputedStyle(preview.querySelector('.kz-hero h1')).fontFamily) && [...preview.fonts].some((face) => /Own Grotesk/.test(face.family) && face.status === 'loaded');
    });
    assert.match(await page.locator('[data-specimen]').evaluate((node) => getComputedStyle(node).fontFamily), /Own Grotesk/);

    // It is saved beside the design, and the export carries it with its licence.
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    assert.deepEqual((await readdir(join(folder, 'typefaces'))).sort(), ['LICENSE-own-grotesk.txt', 'OwnGrotesk-Italic.woff2', 'OwnGrotesk.woff2']);
    await page.locator('#exports-open').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
    const files = unzip(await readFile(await download.path()));
    assert.deepEqual(checkDesign(JSON.parse(files.get('design.json')), [...files.keys()]), []);
    assert.ok(files.get('typefaces/OwnGrotesk.woff2').equals(await readFile(FONT)));
    assert.equal(files.get('typefaces/LICENSE-own-grotesk.txt').toString(), 'Own Grotesk may be used on websites.\n');

    // One step back takes it away, one forward brings it again, and so does the design opened anew.
    await page.locator('#undo').click();
    await page.waitForFunction((value) => document.querySelector('[data-font="main"]').value === value, before);
    assert.equal(await page.locator('[data-own-faces] li').count(), 0);
    await page.locator('#redo').click();
    await page.waitForFunction(() => document.querySelector('[data-own-faces] li'));
    assert.equal(await main.locator('option:checked').textContent(), 'Own Grotesk');
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('[data-font="main"] option:checked')?.textContent === 'Own Grotesk');

    // Its files gone from beside the design, it is told of where it was, and the design goes on naming it until somebody
    // removes it. With the files back it is shown again.
    const unsaved = () => page.waitForFunction(() => document.getElementById('status-text').textContent !== 'Saved');
    const settled = () => page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    const named = async () => JSON.parse(await readFile(join(folder, 'example.design.json'), 'utf8')).assets.typefaces?.some(({ family }) => family === 'Own Grotesk') ?? false;
    const listed = page.locator('[data-own-faces] li');
    await page.locator('.chapter', { hasText: 'Typography' }).click();
    await rename(join(folder, 'typefaces'), join(folder, 'moved'));
    await listed.filter({ hasText: 'Cannot be shown' }).waitFor();
    assert.match(await listed.innerText(), /^Own Grotesk/);
    const saves = [];
    page.on('response', (response) => response.url().endsWith('/api/save') && saves.push(response.status()));
    await page.locator('.chapter').first().click();
    await page.locator('[data-path="project.name"]').fill('Another');
    await unsaved();
    await settled();
    assert.deepEqual([await named(), saves.at(-1)], [true, 200]);
    await page.locator('.chapter', { hasText: 'Typography' }).click();
    await page.locator('[data-remove-face="Own Grotesk"]').click();
    await unsaved();
    await settled();
    assert.deepEqual([await named(), await listed.count()], [false, 0]);
    await page.locator('#undo').click();
    await listed.filter({ hasText: 'Cannot be shown' }).waitFor();
    await settled();
    assert.equal(await named(), true);
    await rename(join(folder, 'moved'), join(folder, 'typefaces'));
    await listed.filter({ hasText: 'Weight 200–900' }).waitFor();
    assert.equal(await main.locator('option:checked').textContent(), 'Own Grotesk');

    // Removed, no role has it.
    await page.locator('[data-remove-face="Own Grotesk"]').click();
    assert.equal(await page.locator('[data-own-faces] li').count(), 0);
    assert.notEqual(await main.locator('option:checked').textContent(), 'Own Grotesk');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
    await rm(folder, { recursive: true, force: true });
  }
});
