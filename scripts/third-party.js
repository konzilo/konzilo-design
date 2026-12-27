#!/usr/bin/env node
// Write THIRD-PARTY.md: every package the lock names, with its version and the
// licence the lock records, so that each has its line and none is forgotten when
// one is added. A test holds the file to the lock (test/third-party.test.js).
//
//   node scripts/third-party.js    write THIRD-PARTY.md from package-lock.json
//
// The lock, not node_modules, is read: an install holds only the packages of the
// machine's own platform, and the lock names those of every platform.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

// By code units, since a sort by the machine's language would differ between machines.
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Konzilo itself, whose parts the package carries, is no one else's work.
export const CORE = '@konzilo/core';

// A package's name is what follows the last `node_modules/` of its path in the lock.
// One that is installed at two places in the same version has one line.
export const packages = (lock) => {
  const lines = new Map();
  for (const [path, { version, license, dev = false }] of Object.entries(lock.packages)) {
    if (path === '') continue;
    const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    if (name === CORE) continue;
    const other = lines.get(`${name}@${version}`);
    lines.set(`${name}@${version}`, { name, version, license: license ?? 'none named', withTool: !dev || other?.withTool === true });
  }
  return [...lines.values()].sort((a, b) => byText(a.name, b.name) || byText(a.version, b.version));
};

export const render = (lock) =>
  [
    '# Packages the design system installs',
    '',
    'Konzilo Design needs two packages installed beside it, `satteri`, which reads Markdown, and `temml`, which writes formulas, as Konzilo does. Those two and what they bring are marked *with the tool* below. Every other package is a development dependency, or one of theirs, among them what `@konzilo/core` itself needs, and is not published with the package.',
    '',
    'The list holds every package that `package-lock.json` names, on every platform, with the version and the licence the lock records. Each comes under its own licence, whose text is in its own folder once it is installed. `scripts/third-party.js` writes this file, and a test fails when it has fallen behind the lock.',
    '',
    '[`ACKNOWLEDGEMENTS.md`](ACKNOWLEDGEMENTS.md) names what Konzilo Design is built on, with thanks.',
    '',
    '| Package | Version | Licence | Installed |',
    '|---|---|---|---|',
    ...packages(lock).map(({ name, version, license, withTool }) => `| [\`${name}\`](https://www.npmjs.com/package/${name}) | ${version} | ${license} | ${withTool ? 'with the tool' : 'for development'} |`),
    '',
  ].join('\n');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lock = JSON.parse(readFileSync(new URL('package-lock.json', root), 'utf8'));
  writeFileSync(new URL('THIRD-PARTY.md', root), render(lock));
  console.log(`THIRD-PARTY.md: ${packages(lock).length} packages`);
}
