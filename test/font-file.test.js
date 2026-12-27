// What the tool reads out of a typeface's file. The library's catalogue, which fontTools wrote, is the measure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fontFacts } from '../src/fonts/font-file.js';
import { filesOf, TYPEFACES } from '../src/fonts/catalog.js';

const library = (name) => readFileSync(new URL(`../src/fonts/${name}`, import.meta.url));

test('the axes, the alternate letters and the slope of every typeface in the library are read as the catalogue has them', () => {
  assert.ok(TYPEFACES.length > 40);
  for (const face of TYPEFACES) {
    const found = fontFacts(library(face.upright), face.upright);
    const { ital, ...axes } = found.axes;
    assert.deepEqual(axes, face.axes, face.family);
    assert.deepEqual(found.sets, face.sets, face.family);
    assert.equal(found.italic, false, face.family);
    if (face.italic) assert.equal(fontFacts(library(face.italic), face.italic).italic, true, face.italic);
  }
});

test('a file says its family’s name, and what kind of typeface it is', () => {
  const named = (name) => fontFacts(library(name), name);
  assert.equal(named('MonaSans-VF.woff2').family, 'Mona Sans');
  assert.deepEqual(['MonaSans-VF', 'MonaSansMono-VF', 'JetBrainsMono-VF', 'SourceSerif4-VF', 'RobotoSlab-VF'].map((name) => named(`${name}.woff2`).kind), ['sans-serif', 'monospace', 'monospace', 'serif', 'serif']);
  for (const face of TYPEFACES.filter(({ upright }) => upright)) assert.ok(filesOf(face).every((name) => named(name).family), face.family);
});

test('a file that is no whole WOFF2 is refused, in words that say what it is and what to do', () => {
  const whole = library('MonaSans-VF.woff2');
  const start = (hex) => Buffer.concat([Buffer.from(hex, 'hex'), Buffer.alloc(400)]);
  for (const [bytes, name, words] of [
    [start('00010000'), 'Own.ttf', /Own\.ttf is a TrueType font.*WOFF2/],
    [start('4f54544f'), 'Own.otf', /Own\.otf is an OpenType font.*WOFF2/],
    [start('774f4646'), 'Own.woff', /Own\.woff is an older WOFF.*WOFF2/],
    [Buffer.from('%PDF-1.7 and so on'), 'Own.woff2', /Own\.woff2 is no WOFF2/],
    [Buffer.alloc(0), 'Own.woff2', /Own\.woff2 is no WOFF2/],
    [whole.subarray(0, whole.length - 9), 'Own.woff2', /Own\.woff2 is cut short or damaged/],
    [Buffer.concat([whole.subarray(0, 200), deflateSync(whole.subarray(200)), Buffer.alloc(whole.length)]).subarray(0, whole.length), 'Own.woff2', /Own\.woff2 is cut short or damaged/],
  ]) assert.throws(() => fontFacts(bytes, name), (error) => words.test(error.message), name);
  // Several fonts in one file.
  const collection = Buffer.from(whole);
  collection.write('ttcf', 4, 'latin1');
  assert.throws(() => fontFacts(collection, 'Own.woff2'), /several fonts in one file/);
});
