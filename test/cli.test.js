import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { unzip, zipFiles } from '../node_modules/@konzilo/core/src/design/zip.js';
import standard from '../node_modules/@konzilo/core/src/design/default/design.json' with { type: 'json' };
import { checkDesign } from '../node_modules/@konzilo/core/src/design/index.js';
import { keep, typefaceFrom } from '../src/fonts/own.js';
import { newDocument, saveFile } from '../tool/design.js';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const run = (folder, ...args) => spawnSync(process.execPath, [here('../bin/konzilo-design.js'), ...args], { cwd: folder, encoding: 'utf8' });
const inFolder = (name, work) => test(name, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'konzilo-design-cli-'));
  try {
    await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
const older = { format: 1, inputs: { 'brand-colors': { primary: '#168b83' }, table: { lines: 'rows' } }, project: { name: 'Example' }, resolved: {} };

inFolder('check says whether Konzilo takes a design in, and whether its values are those its choices give', async (folder) => {
  await copyFile(here('../examples/example.design.json'), join(folder, 'mine.design.json'));
  const good = run(folder, 'check', 'mine.design.json');
  assert.deepEqual([good.status, good.stderr], [0, '']);
  assert.match(good.stdout, /^mine\.design\.json is a design for Konzilo \d+\.\d+/);

  const design = JSON.parse(await readFile(join(folder, 'mine.design.json'), 'utf8'));
  design.tool.inputs['brand-colors'].primary = '#1d4ed8';
  await writeFile(join(folder, 'stale.design.json'), JSON.stringify(design));
  const stale = run(folder, 'check', 'stale.design.json');
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /values are not those that its choices give.*konzilo-design resolve stale\.design\.json/s);

  design.values['--kz-page-fill-light'] = 'url(https://example.com/a.png)';
  await writeFile(join(folder, 'refused.design.json'), JSON.stringify(design));
  const refused = run(folder, 'check', 'refused.design.json');
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /The page’s own colour in light mode cannot be “url\(/);
});

inFolder('resolve writes the values that the choices give, brings an older file forward, and keeps the file as it was beside it', async (folder) => {
  const path = join(folder, 'mine.design.json');
  await writeFile(path, JSON.stringify(older));
  const told = run(folder, 'check', 'mine.design.json');
  assert.equal(told.status, 1);
  assert.match(told.stderr, /older version of the tool.*konzilo-design resolve mine\.design\.json/s);
  assert.equal(run(folder, 'resolve', 'mine.design.json').status, 0);
  assert.deepEqual(checkDesign(JSON.parse(await readFile(path, 'utf8')), []), []);
  assert.deepEqual(JSON.parse(await readFile(join(folder, 'mine.design.bak.json'), 'utf8')), older);
  assert.equal(run(folder, 'check', 'mine.design.json').status, 0);
  // A second time there is nothing to change, so the backup stays what it was.
  assert.equal(run(folder, 'resolve', 'mine.design.json').status, 0);
  assert.deepEqual(JSON.parse(await readFile(join(folder, 'mine.design.bak.json'), 'utf8')), older);
});

inFolder('values that no choice gives are kept by resolve and by an export, and check names them', async (folder) => {
  const path = join(folder, 'mine.design.json');
  const design = JSON.parse(await readFile(here('../examples/example.design.json'), 'utf8'));
  design.values['--kz-page-fill-light'] = 'url("grain.svg") #fff';
  design.settings.header['search-blur'] = !design.settings.header['search-blur'];
  await writeFile(join(folder, 'grain.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
  await writeFile(path, JSON.stringify(design));

  const told = run(folder, 'check', 'mine.design.json');
  assert.deepEqual([told.status, told.stderr], [0, '']);
  assert.match(told.stdout, /^mine\.design\.json is a design for Konzilo \d+\.\d+\. 2 values are its own, and not made from its choices:\n- --kz-page-fill-light: url\("grain\.svg"\) #fff\n- header\.search-blur: (?:true|false)\nTo have one made from the choices, take it out of the file and run: konzilo-design resolve mine\.design\.json\n$/);

  const resolved = run(folder, 'resolve', 'mine.design.json');
  assert.equal(resolved.status, 0);
  assert.match(resolved.stdout, /^2 values are the design’s own, and not made from its choices:\n- --kz-page-fill-light: url\("grain\.svg"\) #fff\n- header\.search-blur/);
  const { values, settings, tool } = JSON.parse(await readFile(path, 'utf8'));
  assert.deepEqual({ values, settings }, { values: design.values, settings: design.settings });

  assert.equal(run(folder, 'export', 'mine.design.json', '-o', 'mine.zip').status, 0);
  const files = unzip(await readFile(join(folder, 'mine.zip')));
  assert.deepEqual(checkDesign(JSON.parse(files.get('design.json')), [...files.keys()]), []);
  assert.equal(JSON.parse(files.get('design.json')).values['--kz-page-fill-light'], 'url("grain.svg") #fff');

  // Its choices changed by hand after that are still found out, and give their values.
  tool.inputs['corner-profile'] = tool.inputs['corner-profile'] === 0 ? 100 : 0;
  await writeFile(path, JSON.stringify({ ...design, values, settings, tool }));
  assert.match(run(folder, 'check', 'mine.design.json').stderr, /values are not those that its choices give/);
  assert.equal(run(folder, 'resolve', 'mine.design.json').status, 0);
  const again = JSON.parse(await readFile(path, 'utf8')).values;
  assert.equal(again['--kz-page-fill-light'], 'url("grain.svg") #fff');
  assert.notEqual(again['--kz-radius-card'], values['--kz-radius-card']);
});

inFolder('each command says what it has left out of a design, and no word of a design reaches a terminal as more than words', async (folder) => {
  const path = join(folder, 'mine.design.json');
  const design = JSON.parse(await readFile(here('../examples/example.design.json'), 'utf8'));
  // A picture that is not there, and a name with what makes a terminal write in red.
  design.values['--kz-page-fill-light'] = 'url("grain.svg") #fff';
  design.assets = { ...design.assets, icon: 'icon.png' };
  await writeFile(join(folder, 'icon.png'), 'No picture.');
  await writeFile(path, JSON.stringify(design));
  const away = 'The picture grain.svg, in the design’s value --kz-page-fill-light, is not beside the design.\nThe design’s icon, icon.png, is no picture by its name and its contents. Konzilo takes an SVG, a PNG, a JPEG or a WebP, each with the ending of its kind.\n';
  const checked = run(folder, 'check', 'mine.design.json');
  assert.deepEqual([checked.status, checked.stderr, checked.stdout], [1, away, '']);
  for (const [args, out, end] of [
    [['export', 'mine.design.json', '-o', 'mine.zip'], /^mine\.zip\nGive it/, 'They are not in the export.\n'],
    [['design-md', 'mine.design.json', '-o', 'mine.md'], /^\S+mine\.md\n$/, 'They are not in DESIGN.md.\n'],
    [['presentation', 'mine.design.json', '-o', 'presentation.zip'], /^\S+presentation\.zip\n$/, 'They are not in the presentation.\n'],
    [['resolve', 'mine.design.json'], /^1 value is the design’s own/, 'The file still names them.\n'],
  ]) {
    const { status, stdout, stderr } = run(folder, ...args);
    assert.deepEqual([status, stderr], [0, away + end], args.join(' '));
    assert.match(stdout, out);
  }
  const file = JSON.parse(await readFile(path, 'utf8'));
  assert.deepEqual([file.values['--kz-page-fill-light'], file.assets.icon], ['url("grain.svg") #fff', 'icon.png']);

  file['\u001b[31mmine'] = true;
  delete file.assets.icon;
  file.values['--kz-page-fill-light'] = '#fff';
  await writeFile(path, JSON.stringify(file));
  const red = run(folder, 'export', 'mine.design.json', '-o', 'mine.zip');
  assert.equal(red.stderr, 'The design has a part ‘ [31mmine’, which Konzilo does not know.\nIt is not in the export.\n');
  const { stderr } = run(folder, 'resolve', 'mine.design.json');
  assert.equal(stderr, 'The design has a part ‘ [31mmine’, which Konzilo does not know.\nIt is no longer in the file; the file as it was is in mine.design.bak.json.\n');
  assert.ok((await readFile(join(folder, 'mine.design.bak.json'), 'utf8')).includes('[31mmine'));
});

inFolder('check takes an exported zip as it takes a design’s file, and resolve leaves a zip alone', async (folder) => {
  await copyFile(here('../examples/example.design.json'), join(folder, 'mine.design.json'));
  assert.equal(run(folder, 'export', 'mine.design.json', '-o', 'mine.zip').status, 0);
  const good = run(folder, 'check', 'mine.zip');
  assert.deepEqual([good.status, good.stderr], [0, '']);
  assert.match(good.stdout, /^mine\.zip is a design for Konzilo \d+\.\d+/);

  const zip = await readFile(join(folder, 'mine.zip'));
  const told = run(folder, 'resolve', 'mine.zip');
  assert.deepEqual([told.status, told.stderr], [1, 'mine.zip is an exported zip, which is not changed in place. Open it, save the design and export it again: konzilo-design mine.zip\n']);
  assert.ok(zip.equals(await readFile(join(folder, 'mine.zip'))));

  const files = unzip(zip);
  const design = JSON.parse(files.get('design.json'));
  design.tool.inputs['brand-colors'].primary = '#1d4ed8';
  files.set('design.json', Buffer.from(JSON.stringify(design)));
  await writeFile(join(folder, 'stale.zip'), zipFiles([...files].map(([name, content]) => ({ name, content }))));
  const stale = run(folder, 'check', 'stale.zip');
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /values are not those that its choices give\. Open it, save the design and export it again: konzilo-design stale\.zip/);
});

inFolder('resolve says which settings a role’s typeface has not, and leaves them out', async (folder) => {
  await writeFile(join(folder, 'mine.design.json'), JSON.stringify({ ...older, inputs: { 'brand-colors': { primary: '#168b83' }, typefaces: { main: 'Lora, Georgia, serif' }, type: { roles: { main: { axes: { wdth: 112 } } } } } }));
  const { status, stdout } = run(folder, 'resolve', 'mine.design.json');
  assert.equal(status, 0);
  assert.match(stdout, /The type roles keep only what their typefaces have:\n- /);
  assert.equal(JSON.parse(await readFile(join(folder, 'mine.design.json'), 'utf8')).tool.inputs.type.roles?.main?.axes, undefined);
});

inFolder('a design with a typeface of its own keeps the settings that typeface has, is found good, and is exported with it', async (folder) => {
  const document = newDocument();
  const licence = 'Own Grotesk may be used on websites.';
  const face = typefaceFrom({ family: 'Own Grotesk', licence, fonts: [{ id: keep(await readFile(here('../src/fonts/HubotSans-VF.woff2'))), name: 'OwnGrotesk.woff2' }] });
  document.project.typefaces = [face];
  document.inputs.typefaces.main = face.value;
  document.inputs.type.roles = { main: { axes: { wdth: 112 } } };
  await saveFile(join(folder, 'mine.design.json'), document);
  assert.deepEqual([run(folder, 'resolve', 'mine.design.json').stdout, run(folder, 'check', 'mine.design.json').status], ['', 0]);
  assert.equal(JSON.parse(await readFile(join(folder, 'mine.design.json'), 'utf8')).tool.inputs.type.roles.main.axes.wdth, 112);
  assert.equal(run(folder, 'export', 'mine.design.json').status, 0);
  assert.equal(unzip(await readFile(join(folder, 'mine.zip'))).get('typefaces/LICENSE-own-grotesk.txt').toString(), licence);
});

inFolder('export writes the zip that konzilo design import takes, beside the design or where it is told', async (folder) => {
  await writeFile(join(folder, 'mine.design.json'), JSON.stringify(standard));
  const { status, stdout } = run(folder, 'export', 'mine.design.json');
  assert.equal(status, 0);
  assert.match(stdout, /mine\.zip.*konzilo design import/s);
  const files = unzip(await readFile(join(folder, 'mine.zip')));
  assert.ok(files.has('design.json') && files.has('typefaces/LICENSE-mona-sans.txt'));
  assert.deepEqual(checkDesign(JSON.parse(files.get('design.json').toString()), [...files.keys()]), []);
  assert.equal(run(folder, 'export', 'mine.design.json', '-o', 'other.zip').status, 0);
  assert.deepEqual((await readdir(folder)).sort(), ['mine.design.json', 'mine.zip', 'other.zip']);
});

inFolder('a command given wrongly says how it is used, and changes nothing', async (folder) => {
  await copyFile(here('../examples/example.design.json'), join(folder, 'mine.design.json'));
  const before = await readFile(join(folder, 'mine.design.json'), 'utf8');
  for (const args of [['check'], ['resolve'], ['export'], ['check', 'mine.design.json', 'more'], ['export', 'mine.design.json', '-o'], ['unknown'], ['--wrong'], ['tool', '--port', 'x'], ['tool', '--status', 'mine.design.json'], ['tool', 'mine.design.json', 'other.design.json']]) {
    const { status, stderr } = run(folder, ...args);
    assert.equal(status, 1, args.join(' '));
    assert.match(stderr, /Usage: konzilo-design|Port must be/, args.join(' '));
  }
  assert.deepEqual([run(folder, 'check', 'none.design.json').status, run(folder, 'check', 'none.design.json').stderr], [1, 'No such file: none.design.json\n']);
  assert.equal(await readFile(join(folder, 'mine.design.json'), 'utf8'), before);
  assert.deepEqual(await readdir(folder), ['mine.design.json']);
});

test('it tells its version and how it is used', () => {
  assert.match(run('.', '--version').stdout, /^\d+\.\d+\.\d+ \(for Konzilo \d+\.\d+/);
  assert.match(run('.', '--help').stdout, /^Usage: konzilo-design/);
});
