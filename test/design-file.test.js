// A design's file: as the tool saves and exports it, as Konzilo's own import reads it, and as the tool opens it again.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readDesign } from '../node_modules/@konzilo/core/src/design/read.js';
import { unzip } from '../core/src/design/zip.js';
import { drawnDesign, exportZip, fileOfDesign, openDesign, savedDesign } from '../src/design-file/index.js';
import { withDefaults } from '../src/generator/defaults.js';
import { defaultInputs } from '../src/generator/index.js';
import { keep, typefaceFrom } from '../src/fonts/own.js';
import { fontFile } from './helpers/font.js';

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

// What is told of a design, by whether a save loses it.
const told = ({ notes }, lost = false) => notes.filter((note) => Boolean(note.lost) === lost).map(({ words }) => words);

test('what Konzilo cannot take in is told and left out, and the rest is kept', async () => {
  const drawing = `data:image/svg+xml;base64,${'A'.repeat(3000)}`;
  const opened = await opening(byHand((design) => {
    Object.assign(design.values, {
      '--kz-easing-standard': 'ease-out', '--kz-page-fill-dark': 'red; color: blue', '--kz-duration-feedback': 90, '--kz-nothing': '1px',
      '--kz-raised-background-light': `url("${drawing}")`, '--kz-raised-background-dark': 'url("https://example.com/a.png")',
    });
    design.settings.header.search = 'sideways';
    design.settings.header.nothing = true;
    design.settings.tabs = 'none';
    design.mine = { colour: 'red' };
    design.assets = { hero: 'hero.png', icon: '../icon.png' };
  }));
  assert.deepEqual(opened.kept, { values: { '--kz-easing-standard': 'ease-out' } });
  const lost = told(opened, true);
  for (const named of ['--kz-page-fill-dark', '--kz-duration-feedback', '--kz-nothing', '--kz-raised-background-light', '--kz-raised-background-dark', 'header.search', 'header.nothing', '‘settings.tabs’', '‘mine’', '‘hero’', '../icon.png']) {
    assert.equal(lost.filter((note) => note.includes(named)).length, 1, `${named}: ${lost.join('\n')}`);
  }
  assert.deepEqual([lost.length, told(opened)], [11, []]);
  // An address that is no path is not said to be away, and none is told of at any length.
  assert.ok(lost.every((note) => !note.includes('beside the design.') && note.length < 500 && !note.includes('native code')), lost.join('\n'));
  savedDesign(opened);

  for (const values of [[], 'none']) assert.match(told(await opening(byHand((design) => { design.values = values; })), true).join(), /‘values’ must be a JSON object/);
});

test('what is not beside the design is told, shown and exported without, and named by its file as before', async () => {
  const typeface = typefaceFrom({ family: 'Mine', licence: 'Free to use.', fonts: [{ id: keep(fontFile({})), name: 'mine.woff2' }] });
  const document = { ...chosen(), inputs: { ...inputs({ heading: typeface.value }) }, project: { ...chosen().project, typefaces: [typeface] } };
  const design = byHand(({ values }) => { Object.assign(values, { '--kz-page-fill-light': GROUND, '--kz-page-fill-dark': 'url("ground.png")', '--kz-easing-standard': 'ease-out' }); }, document);
  design.$schema = 'https://example.com/design.json';
  design.tool.author = 'Somebody';
  const { files } = savedDesign(document);
  const all = { ...Object.fromEntries(files), 'pictures/grain.svg': grain, 'ground.png': Buffer.from('No picture.') };
  // The logo for dark ground is no picture either, and the typeface lacks its licence alone.
  const { 'logo.svg': logo, 'typefaces/LICENSE-mine.txt': licence, 'pictures/grain.svg': picture, ...there } = { ...all, 'logo-dark.svg': Buffer.from('Nor this.') };
  const opened = await opening(design, there);
  assert.deepEqual([opened.project.logo, opened.project['logo-dark'], opened.project.typefaces, Boolean(opened.project.icon)], [undefined, undefined, undefined, true]);
  assert.deepEqual(told(opened, true), []);
  const notes = told(opened);
  assert.equal(notes.length, 5, notes.join('\n'));
  for (const [named, why] of [['logo.svg', /is not beside/], ['typefaces/LICENSE-mine.txt', /is not beside/], ['pictures/grain.svg', /is not beside/], ['logo-dark.svg', /is no picture/], ['ground.png', /is no picture/]]) {
    assert.match(notes.find((note) => note.includes(named)), why);
  }

  // Shown and exported without them, with what can be.
  const drawn = drawnDesign(opened);
  assert.deepEqual([drawn.values['--kz-page-fill-light'], drawn.values['--kz-easing-standard']], [drawnDesign({ ...opened, kept: undefined }).values['--kz-page-fill-light'], 'ease-out']);
  const exported = await read(exportZip(opened));
  assert.deepEqual([Object.keys(exported.design.assets).sort(), exported.design.values['--kz-easing-standard']], [['icon', 'typefaces'], 'ease-out']);

  // Saved, whatever else is changed, they stand as they stood, and put back they are the design's again.
  const saved = savedDesign({ ...opened, project: { ...opened.project, name: 'Another' } }, opened.placed);
  assert.deepEqual([saved.design.$schema, saved.design.assets, saved.design.values, saved.design.tool.author], [design.$schema, design.assets, design.values, 'Somebody']);
  assert.deepEqual([...saved.files.keys()], ['icon.svg']);
  const again = await opening(saved.design, { ...all, 'ground.png': undefined });
  assert.deepEqual(again.project, { ...document.project, name: 'Another' });
  assert.deepEqual(again.kept.away, ['--kz-page-fill-dark']);

  // A new logo takes the place of the one away. Any other file leaves its name to it.
  const other = savedDesign({ ...opened, project: { ...opened.project, logo: uri(svg('#aabbcc')) } }, opened.placed);
  assert.deepEqual([other.design.assets.logo, other.design.assets['logo-dark'], other.files.get('logo.svg').toString()], ['logo.svg', 'logo-dark.svg', svg('#aabbcc')]);
  const named = byHand(({ values }) => { values['--kz-page-fill-light'] = 'url("logo.svg")'; });
  const taken = savedDesign({ ...await opening(named), project: { logo: uri(svg('#aabbcc')) } });
  assert.deepEqual([taken.design.values['--kz-page-fill-light'], taken.design.assets.logo], ['url("logo.svg")', 'logo-2.svg']);
  const face = typefaceFrom({ family: 'Else', licence: 'Free to use.', fonts: [{ id: keep(fontFile({ weight: 700 })), name: 'mine.woff2' }] });
  const both = savedDesign({ ...opened, project: { ...opened.project, typefaces: [face] } }, opened.placed).design.assets.typefaces;
  assert.deepEqual(both.filter(({ family }) => ['Mine', 'Else'].includes(family)).map(({ family, upright }) => [family, upright]).sort(), [['Else', 'typefaces/mine-2.woff2'], ['Mine', 'typefaces/mine.woff2']]);
});

test('a value of the file that does not go with a setting is named where Konzilo refuses the two together', async () => {
  const opened = await opening(byHand((design) => { Object.assign(design.values, { '--kz-typeface-main': 'var(--kz-typeface-heading)', '--kz-easing-standard': 'ease-out' }); }, { inputs: inputs({ heading: 'Georgia, serif' }), project: {} }));
  assert.deepEqual(told(opened, true), []);
  const { heading, ...typefaces } = opened.inputs.typefaces;
  assert.throws(() => savedDesign({ ...opened, inputs: { ...opened.inputs, typefaces } }), /^Error: --kz-typeface-main, which is set in the design’s file, does not go with the settings\. Reset it on the page Start, or take it out of the file\. .*in a circle/);
});

test('an export too large says what weighs the most', async () => {
  const picture = Buffer.concat([grain, Buffer.alloc(50_000_000, ' ')]);
  const opened = await opening(byHand((design) => { design.values['--kz-page-fill-light'] = GROUND; }), { 'pictures/grain.svg': picture });
  assert.throws(() => exportZip(opened), /The largest is pictures\/grain\.svg, of 5\d MB\. Make it smaller, or leave it out/);
});

test('a kept picture whose place is taken goes by another name, which its value follows', async () => {
  const opened = await opening(byHand((design) => { design.values['--kz-page-fill-light'] = 'url("logo.svg") repeat, #fff'; }), { 'logo.svg': grain });
  const { design, files } = savedDesign({ ...opened, project: { ...opened.project, logo: uri(svg('#102030')) } }, opened.placed);
  assert.equal(files.size, 2);
  const [, path] = /^url\("([^"]+)"\) repeat, #fff$/.exec(design.values['--kz-page-fill-light']);
  assert.notEqual(path, design.assets.logo);
  assert.ok(files.get(path).equals(grain));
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
