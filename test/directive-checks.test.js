// The checks a site names under `componentChecks` (src/directives/checks.js): componentProblems() on the Konzilo core's
// body model of a directive's blocks, each refusal in the editor's words and each pass. The model's shapes are the core's
// (its src/format/body.js), written out here; test/konzilo-build.test.js runs them through the core where it is at hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPONENT_LABELS, componentProblems } from '../src/directives/checks.js';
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
const directive = (name, attributes = {}, children = []) => ({ type: 'directive', element: name === 'list' ? 'list-directive' : name, name, attributes, children });
const none = (name, attributes, blocks) => assert.deepEqual(componentProblems(name, attributes, blocks), [], `${name} passes`);
const refused = (name, attributes, blocks, words) => {
  const reasons = componentProblems(name, attributes, blocks);
  assert.ok(reasons.some((reason) => words.test(reason)), `${name}: ${JSON.stringify(reasons)} names ${words}`);
};

test('a component of a site\'s own, a leaf and a section with a post list and a form in it pass', () => {
  none('a-site-own', {}, [directive('form', { name: 'contact' })]);
  for (const name of ['eyebrow', 'small', 'breadcrumbs']) none(name, {}, []);
  none('section', { surface: 'tint' }, [h(2, 'Latest'), directive('post-list', { type: 'article', presentation: 'cards' }), directive('form', { name: 'contact' }), directive('a-site-own')]);
});

test('an opening holds no heading, no gallery and at most two pictures', () => {
  none('hero', {}, [directive('breadcrumbs'), image('A logo'), directive('eyebrow'), p('A deck.'), directive('list', { type: 'actions' }, [list(item(strong(a('/go/', 'Go'))))]), directive('small'), image('A picture')]);
  refused('hero', {}, [h(2, 'A heading'), p('Words.')], /holds no heading of its own: it shows the post's title/);
  refused('hero', {}, [image('One'), p('Words.'), image('Two'), image('Three')], /at most two pictures, a logo before its text and its picture last, and this holds 3/);
  refused('hero', {}, [{ type: 'gallery', images: [image('One'), image('Two')], caption: null }], /A gallery cannot stand in it/);
});

test('a section in columns pairs one cards post list with a plain quotation, after its head', () => {
  const quote = { type: 'quote', children: [p('We stop to see what has grown.')] };
  const posts = directive('post-list', { type: 'article', number: 1, presentation: 'cards' });
  const head = [directive('eyebrow'), h(2, 'A shared garden'), p('How it grew.'), directive('list', { type: 'actions' }, [list(item(a('/garden/', 'Visit')))])];
  none('section', { body: 'columns' }, [...head, posts, quote]);
  none('section', { body: 'columns' }, [...head, quote, posts]);
  none('section', { body: 'columns' }, [posts, quote]);
  none('section', { body: 'columns' }, [image('The garden'), ...head, posts, quote]);
  for (const body of [[], [posts], [quote], [quote, quote], [posts, posts], [posts, quote, p('An extra block.')], [directive('post-list', { presentation: 'featured' }), quote], [directive('post-list'), quote], [directive('cards', {}, [h(3, 'One')]), quote], [directive('form'), quote]]) {
    refused('section', { body: 'columns' }, [...head, ...body], /one post list with presentation="cards" and one quotation, in either order, after its head/);
  }
  // With no arrangement chosen the body keeps taking any blocks the core can draw.
  none('section', {}, [...head, posts, quote, p('An extra block.')]);
});

test('a centred section stacks its parts: align="center" is refused where the layout sets them side by side', () => {
  const center = { align: 'center' };
  const form = directive('form', { name: 'contact' });
  const actions = directive('list', { type: 'actions' }, [list(item(strong(a('/plans/', 'See the plans'))))]);
  const accordion = directive('accordion', {}, [h(3, 'A question'), p('An answer.')]);
  const cards = directive('cards', {}, [h(3, 'Small'), p('For a balcony.'), h(3, 'Large'), p('For an acre.')]);
  // Stacked sections centre: a form after words or actions (rule 3), a head alone, a head over a series, no head.
  none('section', center, [h(2, 'Ready for the first bed?'), p('Tell us where you live.'), form, directive('small')]);
  none('section', center, [directive('eyebrow'), h(2, 'Ready?'), actions, form]);
  none('section', center, [h(2, 'Ready?'), directive('choice', {}, [h(3, 'Yes'), p('Good.'), h(3, 'No'), p('Fine.')])]);
  none('section', center, [h(2, 'Everything in one shed'), p('The tools, the seeds and the soil.'), actions]);
  none('section', center, [h(2, 'Plans'), p('Two sizes.'), cards]);
  none('section', center, [h(2, 'Questions'), accordion, p('Ask us another.')]);
  none('section', center, [h(2, 'Our story'), p('One.'), image('The first shed')]);
  none('section', center, [p('Words.'), p('More words.')]);
  none('section', center, [form]);
  // Side by side: a picture first, a heading with a form right after it, a head with an accordion alone or with
  // paragraphs alone, and a body in columns.
  refused('section', center, [image('A shed'), h(2, 'A shed'), p('Words.')], /^A section that begins with a picture sets the picture beside its head and body, so it cannot be centred\. Leave out align="center", or write the picture after the heading\.$/);
  refused('section', center, [image('A guide'), h(2, 'The guide'), form], /begins with a picture/);
  refused('section', center, [directive('eyebrow'), h(2, 'Write to us'), form, directive('small')], /^A section with a form right after its heading sets the form beside the heading, so it cannot be centred\. Leave out align="center", or write a paragraph between the heading and the form\.$/);
  refused('section', center, [h(2, 'Questions we hear'), p('And what we answer.'), actions, accordion], /^A section with a heading and an accordion alone sets the accordion beside the heading, so it cannot be centred\. Leave out align="center"\.$/);
  refused('section', center, [h(2, 'Questions'), accordion], /accordion alone/);
  refused('section', center, [h(2, 'Our story'), p('One.'), p('Two.')], /^A section with a heading and paragraphs alone sets the paragraphs beside the heading, so it cannot be centred\. Leave out align="center"\.$/);
  refused('section', center, [h(2, 'Our story'), p('A deck.'), actions, p('One.'), directive('small')], /paragraphs alone/);
  const quote = { type: 'quote', children: [p('We stop to see what has grown.')] };
  refused('section', { ...center, body: 'columns' }, [h(2, 'A shared garden'), directive('post-list', { type: 'article', presentation: 'cards' }), quote], /^A section with its body in columns sets its two blocks side by side, so it cannot be centred\. Leave out align="center" or body="columns"\.$/);
  // At the start edge, written or left out, every layout stands.
  none('section', { align: 'start' }, [image('A shed'), h(2, 'A shed'), p('Words.')]);
  none('section', {}, [h(2, 'Our story'), p('One.'), p('Two.')]);
});

// A call to action (issue #51; directives.md, A call to action): CTA Band draws an eyebrow and the heading over one short
// paragraph, and the actions beside them, so it takes nothing else and stands neither in columns nor centred.
test('a call to action holds an eyebrow, its heading, at most one paragraph and its actions, in that order, and is neither in columns nor centred', () => {
  const cta = { type: 'cta' };
  const actions = directive('list', { type: 'actions' }, [list(item(strong(a('/contact/', 'Book a visit'))), item(a('/plans/', 'See the plans')))]);
  none('section', cta, [h(2, 'Ready for the first bed?'), p('We visit your garden at no cost.'), actions]);
  none('section', cta, [directive('eyebrow'), h(2, 'Ready?'), actions]);
  none('section', { ...cta, surface: 'accent', anchor: 'visit', align: 'start' }, [h(2, 'Ready?'), actions]);
  // Its first heading is its heading, at any level a body takes.
  for (const level of [3, 4, 5, 6]) {
    none('section', cta, [h(level, 'Ready?'), actions]);
    none('section', cta, [directive('eyebrow'), h(level, 'Ready for the first bed?'), p('We visit your garden at no cost.'), actions]);
  }
  const words = (what) => new RegExp(`^A call to action holds an eyebrow, its heading, one short paragraph and its actions, in that order, and ${what} has no place in it, so it would be drawn out of place among its words\\. Put it in a section of its own\\.$`);
  refused('section', cta, [h(2, 'Ready?'), p('One.'), p('Two.'), actions], words('the paragraph “Two\\.”'));
  refused('section', cta, [p('Before.'), h(2, 'Ready?'), actions], words('the paragraph “Before\\.”'));
  refused('section', cta, [image('A bed'), h(2, 'Ready?'), actions], words('the picture “A bed”'));
  refused('section', cta, [directive('eyebrow'), directive('eyebrow'), h(2, 'Ready?'), actions], words('an eyebrow'));
  refused('section', cta, [h(2, 'Ready?'), actions, directive('small')], words('the small print'));
  refused('section', cta, [h(2, 'Ready?'), actions, actions], words('a second styled list of actions'));
  refused('section', cta, [h(2, 'Ready?'), directive('form', { name: 'visit' }), actions], words('the form'));
  refused('section', cta, [h(2, 'Ready?'), directive('cards', {}, [h(3, 'One')]), actions], words('the cards'));
  refused('section', cta, [h(2, 'Ready?'), list(item('One')), actions], words('a list'));
  refused('section', cta, [h(2, 'Ready?'), h(3, 'More'), actions], words('the heading “More”'));
  refused('section', cta, [h(4, 'Ready?'), h(2, 'More'), actions], words('the heading “More”'));
  refused('section', cta, [p('We visit your garden.'), actions], /^A call to action has a heading, and this has none, so its words would stand without one\.$/);
  refused('section', cta, [h(2, 'Ready?'), p('We visit your garden.')], /^A call to action ends with its actions, a styled list of actions, and this has none, so it would call for nothing\.$/);
  refused('section', { ...cta, body: 'columns' }, [h(2, 'Ready?'), actions], /^A call to action sets its actions beside its words already, so its body cannot be in columns\. Leave out body="columns" or type="cta"\.$/);
  refused('section', { ...cta, align: 'center' }, [h(2, 'Ready?'), actions], /^A call to action sets its actions beside its words, so it cannot be centred\. Leave out align="center" or type="cta"\.$/);
  // A directive is named by its label, as components.json gives it.
  for (const [name, { label }] of Object.entries(components)) assert.equal(COMPONENT_LABELS[name] ?? name, label.toLowerCase(), name);
  // Only its own reasons: a call to action in columns is not also told what columns hold.
  assert.equal(componentProblems('section', { ...cta, body: 'columns' }, [h(2, 'Ready?'), actions]).length, 1);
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

test('a styled list holds one Markdown list, of the form its type asks', () => {
  refused('list', {}, [p('Only words.')], /holds one Markdown list, and this holds none/);
  refused('list', {}, [list(item('One')), list(item('Two'))], /holds one Markdown list, and this holds 2/);
  none('list', { markers: 'v' }, [p('An intro.'), list(item('One')), p('An outro.')]);
  // Actions: each a link alone, the main one in bold, at most one.
  none('list', { type: 'actions' }, [list(item(strong(a('/one/', 'One'))), item(a('/two/', 'Two')))]);
  refused('list', { type: 'actions' }, [list(item(['See ', a('/one/', 'one')]))], /is one link and nothing else, in bold for the main action, and “See one” is not/);
  refused('list', { type: 'actions' }, [list(item(strong(a('/one/', 'One'))), item(strong(a('/two/', 'Two'))))], /at most one main action, the one link in bold, and this has 2/);
  refused('list', { type: 'actions' }, [list(item(a('/one/', 'One'), list(item('Below'))))], /is one link and nothing else/);
  // Values and descriptions: each with its value or description under it.
  none('list', { type: 'values' }, [list(item('Opening hours', list(item('8–17'))))]);
  refused('list', { type: 'values' }, [list(item('Opening hours'))], /Each label in a styled list of values has its value under it, as a list inside the item, and “Opening hours” has none/);
  refused('list', { type: 'description' }, [list(item('A term'))], /Each term in a styled list of descriptions has its description under it/);
  // Logos: a picture, or a picture that is a link.
  none('list', { type: 'logos' }, [p('Trusted by'), list(item(image('A name')), item(a('https://example.com/', image('Another'))))]);
  refused('list', { type: 'logos' }, [list(item('A name'))], /Each logo in a styled list of logos is one picture, or one picture that is a link, and “A name” is not/);
});

// A list's logos in colours of its own (issue #52): `colors` decides a list of logos' colours, and any other list has no
// logos for it to decide, so it would be dropped. Its value the core checks by the declaration.
test('a styled list takes colors with the type logos alone', () => {
  const logos = [list(item(image('A name')))];
  for (const colors of ['one', 'own']) none('list', { type: 'logos', colors }, logos);
  for (const type of [undefined, 'actions', 'values', 'description', 'figures']) {
    const attributes = { ...(type ? { type } : {}), colors: 'own' };
    const blocks = type === 'actions' ? [list(item(a('/one/', 'One')))] : type === 'values' || type === 'description' ? [list(item('A label', list(item('A value'))))] : type === 'figures' ? [list(item([strong('1'), ' one']))] : [list(item('One'))];
    assert.deepEqual(componentProblems('list', attributes, blocks), ['Only a styled list of logos takes colours, so colors="own" would be dropped. Leave it out, or make the list\'s type logos.'], String(type));
  }
  // Refused beside the list's other faults, not in their place.
  assert.equal(componentProblems('list', { colors: 'one' }, [p('Only words.')]).length, 2);
});

test('a styled list of figures: each item a value in bold, its words after it, and at most one note under it', () => {
  none('list', { type: 'figures' }, [p('In numbers'), list(item([strong('120'), ' gardens planted']), item([strong('15'), ' years in the trade'], list(item('Since the first bed in 2011.'))))]);
  const how = /Each figure in a styled list of figures begins with its value in bold, its words after it, and at most one note under it, written as an item inside it, and “120 gardens planted” does not begin with its value in bold\./;
  refused('list', { type: 'figures' }, [list(item('120 gardens planted'))], how);
  refused('list', { type: 'figures' }, [list(item(['Planted ', strong('120'), ' gardens']))], /and “Planted 120 gardens” does not begin with its value in bold/);
  refused('list', { type: 'figures' }, [list(item(strong('120')))], /and “120” has no words after its value/);
  refused('list', { type: 'figures' }, [list(item([strong('15'), ' years'], list(item('One note.'), item('Another.'))))], /and “15 years” has 2 notes/);
  refused('list', { type: 'figures' }, [list(item([strong('15'), ' years'], list(item('A note', list(item('Below it.'))))))], /and “15 years” has a list under its note/);
  // The reasons name each item they refuse, once.
  assert.equal(componentProblems('list', { type: 'figures' }, [list(item('One'), item([strong('2'), ' two']), item('Three'))]).length, 2);
});

test('a form begins its items at headings: cards, an accordion, tabs, a table of contents and a choice', () => {
  refused('cards', {}, [p('Only words.')], /Cards begin at their headings, each card at one, and these have none/);
  refused('accordion', {}, [p('Only words.')], /An accordion's items begin at their headings/);
  refused('tabs', {}, [], /Tabs begin at their headings/);
  refused('toc', {}, [p('A label')], /A table of contents lists the headings that follow its label, and this has none/);
  refused('choice', {}, [p('A question?')], /A choice's answers begin at their headings/);
  refused('choice', {}, [p('A question?'), h(3, 'Yes'), p('Then.')], /A choice offers at least two answers, each at a heading, and this offers one/);
  none('choice', {}, [p('A question?'), h(3, 'Yes'), h(4, 'Then'), p('Words.'), h(3, 'No')]);
  // A table of contents takes its label alone before its first heading.
  none('toc', {}, [p('In depth'), h(3, 'One'), h(3, 'Two')]);
  refused('toc', {}, [p('In depth'), p('More words'), h(3, 'One')], /takes one paragraph before its first heading, its label, and nothing else there/);
  refused('toc', {}, [list(item('One')), h(3, 'One')], /takes one paragraph before its first heading/);
});

test('cards: those that lead on are links as a whole, symbols need pictures, and steps take no picture or symbol', () => {
  none('cards', { type: 'navigation' }, [p('Where next'), h(3, a('/a/', 'A page')), p('Its text.'), h(3, a('/b/', 'Another'))]);
  refused('cards', { type: 'navigation' }, [h(3, 'A page'), p('Its text.')], /has a link for its whole heading, and the card “A page” has not/);
  refused('cards', { type: 'navigation' }, [h(3, a('/a/', 'A'), ' and more'), p('Its text.')], /has a link for its whole heading, and the card “A and more” has not/);
  refused('cards', { type: 'navigation' }, [h(3, a('/a/', 'A page')), p('See ', a('/b/', 'also'))], /has its heading as its only link, and the card “A page” has another/);
  // Cards that lead on are link cards, drawn with no number, sign or mark, so any markers are refused, once, and not as
  // steps, which they are never drawn as.
  const leading = [h(3, a('/a/', 'A page')), p('Its text.'), h(3, a('/b/', 'Another'))];
  for (const markers of ['heading', '1.', 'v']) {
    assert.deepEqual(componentProblems('cards', { type: 'navigation', markers }, leading), [`Cards that lead on take no markers: each is a link card with its arrow, so markers="${markers}" would be dropped. Leave out the markers, or the type.`]);
  }
  assert.deepEqual(componentProblems('cards', { type: 'navigation', markers: '1', symbol: 'item' }, [h(3, a('/a/', 'A page')), image('A')]), ['Cards that lead on take no markers: each is a link card with its arrow, so markers="1" would be dropped. Leave out the markers, or the type.']);
  assert.deepEqual(componentProblems('cards', { type: 'navigation', markers: 'heading' }, [h(3, a('/a/', 'A page')), image('A')]).length, 1);
  // A symbol for every card, written before its heading or after it.
  none('cards', { symbol: 'item' }, [h(3, 'One'), image('One'), h(3, 'Two'), image('Two')]);
  none('cards', { symbol: 'heading' }, [image('One'), h(3, 'One'), p('Text.'), image('Two'), h(3, 'Two')]);
  none('cards', { symbol: 'item' }, [image('One'), h(3, 'One'), p('Text.'), image('Two'), h(3, 'Two'), p('Text.'), image('Three'), h(3, 'Three'), p('Text.')]);
  refused('cards', { symbol: 'item' }, [h(3, 'One'), image('One'), h(3, 'Two'), p('Text.')], /shows its picture as a symbol here, and the card “Two” has no picture/);
  refused('cards', { markers: '1', picture: 'behind' }, [h(3, 'One')], /Numbered cards are drawn as steps, which take no picture behind and no symbol/);
  refused('cards', { markers: 'a)', symbol: 'item' }, [h(3, 'One'), image('One')], /Numbered cards are drawn as steps/);
  none('cards', { markers: 'v', symbol: 'item' }, [h(3, 'One'), image('One')]);
});

test('people\'s cards: each a person, its name no link, with no markers, picture behind or symbol', () => {
  none('cards', { type: 'people' }, [p('Our team'), image('Anna'), h(3, 'Anna Lind'), p('Head gardener'), p(a('mailto:anna@example.com', 'anna@example.com')), p(a('tel:+442079460000', '+44 20 7946 0000')), h(3, 'Erik Berg'), p('Designer')]);
  refused('cards', { type: 'people' }, [h(3, a('/anna/', 'Anna Lind')), p('Head gardener')], /^A person's name is not a link, and the card “Anna Lind” has one, which would stand in its heading and not lead from the card\. Write the link as a paragraph of its own under the name: an email address or a phone number is drawn as a contact\.$/);
  refused('cards', { type: 'people' }, [h(3, 'Anna ', a('/lind/', 'Lind'))], /the card “Anna Lind” has one/);
  refused('cards', { type: 'people', markers: '1.' }, [h(3, 'Anna Lind')], /^People's cards take no markers: a person's card has no number or mark, so markers="1\." would be dropped\. Leave it out\.$/);
  refused('cards', { type: 'people', picture: 'behind' }, [h(3, 'Anna Lind'), image('Anna')], /^People's cards show each picture as a portrait above the name, so picture="behind" would be dropped\. Leave it out\.$/);
  refused('cards', { type: 'people', symbol: 'item' }, [h(3, 'Anna Lind'), image('Anna')], /^People's cards show each picture as a portrait, not as a symbol, so symbol="item" would be dropped\. Leave it out\.$/);
  // A numbering is refused once, for people, and not as steps, which people's cards are never drawn as.
  assert.deepEqual(componentProblems('cards', { type: 'people', markers: '1', symbol: 'heading' }, [h(3, 'Anna Lind'), image('Anna')]), [
    'People\'s cards take no markers: a person\'s card has no number or mark, so markers="1" would be dropped. Leave it out.',
    'People\'s cards show each picture as a portrait, not as a symbol, so symbol="heading" would be dropped. Leave it out.',
  ]);
});

test('a timeline marked by its headings takes no picture behind, no symbol and no picture in a step', () => {
  none('cards', { markers: 'heading' }, [p('From a bed to a business'), h(3, '2011'), p('The first bed.'), h(3, '2019'), p('The greenhouse.')]);
  refused('cards', { markers: 'heading', picture: 'behind' }, [h(3, '2011')], /^Steps marked by their headings take no picture behind and no symbol, which would be left out\. Leave out the picture and the symbol, or the markers\.$/);
  refused('cards', { markers: 'heading', symbol: 'heading' }, [h(3, '2011'), image('A bed')], /^Steps marked by their headings take no picture behind and no symbol/);
  assert.deepEqual(componentProblems('cards', { markers: 'heading' }, [h(3, '2011'), image('A bed'), p('The first bed.'), h(3, '2019'), { type: 'gallery', images: [image('One'), image('Two')], caption: null }, h(3, '2024'), p('Words.')]), [
    'A step marked by its heading holds words and no picture, and the step “2011” has one, which would stand among the words with no place of its own. Leave out the picture, or the markers to draw cards.',
    'A step marked by its heading holds words and no picture, and the step “2019” has one, which would stand among the words with no place of its own. Leave out the picture, or the markers to draw cards.',
  ]);
});

test('the checks take what the core gives them and nothing more', () => {
  assert.deepEqual(componentProblems('cards'), ['Cards begin at their headings, each card at one, and these have none.']);
  assert.deepEqual(componentProblems('list', undefined, undefined), ['A styled list holds one Markdown list, and this holds none.']);
});
