// The frame round a sample page: a design's own menu, call to action and footer words where its sample content,
// `project`, has them, and the sample's otherwise, in the shapes the core's draw() takes a site's.
import { footerLines, socialRow } from '../../core/src/design/frame/footer-cells.js';
import { footerBrand } from '../../core/src/design/frame/design-props.js';
import { SEARCH_PAGE } from './posts.js';
import { addressOf, anchor, SAMPLE_CTA, SAMPLE_FOOTER, SAMPLE_MENU } from './words.js';

const HOME = '#home';
// How many of the sample menu's items stand in the bar.
const IN_THE_BAR = 3;

/** The menu shown: the design's own where it has one, every top item of which stands in the bar, as on a site. */
export function menuOf(project = {}) {
  if (!project.menu?.length) return SAMPLE_MENU;
  const entry = ({ label, description, items = [] }) => ({ title: label, url: anchor(label), ...(description && { description }), ...(items.length && { items: items.map(entry) }) });
  return project.menu.map(entry);
}

/** The call to action shown: the design's own words and address, each the sample's where it has none. */
export function ctaOf(project = {}) {
  const { label, href } = project.cta ?? {};
  if (!label && !href) return SAMPLE_CTA;
  const words = label || SAMPLE_CTA.label;
  return { label: words, href: href || anchor(words) };
}

const has = (value) => (Array.isArray(value) ? value.length > 0 : Boolean(value));
const linksOf = (labels, more = {}) => ({ links: labels.map((label) => ({ label, href: anchor(label), ...more })) });

function footerOf(design, project, site) {
  const own = (band, cell) => project.footer?.[band]?.[cell];
  const either = (band, cell) => (has(own(band, cell)) ? own(band, cell) : SAMPLE_FOOTER[band][cell]);
  return {
    upper: {
      a1: { content: footerBrand(design, site) },
      b1: { content: socialRow(either('upper', 'b1').map((title) => ({ title, url: addressOf(title) }))) },
      a2: { content: footerLines(either('upper', 'a2')) },
      b2: has(own('upper', 'b2')) ? linksOf(own('upper', 'b2')) : { links: menuOf(project).map(({ title, url }) => ({ label: title, href: url })) },
    },
    lower: {
      a1: { content: footerLines(either('lower', 'a1')) },
      b1: { content: footerLines(either('lower', 'b1')) },
      a2: linksOf(either('lower', 'a2')),
      b2: linksOf(either('lower', 'b2'), { consentOpen: true }),
    },
  };
}

/** The levels of the breadcrumbs on the sample page. */
export const BREADCRUMBS = Object.freeze([{ name: 'Home', href: HOME }, { name: 'Services', href: '#services' }, { name: 'Planning', href: '#planning' }, { name: 'A clear next step', href: '#next' }]);

/**
 * The frame, as draw() takes it.
 * @param {object} design The design, whole.
 * @param {object} project Its sample content.
 * @param {{ logos: { light?: string, dark?: string, placeholder?: boolean }, languages?: boolean, scripts?: object }} options
 */
export function frameOf(design, project, { logos, languages = false, scripts } = {}) {
  const site = { name: project.name || undefined, slogan: project.slogan || undefined, logo: logos?.light || logos?.dark ? logos : undefined };
  return {
    site,
    home: HOME,
    menu: menuOf(project),
    linkMenu: project.menu?.length ? undefined : (_, index) => index < IN_THE_BAR,
    languages: languages ? { links: [['English', 'en'], ['Svenska', 'sv'], ['Deutsch', 'de']].map(([name, language]) => ({ language, name, url: HOME, current: language === 'en' })) } : undefined,
    search: { action: SEARCH_PAGE, label: 'Search resources', word: 'Search', links: [{ label: 'Services', href: '#services' }, { label: 'Contact', href: '#contact' }] },
    cta: ctaOf(project),
    above: '<div class="sample-menu-row"><p data-konzilo-type="label">From the journal</p><p><a href="#guide">A practical guide to the first step</a></p></div>',
    below: '<p><a href="#contact">Contact the team</a></p>',
    footer: footerOf(design, project, { ...site, homeWord: 'Home' }),
    scripts,
  };
}
