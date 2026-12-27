// The words of the sample frame: its menu, its call to action and its footer. The tool's window shows them as what a design's
// own words take the place of, so this file asks for nothing that only a server has.

// Where a sample's link leads: nowhere but a fragment named for its words.
export const anchor = (label) => `#${label.trim().toLowerCase().replace(/\s+/g, '-')}`;

// A site's menu at a typical size. The bar shows the first three, and the menu button all of them.
const page = (title, description) => ({ title, url: anchor(title), ...(description && { description }) });
export const SAMPLE_MENU = [
  { ...page('Products'), items: [page('Compact series', 'For where space is short'), page('Modular series', 'Built to grow with the need'), page('Accessories', 'What completes the set'), page('Spare parts', 'Kept in stock and sent at once')] },
  { ...page('Services'), items: [page('Planning', 'A practical route forward'), page('Delivery', 'Keep responsibilities and dates clear'), page('Review', 'Check the work against the agreed plan'), page('Support', 'Help when you need it')] },
  { ...page('Markets'), items: [page('Healthcare', 'Where reliability comes first'), page('Education', 'For schools and universities'), page('Transport', 'From depots to the open road'), page('Public sector', 'Under public procurement rules')] },
  { ...page('Technology'), items: [page('Design'), page('Benefits'), page('Specifications'), page('Patents')] },
  page('Knowledge'),
  { ...page('About'), items: [page('About us'), page('Career'), page('History'), page('Board of directors'), page('Management team'), page('Contact us')] },
];

// The networks a footer's icons can name, each with what else a person may call it and the addresses that are its, the
// first of which the sample's link leads to: Konzilo finds a link's icon by its address.
export const SOCIAL_NETWORKS = Object.freeze([
  { name: 'LinkedIn', hosts: ['linkedin.com'] },
  { name: 'Facebook', hosts: ['facebook.com', 'fb.com'] },
  { name: 'Instagram', hosts: ['instagram.com'] },
  { name: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
  { name: 'X', also: ['Twitter'], hosts: ['x.com', 'twitter.com'] },
  { name: 'Spotify', hosts: ['open.spotify.com', 'spotify.com'] },
  { name: 'Email', also: ['E-mail', 'Mail', 'E-post'], address: 'mailto:hello@example.invalid' },
  { name: 'RSS', also: ['Feed'], address: '/feed/' },
]);
/** Where a sample's link to a network leads. */
export const addressOf = (name) => {
  const network = SOCIAL_NETWORKS.find((known) => known.name === name);
  return network ? network.address ?? `https://www.${network.hosts[0]}/`.replace('www.open.', 'open.') : anchor(name);
};

// The sample footer's words, cell by cell, in the shape a design's own take in `project.footer`. The upper band's A1 is
// the brand, as the header shows it, and its B2 the top level of the menu shown, so neither is here. Each text cell holds
// a link, so that the tool shows how one is written.
export const SAMPLE_FOOTER = Object.freeze({
  upper: {
    b1: ['LinkedIn', 'Facebook', 'YouTube', 'Spotify', 'Email', 'RSS'],
    a2: 'Clear information and [practical next steps](/services/), for anyone planning what comes next.',
  },
  lower: {
    a1: '12 Example Street, 123 45 Sampleton\n[+44 20 7946 0000](tel:+442079460000)',
    b1: 'Registration no. 000000-0000. Registered office: Sampleton. [Company details](/about/)',
    a2: ['Cookie policy', 'Privacy policy'],
    b2: ['Change privacy settings', 'Revoke consents'],
  },
});
export const SAMPLE_CTA = Object.freeze({ label: 'Contact', href: '#contact' });

