// What a design has that no choice gives: when a change of a choice lets it go, and which of the tool's settings that is
// said of beforehand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import schema from '../schema/choices.schema.json' with { type: 'json' };
import { VALUE_NAMES, SETTINGS } from '../core/src/design/format.js';
import { settingsBehind } from '../src/generator/behind.js';
import { defaultInputs, derive } from '../src/generator/index.js';
import { stillKept } from '../src/generator/kept.js';
import { madeOf } from '../src/generator/made.js';
import { absoluteSteps, changeStep } from '../tool/logic.js';

const inputs = (changes = {}) => ({ ...defaultInputs(), ...changes });
const made = (choices) => madeOf(derive(choices));

test('a value of the design\'s own is replaced when a setting it belongs to changes, and stays when another does', () => {
  const kept = { values: { '--kz-radius-card': '1rem 0', '--kz-easing-standard': 'ease-out' }, settings: { 'header.search': 'off' }, files: {} };
  const before = made(inputs({ 'corner-profile': 20 }));
  assert.deepEqual(stillKept(kept, before, made(inputs({ 'corner-profile': 20, 'density-profile': 90 }))), kept);
  assert.deepEqual(stillKept(kept, before, made(inputs({ 'corner-profile': 60 }))), { ...kept, values: { '--kz-easing-standard': 'ease-out' } });
  const { header } = inputs();
  assert.deepEqual(stillKept(kept, before, made(inputs({ 'corner-profile': 20, header: { ...header, search: !header.search } }))), { values: kept.values, files: {} });
  assert.equal(stillKept({ settings: { 'header.search': 'off' } }, before, made(inputs({ 'corner-profile': 20, header: { ...header, search: !header.search } }))), undefined);
});

// Every setting of the tool's changed, one at a time, from three designs that between them use what a design can.
const three = { primary: '#0a7d55', secondary: '#c0392b', tertiary: '#2c3e90' };
const DESIGNS = [
  inputs(),
  inputs({ 'brand-colors': three, frame: { width: 1, color: 'default' }, shadow: { ...defaultInputs().shadow, strength: 50, color: 'default' } }),
  inputs({
    'brand-colors': three, 'accent-color': 'primary', frame: { width: 1, color: 'secondary' }, shadow: { ...defaultInputs().shadow, strength: 50, color: 'tertiary' },
    typefaces: { main: 'Mona Sans', monospace: 'Mona Sans Mono', heading: 'Inter', display: 'Fraunces' }, type: { ...defaultInputs().type, 'heading-1-role': 'display', label: 'monospace' },
  }),
];
const ruleOf = (rule) => (rule.$ref ? schema.$defs[rule.$ref.split('/').at(-1)] : rule);
const leaves = (rule, at = []) => (ruleOf(rule).properties ? Object.entries(ruleOf(rule).properties).flatMap(([key, one]) => leaves(one, [...at, key])) : [[at.join('.'), ruleOf(rule)]]);
function others(path, rule) {
  if (path.startsWith('brand-colors.')) return ['#b77900', '#1144cc', undefined];
  if (/^(?:shadow|frame)\.color$/.test(path)) return ['default', 'border', 'gray', 'primary'];
  if (rule.enum) return rule.enum;
  if (rule.type === 'boolean') return [true, false];
  if (path.startsWith('typefaces.')) return ['Georgia, serif', 'Inter', 'Mona Sans', undefined];
  if (path.startsWith('page.fill-')) return ['#123456'];
  if (path.endsWith('.features')) return [['ss01'], ['ss02', 'ss07']];
  if (path.endsWith('.axes')) return [{ wdth: 90, opsz: 40 }];
  return [rule.minimum, rule.maximum];
}
function changed(choices, path, value) {
  const next = structuredClone(choices);
  if (path.startsWith('type.steps.')) {
    const key = path.slice('type.steps.'.length);
    next.type.steps = changeStep(next.type.steps, key, absoluteSteps(next.type.steps)[key] + (value > 2 ? 1 : -1));
    return next;
  }
  const keys = path.split('.');
  const last = keys.pop();
  const group = keys.reduce((at, key) => at[key] ??= {}, next);
  if (value === undefined) delete group[last];
  else group[last] = value;
  return next;
}

test('each setting that replaces a value of the design\'s own is one that the tool says it belongs to', () => {
  const seen = new Set();
  const all = [...VALUE_NAMES, ...SETTINGS.keys()];
  // What the header, the footer and the like are set to is the same setting in every design.
  const plain = /^(?:header|footer|breadcrumbs|hero|tabs|section|logos|page|layout)\./;
  for (const design of DESIGNS) {
    const before = made(design);
    for (const [path, rule] of leaves(schema.$defs.inputs)) {
      if (design !== DESIGNS[0] && plain.test(path)) continue;
      for (const value of others(path, rule)) {
        let after;
        try {
          after = made(changed(design, path, value));
        } catch {
          continue;
        }
        const names = Object.fromEntries(all.map((name) => [name, true]));
        const { values, settings } = stillKept({ values: names, settings: names }, before, after);
        for (const name of all) {
          if ((name.startsWith('--') ? values : settings)[name]) continue;
          seen.add(name);
          assert.ok(settingsBehind(name).some((one) => path === one || path.startsWith(`${one}.`)), `${name} goes with ${path}, and not only with ${settingsBehind(name).join(', ') || 'nothing'}`);
        }
      }
    }
  }
  // Nor does it say so of what none of them changes. How opaque a Surface is, and the width from which a letter's other
  // form shows, turn on colours and sizes that these designs may not have.
  assert.deepEqual(all.filter((name) => settingsBehind(name).length && !seen.has(name) && !/-opacity-|\.features-from$|^--kz-picture-light-(?:info|success)-/.test(name)), []);
});
