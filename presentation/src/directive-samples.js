// The directives and the post lists' presentations as a Konzilo site hands them to the components it registers
// (DESIGN_DIRECTIVES and DESIGN_PRESENTATIONS of src/konzilo/directives.js), for the component pages to draw in the
// design's own colours and type (issue #14). Nothing here imports the Konzilo core: each sample is a body as the core
// renders it before its Body draws the directives, each directive a `div` with its name in `data-directive` and its
// attributes in `data-*`, which `specimens/Block.astro` hands the directive's component as the core does: its
// attributes typed with their defaults, its body as a tree, and each block of it through its slot. A post list is
// handed what the core hands a presentation, from `postList()`. The page's context is `PAGE`, given once a document.
//
// Sample content is not translated (presentation/README.md); each variant's caption is a copy key.
import components from '../../src/directives/components.json' with { type: 'json' };
import { logoSamples } from './samples.js';

// What a page's template gives the directives once, besides the design (context.js, pageContext()): the post's title,
// which an opening draws as the page's H1, the trail's levels, the site's search page and its post type.
export const PAGE = Object.freeze({
  title: 'Make the next step clear',
  breadcrumbs: [{ name: 'Home', href: '#home' }, { name: 'Services', href: '#services' }, { name: 'Planning', href: '#planning' }],
  search: '#search',
  types: { articles: { name: 'article', label: 'Article', plural: 'Articles' } },
});

const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const figure = (src, caption) => `<figure><img src="${escape(src)}" alt="">${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;
// A run of blocks as a page's body holds them where no hero or section is written around them: in a section of its own
// (directives.md, The body of a page).
const section = (body, attributes = '') => `<div data-directive="section"${attributes}>${body}</div>`;
const actions = (first, ...rest) => `<div data-directive="list" data-type="actions"><ul><li><strong><a href="${first[1]}">${first[0]}</a></strong></li>${rest.map(([label, href]) => `<li><a href="${href}">${label}</a></li>`).join('')}</ul></div>`;
const values = (pairs) => `<ul>${pairs.map(([name, value]) => `<li>${name}<ul><li>${value}</li></ul></li>`).join('')}</ul>`;
const listOf = (presentation, number, options = '') => `<div data-directive="post-list" data-type="article" data-number="${number}" data-presentation="${presentation}"${options}></div>`;

/**
 * Each specimen of the directives, by its id: its variants, each shown at once, `{ caption, body }`, the caption a copy
 * key or none, and the body as the core renders it. Each takes the sample pictures, `images` as specimens/context.js
 * gives them, so that a design's own photos take their places, and the design's resolved values.
 */
export const DIRECTIVE_SPECIMENS = {
  // The opening as a page writes it, with the design's own settings: the trail, an eyebrow, the post's title as its
  // heading, a standfirst, its actions, small print and its picture, the one the Hero's specimen has where the design
  // has one (frame.js, heroProps()), so that the design tool's preview sets both alike (hero-live.js).
  'directive-hero': ({ hero, landscapes }, { hero: settings }) => [{
    body: `<div data-directive="hero"><div data-directive="breadcrumbs"></div><div data-directive="eyebrow">A clear direction</div><p>Practical support, useful information and a straightforward way to get started.</p>${actions(['Get started', '#get-started'], ['Explore services', '#explore-services'])}<div data-directive="small">The first meeting is free, and you may stop whenever you like.</div>${settings.picture === 'none' ? '' : figure(settings.picture === 'behind' ? hero : landscapes[0])}</div>`,
  }],
  // A section in the layouts its content gives it, by the section layout rules, and by its attributes.
  'directive-section': ({ landscapes }) => [
    {
      caption: 'directive.section.picture',
      body: section(`${figure(landscapes[1], 'The team at work on a plan.')}<div data-directive="eyebrow">Services</div><h2 id="everything-in-one-place">Everything in one place</h2><p>Planning, delivery and support, from one team that knows your work.</p>${actions(['See what we do', '#services'])}<p>Each service starts with a short talk about what you need.</p><div data-directive="cards"><h3 id="planning">Planning</h3><p>A route forward, agreed together.</p><h3 id="delivery">Delivery</h3><p>Small steps, each one something to see.</p><h3 id="support">Support</h3><p>Help when you need it.</p></div>`, ' data-surface="tint"'),
    },
    {
      caption: 'directive.section.accordion',
      body: section(`<h2 id="questions-before-we-start">Questions before we start</h2><p>The answers most people ask for first.</p>${actions(['Ask your own', '#contact'])}<div data-directive="accordion"><h3 id="how-do-we-start">How do we start?</h3><p>Send a short description of what you need, and we agree on a first step.</p><h3 id="what-does-it-cost">What does it cost?</h3><p>A fixed price for a project, agreed before we start.</p><h3 id="can-it-change-later">Can it change later?</h3><p>Yes. We review the plan together at each milestone.</p></div>`),
    },
    {
      caption: 'directive.section.columns',
      body: section(`<h2 id="a-plan-that-held">A plan that held</h2>${listOf('cards', 1)}<blockquote><p>We knew what would happen each week, and it did.</p><p><cite>A. Client, operations manager</cite></p></blockquote>`, ' data-body="columns"'),
    },
    {
      caption: 'directive.section.centre',
      body: section(`<h2 id="ready-for-the-next-step">Ready for the next step?</h2><p>Tell us what you need, and we will suggest where to begin.</p>${actions(['Get started', '#get-started'], ['Compare the services', '#services'])}`, ' data-surface="brand" data-align="center"'),
    },
    {
      caption: 'directive.section.cta',
      body: section(`<div data-directive="eyebrow">No cost</div><h2 id="book-a-first-meeting">Book a first meeting</h2><p>An hour together, to find what matters most.</p>${actions(['Book a meeting', '#contact'], ['See the services', '#services'])}`, ' data-surface="accent" data-type="cta"'),
    },
    // Its heading at another level than a section's own: the band draws it alike at every level.
    {
      caption: 'directive.section.cta-level',
      body: section(`<h4 id="rather-write-to-us">Rather write to us?</h4><p>Tell us what you need, and we answer within two working days.</p>${actions(['Write to us', '#contact'])}`, ' data-surface="tint" data-type="cta"'),
    },
  ],
  // The text with a role: the trail, an eyebrow over a heading, and small print.
  'directive-text-roles': () => [{
    body: section('<div data-directive="breadcrumbs"></div><div data-directive="eyebrow">A guide</div><h2 id="planning-the-first-stage">Planning the first stage</h2><p>Good decisions begin with clear information. We explain the options and agree on a practical plan.</p><div data-directive="small">The guide was last reviewed in the spring, and is reviewed each year.</div>'),
  }],
  'directive-toc': () => [{
    body: section('<div data-directive="toc"><p>In this guide</p><h3 id="plan-the-work">Plan the work</h3><p>What needs doing, who does it, and when it is done.</p><h3 id="review-the-options">Review the options</h3><p>Each way forward, with what it costs and what it gives.</p><h3 id="agree-on-delivery">Agree on delivery</h3><p>The dates and the people, written down and shared.</p></div>'),
  }],
  // Questions, the first open and one open at a time.
  'directive-accordion': () => [{
    body: section('<div data-directive="accordion" data-first="open" data-expand="one"><h3 id="how-do-we-begin">How do we begin?</h3><p>Send a short description of what you need, and we agree on a first step.</p><h3 id="what-happens-after-the-review">What happens after the review?</h3><p>You receive a clear plan with responsibilities and dates.</p><h3 id="can-the-plan-change-later">Can the plan change later?</h3><p>Yes. We review it together at each milestone, and adjust what no longer fits.</p></div>'),
  }],
  'directive-aside': () => [{
    body: section('<p>A first meeting goes further with a little thought beforehand.</p><div data-directive="aside"><div data-directive="eyebrow">In short</div><h3 id="before-the-first-meeting">Before the first meeting</h3><ul><li>Write down what you need.</li><li>Name the people who decide.</li><li>Note the dates that cannot move.</li></ul></div>'),
  }],
  // The list once for each of its types, and once with the design's markers in two levels.
  'directive-lists': () => [
    { caption: 'directive.list.markers', body: section('<div data-directive="list" data-markers="1./a)"><ol><li>Plan the work<ol><li>Name what needs doing</li><li>Agree on who does it</li></ol></li><li>Deliver in small steps</li><li>Review the result</li></ol></div>') },
    { caption: 'directive.list.description', body: section(`<div data-directive="list" data-type="description"><p>Words we use</p>${values([['Milestone', 'A point in the plan where the work is reviewed together.'], ['Handover', 'The day the work becomes yours to keep running.']])}</div>`) },
    { caption: 'directive.list.values', body: section(`<div data-directive="list" data-type="values">${values([['Opening hours', '8–17 on weekdays'], ['Write to us', '<a href="mailto:hello@example.invalid">hello@example.invalid</a>'], ['Call us', '<a href="tel:+442079460000">+44 20 7946 0000</a>']])}</div>`) },
    { caption: 'directive.list.logos', body: section(`<div data-directive="list" data-type="logos"><p>Trusted by</p><ul>${logoSamples.map(({ name, src }, index) => {
      const logo = `<img src="${escape(src)}" alt="${escape(name)}">`;
      return `<li>${index === 1 ? `<a href="#logos">${logo}</a>` : logo}</li>`;
    }).join('')}</ul></div>`) },
    { caption: 'directive.list.actions', body: section('<div data-directive="list" data-type="actions"><ul><li><strong><a href="#get-started">Get started</a></strong></li><li><a href="#guide">Read the guide</a></li><li><a href="https://www.linkedin.com/company/example">LinkedIn</a></li></ul></div>') },
    { caption: 'directive.list.figures', body: section('<div data-directive="list" data-type="figures"><p>In numbers</p><ul><li><strong>120</strong> projects delivered</li><li><strong>15</strong> years in the trade<ul><li>Since the first office in 2011.</li></ul></li><li><strong>98 %</strong> of plans delivered on time</li></ul></div>') },
  ],
  'directive-tabs': () => [{
    body: section(`<div data-directive="tabs"><p>What we do</p><h3 id="tab-planning">Planning</h3><p>We find out what matters most, and write a plan you can follow, with the people and the dates in it.</p><div data-directive="list" data-type="values">${values([['Price', 'Fixed, agreed first'], ['Length', 'Two to four weeks']])}</div><h3 id="tab-delivery">Delivery</h3><p>We carry the plan out in small steps, each one something you can see and use.</p><h3 id="tab-support">Support</h3><p>After the handover we stay close, with a short call each month and help when you need it.</p></div>`),
  }],
  'directive-choice': () => [{
    body: section('<div data-directive="choice"><p>Do you have a plan already?</p><h3 id="yes">Yes</h3><h4 id="then-let-us-review-it">Then let us review it</h4><p>We go through it with you, and suggest what to change.</p><h3 id="no">No</h3><p>Start with a workshop: <a href="#workshop">see what it holds</a>.</p></div>'),
  }],
  // The forms of cards: pictures above, pictures behind, people, cards that lead on, steps and reasons.
  'directive-cards': ({ landscapes, people }) => [
    { caption: 'directive.cards.pictures', body: section(`<div data-directive="cards">${[['a-practical-starting-point', 'A practical starting point', '#start', 'Guide', 'Clear advice to help you make a confident decision.'], ['a-plan-you-can-follow', 'A plan you can follow', '#plan', 'Guide', 'Responsibilities and dates, written down and shared.'], ['support-for-the-next-stage', 'Support for the next stage', '#support', 'Service', 'Help when you need it, from people who know your work.']].map(([id, heading, href, eyebrow, text], index) => `<h3 id="${id}"><a href="${href}">${heading}</a></h3>${figure(landscapes[index])}<div data-directive="eyebrow">${eyebrow}</div><p>${text}</p>`).join('')}</div>`) },
    { caption: 'directive.cards.behind', body: section(`<div data-directive="cards" data-picture="behind">${[['planning', 'Planning', 'A route forward, agreed together.'], ['delivery', 'Delivery', 'Small steps, each one something to see.'], ['review', 'Review', 'The result checked against the plan.']].map(([id, heading, text], index) => `<h3 id="${id}">${heading}</h3>${figure(landscapes[index + 1])}<p>${text}</p>`).join('')}</div>`) },
    { caption: 'directive.cards.people', body: section(`<div data-directive="cards" data-type="people">${[['alex-morgan', 'Alex Morgan', 'Team lead', ['mailto:alex@example.invalid', 'alex@example.invalid'], ['tel:+442079460148', '+44 20 7946 0148']], ['sam-taylor', 'Sam Taylor', 'Project adviser', ['mailto:sam@example.invalid', 'sam@example.invalid']], ['jo-lee', 'Jo Lee', 'Support specialist', ['tel:+442079460149', '+44 20 7946 0149']]].map(([id, name, role, ...contacts], index) => `${figure(people[index])}<h3 id="${id}">${name}</h3><p>${role}</p>${contacts.map(([href, label]) => `<p><a href="${href}">${label}</a></p>`).join('')}`).join('')}</div>`) },
    { caption: 'directive.cards.navigation', body: section(`<div data-directive="cards" data-type="navigation"><p>Where next</p>${[['services', 'Services', 'What we do, and how we work.'], ['guides', 'Guides', 'Practical advice for each stage.'], ['contact', 'Contact', 'People to talk to, and how to reach them.']].map(([id, heading, text]) => `<h3 id="${id}"><a href="#${id}">${heading}</a></h3><p>${text}</p>`).join('')}</div>`) },
    { caption: 'directive.cards.steps', body: section(`<div data-directive="cards" data-markers="1.">${[['we-talk', 'We talk', 'About what you need, over a short call.'], ['we-plan', 'We plan', 'A plan you can change before much is spent.'], ['we-deliver', 'We deliver', 'In small steps, each one something to see.']].map(([id, heading, text]) => `<h3 id="${id}">${heading}</h3><p>${text}</p>`).join('')}</div>`) },
    { caption: 'directive.cards.reasons', body: section(`<div data-directive="cards" data-markers="✓">${[['a-fixed-price', 'A fixed price', 'Agreed before we start, and kept.'], ['one-team', 'One team', 'The same people from the first call to the handover.'], ['clear-dates', 'Clear dates', 'Written down, shared and followed.']].map(([id, heading, text]) => `<h3 id="${id}">${heading}</h3><p>${text}</p>`).join('')}</div>`) },
  ],
  // Each presentation of a post list once, in a section of its own as a page's body holds a list.
  'post-lists': () => [
    { caption: 'directive.post-list.cards', body: section(listOf('cards', 3)) },
    { caption: 'directive.post-list.featured', body: section(listOf('featured', 3)) },
    { caption: 'directive.post-list.filtered', body: section(listOf('filtered', 3, ' data-filters="category topics search"')) },
    { caption: 'directive.post-list.rows', body: section(listOf('rows', 3, ' data-pictures="true"')) },
  ],
};

// The posts a list finds, as the core hands each to a presentation, `{ entry, url }`, and the terms of the list.
const POSTS = [
  ['planning-the-first-stage', 'Planning the first stage', 'What to decide first, and who should be in the room.', 'guides', ['planning'], '2026-10-14'],
  ['a-review-that-helps', 'A review that helps', 'How to look back on a stage, so the next one goes better.', 'guides', ['review', 'planning'], '2026-09-02'],
  ['delivery-in-small-steps', 'Delivery in small steps', 'Why each step should end with something to see.', 'reports', ['delivery'], '2025-11-20'],
];
const TERMS = {
  category: [{ id: 'guides', name: 'Guides', count: 2 }, { id: 'reports', name: 'Reports', count: 1 }],
  topics: [{ id: 'planning', name: 'Planning', count: 2 }, { id: 'review', name: 'Review', count: 1 }, { id: 'delivery', name: 'Delivery', count: 1 }],
};

/**
 * What the core hands a post list's presentation, `{ posts, options, empty, pager, list }`, for the list's attributes:
 * as many posts as it asks for, each with its teaser picture, category, topics and date, and its options, the
 * attributes after the list's own.
 * @param {Record<string, string>} attributes The list's, as Block.astro reads them: `type`, `number`, `presentation` and
 *   its options.
 * @param {{ landscapes: string[] }} images The sample pictures.
 */
export function postList({ type, number, presentation, ...options }, { landscapes }) {
  const count = Number(number);
  const posts = POSTS.slice(0, count).map(([slug, title, excerpt, category, topics, date], index) => ({
    url: `#${slug}`,
    entry: {
      id: slug,
      collection: 'articles',
      data: {
        title,
        excerpt,
        date: new Date(`${date}T09:00:00Z`),
        image: { src: landscapes[index % landscapes.length], alt: '' },
        category: [{ collection: 'categories', id: category }],
        topics: topics.map((id) => ({ collection: 'topics', id })),
      },
    },
  }));
  return {
    posts,
    options,
    empty: 'Nothing here yet.',
    pager: null,
    list: { type: PAGE.types.articles, total: POSTS.length, number: count, terms: TERMS, search: PAGE.search },
  };
}

/**
 * A directive's attributes as the core hands its component them: those its declaration names, typed, with their
 * defaults (components.json); a post list's, which the core declares, all of them, its options among them.
 * @param {string} name The directive's name. @param {Record<string, unknown>} properties Its element's, as a tree has them.
 */
export function attributesOf(name, properties) {
  const given = Object.fromEntries(Object.entries(properties)
    .filter(([key]) => key.startsWith('data') && key !== 'dataDirective' && key !== 'dataKonziloBlock')
    .map(([key, value]) => [key[4].toLowerCase() + key.slice(5), String(value)]));
  const declared = components[name]?.attributes;
  if (!declared) return given;
  const defaults = Object.entries(declared).filter(([, one]) => Object.hasOwn(one, 'default')).map(([key, one]) => [key, one.default]);
  return { ...Object.fromEntries(defaults), ...Object.fromEntries(Object.entries(given).filter(([key]) => Object.hasOwn(declared, key))) };
}
