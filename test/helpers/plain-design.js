import { withDefaults } from '../../src/generator/defaults.js';
import { newDocument, saveFile } from '../../tool/design.js';

// A plain design to set the tool's controls on, whatever Konzilo's default design is: one colour, Mona Sans for
// everything with display text and labels set apart by its axes, no shadow, no frame, square corners and a logo.
const mark = (fill) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 26 26" width="26" height="26"><path fill="${fill}" d="M15 2 C16.6 10.2 19.8 13.4 28 15 C19.8 16.6 16.6 19.8 15 28 C13.4 19.8 10.2 16.6 2 15 C10.2 13.4 13.4 10.2 15 2 Z"/></svg>`).toString('base64')}`;
export const plainDocument = () => ({
  ...newDocument(),
  inputs: withDefaults({
    'brand-colors': { primary: '#6366F1' },
    typefaces: { main: 'Mona Sans', monospace: 'Mona Sans Mono' },
    type: { roles: { display: { weight: 260, 'letter-spacing': -0.03, axes: { wdth: 112, opsz: 100 } }, label: { weight: 800, 'letter-spacing': 0.06, axes: { wdth: 75, opsz: 0 }, features: ['ss02', 'ss07'] } } },
    'corner-profile': 0,
  }),
  project: { name: 'Example', version: '1.0', logo: mark('#6366F1'), 'logo-dark': mark('#ffffff') },
});
/** Writes the plain design at `path`, as the tool saves one, with `project` over its own sample content. */
export async function writePlainDesign(path, project = {}) {
  const document = plainDocument();
  document.project = { ...document.project, ...project };
  await saveFile(path, document);
  return document;
}
