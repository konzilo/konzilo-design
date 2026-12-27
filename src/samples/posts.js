// The posts the sample pages' lists find, the form they place and the services they ask consent for, in the shapes the
// core hands each to what draws it.

const POSTS = [
  ['planning-the-first-stage', 'Planning the first stage', 'What to decide first, and who should be in the room.', 'guides', ['planning'], '2026-10-14'],
  ['a-review-that-helps', 'A review that helps', 'How to look back on a stage, so the next one goes better.', 'guides', ['review', 'planning'], '2026-09-02'],
  ['delivery-in-small-steps', 'Delivery in small steps', 'Why each step should end with something to see.', 'reports', ['delivery'], '2025-11-20'],
];
const TERMS = {
  category: [{ id: 'guides', name: 'Guides', count: 2 }, { id: 'reports', name: 'Reports', count: 1 }],
  topics: [{ id: 'planning', name: 'Planning', count: 2 }, { id: 'review', name: 'Review', count: 1 }, { id: 'delivery', name: 'Delivery', count: 1 }],
};
export const SEARCH_PAGE = '#search';
export const TYPES = Object.freeze({ articles: { name: 'article', label: 'Article', plural: 'Articles' } });

const PAGER = {
  label: 'Pages', previous: { url: '#page-1', label: 'Previous' }, next: { url: '#page-3', label: 'Next' },
  items: [1, 2, 3, null, 8].map((number) => (number ? { number, url: `#page-${number}`, label: `Page ${number}`, current: number === 2 } : { gap: true })),
};

/**
 * The posts of a list in a sample body, as draw()'s `posts` gives them.
 * @param {(place: string) => { src: string, width: number, height: number }} picture The picture at a place.
 */
export const samplePosts = (picture) => ({ number, pages }) => ({
  posts: POSTS.slice(0, Number(number)).map(([slug, title, excerpt, category, topics, date], index) => ({
    url: `#${slug}`,
    entry: {
      id: slug,
      collection: 'articles',
      data: {
        title, headline: title, excerpt, date: new Date(`${date}T09:00:00Z`), image: { src: picture(`landscape-${index + 1}`), alt: '' },
        category: [{ collection: 'categories', id: category }], topics: topics.map((id) => ({ collection: 'topics', id })),
      },
    },
  })),
  pager: String(pages) === 'true' ? PAGER : null,
  list: { type: TYPES.articles, total: POSTS.length, number: Number(number), terms: TERMS, search: SEARCH_PAGE },
});

/** The contact form, as a site description's read form gives it. */
export const FORMS = Object.freeze({
  contact: {
    label: 'Write to us',
    fields: [
      { name: 'name', kind: 'text', required: true, maxLength: 200, labelParts: ['Full name'], help: 'The name we should use.' },
      { name: 'email', kind: 'email', required: true, maxLength: 254, labelParts: ['Email address'] },
      { name: 'service', kind: 'select', labelParts: ['Service'], options: ['Planning', 'Delivery', 'Support'] },
      { name: 'reply', kind: 'radio', labelParts: ['Preferred reply'], options: ['Email', 'Phone'] },
      { name: 'message', kind: 'textarea', required: true, maxLength: 5000, labelParts: ['How can we help?'] },
      { name: 'updates', kind: 'checkbox', labelParts: ['Send me occasional updates'] },
    ],
  },
});

const none = { scripts: [], frames: [], connections: [], images: [], styles: [], fonts: [] };
/** The services a sample site asks consent for, as content/consent.json holds them. */
export const CONSENT = Object.freeze({
  registry: {
    revision: 'sample',
    departures: [],
    categories: [{ id: 'necessary', services: ['consent'] }, { id: 'marketing', services: ['vimeo'] }],
    services: [
      { id: 'consent', name: 'Consent', category: 'necessary', provider: null, purpose: 'Remembers your choice.', storage: [{ name: 'konzilo-consent', kind: 'localStorage', lifetime: 'P12M', party: 'first' }], hosts: none, transfers: [], necessity: 'Without it the question would come back on every page.' },
      { id: 'vimeo', name: 'Vimeo', category: 'marketing', provider: { name: 'Vimeo.com, Inc.', country: 'US', privacyPolicy: 'https://vimeo.com/privacy' }, purpose: 'Shows a video within a page.', storage: [{ name: 'vuid', kind: 'cookie', lifetime: 'P2Y', party: 'third', domain: 'vimeo.com' }], hosts: { ...none, frames: ['player.vimeo.com'] }, transfers: [{ country: 'US', safeguards: ['scc'] }], necessity: null },
    ],
  },
  legalPages: { privacyPolicy: { title: 'Privacy policy', href: '#privacy-policy' }, cookiePolicy: { title: 'Cookie policy', href: '#cookie-policy' } },
});
