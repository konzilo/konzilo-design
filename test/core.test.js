// What the package carries of Konzilo's core, which draws everything the tool shows: the release's own files.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { CARRIED, RELEASE, carriedFrom } from '../scripts/carry-core.js';

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const own = json(new URL('../package.json', import.meta.url));
const filesIn = (folder, from = folder) => readdirSync(folder, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? filesIn(join(folder, one.name), from) : [relative(from, join(folder, one.name))]));

test('the carried core is the release\'s that package.json names, byte for byte, and all of it that the tool takes', () => {
  const { modules, folders, files } = carriedFrom(RELEASE);
  const expected = [...modules, ...files, ...folders.flatMap((folder) => filesIn(join(RELEASE, folder), RELEASE))];
  assert.deepEqual(filesIn(CARRIED).sort(), [...new Set(expected)].sort());
  for (const path of expected) assert.ok(readFileSync(join(CARRIED, path)).equals(readFileSync(join(RELEASE, path))), path);
  const { version } = json(join(CARRIED, 'package.json'));
  assert.match(own.devDependencies['@konzilo/core'], new RegExp(`konzilo-core-${version.replaceAll('.', '\\.')}\\.tgz$`));
});

test('the package depends on what the carried core imports, at the core\'s own versions, and on nothing else', () => {
  const { packages } = carriedFrom(CARRIED);
  const { dependencies } = json(join(CARRIED, 'package.json'));
  assert.deepEqual(own.dependencies, Object.fromEntries(packages.map((name) => [name, dependencies[name]])));
});

test('what is carried weighs less than a typeface or two', () => {
  const size = filesIn(CARRIED).reduce((sum, path) => sum + statSync(join(CARRIED, path)).size, 0);
  assert.ok(size < 4_000_000, `${size} bytes`);
});
