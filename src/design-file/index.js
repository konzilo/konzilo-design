// A design's file in Konzilo's format, and the files it names: written from the tool's document, for saving and for an
// export, and read back into it. A document is what the tool holds of a design, `{ inputs, project }`: the choices it is
// made from and its sample content, with the design's own `logo`, `logo-dark` and `icon` in `project` as data URIs, so
// that a step back in the tool brings an image back too.
import { readFileSync } from 'node:fs';
import { checkDesign } from '../../core/src/design/index.js';
import { DESIGN_FILE, designText, inOrder } from '../../core/src/design/files.js';
import { Refused } from '../../core/src/design/refused.js';
import { broughtForward, isNewer, namesRelease, runningRelease } from '../../core/src/design/steps.js';
import { DEFAULT_DESIGN, wholeDesign } from '../../core/src/design/whole.js';
import { isZip, unzip, zipFiles } from '../../core/src/design/zip.js';
import { reasonIn } from '../../core/src/refusals.js';
import { filesOf, shippedIn, TYPEFACES } from '../fonts/catalog.js';
import { withDefaults } from '../generator/defaults.js';
import { choicesOf, designOf } from '../generator/design.js';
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
  judged(design, [...Object.values(images), ...[typefaces].flat().flatMap(({ upright, italic, license } = {}) => [upright, italic, license])].filter((path) => typeof path === 'string'));
}

// The document's images, each a file by its path: the path it was read from, as long as its kind is the same.
function imagesOf(project, placed) {
  const found = Object.keys(IMAGES).filter((name) => project[name]).map((name) => {
    const { ending, bytes } = imageFile(project[name]);
    const was = placed[name];
    return [name, was && TYPES[endingOf(was)] === TYPES[ending] ? was : `${name}.${ending}`, bytes];
  });
  return { assets: Object.fromEntries(found.map(([name, path]) => [name, path])), files: new Map(found.map(([, path, bytes]) => [path, bytes])) };
}

const withoutImages = (project) => Object.fromEntries(Object.entries(project).filter(([name]) => !Object.hasOwn(IMAGES, name)));

// A document's design with its typefaces and `images` named among its assets: every typeface of the library's where `all`,
// and otherwise those Konzilo has not itself. The typefaces are given too.
function designed({ inputs, project }, images, { all }) {
  const bare = designOf({ inputs, project: withoutImages(project) }, { konzilo: runningRelease() });
  const faces = shippedIn(Object.fromEntries(Object.entries(bare.values).filter(([name]) => name.startsWith('--kz-typeface-')))).filter(({ family }) => all || !BROUGHT.has(family));
  const assets = { ...images, ...(faces.length && { typefaces: faces.map(named) }) };
  const design = Object.keys(assets).length ? inOrder({ ...bare, assets }) : bare;
  return { design: judged(design, [...Object.values(images), ...faces.flatMap((face) => [...filesOf(face), face.licence].map(inTypefaces))]), faces };
}

function written(document, { placed = {}, all }) {
  const images = imagesOf(document.project, placed);
  const { design, faces } = designed(document, images.assets, { all });
  return { design, text: designText(design), files: new Map([...images.files, ...(all ? faces.flatMap(filesOfFace) : [])]) };
}

/**
 * The design of a document whole, as Konzilo's draw() takes it, without its images, which the page that shows it has.
 * Throws, as a save does, where Konzilo would not take the design in.
 * @param {{ inputs: object, project: object }} document
 * @returns {{ values: object, settings: object, assets: object }}
 */
export const drawnDesign = (document) => wholeDesign(designed(document, {}, { all: false }).design);

/**
 * A file that a whole design names: a typeface of the library's or its licence, or a file of Konzilo's default design.
 * @param {string} path Its path from the design, as the design has it.
 * @returns {Buffer | null}
 */
export function fileOfDesign(path) {
  const [, name] = /^typefaces\/([\w-]+\.(?:woff2|txt))$/.exec(path) ?? [];
  if (name) return TYPEFACES.some((face) => face.licence === name || filesOf(face).includes(name)) ? library(name) : null;
  const [, filledIn] = /^konzilo-default\/((?:typefaces\/)?[\w-]+\.(?:woff2|txt|svg))$/.exec(path) ?? [];
  if (!filledIn) return null;
  try {
    return readFileSync(new URL(`../../core/src/design/default/${filledIn}`, import.meta.url));
  } catch {
    return null;
  }
}

/**
 * A document as the tool saves it: the design's file and the images that stand beside it. The library's typefaces are
 * named as an export brings them and not written beside it, since the tool has them.
 * @param {{ inputs: object, project: object }} document
 * @param {Record<string, string>} [placed] The path each image was read from or last written at.
 * @returns {{ design: object, text: string, files: Map<string, Buffer> }}
 */
export const savedDesign = (document, placed) => written(document, { placed, all: false });

/**
 * A document as a zip that Konzilo takes in whole: the design's file, the typefaces it uses with their licences, and its
 * logo, its logo for dark ground and its icon where it has them.
 * @param {{ inputs: object, project: object }} document
 * @param {{ date?: Date }} [options]
 * @returns {Buffer}
 */
export function exportZip(document, { date } = {}) {
  const { text, files } = written(document, { all: true });
  return zipFiles([{ name: DESIGN_FILE, content: text }, ...[...files].map(([name, content]) => ({ name, content }))], { date });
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

/**
 * The document of a design's file or of an exported zip. Throws, in words that say what to do, for a file that is none.
 * @param {Buffer} bytes
 * @param {(path: string) => Buffer | null | Promise<Buffer | null>} [beside] The file at a path from the design's.
 * @returns {Promise<{ inputs: object, project: object, placed: Record<string, string>, notes: string[], brought?: 'older' }>}
 *   The document; the path of each image; what whoever opened it should know; and whether it was in an older format,
 *   which the next save leaves.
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
  const design = broughtForward(given, { runs });
  const { inputs, project } = choicesOf(design);
  const [placed, notes, images] = [{}, [], {}];
  for (const [name, words] of Object.entries(IMAGES)) {
    const path = design.assets?.[name];
    if (path === undefined) continue;
    const file = TYPES[endingOf(path)] ? await beside(path) : null;
    if (file) [placed[name], images[name]] = [path, dataUri(path, file)];
    else notes.push(`The design’s ${words}, ${path}, is not beside it, so the design is shown without one.`);
  }
  return { inputs: withDefaults(inputs), project: { ...project, ...images }, placed, notes };
}
