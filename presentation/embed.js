// A design and Konzilo's stylesheet as one file can hold them, for the presentation and the gallery: no address is left in
// what they show, since each picture and each font file is a data URI.
import { readFile } from 'node:fs/promises';
import { designCss } from '../core/src/design/index.js';
import { fileOfDesign } from '../src/design-file/index.js';
import { familyOf } from '../src/fonts/catalog.js';
import { withStates } from '../src/samples/catalogue.js';
import { shownOf } from '../src/samples/shown.js';
import { DESIGN_FILES, LIGHTBOX, LOGO_ADDRESSES, STYLES } from '../tool/drawing.js';
import { dataUri, inlineScript } from './inline.js';
import { OWN_PICTURES_PATH, ownPictureUrls, readOwnPicture } from './own-pictures.js';

/** Finds the address of each picture in what the core has drawn that is a file of its own. */
export const ADDRESS = / (?:src|poster)="((?:\/|design-logo:)[^"]+)"/g;
export const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '\n');
/** Drawn HTML without the scripts the core gives by their addresses, which the one file has once instead. */
export const withoutScripts = (html) => html.replace(/<script data-konzilo-polyfill[\s\S]*?<\/script>|<script type="module"[^>]*><\/script>/g, '');
/** Those scripts, and the one that opens a picture large. */
export const frameScripts = async () => [...await Promise.all(['footer-fit.js', 'scroll-timeline-polyfill.js', 'scroll-state-polyfill.js'].map((name) => inlineScript(new URL(`../core/src/design/frame/${name}`, import.meta.url)))), LIGHTBOX];

/**
 * @param {{ inputs: object, project: object, kept?: object }} document
 * @param {string} [designFile] The design's file, beside which its own photos lie.
 * @returns {Promise<{ shown: object, css: string, pictureAt: (address: string) => Promise<string> }>} What draws its
 *   pages (draw.js), its whole stylesheet, and the picture at an address in what is drawn.
 */
export async function embedded({ inputs, project, kept }, designFile) {
  // A design with one logo has it on either ground.
  const logos = { [LOGO_ADDRESSES.logo]: project.logo || project['logo-dark'], [LOGO_ADDRESSES['logo-dark']]: project['logo-dark'] || project.logo };
  const [light, dark] = Object.keys(logos);
  const own = designFile ? await ownPictureUrls(designFile, { versioned: false }) : {};
  const shown = shownOf({ inputs, project, kept }, { own, folder: DESIGN_FILES, logos: logos[light] ? { light, dark } : undefined });
  const fileAt = (address) => dataUri(address, fileOfDesign(address.slice(DESIGN_FILES.length)));

  // The files of the typefaces the design uses, and not the formulas' font, which no sample needs.
  const used = Object.entries(shown.design.values).filter(([name]) => name.startsWith('--kz-typeface-')).map(([, stack]) => familyOf(stack));
  const css = designCss(shown.design, DESIGN_FILES).split('\n')
    .filter((line) => !line.startsWith('@font-face') || used.includes(familyOf(/font-family: ("[^"]+")/.exec(line)[1]))).join('\n')
    .replace(/url\("(\/design-files\/[^"]+)"\)/g, (_, address) => `url("${fileAt(address)}")`);

  return {
    shown, css: `${css}\n${withoutComments(withStates(STYLES))}`,
    async pictureAt(address) {
      if (Object.hasOwn(logos, address)) return logos[address];
      if (address.startsWith(DESIGN_FILES)) return fileAt(address);
      if (address.startsWith(OWN_PICTURES_PATH)) return dataUri(address, (await readOwnPicture(designFile, address.slice(OWN_PICTURES_PATH.length))).bytes);
      return dataUri(address, await readFile(new URL(`.${address}`, import.meta.url)));
    },
  };
}
