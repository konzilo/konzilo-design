// Konzilo decides which components there are and what their HTML and CSS are, and this package shows them. So nothing
// outside core/, which is the release's own (test/core.test.js), draws one: no markup of a component, no rule for its
// class, and none of the core's files a second time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const filesIn = (folder) => readdirSync(folder, { withFileTypes: true, recursive: true }).filter((entry) => entry.isFile()).map((entry) => relative(ROOT, join(entry.parentPath, entry.name)));
const own = ['bin', 'gallery', 'presentation', 'scripts', 'src', 'tool'].flatMap((folder) => filesIn(join(ROOT, folder))).filter((path) => !path.startsWith('gallery/dist/'));
const core = filesIn(join(ROOT, 'core'));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const drawn = ['.css', '.js', '.html'];

test('no file of the package’s own writes a component’s markup: what names one reads it out of what the core has drawn', () => {
  const written = own.filter((path) => drawn.includes(extname(path))).flatMap((path) => read(path).split('\n')
    .filter((line) => /class(?:Name)?=\\?["'`][^"'`]*\bkz-/.test(line) && !/\.exec\(|\.replace(?:All)?\(/.test(line))
    .map((line) => `${path}: ${line.trim()}`));
  assert.deepEqual(written, []);
});

// Where a component stands among samples, and whether it shows, is the sample's to say. How it looks is not.
const PLACING = ['--kz-hero-screen', '--kz-hero-window', 'display', 'gap', 'justify-items', 'margin', 'margin-block', 'max-block-size', 'padding-block', 'position', 'visibility'];

test('no file of the package’s own says how a component looks, only where one stands among the samples', () => {
  const said = own.filter((path) => ['.css', '.html'].includes(extname(path))).flatMap((path) => [...read(path).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)]
    .filter(([, selector]) => /\.kz-/.test(selector.replace(/:not\([^)]*\)/g, '')))
    .flatMap(([, selector, body]) => body.split(';').map((one) => one.split(':')[0].trim()).filter((name) => name && !PLACING.includes(name)).map((name) => `${path}: ${selector.trim()} { ${name} }`)));
  assert.deepEqual(said, []);
});

test('none of the core’s files stands in the package a second time, but the default design’s typefaces in the library', () => {
  const hash = (path) => createHash('sha256').update(readFileSync(join(ROOT, path))).digest('hex');
  const theirs = new Map(core.map((path) => [hash(path), path]));
  const twice = own.filter((path) => theirs.has(hash(path)) && !path.startsWith('src/fonts/'));
  assert.deepEqual(twice, []);
});
