// The sample pages drawn: each by the core's draw(), as a page of a Konzilo site is, in the design given. What the core
// draws only on a site, since a site declares it, is given to it here: a form, a list's posts and the consent's texts.
import { CATALOGUES, inCatalogue } from '../../core/src/catalogues.js';
import { formHtml } from '../../core/src/astro/form-html.js';
import { formView } from '../../core/src/astro/forms.js';
import { consentMarkup } from '../../core/src/consent/markup.js';
import { draw } from '../../core/src/design/draw.js';
import { breadcrumbsHtml } from '../../core/src/design/render/render.js';
import { articleBody, articleOpening } from '../../core/src/design/render/parts.js';
import { pageContext } from '../../core/src/design/render/context.js';
import { textsOf } from '../../core/src/format/consent.js';
import settings from '../../core/src/format/settings-groups.json' with { type: 'json' };
import { ARTICLE, CONTROLS, PREVIEW, SHORT_PAGE, SPACE, SPECIMENS } from './content.js';
import { BREADCRUMBS, frameOf } from './frame.js';
import { PICTURE_SIZES, SAMPLE_LOGOS } from './pictures.js';
import { CONSENT, FORMS, SEARCH_PAGE, samplePosts, TYPES } from './posts.js';

export { SPECIMENS };

const LANGUAGE = 'en-GB';
const TITLE = 'Make the next step clear';

// The consent's texts, the core's own, as a site that has written none shows them.
const consentTexts = () => {
  const given = settings.consent.settings;
  return textsOf(Object.fromEntries(Object.entries(given).filter(([, one]) => one.default !== undefined).map(([name, one]) => [name, inCatalogue(one.default, 'en')])));
};
const categoryTexts = () => Object.fromEntries(CONSENT.registry.categories.map(({ id }) => [id, { name: inCatalogue(settings.consent.settings[`${id}Name`].default, 'en'), description: inCatalogue(settings.consent.settings[`${id}Description`].default, 'en') }]));

// What the core draws the body of a sample page with, besides the design.
function pageOf({ pictures }) {
  const picture = (place) => {
    if (Object.hasOwn(SAMPLE_LOGOS, place)) {
      const { src, width, height } = SAMPLE_LOGOS[place];
      return { src, width, height };
    }
    const [width, height] = PICTURE_SIZES[place.replace(/-\d$/, '')];
    return { src: pictures[place], width, height };
  };
  return {
    title: TITLE, breadcrumbs: BREADCRUMBS, search: SEARCH_PAGE, types: TYPES, language: LANGUAGE,
    picture, posts: samplePosts(picture),
    // The picture as it is, since nothing here makes versions of one.
    getImage: async ({ src }) => ({ src: src.src ?? src, srcSet: { attribute: '' }, attributes: { width: src.width, height: src.height } }),
    other: (name, { name: form, button }) => (name === 'form' ? formHtml(formView(form, { forms: FORMS, settings: {}, locale: 'en', languageTag: LANGUAGE, button })) : ''),
    warn: (message) => { throw new Error(`A sample page: ${message}`); },
  };
}

/**
 * The HTML of a sample body alone, as it stands in a page's main.
 * @param {object} shown `{ design, project, pictures, brandColors, logos, scripts }`: the design, whole; its sample
 *   content; the address of the picture at each place; the brand colours it has besides the primary; its logos'
 *   addresses; and those of the frame's scripts.
 * @param {string} body
 * @param {{ opening?: boolean }} [options] `opening` where the body opens the page, with its H1.
 */
export const drawBody = async ({ design, ...shown }, body, { opening = false } = {}) => (await draw(design, { body }, { ...pageOf(shown), titleBand: opening })).html;

/** The HTML of a sample page in its frame, as it stands in a page's body. */
export const drawPage = async (shown, body) => (await draw(shown.design, { body, frame: frameOf(shown.design, shown.project, shown) }, { ...pageOf(shown), titleBand: false, siteName: shown.project.name })).html;

export const drawPreview = (shown) => drawPage(shown, PREVIEW({ settings: shown.design.settings, brandColors: shown.brandColors }));
export const drawShortPage = (shown) => drawPage(shown, SHORT_PAGE);
export const drawSpace = (shown) => drawBody(shown, SPACE);
/** The components that stand among the tool's controls, with the words of the copy keys `t` gives. */
export const drawControls = (shown, t) => drawBody(shown, CONTROLS(t));

/** Each variant of a specimen of the components, `{ caption, html }`. */
export const drawSpecimen = (shown, id) => Promise.all(SPECIMENS[id]({ settings: shown.design.settings, brandColors: shown.brandColors }).map(async ({ caption, body, opening }) => ({ caption, html: await drawBody(shown, body, { opening }) })));

/** An article: its opening with its meta line, and its running text with the following menu. */
export async function drawArticle(shown) {
  const page = pageOf(shown);
  const { picture, posts, other, getImage, ...context } = page;
  const ctx = pageContext({ ...context, siteName: shown.project.name, design: shown.design });
  const { src, width, height } = picture('landscape-2');
  const opening = articleOpening(ctx, {
    data: { headline: 'Planning the first stage', standfirst: 'What to decide first, and who should be in the room.' }, eyebrow: 'Guides', picture: { src, width, height, alt: '' },
    metaLine: [{ text: 'By ', variable: null, url: null, datetime: null }, { text: 'Alex Morgan', variable: 'authors', url: '#alex-morgan', datetime: null }, { text: ' · ', variable: null, url: null, datetime: null }, { text: '14 October 2026', variable: 'date', url: null, datetime: '2026-10-14T09:00:00Z' }],
    topics: [{ name: 'Planning', url: '#planning' }],
  });
  return `${opening}${articleBody(await drawBody(shown, ARTICLE), ctx)}`;
}

/** The consent's banner and its dialog. */
export const drawConsent = () => consentMarkup({ ...CONSENT, texts: { ...consentTexts(), categories: categoryTexts() }, language: LANGUAGE, catalogues: CATALOGUES, host: null });

/** The breadcrumbs, whether or not the design shows them on its pages. */
export const drawBreadcrumbs = (shown) => {
  const { design, project } = shown;
  const ctx = pageContext({ design: { ...design, settings: { ...design.settings, breadcrumbs: { ...design.settings.breadcrumbs, show: true } } }, title: TITLE, breadcrumbs: BREADCRUMBS, siteName: project.name, language: LANGUAGE });
  return breadcrumbsHtml(ctx);
};
