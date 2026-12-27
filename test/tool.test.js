import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withDefaults } from '../src/generator/defaults.js';
import { defaultInputs, derive, validateInputs } from '../src/generator/index.js';
import {
  absoluteSteps,
  relativeSteps,
  stepLimits,
  changeStep,
  contrastError,
  snapStrength,
  ratioName,
  ratioText,
  typedRatio,
  typedWidth,
  breakpointLimits,
  lineShare,
  lineWidth,
  spreadLabels,
  placeLabels,
  imagesOf,
  withoutSavedImages,
  withKeptImages,
  KEPT_IMAGE,
  optimalControls,
  clampControls,
  dragControls,
  bothSideBySide,
  DIVIDER,
  sizeAt,
  followShare,
  previewScale,
  shortChapter,
} from '../tool/logic.js';
import { newDocument, saveFile } from '../tool/design.js';
import { writeDesignMd } from '../tool/design-md.js';
import { drawnDesign } from '../src/design-file/index.js';
import { designMd, MARKER } from '../src/design-md/index.js';
import { defaultPresentationPath } from '../tool/presentation.js';
import { PICTURE_SLOTS, samplePictures } from '../src/samples/pictures.js';

// One colour and one typeface, with two roles set apart from the rest of it, no shadow and square corners.
const INPUTS = {
  'brand-colors': { primary: '#6366F1' }, typefaces: { main: 'Mona Sans', monospace: 'Mona Sans Mono' }, 'corner-profile': 0,
  type: { roles: { display: { weight: 260, 'letter-spacing': -0.03, axes: { wdth: 112, opsz: 100 } }, label: { weight: 800, 'letter-spacing': 0.06, axes: { wdth: 75, opsz: 0 }, features: ['ss02', 'ss07'] } } },
};
async function scratch(work) {
  const folder = await mkdtemp(join(tmpdir(), 'konzilo-design-'));
  try {
    return await work(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

test('sample photos stay in any design, and only the drawn people follow its colour', () => {
  const inputs = defaultInputs();
  const images = samplePictures(derive(inputs).ramps.primary);
  inputs['brand-colors'].primary = '#c0392b';
  const other = samplePictures(derive(inputs).ramps.primary);
  assert.deepEqual(Object.keys(images), PICTURE_SLOTS);
  const people = PICTURE_SLOTS.filter((place) => place.startsWith('person-'));
  for (const place of PICTURE_SLOTS) assert.equal(other[place] === images[place], !people.includes(place), place);
  assert.equal(new Set(people.map((place) => images[place])).size, 4);
});

test('first-heading choices follow, override and tune only their own role', () => {
  const inputs = defaultInputs();
  inputs.typefaces.main = 'Mona Sans';
  inputs.typefaces['heading-1'] = 'Georgia, serif';
  let r = derive(inputs);
  assert.equal(r.typefaces['heading-1'], 'Georgia, serif');
  assert.equal(r.type['heading-1'].features, undefined);
  assert.ok(r.type['heading-2'].features);
  inputs.typefaces.main = 'Georgia, serif';
  inputs.typefaces['heading-1'] = 'Mona Sans';
  r = derive(inputs);
  assert.ok(r.type['heading-1'].features);
  assert.equal(r.type['heading-2'].features, undefined);
  inputs.type['heading-1-color'] = 'accent';
  assert.equal(derive(inputs)['heading-1-color'], 'accent');
  inputs.type['heading-1-color'] = 'literal';
  assert.throws(() => validateInputs(inputs), /heading-1-color/);
});

test('absolute steppers retain every other style and obey both relative neighbours', () => {
  const steps = defaultInputs().type.steps,
    absolute = absoluteSteps(steps);
  assert.deepEqual(relativeSteps(absolute), steps);
  for (const key of Object.keys(steps)) {
    const [min, max] = stepLimits(steps, key);
    for (const value of [min - 5, min, max, max + 5]) {
      const changed = changeStep(steps, key, value),
        a = absoluteSteps(changed);
      assert.ok(a[key] >= min && a[key] <= max);
      for (const other of Object.keys(steps))
        if (other !== key) assert.equal(a[other], absolute[other]);
      for (const n of Object.values(changed)) assert.ok(n >= 0 && n <= 12);
    }
  }
});

test('a contrast failure names its pair', () => {
  assert.equal(
    contrastError({
      status: 'failed',
      matrix: {
        page: {
          light: { pairs: { text: { passed: false, ratio: 2, target: 4.5 } } },
        },
      },
    }),
    'page, light: text 2.00:1; needs 4.5:1.',
  );
});

test('a design is written as DESIGN.md: exact tokens, in the format\'s order, and no reference left dangling', () => {
  const inputs = withDefaults(INPUTS);
  const file = { inputs, project: { name: 'Example', brief: 'A calm site for people planning a visit.' }, resolved: derive(inputs) };
  const text = designMd(file, 'name.design.json');
  const [, front, body] = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.match(front, /^version: "alpha"$/m);
  assert.match(front, /^name: "Example"$/m);
  assert.match(front, /^  primary: "#6366F1"$/m);
  assert.match(front, new RegExp(`^  page-text: "${file.resolved.surfaces.page.light.roles.text}"$`, 'm'));
  assert.match(front, new RegExp(`^  dark-page-text: "${file.resolved.surfaces.page.dark.roles.text}"$`, 'm'));
  assert.match(front, /^  display:\n    fontFamily: "Mona Sans"\n    fontSize: "3.875rem"\n    fontWeight: 260\n/m);
  assert.match(front, /fontVariation: "\\"wdth\\" 112, \\"opsz\\" 100"/);
  assert.match(front, /fontFeature: "\\"ss02\\", \\"ss07\\""/);
  assert.doesNotMatch(text, /undefined|NaN|\[object/);
  const defined = (group) => new Set([...front.split(`\n${group}:\n`)[1].split(/\n[a-z]+:\n/)[0].matchAll(/^  ([\w-]+):/gm)].map(([, name]) => name));
  for (const [, group, name] of front.matchAll(/"\{(\w+)\.([\w-]+)\}"/g)) assert.ok(defined(group).has(name), `${group}.${name}`);
  const sections = [...body.matchAll(/^## (.+)$/gm)].map(([, name]) => name);
  assert.deepEqual(sections, ['Overview', 'Colors', 'Typography', 'Layout', 'Elevation & Depth', 'Shapes', 'Components', "Do's and Don'ts"]);
  assert.match(body, /A calm site for people/);
  assert.match(body, /This design has no shadows/);
  assert.match(body, /\*\*Consent Banner:\*\*/);
  assert.ok(body.includes(MARKER));
});

test('the export for AI goes beside the design file as a ZIP, or as DESIGN.md alone, and never replaces what it did not write', () =>
  scratch(async (dir) => {
    const path = join(dir, 'name.design.json');
    await saveFile(path, newDocument());
    const zip = join(dir, 'name-design-md.zip');
    assert.deepEqual(await writeDesignMd(path), { path: zip, notes: [] });
    const archive = await readFile(zip);
    assert.equal(archive.readUInt32LE(0), 0x04034b50);
    assert.ok(archive.includes(MARKER), 'its mark is in the archive\'s comment');
    await writeDesignMd(path);
    await writeFile(zip, 'not ours');
    await assert.rejects(writeDesignMd(path), /not written by/);
    assert.equal(await readFile(zip, 'utf8'), 'not ours');
    assert.equal((await writeDesignMd(path, join(dir, 'DESIGN.md'))).path, join(dir, 'DESIGN.md'));
    assert.match(await readFile(join(dir, 'DESIGN.md'), 'utf8'), /^---\nversion: "alpha"/);
    await writeFile(join(dir, 'DESIGN.md'), '# My own notes\n');
    await assert.rejects(writeDesignMd(path, join(dir, 'DESIGN.md')), /not written by/);
    assert.equal(await readFile(join(dir, 'DESIGN.md'), 'utf8'), '# My own notes\n');
    await assert.rejects(writeDesignMd(path, join(dir, 'design.txt')), /Name a \.zip file/);
    assert.equal((await writeDesignMd(path, join(dir, 'other.zip'))).path, join(dir, 'other.zip'));
  }));

test('presentation names stay beside the input', () => {
  assert.equal(defaultPresentationPath('/neutral/example.design.json', '2026-11-02'), '/neutral/example-presentation-2026-11-02.zip');
});

test('the divider has one optimal position per preview mode and catches there', () => {
  assert.equal(optimalControls('both', 1512, 1440), 540);
  assert.equal(optimalControls('desktop', 1512, 1440), 540);
  assert.equal(optimalControls('phone', 1512, 1440), 1063);
  assert.equal(optimalControls('both', 2560, 1440), 673);
  assert.equal(optimalControls('both', 1512, 768), 540);
  assert.deepEqual(dragControls(552, 'both', 1512, 1440), { width: 540, atOptimal: true });
  assert.deepEqual(dragControls(700, 'both', 1512, 1440), { width: 700, atOptimal: false });
  assert.equal(clampControls(100, 'both', 1512), 490);
  assert.equal(clampControls(5000, 'both', 1512), 863);
  assert.equal(clampControls(5000, 'phone', 1512), 1072);
});

test('Both stands the ends side by side only while the desktop end gets 20rem, and otherwise one above the other', () => {
  // A 1024 px window leaves the preview 525 px beside the narrowest controls: a desktop end of 87 px.
  assert.equal(bothSideBySide(1024 - DIVIDER - clampControls(540, 'both', 1024)), false);
  assert.equal(bothSideBySide(1512 - DIVIDER - optimalControls('both', 1512, 1440)), true);
  assert.equal(bothSideBySide(758), true);
  assert.equal(bothSideBySide(757), false);
  assert.equal(bothSideBySide(758, 1.5), false, 'the end and its margins are in rem, and grow with the text');
});

test('at a larger text size the controls and the preview\'s margins need more room, and the frames\' window widths stay real', () => {
  assert.equal(optimalControls('both', 1600, 1440, 1.25), 675);
  assert.equal(optimalControls('both', 2560, 1440, 1.25), 675);
  assert.equal(optimalControls('both', 2800, 1440, 1.25), 901);
  assert.equal(optimalControls('desktop', 2800, 1440, 1.25), 1311);
  assert.equal(optimalControls('phone', 1600, 1440, 1.25), 1052);
  assert.equal(clampControls(100, 'both', 1600, 1.25), 613);
  assert.deepEqual(dragControls(690, 'both', 1600, 1440, 1.25), { width: 675, atOptimal: true });
});

test('each end of the preview reports what it shows and how much a setting reaches it', () => {
  const scale = { breakpoints: { min: 390, max: 1440 }, ratio: { min: 1.067, max: 1.125 }, 'body-size': { min: 17, max: 19 } };
  assert.equal(Math.round(sizeAt(scale, 10, 390)), 33);
  assert.equal(Math.round(sizeAt(scale, 10, 1440)), 62);
  assert.equal(followShare('narrow', 390, scale), 100);
  assert.equal(followShare('narrow', 1440, scale), 0);
  assert.equal(followShare('wide', 390, scale), 0);
  assert.equal(followShare('wide', 915, scale), 50);
  assert.equal(followShare('wide', 1440, scale), 100);
  assert.equal(previewScale(720, 1440, true), 0.5);
  assert.equal(previewScale(2000, 1440, true), 1);
  assert.equal(previewScale(720, 1440, false), 1);
});

test('Strength catches at 50 and keeps any other value', () => {
  assert.equal(snapStrength(47), 50);
  assert.equal(snapStrength(53), 50);
  assert.equal(snapStrength(46), 46);
  assert.equal(snapStrength(54), 54);
  assert.equal(snapStrength(0), 0);
});

test('zero strength and no target casting a shadow come to the same shadows', () => {
  const shadows = (shadow) => Object.entries(drawnDesign({ inputs: { ...defaultInputs(), shadow: { ...defaultInputs().shadow, ...shadow } }, project: {} }).values).filter(([name]) => name.startsWith('--kz-shadow-'));
  const none = { box: false, header: false, panel: false, page: false };
  assert.deepEqual(shadows({ strength: 50, targets: none }), shadows({ strength: 0 }));
  assert.notDeepEqual(shadows({ strength: 50, targets: { ...none, box: true } }), shadows({ strength: 0 }));
});

test('a base has the name of its scale, or says Custom, and takes what is typed within its limits', () => {
  assert.equal(ratioName(1.2), 'Minor third');
  assert.equal(ratioName(1.173), 'Custom');
  assert.equal(ratioText(1.25), '1.25');
  assert.equal(ratioText(1.067), '1.067');
  assert.equal(ratioText(2), '2.00');
  assert.equal(typedRatio('1,3', 1.25), 1.3);
  assert.equal(typedRatio(' 1.2345 ', 1.25), 1.235);
  assert.equal(typedRatio('7', 1.25), 2);
  assert.equal(typedRatio('0.5', 1.25), 1);
  assert.equal(typedRatio('wide', 1.25), 1.25);
  assert.equal(typedRatio('', 1.25), 1.25);
});

test('the number line runs from 320 to 1920 px, and the left breakpoint may reach the right one and no further', () => {
  assert.equal(lineShare(320), 0);
  assert.equal(lineShare(1920), 1);
  assert.equal(lineWidth(0.5), 1120);
  assert.equal(lineWidth(-1), 320);
  assert.equal(lineWidth(2), 1920);
  assert.equal(lineWidth(lineShare(1443)), 1440, 'a drag catches at a common width');
  assert.equal(lineWidth(lineShare(1450)), 1450);
  assert.deepEqual(breakpointLimits({ min: 690, max: 1440 }, 'min'), [320, 1440]);
  assert.deepEqual(breakpointLimits({ min: 690, max: 1440 }, 'max'), [690, 1920]);
  assert.equal(typedWidth('768 px', 320, 1920, 390), 768);
  assert.equal(typedWidth('2000', 320, 1440, 390), 1440);
  assert.equal(typedWidth('none', 320, 1920, 390), 390);
});

test('two labels on the line stay centred until they would touch, and keep inside its ends', () => {
  assert.deepEqual(spreadLabels(100, 400, 100, 500), [50, 350]);
  assert.deepEqual(spreadLabels(250, 250, 100, 500), [146, 254], 'on one width they part evenly');
  assert.deepEqual(spreadLabels(0, 0, 100, 500), [0, 108], 'at the left end');
  assert.deepEqual(spreadLabels(500, 500, 100, 500), [292, 400], 'at the right end');
});

test('with one arrow moved only its own label goes, and stops short of the other, which keeps its place', () => {
  const at = ({ left, right }) => [left, right];
  const first = placeLabels(undefined, 100, 400, 100, 500);
  assert.deepEqual(at(first), [50, 350], 'centred');
  assert.equal(placeLabels(first, 100, 400, 100, 500), first, 'nothing moved, nothing changes');
  // The left arrow up to the right one and past where the labels would meet: the right label stays.
  const close = placeLabels(first, 380, 400, 100, 500);
  assert.deepEqual(at(close), [242, 350]);
  assert.deepEqual(at(placeLabels(close, 100, 400, 100, 500)), [50, 350], 'and centred again once there is room');
  // The right arrow down to the left one: the left label stays.
  assert.deepEqual(at(placeLabels(first, 100, 110, 100, 500)), [50, 158]);
  // Both moved, or the line itself: they stand as they would from the start.
  assert.deepEqual(at(placeLabels(first, 250, 250, 100, 500)), [146, 254]);
  assert.deepEqual(at(placeLabels(close, 380, 400, 100, 600)), spreadLabels(380, 400, 100, 600));
  // At any place the two keep clear of each other and inside the line.
  let places = placeLabels(undefined, 100, 400, 100, 500);
  for (const [a, b] of [[0, 400], [0, 0], [500, 500], [500, 500], [0, 500], [250, 500], [250, 260], [240, 260]]) {
    places = placeLabels(places, a, b, 100, 500);
    assert.ok(places.left >= 0 && places.right <= 400 && places.left + 108 <= places.right, `${a} and ${b}: ${at(places)}`);
  }
});

test('a save sent as the page goes away leaves behind the images the server holds, and the server puts them back', () => {
  const big = `data:image/png;base64,${'A'.repeat(100000)}`;
  const model = { inputs: { a: 1 }, project: { name: 'Example', logo: big, version: '1.0', 'logo-dark': null } };
  const light = withoutSavedImages(model, imagesOf(model.project));
  assert.equal(light.project.logo, KEPT_IMAGE);
  assert.equal(light.project['logo-dark'], null, 'a removed logo is news');
  assert.ok(JSON.stringify(light).length < 1000);
  assert.equal(model.project.logo, big, 'the model itself keeps it');
  assert.deepEqual(Object.keys(light.project), Object.keys(model.project));
  assert.deepEqual(withKeptImages(light, model.project), model);
  const changed = { ...model, project: { ...model.project, logo: `${big}B` } };
  assert.equal(withoutSavedImages(changed, imagesOf(model.project)).project.logo, changed.project.logo, 'one the server does not hold goes along');
  assert.deepEqual(withKeptImages(changed, model.project), changed, 'and what is not the mark is left as it is');
});

test('a long chapter name keeps its last word in the menu', () => {
  assert.equal(shortChapter('Space and shape'), 'Shape');
  assert.equal(shortChapter('Colour'), 'Colour');
});
