// A document as the sample pages show it: its design whole, its sample content, and the address of every picture and logo.
import { drawnDesign } from '../design-file/index.js';
import { withDefaults } from '../generator/defaults.js';
import { ramps } from '../generator/ramps.js';
import { samplePictures } from './pictures.js';

/** The brand colours a design has besides its primary. */
export const besidesPrimary = (inputs) => ['secondary', 'tertiary'].filter((rank) => inputs['brand-colors'][rank]);

/**
 * What the drawing of a sample page takes (draw.js). Throws, in words for whoever makes the design, where Konzilo would
 * not take the design in.
 * @param {{ inputs: object, project: object, kept?: object }} document
 * @param {{ own?: Record<string, string>, folder?: string, logos?: { light: string, dark: string }, scripts?: object }} [addresses]
 *   `own`, the addresses of the design's own photos, by their places; `folder`, where the design's files are served;
 *   `logos`, the addresses of its logos where it has any, as Konzilo's own default stands in otherwise, with the name
 *   beside it; and `scripts`, those of the frame's scripts.
 */
export function shownOf({ inputs, project, kept }, { own, folder = '', logos, scripts } = {}) {
  const design = drawnDesign({ inputs, project, kept });
  const [light, dark] = [design.assets.logo, design.assets['logo-dark']].map((path) => `${folder}${path}`);
  const { 'brand-colors': colors, 'gray-temperature': gray } = withDefaults(inputs);
  return {
    design, project, pictures: samplePictures(ramps(colors, gray).primary, own), brandColors: besidesPrimary(inputs),
    logos: logos ?? { light, dark, placeholder: true }, scripts, languages: inputs.header.language === true,
  };
}
