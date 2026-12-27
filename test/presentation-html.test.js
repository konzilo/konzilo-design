import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DEFAULT_DESIGN } from '../node_modules/@konzilo/core/src/design/whole.js';
import { keep } from '../src/fonts/own.js';
import { choicesOf } from '../src/generator/design.js';
import { presentationHtml } from '../presentation/html.js';

const copy = JSON.parse(await readFile(new URL('../presentation/copy.json', import.meta.url), 'utf8'));
const DATE = '2026-01-15';
const defaultDocument = () => {
  const { inputs, project } = structuredClone(choicesOf(DEFAULT_DESIGN));
  return { inputs, project: { ...project, name: 'Lindqvist & Berg' } };
};
const present = (document) => presentationHtml(document, { copy, date: DATE });
const dataOf = (html, id) => JSON.parse(new RegExp(`<script id="${id}" type="application/json">([\\s\\S]*?)</script>`).exec(html)[1]);

const markupOf = (html) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');

const plain = await present(defaultDocument());

test('the presentation is one file, which asks for nothing outside itself', () => {
  assert.ok(plain.startsWith('<!doctype html>'));
  assert.match(plain, /default-src 'none'/);
  assert.deepEqual([...markupOf(plain).matchAll(/ (?:src|srcset)="([^"]+)"/g)].map(([, address]) => address).filter((address) => !address.startsWith('data:')), []);
  assert.deepEqual([...plain.matchAll(/url\((?:["']|&quot;)?([^"')]{0,60})/g)].map(([, address]) => address).filter((address) => !/^(?:data:|%23|#)/.test(address)), []);
  const { specimens, pictures } = dataOf(plain, 'specimen-data');
  for (const [id, body] of Object.entries(specimens)) {
    for (const [, address] of body.matchAll(/ (?:src|poster)="([^"]+)"/g)) assert.ok(address.startsWith('data:') || pictures[address]?.startsWith('data:'), `${id}: ${address}`);
  }
});

test('every page has its place in the menu, and every frame its specimen', () => {
  const { pages } = dataOf(plain, 'document-data');
  const { specimens } = dataOf(plain, 'specimen-data');
  for (const { id } of pages) {
    assert.ok(plain.includes(`<section class="document-page${id === 'start' ? ' start-page' : ''}" id="${id}"`), id);
    assert.ok(plain.includes(`data-nav-page="${id}"`), id);
  }
  const framed = [...markupOf(plain).matchAll(/data-specimen-frame="([^"]+)"/g)].map(([, id]) => id);
  assert.deepEqual([...new Set(framed)].sort(), Object.keys(specimens).sort());
  for (const [id, body] of Object.entries(specimens)) assert.match(body, /class="[^"]*\bkz-/, id);
  assert.equal(/undefined|NaN|\[object Object\]/.exec(markupOf(plain))?.[0], undefined);
});

test('it carries the typefaces its design uses, and no other', () => {
  const faces = (html) => [...new Set([...html.matchAll(/@font-face \{ font-family: "([^"]+)"/g)].map(([, family]) => family))].sort();
  assert.deepEqual(faces(plain), ['Mona Sans', 'Mona Sans Mono']);
});

test('a client’s words stand in it as they are written', async () => {
  const document = defaultDocument();
  document.project.name = '<b>Oak & Co</b>';
  document.project.introduction = 'A </script> in the middle.\n\nA second paragraph.';
  const html = await present(document);
  assert.doesNotMatch(html, /<b>Oak/);
  assert.match(html, /&lt;b&gt;Oak &amp; Co&lt;\/b&gt;/);
  assert.match(html, /<p>A &lt;\/script&gt; in the middle\.<\/p><p>A second paragraph\.<\/p>/);
  assert.equal(dataOf(html, 'document-data').project.name, '<b>Oak & Co</b>');
});

test('a design’s own logo is its cover and its header’s', async () => {
  const logo = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 20" width="80" height="20"><path d="M0 0h80v20H0z"/></svg>').toString('base64')}`;
  const document = defaultDocument();
  document.project.logo = logo;
  const html = await present(document);
  assert.ok(html.includes(`<img class="cover-logo" src="${logo}"`));
  const { specimens, pictures } = dataOf(html, 'specimen-data');
  assert.match(specimens.header, /design-logo:light/);
  assert.equal(pictures['design-logo:light'], logo);
});

test('it tells how the design serves its pictures, in the design’s own numbers', () => {
  const words = plain.replace(/<[^>]+>/g, ' ').replaceAll('\u00a0', ' ');
  assert.match(words, /exactly as wide as the picture is shown: 720 px, or 1,440 px for a sharp screen\. On a phone the picture is 354 px wide, and a browser loads the 360 px version, or the 720 px one on a sharp screen/);
});

test('every word it has is used, and one that has left it is retired', async () => {
  const sources = (await Promise.all(['tool/pages.js', 'tool/app.js', 'tool/presentation.js', 'presentation/reader.js', 'presentation/html.js', 'presentation/image-sizes.js', 'presentation/page-sketch.js', 'gallery/html.js'].map((path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')))).join('\n');
  const read = new Set();
  const spied = new Proxy(copy, { get: (words, key) => { read.add(key); return words[key]; } });
  const document = defaultDocument();
  for (const inputs of [
    { hero: { height: 'third', picture: 'behind' }, section: { 'picture-side': 'start' }, logos: { colors: 'one' }, 'brand-colors': { primary: '#168b83', secondary: '#c76532', tertiary: '#8646b0' } },
    { hero: { height: 'half', picture: 'none' }, section: { 'picture-side': 'alternate' }, logos: { colors: 'own' }, 'accent-color': 'primary', 'brand-colors': { primary: '#168b83', secondary: '#c76532' }, breadcrumbs: { show: false }, header: { translucent: true } },
    { hero: { height: 'two-thirds', picture: 'end' }, section: { 'picture-side': 'corners' }, 'corner-profile': 0, 'density-profile': 10, page: { 'band-line': true }, frame: { width: 2 }, shadow: { strength: 0 }, typefaces: { main: 'system-ui, sans-serif', monospace: 'ui-monospace, monospace', heading: 'Georgia, serif', label: 'Lora, Georgia, serif' } },
    { hero: { height: 'full' }, section: { 'picture-side': 'corners-bleed' }, 'corner-profile': 90, 'density-profile': 90, shadow: { strength: 50 }, breadcrumbs: { show: true }, type: { breakpoints: { min: 800, max: 800 }, ratio: { min: 1.3, max: 1.3 } }, typefaces: { main: 'Georgia, serif' } },
  ]) await presentationHtml({ inputs: { ...document.inputs, ...inputs }, project: { ...document.project, explanations: { colour: 'Because.' }, contact: { name: 'Alex' } } }, { copy: spied, date: DATE });
  // The weights, the scales and the roles a design may have are more than those above.
  const others = /^(?:weight|scale|role)\./;
  assert.deepEqual(Object.keys(copy).filter((key) => !read.has(key) && !sources.includes(`'${key}'`) && !others.test(key)), []);
  const retired = JSON.parse(await readFile(new URL('../presentation/retired-copy-keys.json', import.meta.url), 'utf8'));
  assert.deepEqual(retired, [...new Set(retired)].sort());
  assert.deepEqual(retired.filter((key) => Object.hasOwn(copy, key)), []);
});

test('what the design keeps of its own is drawn, with its picture, and told among the details', async () => {
  assert.doesNotMatch(plain, /Values of the design’s own/);
  const picture = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
  const kept = { values: { '--kz-page-fill-light': 'url("grain.svg") #fff' }, settings: { 'header.search-blur': false }, files: { 'grain.svg': keep(picture) } };
  const html = await present({ ...defaultDocument(), kept });
  assert.ok(html.includes(`--kz-page-fill-light: url("data:image/svg+xml;base64,${picture.toString('base64')}") #fff`));
  const [, told] = /<summary>Values of the design’s own<\/summary>([\s\S]*?)<\/details>/.exec(html);
  assert.match(told, /<code>--kz-page-fill-light<\/code>[\s\S]*url\(&quot;grain\.svg&quot;\) #fff[\s\S]*<code>header\.search-blur<\/code>[\s\S]*false/);
});
