import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Script } from 'node:vm';
import { parse } from 'ultrahtml';
import { querySelector as one, querySelectorAll as all } from 'ultrahtml/selector';
import { setupGalleryLab } from '../gallery/src/lab.js';
import { layoutFooter } from '../src/components/footer.js';
import { footerVariants } from '../gallery/src/frame-samples.ts';
import { derive } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { setupControls } from '../gallery/src/controls.js';

let html;
before(async () => {
  execFileSync('npm', ['run', 'gallery'], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  html = await readFile(new URL('../gallery/dist/index.html', import.meta.url), 'utf8');
});

// The directive chapters follow the library's own examples and write what a Konzilo site writes, so the checks of the
// library's components stop where they begin, and a test of their own covers them.
const beforeDirectives = (text) => text.slice(0, text.indexOf('id="directives"'));

function controls() {
  const inputs = JSON.parse(html.match(/<script[^>]+id="g-initial-inputs"[^>]*>([\s\S]*?)<\/script>/)[1]);
  const listeners = {};
  // A select shows its first option, as a browser would.
  const firstOption = (name) => html.match(new RegExp(`<select\\b[^>]*\\bname="${name}"[^>]*>\\s*<option\\b[^>]*\\bvalue="([^"]*)"`))?.[1].replaceAll('&quot;', '"');
  const fields = Object.fromEntries([...html.matchAll(/<(?:input|select)\b([^>]+)>/g)].map(([, attrs]) => {
    const name = attrs.match(/\bname="([^"]+)"/)?.[1];
    const id = attrs.match(/\bid="([^"]+)"/)?.[1] ?? '';
    const value = attrs.match(/\bvalue="([^"]+)"/)?.[1] ?? firstOption(name) ?? '';
    return [name, { name, id, value, checked: /\bchecked\b/.test(attrs) }];
  }));
  const outputs = {};
  const rows = ['tint-secondary', 'tint-tertiary'].map((kind) => ({ dataset: { gSurfaceKind: kind }, hidden: true }));
  const bar = { dataset: {} };
  const style = { textContent: '' };
  const status = { textContent: '', removeAttribute() {} };
  const attributes = { 'aria-expanded': 'false' };
  const toggle = { getAttribute: (name) => attributes[name], setAttribute(name, value) { attributes[name] = value; }, addEventListener(name, callback) { listeners[`toggle:${name}`] = callback; } };
  const form = { elements: { namedItem: (name) => fields[name] }, addEventListener(name, callback) { listeners[name] = callback; } };
  const elements = { '.g-controls': bar, '#g-design-controls': form, '#kn-live-core': style, '.g-status': status, '.g-toggle': toggle, '#g-initial-inputs': { textContent: JSON.stringify(inputs) } };
  const document = { documentElement: { dataset: {} }, querySelector: (selector) => elements[selector], querySelectorAll: () => rows, getElementById: (id) => ['g-frame-lab', 'g-lab-controls'].includes(id) ? null : outputs[id] ??= { value: '' } };
  return { document, fields, style, bar, status, listeners, rows, outputs, attributes };
}

test('built gallery embeds every resource and the actual bundle runs without crypto or network access', () => {
  const decoded = html.replaceAll('&quot;', '"').replaceAll('&#39;', "'");
  for (const [tag] of decoded.matchAll(/<(?:img|script|link|iframe|video|audio|source)\b[^>]*>/gi)) {
    for (const [, , value] of tag.matchAll(/\b(src|href|poster)="([^"]+)"/gi)) assert.ok(value.startsWith('data:'), tag.slice(0, 160));
    assert.doesNotMatch(tag, /\bsrcset=/i);
  }
  const cssSources = [...decoded.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(([, css]) => css).concat([...html.matchAll(/\bstyle="([^"]*)"/gi)].map(([, css]) => css.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&'))).join('\n');
  for (const [, , url] of cssSources.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)) assert.ok(url.startsWith('data:'), url);
  assert.doesNotMatch(html, /@import\b|<link[^>]*rel="(?:stylesheet|modulepreload|preconnect|dns-prefetch)"/i);
  const bundles = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(([, attrs]) => attrs.includes('type="module"')).map(([, , js]) => js);
  // Visitor Filters, the Reading Area and Form no longer run a script (principles.md), so none has an entry; each
  // header's giving-way script is inline, not a module.
  assert.equal(bundles.length, 4, 'gallery controls, frame entries, and the interaction entries');
  assert.equal([...html.matchAll(/<script data-kn-header-fit>/g)].length, 3, 'one inline giving-way script per header');
  const ui = controls();
  const noNetwork = () => { throw new Error('Unexpected network request'); };
  for (const bundle of bundles) {
    assert.doesNotMatch(bundle, /\b(?:fetch|import|XMLHttpRequest|WebSocket|EventSource)\s*\(/);
    new Script(bundle).runInNewContext({ document: ui.document, structuredClone, fetch: noNetwork, XMLHttpRequest: noNetwork, WebSocket: noNetwork, EventSource: noNetwork }, { timeout: 2000 });
  }
  assert.equal(ui.bar.dataset.status, 'passed');
  assert.match(ui.style.textContent, /--kn-space-plate:/);
  ui.fields['secondary-enabled'].checked = true;
  ui.listeners.change({ target: ui.fields['secondary-enabled'] });
  assert.equal(ui.rows[0].hidden, false);
  assert.match(ui.style.textContent, /data-kn-surface="tint-secondary"/);
  // The hairline between two bands on one background, which the core writes for band.css (issue #30).
  assert.match(ui.style.textContent, /--kn-page-band-line: false;/);
  ui.fields['band-line'].checked = true;
  ui.listeners.change({ target: ui.fields['band-line'] });
  assert.match(ui.style.textContent, /--kn-page-band-line: true;/);
  // The side of a section's picture, which the core writes for section.css (issue #37).
  assert.match(ui.style.textContent, /--kn-section-picture-side: start;/);
  ui.fields['picture-side'].value = 'corners';
  ui.listeners.change({ target: ui.fields['picture-side'] });
  assert.match(ui.style.textContent, /--kn-section-picture-side: corners;/);
  // The colours of the logos, which the core writes for logos.css (issue #9).
  assert.match(ui.style.textContent, /--kn-logos-colors: one;/);
  ui.fields['logos-colors'].value = 'own';
  ui.listeners.change({ target: ui.fields['logos-colors'] });
  assert.match(ui.style.textContent, /--kn-logos-colors: own;/);
  ui.fields.mode.value = 'dark';
  ui.listeners.change({ target: ui.fields.mode });
  assert.equal(ui.document.documentElement.dataset.knMode, 'dark');
});

test('the real Page and Bands frame all examples, including the seven new component families', () => {
  assert.doesNotMatch(html, /class="g-(?:band|inner)\b/);
  assert.equal([...html.matchAll(/<main\b/g)].length, 1);
  assert.match(html, /class="kn-page"[^>]*data-kn-surface="page"/);
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  assert.doesNotMatch(main, /<section\b(?![^>]*class="[^"]*kn-band)/);
  const heroes = beforeDirectives(main).match(/<section\b[^>]*class="kn-band kn-hero"[^>]*>/g);
  assert.equal(heroes.length, 5);
  assert.ok(heroes.some((tag) => tag.includes('data-kn-picture="end"')));
  assert.ok(heroes.some((tag) => tag.includes('data-kn-picture="start-bleed"')));
  assert.ok(heroes.some((tag) => tag.includes('data-kn-surface="brand"')));
  assert.ok(heroes.some((tag) => !tag.includes('data-kn-surface')));
  assert.match(main, /class="kn-band kn-hero"[^>]*data-kn-surface="picture-dark"[^>]*>[\s\S]*?<\/div><img class="kn-band-picture" src="[^"]+"[^>]*><\/section>/);
  assert.doesNotMatch(main, /class="kn-band[^"]*"[^>]*--kn-picture-image/, 'a band draws its picture behind as an <img>');
  for (const side of ['start', 'end']) assert.match(main, new RegExp(`class="kn-text-image" data-kn-image-side="${side}"`));
  for (const surface of ['brand', 'tint']) assert.match(main, new RegExp(`class="kn-band kn-cta-band"[^>]*data-kn-surface="${surface}"`));
  for (const width of ['narrow', 'wide', 'full', 'bleed-start', 'bleed-end']) assert.match(main, new RegExp(`class="kn-figure" data-kn-width="${width}"`));
  assert.equal([...beforeDirectives(main).matchAll(/class="kn-key-figures"/g)].length, 2);
  const definitions = [...main.matchAll(/<dl\b[^>]*class="kn-key-figures"[^>]*>([\s\S]*?)<\/dl>/g)];
  for (const [, content] of definitions) assert.match(content, /<dt\b[^>]*>[\s\S]*?<\/dt>\s*<dd\b[^>]*class="kn-key-figures-value"/);
  assert.doesNotMatch(main, /style="[^"]*\bundefined\b/);
  assert.match(main.slice(main.indexOf('id="band-pair"')), /First[\s\S]*?<\/section>\s*<section class="kn-band" data-kn-surface="tint"[^>]*>/);
});

test('Reading Areas keep their inline notes and Aside Blocks in the requested reading order', () => {
  const areas = [...beforeDirectives(html).matchAll(/<div\b[^>]*class="kn-reading-area"([^>]*)>([\s\S]*?)(?=<\/section>)/g)];
  assert.equal(areas.length, 8);
  // Nothing measures them, so nothing marks how many columns they have (reading-area.test.js).
  for (const [, attrs] of areas) assert.doesNotMatch(attrs, /data-kn-columns/);
  const [, endAttrs, end] = areas[0];
  assert.match(endAttrs, /data-kn-side="end" data-kn-stack="before"/);
  assert.ok(end.indexOf('kn-reading-area-aside') < end.indexOf('kn-reading-area-flow'));
  assert.equal([...end.matchAll(/class="kn-sidenote"/g)].length, 4);
  assert.match(end, /<\/p>\s*<aside class="kn-sidenote"/);
  assert.match(end, /class="kn-sidenote"[\s\S]*?<img[^>]*src="data:/);
  const [, startAttrs, start] = areas[1];
  assert.match(startAttrs, /data-kn-side="start" data-kn-stack="after"/);
  assert.ok(start.indexOf('kn-reading-area-flow') < start.indexOf('kn-reading-area-aside'));
  assert.match(areas[2][1], /data-kn-side="none"/);
  assert.match(areas[3][2], /data-kn-sticky="true"/);
  assert.doesNotMatch(areas[3][2], /kn-sidenote|data-kn-width/);
  for (const [, , area] of areas) assert.match(area, /class="kn-body-text"/);
});

test('live controls defer layout changes, keep immediate feedback, and retain the last valid design on failure', () => {
  const ui = controls();
  const previousDocument = globalThis.document;
  globalThis.document = ui.document;
  try {
    setupControls({ derive, coreCss });
    const initial = ui.style.textContent;
    ui.fields.density.value = '10';
    ui.listeners.input({ target: ui.fields.density });
    assert.equal(ui.style.textContent, initial);
    assert.equal(ui.outputs['g-density-value'].value, '10');
    ui.listeners.change({ target: ui.fields.density });
    assert.notEqual(ui.style.textContent, initial);
    const dense = ui.style.textContent;
    ui.fields.frame.value = '2';
    ui.listeners.input({ target: ui.fields.frame });
    assert.equal(ui.style.textContent, dense);
    ui.listeners.change({ target: ui.fields.frame });
    assert.match(ui.style.textContent, /--kn-frame-width: 2px;/);
    ui.fields.corner.value = '100';
    ui.listeners.input({ target: ui.fields.corner });
    assert.match(ui.style.textContent, /--kn-radius-card: 1.5rem;/);
    ui.fields.strength.value = '50';
    ui.fields.hardness.value = '100';
    ui.listeners.input({ target: ui.fields.hardness });
    assert.match(ui.style.textContent, /--kn-shadow-box: [^;]+rgb\(/);
    const valid = ui.style.textContent;
    ui.fields.primary.value = 'invalid';
    ui.listeners.input({ target: ui.fields.primary });
    assert.equal(ui.style.textContent, valid);
    assert.equal(ui.bar.dataset.status, 'failed');
    assert.match(ui.status.textContent, /Generation failed:/);
    ui.fields.primary.value = '#1d4ed8';
    ui.listeners.input({ target: ui.fields.primary });
    assert.equal(ui.bar.dataset.status, 'passed');
    ui.listeners['toggle:click']();
    assert.equal(ui.attributes['aria-expanded'], 'true');
    assert.equal(ui.bar.dataset.expanded, 'true');
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('every design control is described by a tooltip', () => {
  const form = html.match(/<form class="g-form"[\s\S]*?<\/form>/)[0];
  const controls = [...form.matchAll(/<(?:input|select)\b[^>]*>/g)].map(([tag]) => tag);
  // 14 since 2026-11-25: Line between bands, the design's page.band-line (issue #30); 15 the same day: The picture's
  // side, the design's section.picture-side (issue #37); 16 since 2026-11-30: Logos, the design's logos.colors (issue #9).
  assert.equal(controls.length, 16);
  for (const tag of controls) {
    const id = tag.match(/aria-describedby="([^"]+)"/)?.[1];
    assert.ok(id, tag);
    assert.match(form, new RegExp(`id="${id}" role="tooltip"[^>]*>[^<]{20,}<`));
  }
});

test('rendered cards have one stretched heading link or separate person contacts, and semantic headings', () => {
  let linked = 0, people = 0;
  for (const [, attrs, content] of beforeDirectives(html).matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article>/g)) {
    if (attrs.includes('kn-content-')) continue;
    const anchors = [...content.matchAll(/<a\b([^>]*)>/g)];
    assert.match(content, /<h3\b[^>]*data-kn-type="heading-5"/);
    if (attrs.includes('data-kn-variant="person"')) {
      people++;
      assert.equal(anchors.length, 2);
      assert.doesNotMatch(content, /kn-card-link/);
      assert.match(content, /href="mailto:/);
      assert.match(content, /href="tel:/);
    } else {
      linked++;
      assert.equal(anchors.length, 1);
      assert.match(anchors[0][1], /class="kn-card-link"/);
    }
  }
  assert.ok(linked > 20 && people === 6);
  assert.match(html, /<hgroup/);
  assert.match(html, /<h1[^>]*data-kn-type="display"/);
  assert.match(html, /data-kn-columns="2"/);
  assert.match(html, /data-kn-columns="3"/);
  assert.match(html, /data-kn-columns="4"/);
});

function labDocument() {
  return JSON.parse(html.match(/<script\b[^>]*id="g-lab-document"[^>]*>([\s\S]*?)<\/script>/)[1]);
}
function textOf(node) { return node?.value ?? node?.children?.map(textOf).join('') ?? ''; }

test('the sandbox receives one complete self-contained document, with one controller and pre-rendered arrangements', () => {
  const sample = labDocument();
  const tree = parse(sample);
  const parent = parse(html);
  assert.equal(all(parent, 'iframe').length, 1);
  const frame = one(parent, '#g-frame-lab');
  assert.equal(frame.attributes.sandbox, 'allow-scripts allow-forms');
  assert.ok(!frame.attributes.sandbox.includes('allow-same-origin'));
  assert.equal(all(tree, 'main').length, 1);
  assert.equal(all(tree, 'footer').length, 1);
  assert.equal(all(tree, 'template[data-lab-header]').length, 3);
  assert.equal(all(tree, 'script[type="module"]').length, 1, 'only the frame controller boots enhancements');
  assert.equal(all(tree, 'template script').length, 0, 'cloning never boots a duplicate runtime');
  for (const node of all(tree, 'script, img, link, iframe, source, video')) {
    for (const attribute of ['src', 'href', 'poster']) if (node.attributes[attribute]) assert.ok(node.attributes[attribute].startsWith('data:'));
  }
  for (const node of all(tree, 'script[type="module"]')) {
    const js = textOf(node);
    new Script(js);
    assert.doesNotMatch(js, /\b(?:fetch|import|XMLHttpRequest|WebSocket|EventSource)\s*\(/);
  }
  assert.match(sample, /kn-reading-area/);
  assert.match(sample, /kn-page-main/);
  assert.match(sample, /kn-band kn-hero/);
  assert.ok(all(tree, '.kn-body-text p').length >= 15);
  assert.doesNotMatch(sample, /contentDocument|contentWindow\.document|parent\.document/);
  const controls = one(parent, '#g-lab-controls');
  const fields = all(controls, 'input, select');
  assert.equal(fields.length, 17);
  // The design's logo height, from its least to its most, the default first.
  assert.deepEqual(all(one(controls, '[name="logoHeight"]'), 'option').map((option) => option.attributes.value), ['36', '24', '48', '64']);
  for (const field of fields) {
    const tip = one(parent, `#${field.attributes['aria-describedby']}`);
    assert.equal(tip.attributes.role, 'tooltip');
    assert.ok(textOf(tip).length > 20);
  }
  assert.equal(one(controls, '[name="lab-width"]').attributes.min, '320');
});

test('rendered header groups, skip link, identity, panel controls, current links and language semantics match the specification', () => {
  const tree = parse(html);
  const expected = {
    A: [['identity'], ['search', 'language', 'links', 'menu', 'cta']],
    B: [['identity', 'links'], ['search', 'language', 'menu', 'cta']],
    C: [['identity', 'links', 'search'], ['language', 'menu', 'cta']],
  };
  for (const arrangement of ['A', 'B', 'C']) {
    const header = one(tree, `#gallery-header-${arrangement}`);
    assert.equal(header.attributes['data-kn-attachment'], 'flow');
    assert.equal(header.children.find((node) => node.type === 1).attributes.class, 'kn-skip-link');
    const groups = all(header, '.kn-header-row > .kn-header-group');
    assert.deepEqual(groups.map((group) => group.children.filter((node) => node.type === 1).map((node) => {
      const cls = node.attributes.class;
      return cls.includes('identity') ? 'identity' : cls.includes('search-trigger') ? 'search' : cls.includes('language') ? 'language' : cls.includes('link-menu') ? 'links' : cls.includes('menu-button') ? 'menu' : 'cta';
    })), expected[arrangement]);
    const identity = one(header, '.kn-header-row .kn-header-identity');
    assert.equal(identity.name, 'a');
    assert.equal(identity.attributes.href, '#home');
    assert.equal(identity.attributes['aria-label'], 'Juniper Atlas');
    assert.equal(all(identity, 'a').filter((node) => node !== identity).length, 0);
    // The browser keeps the panels' state: no control writes one of its own.
    for (const trigger of all(header, '[data-kn-trigger]')) {
      assert.ok(!('aria-expanded' in trigger.attributes));
      assert.ok(one(tree, `#${trigger.attributes['aria-controls']}`));
      assert.ok(trigger.attributes['aria-label']);
    }
    for (const kind of ['menu', 'search']) {
      const trigger = one(header, `[data-kn-trigger="${kind}"]`);
      assert.equal(trigger.name, 'button');
      assert.equal(trigger.attributes.commandfor, trigger.attributes['aria-controls']);
      assert.equal(trigger.attributes.command, 'show-modal');
    }
    assert.equal(one(one(header, '.kn-header-row .kn-header-link-menu'), '[aria-current="page"]').attributes.href, '#home');
    const links = all(header, '.kn-header-language-list a');
    assert.deepEqual(links.map((node) => node.attributes.lang), ['en', 'sv', 'de']);
    assert.ok(links.every((node) => node.attributes.hreflang === node.attributes.lang));
    assert.equal(links[0].attributes['aria-current'], 'true');
    assert.deepEqual(all(header, '.kn-header-moved > *').map((node) => node.attributes['data-kn-moved']), ['search', 'language', 'cta']);
    assert.ok(all(header, 'form[role="search"]').every((form) => one(form, 'input[name="q"]')));
  }
});

test('rendered footer cells follow stacking order in the DOM and sit in the cells the layout gives them', () => {
  const tree = parse(html);
  const footers = all(tree, '.kn-footer');
  assert.equal(footers.length, footerVariants.length);
  footerVariants.forEach((variant, index) => {
    const layout = layoutFooter(variant.props);
    const bands = all(footers[index], '.kn-footer-band');
    assert.equal(bands.length, layout.bands.length);
    layout.bands.forEach((band, b) => {
      assert.equal(bands[b].attributes['data-kn-surface'], band.surface);
      const cells = all(bands[b], '.kn-footer-cell');
      assert.deepEqual(cells.map((cell) => [cell.attributes['data-kn-cell'], cell.attributes['data-kn-columns'], cell.attributes['data-kn-row']]), band.cells.map((cell) => [cell.name, String(cell.columns), cell.row]));
      for (const cell of cells) assert.ok(!cell.attributes.style);
      assert.equal(all(bands[b], '.kn-footer-rule').length, (band.horizontal ? 1 : 0) + (band.join ? 1 : 0));
      assert.equal(all(bands[b], '.kn-footer-vertical-rule').length, band.vertical ? 1 : 0);
    });
  });
});

test('lab controls send core CSS and settings through messages and resizing changes only the frame', () => {
  const previous = { document: globalThis.document, window: globalThis.window };
  const listeners = {}, formListeners = {}, sent = [];
  const slider = { name: 'lab-width', type: 'range', value: '1440', max: '1440' };
  const elements = [{ name: 'arrangement', value: 'C' }, { name: 'autohide', type: 'checkbox', checked: true }, slider];
  elements.namedItem = (name) => elements.find((field) => field.name === name);
  const form = { elements, addEventListener: (name, callback) => { formListeners[name] = callback; } };
  const frame = { style: {}, parentElement: { clientWidth: 1200 }, contentWindow: { postMessage: (...args) => sent.push(args) }, getBoundingClientRect: () => ({ width: parseFloat(frame.style.inlineSize) }) };
  const output = {};
  const nodes = { 'g-frame-lab': frame, 'g-lab-controls': form, 'g-lab-document': { textContent: JSON.stringify(labDocument()) }, 'kn-live-core': { textContent: 'core one' }, 'g-lab-width-value': output };
  try {
    globalThis.document = { getElementById: (id) => nodes[id], documentElement: { dataset: { knMode: 'light' } } };
    globalThis.window = { addEventListener: (name, callback) => { listeners[name] = callback; } };
    const update = setupGalleryLab();
    assert.ok(frame.srcdoc.startsWith('<!DOCTYPE html>') || frame.srcdoc.startsWith('<!doctype html>'));
    assert.equal(slider.max, '1200');
    listeners.message({ source: {}, data: { type: 'kn-frame-ready' } });
    assert.equal(sent.length, 0, 'unrelated windows cannot drive the lab');
    listeners.message({ source: frame.contentWindow, data: { type: 'kn-frame-ready' } });
    assert.deepEqual(sent[0], [{ type: 'kn-frame-config', css: 'core one', mode: 'light', config: { arrangement: 'C', autohide: true } }, '*']);
    update({ css: 'core two', mode: 'dark' });
    assert.equal(sent.at(-1)[0].css, 'core two');
    assert.equal(sent.at(-1)[0].mode, 'dark');
    slider.value = '320';
    formListeners.input({ target: slider });
    assert.equal(frame.style.inlineSize, '320px');
    assert.equal(output.value, '320 px');
    assert.equal(sent.length, 2, 'a width drag leaves the surrounding document and settings alone');
    formListeners.input({ target: elements[0] });
    assert.equal(sent.length, 3);
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  }
});

test('the six content families render complete examples and the lab includes tables, callouts and breadcrumbs', () => {
  const tree = parse(html);
  for (const id of ['tables', 'accordions', 'quotations', 'callouts-page', 'callouts-brand', 'breadcrumbs', 'table-of-contents']) assert.ok(one(tree, `#${id}`));
  for (const id of ['table-plain', 'table-totals', 'table-striped', 'table-plated', 'table-handwritten', 'table-wide']) {
    const wrapper = one(tree, `#${id}`);
    assert.equal(wrapper.attributes.role, 'region');
    assert.equal(wrapper.attributes.tabindex, '0');
    assert.ok(one(wrapper, 'table caption'));
  }
  assert.equal(one(tree, '#table-wide').attributes['data-kn-width'], 'wide');
  const totals = one(tree, '#table-totals');
  assert.equal(one(totals, 'tfoot th').attributes.colspan, '2');
  assert.ok(one(totals, 'tbody th[rowspan="2"]'));
  // A note under the table stands after its region, in the figure that holds both (issue #61).
  assert.match(html, /<figure class="kn-table-figure"><div id="table-totals"[^>]*>[^]*?<\/table>\s*<script data-kn-table-runs>[^]*?<\/script>\s*<\/div><figcaption class="kn-table-note" id="kn-table-note-\d+">Source: the studio(?:'|&#39;|&#x27;)s booking ledger, 2026<\/figcaption><\/figure>/);
  for (const surface of ['tint', 'brand']) assert.ok(all(tree, `.kn-band[data-kn-surface="${surface}"]`).some((band) => one(band, '.kn-table-scroll[data-kn-striped]')));
  assert.equal(all(tree, '.kn-quotation').length, 2);
  for (const ground of ['page', 'brand']) {
    const callouts = all(one(tree, `#callouts-${ground}`), '.kn-callout');
    assert.equal(callouts.length, 8);
    for (const variant of ['info', 'success', 'warning', 'error']) {
      const matching = callouts.filter((node) => node.attributes['data-kn-variant'] === variant);
      assert.equal(matching.length, 2);
      assert.equal(matching.filter((node) => 'data-kn-surface' in node.attributes).length, 1);
      assert.ok(matching.every((node) => !('role' in node.attributes)));
    }
  }
  const names = all(one(tree, '#accordion-single'), 'details').map((node) => node.attributes.name);
  assert.ok(names[0] && names.every((name) => name === names[0]));
  assert.ok(all(one(tree, '#accordion-multiple'), 'details').every((node) => !('name' in node.attributes)));
  // The FAQ's questions, in the gallery's one FAQPage: the Konzilo core's mark, which no core takes out here, so the page
  // keeps it as its structured data (issue #69).
  const scripts = all(tree, 'script[type="application/ld+json"]');
  assert.equal(scripts.length, 1);
  assert.ok('data-konzilo-questions' in scripts[0].attributes);
  const faq = JSON.parse(textOf(scripts[0]));
  assert.equal(faq['@type'], 'FAQPage');
  assert.deepEqual(faq.mainEntity.map(({ name }) => name), all(one(tree, '#accordion-faq'), 'summary').map((node) => textOf(node).trim()));
  assert.ok(all(one(tree, '#breadcrumbs-long'), 'li').length > all(one(tree, '#breadcrumbs-short'), 'li').length);
  const sample = parse(labDocument());
  for (const cls of ['kn-table-scroll', 'kn-callout', 'kn-breadcrumbs']) assert.ok(one(sample, `.${cls}`));
});

// Formulas in body text (issue #33), as the Konzilo core writes them: Temml's MathML, a block formula in its box.
test('the gallery shows formulas inline and in blocks, integrals, fractions, matrices and stretchy brackets, light and dark, wide and on a phone, in STIX Two Math', () => {
  const tree = parse(html);
  const band = one(tree, '#formulas');
  assert.ok(band, 'a band of formulas');
  assert.ok(all(band, 'p > math').length >= 3, 'formulas in the text');
  const blocks = all(band, '.konzilo-math > math');
  assert.ok(blocks.length >= 4 && blocks.every((math) => math.attributes.display === 'block'), 'block formulas in the core\'s box');
  assert.ok(all(band, 'msubsup > mo').some((mo) => textOf(mo) === '∫'), 'an integral');
  assert.ok(all(band, 'mfrac').length >= 2, 'fractions');
  assert.ok(all(band, 'mtable').length >= 1, 'a matrix');
  assert.ok(all(band, 'mo').some((mo) => mo.attributes.fence === 'true' && mo.attributes.stretchy !== 'false' && ['(', '['].includes(textOf(mo))), 'stretchy brackets');
  const phones = all(band, '.g-formula-phone');
  assert.deepEqual(phones.map((phone) => phone.attributes['data-kn-mode']), ['light', 'dark'], 'a phone\'s column in either mode');
  for (const phone of phones) assert.ok(all(phone, '.konzilo-math mtable').length && all(phone, '.konzilo-math munderover').length, 'each with the matrix and the wide series');
  assert.match(html, /@font-face\s*\{\s*font-family:\s*"?STIX Two Math"?;\s*src:\s*url\("?data:font\/woff2;base64,/, 'the formulas\' font, inside the page');
});

test('contents examples point to real semantic headings and the sticky Aside has no conflicting rows', () => {
  const tree = parse(html);
  const area = one(tree, '#contents-reading-area');
  const block = one(one(area, '.kn-reading-area-aside'), '.kn-aside-block');
  assert.equal(block.attributes['data-kn-sticky'], 'true');
  assert.ok(one(block, '#toc-aside'));
  assert.ok(one(area, '.kn-reading-area-flow #toc-flow'));
  assert.equal(all(area, '.kn-sidenote, [data-kn-width]').length, 0);
  assert.equal(all(one(area, '#toc-aside'), 'a').length, 3);
  assert.equal(all(one(area, '#toc-flow'), 'a').length, 5);
  for (const link of all(area, '.kn-toc a')) {
    const target = one(area, link.attributes.href);
    assert.ok(['h2', 'h3'].includes(target?.name));
  }
});

test('the build is repeatable: no random identifiers in the page', () => {
  assert.doesNotMatch(html, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
});

test('table cells pad without logical-column attributes, and keep their padding beside a cell that spans rows at an edge', async () => {
  const tree = parse(html);
  const table = one(tree, '#table-totals');
  assert.ok(one(table, 'th[rowspan="2"]'));
  assert.equal(all(table, '[data-kn-column], [data-kn-column-end]').length, 0);
  const css = await readFile(new URL('../src/components/table.css', import.meta.url), 'utf8');
  assert.match(css, /padding-inline: var\(--kn-space-2\)/);
  assert.match(css, /:has\(> \* > tr > \[rowspan\]:first-child\)\) > \* > tr > :first-child \{ padding-inline-start: 0; \}/);
});

test('the final six families have working compositions, all eleven local embed previews and deferred lab consent', () => {
  const tree = parse(html);
  for (const id of ['content-loop', 'visitor-filters', 'search-results', 'video-player', 'embeds', 'forms', 'forms-brand', 'consent-banner']) assert.ok(one(tree, `#${id}`));
  assert.equal(all(one(tree, '#filtered-rows'), '[data-kn-item]').length, 15);
  // No script filters them: the items carry the keys their pills match (visitor-filters.test.js).
  assert.ok(all(one(tree, '#filtered-rows'), '[data-kn-item]').every((item) => /^1-\d+ 2-\d+$/.test(item.attributes['data-kn-matches'])));
  assert.equal(all(one(tree, '#visitor-filters'), 'input[data-kn-match]').length, 4);
  assert.equal(all(one(tree, '#filtered-cards'), '.kn-card').length, 6);
  assert.ok(one(tree, '#search-rows mark'));
  assert.equal(one(tree, '#loop-documents .kn-content-link').attributes.href.startsWith('data:'), true);
  assert.ok(one(tree, '#loop-videos a[data-kn-embed-overlay]'));
  assert.ok(one(tree, '#loop-video-cards a[data-kn-embed-overlay]'));
  const embeds = all(one(tree, '#embeds'), '.kn-embed'); assert.equal(embeds.length, 11);
  for (const embed of embeds) {
    assert.ok(one(embed, '.kn-embed-original[href]'));
    assert.ok(one(embed, '[data-kn-embed-load]'));
    assert.ok('hidden' in one(embed, '.kn-embed-stage').attributes);
    assert.ok(embed.attributes['data-kn-gallery-note']); assert.equal(all(embed, 'iframe').length, 0);
  }
  assert.equal(all(one(tree, '#video-player'), 'source').length, 0);
  assert.match(textOf(one(tree, '#video-player figcaption')), /Poster only/);
  for (const id of ['forms', 'forms-brand']) {
    const band = one(tree, `#${id}`);
    for (const type of ['text', 'email', 'tel', 'url', 'number', 'date', 'password', 'checkbox', 'radio']) assert.ok(one(band, `input[type="${type}"]`));
    assert.ok(one(band, 'textarea')); assert.ok(one(band, 'select')); assert.ok(one(band, '.kn-field-help')); assert.ok(one(band, '.kn-field-error svg'));
    for (const control of all(band, 'input, select, textarea, button')) assert.ok(control.attributes['aria-describedby']?.split(' ').some((id) => one(tree, `#${id}`)?.attributes.role === 'tooltip'));
  }
  assert.ok(all(tree, '.kn-consent').every((banner) => 'hidden' in banner.attributes && banner.attributes['data-kn-deferred'] === 'true'), 'the gallery window never starts with a banner');
  const lab = parse(labDocument()); const banner = one(lab, '.kn-consent');
  assert.ok('hidden' in banner.attributes); assert.equal(banner.attributes['data-kn-deferred'], 'false');
  assert.ok(one(lab, 'footer [data-kn-consent-open]')); assert.ok(one(lab, 'dialog.kn-consent-settings'));
});

test('two consecutive gallery builds produce identical self-contained output', async () => {
  execFileSync('npm', ['run', 'gallery'], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  assert.equal(await readFile(new URL('../gallery/dist/index.html', import.meta.url), 'utf8'), html);
});

test('all gallery controls have tooltips, Accordion and Callout comparisons cover the requested Surfaces, and the configurator covers every choice', () => {
  const tree = parse(html);
  for (const control of all(tree, 'input, select, textarea, button, summary, a').filter((node) => node.name !== 'a' || 'data-kn-trigger' in node.attributes)) {
    const tips = (control.attributes['aria-describedby'] ?? '').split(' ').map((id) => one(tree, `#${id}`));
    assert.ok(tips.some((tip) => tip?.attributes.role === 'tooltip'), `${control.name}: ${control.attributes.name ?? control.attributes.class}`);
  }
  const config = one(tree, '#g-content-controls');
  assert.deepEqual(all(config, 'input, select').map((node) => node.attributes.name).sort(), ['presentation', 'images', 'ratio', 'inset', 'metadata', 'author', 'date', 'category', 'separator', 'pill', 'text', 'cta', 'cta-icon', 'plated', 'surface', 'columns'].sort());
  assert.equal(all(tree, '[data-g-configurable]').length, 4);
  for (const surface of ['page', 'tint', 'brand', 'inverse']) for (const variant of ['hairlines', 'boxes']) {
    assert.ok(all(tree, `.kn-band[data-kn-surface="${surface}"]`).some((band) => one(band, `.kn-accordion[data-kn-variant="${variant}"]`)));
  }
  for (const ground of ['page', 'brand']) for (const variant of ['info', 'success', 'warning', 'error']) for (const style of ['filled', 'outlined']) assert.ok(one(one(tree, `#callouts-${ground}`), `.kn-callout[data-kn-variant="${variant}"][data-kn-style="${style}"]`));
  assert.equal(one(tree, '[data-kn-consent-reopen="gallery-consent"]'), undefined);
  assert.ok(one(parse(labDocument()), '[data-kn-consent-reopen="lab-consent"]'));
});

test('the directive chapters show every directive and variant as the contract writes it, with their runtimes', () => {
  const tree = parse(html);
  // A path of selectors, each matched inside the last, since the selector engine handles short selectors only.
  const has = (node, ...path) => path.length === 0 || all(node, path[0]).some((match) => has(match, ...path.slice(1)));
  const elements = (node) => node?.children.filter((child) => child.type === 1) ?? [];
  const body = (section) => one(section, '.kn-section-body');
  const sections = all(tree, 'section.kn-section');
  const some = (label, test) => assert.ok(sections.some(test), label);
  // The hero's additions, and a trail that hides its last level.
  const hero = one(tree, '#directive-hero');
  assert.equal(hero.attributes['data-kn-surface'], 'accent');
  for (const part of ['.kn-breadcrumbs[data-kn-current="false"]', '.kn-logo.kn-one-color .kn-hero-logo', '.kn-heading-group-deck a', '.kn-actions', '.kn-fine-print', '.kn-hero-media img']) assert.ok(one(hero, part), part);
  assert.equal(one(one(tree, '#directive-hero-text'), '.kn-hero-media'), undefined);
  // A hero of its own height, as height="third" writes it, beside one of the design's.
  assert.equal(hero.attributes['data-kn-height'], 'two-thirds');
  assert.equal(one(tree, '#directive-hero-text').attributes['data-kn-height'], 'third');
  // Each of the six rules, with the content that triggers it.
  some('rule 1', (section) => has(section, '.kn-section-media', '.kn-section-badges img'));
  some('rule 1 with a form', (section) => one(section, '.kn-section-media') && one(section, '.kn-section-body > form'));
  some('rule 1, a photo with its caption', (section) => has(section, '.kn-section-media', '.kn-section-figure', 'img.kn-section-picture') && has(section, '.kn-section-figure', 'figcaption.kn-section-caption'));
  some('rule 2', (section) => one(section, '.kn-section-head') && !one(section, '.kn-heading-group-deck') && !one(section, '.kn-section-head > .kn-actions') && elements(body(section))[0]?.name === 'form');
  some('rule 3, on brand, at the start edge', (section) => section.attributes['data-kn-surface'] === 'brand' && one(section, '.kn-section-body > form') && !section.attributes['data-kn-align']);
  // The editor's align="center": a form centred, and a head with no form.
  some('align="center" with a form', (section) => section.attributes['data-kn-align'] === 'center' && one(section, '.kn-section-body > form'));
  some('align="center" without a form', (section) => section.attributes['data-kn-align'] === 'center' && has(section, '.kn-section-head', '.kn-heading-group-deck') && one(section, '.kn-section-head > .kn-actions') && !one(section, 'form'));
  some('rule 4', (section) => { const kids = elements(body(section)); return one(section, '.kn-section-head > .kn-actions') && kids.length === 1 && kids[0].attributes.class === 'kn-accordion'; });
  some('rule 5', (section) => { const kids = elements(body(section)); return one(section, '.kn-section-head') && kids.length > 1 && kids.every((node) => node.name === 'p'); });
  some('rule 6, reasons', (section) => one(section, '.kn-section-body > .kn-reasons'));
  some('rule 6, two cards', (section) => elements(body(section)).length === 1 && elements(one(body(section), '.kn-cards')).length === 2);
  some('rule 6, beside a long deck', (section) => one(section, '.kn-heading-group-deck[data-kn-deck="long"]') && all(section, '.kn-card-picture').length >= 5);
  some('more of the series', (section) => { const kids = elements(body(section)); return kids.some((node, i) => node.attributes.class?.includes('kn-cards') && kids[i + 1]?.attributes.class === 'kn-actions' && elements(kids[i + 1]).length === 1 && one(kids[i + 1], '[data-kn-main]')); });
  some('a section on accent', (section) => section.attributes['data-kn-surface'] === 'accent');
  // A call to action, as :::section{type="cta"} writes it: CTA Band, its eyebrow and heading over its paragraph, its
  // actions after them (issue #51).
  const cta = one(tree, '#directive-cta');
  assert.equal(cta.attributes.class, 'kn-band kn-cta-band');
  assert.equal(cta.attributes['data-kn-surface'], 'accent');
  assert.ok(has(cta, '.kn-cta-band-content', '.kn-cta-band-text', 'hgroup', '.kn-heading-group-eyebrow'));
  assert.ok(has(cta, '.kn-cta-band-text', 'h2.kn-heading-group-heading[data-kn-type="heading-3"]'));
  assert.ok(has(cta, '.kn-cta-band-text', 'p'));
  assert.ok(has(cta, '.kn-cta-band-actions', '.kn-actions', '[data-kn-main]'));
  some('a section on brand', (section) => section.attributes['data-kn-surface'] === 'brand');
  // Text with a role, the article, and every list.
  const roles = body(one(tree, '#directive-text-roles'));
  assert.ok(has(roles, 'hgroup', '.kn-heading-group-eyebrow'));
  assert.ok(elements(roles).some((node) => node.name === 'p' && node.attributes['data-kn-type'] === 'label'));
  assert.ok(one(tree, '.kn-article-opening .kn-heading-group-subheadline'));
  assert.ok(has(tree, '.kn-article-meta', '.kn-article-line', '.kn-article-byline', 'a') && has(tree, '.kn-article-meta', '.kn-article-line', 'time.kn-article-date') && has(tree, '.kn-article-meta', '.kn-article-topics', 'a.kn-pill'));
  const article = one(tree, '.kn-article-body');
  for (const part of ['.kn-toc[data-kn-follow]', '.kn-question', '.kn-fact-box[data-kn-surface]']) assert.ok(one(article, part), part);
  for (const link of all(tree, '.kn-toc[data-kn-follow] a')) assert.ok(one(tree, link.attributes.href), link.attributes.href);
  assert.ok(all(article, '.kn-toc a').some((link) => one(tree, link.attributes.href).attributes.class === 'kn-fact-box'), 'a fact box is a stop');
  const lists = one(tree, '#directive-lists');
  for (const numbering of ['decimal', 'lower-latin', 'upper-latin', 'lower-roman', 'upper-roman', 'lower-greek', 'double-latin']) assert.ok(one(lists, `ol[data-kn-numbering="${numbering}"]`), numbering);
  for (const punctuation of ['period', 'parenthesis', 'brackets']) assert.ok(one(lists, `ol[data-kn-punctuation="${punctuation}"]`), punctuation);
  assert.ok(has(lists, 'ol[data-kn-dotted]', 'ol[data-kn-dotted]'));
  for (const part of ['ol[start="3"]', 'ul[data-kn-sign="check"]', 'ul[data-kn-sign="cross"]', '.contains-task-list', 'input[checked]']) assert.ok(one(lists, part), part);
  assert.ok(one(tree, '.kn-description-list dd'));
  assert.ok(has(tree, '.kn-value-list-value', 'a[href^="tel:"]'));
  // A list under a description and under a value, with bullets and with numbers, and a level under it (issue #77).
  for (const holder of ['.kn-description-list-item dd', '.kn-value-list-value']) for (const path of [['ul', 'li', 'ul', 'li'], ['ol', 'li']]) assert.ok(has(tree, holder, ...path), `${holder} ${path.join(' ')}`);
  // Logos as one-colour pictures, on the page and on inverse, where a dark logo of its own colours would be lost (issue #9).
  assert.ok(has(tree, '.kn-logos-list', 'a', '.kn-logo.kn-one-color', 'img'));
  for (const surface of ['page', 'inverse']) assert.ok(all(tree, 'section.kn-section').some((band) => (band.attributes['data-kn-surface'] ?? 'page') === surface && has(band, '.kn-logos-list', '.kn-logo.kn-one-color', 'img')), surface);
  // And a list in each colours of its own, over the design's Logos, as colors="one" and colors="own" write them (issue #52).
  for (const colors of ['one', 'own']) assert.ok(has(one(tree, `#directive-logos-${colors}`), `.kn-logos[data-kn-colors="${colors}"]`, '.kn-logo.kn-one-color', 'img'), colors);
  // Key figures as :::list{type="figures"} writes them, under their label, one with a note (issue #48).
  const figures = one(tree, '#directive-figures');
  assert.ok(elements(body(figures)).some((node) => node.name === 'p' && node.attributes['data-kn-type'] === 'label'));
  assert.ok(has(figures, '.kn-key-figures', '.kn-key-figures-item', '.kn-key-figures-value[data-kn-type="heading-1"]'));
  assert.ok(has(figures, '.kn-key-figures-item', '.kn-key-figures-note'));
  assert.deepEqual([...new Set(all(one(tree, '#directive-actions'), '[data-kn-service]').map((node) => node.attributes['data-kn-service']))].sort(), ['facebook', 'instagram', 'linkedin', 'x', 'youtube']);
  assert.ok(all(tree, '.kn-actions').every((list) => all(list, '[data-kn-main]').length <= 1));
  // Cards in every form, steps, reasons and the three post lists.
  for (const count of [1, 2, 3, 4, 5, 6, 7]) assert.ok(all(tree, '.kn-cards').some((grid) => elements(grid).length === count), `${count} cards`);
  for (const path of [['a[data-kn-contact="phone"]'], ['a[data-kn-contact="email"]'], ['.kn-cards[data-kn-sign="check"]'], ['.kn-card[data-kn-variant="link"]', '.kn-card-arrow'], ['.kn-cards[data-kn-picture="behind"]', '.kn-card[data-kn-surface="picture-dark"]'], ['.kn-cards[data-kn-symbol="item"]', '.kn-card > .kn-card-symbol'], ['.kn-cards[data-kn-symbol="heading"]', '.kn-card-heading > .kn-card-symbol'], ['.kn-card[data-kn-surface="tint"]', '.kn-actions']]) assert.ok(has(tree, ...path), path.join(' '));
  assert.ok(all(tree, '.kn-cards-nav').some((nav) => nav.attributes['aria-labelledby'] && one(nav, '.kn-cards-label')));
  assert.ok(all(tree, '.kn-cards-nav').some((nav) => !nav.attributes['aria-labelledby'] && !one(nav, '.kn-cards-label')));
  assert.ok(all(one(tree, '#directive-cards'), 'a[href^="tel:"]').some((link) => !link.attributes['data-kn-contact']), 'Call us stays an ordinary link');
  // More than a line of text where the label of tabs, of cards that lead on and of a list of logos is written, drawn as
  // written between the label and the row, and each with no label where no line of text stands first (issue #78).
  for (const [root, label, intro, row, blocks] of [
    ['.kn-tabs', '.kn-tabs-label', '.kn-tabs-intro', 'details.kn-tabs-item', ['p', 'ul', 'blockquote']],
    ['.kn-cards-nav', '.kn-cards-label', '.kn-cards-intro', 'ul.kn-cards', ['p', 'ul', 'blockquote']],
    ['.kn-logos', '.kn-logos-label', '.kn-logos-intro', 'ul.kn-logos-list', ['h3', 'p', 'blockquote']],
  ]) {
    const shown = all(tree, root).filter((part) => one(part, intro));
    const named = (part) => (root === '.kn-logos' ? one(part, row) : part).attributes['aria-labelledby'];
    assert.ok(shown.some((part) => one(part, label) && named(part) === one(part, label).attributes.id), `${root}: under a label that names it`);
    assert.ok(shown.some((part) => !one(part, label) && named(part) === undefined), `${root}: with no label`);
    for (const part of shown) {
      const children = elements(part);
      const at = children.indexOf(one(part, intro));
      assert.equal(at, one(part, label) ? 1 : 0, `${root}: the blocks right after the label, or first`);
      assert.equal(children[at + 1], one(part, row), `${root}: the row right after the blocks`);
    }
    for (const block of blocks) assert.ok(shown.some((part) => elements(one(part, intro)).some((child) => child.name === block)), `${root}: a ${block} drawn as written`);
  }
  // People's cards as :::cards{type="people"} writes them: portraits, names that are no links, and contacts, each an
  // ordinary link with its icon, one person without a portrait (issue #49).
  const people = one(tree, '#directive-people');
  const persons = all(people, '.kn-cards > .kn-card[data-kn-variant="person"]');
  assert.ok(persons.length >= 3);
  assert.ok(persons.some((person) => one(person, '.kn-card-picture')) && persons.some((person) => !one(person, '.kn-card-picture')));
  assert.ok(persons.every((person) => !person.attributes['data-kn-surface'] && all(person, '.kn-card-link, [data-kn-contact]').length === 0));
  assert.ok(has(people, '.kn-card-contacts', 'a[href^="mailto:"] > svg.kn-icon') && has(people, '.kn-card-contacts', 'a[href^="tel:"] > svg.kn-icon'));
  for (const part of ['.kn-timeline[data-kn-numbering="decimal"]', '.kn-timeline[data-kn-numbering="upper-latin"][data-kn-punctuation="period"]', '.kn-timeline[data-kn-numbering="lower-roman"][data-kn-punctuation="brackets"]', '.kn-reasons[data-kn-sign="cross"]']) assert.ok(one(tree, part), part);
  assert.ok(has(tree, '.kn-timeline[data-kn-marker="heading"]', '.kn-timeline-item', 'h3.kn-timeline-heading[data-kn-type="heading-6"]'), 'a timeline marked by its headings');
  for (const presentation of ['cards', 'featured', 'filtered']) assert.ok(has(tree, `.kn-post-list[data-kn-presentation="${presentation}"]`, '.kn-card-link'), presentation);
  // A list that asked for one post, in cards and featured, its words together beside its picture (issue #17).
  for (const presentation of ['cards', 'featured']) assert.ok(has(tree, `.kn-post-list[data-kn-presentation="${presentation}"][data-kn-number="1"]`, '.kn-card', '.kn-card-body', 'h3.kn-card-heading[data-kn-type="heading-3"]'), `${presentation} of one post asked for`);
  // Rows, as Content Row draws them, without pictures and with them, one post with no picture of its own (issue #12).
  const rows = all(tree, '.kn-post-list[data-kn-presentation="rows"]');
  assert.equal(rows.length, 3);
  // A list of reports in rows with their documents, covers and years (issue #45).
  const reports = rows[2];
  assert.deepEqual(all(reports, '.kn-content-group').map((label) => textOf(label)), ['2026', '2025']);
  assert.deepEqual(all(reports, '.kn-content-row').map((row) => all(row, 'a.kn-content-document[href] .kn-content-file').length), [2, 1, 1, 1]);
  assert.equal(all(reports, '.kn-content-picture[data-kn-cover] > img').length, 2);
  assert.ok(all(reports, 'a.kn-content-picture > img').length === 3 && one(reports, 'div.kn-content-picture[data-kn-placeholder]'));
  assert.ok(rows.every((list) => has(list, 'ul.kn-content-items.kn-content-rows', 'li.kn-content-item', 'article.kn-content-row', '.kn-content-body', 'h3.kn-content-heading', 'a.kn-content-link') && one(list, '.kn-content-meta[data-kn-meta="2"] time[datetime]')));
  assert.equal(all(rows[0], '.kn-content-picture').length, 0);
  assert.ok(all(rows[1], '.kn-content-row').every((row) => one(row, '.kn-content-picture')));
  assert.ok(one(rows[1], 'a.kn-content-picture > img') && one(rows[1], 'div.kn-content-picture[data-kn-placeholder]'));
  const filtered = one(tree, '.kn-post-list[data-kn-presentation="filtered"]');
  assert.ok(all(filtered, '[data-kn-item][data-kn-matches]').length > 4);
  // A row of categories and one of topics, four pills each, and a search row that sends them with what the list settles.
  assert.deepEqual(all(filtered, 'fieldset.kn-visitor-filter-group').map((row) => all(row, '.kn-pill input[data-kn-match]').map((pill) => pill.attributes['data-kn-match'][0]).join('')), ['1111', '2222']);
  assert.ok(one(filtered, '.kn-visitor-filter-search input[name="q"]') && one(filtered, 'form > input[type="hidden"][name="type"]'));
  // Panels: questions, tabs, choice and toc.
  const questions = one(tree, '#directive-questions');
  assert.ok(all(questions, '.kn-accordion').some((accordion) => 'data-kn-questions' in accordion.attributes && one(accordion, 'details[name][open]')));
  assert.ok(all(questions, '.kn-accordion').some((accordion) => !('data-kn-questions' in accordion.attributes) && accordion.attributes['data-kn-accordion-mode'] === 'multiple'));
  // Tabs and a choice are exclusive groups of <details name>: the first tab open, no answer open.
  const tabs = one(tree, '#directive-tabs .kn-tabs');
  const items = all(tabs, 'details.kn-tabs-item');
  assert.equal(items.length, 3);
  assert.ok(items.every((item) => item.attributes.name === items[0].attributes.name && one(item, 'summary.kn-tabs-tab') && one(item, '.kn-tabs-panel')));
  assert.deepEqual(items.map((item) => 'open' in item.attributes), [true, false, false]);
  assert.ok(one(tabs, '.kn-tabs-text + .kn-tabs-parts'));
  const choice = one(tree, '#directive-choice');
  const answers = all(choice, 'details.kn-choice-item');
  assert.ok(answers.length === 2 && answers.every((item) => item.attributes.name === answers[0].attributes.name && !('open' in item.attributes)));
  assert.ok(all(choice, 'summary.kn-choice-answer').every((answer) => answer.attributes['data-kn-surface']));
  for (const part of [tabs, choice]) assert.equal(all(part, '[role="tab"], [aria-expanded], .kn-tabs-list, .kn-choice-answers').length, 0);
  assert.ok(all(choice, '.kn-choice-panel').some((panel) => panel.attributes['data-kn-surface'] && one(panel, 'form.konzilo-form')));
  assert.ok(all(choice, '.kn-choice-panel').some((panel) => !panel.attributes['data-kn-surface']));
  assert.ok(has(tree, '#directive-toc', '.kn-aside-block[data-kn-sticky="true"]', '.kn-toc[data-kn-follow]'));
  // No inline style in what a site writes but a one-colour picture's shape, and no runtime for what CSS does.
  const written = html.slice(html.indexOf('id="directive-hero"'));
  const styles = [...written.slice(0, written.indexOf('<footer')).matchAll(/\sstyle="([^"]*)"/g)].map(([, value]) => value);
  assert.ok(styles.length > 0 && styles.every((value) => /^--kn-one-color-shape: url\(&quot;[^"]*&quot;\)$/.test(value)), styles.find((value) => !value.startsWith('--kn-one-color-shape')));
  const bundle = [...html.matchAll(/<script\b[^>]*type="module"[^>]*>([\s\S]*?)<\/script>/gi)].map(([, js]) => js).join('\n');
  // No runtime for tabs, a choice, a section's head or a Reading Area (principles.md).
  for (const gone of ['setupTabs', 'setupChoices', 'setupSections', 'setupReadingAreas', 'konzilo-preview-show']) assert.ok(!bundle.includes(gone), gone);
  // Visitor Filters runs no script, and the following menu only its polyfill, where a browser lacks CSS scroll markers
  // (principles.md; directives.md, `toc`): the menu's loader is gone, the polyfill itself in its place, once.
  for (const gone of ['setupFollowingMenus', 'setupVisitorFilters', 'data-kn-follow]']) assert.ok(!bundle.includes(gone), gone);
  assert.doesNotMatch(html, /data-kn-polyfill/);
  const polyfills = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(([, js]) => js).filter((js) => js.includes('.kn-toc[data-kn-follow]'));
  assert.equal(polyfills.length, 1);
  assert.match(polyfills[0], /^\(function\(\)\{if\(!CSS\.supports\(`scroll-target-group: auto`\)\)\{/);
  assert.match(html, /<\/ol><script>\(function\(\)\{if\(!CSS\.supports\(`scroll-target-group: auto`\)\)/);
});
