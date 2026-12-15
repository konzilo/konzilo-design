// Every kind of block the Konzilo core can hand a card, each with a link in it where it can hold one: the Markdown an
// editor writes for it, the core's body model of it, which the component check reads (the core's src/format/body.js),
// and where the check gives `navigation-further-link` for it in a card that leads on, which is where the card is drawn
// as no link as a whole. test/directive-checks.test.js holds the check and the rendering to it on the model of the core
// (konzilo-body.js), and test/konzilo-build.test.js the core itself, its intake and its build, where it is at hand. The
// model of the core draws a formula as its text, which holds no link either.
//
// A place is counted in a card whose heading is its first block, so its first block after that is `2`; `act` says
// whether the reason carries the act that takes the links out of the text there, and `name` which reason it is: a link
// in a text, or what holds a link otherwise, a table, a quotation's source, a footnote's mark and an embed, each of
// which has a reason of its own.

const inline = (parts) => parts.map((part) => (typeof part === 'string' ? { type: 'text', value: part } : part));
const p = (...parts) => ({ type: 'paragraph', children: inline(parts) });
const a = (href, ...parts) => ({ type: 'link', href, target: null, rel: null, children: inline(parts) });
const also = a('/b/', 'also');
const item = (...parts) => ({ checked: null, children: inline(parts), list: null });
const list = (...items) => ({ type: 'list', ordered: false, items });
// An item with a list written under it.
const over = (one, ...items) => ({ ...one, list: list(...items) });
const quote = (children, citation = null) => ({ type: 'quote', children, citation });
const cell = (...parts) => ({ children: inline(parts) });
const table = (head, body, { caption = null, note = null } = {}) => ({ type: 'table', caption, note, align: head.map(() => null), head, body, foot: [] });
const directive = (name, attributes, content) => ({ type: 'directive', element: name === 'list' ? 'list-directive' : name, name, attributes, ...content });
const image = (alt, src, caption = null) => ({ type: 'image', alt, src, caption });
const footnote = { type: 'footnote', n: 1 };

const at = (place, act = false, name = 'navigation-further-link') => ({ place, act, name });
const inTable = (place) => at(place, false, 'navigation-table-link');
const marked = (place) => at(place, false, 'navigation-footnote');

/**
 * @param {string} [picture] The address of a master the site has, as an editor writes it.
 * @returns {{ kind: string, markdown: string, after?: string, blocks: object[], reasons: { place: string, act: boolean, name: string }[] }[]}
 *   `kind`: plain words, which name the card. `after`: what the body holds after the cards for it, a footnote's text.
 */
export const cardBlocks = (picture = '../media/example.webp') => [
  { kind: 'a paragraph', markdown: 'See [also](/b/).', blocks: [p('See ', also, '.')], reasons: [at('2', true)] },
  { kind: 'a paragraph with a formula', markdown: 'An area of $x^2$.', blocks: [p('An area of ', { type: 'math', value: 'x^2' }, '.')], reasons: [] },
  { kind: 'a paragraph with a footnote', markdown: 'Its text.[^p]', after: '[^p]: A note.', blocks: [p('Its text.', footnote)], reasons: [marked('2')] },
  { kind: 'a paragraph with a link and a footnote', markdown: 'See [also](/b/).[^pa]', after: '[^pa]: A note.', blocks: [p('See ', also, '.', footnote)], reasons: [at('2', true), marked('2')] },
  { kind: 'a heading', markdown: '#### See [also](/b/)', blocks: [{ type: 'heading', level: 4, anchor: null, children: inline(['See ', also]) }], reasons: [at('2', true)] },
  { kind: 'an eyebrow', markdown: '::eyebrow[See [also](/b/)]', blocks: [directive('eyebrow', {}, { label: inline(['See ', also]) })], reasons: [at('2', true)] },
  { kind: 'small print', markdown: '::small[See [also](/b/)]', blocks: [directive('small', {}, { label: inline(['See ', also]) })], reasons: [at('2', true)] },
  { kind: 'a leaf of the site', markdown: '::note[See [also](/b/)]', blocks: [directive('note', {}, { label: inline(['See ', also]) })], reasons: [at('2')] },
  { kind: 'a list', markdown: '- Plain\n- See [also](/b/)', blocks: [list(item('Plain'), item('See ', also))], reasons: [at('2.2', true)] },
  { kind: 'a list with a footnote', markdown: '- Its text.[^li]', after: '[^li]: A note.', blocks: [list(item('Its text.', footnote))], reasons: [marked('2.1')] },
  { kind: 'a quotation', markdown: '> See [also](/b/).', blocks: [quote([p('See ', also, '.')])], reasons: [at('2.1')] },
  { kind: 'a quotation with its source', markdown: '> We stop to see what has grown.\n>\n> <cite>[A. Gardener](/b/)</cite>', blocks: [quote([p('We stop to see what has grown.')], inline([a('/b/', 'A. Gardener')]))], reasons: [at('2', false, 'navigation-citation-link')] },
  // The body of konzilo/konzilo-design#79.
  { kind: 'a table', markdown: '| A | B |\n|---|---|\n| [x](/x/) | y |', blocks: [table([cell('A'), cell('B')], [[cell(a('/x/', 'x')), cell('y')]])], reasons: [inTable('2')] },
  { kind: 'a table with no link', markdown: '| A | B |\n|---|---|\n| x | y |', blocks: [table([cell('A'), cell('B')], [[cell('x'), cell('y')]])], reasons: [] },
  {
    kind: 'a table with a caption and a note',
    markdown: '<figure>\n<table>\n<caption>See <a href="/b/">also</a></caption>\n<thead>\n<tr><th>A</th></tr>\n</thead>\n<tbody>\n<tr><td>x</td></tr>\n</tbody>\n</table>\n<figcaption>Source: <a href="/c/">the survey</a></figcaption>\n</figure>',
    blocks: [table([cell('A')], [[cell('x')]], { caption: inline(['See ', also]), note: inline(['Source: ', a('/c/', 'the survey')]) })],
    reasons: [inTable('2')],
  },
  // The first picture is the card's own, and a caption takes no link.
  { kind: 'pictures', markdown: `![A bed](${picture})\n\n![A shed](${picture})\\\nIts caption`, blocks: [image('A bed', picture), image('A shed', picture, inline(['Its caption']))], reasons: [] },
  { kind: 'a gallery', markdown: `![A bed](${picture})\n![A shed](${picture})\nBoth of them`, blocks: [{ type: 'gallery', images: [image('A bed', picture), image('A shed', picture)], caption: inline(['Both of them']) }], reasons: [] },
  { kind: 'code', markdown: '```\n[also](/b/) https://example.org/\n```', blocks: [{ type: 'code', value: '[also](/b/) https://example.org/' }], reasons: [] },
  { kind: 'a block formula', markdown: '$$\nx^2\n$$', blocks: [{ type: 'block-math', value: 'x^2' }], reasons: [] },
  { kind: 'an embed', markdown: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', blocks: [{ type: 'embed', address: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' }], reasons: [at('2', false, 'navigation-embed')] },
  {
    kind: 'a fact box',
    markdown: '::::aside\n\nSee [also](/b/).\n\n| A |\n|---|\n| [x](/x/) |\n\n::::',
    blocks: [directive('aside', {}, { children: [p('See ', also, '.'), table([cell('A')], [[cell(a('/x/', 'x'))]])] })],
    reasons: [at('2.1', true), inTable('2.2')],
  },
  { kind: 'actions', markdown: '::::list{type="actions"}\n\n- [Book a visit](/b/)\n\n::::', blocks: [directive('list', { type: 'actions' }, { children: [list(item(a('/b/', 'Book a visit')))] })], reasons: [at('2.1.1', true)] },
  // A list under a value and under a description is drawn there (konzilo/konzilo-design#77), a link in it too, which
  // stands on the item of the styled list that holds it, as the items under any item do.
  {
    kind: 'a value with a list under it',
    markdown: '::::list{type="values"}\n\n- Opening hours\n  - 9 to 17\n    - See [also](/b/)\n\n::::',
    blocks: [directive('list', { type: 'values' }, { children: [list(over(item('Opening hours'), over(item('9 to 17'), item('See ', also))))] })],
    reasons: [at('2.1.1', true)],
  },
  {
    kind: 'a description with a list under it',
    markdown: '::::list{type="description"}\n\n- A term\n  - What it means\n    - See [also](/b/)\n\n::::',
    blocks: [directive('list', { type: 'description' }, { children: [list(over(item('A term'), over(item('What it means'), item('See ', also))))] })],
    reasons: [at('2.1.1', true)],
  },
  // What the core draws in the block's slot, whose links no tree holds: the card is drawn as a link as a whole.
  { kind: 'a form', markdown: '::form{name="contact"}', blocks: [directive('form', { name: 'contact' }, {})], reasons: [] },
  { kind: 'a post list', markdown: '::post-list{type="article" number="1" presentation="cards"}', blocks: [directive('post-list', { type: 'article', number: '1', presentation: 'cards' }, {})], reasons: [] },
  { kind: 'breadcrumbs', markdown: '::breadcrumbs', blocks: [directive('breadcrumbs', {}, {})], reasons: [] },
];

// The types of block the core's body model has, each of which stands above at least once.
export const BLOCK_TYPES = Object.freeze(['paragraph', 'heading', 'list', 'image', 'gallery', 'directive', 'embed', 'table', 'quote', 'code', 'block-math']);

/** A body of cards that lead on, each card one of `kinds`, its heading its kind and a link, and after them what they ask for. */
export const cardsOf = (kinds) => [
  ':::::cards{type="navigation"}',
  ...kinds.flatMap(({ kind, markdown }) => [`### [${kind}](/a/)`, markdown]),
  ':::::',
  ...kinds.flatMap(({ after }) => (after ? [after] : [])),
].join('\n\n');
