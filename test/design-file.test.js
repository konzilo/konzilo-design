// A design's file: as the tool saves and exports it, as Konzilo's own import reads it, and as the tool opens it again.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readDesign } from '../node_modules/@konzilo/core/src/design/read.js';
import { unzip } from '../core/src/design/zip.js';
import { drawnDesign, exportZip, fileOfDesign, openDesign, savedDesign } from '../src/design-file/index.js';
import { withDefaults } from '../src/generator/defaults.js';
import { defaultInputs } from '../src/generator/index.js';

const svg = (fill) => `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" fill="${fill}"/></svg>`;
const uri = (text, type = 'image/svg+xml') => `data:${type};base64,${Buffer.from(text).toString('base64')}`;
// Whole, as the tool holds them.
const inputs = (typefaces = {}) => ({ ...defaultInputs(), typefaces: { main: 'Inter', monospace: 'JetBrains Mono', ...typefaces } });
const chosen = () => ({
  inputs: { ...inputs(), 'corner-profile': 60 },
  project: { name: 'A name', slogan: 'A slogan', menu: [{ label: 'One' }], logo: uri(svg('#102030')), 'logo-dark': uri(svg('#f0f0f0')), icon: uri(svg('#405060')) },
});
const read = async (bytes) => {
  const { refusals, ...taken } = await readDesign(bytes);
  assert.deepEqual(refusals, undefined);
  return taken;
};

test('an exported design is taken in by Konzilo, with only the typefaces it uses and its own logo and icon', async () => {
  const zip = exportZip(chosen());
  assert.deepEqual([...unzip(zip).keys()].sort(), [
    'design.json', 'icon.svg', 'logo-dark.svg', 'logo.svg',
    'typefaces/Inter-Italic-VF.woff2', 'typefaces/Inter-VF.woff2', 'typefaces/JetBrainsMono-Italic-VF.woff2', 'typefaces/JetBrainsMono-VF.woff2',
    'typefaces/LICENSE-inter.txt', 'typefaces/LICENSE-jetbrains-mono.txt',
  ]);
  const { design, files } = await read(zip);
  assert.deepEqual(design.assets.typefaces.map(({ family }) => family), ['Inter', 'JetBrains Mono']);
  assert.equal(files.get('logo.svg').toString(), svg('#102030'));
  assert.equal(files.get('icon.svg').toString(), svg('#405060'));
});

test('an exported design opened again has its choices, its sample content, its logos and its icon', async () => {
  const { inputs: kept, project } = await openDesign(exportZip(chosen()));
  assert.deepEqual({ inputs: kept, project }, chosen());
});

test('a design with no logo of its own exports none, so that a site keeps the one it has', async () => {
  const { design } = await read(exportZip({ inputs: inputs(), project: { name: 'A name' } }));
  assert.deepEqual(Object.keys(design.assets), ['typefaces']);
});

test('a typeface of the computer\'s goes without a file, since Konzilo looks for it there', async () => {
  const { design } = await read(exportZip({ inputs: inputs({ main: 'Georgia, serif', monospace: 'ui-monospace, monospace' }), project: {} }));
  assert.equal(design.assets, undefined);
});

test('a saved design names its own files beside it, and is itself taken in where it needs none', async () => {
  const plain = savedDesign({ inputs: inputs({ main: 'Mona Sans', monospace: 'Mona Sans Mono' }), project: { name: 'A name' } });
  assert.equal(plain.design.assets, undefined);
  assert.equal(plain.files.size, 0);
  await read(Buffer.from(plain.text));

  const { design, files } = savedDesign(chosen());
  assert.deepEqual([design.assets.logo, design.assets['logo-dark'], design.assets.icon], ['logo.svg', 'logo-dark.svg', 'icon.svg']);
  assert.deepEqual([...files.keys()], ['logo.svg', 'logo-dark.svg', 'icon.svg']);
  assert.ok(!JSON.stringify(design.tool).includes('data:'));
});

test('a saved design opened again has its choices, its logos read from beside it', async () => {
  const { text, files } = savedDesign(chosen());
  const opened = await openDesign(Buffer.from(text), (path) => files.get(path) ?? null);
  assert.deepEqual({ inputs: opened.inputs, project: opened.project }, chosen());
  assert.deepEqual(opened.notes, []);
});

// A design as whoever changed its file by hand has left it: `changes` made to the file that the tool saved.
const byHand = (changes, document = { inputs: inputs(), project: { name: 'A name' } }) => {
  const { design } = savedDesign(document);
  changes(design);
  return design;
};
const opening = (design, files = {}) => openDesign(Buffer.from(JSON.stringify(design)), (path) => files[path] ?? null);
const grain = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="1"/></svg>');
const GROUND = 'url("pictures/grain.svg") #fff';

test('a picture in a ground, which no choice gives, is kept through a save and an export, and drawn', async () => {
  const opened = await opening(byHand((design) => { design.values['--kz-page-fill-light'] = GROUND; }), { 'pictures/grain.svg': grain });
  assert.deepEqual(opened.notes, []);
  assert.deepEqual(opened.kept.values, { '--kz-page-fill-light': GROUND });

  const { design, files } = savedDesign(opened, opened.placed);
  assert.equal(design.values['--kz-page-fill-light'], GROUND);
  assert.ok(files.get('pictures/grain.svg').equals(grain));

  const exported = await read(exportZip(opened));
  assert.equal(exported.design.values['--kz-page-fill-light'], GROUND);
  assert.ok(exported.files.get('pictures/grain.svg'));

  const [, address] = /^url\("([^"]+)"\) #fff$/.exec(drawnDesign(opened).values['--kz-page-fill-light']);
  assert.ok(fileOfDesign(address).equals(grain));

  const again = await openDesign(Buffer.from(savedDesign(opened, opened.placed).text), (path) => files.get(path) ?? null);
  assert.deepEqual([again.kept, again.notes], [opened.kept, []]);
});

test('a value and a setting that no choice gives are kept as they stand, and the others follow the choices', async () => {
  const opened = await opening(byHand((design) => {
    design.values['--kz-easing-standard'] = 'cubic-bezier( .3, 0, .1, 1 )';
    design.settings.type.body['features-from'] = '47rem';
  }));
  assert.deepEqual([opened.kept, opened.notes], [{ values: { '--kz-easing-standard': 'cubic-bezier( .3, 0, .1, 1 )' }, settings: { 'type.body.features-from': '47rem' } }, []]);

  const plain = savedDesign({ inputs: inputs(), project: { name: 'A name' } }).design;
  const { design } = savedDesign({ ...opened, inputs: { ...opened.inputs, 'corner-profile': 1 } });
  assert.equal(design.values['--kz-easing-standard'], 'cubic-bezier( .3, 0, .1, 1 )');
  assert.equal(design.settings.type.body['features-from'], '47rem');
  assert.notEqual(design.values['--kz-radius-card'], plain.values['--kz-radius-card']);
});

test('choices changed in a file that the tool wrote give their values, and what it keeps stays', async () => {
  const { text } = savedDesign(await opening(byHand((design) => { design.values['--kz-easing-standard'] = 'ease-out'; })));
  const design = JSON.parse(text);
  design.tool.inputs['corner-profile'] = 1;
  const opened = await opening(design);
  assert.deepEqual(opened.kept, { values: { '--kz-easing-standard': 'ease-out' } });
  assert.equal(savedDesign(opened).design.values['--kz-radius-card'], savedDesign({ ...opened, kept: undefined }).design.values['--kz-radius-card']);
});

test('what Konzilo cannot take in is told and left out, and the rest is kept', async () => {
  const opened = await opening(byHand((design) => {
    Object.assign(design.values, {
      '--kz-easing-standard': 'ease-out', '--kz-page-fill-dark': 'red; color: blue', '--kz-duration-feedback': 90, '--kz-nothing': '1px',
      '--kz-page-fill-light': 'url("pictures/gone.png") #fff', '--kz-raised-background-light': 'url("notes.txt")',
    });
    design.settings.header.search = 'sideways';
    design.settings.header.nothing = true;
  }), { 'notes.txt': Buffer.from('No picture.') });
  assert.deepEqual(opened.kept, { values: { '--kz-easing-standard': 'ease-out' } });
  for (const named of ['--kz-page-fill-dark', '--kz-duration-feedback', '--kz-nothing', 'pictures/gone.png', 'notes.txt', 'header.search', 'header.nothing']) {
    assert.equal(opened.notes.filter((note) => note.includes(named) && note.includes('saved without it at the next change')).length, 1, named);
  }
  savedDesign(opened);
});

test('a kept picture whose place is taken goes by another name, which its value follows', async () => {
  const opened = await opening(byHand((design) => { design.values['--kz-page-fill-light'] = 'url("logo.svg") repeat, #fff'; }), { 'logo.svg': grain });
  const { design, files } = savedDesign({ ...opened, project: { ...opened.project, logo: uri(svg('#102030')) } }, opened.placed);
  assert.equal(files.size, 2);
  const [, path] = /^url\("([^"]+)"\) repeat, #fff$/.exec(design.values['--kz-page-fill-light']);
  assert.notEqual(path, design.assets.logo);
  assert.ok(files.get(path).equals(grain));
});

test('a logo gone from beside the design is told, and the design opens without it', async () => {
  const { text, files } = savedDesign(chosen());
  const { project, notes } = await openDesign(Buffer.from(text), (path) => (path === 'logo.svg' ? null : files.get(path)));
  assert.equal(project.logo, undefined);
  assert.ok(project['logo-dark']);
  assert.deepEqual(notes, ['The design’s logo, logo.svg, is not beside it, so the design is shown without one.']);
});

test('a design from an older version of the tool is brought forward', async () => {
  const older = { format: 1, inputs: { ...inputs(), breadcrumbs: { show: true, separator: 'slash', home: 'word', current: true, narrow: 'trail' }, table: { 'caption-place': 'below' } }, project: { name: 'A name', logo: uri(svg('#102030')) }, resolved: { anything: true } };
  const opened = await openDesign(Buffer.from(JSON.stringify(older)));
  assert.equal(opened.inputs.breadcrumbs.narrow, 'whole');
  assert.equal(opened.inputs.table, undefined);
  assert.equal(opened.project.logo, uri(svg('#102030')));
  assert.equal(opened.brought, 'older');
  await read(exportZip(opened));
});

test('a file that is no design the tool can open says why, and what to do', async () => {
  const says = (file, pattern) => assert.rejects(openDesign(Buffer.from(typeof file === 'string' ? file : JSON.stringify(file))), pattern);
  await says('not json', /is not a design/);
  await says({ hello: 1 }, /is not a design/);
  await says({ format: 9, inputs: {} }, /a newer version/);
  await says({ konzilo: '7', tool: { inputs: defaultInputs() } }, /made for Konzilo 7, and this version of the tool makes designs for Konzilo 0\.\d+\. Get a newer version/);
  await says({ konzilo: '0.45', values: {} }, /made without this tool/);
  await says({ konzilo: '0.45', tool: { inputs: { ...defaultInputs(), 'corner-profile': 'round' } } }, /corner-profile/);
});

test('a design Konzilo refuses is refused in words for whoever makes it', () => {
  const refused = (changes, pattern) => assert.throws(() => savedDesign({ inputs: { ...inputs(), ...changes }, project: {} }), pattern);
  refused({ typefaces: { main: 'Foo; }', monospace: 'Mona Sans Mono' } }, /The typeface of the text cannot be written “Foo; }”\. Write the family’s name, such as Georgia/);
  refused({ page: { 'fill-dark': 'linear-gradient(#fff' } }, /The page’s own colour in dark mode cannot be “linear-gradient\(#fff”\. Write one colour or one gradient/);
});

test('Konzilo\'s default design is opened as any other', async () => {
  const standard = readFileSync(new URL('../core/src/design/default/design.json', import.meta.url));
  const { inputs: kept, project } = await openDesign(standard, (path) => readFileSync(new URL(`../core/src/design/default/${path}`, import.meta.url)));
  const { tool } = JSON.parse(standard);
  assert.deepEqual(kept, withDefaults(tool.inputs));
  assert.deepEqual(Object.keys(project).filter((key) => !Object.hasOwn(tool.project, key)), ['logo', 'logo-dark']);
});
