// The sample pages' content, as a post of a Konzilo site holds it: Markdown with Konzilo's components, which the core
// draws (draw.js). A picture's address is its place in pictures.js. Sample content is in English whatever language a
// presentation is in; the caption of a variant is a copy key.

const PARAGRAPH = 'Good decisions begin with clear information. We explain the options, agree on a practical plan and keep you informed as the work moves forward.';
const block = (...parts) => parts.flat(Infinity).filter(Boolean).join('\n\n');
const fence = (name, attributes, colons, ...parts) => block(`${':'.repeat(colons)}${name}${attributes ? `{${attributes}}` : ''}`, parts, ':'.repeat(colons));
const section = (attributes, ...parts) => fence('section', attributes, 5, ...parts);
const component = (name, attributes, ...parts) => fence(name, attributes, 3, ...parts);
const picture = (place, alt = '', caption = '') => `![${alt}](${place})${caption ? `\\\n${caption}` : ''}`;
const actions = (first, ...rest) => component('list', 'type="actions"', [`- **${first}**`, ...rest.map((one) => `- ${one}`)].join('\n'));
const values = (pairs) => pairs.map(([name, value]) => `- ${name}\n  - ${value}`).join('\n');
const list = (presentation, number, options = '') => `::post-list{type="article" number="${number}" presentation="${presentation}"${options}}`;
const items = (all) => all.map(([heading, text]) => block(`### ${heading}`, text));

const TABLE_ROWS = [['Planning', 'Initial review', '12'], ['Implementation', 'Agreed milestones', '48'], ['Support', 'Monthly review', '8']];
const SIMPLE_TABLE = ['| Service | Delivery | Hours |', '|---|---|---:|', ...TABLE_ROWS.map((row) => `| ${row.join(' | ')} |`)].join('\n');
const FULL_TABLE = ['<figure>', '<table>', '<caption>A clear delivery plan</caption>', '<thead>', '<tr><th>Service</th><th>Delivery</th><th style="text-align: right">Hours</th></tr>', '</thead>', '<tbody>',
  ...TABLE_ROWS.map(([one, two, hours]) => `<tr><td>${one}</td><td>${two}</td><td style="text-align: right">${hours}</td></tr>`), '</tbody>', '<tfoot>', '<tr><td colspan="2">Total hours</td><td style="text-align: right">68</td></tr>', '</tfoot>', '</table>',
  '<figcaption>Source: the team’s own estimates, from last year’s deliveries</figcaption>', '</figure>'].join('\n');

const QUESTIONS = [
  ['How do we begin?', 'Send a short description of what you need, and we agree on a first step.'],
  ['What happens after the review?', 'You receive a clear plan with responsibilities and dates.'],
  ['Can the plan change later?', 'Yes. We review it together at each milestone, and adjust what no longer fits.'],
];

const hero = ({ settings }) => fence('hero', '', 4,
  '::breadcrumbs',
  '::eyebrow[A clear direction]',
  'Practical support, useful information and a straightforward way to get started.',
  actions('[Get started](#get-started)', '[Explore services](#explore-services)'),
  '::small[The first meeting is free, and you may stop whenever you like.]',
  settings.hero.picture === 'none' ? '' : picture(settings.hero.picture === 'behind' ? 'hero' : 'landscape-1'));

const CALLOUTS = [
  ['info', 'Before you begin', 'Keep your details ready.'],
  ['success', 'Request confirmed', 'We will be in touch.'],
  ['warning', 'Check the date', 'Allow time for review.'],
  ['error', 'Address missing', 'Add a complete email.'],
];
const callouts = (style) => CALLOUTS.map(([status, title, text]) => component('callout', [status === 'info' ? '' : `status="${status}"`, style === 'filled' ? '' : `style="${style}"`].filter(Boolean).join(' '), `## ${title}`, text));

const BUTTONS = actions('[Continue](#continue)', '[Another way](#another-way)');

/** A design's tints, for the brand colours it has. */
export const rankedSurfaces = (kind, brandColors) => ['', '-secondary', '-tertiary'].filter((rank) => rank === '' || brandColors.includes(rank.slice(1))).map((rank) => `${kind}${rank}`);

/**
 * Each specimen of the components, by its id: the variants it shows, `{ caption, body, title }`, the caption a copy key or
 * none, the body a post's Markdown, and `title` true where the body opens the page. Each takes the design, whole, with
 * the brand colours it has.
 */
export const SPECIMENS = {
  hero: (shown) => [{ body: hero(shown), opening: true }],
  section: () => [
    { caption: 'section.picture', body: section('surface="tint"', picture('landscape-2', '', 'The team at work on a plan.'), '::eyebrow[Services]', '## Everything in one place', 'Planning, delivery and support, from one team that knows your work.', actions('[See what we do](#services)'), 'Each service starts with a short talk about what you need.',
      component('cards', '', items([['Planning', 'A route forward, agreed together.'], ['Delivery', 'Small steps, each one something to see.'], ['Support', 'Help when you need it.']]))) },
    { caption: 'section.pictures', body: block([['landscape-1', 'A plan you can follow', 'Responsibilities and dates, written down and shared.'], ['landscape-3', 'Support for the next stage', 'Help when you need it, from people who know your work.'], ['landscape-4', 'A review that helps', 'A look back on each stage, so that the next one goes better.']].map(([place, heading, text]) => section('', picture(place), `## ${heading}`, text, PARAGRAPH))) },
    { caption: 'section.accordion', body: section('', '## Questions before we start', 'The answers most people ask for first.', actions('[Ask your own](#contact)'), component('accordion', '', items(QUESTIONS))) },
    { caption: 'section.columns', body: section('body="columns"', '## A plan that held', list('cards', 1), '> We knew what would happen each week, and it did.\n>\n> — A. Client, operations manager') },
    { caption: 'section.centre', body: section('surface="brand" align="center"', '## Ready for the next step?', 'Tell us what you need, and we will suggest where to begin.', actions('[Get started](#get-started)', '[Compare the services](#services)')) },
    { caption: 'section.cta', body: section('surface="accent" type="cta"', '::eyebrow[No cost]', '## Book a first meeting', 'An hour together, to find what matters most.', actions('[Book a meeting](#contact)', '[See the services](#services)')) },
  ],
  surfaces: ({ brandColors }) => ['page', 'raised', 'inverse', ...['tint', 'brand', 'accent'].flatMap((kind) => rankedSurfaces(kind, brandColors))].map((surface) => ({
    caption: `surface.${surface}`,
    body: section(surface === 'page' ? '' : `surface="${surface}"`, '::eyebrow[A section]', '## A colour marks a section', 'Its text stays on the same line as the header and footer, with [links](#links) and buttons in colours that hold on it.', BUTTONS),
  })),
  figures: () => [{ body: section('surface="raised"', '## In numbers', component('list', 'type="figures"', '- **120** projects delivered\n- **15** years in the trade\n  - Since the first office in 2011.\n- **98 %** of plans delivered on time')) }],
  logos: () => [{ body: section('', component('list', 'type="logos"', 'Trusted by', ['Northwind', 'Bluebell', 'Ridge', 'Halden Press'].map((name) => `- ![${name}](logo-${name.split(' ')[0].toLowerCase()})`).join('\n'))) }],
  text: () => [{ body: block('## Information you can act on', PARAGRAPH, '### A straightforward approach', '- Understand the goal and review the options.\n- Agree on a plan with clear responsibilities.\n- Keep the next step visible.', 'Read [the practical guide](#guide) or **contact the team** for support. Plans, drawings and files such as `delivery-plan.pdf` stay easy to tell apart.', '```\nplan → review → delivery\n```') }],
  'text-roles': () => [{ body: section('', '::breadcrumbs', '::eyebrow[A guide]', '## Planning the first stage', 'Good decisions begin with clear information. We explain the options and agree on a practical plan.', '::small[The guide was last reviewed in the spring, and is reviewed each year.]') }],
  toc: () => [{ body: section('', component('toc', '', 'In this guide', items([['Plan the work', 'What needs doing, who does it, and when it is done.'], ['Review the options', 'Each way forward, with what it costs and what it gives.'], ['Agree on delivery', 'The dates and the people, written down and shared.']]))) }],
  accordion: () => [{ body: section('', component('accordion', 'first="open" expand="one"', items(QUESTIONS))) }],
  quote: () => [{ body: section('surface="tint"', '> The most useful plan makes the next step clear.\n>\n> — Service team, on our approach') }],
  callout: () => [
    { caption: 'callout.filled', body: section('', callouts('filled')) },
    { caption: 'callout.outlined', body: section('', callouts('outlined')) },
  ],
  aside: () => [{ body: section('', 'A first meeting goes further with a little thought beforehand.', component('aside', '', '::eyebrow[In short]', '### Before the first meeting', '- Write down what you need.\n- Name the people who decide.\n- Note the dates that cannot move.')) }],
  table: () => [
    { caption: 'table.plain', body: section('', SIMPLE_TABLE) },
    { caption: 'table.full', body: section('surface="brand"', FULL_TABLE) },
  ],
  lists: () => [
    { caption: 'list.markers', body: section('', component('list', 'markers="1./a)"', '1. Plan the work\n   1. Name what needs doing\n   2. Agree on who does it\n2. Deliver in small steps\n3. Review the result')) },
    { caption: 'list.description', body: section('', component('list', 'type="description"', 'Words we use', values([['Milestone', 'A point in the plan where the work is reviewed together.'], ['Handover', 'The day the work becomes yours to keep running.']]))) },
    { caption: 'list.values', body: section('', component('list', 'type="values"', values([['Opening hours', '8–17 on weekdays'], ['Write to us', '[hello@example.invalid](mailto:hello@example.invalid)'], ['Call us', '[+44 20 7946 0000](tel:+442079460000)']]))) },
  ],
  tabs: () => [{ body: section('', component('tabs', '', 'Ways to work with us', items([
    ['A project', block('We plan the work with you, carry it out and hand it over, with a fixed price agreed before we start.', '::::placeholder')],
    ['An agreement', 'We take care of the work as it comes, month by month, and you pay for the time it takes.'],
    ['A workshop', 'One day together, to find what matters most, and a short plan to take it on.'],
  ]))).replace('::::placeholder', '- Start within two weeks\n- Six to ten weeks') }],
  choice: () => [{ body: section('', component('choice', '', 'Do you have a plan already?', '### Yes', '#### Then let us review it', 'We go through it with you, and suggest what to change.', '### No', 'Start with a workshop: [see what it holds](#workshop).')) }],
  actions: () => [
    { caption: 'surface.page', body: section('', BUTTONS) },
    { caption: 'surface.tint', body: section('surface="tint"', BUTTONS) },
    { caption: 'surface.brand', body: section('surface="brand"', BUTTONS) },
    { caption: 'surface.inverse', body: section('surface="inverse"', BUTTONS) },
    { caption: 'actions.services', body: section('', component('list', 'type="actions"', '- **[Get started](#get-started)**\n- [Read the guide](#guide)\n- [LinkedIn](https://www.linkedin.com/company/example)')) },
  ],
  cards: () => [
    { caption: 'cards.pictures', body: section('', component('cards', '', [['landscape-1', 'A practical starting point', '#start', 'Guide', 'Clear advice to help you make a confident decision.'], ['landscape-2', 'A plan you can follow', '#plan', 'Guide', 'Responsibilities and dates, written down and shared.'], ['landscape-3', 'Support for the next stage', '#support', 'Service', 'Help when you need it, from people who know your work.']].map(([place, heading, href, eyebrow, text]) => block(`### [${heading}](${href})`, picture(place), `::eyebrow[${eyebrow}]`, text)))) },
    { caption: 'cards.behind', body: section('', component('cards', 'picture="behind"', [['landscape-2', 'Planning', 'A route forward, agreed together.'], ['landscape-3', 'Delivery', 'Small steps, each one something to see.'], ['landscape-4', 'Review', 'The result checked against the plan.']].map(([place, heading, text]) => block(`### ${heading}`, picture(place), text)))) },
    { caption: 'cards.people', body: section('', component('cards', 'type="people"', [['person-1', 'Alex Morgan', 'Team lead', ['alex@example.invalid', '+44 20 7946 0148']], ['person-2', 'Sam Taylor', 'Project adviser', ['sam@example.invalid']], ['person-3', 'Jo Lee', 'Support specialist', ['+44 20 7946 0149']]].map(([place, name, role, contacts]) => block(picture(place, name), `### ${name}`, role, contacts.map((one) => `[${one}](${one.includes('@') ? `mailto:${one}` : `tel:${one.replaceAll(' ', '')}`})`))))) },
    { caption: 'cards.navigation', body: section('', component('cards', 'type="navigation"', 'Where next', [['Services', 'What we do, and how we work.'], ['Guides', 'Practical advice for each stage.'], ['Contact', 'People to talk to, and how to reach them.']].map(([heading, text]) => block(`### [${heading}](#${heading.toLowerCase()})`, text)))) },
    { caption: 'cards.steps', body: section('', component('cards', 'markers="1."', items([['We talk', 'About what you need, over a short call.'], ['We plan', 'A plan you can change before much is spent.'], ['We deliver', 'In small steps, each one something to see.']]))) },
    { caption: 'cards.reasons', body: section('', component('cards', 'markers="✓"', items([['A fixed price', 'Agreed before we start, and kept.'], ['One team', 'The same people from the first call to the handover.'], ['Clear dates', 'Written down, shared and followed.']]))) },
  ],
  picture: () => [
    { caption: 'picture.caption', body: section('', PARAGRAPH, picture('panorama', '', 'A picture and its caption stay together.')) },
    { caption: 'picture.gallery', body: section('', [picture('landscape-1'), picture('landscape-2'), `${picture('landscape-3')}\\\nAn hour in the workshop`].join('\n')) },
  ],
  embed: () => [{ body: section('', 'https://vimeo.com/76979871') }],
  'post-lists': () => [
    { caption: 'post-list.cards', body: section('', list('cards', 3)) },
    { caption: 'post-list.featured', body: section('', list('featured', 3)) },
    { caption: 'post-list.filtered', body: section('', list('filtered', 3, ' filters="category topics search"')) },
    { caption: 'post-list.rows', body: section('', list('rows', 3, ' pictures="true"')) },
  ],
  pager: () => [{ body: section('', list('rows', 2, ' pages="true"')) }],
  form: () => [
    { caption: 'surface.page', body: section('', '## Write to us', '::form{name="contact"}') },
    { caption: 'surface.brand', body: section('surface="brand"', '## Write to us', '::form{name="contact"}') },
  ],
};

/** An article's body, for its opening, its following menu and its running text. */
export const ARTICLE = block(PARAGRAPH, '## Plan the work', PARAGRAPH, '- Understand the goal.\n- Agree on responsibilities.\n- Review the next step.', '## Review the options', PARAGRAPH, component('sidenote', '', '### Good to know', 'A short conversation is often the quickest way to a plan.'), '> The most useful plan makes the next step clear.\n>\n> — Service team', '## Agree on delivery', PARAGRAPH);

/** The preview's page: what the choices of a design change, each where a site has it. Its sections have anchors. */
export const PREVIEW = (shown) => block(
  hero(shown),
  // Two bands on the page, and two on tint below, show how bands on one background meet: one band's space between them,
  // or each its own round the design's hairline.
  section('anchor="bands"', '## Clear next steps', 'Practical help when you need it.', 'Plans, drawings and files such as `delivery-plan.pdf` stay easy to tell apart.'),
  section('', '## What happens first', 'A short call to hear what you need, then a written outline of the plan within a week.'),
  ...rankedSurfaces('tint', shown.brandColors).slice(1).map((surface, index) => section(`surface="${surface}"${index ? '' : ' anchor="surfaces"'}`, '## A colour of its own', 'Each brand colour has a tint, a band and an accent, with text in colours that hold on it.')),
  section('surface="tint" anchor="services"', '::eyebrow[Services]', '## Practical support at every stage', 'From the first question to a clear delivery plan.', component('cards', '', [['A practical starting point', '#start'], ['A plan you can follow', '#plan'], ['Support for the next stage', '#support']].map(([heading, href]) => block(`### [${heading}](${href})`, 'Clear advice to help you make a confident decision.')))),
  section('surface="tint"', '## Every plan is reviewed together', 'Before any work starts, we go through the plan with you and change what does not fit.'),
  section('', '## Information you can use', PARAGRAPH, actions('[Get started](#get-started)', '[Read the guide](#guide)')),
  section('surface="brand"', '## A delivery plan', SIMPLE_TABLE),
  section('', component('callout', '', '## A useful starting point', 'Send a short description of what you need.')),
  section('surface="raised"', '## Write to us', '::form{name="contact"}'),
);

/** One of each component that stands among the tool's controls: a card, a button and a form's fields. */
export const CONTROLS = (t) => section('', component('cards', '', block(`### [${t('shape.card')}](#card)`, t('shape.card.text'))), actions(`[${t('shape.button')}](#button)`), '::form{name="contact"}');

/** The space page's: a section of cards over a band in the brand's colour. */
export const SPACE = block(
  section('', '::eyebrow[A clear direction]', '## Practical support at every stage', 'From the first question to a clear delivery plan.', component('cards', '', [['A practical starting point', '#start'], ['A plan you can follow', '#plan'], ['Support for the next stage', '#support']].map(([heading, href]) => block(`### [${heading}](${href})`, 'Clear advice to help you make a confident decision.')))),
  section('surface="brand" type="cta"', '## Agree on the next step', 'Describe what you need, and we help you make a plan.', actions('[Get started](#get-started)')),
);

/** A short page, whose text shows the header's and the footer's place over and under it. */
export const SHORT_PAGE = block('## Make the next step clear', PARAGRAPH, PARAGRAPH, PARAGRAPH);
