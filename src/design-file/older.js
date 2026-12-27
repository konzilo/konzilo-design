// A design's file from before the tool wrote Konzilo's format, format 1: its choices and its sample content are the
// same, its logos stood in `project`, and what else it holds was made from them, so it is made anew.
import { extname, isAbsolute } from 'node:path';
import { withDefaults } from '../generator/defaults.js';
import { validateInputs, validateProject } from '../generator/validate.js';

const FORMAT = 1;
const LOGOS = { '.svg': 'image/svg+xml', '.png': 'image/png' };

/**
 * @param {object} file What the file holds.
 * @param {(path: string) => Buffer | null | Promise<Buffer | null>} beside The file at a path from it.
 * @returns {Promise<{ inputs: object, project: object } | null>} The document, or null where the file is no such design.
 */
export async function olderDocument({ format = FORMAT, inputs, project = {} }, beside) {
  if (inputs === null || typeof inputs !== 'object') return null;
  if (format !== FORMAT) throw new Error(`This design’s file is of format ${JSON.stringify(format)}, which a newer version of the tool wrote. Get that version to open it: npx @konzilo/design@latest.`);
  // A key no longer read, and a word with another name.
  const { table, breadcrumbs, ...kept } = inputs;
  const { logo, 'logo-dark': dark, ...words } = project;
  const logos = {};
  for (const [name, value] of Object.entries({ logo, 'logo-dark': dark })) {
    if (!value) continue;
    const type = LOGOS[extname(value).toLowerCase()];
    if (value.startsWith('data:')) logos[name] = value;
    else {
      const file = !isAbsolute(value) && !/^[a-z]+:/i.test(value) && type ? await beside(value) : null;
      if (!file) throw new Error(`This design’s ${name === 'logo' ? 'logo' : 'logo for dark ground'} is ${value}, which is no SVG or PNG beside the design. Put it there, and open the design again.`);
      logos[name] = `data:${type};base64,${file.toString('base64')}`;
    }
  }
  return {
    inputs: withDefaults(validateInputs({ ...kept, ...(breadcrumbs && { breadcrumbs: { ...breadcrumbs, ...(breadcrumbs.narrow === 'trail' && { narrow: 'whole' }) } }) })),
    project: { ...validateProject(words), ...logos },
  };
}
