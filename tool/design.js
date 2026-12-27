// A design's file on disk, and the images beside it: opened, saved, and the paths that go with it.
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, resolve, sep } from 'node:path';
import { DEFAULT_DESIGN } from '../core/src/design/whole.js';
import { imageFile, IMAGES, openDesign, savedDesign } from '../src/design-file/index.js';
import { withDefaults } from '../src/generator/defaults.js';
import { choicesOf } from '../src/generator/design.js';

/**
 * What a new design starts from: Konzilo's default design, by its choices and its sample content. It has no logo of its
 * own, so its pages show Konzilo's, with the name beside it, until there is one.
 */
export function newDocument() {
  const { inputs, project } = choicesOf(DEFAULT_DESIGN);
  return { inputs: withDefaults(inputs), project };
}

const bytesAt = (path) => readFile(path).catch((error) => {
  if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) return null;
  throw error;
});

// The file at a path from the design's, as long as it lies in the design's own folder.
const besideOf = (path) => (name) => {
  const folder = dirname(resolve(path));
  const target = resolve(folder, name);
  return target.startsWith(folder.endsWith(sep) ? folder : folder + sep) ? bytesAt(target) : null;
};

/**
 * A design's file opened, or an exported zip.
 * @param {string} path
 * @returns {Promise<object>} As openDesign() gives it. Rejects with the code ENOENT where there is no such file.
 */
export const openFile = async (path) => openDesign(await readFile(path), besideOf(path));

// Where each image of a document is written: a file already there is never written over, unless it is the very image, so
// one with other bytes gives the image the next free name.
async function placesOf(path, project, placed) {
  const places = {};
  const taken = new Set();
  for (const name of Object.keys(IMAGES)) {
    if (!project[name]) continue;
    const { ending, bytes } = imageFile(project[name]);
    const was = placed[name];
    const candidates = function* () {
      if (was && extname(was).toLowerCase() === `.${ending}`) yield was;
      yield `${name}.${ending}`;
      for (let number = 2; ; number++) yield `${name}-${number}.${ending}`;
    };
    for (const candidate of candidates()) {
      const there = taken.has(candidate) ? undefined : await bytesAt(join(dirname(path), candidate));
      if (there === null || there?.equals(bytes)) {
        places[name] = candidate;
        taken.add(candidate);
        break;
      }
    }
  }
  return places;
}

// A complete file beside it, renamed into its place, so that a save cut short leaves what was there.
async function writeWhole(path, content) {
  const temporary = `${path}.saving-${randomBytes(6).toString('hex')}`;
  try {
    await writeFile(temporary, content, { flag: 'wx' });
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

/**
 * Saves a document at a path, its images beside it before the file that names them. A save that would change nothing
 * touches nothing. Rejects, with nothing written, where Konzilo would not take the design in.
 * @param {string} path
 * @param {{ inputs: object, project: object }} document
 * @param {{ placed?: Record<string, string>, beforeWrite?: () => Promise<void> }} [options] `placed`, where its images
 *   lie; `beforeWrite`, called before the first file is written.
 * @returns {Promise<{ placed: Record<string, string>, text: string }>}
 */
export async function saveFile(path, document, { placed = {}, beforeWrite } = {}) {
  const places = await placesOf(path, document.project, placed);
  const { text, files } = savedDesign(document, places);
  const news = [];
  for (const [name, bytes] of files) if (!(await bytesAt(join(dirname(path), name)))?.equals(bytes)) news.push([name, bytes]);
  const same = (await bytesAt(path))?.toString('utf8') === text;
  if (news.length || !same) {
    await mkdir(dirname(path), { recursive: true });
    await beforeWrite?.();
    for (const [name, bytes] of news) {
      await mkdir(dirname(join(dirname(path), name)), { recursive: true });
      await writeWhole(join(dirname(path), name), bytes);
    }
    if (!same) await writeWhole(path, text);
  }
  return { placed: places, text };
}

// Letters of any language stay, and what a file's name cannot hold everywhere goes.
const slug = (words) => words.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
/** The name offered for a design that has no file yet. */
export const suggestedName = (project) => `${slug(project.name ?? '') || 'design'}.design.json`;
/** The name of a design's export. */
export const exportName = (project, path) => `${path ? basename(path).replace(/(\.design)?\.json$/i, '') : slug(project.name ?? '') || 'design'}.zip`;

/**
 * Where a design is saved for the first time, by what was written in the dialog.
 * @param {{ folder?: string, name?: string }} written
 * @param {string} from The folder that a path which is not whole starts from.
 * @returns {Promise<string>} The path. Rejects, in words for whoever wrote it, where it cannot be used.
 */
export async function placeFor({ folder = '', name = '' }, from) {
  const file = name.trim();
  if (!file) throw new Error('Give the design’s file a name.');
  if (/[/\\]/.test(file) || file === '.' || file === '..') throw new Error('The name of the file cannot hold a slash. Write the folder in its own field.');
  const given = folder.trim().replace(/^~(?=\/|$)/, homedir());
  const at = isAbsolute(given) ? given : resolve(from, given);
  const there = await stat(at).catch(() => null);
  if (!there?.isDirectory()) throw new Error(`There is no folder ${at}. Write the path of one that exists.`);
  return join(at, /\.json$/i.test(file) ? file : `${file}.design.json`);
}
