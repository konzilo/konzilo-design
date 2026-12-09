// `konzilo-design wire <site>`: a site the Konzilo core's `new-site` has just made, wired to a design file by one command
// (docs/spec/konzilo.md, How a site takes its design). It runs from this repository, which holds the fonts, the design
// tool's new design and the package to pack, and writes as little as possible into the site: its configuration, the site
// description's declarations, and a thin layout and templates that place the package's parts. Everything else the site
// imports from the package, so a later release reaches it when it raises the version. What it wrote is the site's own
// from then on: it never runs over a site it wired, and refuses one whose files are no longer the template's, naming
// them, before it writes anything.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyFonts } from '../src/konzilo/fonts.js';
import { checkLogos, writeLogos } from '../src/konzilo/logos.js';
import { MATH } from '../src/fonts/catalog.js';
import { DESIGN_COMPONENT_CHECKS, DESIGN_COMPONENTS_FROM, DESIGN_DIRECTIVE_ELEMENTS, DESIGN_PRESENTATION_DECLARATIONS } from '../src/konzilo/directives.js';

const repo = fileURLToPath(new URL('..', import.meta.url));
const written = fileURLToPath(new URL('site/', import.meta.url));
// The files of the core's template that the command rewrites and removes, each by the SHA-256 of every version of it
// the command knows, and the core's releases whose template first had one of those versions. It only grows: a release
// of the core that changes one of the files adds its version and the release, and none is ever removed, so a site made
// from an earlier release still wires.
export const TEMPLATE = JSON.parse(await readFile(new URL('template.json', import.meta.url), 'utf8'));
export const DESIGN_FILE = 'design/site.design.json';
const PACKAGE = '@kntnt/konzilo-design';

// The package's directives among each of the template's types' elements: every one in the bands of a page and a canvas,
// and those that stand in a reading column in an article and a report.
const ELEMENTS = { page: DESIGN_DIRECTIVE_ELEMENTS.bands, canvas: DESIGN_DIRECTIVE_ELEMENTS.bands, article: DESIGN_DIRECTIVE_ELEMENTS.column, report: DESIGN_DIRECTIVE_ELEMENTS.column };
// The line of the template's README that names its styles, and what it says once they are gone.
const README_STYLES = '- `src/` is the design: the layout, the pages, the components and the styles. `src/styles/body.css` styles body text; `src/styles/site.css` everything around it.';
const README_DESIGN = '- `design/site.design.json` is the design, made in Konzilo Design\'s design tool, with its typefaces in `design/fonts/` and its logos in `public/logos/`. `src/` places it: the layout and the pages place the design package\'s components, which `vendor/` holds. `konzilo-design wire` wrote them, and they are the site\'s own.';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const exists = (path) => stat(path).then(() => true, (error) => (error.code === 'ENOENT' ? false : Promise.reject(error)));
const read = (path) => readFile(path).catch((error) => (error.code === 'ENOENT' ? null : Promise.reject(error)));

// The site's package.json as the template has it, with the name and the two pins new-site wrote put back as the
// template's placeholders, so that the site's own name and pins are no change.
function asTemplate(text) {
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch {
    return text;
  }
  const back = (key, value, placeholder) => (typeof value === 'string' ? (out) => out.replace(`${JSON.stringify(key)}: ${JSON.stringify(value)}`, `${JSON.stringify(key)}: "${placeholder}"`) : (out) => out);
  return [back('name', manifest.name, '@NAME@'), back('@kntnt/konzilo', manifest.dependencies?.['@kntnt/konzilo'], '@CORE@'), back('astro', manifest.dependencies?.astro, '@ASTRO@')]
    .reduce((out, step) => step(out), text);
}

// Each file the command would rewrite or remove that is missing or differs from every version of it the command knows.
export async function changedFiles(site) {
  const changed = [];
  for (const [path, hashes] of Object.entries({ ...TEMPLATE.rewritten, ...TEMPLATE.removed })) {
    const bytes = await read(join(site, path));
    if (bytes === null) changed.push(`${path}, which is missing`);
    else if (!hashes.includes(sha256(path === 'package.json' ? Buffer.from(asTemplate(bytes.toString('utf8'))) : bytes))) changed.push(path);
  }
  return changed;
}

// JSON as the template writes it: two spaces, a list of plain values on one line, and an object too where its line is
// short enough.
const WIDTH = 120;
function inline(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return value.every((item) => item === null || typeof item !== 'object') ? `[${value.map((item) => JSON.stringify(item)).join(', ')}]` : null;
  const entries = Object.entries(value).map(([key, item]) => [key, inline(item)]);
  if (entries.some(([, item]) => item === null)) return null;
  return entries.length ? `{ ${entries.map(([key, item]) => `${JSON.stringify(key)}: ${item}`).join(', ')} }` : '{}';
}
function formatJson(value, indent = '', lead = 0) {
  const one = inline(value);
  // A section of the description stands on one line only where it holds nothing but plain values.
  const flat = indent.length > 2 || Object.values(value ?? {}).every((item) => item === null || typeof item !== 'object' || Array.isArray(item));
  if (one !== null && indent !== '' && (Array.isArray(value) || (flat && indent.length + lead + one.length <= WIDTH))) return one;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const inner = `${indent}  `;
  const entries = Array.isArray(value) ? value.map((item) => `${inner}${formatJson(item, inner)}`) : Object.entries(value).map(([key, item]) => `${inner}${JSON.stringify(key)}: ${formatJson(item, inner, JSON.stringify(key).length + 2)}`);
  if (entries.length === 0) return Array.isArray(value) ? '[]' : '{}';
  return `${Array.isArray(value) ? '[' : '{'}\n${entries.join(',\n')}\n${indent}${Array.isArray(value) ? ']' : '}'}`;
}

// The site description with the package's declarations and checks after its language, its directives among each type's
// elements after the type's own, and its presentations, as the package declares them, in place of the template's `list`
// and `cards`; the rest as it was. What it gives is plain data, the site's own.
export function describedWithDesign(description) {
  const result = {};
  for (const [key, value] of Object.entries(description)) {
    if (key === 'types') {
      result.types = Object.fromEntries(Object.entries(value).map(([name, type]) => [name, { ...type, elements: [...type.elements, ...(ELEMENTS[name] ?? []).filter((element) => !type.elements.includes(element))] }]));
    } else if (key === 'presentations') {
      const { list, cards, ...others } = value;
      result.presentations = { ...structuredClone(DESIGN_PRESENTATION_DECLARATIONS), ...others };
    } else result[key] = value;
    if (key === 'language') Object.assign(result, { componentsFrom: DESIGN_COMPONENTS_FROM, componentChecks: DESIGN_COMPONENT_CHECKS });
  }
  return result;
}

/**
 * Wires the site at `folder` to a design file, `design/site.design.json`, a new one with the design tool's defaults where
 * it has none. Throws, writing nothing, where the site is already wired or a file it would rewrite or remove is not as the
 * core's new-site made it. Gives the lines that say what it did, the last naming the design file and the command that
 * opens it in the design tool.
 * @param {string} folder The site's folder.
 * @param {{ install?: boolean }} [options] `install: false` leaves `npm install` to the developer.
 */
export async function wireSite(folder, { install = true } = {}) {
  const site = resolve(folder);
  if (!(await exists(site)) || !(await stat(site)).isDirectory()) throw new Error(`No such folder: ${site}`);
  const config = await read(join(site, 'astro.config.mjs'));
  if (config?.toString('utf8').includes(PACKAGE)) {
    throw new Error(`${site} is already wired to a design: its astro.config.mjs takes ${PACKAGE}. Nothing was changed. What wire wrote is the site's own, and wire does not run over it again.`);
  }
  const changed = await changedFiles(site);
  if (changed.length) {
    throw new Error([
      `${site} is not a site as the Konzilo core's new-site made it, since these files are not the template's:`,
      ...changed.map((path) => `- ${path}`),
      `Nothing was changed. wire rewrites or removes these files, so it takes only a site that Konzilo's new-site has just made, from Konzilo ${TEMPLATE.releases[0]} or later, with each of these files as new-site wrote it.`,
      `If you changed or removed one of them, restore it as new-site wrote it, or wire the site by hand: ${join(repo, 'docs/spec/konzilo.md')}, How a site takes its design.`,
      'If the site comes from a Konzilo release newer than this Konzilo Design knows, update Konzilo Design to its latest release and run wire again.',
    ].join('\n'));
  }

  // The design first, since a design the generator refuses stops the command before it writes anything of the site's.
  const designFile = join(site, DESIGN_FILE);
  const created = !(await exists(designFile));
  if (created) {
    const [{ newDesign }, { saveDesign }] = await Promise.all([import('../tool/new-design.js'), import('../tool/server.js')]);
    // Without the tool's made-up company: its name and logos are no site's, so the frame shows the site's title until the
    // designer gives the design the site's logos.
    const design = await newDesign();
    for (const key of ['name', 'logo', 'logo-dark']) delete design.project[key];
    await saveDesign(designFile, design);
  }
  // Its logos are checked before its fonts are copied, so that a logo wire cannot write stops it with nothing written.
  await checkLogos(designFile);
  const fonts = await copyFonts(designFile, join(site, 'design/fonts'));
  const logos = await writeLogos(designFile, join(site, 'public/logos'));

  // The package, as a file in the site's vendor/, pinned there.
  await mkdir(join(site, 'vendor'), { recursive: true });
  const [{ filename }] = JSON.parse(execFileSync('npm', ['pack', '--json', '--silent', '--pack-destination', join(site, 'vendor')], { cwd: repo, encoding: 'utf8' }));
  const manifest = JSON.parse(await readFile(join(site, 'package.json'), 'utf8'));
  manifest.dependencies = Object.fromEntries(Object.entries({ ...manifest.dependencies, [PACKAGE]: `file:vendor/${filename}` }).sort(([one], [other]) => (one < other ? -1 : 1)));
  await writeFile(join(site, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  // The configuration, the layout and the templates; the site description's declarations.
  for (const path of await readdir(written, { recursive: true })) {
    if ((await stat(join(written, path))).isDirectory()) continue;
    await mkdir(dirname(join(site, path)), { recursive: true });
    await copyFile(join(written, path), join(site, path));
  }
  const description = JSON.parse(await readFile(join(site, 'site-description.json'), 'utf8'));
  await writeFile(join(site, 'site-description.json'), `${formatJson(describedWithDesign(description))}\n`);

  // The template's styles and the components nothing imports any more; the folder of the styles where it is then empty.
  for (const path of Object.keys(TEMPLATE.removed)) await rm(join(site, path));
  await rmdir(join(site, 'src/styles')).catch((error) => (['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code) ? undefined : Promise.reject(error)));
  const readme = await read(join(site, 'README.md'));
  if (readme?.toString('utf8').includes(README_STYLES)) await writeFile(join(site, 'README.md'), readme.toString('utf8').replace(README_STYLES, README_DESIGN));

  if (install) execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: site, stdio: ['ignore', process.stderr, process.stderr] });

  const copied = `${fonts.files.length} font ${fonts.files.length === 1 ? 'file' : 'files'} in design/fonts`;
  return [
    `Wired ${site} to its design, ${DESIGN_FILE}:`,
    `- the package, vendor/${filename}, pinned in package.json${install ? ' and installed' : ''}`,
    '- astro.config.mjs and site-description.json, the layout src/layouts/Site.astro, the pages in src/pages/, src/components/SearchPage.astro, TermPage.astro and Form.astro',
    `- ${fonts.families.length ? `${fonts.families.join(', ')}, and ${MATH.family} for formulas` : `${MATH.family}, for formulas`}: ${copied}`,
    ...fonts.unshipped.map(({ name, meant }) => `- ${name} is not a typeface the library ships, so no font file is copied for it${meant ? `; if it is ${meant}, correct its name in the design and copy the fonts again, as below` : ''}`),
    `- ${logos.files.length ? `${logos.files.join(', ')} in public/logos` : 'no logo, since the design has none'}`,
    `- removed the template's styles, src/styles/, and its components ${Object.keys(TEMPLATE.removed).filter((path) => path.startsWith('src/components/')).map((path) => path.slice('src/components/'.length)).join(', ')}`,
    'What wire wrote is the site\'s own from now on: look it over and commit it. A release of the package that needs a change there says so in its CHANGELOG.',
    ...(install ? [] : [`Install it: cd ${site} && npm install`]),
    `After a change to the design: from this repository, node bin/konzilo-design.js fonts ${designFile}; in the site, npx konzilo-design logos ${DESIGN_FILE}; and restart Astro's dev server.`,
    created ? `Made a new design with the design tool's defaults: ${designFile}` : `The design: ${designFile}`,
    `Open it in the design tool, from this repository: bin/design-tool ${designFile}`,
  ];
}
