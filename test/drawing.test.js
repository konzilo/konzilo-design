import test from 'node:test';
import assert from 'node:assert/strict';
import { draw, designStyles } from '../node_modules/@konzilo/core/src/design/draw.js';
import { wholeDesign } from '../node_modules/@konzilo/core/src/design/index.js';
import standard from '../node_modules/@konzilo/core/src/design/default/design.json' with { type: 'json' };
import copy from '../presentation/copy.json' with { type: 'json' };
import { defaultInputs } from '../src/generator/index.js';
import { CATALOGUE, withStates } from '../src/samples/catalogue.js';
import { SPECIMENS } from '../src/samples/content.js';
import { createDrawing, FRAME_PAGES, LOGO_ADDRESSES, STYLES } from '../tool/drawing.js';

// What the tool's window asks for and is given, against what the core of the release that the package names draws itself:
// the released package's own functions, not the parts of it that this package carries.
const defaultDocument = { inputs: standard.tool.inputs, project: standard.tool.project };
const PAGE = 'preview';

test('the stylesheet of the preview is the core\'s, whole and unchanged', async () => {
  const { css } = await createDrawing({ copy }).draw({ ...defaultDocument, pages: [PAGE] });
  // Opened in the tool, the default design's typefaces are Konzilo's to bring, and lie where a site has them.
  const atHome = `${css}\n${STYLES}`.replace(/url\("\/design-files\/(?:konzilo-default\/)?/g, 'url("');
  assert.equal(atHome, designStyles(wholeDesign(standard)));
  assert.match(css, /url\("\/design-files\/konzilo-default\/typefaces\/MonaSans-VF\.woff2"\)/);
});

test('the window wears what the choices give, and its samples what the design has besides', async () => {
  const drawing = createDrawing({ copy });
  const plain = await drawing.draw({ ...defaultDocument, pages: [] });
  assert.equal(plain.window, undefined, 'the same as the design’s own');
  const kept = { values: { '--kz-page-background-light': '#222222', '--kz-duration-feedback': '900ms' }, away: [] };
  const { css, window, has } = await drawing.draw({ ...defaultDocument, kept, pages: [], has: plain.has });
  assert.match(css, /:root \{\n[^}]*--kz-page-background-light: #222222;/);
  assert.ok(window.startsWith(plain.css));
  const samples = window.slice(plain.css.length);
  assert.match(samples, /\[data-sample\] \{\n[^}]*--kz-page-background-light: #222222;/);
  // A time would hold there against a visitor's wish for less motion, which is kept at the root.
  assert.doesNotMatch(samples, /:root|--kz-duration-/);
  const again = await drawing.draw({ ...defaultDocument, kept, pages: [], has });
  assert.deepEqual([again.css, again.window], [undefined, undefined]);
});

test('a component is drawn in the preview as the core draws it, byte for byte', async () => {
  const { html } = await createDrawing({ copy }).draw({ ...defaultDocument, pages: ['text'] });
  for (const id of ['quote', 'table']) {
    for (const { body } of SPECIMENS[id]({ settings: standard.settings, brandColors: ['secondary'] })) {
      const drawn = (await draw(wholeDesign(standard), { body }, { titleBand: false })).html;
      assert.ok(html.text.includes(drawn), id);
    }
  }
});

test('every page of the tool is drawn, with no id twice and a word for every caption', async () => {
  const { html } = await createDrawing({ copy }).draw({ ...defaultDocument, pages: FRAME_PAGES });
  assert.deepEqual(Object.keys(html), [PAGE, ...Object.keys(CATALOGUE)]);
  for (const [page, markup] of Object.entries(html)) {
    const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    assert.deepEqual(ids.filter((id, index) => ids.indexOf(id) !== index), [], page);
    assert.doesNotMatch(markup, /undefined|\[object/, page);
  }
});

test('a button is shown in each of its states, each with the class the stylesheet has for it', async () => {
  const { html } = await createDrawing({ copy }).draw({ ...defaultDocument, pages: ['buttons'] });
  const states = html.buttons.slice(html.buttons.indexOf('data-specimen="button-states"'));
  for (const state of ['hover', 'focus', 'active']) {
    assert.equal(states.match(new RegExp(`class="is-${state} kz-action"`, 'g')).length, 4, `two buttons on two backgrounds, ${state}`);
    assert.match(withStates(STYLES), new RegExp(`\\.is-${state}\\)`));
  }
  assert.equal(withStates('@media (hover:hover) { a:hover {} } b:not(:focus-visible):active {}'), '@media (hover:hover) { a:is(:hover, .is-hover) {} } b:not(:is(:focus-visible, .is-focus)):is(:active, .is-active) {}');
});
test('what a window already has is not sent again', async () => {
  const drawing = createDrawing({ copy });
  const first = await drawing.draw({ ...defaultDocument, pages: [PAGE] });
  const again = await drawing.draw({ ...defaultDocument, pages: [PAGE], has: first.has });
  assert.deepEqual([again.css, again.html, again.has], [undefined, {}, first.has]);
  const inputs = { ...defaultDocument.inputs, 'corner-profile': 70 };
  const rounder = await drawing.draw({ ...defaultDocument, inputs, pages: [PAGE], has: first.has });
  assert.notEqual(rounder.css, first.css);
  assert.deepEqual(rounder.html, {}, 'a value changes the stylesheet alone');
});

test('a design with no logo of its own shows Konzilo\'s with the name, and one with a logo that', async () => {
  const drawing = createDrawing({ copy });
  const { html } = await drawing.draw({ ...defaultDocument, pages: [PAGE] });
  assert.match(html[PAGE], /src="\/design-files\/konzilo-default\/logo\.svg"/);
  assert.match(html[PAGE], /class="kz-brand-name"><span>Ampfield Energy/);
  const own = await drawing.draw({ ...defaultDocument, logos: ['logo'], pages: [PAGE] });
  assert.ok(own.html[PAGE].includes(`src="${LOGO_ADDRESSES.logo}"`));
  assert.doesNotMatch(own.html[PAGE], /kz-brand-name|konzilo-default\/logo/);
});

test('a choice that Konzilo would not take in is told, and nothing is drawn', async () => {
  const inputs = { ...defaultInputs(), page: { ...defaultInputs().page, 'fill-light': 'linear-gradient(#fff' } };
  const { refusal, css, html } = await createDrawing({ copy }).draw({ inputs, project: { name: 'Example', version: '1.0' }, pages: [PAGE] });
  assert.match(refusal, /^The page’s own colour in light mode cannot be “linear-gradient\(#fff”/);
  assert.deepEqual([css, html], [undefined, undefined]);
});
