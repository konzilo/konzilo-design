// Export for AI: the design as DESIGN.md, beside its file.
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { bundleZip, designBundle } from '../src/design-md/bundle.js';
import { designMd, MARKER } from '../src/design-md/index.js';
import { derive } from '../src/generator/index.js';
import { shownOfKept } from '../src/generator/kept.js';
import { openFile } from './design.js';

// `name.design.json` gives `name-design-md.zip`, beside it.
export const defaultDesignMdPath = (designFile) => join(dirname(designFile), `${basename(designFile).replace(/\.(?:json|zip)$/i, '').replace(/\.design$/i, '')}-design-md.zip`);

/**
 * Writes the design for AI agents: by default a zip beside the design's file, with DESIGN.md and the files it names, or
 * DESIGN.md alone where `output` ends in .md. It refuses to replace a file it did not write: a DESIGN.md holds the marker
 * in its text, and an archive in its comment.
 * @returns {Promise<{ path: string, notes: object[] }>} `notes`, what the design's file holds that is not in it
 *   (src/design-file/notes.js).
 */
export async function writeDesignMd(designFile, output) {
  const source = resolve(designFile);
  const { inputs, project, kept, notes } = await openFile(source);
  const target = resolve(output || defaultDesignMdPath(source));
  const kind = extname(target).toLowerCase();
  if (kind !== '.zip' && kind !== '.md') throw new Error(`Name a .zip file, for DESIGN.md with its files, or a .md file, for DESIGN.md alone, not ${basename(target)}.`);
  const existing = await readFile(target).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (existing !== null && !existing.includes(MARKER))
    throw new Error(`${target} was not written by this tool, so it is left alone. Move it away, or name another file with -o.`);
  const design = { inputs, project, kept: shownOfKept(kept), resolved: derive(inputs) };
  const name = basename(source);
  await writeFile(target, kind === '.md' ? designMd(design, name) : bundleZip(await designBundle(design, name), `${MARKER} from ${name}.`));
  return { path: target, notes };
}
