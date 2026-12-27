// Writes `core/`: what this package carries of Konzilo's core, `@konzilo/core`, which draws everything it shows. The
// core is not on npm, and npm publishes this package from a bare checkout, so what it carries is kept in the
// repository, as the release named in package.json has it, byte for byte (test/core.test.js). Run it after that
// release has changed: `node scripts/carry-core.js`.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CARRIED = fileURLToPath(new URL('../core/', import.meta.url));
export const RELEASE = fileURLToPath(new URL('../node_modules/@konzilo/core/', import.meta.url));

// The modules of the core the tool takes: each comes with all it imports.
const MODULES = [
  'src/design/draw.js', 'src/design/index.js', 'src/design/format.js', 'src/design/files.js', 'src/design/images.js', 'src/design/lengths.js', 'src/design/steps.js', 'src/design/zip.js',
  'src/design/render/parts.js', 'src/design/frame/footer-cells.js', 'src/design/frame/footer-fit.js', 'src/design/frame/scroll-state-polyfill.js', 'src/design/frame/scroll-timeline-polyfill.js',
  'src/astro/forms.js', 'src/astro/form-html.js', 'src/astro/lightbox.js', 'src/consent/markup.js', 'src/format/consent.js', 'src/format/originals.js', 'src/catalogues.js', 'src/refusals.js',
];
// What they read by its path, and the licences of what is in them.
const FOLDERS = ['src/design/css', 'src/design/default'];
const FILES = ['package.json', 'LICENSE', 'SITE-EXCEPTION.md', 'ACKNOWLEDGEMENTS.md', 'src/design/schema.json', 'src/astro/modal.css', 'src/design/frame/header-fit.js', 'src/design/directives/LICENSE-lucide.txt', 'src/design/directives/LICENSE-tabler.txt'];

const IMPORT = /(?:^|\n)\s*(?:import|export)\s[^;'"]*?from\s+['"]([^'"]+)['"]|(?:^|\n)\s*import\s+['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]/g;

/**
 * What the package carries of a copy of the core.
 * @param {string} root The core's folder.
 * @returns {{ modules: string[], folders: string[], files: string[], packages: string[] }} Each path from it, and the
 *   npm packages its modules import.
 */
export function carriedFrom(root) {
  const modules = new Set();
  const packages = new Set();
  const visit = (path) => {
    if (modules.has(path)) return;
    modules.add(path);
    if (!path.endsWith('.js')) return;
    for (const found of readFileSync(join(root, path), 'utf8').matchAll(IMPORT)) {
      const named = found[1] ?? found[2] ?? found[3];
      if (named.startsWith('.')) visit(relative(root, resolve(root, dirname(path), named)));
      else if (!named.startsWith('node:')) packages.add(named);
    }
  };
  for (const path of MODULES) visit(path);
  return { modules: [...modules].sort(), folders: FOLDERS, files: FILES, packages: [...packages].sort() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(RELEASE)) throw new Error('@konzilo/core is not installed: run npm ci first.');
  const { modules, folders, files } = carriedFrom(RELEASE);
  rmSync(CARRIED, { recursive: true, force: true });
  for (const path of [...modules, ...folders, ...files]) {
    mkdirSync(dirname(join(CARRIED, path)), { recursive: true });
    cpSync(join(RELEASE, path), join(CARRIED, path), { recursive: true });
  }
  const { version } = JSON.parse(readFileSync(join(CARRIED, 'package.json'), 'utf8'));
  console.log(`core/ holds what the package takes of @konzilo/core ${version}: ${modules.length} modules, ${folders.length} folders and ${files.length} files.`);
}
