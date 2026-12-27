// What the generator writes: a design in Konzilo's own format, which Konzilo takes in as it stands, made from the choices
// the tool keeps in it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkDesign, wholeDesign } from '../core/src/design/index.js';
import { choicesOf, designOf } from '../src/generator/design.js';
import { defaultInputs } from '../src/generator/index.js';

const standard = JSON.parse(readFileSync(new URL('../core/src/design/default/design.json', import.meta.url), 'utf8'));
const inputs = (changes = {}) => ({ ...defaultInputs(), ...changes });
const valuesOf = (changes) => designOf({ inputs: inputs(changes) }).values;

test('the default design\'s choices give the default design\'s values and settings, byte for byte', () => {
  const { values, settings, konzilo } = designOf(standard.tool);
  assert.equal(JSON.stringify(values, null, 2), JSON.stringify(standard.values, null, 2));
  assert.equal(JSON.stringify(settings, null, 2), JSON.stringify(standard.settings, null, 2));
  assert.equal(konzilo, standard.konzilo);
});

test('Konzilo finds no fault in a design of any choices, and has every value from it but those of a brand colour it lacks', () => {
  const designs = {
    'one colour': {},
    'three colours': { 'brand-colors': { primary: '#00aa55', secondary: '#cc3333', tertiary: '#333399' } },
    'a frame in a colour of its own': { frame: { width: 1, color: '#884400' } },
    'a frame in a brand colour': { frame: { width: 1, color: 'primary' } },
    'the quiet edge': { frame: { width: 1, color: 'border' } },
    'typefaces of the computer\'s': { typefaces: { main: 'Georgia, serif', monospace: 'ui-monospace, monospace' } },
    'dense, round and in shadow': { 'density-profile': 0, 'corner-profile': 100, shadow: { ...defaultInputs().shadow, strength: 100, hardness: 100, angle: 45, color: 'primary' } },
    'a page filled with a gradient': { page: { 'fill-light': 'linear-gradient(#ffffff, #eeeeee)', 'fill-dark': '#111111' } },
    'one width of window': { type: { ...defaultInputs().type, breakpoints: { min: 600, max: 600 } } },
  };
  for (const [name, changes] of Object.entries(designs)) {
    const design = designOf({ inputs: inputs(changes) });
    assert.deepEqual(checkDesign(design), [], name);
    const lacking = Object.keys(wholeDesign({}).values).filter((value) => !Object.hasOwn(design.values, value));
    const ranks = design.tool.inputs['brand-colors'].tertiary ? [] : ['tertiary', 'secondary'];
    assert.ok(lacking.every((value) => ranks.some((rank) => value.includes(`-${rank}-`))), `${name}: ${lacking.filter((value) => !ranks.some((rank) => value.includes(`-${rank}-`)))}`);
  }
});

test('the frame is told by its setting, and has its colours where they are its own', () => {
  const frame = (color, more = {}) => {
    const { settings, values } = designOf({ inputs: inputs({ frame: { width: 1, color }, ...more }) });
    return [settings.frame.color, values['--kz-frame-color-light'], values['--kz-frame-color-dark']];
  };
  const text = ['var(--kz-page-text-light)', 'var(--kz-page-text-dark)'];
  assert.deepEqual(frame('default'), ['text', ...text]);
  assert.deepEqual(frame('border'), ['border', ...text]);
  assert.deepEqual(frame('#884400'), ['own', '#884400', '#884400']);
  assert.deepEqual(frame('default', { shadow: { ...defaultInputs().shadow, color: '#884400' } }), ['own', '#884400', '#884400']);
});

test('the page is filled as the design says, or else with its own ground', () => {
  const filled = valuesOf({ page: { 'fill-light': 'linear-gradient(#ffffff, #eeeeee)' } });
  assert.deepEqual([filled['--kz-page-fill-light'], filled['--kz-page-fill-dark']], ['linear-gradient(#ffffff, #eeeeee)', 'var(--kz-page-background-dark)']);
});

test('a size of the type scale is a formula, which a design of one width of window has too', () => {
  const values = valuesOf();
  assert.match(values['--kz-type-heading-1-size'], /^calc\(var\(--kz-type-body-size\) \* pow\(var\(--kz-type-base\), \d+\)\)$/);
  assert.match(values['--kz-type-small-size'], /^max\(0\.75rem, /);
});

test('the choices and the sample content are kept, and read back as they were', () => {
  const choices = { inputs: { 'brand-colors': { primary: '#114488' }, 'corner-profile': 40 }, project: { name: 'A name', menu: [{ label: 'One' }] } };
  const design = designOf(choices);
  assert.deepEqual(design.tool, choices);
  assert.deepEqual(choicesOf(JSON.parse(JSON.stringify(design))), choices);
});

test('a design with no choices this tool can read says so', () => {
  assert.throws(() => choicesOf({ konzilo: '0.45', values: {} }), /made without this tool/);
  assert.throws(() => choicesOf({ konzilo: '0.45', tool: { inputs: { 'brand-colors': { primary: '#114488' }, 'corner-profile': 'round' } } }), /corner-profile/);
});
