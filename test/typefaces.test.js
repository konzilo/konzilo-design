import test from 'node:test';
import { TYPEFACES, CATEGORIES, facesIn } from '../src/fonts/catalog.js';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { derive, fitRolesToFaces, validateInputs, sizeAt } from '../src/generator/index.js';
import { designMd } from '../src/design-md/index.js';
import { withDefaults } from '../src/generator/defaults.js';

const read = (path, encoding = 'utf8') => readFile(new URL(`../${path}`, import.meta.url), encoding);
const generic = /(?:sans-serif|serif|monospace)$/;
const inputs = (changes = {}) => ({ 'brand-colors': { primary: '#168b83' }, ...changes });

test('the catalogue follows the owner\'s list: order, sources, and a display face only for the first heading and larger', () => {
  assert.deepEqual(CATEGORIES.map(([category]) => category), ['sans-serif', 'slab-serif', 'serif', 'display', 'monospace', 'partner']);
  const inCategory = (category) => TYPEFACES.filter((face) => face.category === category).map((face) => face.family);
  assert.deepEqual(inCategory('slab-serif'), ['Bitter', 'Aleo', 'Rokkitt', 'Josefin Slab', 'Roboto Slab']);
  assert.deepEqual(inCategory('display'), ['Cormorant', 'Playfair', 'Bodoni Moda', 'Red Hat Display']);
  assert.deepEqual(inCategory('partner'), ['Red Hat Text', 'Cormorant Garamond']);
  const named = (family) => TYPEFACES.find((face) => face.family === family);
  for (const family of inCategory('display')) assert.deepEqual(named(family).roles, ['heading-1', 'display'], family);
  for (const family of inCategory('partner')) assert.deepEqual(named(family).roles, ['main'], family);
  for (const family of ['Hubot Sans', 'Josefin Sans', 'Josefin Slab']) assert.ok(!named(family).roles.includes('main'), family);
  for (const family of inCategory('monospace')) assert.deepEqual(named(family).roles, ['monospace', 'label'], family);
  assert.match(named('Mona Sans').source, /github\.com\/github\/mona-sans/);
  assert.match(named('Aleo').source, /fonts\.google\.com/, 'its origin has lost glyphs');
  assert.match(named('Red Hat Display').source, /fonts\.google\.com/, 'its origin moved the weights');
  assert.match(named('EB Garamond').source, /e608414f/, 'the build before the current one');
  assert.ok(named('Merriweather').subset === undefined, 'its licence reserves the name');
  for (const { family, source, version, axes } of TYPEFACES) {
    assert.match(source, /^https:\/\/(fonts\.google\.com|github\.com)\//, family);
    assert.doesNotMatch(source, /fontsource/i, family);
    assert.ok(version, family);
    assert.ok(Object.keys(axes).length, `${family} is variable`);
  }
});

test('a role sets its own axes, and nothing else changes', () => {
  const mona = { main: 'Mona Sans' };
  const plain = derive(inputs({ typefaces: mona })).type;
  const set = derive(inputs({ typefaces: mona, type: { roles: {
    display: { weight: 260, 'letter-spacing': -0.03, axes: { wdth: 112, opsz: 100 } },
    label: { weight: 800, 'letter-spacing': 0.06, axes: { wdth: 75, opsz: 0 }, features: ['ss02', 'ss07'] },
  } } }));
  assert.deepEqual([set.type.display.weight, set.type.display['letter-spacing'], set.type.display.stretch, set.type.display.variation], [260, -0.03, 112, { opsz: 100 }]);
  assert.deepEqual(set.type.display.features, plain.display.features, 'the tuning stays');
  assert.deepEqual(set.type.display.size, plain.display.size, 'the type scale stays');
  assert.deepEqual(set.type.label.features, { value: '"ss02", "ss07"', 'from-window': 0 });
  for (const style of ['body', 'lead', 'small', 'mono', 'heading-1', 'heading-3']) assert.deepEqual(set.type[style], plain[style], style);

  const body = derive(inputs({ typefaces: mona, type: { roles: { main: { weight: 350 }, heading: { axes: { GRAD: 50 } } } } })).type;
  assert.deepEqual([body.body.weight, body.lead.weight, body.small.weight], [350, 350, 350]);
  assert.deepEqual(body['heading-4'].variation, { GRAD: 50 });
  assert.deepEqual(body['heading-1'].variation, { GRAD: 50 }, 'a first heading follows the headings');
  assert.equal(derive(inputs({ typefaces: mona, type: { roles: { display: { features: [] } } } })).type.display.features, undefined, 'an empty choice turns the tuning off');
  assert.throws(() => validateInputs(inputs({ type: { roles: { footer: {} } } })), /footer/);
  assert.throws(() => validateInputs(inputs({ type: { roles: { label: { features: ['not a tag'] } } } })), /features/);
});

test('a role loosens or tightens the line heights of its styles by one amount, each keeping its own', () => {
  const plain = derive(inputs()).type;
  const lineHeights = (type) => Object.fromEntries(Object.entries(type).map(([style, recipe]) => [style, recipe['line-height']]));
  const moved = (roles, changes) => assert.deepEqual(lineHeights(derive(inputs({ type: { roles } })).type), { ...lineHeights(plain), ...changes }, JSON.stringify(roles));
  moved({ main: { 'line-height-shift': 0.1 } }, { body: 1.65, small: 1.65, lead: 1.5 });
  moved({ heading: { 'line-height-shift': -0.1 } }, { 'heading-1': 1.2, 'heading-2': 1.2, 'heading-3': 1.2, 'heading-4': 1.2, 'heading-5': 1.2, 'heading-6': 1.2 });
  moved({ 'heading-1': { 'line-height-shift': 0.25 } }, { 'heading-1': 1.55 });
  moved({ heading: { 'line-height-shift': 0.1 }, 'heading-1': { 'line-height-shift': -0.05 } }, { 'heading-1': 1.25, 'heading-2': 1.4, 'heading-3': 1.4, 'heading-4': 1.4, 'heading-5': 1.4, 'heading-6': 1.4 });
  moved({ display: { 'line-height-shift': 0.3 }, label: { 'line-height-shift': 0.05 }, monospace: { 'line-height-shift': -0.2 } }, { display: 1.4, label: 1.45, mono: 1.35 });
  // A first heading that follows display text takes display's line height, and display's amount with it.
  const followsDisplay = derive(inputs({ type: { 'heading-1-role': 'display', roles: { display: { 'line-height-shift': 0.15 }, heading: { 'line-height-shift': 0.3 } } } })).type;
  assert.deepEqual([followsDisplay.display['line-height'], followsDisplay['heading-1']['line-height'], followsDisplay['heading-2']['line-height']], [1.25, 1.25, 1.6]);
  // Never below 1.0.
  const tight = derive(inputs({ type: { roles: { display: { 'line-height-shift': -0.2 } } } })).type;
  assert.equal(tight.display['line-height'], 1);
  for (const amount of [-0.25, 0.35]) assert.throws(() => validateInputs(inputs({ type: { roles: { main: { 'line-height-shift': amount } } } })), /line-height-shift: out of range/, String(amount));
  validateInputs(inputs({ type: { roles: { main: { 'line-height-shift': -0.2 }, heading: { 'line-height-shift': 0.3 } } } }));
  // What a site and an agent read follows from the resolved styles.
  const loose = inputs({ type: { roles: { main: { 'line-height-shift': 0.1 } } } });
  assert.match(designMd({ inputs: withDefaults(loose), project: { name: 'Loose' }, resolved: derive(loose) }, 'loose.design.json'), /\n  body:\n(?:    .*\n)*?    lineHeight: 1\.65\n/);
  // Every typeface has line heights, so a change of typeface keeps the shift, one the library does not ship too.
  const kept = inputs({ typefaces: { main: 'Georgia, serif' }, type: { roles: { main: { 'line-height-shift': 0.1 } } } });
  assert.deepEqual(fitRolesToFaces(kept), []);
  assert.deepEqual(kept.type.roles, { main: { 'line-height-shift': 0.1 } });
});

test('a role keeps only what its typeface has, and says what it lost', () => {
  const roles = () => ({
    display: { weight: 260, 'letter-spacing': -0.03, axes: { wdth: 112, opsz: 100 } },
    label: { weight: 800, 'letter-spacing': 0.06, axes: { wdth: 75, opsz: 0 }, features: ['ss02', 'ss10'] },
    main: { features: [] },
  });
  const unchanged = inputs({ typefaces: { main: 'Mona Sans' }, type: { roles: roles() } });
  assert.deepEqual(fitRolesToFaces(unchanged), [], 'Mona Sans has all of it');
  assert.deepEqual(unchanged.type.roles, roles());

  // Inter has a weight axis from 100 to 900 and an optical size from 14 to 32, no width and none of these sets.
  const inter = inputs({ typefaces: { main: 'Inter' }, type: { roles: roles() } });
  assert.deepEqual(fitRolesToFaces(inter), [
    'display: Inter has no wdth axis, so its setting 112 is left out',
    'display: opsz 100 is outside Inter\'s 14 to 32, so it is 32',
    'label: Inter has no wdth axis, so its setting 75 is left out',
    'label: opsz 0 is outside Inter\'s 14 to 32, so it is 14',
    'label: Inter has no ss10, so it is left out',
  ]);
  assert.deepEqual(inter.type.roles, {
    display: { weight: 260, 'letter-spacing': -0.03, axes: { opsz: 32 } },
    label: { weight: 800, 'letter-spacing': 0.06, axes: { opsz: 14 }, features: ['ss02'] },
    main: { features: [] },
  }, 'an empty choice of sets stays, since it turns a tuning off');

  // A typeface the library does not ship has no axes or sets it knows; a role left with nothing goes, and the roles too.
  const own = inputs({ typefaces: { main: 'Georgia, serif', label: 'Lora' }, type: { roles: { display: { axes: { wdth: 112 } }, label: { weight: 900 } } } });
  assert.deepEqual(fitRolesToFaces(own), [
    'display: Georgia is not a typeface the tool has, so it has no known wdth axis, so its setting 112 is left out',
    'label: weight 900 is outside Lora\'s 400 to 700, so it is 700',
  ]);
  assert.deepEqual(own.type.roles, { label: { weight: 700 } });
  const gone = inputs({ typefaces: { main: 'Georgia, serif' }, type: { roles: { display: { features: ['ss01'] } } } });
  fitRolesToFaces(gone);
  assert.equal(gone.type.roles, undefined);
  validateInputs(gone);
  assert.deepEqual(fitRolesToFaces(inputs()), [], 'a design without roles');
});

test('labels can take a typeface of their own', () => {
  const { typefaces } = derive(inputs({ typefaces: { main: 'Mona Sans', label: 'Geist Mono' } }));
  assert.equal(typefaces.label, 'Geist Mono, system-ui, sans-serif');
});

test('with nothing chosen, both families are system stacks and labels use the main one', () => {
  const { typefaces, type } = derive(inputs());
  assert.equal(typefaces.main, 'system-ui, sans-serif');
  assert.match(typefaces.monospace, /^ui-monospace,.*monospace$/);
  assert.equal(typefaces.label, typefaces.main);
  assert.equal(type.label.weight, 600);
  assert.equal(type.label['letter-spacing'], 0.06);
});

test('labels can always move to the monospace family, with their own recipe', () => {
  const { typefaces, type } = derive(inputs({ type: { label: 'monospace' } }));
  assert.equal(typefaces.label, typefaces.monospace);
  assert.equal(type.label.weight, 500);
  assert.equal(type.label['letter-spacing'], 0.04);
});

test('a named family that never loads falls back to the matching system stack', () => {
  const { typefaces } = derive(inputs({ typefaces: { main: 'Mona Sans', monospace: 'Red Hat Mono' } }));
  assert.equal(typefaces.main, 'Mona Sans, system-ui, sans-serif');
  assert.match(typefaces.monospace, /^Red Hat Mono, ui-monospace,.*monospace$/);
  for (const value of Object.values(typefaces)) assert.match(value, generic);
});

test('a stack that already ends in a generic family is kept, so a serif stays a serif', () => {
  const main = '"Source Serif 4", Georgia, serif';
  assert.equal(derive(inputs({ typefaces: { main } })).typefaces.main, main);
});

test('typeface roles accept first heading and refuse unknown roles', () => {
  validateInputs(inputs({ typefaces: { main: 'Georgia, serif', heading: 'Mona Sans', display: 'Playfair', monospace: 'Red Hat Mono' }, type: { label: 'monospace' } }));
  validateInputs(inputs({ typefaces: { 'heading-1': 'Mona Sans' } }));
  for (const name of ['body', 'eyebrow']) {
    assert.throws(() => validateInputs(inputs({ typefaces: { [name]: 'Mona Sans' } })), new RegExp(name));
  }
  assert.throws(() => validateInputs(inputs({ type: { label: 'serif' } })), /label/);
});

test('with one typeface every role follows it, so one line on a site moves them all', () => {
});

test('the sets follow the typeface: other families get none, also when spelled with quotes', () => {
  const none = derive(inputs()).type;
  assert.ok(Object.values(none).every(({ features }) => !features));
  assert.ok(derive(inputs({ typefaces: { main: '"Mona Sans", system-ui, sans-serif' } })).type['heading-1'].features);
  const serifHeadings = derive(inputs({ typefaces: { main: 'Mona Sans', heading: 'Georgia, serif' } })).type;
  assert.equal(serifHeadings['heading-1'].features, undefined);
  const monaHeadings = derive(inputs({ typefaces: { main: 'Georgia, serif', heading: 'Mona Sans' } })).type;
  assert.ok(monaHeadings['heading-1'].features);
  assert.equal(monaHeadings.lead.features, undefined);
});

test('the first heading takes the role the user chooses, at its own size', () => {
  const mona = { main: 'Mona Sans' };
  const display = { weight: 260, axes: { wdth: 112 } };
  const asHeading = derive(inputs({ typefaces: mona, type: { roles: { display } } }));
  assert.equal(asHeading.type['heading-1'].weight, 600);
  assert.equal(asHeading.type['heading-1'].stretch, undefined);
  assert.equal(asHeading.typefaces['heading-1'], undefined, 'the default leaves the resolved typefaces as they were');

  const asDisplay = derive(inputs({ typefaces: mona, type: { 'heading-1-role': 'display', roles: { display } } }));
  assert.deepEqual([asDisplay.type['heading-1'].weight, asDisplay.type['heading-1'].stretch, asDisplay.type['heading-1']['line-height']], [260, 112, 1.1]);
  assert.deepEqual(asDisplay.type['heading-1'].size, asHeading.type['heading-1'].size, 'its own size');
  assert.deepEqual(asDisplay.type['heading-2'], asHeading.type['heading-2'], 'second headings never follow');

  const adjusted = derive(inputs({ typefaces: mona, type: { 'heading-1-role': 'display', roles: { display, 'heading-1': { axes: { opsz: 40 } } } } }));
  assert.deepEqual([adjusted.type['heading-1'].stretch, adjusted.type['heading-1'].variation], [112, { opsz: 40 }], 'its own setting goes on top');

  const playfair = derive(inputs({ typefaces: { ...mona, display: 'Playfair, Georgia, serif' }, type: { 'heading-1-role': 'display' } }));
  assert.equal(playfair.typefaces['heading-1'], 'Playfair, Georgia, serif');
  assert.equal(playfair.typefaces.heading, playfair.typefaces.main, 'other headings stay');

  const own = derive(inputs({ typefaces: { ...mona, 'heading-1': 'Lora, Georgia, serif' }, type: { 'heading-1-role': 'display' } }));
  assert.equal(own.typefaces['heading-1'], 'Lora, Georgia, serif', 'a typeface chosen for it still holds');
  assert.throws(() => validateInputs(inputs({ type: { 'heading-1-role': 'title' } })), /heading-1-role/);
});

test('labels sit on the type scale, three steps below body text unless changed, and never below 12px', () => {
  // Three since the owner asked for eyebrows a step larger (2026-11-12): five and four steps both gave 12px on a wide
  // screen, where no text goes below 12px.
  const label = derive(inputs()).type.label.size;
  assert.deepEqual([label.min, label.max], [14, 13]);
  const lower = derive(inputs({ type: { steps: { label: 5 } } })).type.label.size;
  assert.deepEqual([lower.min, lower.max], [12, 12]);
  const tiny = derive(inputs({ type: { 'body-size': { min: 13, max: 13 } } })).type;
  assert.equal(tiny.label.size.min, 12);
});

test('the shipped typefaces are web fonts with a real italic and their licences', async () => {
  assert.equal(TYPEFACES.length, 47);
  assert.deepEqual(TYPEFACES.filter((face) => !face.italic && !face.slant).map((face) => face.family), ['Roboto Slab', 'Mona Sans Mono'], 'upright, never slanted by a browser');
  assert.deepEqual(TYPEFACES.filter((face) => face.slant).map((face) => face.family), ['Roboto Flex', 'Google Sans Flex', 'Recursive'], 'italic through an axis');
  for (const { family, upright, italic, licence, category, roles } of TYPEFACES) {
    for (const file of [upright, italic].filter(Boolean)) {
      assert.equal((await read(`src/fonts/${file}`, null)).subarray(0, 4).toString('latin1'), 'wOF2', file);
    }
    assert.match(await read(`src/fonts/${licence}`), /Open Font License|Apache License/, licence);
    assert.ok(roles.length, family);
    assert.ok(CATEGORIES.some(([name]) => name === category), family);
  }
  assert.match(await read('src/fonts/LICENSE-mona-sans.txt'), /Reserved Font Name "Mona"/);
  const files = new Set(TYPEFACES.flatMap(({ upright, italic, licence }) => [upright, italic, licence].filter(Boolean)));
  assert.deepEqual((await readdir(new URL('../src/fonts/', import.meta.url))).filter((name) => /\.(?:woff2|txt)$/.test(name)).sort(), [...files].sort(), 'and nothing else');
});

test('a design file value names its shipped typeface, and only used typefaces are found', () => {
  for (const { family, value } of TYPEFACES) {
    assert.deepEqual(facesIn(derive(inputs({ typefaces: { main: value } })).typefaces).shipped.map((face) => face.family), [family]);
  }
  assert.deepEqual(facesIn(derive(inputs({ typefaces: { main: 'Georgia, serif' } })).typefaces).shipped, []);
  assert.deepEqual(
    facesIn(derive(inputs({ typefaces: { main: 'Lora, Georgia, serif', monospace: 'Red Hat Mono' } })).typefaces).shipped.map((face) => face.family),
    ['Lora', 'Red Hat Mono'],
  );
});

test('the typefaces of Konzilo’s default design are the library’s own, byte for byte', async () => {
  const folder = 'node_modules/@konzilo/core/src/design/default/typefaces';
  const shared = (await readdir(new URL(`../${folder}/`, import.meta.url))).filter((name) => name.startsWith('Mona') || name.includes('mona'));
  assert.ok(shared.length >= 4, String(shared));
  for (const name of shared) assert.ok((await read(`${folder}/${name}`, null)).equals(await read(`src/fonts/${name}`, null)), name);
});
