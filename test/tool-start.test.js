// The tool started with no design: Konzilo's own, drawn by Konzilo's core, which has no file until it is saved, and an
// export a site takes in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { checkDesign, designCss, wholeDesign } from '../node_modules/@konzilo/core/src/design/index.js';
import standard from '../node_modules/@konzilo/core/src/design/default/design.json' with { type: 'json' };
import { unzip } from '../node_modules/@konzilo/core/src/design/zip.js';
import { openFile } from '../tool/design.js';
import { startTool } from '../tool/server.js';
import { writePlainDesign } from './helpers/plain-design.js';

const chosen = async (page, which) => {
  await page.locator('#exports-open').click();
  await page.locator(which).click();
};

test('started with no design, the tool shows Konzilo’s own, exports it, and asks where to save it once', { timeout: 180000 }, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'konzilo-start-'));
  await writePlainDesign(join(folder, 'taken.design.json'));
  const tool = await startTool({ port: 0, open: false, folder });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(tool.url);
    await page.waitForFunction(() => document.getElementById('preview').contentDocument.querySelector('.kz-hero'));
    const status = () => page.locator('#status-text').textContent();
    assert.equal(await status(), 'Not saved');
    assert.equal(await page.locator('#status').getAttribute('data-state'), 'draft');
    // The default design's values, as Konzilo reads them, on the page Konzilo's core has drawn.
    const css = await page.locator('#design').textContent();
    assert.equal(css.replace(/\/design-files\/(?:konzilo-default\/)?/g, ''), designCss(wholeDesign(standard)));
    // Exported before it has a file: a zip Konzilo takes in, which writes nothing here.
    const [download] = await Promise.all([page.waitForEvent('download'), chosen(page, '#export')]);
    assert.match(download.suggestedFilename(), /\.zip$/);
    const files = unzip(await readFile(await download.path()));
    assert.deepEqual(checkDesign(JSON.parse(files.get('design.json')), [...files.keys()]), []);
    assert.match(await page.locator('#notice').textContent(), /konzilo design import/);
    assert.deepEqual(await readdir(folder), ['logo-dark.svg', 'logo.svg', 'taken.design.json']);

    // A change is kept while the tool runs, and says all the while that it has no file.
    await page.locator('[data-path="project.name"]').fill('Lantern Row');
    await page.waitForTimeout(700);
    assert.equal(await status(), 'Not saved');
    await page.reload();
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Not saved');
    assert.equal(await page.locator('[data-path="project.name"]').inputValue(), 'Lantern Row');

    // What goes beside the design's file asks for the file first, and Cancel leaves all as it was.
    await chosen(page, '#presentation');
    await page.locator('#place').waitFor({ state: 'visible' });
    assert.match(await page.locator('.place-why').textContent(), /presentation/);
    await page.locator('#place-cancel').click();
    await page.locator('#place').waitFor({ state: 'hidden' });
    assert.equal(await status(), 'Not saved');

    // The first save offers the design's name and the folder the tool was started in, and never takes a file unasked.
    await page.keyboard.press('ControlOrMeta+s');
    await page.locator('#place').waitFor({ state: 'visible' });
    assert.deepEqual([await page.locator('#place-file').inputValue(), await page.locator('#place-folder').inputValue()], ['lantern-row.design.json', folder]);
    await page.locator('#place-file').fill('taken');
    await page.locator('#place-save').click();
    await page.locator('.place-fault').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#place-save').textContent(), 'Replace');
    assert.equal((await openFile(join(folder, 'taken.design.json'))).project.name, 'Example', 'nothing is replaced yet');
    await page.locator('#place-file').fill('lantern-row');
    assert.equal(await page.locator('#place-save').textContent(), 'Save');
    await page.locator('#place-save').click();
    await page.waitForFunction(() => document.getElementById('status-text').textContent === 'Saved');
    const path = join(folder, 'lantern-row.design.json');
    assert.equal((await openFile(path)).project.name, 'Lantern Row');
    assert.equal(await page.locator('#save-as').isVisible(), false);

    // From then on every change is saved by itself, and what is saved opens with its choices.
    await page.locator('[data-path="project.slogan"]').first().evaluate((node) => {
      node.value = 'Light, kept simple';
      node.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => document.getElementById('status').dataset.state === 'busy');
    await page.waitForFunction(() => document.getElementById('status').dataset.state === 'saved');
    assert.equal((await openFile(path)).project.slogan, 'Light, kept simple');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await tool.close();
    await rm(folder, { recursive: true, force: true });
  }
});
