// A design in Konzilo's own format (core/src/design/schema.json), written from the choices the tool keeps in it: what they
// give (made.js), what it has in the place of some of that (kept.js), and the choices themselves with the sample content
// under `tool`, which Konzilo gives back unread.
import { DEFAULT_DESIGN } from '../../core/src/design/whole.js';
import { derive } from './index.js';
import { withKept } from './kept.js';
import { madeOf } from './made.js';
import { validateInputs, validateProject } from './validate.js';

/**
 * A design in Konzilo's format.
 * @param {{ inputs: object, project?: object, kept?: object }} choices The choices it is made from, its sample content, and
 *   what it has in the place of what the choices give (kept.js).
 * @param {{ konzilo?: string, assets?: object }} [options] The Konzilo release it is made for, and the files it names,
 *   as the format has them; without any, Konzilo's default design's typefaces are what it finds by name.
 * @returns {{ konzilo: string, values: object, settings: object, assets?: object, tool: { inputs: object, project: object } }}
 */
export function designOf({ inputs, project = {}, kept }, { konzilo = DEFAULT_DESIGN.konzilo, assets } = {}) {
  return { konzilo, ...withKept(madeOf(derive(inputs)), kept), ...(assets && { assets }), tool: { inputs, project: validateProject(project) } };
}

/**
 * The choices a design was made from, and its sample content, checked. Throws, in words for whoever made it, where it has
 * none, or one that this tool does not know.
 */
export function choicesOf(design) {
  const { inputs, project = {} } = design?.tool ?? {};
  if (inputs === undefined) throw new Error('This design was made without this tool, or its choices are gone: it holds values, but not the choices they come from, and the tool cannot work them out. Konzilo can take it in as it is.');
  return structuredClone({ inputs: validateInputs(inputs), project: validateProject(project) });
}
