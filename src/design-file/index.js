// A design's file in Konzilo's format, and the files it names: written from the tool's document, for saving and for an
// export, and read back into it. A document is what the tool holds of a design, `{ inputs, project }`: the choices it is
// made from and its sample content, with the design's own `logo`, `logo-dark` and `icon` in `project` as data URIs, and
// its own `typefaces` there by the names their files are held by (own.js), so that a step back in the tool brings an
// image or a typeface back too. Where the design holds values that no choice gives, the document has them as `kept`
// (kept.js).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readValue, withAddresses } from '../../core/src/design/css-value.js';
import { SETTINGS } from '../../core/src/design/format.js';
import { checkDesign } from '../../core/src/design/index.js';
import { DESIGN_FILE, designText, inOrder, picturesIn } from '../../core/src/design/files.js';
import { Refused } from '../../core/src/design/refused.js';
import { broughtForward, isNewer, namesRelease, runningRelease } from '../../core/src/design/steps.js';
import { DEFAULT_DESIGN, wholeDesign } from '../../core/src/design/whole.js';
import { isZip, MOST_UNPACKED, unzip, zipFiles } from '../../core/src/design/zip.js';
import { reasonIn } from '../../core/src/refusals.js';
import { facesIn, faceOf, filesOf, TYPEFACES } from '../fonts/catalog.js';
import { fileHeld, filesOfOwn, keep, typefaceFrom } from '../fonts/own.js';
import { withDefaults } from '../generator/defaults.js';
import { choicesOf, designOf } from '../generator/design.js';
import { keptNames, settingAt, withKept, withoutKept } from '../generator/kept.js';
import { fillWords, typefaceWords } from '../generator/validate.js';
import { olderDocument } from './older.js';

/** The images a design may bring, by the names its file has for them, each with what the tool calls it. */
export const IMAGES = Object.freeze({ logo: 'logo', 'logo-dark': 'logo for dark ground', icon: 'icon' });
const ENDINGS = Object.freeze({ 'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' });
const TYPES = Object.freeze({ svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' });
const library = (name) => readFileSync(new URL(`../fonts/${name}`, import.meta.url));

const endingOf = (path) => path.slice(path.lastIndexOf('.') + 1).toLowerCase();
const dataUri = (path, bytes) => `data:${TYPES[endingOf(path)]};base64,${bytes.toString('base64')}`;

/** An image of a document as a file: `{ ending, bytes }`. */
export function imageFile(uri) {
  const [, type, base64, data] = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(uri) ?? [];
  if (!ENDINGS[type]) throw new Error('An image is an SVG, a PNG, a JPEG or a WebP.');
  return { ending: ENDINGS[type], bytes: base64 ? Buffer.from(data, 'base64') : Buffer.from(decodeURIComponent(data)) };
}

const isGroup = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const textsIn = (values) => (isGroup(values) ? Object.fromEntries(Object.entries(values).filter(([, value]) => typeof value === 'string')) : {});

// ---------- Written ----------

// Where a typeface's files stand beside a design's file, as in Konzilo's own default design.
const inTypefaces = (name) => `typefaces/${name}`;
const slantOf = ({ slant }) => (slant ? `0deg ${-slant.slnt}deg` : undefined);

// A typeface of the library's as a design names it.
const named = (face) => ({
  family: face.family, weight: face.weight, ...(face.stretch && { stretch: face.stretch }), ...(slantOf(face) && { slant: slantOf(face) }),
  upright: inTypefaces(face.upright), ...(face.italic && { italic: inTypefaces(face.italic) }), license: inTypefaces(face.licence),
});
const filesOfFace = (face) => [...filesOf(face), face.licence].map((name) => [inTypefaces(name), library(name)]);

// The typefaces Konzilo draws a design in without their being named: those of its default design.
const BROUGHT = new Set(DEFAULT_DESIGN.assets.typefaces.map(({ family }) => family));

// The words of a refusal for whoever makes the design in the tool: of what they wrote in words of their own, the tool's,
// and else Konzilo's.
const TYPED = [[/^--kz-typeface-(.+)$/, typefaceWords], [/^--kz-page-fill-(.+)$/, fillWords]];
function wordsOf(refusal, { values }) {
  const name = refusal.values?.value;
  for (const [pattern, words] of TYPED) {
    const found = typeof name === 'string' && pattern.exec(name);
    if (found) return words(found[1], values[name]);
  }
  return `Konzilo cannot take this design in: ${reasonIn('en', refusal)}.`;
}

// Konzilo is the judge of every design that is written: the first of its faults is told, since most have one alone.
function judged(design, files) {
  const [fault] = checkDesign(design, files);
  if (fault) throw new Error(wordsOf(fault, design));
  return design;
}

/** Throws, in words for whoever makes it, where Konzilo would not take a design in, whatever files lie beside it. */
export function judgeDesign(design) {
  const { typefaces = [], ...images } = design.assets ?? {};
  const pictures = picturesIn(textsIn(design.values));
  judged(design, [...Object.values(images), ...[typefaces].flat().flatMap(({ upright, italic, license } = {}) => [upright, italic, license]), ...pictures].filter((path) => typeof path === 'string'));
}

// The pictures that what is kept leads to, by their paths there.
const picturesKept = (kept) => picturesIn(kept?.values ?? {}).map((path) => [path, kept.files[path]]);
/** What is kept, with each picture's address where `placed` has the file, and each other mark of a value as it stood. */
export function keptWith(kept, placed) {
  if (!kept?.files) return kept;
  const led = (path) => (placed[path] === undefined || placed[path] === path ? null : placed[path]);
  return { ...kept, values: Object.fromEntries(Object.entries(kept.values ?? {}).map(([name, value]) => [name, withAddresses(value, led) ?? value])) };
}

// The path a file is offered: the one it had, and then its own name, and that name with a number.
function* pathsFor(path, was) {
  if (was) yield was;
  yield path;
  const stem = path.slice(0, -endingOf(path).length - 1);
  for (let number = 2; ; number += 1) yield `${stem}-${number}.${endingOf(path)}`;
}

/**
 * The files a document brings of its own, its images, its own typefaces and the pictures in what it keeps, each to be
 * placed beside the design.
 * @param {{ project: object, kept?: object }} document
 * @param {Record<string, string>} [placed] The path each was read from or last written at, by its key.
 * @param {{ typefaces?: object[] }} [options] The typefaces to bring; all of its own, when left out.
 * @returns {{ key: string, bytes: Buffer, paths: Iterable<string> }[]} `paths`, the ones to try, the best first.
 */
export function filesBeside({ project, kept }, placed = {}, { typefaces = project.typefaces ?? [] } = {}) {
  const images = Object.keys(IMAGES).filter((name) => project[name]).map((name) => {
    const { ending, bytes } = imageFile(project[name]);
    const was = placed[name] && TYPES[endingOf(placed[name])] === TYPES[ending] ? placed[name] : undefined;
    return { key: name, bytes, paths: pathsFor(`${name}.${ending}`, was) };
  });
  const fonts = typefaces.flatMap((face) => filesOfOwn(face).map(({ id, name }) => {
    const bytes = fileHeld(id);
    if (!bytes) throw new Error(`The tool no longer has the files of the typeface ${face.family}. Remove it, and add it again.`);
    return { key: id, bytes, paths: pathsFor(inTypefaces(name), placed[id]) };
  }));
  const pictures = picturesKept(kept).map(([path, id]) => {
    const bytes = fileHeld(id);
    if (!bytes) throw new Error(`The tool no longer has the picture ${path}. Open the design again.`);
    return { key: path, bytes, paths: pathsFor(path, placed[path]) };
  });
  return [...images, ...new Map(fonts.map((one) => [one.key, one])).values(), ...pictures];
}

const withoutFiles = (project) => Object.fromEntries(Object.entries(project).filter(([name]) => name !== 'typefaces' && !Object.hasOwn(IMAGES, name)));

// A typeface of the design's own as the design names it, with `placed`, where each of its files lies.
const ownNamed = ({ family, fonts, license }, placed) => fonts.map(({ upright, italic, ...rest }) => ({
  family, ...rest, upright: placed[upright.id], ...(italic && { italic: placed[italic.id] }), license: placed[license],
}));

// What a design's values and settings are, in short, by which the tool knows those it wrote from those changed since.
const writtenAs = ({ values, settings }) => createHash('sha256').update(JSON.stringify([values, settings])).digest('hex').slice(0, 20);

// A document's design with what it brings named among its assets, its own files by `placed`: the typefaces it uses, but of
// the library's only those Konzilo has not itself unless `whole`, and of its own the others too where `spare`.
function designed({ inputs, project, kept }, placed, { whole = false, spare = false } = {}) {
  const made = designOf({ inputs, project: withoutFiles(project), kept: keptWith(kept, placed) }, { konzilo: runningRelease() });
  const names = keptNames(kept);
  const bare = { ...made, tool: { ...made.tool, written: writtenAs(made), ...(names.length && { kept: names }) } };
  const faces = facesIn(Object.fromEntries(Object.entries(bare.values).filter(([name]) => name.startsWith('--kz-typeface-'))), project.typefaces);
  const shipped = faces.shipped.filter(({ family }) => whole || !BROUGHT.has(family));
  const own = spare ? project.typefaces ?? [] : faces.own;
  const typefaces = [...own.flatMap((face) => ownNamed(face, placed)), ...shipped.map(named)];
  const images = Object.fromEntries(Object.keys(IMAGES).filter((name) => project[name] && placed[name]).map((name) => [name, placed[name]]));
  const assets = { ...images, ...(typefaces.length && { typefaces }) };
  const design = Object.keys(assets).length ? inOrder({ ...bare, assets }) : bare;
  judgeDesign(design);
  return { design, shipped, own };
}

/**
 * Files placed among others, each at the first of its paths where nothing else lies. Two names that differ in their case
 * alone are one file on many a computer, so they are one here.
 * @param {Map<string, Buffer>} files Those there already, by path. Each file placed is added.
 * @param {{ key: string, bytes: Buffer, paths: Iterable<string> }[]} own As filesBeside() gives them.
 * @returns {Record<string, string>} The path of each, by its key.
 */
export function placedAmong(files, own) {
  const there = new Map([...files].map(([path, bytes]) => [path.toLowerCase(), bytes]));
  return Object.fromEntries(own.map(({ key, bytes, paths }) => {
    for (const path of paths) {
      if (there.get(path.toLowerCase())?.equals(bytes) === false) continue;
      there.set(path.toLowerCase(), bytes);
      files.set(path, bytes);
      return [key, path];
    }
  }));
}

// Where each of the design's own files is served while it is drawn: by what is in it, so that no other has its address.
const servedAt = ({ project, kept }) => Object.fromEntries([
  ...(project.typefaces ?? []).flatMap((face) => filesOfOwn(face).map(({ id, name }) => [id, `typefaces/own/${id}.${endingOf(name)}`])),
  ...picturesKept(kept).map(([path, id]) => [path, `pictures/own/${id}.${endingOf(path)}`]),
]);

/**
 * The design of a document whole, as Konzilo's draw() takes it, without its images, which the page that shows it has.
 * Throws, as a save does, where Konzilo would not take the design in.
 * @param {{ inputs: object, project: object, kept?: object }} document
 * @returns {{ values: object, settings: object, assets: object }}
 */
export const drawnDesign = (document) => wholeDesign(designed(document, servedAt(document)).design);

/**
 * A file that a whole design names: a typeface of the library's or of the design's own, or its licence, a picture in what
 * it keeps, or a file of Konzilo's default design.
 * @param {string} path Its path from the design, as the design has it.
 * @returns {Buffer | null}
 */
export function fileOfDesign(path) {
  const [, name] = /^typefaces\/([\w-]+\.(?:woff2|txt))$/.exec(path) ?? [];
  if (name) return TYPEFACES.some((face) => face.licence === name || filesOf(face).includes(name)) ? library(name) : null;
  const [, own] = /^(?:typefaces\/own\/([0-9a-f]+)\.(?:woff2|txt)|pictures\/own\/([0-9a-f]+)\.(?:svg|png|jpe?g|webp))$/i.exec(path)?.filter(Boolean) ?? [];
  if (own) return fileHeld(own);
  const [, filledIn] = /^konzilo-default\/((?:typefaces\/)?[\w-]+\.(?:woff2|txt|svg))$/.exec(path) ?? [];
  if (!filledIn) return null;
  try {
    return readFileSync(new URL(`../../core/src/design/default/${filledIn}`, import.meta.url));
  } catch {
    return null;
  }
}

/**
 * A document as the tool saves it: the design's file and the files that stand beside it. The library's typefaces are
 * named as an export brings them and not written beside it, since the tool has them. Throws where Konzilo would not take
 * the design in.
 * @param {{ inputs: object, project: object, kept?: object }} document
 * @param {Record<string, string>} [placed] The path each of its own files was read from or last written at, by its key.
 * @returns {{ design: object, text: string, files: Map<string, Buffer> }}
 */
export function savedDesign(document, placed) {
  const files = new Map();
  const { design } = designed(document, placedAmong(files, filesBeside(document, placed)), { spare: true });
  return { design, text: designText(design), files };
}

/**
 * A document as a zip that Konzilo takes in whole: the design's file, the typefaces it uses with their licences, and its
 * logo, its logo for dark ground and its icon where it has them.
 * @param {{ inputs: object, project: object, kept?: object }} document
 * @param {{ date?: Date }} [options]
 * @returns {Buffer}
 */
export function exportZip(document, { date } = {}) {
  const { shipped, own } = designed(document, servedAt(document), { whole: true });
  const files = new Map(shipped.flatMap(filesOfFace));
  const placed = placedAmong(files, filesBeside(document, {}, { typefaces: own }));
  const { design } = designed(document, placed, { whole: true });
  const all = [{ name: DESIGN_FILE, content: Buffer.from(designText(design)) }, ...[...files].map(([name, content]) => ({ name, content }))];
  const size = all.reduce((sum, { content }) => sum + content.length, 0);
  if (size > MOST_UNPACKED) throw new Error(`The design and its files come to ${Math.ceil(size / 1_000_000)} MB, and Konzilo takes at most ${MOST_UNPACKED / 1_000_000} MB. Use fewer typefaces of your own, or smaller files of them.`);
  return zipFiles(all, { date });
}

// ---------- Read ----------

const NO_DESIGN = 'This is not a design. Choose the JSON file of one, or the zip that this tool or Konzilo exports.';

function parsed(bytes) {
  try {
    const given = JSON.parse(bytes.toString('utf8'));
    if (given !== null && typeof given === 'object' && !Array.isArray(given)) return given;
  } catch {
    // Told below, like any other file that is none.
  }
  throw new Error(NO_DESIGN);
}

function unpacked(bytes) {
  try {
    const all = unzip(bytes);
    const path = [...all.keys()].filter((name) => name.split('/').at(-1) === DESIGN_FILE).sort((one, other) => one.split('/').length - other.split('/').length)[0];
    if (!path) throw new Error(`The zip holds no ${DESIGN_FILE}, so there is no design in it.`);
    const folder = path.slice(0, -DESIGN_FILE.length);
    return { bytes: all.get(path), beside: (name) => all.get(folder + name) ?? null };
  } catch (error) {
    if (error instanceof Refused) throw new Error(`The zip cannot be read: ${reasonIn('en', error.refusals[0])}.`);
    throw error;
  }
}

// A design may have a typeface that is the library's, which the tool has, or one that Konzilo's default design brings.
const isKnown = ({ family, upright }) => {
  const face = faceOf(`"${family}"`);
  return face ? filesOf(face).includes(upright.split('/').at(-1)) || upright.startsWith('konzilo-default/') : BROUGHT.has(family);
};

// The typefaces of its own that a design names, with the path of each file, and what to tell of one that cannot be shown.
async function ownTypefaces(named, stacks = {}, beside) {
  const found = { typefaces: [], placed: {}, notes: [] };
  const families = Map.groupBy(named.filter((one) => !isKnown(one)), ({ family }) => family);
  for (const [family, entries] of families) {
    try {
      const fileAt = async (path) => {
        const bytes = await beside(path);
        if (!bytes) throw new Error(`its file ${path} is not beside the design.`);
        const id = keep(bytes);
        found.placed[id] = path;
        return { id, name: path.split('/').at(-1) };
      };
      const fonts = [];
      for (const path of new Set(entries.flatMap(({ upright, italic }) => [upright, italic]).filter(Boolean))) fonts.push(await fileAt(path));
      const licence = fileHeld((await fileAt(entries[0].license)).id).toString('utf8');
      const stack = Object.values(stacks).find((one) => faceOf(one, [{ family }])?.family === family && !one.startsWith('var('));
      const face = typefaceFrom({ family, licence, fonts }, { others: found.typefaces, opened: true });
      found.typefaces.push(stack ? { ...face, value: stack } : face);
    } catch (error) {
      found.notes.push(`The typeface ${family} cannot be shown: ${error.message}`);
    }
  }
  return found;
}

const LEFT_OUT = 'The design is shown without it, and saved without it at the next change.';

// A design with only what may have been put in it by hand. As the tool wrote it, the design names what is kept in it, so
// that choices changed in the file since give their values, and so does a later version of the tool that makes a value in
// another way. In any other nothing tells what was made from what was put there, so all of it stays.
function withoutMade(design) {
  if (!isGroup(design.values) || !isGroup(design.settings) || design.tool?.written !== writtenAs(design)) return design;
  const named = new Set([design.tool.kept ?? []].flat());
  const { values, settings } = withKept({ values: {}, settings: {} }, {
    values: Object.fromEntries(Object.entries(design.values).filter(([name]) => named.has(name))),
    settings: Object.fromEntries([...named].filter((name) => SETTINGS.has(name)).map((name) => [name, settingAt(design.settings, name)])),
  });
  return { ...design, values, settings };
}

// What a design holds that its choices do not give, and what to tell of what cannot be kept.
async function keptIn(design, inputs, beside) {
  const made = designOf({ inputs });
  const [values, settings] = [design.values, design.settings].map((part) => (isGroup(part) ? part : {}));
  const differs = (value, given) => value !== undefined && value !== given;
  const found = {
    values: Object.fromEntries(Object.entries(values).filter(([name, value]) => differs(value, made.values[name]))),
    settings: Object.fromEntries([...SETTINGS.keys()].map((path) => [path, settingAt(settings, path)]).filter(([path, value]) => differs(value, settingAt(made.settings, path)))),
  };
  const files = {};
  const notes = checkDesign({ konzilo: made.konzilo, settings }).filter(({ name }) => name === 'refusal.design-setting-unknown')
    .map((fault) => `${reasonIn('en', fault)}. ${LEFT_OUT}`);
  const gone = new Set();
  for (const [name, value] of Object.entries(found.values)) {
    for (const path of typeof value === 'string' ? readValue(value).addresses : []) {
      const bytes = TYPES[endingOf(path)] ? await beside(path) : null;
      if (bytes) files[path] = keep(bytes);
      else {
        gone.add(name);
        notes.push(`The picture ${path}, in the design’s value ${name}, is not beside the design. ${LEFT_OUT}`);
      }
    }
  }
  const kept = withoutKept({ ...found, ...(Object.keys(files).length && { files }) }, (name) => gone.has(name));
  // Konzilo is asked of them all at once, and of each only where it refuses one.
  const faultsWith = (names) => checkDesign({ konzilo: made.konzilo, ...withKept(made, withoutKept(kept, (name) => !names.includes(name))) }, Object.keys(files));
  let taken = keptNames(kept);
  if (faultsWith(taken).length) {
    taken = taken.reduce((names, name) => {
      const [fault] = faultsWith([...names, name]);
      if (!fault) return [...names, name];
      notes.push(`Konzilo cannot take in what the design has as ${name}: ${reasonIn('en', fault)}. ${LEFT_OUT}`);
      return names;
    }, []);
  }
  return { kept: withoutKept(kept, (name) => !taken.includes(name)), notes };
}

/** The files that a design's file leads to, by their paths from it, whatever else may be wrong with it. */
export function filesLedTo(bytes) {
  let given;
  try {
    given = parsed(bytes);
  } catch {
    return [];
  }
  const { assets, values, project } = given;
  const named = (group, names) => (isGroup(group) ? names.map((name) => group[name]) : []);
  const faces = [isGroup(assets) ? assets.typefaces : []].flat();
  // An older file has its logos among its sample content.
  const paths = [...named(assets, Object.keys(IMAGES)), ...faces.flatMap((face) => named(face, ['upright', 'italic', 'license'])), ...named(project, ['logo', 'logo-dark']), ...picturesIn(textsIn(values))];
  return [...new Set(paths.filter((path) => typeof path === 'string' && !/^[a-z]+:/i.test(path)))];
}

/** What a design's file or an exported zip has as its design, as it stands there. Throws as openDesign() does. */
export const writtenIn = (bytes) => parsed(isZip(bytes) ? unpacked(bytes).bytes : bytes);

/**
 * The document of a design's file or of an exported zip. Throws, in words that say what to do, for a file that is none.
 * @param {Buffer} bytes
 * @param {(path: string) => Buffer | null | Promise<Buffer | null>} [beside] The file at a path from the design's.
 * @returns {Promise<{ inputs: object, project: object, kept?: object, placed: Record<string, string>, notes: string[], brought?: 'older' }>}
 *   The document; the path of each file beside it; what whoever opened it should know; and whether it was in an older
 *   format, which the next save leaves.
 */
export async function openDesign(bytes, beside = () => null) {
  if (isZip(bytes)) {
    const inside = unpacked(bytes);
    return openDesign(inside.bytes, inside.beside);
  }
  const given = parsed(bytes);
  if (!namesRelease(given)) {
    const older = await olderDocument(given, beside);
    if (!older) throw new Error(NO_DESIGN);
    return { ...older, placed: {}, notes: [], brought: 'older' };
  }
  const runs = runningRelease();
  if (isNewer(given.konzilo, runs)) throw new Error(`This design is made for Konzilo ${given.konzilo}, and this version of the tool makes designs for Konzilo ${runs}. Get a newer version of the tool to open it: npx @konzilo/design@latest.`);
  const design = broughtForward(withoutMade(given), { runs });
  const { inputs: chosen, project } = choicesOf(design);
  const inputs = withDefaults(chosen);
  const own = await ownTypefaces(design.assets?.typefaces ?? [], inputs.typefaces, beside);
  const { kept, notes: left } = await keptIn(design, inputs, beside);
  const placed = { ...own.placed, ...Object.fromEntries(picturesKept(kept).map(([path]) => [path, path])) };
  const notes = [...own.notes, ...left];
  const images = {};
  for (const [name, words] of Object.entries(IMAGES)) {
    const path = design.assets?.[name];
    if (path === undefined) continue;
    const file = TYPES[endingOf(path)] ? await beside(path) : null;
    if (file) [placed[name], images[name]] = [path, dataUri(path, file)];
    else notes.push(`The design’s ${words}, ${path}, is not beside it, so the design is shown without one.`);
  }
  return { inputs, project: { ...project, ...images, ...(own.typefaces.length && { typefaces: own.typefaces }) }, ...(kept && { kept }), placed, notes };
}
