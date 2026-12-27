// The preview's pages, drawn for the tool's windows: the design's own stylesheet, and the HTML of each page asked for.
// The core draws both. What a window already has is not sent again, and what has been drawn is kept, since most changes
// to a design change its values alone, and no page's HTML follows a value.
import { createHash } from 'node:crypto';
import { lightboxClient } from '../core/src/astro/lightbox.js';
import { designStyles } from '../core/src/design/draw.js';
import { designCss, wholeDesign } from '../core/src/design/index.js';
import { DEFAULT_DESIGN } from '../core/src/design/whole.js';
import { drawnDesign } from '../src/design-file/index.js';
import { CATALOGUE, cataloguePage } from '../src/samples/catalogue.js';
import { keptNames, shownOfKept } from '../src/generator/kept.js';
import { drawControls, drawPreview } from '../src/samples/draw.js';
import { shownOf } from '../src/samples/shown.js';

/** The pages a frame can hold: the sample page, and a page for each group of components. */
export const FRAME_PAGES = Object.freeze(['preview', ...Object.keys(CATALOGUE)]);
/** Where the files that a design's stylesheet names are served. */
export const DESIGN_FILES = '/design-files/';
/** What stands in a page where the design's own logo does. The window has the logo, and puts it there. */
export const LOGO_ADDRESSES = Object.freeze({ logo: 'design-logo:light', 'logo-dark': 'design-logo:dark' });
const SCRIPTS = Object.freeze({ footerFit: '/konzilo/footer-fit.js', scrollTimeline: '/konzilo/scroll-timeline-polyfill.js', scrollState: '/konzilo/scroll-state-polyfill.js' });

const whole = wholeDesign(DEFAULT_DESIGN);
/** The part of a site's stylesheet that is the same for every design, which comes after the design's own. */
export const STYLES = designStyles(whole).slice(designCss(whole).length + 1);
/** What opens a picture large, a site's own script for it, which reads the page it is run in. */
export const LIGHTBOX = `(${lightboxClient})();`;

// What the tool's window wears, where that is not the design's own stylesheet: the design as the settings alone give it,
// whose colours have passed the contrast check, so that what the design's file sets makes nothing in the window hard to
// read, and in the samples among the settings all that the design has. There each value stands anew, since one that
// refers to another takes that where it stands. The times stay the root's, which heeds a visitor who wants less motion.
function windowStyles(plain, { values, ...rest }) {
  const sampled = { ...rest, values: Object.fromEntries(Object.entries(values).filter(([name]) => !name.startsWith('--kz-duration-'))) };
  return `${designCss(plain, DESIGN_FILES)}${designCss(sampled, DESIGN_FILES).replace(/^( *):root\b/gm, '$1[data-sample]')}`;
}

const KEPT = 60;
const hashOf = (text) => createHash('sha256').update(text).digest('base64url').slice(0, 16);

/** @param {{ copy: Record<string, string> }} options The words of the captions. */
export function createDrawing({ copy }) {
  const kept = new Map();
  const t = (key) => {
    if (!Object.hasOwn(copy, key)) throw new Error(`No words for ${key}.`);
    return copy[key];
  };
  async function pageHtml(shown, page) {
    // All that a page's HTML follows. The design's values are not among it.
    const { design, ...rest } = shown;
    const key = hashOf(JSON.stringify([page, design.settings, rest]));
    const html = kept.get(key) ?? (page === 'preview' ? await drawPreview(shown) : await cataloguePage(shown, page, t));
    kept.delete(key);
    kept.set(key, html);
    if (kept.size > KEPT) kept.delete(kept.keys().next().value);
    return html;
  }
  return {
    /** The components that stand among the controls, which the window puts in their places. */
    controls: ({ inputs, project, kept }) => drawControls(shownOf({ inputs, project, kept }, { scripts: SCRIPTS }), t),
    /**
     * @param {object} asked `{ inputs, project, kept, logos, own, pages, has }`: the document, its images left out and
     *   named in `logos`; the addresses of its own photos; the pages wanted; and what the window has, as an answer's `has`.
     * @returns {Promise<{ css?: string, window?: string, html?: Record<string, string>, has?: object, refusal?: string }>}
     *   What differs from what the window has, or why Konzilo would not take the design in. `css` is the pages', and
     *   `window` the window's own, where it wears another.
     */
    async draw({ inputs, project, kept, logos = [], own = {}, pages, has = {} }) {
      // A design with one logo has it on either ground.
      const light = LOGO_ADDRESSES[logos.includes('logo') ? 'logo' : 'logo-dark'];
      const dark = LOGO_ADDRESSES[logos.includes('logo-dark') ? 'logo-dark' : 'logo'];
      let shown, window;
      try {
        shown = shownOf({ inputs, project, kept }, { own, folder: DESIGN_FILES, scripts: SCRIPTS, logos: logos.length ? { light, dark } : undefined });
        if (keptNames(shownOfKept(kept)).length) window = windowStyles(drawnDesign({ inputs, project }), shown.design);
      } catch (error) {
        return { refusal: error.message };
      }
      const css = designCss(shown.design, DESIGN_FILES);
      const answer = { html: {}, has: { css: hashOf(`${css}${window ?? ''}`), html: {} } };
      if (has.css !== answer.has.css) Object.assign(answer, { css, window });
      for (const page of pages.filter((one) => FRAME_PAGES.includes(one))) {
        const html = await pageHtml(shown, page);
        answer.has.html[page] = hashOf(html);
        if (has.html?.[page] !== answer.has.html[page]) answer.html[page] = html;
      }
      return answer;
    },
  };
}
