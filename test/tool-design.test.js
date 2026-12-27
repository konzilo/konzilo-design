import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkDesign } from '../node_modules/@konzilo/core/src/design/index.js';
import standard from '../node_modules/@konzilo/core/src/design/default/design.json' with { type: 'json' };
import { exportName, newDocument, openFile, placeFor, saveFile, suggestedName } from '../tool/design.js';

const svg = (fill) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="${fill}"/></svg>`);
const uri = (bytes) => `data:image/svg+xml;base64,${bytes.toString('base64')}`;
const inFolder = (name, work) => test(name, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'kn-design-'));
  try {
    await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

inFolder('a new design is Konzilo\'s default design, which a save writes with its values', async (folder) => {
  const path = join(folder, 'new.design.json');
  await saveFile(path, newDocument());
  const design = JSON.parse(await readFile(path, 'utf8'));
  assert.deepEqual([design.values, design.settings], [standard.values, standard.settings]);
  assert.deepEqual(checkDesign(design, []), []);
  assert.deepEqual(await readdir(folder), ['new.design.json'], 'one file, with no logo that would take a site\'s place');
});

inFolder('a saved design opened again is the same document, and saving it again writes nothing', async (folder) => {
  const path = join(folder, 'one.design.json');
  const document = newDocument();
  document.project.logo = uri(svg('red'));
  document.project.icon = uri(svg('blue'));
  const first = await saveFile(path, document);
  assert.deepEqual((await readdir(folder)).sort(), ['icon.svg', 'logo.svg', 'one.design.json']);
  const opened = await openFile(path);
  assert.deepEqual([opened.inputs, opened.project, opened.placed, opened.notes], [document.inputs, document.project, first.placed, []]);
  let wrote = 0;
  await saveFile(path, opened, { placed: opened.placed, beforeWrite: () => { wrote += 1; } });
  assert.equal(wrote, 0);
});

inFolder('no file that was there is written over by an image', async (folder) => {
  const path = join(folder, 'one.design.json');
  await writeFile(join(folder, 'logo.svg'), svg('green'));
  const document = newDocument();
  document.project.logo = uri(svg('red'));
  const { placed } = await saveFile(path, document);
  assert.equal(placed.logo, 'logo-2.svg');
  assert.deepEqual(await readFile(join(folder, 'logo.svg')), svg('green'));
  // Another logo takes another name, and the first back again the name it had.
  document.project.logo = uri(svg('blue'));
  const second = await saveFile(path, document, { placed });
  assert.equal(second.placed.logo, 'logo-3.svg');
  document.project.logo = uri(svg('red'));
  assert.equal((await saveFile(path, document, { placed: second.placed })).placed.logo, 'logo-2.svg');
});

inFolder('a design Konzilo would refuse is not saved, and what was there stays', async (folder) => {
  const path = join(folder, 'one.design.json');
  const document = newDocument();
  await saveFile(path, document);
  const before = await readFile(path, 'utf8');
  document.inputs.page['fill-light'] = 'linear-gradient(#fff';
  document.project.logo = uri(svg('red'));
  await assert.rejects(saveFile(path, document), /The page’s own colour in light mode cannot be/);
  assert.equal(await readFile(path, 'utf8'), before);
  assert.deepEqual(await readdir(folder), ['one.design.json']);
});

inFolder('a design names no file outside its own folder', async (folder) => {
  await writeFile(join(folder, 'secret.svg'), svg('red'));
  await mkdir(join(folder, 'inner'));
  const path = join(folder, 'inner', 'one.design.json');
  await writeFile(path, JSON.stringify({ ...standard, assets: { logo: '../secret.svg' } }));
  const { project, notes } = await openFile(path);
  assert.equal(project.logo, undefined);
  assert.match(notes[0].words, /‘logo’ cannot be ‘\.\.\/secret\.svg’/);
});

inFolder('the first save goes where the dialog says, and says what is wrong with it otherwise', async (folder) => {
  assert.equal(await placeFor({ folder, name: 'mine' }, '/'), join(folder, 'mine.design.json'));
  assert.equal(await placeFor({ folder, name: 'mine.json' }, '/'), join(folder, 'mine.json'));
  assert.equal(await placeFor({ folder: '', name: 'mine' }, folder), join(folder, 'mine.design.json'));
  assert.equal(await placeFor({ folder: '~', name: 'mine' }, folder), join(homedir(), 'mine.design.json'));
  await assert.rejects(placeFor({ folder, name: ' ' }, '/'), /Give the design’s file a name/);
  await assert.rejects(placeFor({ folder, name: '../up' }, '/'), /cannot hold a slash/);
  await assert.rejects(placeFor({ folder: join(folder, 'none'), name: 'mine' }, '/'), /There is no folder .*none\. Write the path of one that exists/);
});

test('the names offered follow the client\'s, in any language', () => {
  assert.equal(suggestedName({ name: 'Åkerö & Söner AB' }), 'åkerö-söner-ab.design.json');
  assert.equal(suggestedName({}), 'design.design.json');
  assert.equal(exportName({ name: 'Example Ltd' }, null), 'example-ltd.zip');
  assert.equal(exportName({ name: 'Example Ltd' }, '/some/where/site.design.json'), 'site.zip');
});
