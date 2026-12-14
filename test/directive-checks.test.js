// The checks a site names under `componentChecks` (src/directives/checks.js): componentProblems() on the Konzilo core's
// body model of a directive's blocks, each reason by its name, with the setting or the block it is about and the acts
// that would put it right, and each pass. A reason's texts are components.json's, held to the check here. The model's
// shapes and the shape of a reason are the core's (its src/format/body.js and src/intake/component-checks.js), written
// out here; test/konzilo-build.test.js runs every reason through the core where it is at hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { componentProblems } from '../src/directives/checks.js';
import components from '../src/directives/components.json' with { type: 'json' };

const text = (value) => ({ type: 'text', value });
const inline = (parts) => parts.map((part) => (typeof part === 'string' ? text(part) : part));
const p = (...parts) => ({ type: 'paragraph', children: inline(parts) });
const h = (level, ...parts) => ({ type: 'heading', level, anchor: null, children: inline(parts) });
const a = (href, ...parts) => ({ type: 'link', href, target: null, rel: null, children: inline(parts) });
const strong = (...parts) => ({ type: 'strong', children: inline(parts) });
const image = (alt) => ({ type: 'image', alt, src: '../media/example.webp', caption: null });
const item = (parts, sub) => ({ checked: null, children: inline([].concat(parts)), list: sub ?? null });
const list = (...items) => ({ type: 'list', ordered: false, items });
const gallery = () => ({ type: 'gallery', images: [image('One'), image('Two')], caption: null });
const quote = () => ({ type: 'quote', children: [p('We stop to see what has grown.')] });
const directive = (name, attributes = {}, children = []) => ({ type: 'directive', element: name === 'list' ? 'list-directive' : name, name, attributes, children });
const leaf = (name, ...parts) => ({ type: 'directive', element: name, name, attributes: {}, label: inline(parts) });
const actions = (...items) => directive('list', { type: 'actions' }, [list(...(items.length ? items : [item(strong(a('/contact/', 'Book a visit')))]))]);

const none = (name, attributes, blocks) => assert.deepEqual(componentProblems(name, attributes, blocks), [], `${name} passes`);
const unset = (attribute) => ({ act: 'unset', attribute });

// ---------- a reason as the core takes it, restated ----------

const REASON_KEYS = ['name', 'values', 'attribute', 'block', 'acts'];
const PLACE = /^[1-9][0-9]*(?:\.[1-9][0-9]*)*$/;
const MARKS = { strong: 'strong', em: 'em', s: 'delete', sup: 'sup', sub: 'sub', a: 'link', code: 'code' };
const ACT_KEYS = { set: ['attribute', 'value'], unset: ['attribute'], add: ['block', 'at', 'attributes'], level: ['level'], unmark: ['mark'] };
// The blocks a block holds that have places of their own, as the core counts them: a container's and a quote's blocks, a
// list's items, and the items of the list within an item.
const heldBy = (block) => (block.type === 'directive' || block.type === 'quote' ? block.children ?? null : block.type === 'list' ? block.items : block.type === undefined ? block.list?.items ?? null : null);
function blockAt(blocks, place) {
  assert.match(place, PLACE, `a place: ${place}`);
  let held = blocks;
  let found = null;
  for (const step of place.split('.').map(Number)) {
    assert.ok(held && held[step - 1], `a block at ${place}`);
    found = held[step - 1];
    held = heldBy(found);
  }
  return found;
}
const unmarked = (nodes, type) => nodes.flatMap((node) => (node.type === type ? unmarked(node.children, type) : [node.children ? { ...node, children: unmarked(node.children, type) } : node]));
const ADDED = {
  heading: () => h(3, 'A new heading'),
  paragraph: () => p('A new paragraph.'),
  list: () => list(item('A new item')),
};

// A component after an act is done to it, as the core's field would do it: its attributes and its blocks.
function done(act, { attributes, blocks }) {
  const after = structuredClone({ attributes, blocks });
  const target = act.path === undefined ? null : blockAt(after.blocks, act.path);
  const settings = target === null ? after.attributes : target.attributes;
  if (act.act === 'set') settings[act.attribute] = act.value;
  else if (act.act === 'unset') delete settings[act.attribute];
  else if (act.act === 'level') target.level = act.level;
  else if (act.act === 'unmark') {
    if (target.label) target.label = unmarked(target.label, MARKS[act.mark]);
    else target.children = unmarked(target.children, MARKS[act.mark]);
  } else if (act.act === 'add') {
    const held = target === null ? after.blocks : target.children;
    held.splice(act.at === 'start' ? 0 : act.at === 'end' ? held.length : act.at - 1, 0, ADDED[act.block]());
  }
  return after;
}

// Every reason the check gives in a test, each with the component it was given for: what the tests at the end of this
// file hold to components.json and to what an act does.
const seen = [];
// The reasons a component is given, each as the check gives it, in order.
const refused = (name, attributes, blocks, reasons) => {
  const got = componentProblems(name, attributes, blocks);
  for (const reason of got) seen.push({ component: name, attributes, blocks, reason });
  assert.deepEqual(got, reasons, name);
};

test('a component of a site\'s own, a leaf and a section with a post list and a form in it pass', () => {
  none('a-site-own', {}, [directive('form', { name: 'contact' })]);
  for (const name of ['eyebrow', 'small', 'breadcrumbs']) none(name, {}, []);
  none('section', { surface: 'tint' }, [h(2, 'Latest'), directive('post-list', { type: 'article', presentation: 'cards' }), directive('form', { name: 'contact' }), directive('a-site-own')]);
});

// An opening draws whatever it holds: the title as its heading, its first paragraph as the deck, a picture before its
// text as a logo and its last picture as its own, and every other block after the heading group, in the order written.
test('an opening has no reason: a heading, a gallery and further pictures stand in its text', () => {
  none('hero', {}, [leaf('breadcrumbs'), image('A logo'), leaf('eyebrow', 'New'), p('A deck.'), actions(), leaf('small', 'A note.'), image('A picture')]);
  none('hero', {}, [h(2, 'A heading'), p('Words.')]);
  none('hero', {}, [image('One'), p('Words.'), image('Two'), image('Three')]);
  none('hero', {}, [gallery()]);
  none('hero', {}, []);
});

test('a section in columns pairs one cards post list with a plain quotation, after its head, and any other body is refused at the setting', () => {
  const posts = directive('post-list', { type: 'article', number: 1, presentation: 'cards' });
  const head = [leaf('eyebrow', 'Case study'), h(2, 'A shared garden'), p('How it grew.'), actions()];
  none('section', { body: 'columns' }, [...head, posts, quote()]);
  none('section', { body: 'columns' }, [...head, quote(), posts]);
  none('section', { body: 'columns' }, [posts, quote()]);
  none('section', { body: 'columns' }, [image('The garden'), ...head, posts, quote()]);
  for (const body of [[], [posts], [quote()], [quote(), quote()], [posts, posts], [posts, quote(), p('An extra block.')], [directive('post-list', { presentation: 'featured' }), quote()], [directive('post-list'), quote()], [directive('cards', {}, [h(3, 'One')]), quote()], [directive('form'), quote()]]) {
    refused('section', { body: 'columns' }, [...head, ...body], [{ name: 'columns-blocks', attribute: 'body', acts: [unset('body')] }]);
  }
  // With no arrangement chosen the body keeps taking any blocks the core can draw.
  none('section', {}, [...head, posts, quote(), p('An extra block.')]);
});

test('a centred section stacks its parts: the alignment is refused where the layout sets them side by side, each layout by its own reason', () => {
  const center = { align: 'center' };
  const form = directive('form', { name: 'contact' });
  const accordion = directive('accordion', {}, [h(3, 'A question'), p('An answer.')]);
  const cards = directive('cards', {}, [h(3, 'Small'), p('For a balcony.'), h(3, 'Large'), p('For an acre.')]);
  // Stacked sections centre: a form after words or actions (rule 3), a head alone, a head over a series, no head.
  none('section', center, [h(2, 'Ready for the first bed?'), p('Tell us where you live.'), form, leaf('small', 'A note.')]);
  none('section', center, [leaf('eyebrow', 'Now'), h(2, 'Ready?'), actions(), form]);
  none('section', center, [h(2, 'Ready?'), directive('choice', {}, [h(3, 'Yes'), p('Good.'), h(3, 'No'), p('Fine.')])]);
  none('section', center, [h(2, 'Everything in one shed'), p('The tools, the seeds and the soil.'), actions()]);
  none('section', center, [h(2, 'Plans'), p('Two sizes.'), cards]);
  none('section', center, [h(2, 'Questions'), accordion, p('Ask us another.')]);
  none('section', center, [h(2, 'Our story'), p('One.'), image('The first shed')]);
  none('section', center, [p('Words.'), p('More words.')]);
  none('section', center, [form]);
  // Side by side: a picture first, a heading with a form right after it, a head with an accordion alone or with
  // paragraphs alone, and a body in columns.
  const centred = (name, ...acts) => [{ name, attribute: 'align', acts: [unset('align'), ...acts] }];
  refused('section', center, [image('A shed'), h(2, 'A shed'), p('Words.')], centred('centred-picture'));
  refused('section', center, [image('A guide'), h(2, 'The guide'), form], centred('centred-picture'));
  refused('section', center, [leaf('eyebrow', 'Contact'), h(2, 'Write to us'), form, leaf('small', 'A note.')], centred('centred-form'));
  refused('section', center, [h(2, 'Questions we hear'), p('And what we answer.'), actions(), accordion], centred('centred-accordion'));
  refused('section', center, [h(2, 'Questions'), accordion], centred('centred-accordion'));
  refused('section', center, [h(2, 'Our story'), p('One.'), p('Two.')], centred('centred-paragraphs'));
  refused('section', center, [h(2, 'Our story'), p('A deck.'), actions(), p('One.'), leaf('small', 'A note.')], centred('centred-paragraphs'));
  refused('section', { ...center, body: 'columns' }, [h(2, 'A shared garden'), directive('post-list', { type: 'article', presentation: 'cards' }), quote()], centred('centred-columns', unset('body')));
  // At the start edge, written or left out, every layout stands.
  none('section', { align: 'start' }, [image('A shed'), h(2, 'A shed'), p('Words.')]);
  none('section', {}, [h(2, 'Our story'), p('One.'), p('Two.')]);
});

// A call to action (directives.md, A call to action): CTA Band draws its words in the order written, an eyebrow and the
// first heading as a heading group, and its actions at the end side, after them. So what stands after the actions would
// be drawn before them, and columns and centring would be dropped; everything else it draws as written.
test('a call to action draws its words as written: only a block after its actions, columns and centring are refused', () => {
  const cta = { type: 'cta' };
  none('section', cta, [h(2, 'Ready for the first bed?'), p('We visit your garden at no cost.'), actions()]);
  none('section', cta, [leaf('eyebrow', 'No cost'), h(2, 'Ready?'), actions()]);
  none('section', { ...cta, surface: 'accent', anchor: 'visit', align: 'start' }, [h(2, 'Ready?'), actions()]);
  // Its first heading is its heading, at any level a body takes.
  for (const level of [3, 4, 5, 6]) none('section', cta, [leaf('eyebrow', 'No cost'), h(level, 'Ready for the first bed?'), p('We visit your garden at no cost.'), actions()]);
  // No heading, no actions, and any words in any order before the actions: drawn as written.
  none('section', cta, [p('We visit your garden.'), actions()]);
  none('section', cta, [h(2, 'Ready?'), p('We visit your garden.')]);
  none('section', cta, [h(2, 'Ready?'), p('One.'), p('Two.'), actions()]);
  none('section', cta, [p('Before.'), h(2, 'Ready?'), h(3, 'More'), image('A bed'), leaf('eyebrow', 'Late'), list(item('One')), directive('form', { name: 'visit' }), directive('cards', {}, [h(3, 'One')]), actions()]);
  none('section', cta, [h(2, 'Ready?'), actions(), actions(item(a('/plans/', 'See the plans')))]);
  none('section', cta, []);
  // After the actions: each block by its place, and no second list of actions among them.
  refused('section', cta, [h(2, 'Ready?'), actions(), leaf('small', 'No strings attached.')], [{ name: 'cta-after-actions', block: '3' }]);
  refused('section', cta, [actions(), h(2, 'Ready?'), p('We visit your garden.'), actions()], [{ name: 'cta-after-actions', block: '2' }, { name: 'cta-after-actions', block: '3' }]);
  refused('section', { ...cta, body: 'columns' }, [h(2, 'Ready?'), actions()], [{ name: 'cta-columns', attribute: 'body', acts: [unset('body'), unset('type')] }]);
  refused('section', { ...cta, align: 'center' }, [h(2, 'Ready?'), actions()], [{ name: 'cta-centred', attribute: 'align', acts: [unset('align'), unset('type')] }]);
  // Only its own reasons: a call to action in columns is not also told what columns hold.
  assert.equal(componentProblems('section', { ...cta, body: 'columns', align: 'center' }, [h(2, 'Ready?'), actions()]).length, 2);
});

test('an item holds a post list, a form, a site\'s own component, a picture and the package\'s own parts, at any depth', () => {
  for (const name of ['cards', 'accordion', 'tabs', 'toc', 'choice', 'aside']) {
    none(name, {}, [h(3, 'One'), directive('form', { name: 'contact' }), h(3, 'Two'), directive('post-list', { type: 'article' }), directive('timeline-of-our-own'), image('A picture')]);
  }
  none('hero', {}, [p('Words.'), directive('form', { name: 'contact' }), directive('post-list', { type: 'article' }), directive('timeline-of-our-own'), image('A picture')]);
  none('accordion', {}, [h(3, 'One'), directive('aside', {}, [directive('form', { name: 'contact' })])]);
  none('list', {}, [list(item('One')), directive('form', { name: 'contact' })]);
  none('tabs', {}, [h(3, 'One'), image('A picture'), directive('accordion', {}, [h(4, 'Q'), p('A')]), h(3, 'Two'), directive('list', { type: 'values' }, [list(item('A label', list(item('A value'))))])]);
});

// A styled list draws the first Markdown list it holds by its type and markers, what stands before it as its label and
// what stands after it as written. So with no list its settings would be dropped, and a further list would be plain.
test('a styled list holds a Markdown list: none is refused with a list to add, and each further list by its place', () => {
  refused('list', {}, [p('Only words.')], [{ name: 'no-list', acts: [{ act: 'add', block: 'list', at: 'end' }] }]);
  refused('list', { type: 'values' }, [], [{ name: 'no-list', acts: [{ act: 'add', block: 'list', at: 'end' }] }]);
  refused('list', {}, [list(item('One')), list(item('Two'))], [{ name: 'further-list', block: '2' }]);
  refused('list', { markers: 'v' }, [p('An intro.'), list(item('One')), p('Between.'), list(item('Two')), list(item('Three'))], [{ name: 'further-list', block: '4' }, { name: 'further-list', block: '5' }]);
  none('list', { markers: 'v' }, [p('An intro.'), list(item('One')), p('An outro.')]);
});

// Actions: an item is drawn as a button from its link's text, so whatever else an item with a link holds would be left
// out. An item with no link is drawn as its words, and every link in bold as a main action, as written.
test('a styled list of actions refuses an item that holds more than its link, by its place, and nothing else', () => {
  const type = { type: 'actions' };
  none('list', type, [list(item(strong(a('/one/', 'One'))), item(a('/two/', 'Two')))]);
  none('list', type, [list(item(strong(a('/one/', 'One'))), item(strong(a('/two/', 'Two'))))]);
  none('list', type, [list(item('Plain words'), item('More words', list(item('Below'))))]);
  none('list', type, [list(item(a('/one/', strong('One'), ' and all')))]);
  const more = (block) => ({ name: 'action-more-than-link', block });
  refused('list', type, [list(item(a('/one/', 'One')), item(['See ', a('/two/', 'two')]))], [more('1.2')]);
  refused('list', type, [p('A label'), list(item(a('/one/', 'One'), list(item('Below'))), item([strong(a('/two/', 'Two')), ' and more']), item([a('/three/', 'Three'), ' ', a('/four/', 'Four')]))], [more('2.1'), more('2.2'), more('2.3')]);
  refused('list', type, [list(item('Words', list(item(a('/below/', 'Below')))))], [more('1.1')]);
});

// Values and descriptions: an item without its value or description is drawn as its label alone, as written.
test('a styled list of values or of descriptions has no reason for an item without what stands under it', () => {
  none('list', { type: 'values' }, [list(item('Opening hours', list(item('8–17'))))]);
  none('list', { type: 'values' }, [list(item('Opening hours'))]);
  none('list', { type: 'description' }, [list(item('A term'), item('Another', list(item('Described'))))]);
});

// Logos: an item is drawn as its picture alone, a link where the picture is one, so whatever else an item with a
// picture holds would be left out. An item with no picture is drawn as its words.
test('a styled list of logos refuses an item that holds more than its picture, by its place', () => {
  const type = { type: 'logos' };
  none('list', type, [p('Trusted by'), list(item(image('A name')), item(a('https://example.com/', image('Another'))))]);
  none('list', type, [list(item('A name'), item(image('A mark')))]);
  const more = (block) => ({ name: 'logo-more-than-picture', block });
  refused('list', type, [list(item(image('A mark')), item([image('A mark'), ' and its name']))], [more('1.2')]);
  refused('list', type, [p('Trusted by'), list(item(image('A mark'), list(item('Below'))), item(a('https://example.com/', image('A mark'), ' and its name')), item([image('One'), image('Two')]))], [more('2.1'), more('2.2'), more('2.3')]);
});

// A list's logos in colours of its own: `colors` decides a list of logos' colours, and any other list has no logos for
// it to decide, so it would be dropped. Its value the core checks by the declaration.
test('a styled list takes colors with the type logos alone: any other is refused at the setting, to take out or to make logos', () => {
  const logos = [list(item(image('A name')))];
  for (const colors of ['one', 'own']) none('list', { type: 'logos', colors }, logos);
  const dropped = { name: 'colours-without-logos', attribute: 'colors', acts: [unset('colors'), { act: 'set', attribute: 'type', value: 'logos' }] };
  for (const type of [undefined, 'actions', 'values', 'description', 'figures']) {
    const attributes = { ...(type ? { type } : {}), colors: 'own' };
    const blocks = type === 'actions' ? [list(item(a('/one/', 'One')))] : type === 'values' || type === 'description' ? [list(item('A label', list(item('A value'))))] : type === 'figures' ? [list(item([strong('1'), ' one']))] : [list(item('One'))];
    refused('list', attributes, blocks, [dropped]);
  }
  // Refused beside the list's other reasons, not in their place.
  refused('list', { colors: 'one' }, [p('Only words.')], [dropped, { name: 'no-list', acts: [{ act: 'add', block: 'list', at: 'end' }] }]);
});

// Figures: an item is drawn as written, its bold beginning as the value, its other words as the label and each item
// under it as a note. A note is one line of text, so a list under a note would be left out.
test('a styled list of figures refuses a list under a note, by the note\'s place, and nothing else', () => {
  const type = { type: 'figures' };
  none('list', type, [p('In numbers'), list(item([strong('120'), ' gardens planted']), item([strong('15'), ' years in the trade'], list(item('Since the first bed in 2011.'))))]);
  none('list', type, [list(item('120 gardens planted'), item(['Planted ', strong('120'), ' gardens']), item(strong('120')))]);
  none('list', type, [list(item([strong('15'), ' years'], list(item('One note.'), item('Another.'))))]);
  refused('list', type, [list(item([strong('15'), ' years'], list(item('A note', list(item('Below it.'))))))], [{ name: 'note-list', block: '1.1.1' }]);
  refused('list', type, [p('In numbers'), list(item([strong('1'), ' one']), item([strong('2'), ' two'], list(item('A note'), item('Another', list(item('Below it.'))))))], [{ name: 'note-list', block: '2.2.2' }]);
});

// A form begins each item at a heading: with none it has no item to draw, and what it holds would stand as plain
// blocks, as its label, or be left out. A choice of one answer is drawn as one answer.
test('a form with no heading is refused, with a heading to add: cards, an accordion, tabs, a table of contents and a choice', () => {
  const lacking = [{ name: 'no-headings', acts: [{ act: 'add', block: 'heading', at: 'start' }] }];
  refused('cards', {}, [p('Only words.')], lacking);
  refused('cards', { type: 'people', markers: '1.' }, [p('Only words.')], lacking);
  refused('accordion', {}, [p('Only words.')], lacking);
  refused('tabs', {}, [], lacking);
  refused('toc', {}, [p('A label'), p('More words.')], lacking);
  refused('choice', {}, [p('A question?')], lacking);
  none('choice', {}, [p('A question?'), h(3, 'Yes'), p('Then.')]);
  none('choice', {}, [p('A question?'), h(3, 'Yes'), h(4, 'Then'), p('Words.'), h(3, 'No')]);
});

// A table of contents draws one block before its first heading, as its label, a line of text: a further block there
// would be left out, and a label that is no paragraph would be drawn as its words alone.
test('a table of contents refuses what it cannot draw before its first heading, each block by its place', () => {
  none('toc', {}, [p('In depth'), h(3, 'One'), h(3, 'Two')]);
  none('toc', {}, [h(3, 'One'), p('Words.')]);
  refused('toc', {}, [p('In depth'), p('More words'), list(item('One')), h(3, 'One')], [{ name: 'before-first-heading', block: '2' }, { name: 'before-first-heading', block: '3' }]);
  refused('toc', {}, [list(item('One')), h(3, 'One')], [{ name: 'label-not-paragraph', block: '1' }]);
  refused('toc', {}, [image('A picture'), p('In depth'), h(3, 'One')], [{ name: 'label-not-paragraph', block: '1' }, { name: 'before-first-heading', block: '2' }]);
});

// Cards that lead on are link cards: each is a link as a whole, by the one link in its heading, with an arrow and no
// number, sign or mark. So markers would be dropped, a card whose heading holds no link would lead nowhere, a further
// link in the heading would lie under the card's own, and with a link among its blocks the card would be no link.
test('cards that lead on: markers are refused at the setting, and a heading with no link or several, and a block with a link, by their places', () => {
  const type = { type: 'navigation' };
  none('cards', type, [p('Where next'), h(3, a('/a/', 'A page')), p('Its text.'), h(3, a('/b/', 'Another'))]);
  // Words beside the link in a heading are drawn as written: the link is the card's.
  none('cards', type, [h(3, a('/a/', 'A'), ' and more'), p('Its text.')]);
  refused('cards', type, [h(3, 'A page'), p('Its text.'), h(3, a('/b/', 'Another'))], [{ name: 'navigation-no-link', block: '1' }]);
  // A card with no link is told that alone, whatever its blocks hold.
  refused('cards', type, [h(3, a('/a/', 'A page')), h(3, 'Another'), p('See ', a('/b/', 'also'))], [{ name: 'navigation-no-link', block: '2' }]);
  refused('cards', type, [h(3, a('/a/', 'A'), ' and ', a('/b/', 'B')), p('Its text.')], [{ name: 'navigation-heading-links', block: '1' }]);
  const unlinked = (path) => ({ act: 'unmark', path, mark: 'a' });
  refused('cards', type, [h(3, a('/a/', 'A page')), p('See ', a('/b/', 'also'))], [{ name: 'navigation-further-link', block: '2', acts: [unlinked('2')] }]);
  refused('cards', type, [image('A'), h(3, a('/a/', 'A page')), leaf('small', 'By ', a('/us/', 'us')), list(item(a('/b/', 'One'))), h(3, a('/c/', 'Another')), p('Plain.')], [
    { name: 'navigation-further-link', block: '3', acts: [unlinked('3')] },
    { name: 'navigation-further-link', block: '4' },
  ]);
  // Any markers are refused once, and not as steps', which cards that lead on are never drawn as.
  const markers = (value) => [{ name: 'navigation-markers', attribute: 'markers', acts: [unset('markers'), unset('type')] }].filter(() => value !== undefined);
  for (const value of ['heading', '1.', 'v']) refused('cards', { ...type, markers: value }, [h(3, a('/a/', 'A page')), p('Its text.'), h(3, a('/b/', 'Another'))], markers(value));
  refused('cards', { ...type, markers: '1', symbol: 'item' }, [h(3, a('/a/', 'A page')), image('A')], markers('1'));
  refused('cards', { ...type, markers: 'heading', picture: 'behind' }, [h(3, a('/a/', 'A page')), image('A')], markers('heading'));
});

// Numbered cards and cards marked by their headings are drawn as steps, which have no picture behind their text and no
// symbol, so each of those settings would be dropped. A picture in a step is drawn among its words, as written, and a
// card with no picture has no symbol.
test('steps take no picture behind and no symbol: each is refused at its setting, to take out or to draw cards', () => {
  const picture = { name: 'steps-picture', attribute: 'picture', acts: [unset('picture'), unset('markers')] };
  const symbol = { name: 'steps-symbol', attribute: 'symbol', acts: [unset('symbol'), unset('markers')] };
  refused('cards', { markers: '1', picture: 'behind' }, [h(3, 'One')], [picture]);
  refused('cards', { markers: 'a)', symbol: 'item' }, [h(3, 'One'), image('One')], [symbol]);
  refused('cards', { markers: 'heading', picture: 'behind' }, [h(3, '2011')], [picture]);
  refused('cards', { markers: 'heading', picture: 'behind', symbol: 'heading' }, [h(3, '2011'), image('A bed')], [picture, symbol]);
  none('cards', { markers: 'v', symbol: 'item' }, [h(3, 'One'), image('One')]);
  none('cards', { markers: 'heading' }, [p('From a bed to a business'), h(3, '2011'), image('A bed'), p('The first bed.'), h(3, '2019'), gallery(), h(3, '2024'), p('Words.')]);
  none('cards', { markers: '1.' }, [h(3, 'We talk'), image('A bed'), p('Words.')]);
  // A symbol for the cards that have a picture, written before its heading or after it, and none for one without.
  none('cards', { symbol: 'item' }, [h(3, 'One'), image('One'), h(3, 'Two'), image('Two')]);
  none('cards', { symbol: 'heading' }, [image('One'), h(3, 'One'), p('Text.'), image('Two'), h(3, 'Two')]);
  none('cards', { symbol: 'item' }, [h(3, 'One'), image('One'), h(3, 'Two'), p('Text.')]);
});

// People's cards are Card's person variant: a portrait above the name and no number, mark or symbol, so each of those
// settings would be dropped. A link in a name is drawn as a link in the heading, as written.
test('people\'s cards take no markers, picture behind or symbol: each is refused at its setting, to take out', () => {
  none('cards', { type: 'people' }, [p('Our team'), image('Anna'), h(3, 'Anna Lind'), p('Head gardener'), p(a('mailto:anna@example.com', 'anna@example.com')), p(a('tel:+442079460000', '+44 20 7946 0000')), h(3, 'Erik Berg'), p('Designer')]);
  none('cards', { type: 'people' }, [h(3, a('/anna/', 'Anna Lind')), p('Head gardener'), h(3, 'Erik ', a('/berg/', 'Berg'))]);
  const dropped = (attribute) => ({ name: `people-${attribute}`, attribute, acts: [unset(attribute)] });
  refused('cards', { type: 'people', markers: '1.' }, [h(3, 'Anna Lind')], [dropped('markers')]);
  refused('cards', { type: 'people', picture: 'behind' }, [h(3, 'Anna Lind'), image('Anna')], [dropped('picture')]);
  refused('cards', { type: 'people', symbol: 'item' }, [h(3, 'Anna Lind'), image('Anna')], [dropped('symbol')]);
  // A numbering is refused once, for people, and not as steps', which people's cards are never drawn as.
  refused('cards', { type: 'people', markers: '1', picture: 'behind', symbol: 'heading' }, [h(3, 'Anna Lind'), image('Anna')], [dropped('markers'), dropped('picture'), dropped('symbol')]);
});

// ---------- every reason, held to its texts and to what its acts do ----------

test('no reason is a string: each has a name, and components.json gives its three texts in British English and Swedish', () => {
  assert.ok(seen.length > 0);
  for (const { component, reason } of seen) {
    assert.equal(typeof reason, 'object', component);
    assert.match(reason.name, /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, component);
    assert.deepEqual(Object.keys(reason).filter((key) => !REASON_KEYS.includes(key)), [], `${component}: ${reason.name}`);
    assert.ok(Object.hasOwn(components[component].reasons ?? {}, reason.name), `${component} declares texts for ${reason.name}`);
  }
  // Every reason declared is one the check gives in a test here, so each is held to everything below.
  for (const [name, component] of Object.entries(components)) {
    const tested = new Set(seen.filter((one) => one.component === name).map((one) => one.reason.name));
    assert.deepEqual(Object.keys(component.reasons ?? {}).filter((reason) => !tested.has(reason)), [], `${name}: every reason declared is tested`);
    for (const [reason, texts] of Object.entries(component.reasons ?? {})) {
      assert.deepEqual(Object.keys(texts), ['short', 'what', 'how'], `${name}: ${reason}`);
      for (const [part, words] of Object.entries(texts)) {
        const at = `${name}: ${reason}.${part}`;
        assert.deepEqual(Object.keys(words), ['en', 'sv'], at);
        for (const [language, sentence] of Object.entries(words)) {
          assert.ok(typeof sentence === 'string' && sentence.trim() === sentence && sentence !== '', `${at}.${language}`);
          // A short name has no full stop; what is wrong and what to do are whole sentences (the core's ADR 0066).
          assert.equal(/[.!?]$/.test(sentence), part !== 'short', `${at}.${language}: ${sentence}`);
          assert.match(sentence, /^\p{Lu}/u, `${at}.${language}`);
          // What an editor does in the form, never what is written in Markdown, and each language's own quotation marks.
          assert.doesNotMatch(sentence, /[="#*`[\]]|:::/, `${at}.${language}: ${sentence}`);
          assert.doesNotMatch(sentence, language === 'en' ? /[”„»]/ : /[‘“]/, `${at}.${language}: ${sentence}`);
          // A problem, never a fault or an error, is the word for a refusal.
          assert.doesNotMatch(sentence, /\bfelet\b|\bfelen\b|\b(?:ett|inget|flera) fel\b|\bfaults?\b|\berrors?\b/i, `${at}.${language}: ${sentence}`);
        }
      }
    }
  }
  // Each `{key}` a text holds has a value in every reason given by that name.
  for (const { component, reason } of seen) {
    for (const words of Object.values(components[component].reasons[reason.name])) {
      for (const sentence of Object.values(words)) {
        for (const [, key] of sentence.matchAll(/\{([^{}]*)\}/g)) assert.ok(Object.hasOwn(reason.values ?? {}, key), `${component}: ${reason.name} gives {${key}}`);
      }
    }
    for (const value of Object.values(reason.values ?? {})) assert.ok(typeof value === 'string' || Number.isFinite(value), `${component}: ${reason.name}`);
  }
});

test('each reason about one setting names it, and each about one block names that block, by its place', () => {
  // What each reason is about: a setting of the component's, a block within it, or the component as a whole.
  const ABOUT = {
    section: { 'columns-blocks': 'body', 'centred-picture': 'align', 'centred-columns': 'align', 'centred-form': 'align', 'centred-accordion': 'align', 'centred-paragraphs': 'align', 'cta-columns': 'body', 'cta-centred': 'align', 'cta-after-actions': 'block' },
    list: { 'colours-without-logos': 'colors', 'no-list': 'component', 'further-list': 'block', 'action-more-than-link': 'block', 'logo-more-than-picture': 'block', 'note-list': 'block' },
    cards: { 'no-headings': 'component', 'navigation-markers': 'markers', 'steps-picture': 'picture', 'steps-symbol': 'symbol', 'navigation-no-link': 'block', 'navigation-heading-links': 'block', 'navigation-further-link': 'block', 'people-markers': 'markers', 'people-picture': 'picture', 'people-symbol': 'symbol' },
    accordion: { 'no-headings': 'component' },
    tabs: { 'no-headings': 'component' },
    toc: { 'no-headings': 'component', 'label-not-paragraph': 'block', 'before-first-heading': 'block' },
    choice: { 'no-headings': 'component' },
  };
  assert.deepEqual(Object.fromEntries(Object.entries(components).filter(([, one]) => one.reasons).map(([name, one]) => [name, Object.keys(one.reasons)])),
    Object.fromEntries(Object.entries(ABOUT).map(([name, reasons]) => [name, Object.keys(reasons)])));
  for (const { component, attributes, blocks, reason } of seen) {
    const about = ABOUT[component][reason.name];
    const at = `${component}: ${reason.name}`;
    if (about === 'component') assert.ok(reason.attribute === undefined && reason.block === undefined, at);
    else if (about === 'block') {
      assert.equal(reason.attribute, undefined, at);
      assert.ok(blockAt(blocks, reason.block), at);
    } else {
      assert.equal(reason.attribute, about, at);
      assert.equal(reason.block, undefined, at);
      // A setting the component declares, and one that is written.
      assert.ok(Object.hasOwn(components[component].attributes, about), at);
      assert.ok(Object.hasOwn(attributes, about), at);
    }
  }
});

test('each act is one of the core\'s five, can be done to its block, and leaves its reason gone once it is done', () => {
  let acts = 0;
  for (const { component, attributes, blocks, reason } of seen) {
    const same = (one) => one.name === reason.name && one.block === reason.block;
    for (const act of reason.acts ?? []) {
      const at = `${component}: ${reason.name}: ${JSON.stringify(act)}`;
      acts += 1;
      assert.ok(Object.hasOwn(ACT_KEYS, act.act), at);
      assert.deepEqual(Object.keys(act).filter((key) => !['act', 'path', ...ACT_KEYS[act.act]].includes(key)), [], at);
      const target = act.path === undefined ? null : blockAt(blocks, act.path);
      const declared = target === null ? components[component] : components[target.name];
      if (act.act === 'set' || act.act === 'unset') {
        const setting = declared?.attributes?.[act.attribute];
        assert.ok(setting, `${at}: a setting its block declares`);
        if (act.act === 'unset') assert.ok(!setting.required, at);
        else assert.ok(setting.values ? setting.values.includes(act.value) : new RegExp(setting.pattern ?? '').test(act.value), at);
      }
      if (act.act === 'add') {
        assert.equal(declared?.body, 'blocks', `${at}: done to a container`);
        assert.ok(Object.hasOwn(ADDED, act.block), at);
        assert.ok(act.at === 'start' || act.at === 'end' || (Number.isInteger(act.at) && act.at >= 1 && act.at <= (target?.children ?? blocks).length + 1), at);
      }
      if (act.act === 'unmark') {
        assert.ok(Object.hasOwn(MARKS, act.mark), at);
        assert.ok(target && (['paragraph', 'heading', undefined].includes(target.type) || components[target.name]?.body === 'text'), `${at}: done to a block that holds text`);
      }
      if (act.act === 'level') assert.ok(target?.type === 'heading' && [2, 3, 4, 5, 6].includes(act.level), at);
      const after = done(act, { attributes, blocks });
      assert.deepEqual(componentProblems(component, after.attributes, after.blocks).filter(same), [], `${at}: the reason is gone`);
    }
  }
  assert.ok(acts > 20, `${acts} acts`);
});

test('the checks take what the core gives them and nothing more', () => {
  assert.deepEqual(componentProblems('cards').map((reason) => reason.name), ['no-headings']);
  assert.deepEqual(componentProblems('list', undefined, undefined).map((reason) => reason.name), ['no-list']);
});
