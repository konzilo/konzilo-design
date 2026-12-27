// The components as pages that show them: each page's specimens, each specimen's variants, and their markup, which the
// tool's preview, the presentation and the gallery all show. The components are the core's; what stands round them, a
// specimen's name and a variant's caption, is this file's, with the look of catalogue.css.
import { drawArticle, drawBreadcrumbs, drawConsent, drawSpecimen } from './draw.js';
import { CATALOGUE } from './groups.js';

export { CATALOGUE };

const STATES = ['default', 'hover', 'focus', 'active'];
const PSEUDO = { hover: 'hover', 'focus-visible': 'focus', active: 'active' };
/**
 * The core's stylesheet for a page that shows a button's states side by side: what the core writes for the pointer over a
 * component, the keyboard on it or a press, it also has where the component has the class of that state.
 */
export const withStates = (css) => css.replace(/(?<!\bhover):(hover|focus-visible|active)(?![-\w(])/g, (pseudo, state) => `:is(${pseudo}, .is-${PSEUDO[state]})`);

// What a page's script does to the consent's markup and an embed's, done here, since a specimen runs no script of a
// site's: the banner and the dialog stand open, and the embed asks for its consent.
const consentShown = () => drawConsent()
  .replace(/(<section class="kz-consent-banner"[^>]*?) hidden>/, '$1>')
  .replace('<dialog class="kz-consent-dialog"', '<dialog open class="kz-consent-dialog"')
  .replace(/<template[\s\S]*?<\/template>/g, '');
function embedShown(html) {
  const [, asks] = /<template data-konzilo-consent-placeholder="vimeo">([\s\S]*?)<\/template>/.exec(drawConsent());
  return html.replace(/<p class="kz-embed-no-script">[\s\S]*?<\/p>/, asks).replace(/<template>[\s\S]*?<\/template>/, '');
}

async function variantsOf(shown, id) {
  if (id === 'article') return [{ html: await drawArticle(shown) }];
  if (id === 'breadcrumbs') return [{ html: `<div class="catalogue-rail">${drawBreadcrumbs(shown)}</div>` }];
  if (id === 'consent') return [{ html: `<div class="catalogue-rail">${consentShown()}</div>` }];
  if (id === 'button-states') {
    const [onPage, , onBrand] = await drawSpecimen(shown, 'actions');
    return [onPage, onBrand].flatMap(({ caption, html }) => STATES.map((state) => ({
      caption: [caption, `state.${state}`],
      html: state === 'default' ? html : html.replaceAll('class="kz-action"', `class="is-${state} kz-action"`),
    })));
  }
  const variants = await drawSpecimen(shown, id);
  return id === 'embed' ? variants.map(({ html, ...variant }) => ({ ...variant, html: embedShown(html) })) : variants;
}

// Each variant is drawn as a page of its own, so two of them on one page would share the ids that the core gives.
function apart(html, suffix) {
  const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id));
  return html.replace(/ (id|for|name|href|aria-labelledby|aria-describedby|aria-controls|commandfor|popovertarget)="([^"]+)"/g, (all, name, value) => {
    const named = value.split(' ').map((one) => (name === 'href' ? (one.startsWith('#') && ids.has(one.slice(1)) ? one + suffix : one) : ids.has(one) ? one + suffix : one));
    return ` ${name}="${named.join(' ')}"`;
  });
}

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/**
 * A specimen: each of its variants under its caption.
 * @param {object} shown As drawBody() takes it.
 * @param {string} id
 * @param {(key: string) => string} t The words of a copy key.
 */
export async function specimenHtml(shown, id, t) {
  const variants = await variantsOf(shown, id);
  return variants.map(({ caption, html }, index) => `<div class="catalogue-variant">${
    caption ? `<p class="catalogue-caption">${escape([caption].flat().map(t).join(' · '))}</p>` : ''
  }${apart(html, `-${id}-${index + 1}`)}</div>`).join('');
}

/** Each specimen of a page of the components, under its name. */
export const specimensOf = async (shown, page, t) => (await Promise.all(CATALOGUE[page].map(async (id) => `<section class="catalogue-specimen" data-specimen="${id}"><h2 class="catalogue-name">${escape(t(`specimen.${id}`))}</h2>${await specimenHtml(shown, id, t)}</section>`))).join('');

/** A page of the components. */
export const cataloguePage = async (shown, page, t) => `<main class="catalogue">${await specimensOf(shown, page, t)}</main>`;
