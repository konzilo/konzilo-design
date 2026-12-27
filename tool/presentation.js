// The presentation of a design, as a zip beside its file.
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { zipFiles } from '../core/src/design/zip.js';
import { copyFor } from '../presentation/copy-override.js';
import { presentationHtml } from '../presentation/html.js';
import { shownOfKept } from '../src/generator/kept.js';
import { openFile } from './design.js';

export const defaultPresentationPath = (designFile, date = new Date().toISOString().slice(0, 10)) => join(
  dirname(resolve(designFile)),
  `${basename(designFile, extname(designFile)).replace(/\.design$/, '')}-presentation-${date}.zip`,
);

export const slug = (value) => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'example';

/**
 * Creates the presentation of a design's file: one HTML file, which holds all it shows, in a zip.
 * @param {string} designFile
 * @param {string} [output] The zip's path; beside the design's file by default.
 * @param {{ date?: string, includeHtml?: boolean }} [options]
 * @returns {Promise<{ path: string, filename: string, bytes: number, htmlBytes: number, notes: object[], html?: string }>}
 *   `notes`, what the design's file holds that is not in it (src/design-file/notes.js).
 */
export async function createPresentation(designFile, output, { date = new Date().toISOString().slice(0, 10), includeHtml } = {}) {
  const source = resolve(designFile);
  const path = resolve(output || defaultPresentationPath(source, date));
  const copy = await copyFor(source);
  const { inputs, project, kept, notes } = await openFile(source);
  const html = await presentationHtml({ inputs, project, kept: shownOfKept(kept) }, { copy, date, designFile: source });
  const filename = `${slug(project.name || 'Example')}-${slug(copy['document.filename'])}.html`;
  const bytes = zipFiles([{ name: filename, content: html }], { date: new Date(`${date}T12:00:00Z`) });
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
  return { path, filename, bytes: bytes.length, htmlBytes: Buffer.byteLength(html), notes, ...(includeHtml ? { html } : {}) };
}
