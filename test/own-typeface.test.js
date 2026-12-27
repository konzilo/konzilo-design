// A typeface of one's own in a design: added from its files with its licence, kept beside the design, used for its roles
// like one of the library's, and in what the design gives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkDesign, designCss } from '../node_modules/@konzilo/core/src/design/index.js';
import { unzip } from '../node_modules/@konzilo/core/src/design/zip.js';
import { presentationHtml } from '../presentation/html.js';
import { designBundle } from '../src/design-md/bundle.js';
import { designMd } from '../src/design-md/index.js';
import { drawnDesign, exportZip, fileOfDesign, openDesign } from '../src/design-file/index.js';
import { keep, typefaceFrom } from '../src/fonts/own.js';
import { derive, fitRolesToFaces } from '../src/generator/index.js';
import { openFile, saveFile } from '../tool/design.js';
import { fontFile } from './helpers/font.js';
import { plainDocument } from './helpers/plain-design.js';

const LICENCE = 'Own Grotesk may be used on websites.\n';
const library = (name) => readFile(new URL(`../src/fonts/${name}`, import.meta.url));
const kept = (name, bytes) => ({ id: keep(bytes), name });
// A whole typeface that no library here has the name of.
const grotesk = async () => typefaceFrom({ family: 'Own Grotesk', kind: 'sans-serif', licence: LICENCE, fonts: [kept('OwnGrotesk.woff2', await library('HubotSans-VF.woff2')), kept('OwnGrotesk-Italic.woff2', await library('HubotSans-Italic-VF.woff2'))] });
const statics = (...styles) => styles.map(([weight, italic]) => kept(`Own-${weight}${italic ? 'i' : ''}.woff2`, fontFile({ weight, italic })));
const withFace = (face, main = face.value) => {
  const document = plainDocument();
  document.project.typefaces = [face];
  document.inputs.typefaces.main = main;
  return document;
};
const inFolder = async (run) => {
  const folder = await mkdtemp(join(tmpdir(), 'konzilo-typeface-'));
  try {
    return await run(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

test('a typeface is made of its files: its weights, its axes, its alternate letters and its italic', async () => {
  const face = await grotesk();
  assert.equal(face.family, 'Own Grotesk');
  assert.equal(face.value, '"Own Grotesk"');
  assert.deepEqual(face.axes, { wdth: [75, 75, 125], wght: [200, 200, 900] });
  assert.ok(face.sets.length > 0);
  assert.deepEqual(face.fonts.map(({ weight, stretch, upright, italic }) => [weight, stretch, upright.name, italic.name]), [['200 900', '75% 125%', 'OwnGrotesk.woff2', 'OwnGrotesk-Italic.woff2']]);

  const several = typefaceFrom({ family: 'Own', kind: 'serif', licence: LICENCE, fonts: statics([700], [400, true], [400], [700, true]) });
  assert.equal(several.value, '"Own", Georgia, serif');
  assert.deepEqual(several.fonts.map(({ weight, upright, italic }) => [weight, upright.name, italic?.name]), [['400', 'Own-400.woff2', 'Own-400i.woff2'], ['700', 'Own-700.woff2', 'Own-700i.woff2']]);
  assert.deepEqual([several.weights, several.axes], [[400, 700], { wght: [400, 400, 700] }]);

  // A slant axis stands in for an italic, as the browser is told.
  const leaning = typefaceFrom({ family: 'Own', kind: 'monospace', licence: LICENCE, fonts: [kept('Own.woff2', fontFile({ axes: { wght: [300, 400, 800], slnt: [-10, 0, 0] } }))] });
  assert.deepEqual(leaning.fonts.map(({ weight, slant }) => [weight, slant]), [['300 800', '0deg 10deg']]);
});

test('a typeface without its licence, without a name, or of files that do not go together is refused in plain words', () => {
  const given = (more) => () => typefaceFrom({ family: 'Own', kind: 'sans-serif', licence: LICENCE, fonts: statics([400]), ...more });
  assert.throws(given({ licence: ' \n' }), /needs its licence/);
  assert.throws(given({ family: ' ' }), /Give the typeface a name/);
  assert.throws(given({ family: 'Own, Two' }), /name cannot hold/);
  assert.throws(given({ family: 'Own "Two"' }), /name cannot hold/);
  assert.throws(given({ family: 'serif' }), /another name/);
  assert.throws(given({ family: 'mona sans' }), /Mona Sans is in the tool already/);
  assert.throws(given({ fonts: [] }), /Choose the typeface’s \.woff2 files/);
  assert.throws(given({ fonts: [...statics([400]), kept('Again.woff2', fontFile({ weight: 400, family: 'Else' }))] }), /Own-400\.woff2 and Again\.woff2 are both the upright of weight 400/);
  assert.throws(given({ fonts: statics([400], [700, true]) }), /Own-700i\.woff2 is an italic of weight 700, and there is no upright of that weight/);
});

test('it is kept beside the design with its licence, and opens again as it was', () => inFolder(async (folder) => {
  const path = join(folder, 'own.design.json');
  const document = withFace(await grotesk());
  await saveFile(path, document);
  assert.deepEqual((await readdir(join(folder, 'typefaces'))).sort(), ['LICENSE-own-grotesk.txt', 'OwnGrotesk-Italic.woff2', 'OwnGrotesk.woff2']);
  assert.equal(await readFile(join(folder, 'typefaces/LICENSE-own-grotesk.txt'), 'utf8'), LICENCE);
  const design = JSON.parse(await readFile(path, 'utf8'));
  assert.deepEqual(design.assets.typefaces.filter(({ family }) => family === 'Own Grotesk'), [{
    family: 'Own Grotesk', weight: '200 900', stretch: '75% 125%', upright: 'typefaces/OwnGrotesk.woff2', italic: 'typefaces/OwnGrotesk-Italic.woff2', license: 'typefaces/LICENSE-own-grotesk.txt',
  }]);
  assert.equal(JSON.stringify(design.tool).includes('OwnGrotesk'), false, 'the files are the design’s, and not the tool’s to hold twice');

  const { inputs, project, placed } = await openFile(path);
  assert.deepEqual({ inputs, project }, document);
  // Saved again it changes nothing, and beside a file of the same name it takes the next one free.
  const before = await readdir(join(folder, 'typefaces'));
  await saveFile(path, { inputs, project }, { placed });
  assert.deepEqual(await readdir(join(folder, 'typefaces')), before);
  await writeFile(join(folder, 'typefaces/OwnGrotesk.woff2'), 'something else');
  await saveFile(path, document);
  assert.equal(await readFile(join(folder, 'typefaces/OwnGrotesk.woff2'), 'utf8'), 'something else');
  assert.deepEqual((await openFile(path)).project.typefaces.map(({ family }) => family), ['Own Grotesk']);
}));

test('its files gone, the design opens and says so', () => inFolder(async (folder) => {
  const path = join(folder, 'own.design.json');
  await saveFile(path, withFace(await grotesk()));
  await rm(join(folder, 'typefaces/OwnGrotesk.woff2'));
  const { project, notes } = await openFile(path);
  assert.equal(project.typefaces, undefined);
  assert.match(notes.map(({ words }) => words).join('\n'), /The typeface Own Grotesk cannot be shown: its file typefaces\/OwnGrotesk\.woff2 is not beside the design/);
}));

test('an export holds it with its licence where the design uses it, and nothing of it where it does not', async () => {
  const face = await grotesk();
  const files = unzip(exportZip(withFace(face)));
  const design = JSON.parse(files.get('design.json'));
  assert.deepEqual(checkDesign(design, [...files.keys()]), []);
  for (const [name, bytes] of [['OwnGrotesk.woff2', await library('HubotSans-VF.woff2')], ['OwnGrotesk-Italic.woff2', await library('HubotSans-Italic-VF.woff2')], ['LICENSE-own-grotesk.txt', Buffer.from(LICENCE)]]) assert.ok(files.get(`typefaces/${name}`).equals(bytes), name);
  assert.equal(design.values['--kz-typeface-main'], '"Own Grotesk", system-ui, sans-serif');
  assert.equal([...files.keys()].some((name) => /MonaSans(?!Mono)/.test(name)), false, 'the typeface it took the place of is not in it');
  // And the zip opens in the tool as the design it was.
  assert.deepEqual((await openDesign(exportZip(withFace(face)))).project.typefaces, [face]);

  const without = unzip(exportZip(withFace(face, 'Mona Sans')));
  assert.equal([...without.keys()].some((name) => name.includes('wn-grotesk') || name.includes('OwnGrotesk')), false);
  assert.equal(without.get('design.json').includes('Own Grotesk'), false);
});

test('a page is drawn in it: the stylesheet names it, and the file it names is the file that was added', async () => {
  const css = designCss(drawnDesign(withFace(await grotesk())), '/design-files/');
  const [upright] = css.match(/@font-face \{ font-family: "Own Grotesk";[^}]*font-style: normal[^}]*\}/);
  assert.match(upright, /font-weight: 200 900; font-stretch: 75% 125%;/);
  const [, path] = /url\("\/design-files\/([^"]+)"\)/.exec(upright);
  assert.ok(fileOfDesign(path).equals(await library('HubotSans-VF.woff2')));
});

test('a role in it keeps the axes, the letters and the nearest weight that it has', async () => {
  const face = await grotesk();
  const document = withFace(face);
  document.inputs.type.roles = { main: { weight: 950, axes: { wdth: 110, opsz: 20 }, features: ['ss01', 'ss99'] } };
  fitRolesToFaces(document.inputs, document.project.typefaces);
  assert.deepEqual(document.inputs.type.roles.main, { weight: 900, axes: { wdth: 110 }, features: ['ss01'] });

  const several = withFace(typefaceFrom({ family: 'Own', kind: 'serif', licence: LICENCE, fonts: statics([400], [500], [800]) }));
  several.inputs.type.roles = { main: { weight: 620 } };
  fitRolesToFaces(several.inputs, several.project.typefaces);
  assert.equal(several.inputs.type.roles.main.weight, 500);
});

test('the presentation holds its files and its licence, and nothing to fetch', async () => {
  const html = await presentationHtml(withFace(await grotesk()), { copy: JSON.parse(await readFile(new URL('../presentation/copy.json', import.meta.url), 'utf8')), date: '2026-01-15' });
  const rule = /@font-face \{ font-family: "Own Grotesk"; src: url\("(data:font\/woff2;base64,[^"]+)"\)/.exec(html);
  assert.ok(Buffer.from(rule[1].split(',')[1], 'base64').equals(await library('HubotSans-VF.woff2')));
  assert.ok(html.includes(LICENCE.trim()));
});

test('the export for AI agents has its files by their own names, and says that its licence decides its use', async () => {
  const several = [[400], [400, true], [700]];
  const document = withFace(typefaceFrom({ family: 'Own', kind: 'serif', licence: LICENCE, fonts: statics(...several) }));
  const file = { ...document, resolved: derive(document.inputs) };
  const files = new Map((await designBundle(file, 'own.design.json')).map(({ name, content }) => [name, content]));
  for (const name of ['Own-400.woff2', 'Own-400i.woff2', 'Own-700.woff2', 'LICENSE-own.txt']) assert.ok(files.has(`fonts/${name}`), name);
  assert.equal(files.get('fonts/fonts.css').match(/font-family: "Own"/g).length, 3);
  assert.match(files.get('fonts/fonts.css'), /url\("Own-700\.woff2"\)[^}]*font-weight: 700;/);
  assert.match(files.get('DESIGN.md'), /- \*\*Own\*\*, the design's own typeface, in `fonts\/Own-400\.woff2`, `fonts\/Own-400i\.woff2` and `fonts\/Own-700\.woff2`\. Use it only as its licence allows, in `fonts\/LICENSE-own\.txt`\. It has the weights 400 and 700\./);
  assert.doesNotMatch(files.get('DESIGN.md'), /Own \(the system's own\)|are free variable fonts/);
  // Without its files, the text says where they are.
  assert.match(designMd(file, 'own.design.json'), /- \*\*Own\*\*, the design's own typeface, whose files come with the design and not with this text\. Ask for them, and for their licence/);
});

test('files whose names differ in their case alone are kept apart, as a computer that sees none in a name needs', () => inFolder(async (folder) => {
  const fonts = [['Own.woff2', 400], ['own.woff2', 700]].map(([name, weight]) => kept(name, fontFile({ weight })));
  const document = withFace(typefaceFrom({ family: 'Own', licence: LICENCE, fonts }));
  await saveFile(join(folder, 'own.design.json'), document);
  assert.deepEqual((await readdir(join(folder, 'typefaces'))).sort(), ['LICENSE-own.txt', 'Own.woff2', 'own-2.woff2']);
  assert.deepEqual([...unzip(exportZip(document)).keys()].filter((name) => /own/i.test(name)).sort(), ['typefaces/LICENSE-own.txt', 'typefaces/Own.woff2', 'typefaces/own-2.woff2']);
}));

test('an export larger than Konzilo takes is refused before it is carried to a site', () => {
  const face = typefaceFrom({ family: 'Own', licence: LICENCE, fonts: statics([400]) });
  face.fonts[0].upright.id = keep(Buffer.alloc(50_000_000));
  assert.throws(() => exportZip(withFace(face)), /come to 51 MB, and Konzilo takes at most 50 MB\. The largest is typefaces\/Own-400\.woff2, of 50 MB/);
});
