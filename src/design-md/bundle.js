// DESIGN.md with the files it names, for an archive: the logos, the font files of the typefaces the design uses and of
// the formulas' font, with their licences and @font-face rules, and the icons the components use with theirs. Everything
// comes from the design and this package, so it works offline.
import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { designCss } from '../../core/src/design/index.js';
import { icons } from '../../core/src/design/directives/icon-set.js';
import { zipFiles } from '../../core/src/design/zip.js';
import { drawnDesign, fileOfDesign, filesBeside, imageFile, keptWith, placedAmong } from '../design-file/index.js';
import { filesOfOwn } from '../fonts/own.js';
import { ICONS } from './components.js';
import { designMd } from './index.js';

const LOGOS = ['logo', 'logo-dark'];
const LICENCES = new URL('../../core/src/design/directives/', import.meta.url);

// The icon as a file, as Konzilo draws it: a 24-unit grid, stroked in the current colour, no fill.
const iconSvg = (markup) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">\n  ${markup}\n</svg>\n`;

/**
 * The files of the archive.
 * @param {{ inputs: object, project: object, kept?: object, resolved: object }} file The document, with all its choices give.
 * @param {string} sourceName What the design's file is called.
 * @returns {Promise<{ name: string, content: Buffer | string }[]>}
 */
export async function designBundle(file, sourceName) {
  const entries = [];
  const assets = { logos: {}, fonts: {}, css: 'fonts/fonts.css', icons: { lucide: 'icons/lucide', tabler: 'icons/tabler' } };
  for (const key of LOGOS) {
    if (!file.project[key]) continue;
    const { ending, bytes } = imageFile(file.project[key]);
    const name = `logos/${key}.${ending}`;
    entries.push({ name, content: bytes });
    assets.logos[key] = name;
  }
  const design = drawnDesign(file);
  // The typefaces in one folder, each file by its own name: one of the design's own by the name it came with.
  const came = new Map((file.project.typefaces ?? []).flatMap(filesOfOwn).map(({ id, name }) => [id, name]));
  const names = new Map();
  const nameOf = (path) => {
    if (names.has(path)) return names.get(path);
    const [stem] = posix.basename(path).split('.');
    const name = came.get(stem) ?? posix.basename(path);
    names.set(path, [...names.values()].includes(name) ? `${stem.slice(0, 8)}-${name}` : name);
    return names.get(path);
  };
  for (const { family, upright, italic, license } of design.assets.typefaces) {
    const files = [upright, italic].filter(Boolean);
    for (const path of [...files, license]) if (!names.has(path)) entries.push({ name: `fonts/${nameOf(path)}`, content: fileOfDesign(path) });
    // One typeface may have a file for each weight.
    assets.fonts[family] = { files: [...(assets.fonts[family]?.files ?? []), ...files.map((path) => `fonts/${nameOf(path)}`)], licence: `fonts/${nameOf(license)}` };
  }
  const rules = designCss(design).split('\n').filter((line) => line.startsWith('@font-face')).map((line) => line.replace(/url\("([^"]+)"\)/, (_, path) => `url("${nameOf(path)}")`));
  entries.push({ name: assets.css, content: `/* The typefaces this design uses, and the formulas' font, beside their files. */\n${rules.join('\n')}\n` });
  for (const [set, licence] of [['lucide', 'LICENSE-lucide.txt'], ['tabler', 'LICENSE-tabler.txt']]) {
    for (const [name] of ICONS[set]) {
      if (!Object.hasOwn(icons, name)) throw new Error(`The icon ${name} is not among Konzilo's.`);
      entries.push({ name: `${assets.icons[set]}/${name}.svg`, content: iconSvg(icons[name]) });
    }
    entries.push({ name: `${assets.icons[set]}/LICENSE`, content: await readFile(new URL(licence, LICENCES)) });
  }
  // The pictures in what the design keeps of its own, each where its value leads.
  const files = new Map(entries.map(({ name, content }) => [name, Buffer.from(content)]));
  const pictures = placedAmong(files, filesBeside({ project: {}, kept: file.kept }));
  for (const name of new Set(Object.values(pictures))) if (!entries.some((entry) => entry.name === name)) entries.push({ name, content: files.get(name) });
  return [{ name: 'DESIGN.md', content: designMd({ ...file, kept: keptWith(file.kept, pictures) }, sourceName, assets) }, ...entries];
}

/**
 * A zip with a comment, where a writer finds its own mark again without unpacking anything. The comment stands last in a
 * zip, after the record that ends it, whose last two bytes tell its length.
 * @param {{ name: string, content: Buffer | string }[]} files
 * @param {string} comment
 */
export function bundleZip(files, comment) {
  const zip = zipFiles(files);
  const note = Buffer.from(comment, 'utf8');
  zip.writeUInt16LE(note.length, zip.length - 2);
  return Buffer.concat([zip, note]);
}
