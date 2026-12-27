// A design's file on disk, and the images and typefaces beside it: opened, saved, and the paths that go with it.
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, resolve, sep } from 'node:path';
import { DEFAULT_DESIGN } from '../core/src/design/whole.js';
import { filesBeside, filesLedTo, openDesign, savedDesign } from '../src/design-file/index.js';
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
  if (['ENOENT', 'EISDIR', 'ENOTDIR', 'ENAMETOOLONG'].includes(error.code)) return null;
  throw error;
});

// Where a path from the design's leads, as long as that is in the design's own folder, and the file there.
const placeOf = (path, name) => {
  const folder = dirname(resolve(path));
  const target = resolve(folder, name);
  return target.startsWith(folder.endsWith(sep) ? folder : folder + sep) ? target : null;
};
const besideOf = (path) => (name) => {
  const target = placeOf(path, name);
  return target && bytesAt(target);
};

/**
 * A design's file opened, or an exported zip.
 * @param {string} path
 * @returns {Promise<object>} As openDesign() gives it. Rejects with the code ENOENT where there is no such file.
 */
export const openFile = async (path) => openDesign(await readFile(path), besideOf(path));

/** What tells one text from another, in short. */
export const revisionOf = (...texts) => {
  const hash = createHash('sha256');
  for (const text of texts) hash.update(text);
  return hash.digest('hex').slice(0, 20);
};

// The revision of a design's file whose text is `text`, and of the files it leads to, which `at` gives by their paths from it.
const revisionWith = async (text, at) => revisionOf(text, ...await Promise.all(filesLedTo(text).map(async (name) => {
  const bytes = await at(name);
  return `\n${name} ${bytes && revisionOf(bytes)}`;
})));

/**
 * What a window's save builds on: the text of a design's file and all that lies at the paths it leads to, as the window
 * last saw them. A save made on another revision is refused, whoever has changed one of them since: another window, a
 * restore, a drawing program or git.
 * @param {string} path
 * @returns {Promise<{ revision: string, files: string[] }>} `files`, the whole path of each file it covers beside the
 *   design's own, there or not.
 */
export async function revisionOnDisk(path) {
  const text = await bytesAt(path);
  if (text === null) return { revision: 'none', files: [] };
  return { revision: await revisionWith(text, besideOf(path)), files: filesLedTo(text).map((name) => placeOf(path, name)).filter(Boolean) };
}

// Where each file a document brings is written: one already there is never written over, unless it is the very same, so
// a file with other bytes gives it the next free name. A path is looked up without its case, as many a computer does.
async function placesOf(path, document, placed) {
  const [places, files] = [{}, new Map()];
  for (const { key, bytes, paths } of filesBeside(document, placed)) {
    for (const candidate of paths) {
      const there = files.get(candidate.toLowerCase()) ?? await bytesAt(join(dirname(path), candidate));
      if (there && !there.equals(bytes)) continue;
      places[key] = candidate;
      files.set(candidate.toLowerCase(), bytes);
      break;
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
 * Saves a document at a path, its images and its own typefaces beside it before the file that names them. A save that
 * would change nothing touches nothing. Rejects, with nothing written, where Konzilo would not take the design in.
 * @param {string} path
 * @param {{ inputs: object, project: object, kept?: object }} document
 * @param {{ placed?: Record<string, string>, beforeWrite?: () => Promise<void> }} [options] `placed`, where its files
 *   lie; `beforeWrite`, called before the first file is written.
 * @returns {Promise<{ placed: Record<string, string>, text: string, revision: string }>} `revision`, of what it has
 *   saved, so that a file changed by anyone else in the meantime makes another.
 */
export async function saveFile(path, document, { placed = {}, beforeWrite } = {}) {
  const places = await placesOf(path, document, placed);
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
  return { placed: places, text, revision: await revisionWith(text, (name) => files.get(name) ?? besideOf(path)(name)) };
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
