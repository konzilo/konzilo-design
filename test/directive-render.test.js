// The directive components' renderer (src/directives/render/): each directive's Markdown, read as the Konzilo core reads
// it into the tree it hands a component, drawn as docs/spec/directives.md writes it, the marks of the live preview kept,
// ids unique, Surfaces by their ground, a section's body taken from its slot as the core draws it. The core itself is not
// read here (test/helpers/konzilo-body.js models it); test/konzilo-build.test.js builds with the real core where it is at hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToHast } from 'satteri';
import { bodyHtml, renderBody, renderMarkdown, testDesign, treeOf } from './helpers/konzilo-body.js';
import { render } from './helpers/render.js';
import { pageContext, designPage, contextOf } from '../src/directives/render/context.js';
import { DIRECTIVES, blockSlots, groupEyebrows, raisedHtml, renderDirective, withMark } from '../src/directives/render/render.js';
import { toHtml } from '../src/directives/render/html.js';
import { topElements } from '../src/directives/render/scan.js';
import { iconHtml } from '../src/directives/icons.js';
import { seriesPicture } from '../src/konzilo/images.js';
import components from '../src/directives/components.json' with { type: 'json' };

const md = String.raw;
// The core's levels, the page's own hidden, as a type's setting leaves it by default.
const TRAIL = [{ name: 'Home', href: '/' }, { name: 'Guides', href: '/guides/' }, { name: 'Planning a garden', href: '/guides/planning/', hidden: true }];
// HTML without the white space Astro leaves between a body's blocks.
const tight = (html) => html.replace(/>\s+</g, '><').trim();
const unmarked = (html) => html.replace(/ data-konzilo-block="[^"]*"/g, '');
// HTML with each start tag's attributes in one order, for HTML written by Astro, which keeps the order it is given.
const sortedAttributes = (html) => html.replace(/<([a-z][a-z0-9]*)((?:\s[^>]*)?)>/g, (_, name, attributes) => `<${name}${[...attributes.matchAll(/\s([^\s=]+)(="[^"]*")?/g)].map((match) => ` ${match[1]}${match[2] ?? ''}`).sort().join('')}>`);
const ids = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
// A body's Markdown drawn as a page draws it, with the page's context.
const page = (markdown, options = {}) => renderMarkdown(markdown, { breadcrumbs: TRAIL, ...options });
// A part of the page's HTML, from the first element of a class to its end.
function part(html, selector) {
  const element = topElementsDeep(html).find((one) => (one.attributes.class ?? '').split(/\s+/).includes(selector));
  assert.ok(element, `no .${selector} in ${html.slice(0, 200)}`);
  return html.slice(element.start, element.end);
}
function topElementsDeep(html, offset = 0) {
  return topElements(html).flatMap((element) => {
    const inner = html.slice(element.open.end, element.end - element.name.length - 3);
    return [{ ...element, start: element.start + offset, end: element.end + offset }, ...topElementsDeep(inner, offset + element.open.end)];
  });
}

test('the renderer draws the twelve directives components.json declares, and no other', () => {
  assert.deepEqual([...DIRECTIVES].sort(), Object.keys(components).sort());
  const ctx = pageContext({ design: testDesign(), title: 'A title' });
  assert.throws(() => renderDirective('post-list', {}, { type: 'root', children: [] }, ctx), /draws no directive post-list/);
});

test('a section in columns keeps the core\'s post list, quotation and source in its slot, with the preview\'s marks', () => {
  const markdown = md`:::section{body="columns" surface="tint" anchor="courtyard"}

::eyebrow[Case study]

## A courtyard made for growing

A garden for the people around it.

::post-list{type="article" number="1" presentation="cards"}

> We stop to see what has grown.
>
> <cite>A. Gardener, resident</cite>

:::`;
  const ordinary = page(markdown);
  assert.match(ordinary, /^<section class="kn-band kn-section" id="courtyard" data-kn-surface="tint" data-kn-body="columns">/);
  assert.match(ordinary, /<header class="kn-section-head">.*<h2[^>]*>A courtyard made for growing<\/h2>.*<p class="kn-heading-group-deck"[^>]*>A garden for the people around it\.<\/p>.*<\/header>/s);
  assert.match(ordinary, /<div class="kn-section-body kn-body-text"><div class="test-post-list" data-presentation="cards"><\/div>\s*<blockquote>\s*<p>We stop to see what has grown\.<\/p>\s*<p><cite>A\. Gardener, resident<\/cite><\/p>\s*<\/blockquote><\/div>/);
  const preview = page(markdown, { preview: true });
  assert.equal(tight(unmarked(preview)), tight(ordinary));
  for (const [element, mark] of [['section', '0'], ['h2', '0.1'], ['div class="test-post-list"', '0.3'], ['blockquote', '0.4']]) {
    assert.match(preview, new RegExp(`<${element}[^>]*data-konzilo-block="${mark.replaceAll('.', '\\.')}"`), element);
  }
  assert.doesNotMatch(page(markdown.replace('body="columns" ', '')), /data-kn-body/);
});

test('a section with align="center" says so on its band, and one at the start edge writes nothing', () => {
  const markdown = md`:::section{align="center" surface="brand"}

## Ready for the first bed?

Tell us where you live, and we will send what grows there.

::form{name="start"}

:::`;
  assert.match(page(markdown), /^<section class="kn-band kn-section" data-kn-surface="brand" data-kn-align="center"><div class="kn-band-content"><header class="kn-section-head">/);
  // The core hands a section its default, start, where the editor writes none.
  for (const start of [markdown.replace('align="center" ', ''), markdown.replace('"center"', '"start"')]) {
    assert.match(page(start), /^<section class="kn-band kn-section" data-kn-surface="brand"><div class="kn-band-content">/);
  }
});

// A call to action (issue #51; directives.md, A call to action): CTA Band's markup, on the section's Surface and with its
// anchor, the eyebrow and heading in a heading group over the one paragraph, and the actions after them, every mark kept.
test('a section of the type cta is CTA Band: its eyebrow, heading and paragraph as its text, its actions at the end side, every mark kept', async () => {
  const markdown = md`::::section{type="cta" surface="accent" anchor="visit"}

::eyebrow[No cost]

## Ready for the first bed?

We visit your garden at no cost.

:::list{type="actions"}

- **[Book a visit](/contact/)**
- [See the plans](/plans/)

:::

::::`;
  const html = page(markdown);
  assert.equal(tight(html), [
    '<section class="kn-band kn-cta-band" id="visit" data-kn-surface="accent"><div class="kn-band-content kn-cta-band-content">',
    '<div class="kn-cta-band-text"><hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">No cost</p><h2 class="kn-heading-group-heading" data-kn-type="heading-3" id="ready-for-the-first-bed">Ready for the first bed?</h2></hgroup><p>We visit your garden at no cost.</p></div>',
    '<div class="kn-cta-band-actions"><ul class="kn-actions" role="list"><li><a class="kn-action" href="/contact/" data-kn-main>Book a visit</a></li><li><a class="kn-action" href="/plans/">See the plans</a></li></ul></div>',
    '</div></section>',
  ].join(''));
  const preview = page(markdown, { preview: true });
  assert.equal(unmarked(preview), html);
  for (const [element, mark] of [['section', '0'], ['p class="kn-heading-group-eyebrow"', '0.0'], ['h2', '0.1'], ['p', '0.2'], ['ul class="kn-actions"', '0.3.0']]) {
    assert.match(preview, new RegExp(`<${element}[^>]*data-konzilo-block="${mark.replaceAll('.', '\\.')}"`), element);
  }
  // CTA Band writes the same, given the same words, its actions in its slot; it gives its heading no id.
  const actions = /<ul class="kn-actions"[\s\S]*?<\/ul>/.exec(html)[0];
  const band = await render('CtaBand', { id: 'visit', surface: 'accent', eyebrow: 'No cost', heading: 'Ready for the first bed?', text: 'We visit your garden at no cost.' }, { default: actions });
  assert.equal(sortedAttributes(tight(band)), sortedAttributes(tight(html).replace(' id="ready-for-the-first-bed"', '')));
  // It asks the core for no slot where all it holds has its place: it draws that from its tree.
  const ctx = pageContext({ design: testDesign(), title: 'T', warn: () => {} });
  assert.deepEqual(blockSlots('section', { type: 'cta' }, treeOf(markdown).content, ctx), []);
  // On the page, with no eyebrow and no paragraph, and the section's anchor winning over its heading's id of that name.
  assert.equal(tight(page(md`::::section{type="cta" anchor="ready"}

## Ready

:::list{type="actions"}

- [Write to us](/contact/)

:::

::::`)), '<section class="kn-band kn-cta-band" id="ready"><div class="kn-band-content kn-cta-band-content"><div class="kn-cta-band-text"><hgroup class="kn-heading-group"><h2 class="kn-heading-group-heading" data-kn-type="heading-3">Ready</h2></hgroup></div><div class="kn-cta-band-actions"><ul class="kn-actions" role="list"><li><a class="kn-action" href="/contact/">Write to us</a></li></ul></div></div></section>');
});

test('a call to action draws its heading alike at every level a body takes, the element as written', () => {
  const written = (marks) => md`::::section{type="cta" surface="accent" anchor="visit"}

::eyebrow[No cost]

${marks} Ready for the first bed?

We visit your garden at no cost.

:::list{type="actions"}

- **[Book a visit](/contact/)**
- [See the plans](/plans/)

:::

::::`;
  const second = page(written('##'));
  for (const level of [3, 4, 5, 6]) {
    const warnings = [];
    const html = page(written('#'.repeat(level)), { warn: (message) => warnings.push(message) });
    assert.match(html, new RegExp(`<h${level} class="kn-heading-group-heading" data-kn-type="heading-3" id="ready-for-the-first-bed">Ready for the first bed\\?</h${level}>`));
    assert.equal(html.replaceAll(`h${level}`, 'h2'), second, `h${level}`);
    assert.deepEqual(warnings, [], `h${level}`);
    // In the live preview its heading keeps its block's mark, and it asks the core for no slot.
    assert.match(page(written('#'.repeat(level)), { preview: true }), new RegExp(`<h${level}[^>]*data-konzilo-block="0\\.1"`));
    const ctx = pageContext({ design: testDesign(), title: 'T', warn: () => {} });
    assert.deepEqual(blockSlots('section', { type: 'cta' }, treeOf(written('#'.repeat(level))).content, ctx), []);
  }
});

test('a call to action draws its words as written, with no warning: no heading, no actions, and any block among its words', () => {
  const warnings = [];
  const drawn = (markdown) => tight(page(markdown, { warn: (message) => warnings.push(message) }));
  const actions = ':::list{type="actions"}\n\n- [Write to us](/contact/)\n\n:::';
  const band = (text, buttons = '<div class="kn-cta-band-actions"><ul class="kn-actions" role="list"><li><a class="kn-action" href="/contact/">Write to us</a></li></ul></div>') => `<section class="kn-band kn-cta-band"><div class="kn-band-content kn-cta-band-content"><div class="kn-cta-band-text">${text}</div>${buttons}</div></section>`;
  const group = '<hgroup class="kn-heading-group"><h2 class="kn-heading-group-heading" data-kn-type="heading-3" id="ready">Ready?</h2></hgroup>';
  assert.equal(drawn(`::::section{type="cta"}\n\nWe visit your garden.\n\n${actions}\n\n::::`), band('<p>We visit your garden.</p>'));
  assert.equal(drawn('::::section{type="cta"}\n\n## Ready?\n\nWe visit your garden.\n\n::::'), band(`${group}<p>We visit your garden.</p>`, ''));
  assert.equal(drawn(`::::section{type="cta"}\n\nBefore.\n\n## Ready?\n\nWe visit your garden.\n\nA second paragraph.\n\n### More\n\n${actions}\n\n::::`),
    band(`<p>Before.</p>${group}<p>We visit your garden.</p><p>A second paragraph.</p><h3 id="more">More</h3>`));
  assert.deepEqual(warnings, []);
});

test('a call to action written otherwise than the check takes is drawn with a warning: a block after its actions before them, columns and centring left out', () => {
  const warnings = [];
  const html = page(md`::::section{type="cta" align="center" body="columns"}

## Ready?

We visit your garden.

:::list{type="actions"}

- [Write to us](/contact/)

:::

::small[No strings attached.]

::::`, { warn: (message) => warnings.push(message) });
  assert.match(tight(html), /^<section class="kn-band kn-cta-band"><div class="kn-band-content kn-cta-band-content"><div class="kn-cta-band-text"><hgroup class="kn-heading-group"><h2[^>]*>Ready\?<\/h2><\/hgroup><p>We visit your garden\.<\/p><p class="kn-fine-print" data-kn-type="small">No strings attached\.<\/p><\/div><div class="kn-cta-band-actions">/);
  assert.deepEqual(warnings, [
    'a :::section of the type cta holds a block after its actions; it is drawn among its words, before them',
    'a :::section of the type cta stands neither in columns nor centred, since its actions stand beside its words; it is drawn at the start edge, in one row',
  ]);
  // A block among its words that the tree holds only as the core's plain rendering stands there as any item's block
  // does, through its slot where it is a form, a post list, a component or a picture: the core draws it.
  const stray = md`::::section{type="cta"}

## Go

One

::form{name="contact"}

:::list{type="actions"}

- [Write to us](/contact/)

:::

::::`;
  const ctx = pageContext({ design: testDesign(), title: 'T', warn: () => {} });
  assert.deepEqual(blockSlots('section', { type: 'cta' }, treeOf(stray).content, ctx).map((slot) => slot.name), ['block-2']);
});

test('the serialiser writes the core\'s tree as HTML: classes, labels, data and aria, booleans, SVG, void elements, a template\'s content and escaping', () => {
  const html = '<p class="a b" data-konzilo-block="1.2" aria-label="x &amp; y" tabindex="0">A &lt;b&gt; &amp; <b>c</b><br>d</p><label for="q">L</label><details open name="n"><summary>S</summary></details><svg viewBox="0 0 24 24" stroke-width="2" class="i"><path d="M1"></path></svg><template><iframe src="https://example.com/e" allowfullscreen title="v"></iframe></template><img src="a.webp" srcset="a.webp 1x, b.webp 2x" sizes="100vw" width="10" height="20" loading="lazy" decoding="async" alt=""><input type="checkbox" checked disabled><a href="x" rel="prev next">A</a>';
  const written = toHtml(htmlToHast(html, { fragment: true }));
  assert.equal(written, '<p class="a b" data-konzilo-block="1.2" aria-label="x &amp; y" tabindex="0">A &lt;b&gt; &amp; <b>c</b><br>d</p><label for="q">L</label><details open name="n"><summary>S</summary></details><svg viewBox="0 0 24 24" stroke-width="2" class="i"><path d="M1"></path></svg><template><iframe src="https://example.com/e" allowfullscreen title="v"></iframe></template><img src="a.webp" srcset="a.webp 1x, b.webp 2x" sizes="100vw" width="10" height="20" loading="lazy" decoding="async" alt><input type="checkbox" checked disabled><a href="x" rel="prev next">A</a>');
  // hast's own form of a template, its content apart, is written too.
  assert.equal(toHtml({ type: 'element', tagName: 'template', properties: {}, children: [], content: { type: 'root', children: [{ type: 'text', value: 'kept' }] } }), '<template>kept</template>');
});

test('a hero draws the post\'s title, its trail, logo, eyebrow, deck, actions and small print, and its picture by the design', () => {
  const markdown = md`::::hero{surface="tint"}

::breadcrumbs

![Example Gardens](/media/logo.svg)

::eyebrow[A guide]

Start small and let the beds **widen** year by year.

:::list{type="actions"}

- **[Get started](/start/)**
- [Read more](/more/)

:::

::small[Free for the first month.]

![Raised beds in the spring](/media/beds.webp)

::::`;
  const beside = page(markdown, { design: testDesign({ hero: { picture: 'end', h1: 'hero', type: 'heading-1', height: 'two-thirds', place: 'center', align: 'start' } }) });
  assert.equal(tight(unmarked(beside).replace(iconHtml('house', 'kn-breadcrumbs-house'), '<house>')), [
    '<section class="kn-band kn-hero" data-kn-surface="tint" data-kn-picture="end" data-kn-height="two-thirds"><div class="kn-band-content kn-hero-content"><div class="kn-hero-text">',
    '<nav class="kn-breadcrumbs" aria-label="Breadcrumb" data-kn-type="small" data-kn-separator="slash" data-kn-home="word" data-kn-current="true" data-kn-narrow="trail"><ol role="list"><li><a href="/"><house><span class="kn-breadcrumbs-label">Home</span></a></li><li><span class="kn-breadcrumbs-separator" aria-hidden="true"></span><a href="/guides/"><span class="kn-breadcrumbs-label">Guides</span></a></li><li><span class="kn-breadcrumbs-separator" aria-hidden="true"></span><span aria-current="page">Planning a garden</span></li></ol></nav>',
    '<span class="kn-logo kn-one-color" style="--kn-one-color-shape: url(&quot;/media/logo.svg&quot;)"><img class="kn-hero-logo" src="/media/logo.svg" alt="Example Gardens" loading="eager"></span>',
    '<hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">A guide</p><h1 class="kn-heading-group-heading" data-kn-type="heading-1">Planning a garden</h1><p class="kn-heading-group-deck" data-kn-type="lead">Start small and let the beds <strong>widen</strong> year by year.</p></hgroup>',
    '<ul class="kn-actions" role="list"><li><a class="kn-action" href="/start/" data-kn-main>Get started</a></li><li><a class="kn-action" href="/more/">Read more</a></li></ul>',
    '<p class="kn-fine-print" data-kn-type="small">Free for the first month.</p>',
    '</div><div class="kn-hero-media"><img src="/media/beds.webp" alt="Raised beds in the spring" loading="eager"></div></div></section>',
  ].join(''));

  // The design's picture behind: the picture's Surface for both, its picture the band's, after its content.
  const behind = page(markdown, { design: testDesign({ hero: { picture: 'behind', overlay: 'dark' } }) });
  assert.match(behind, /^<section class="kn-band kn-hero" data-kn-surface="picture-dark"[^>]*>/);
  // No style but the logo's shape, a one-colour picture's (issue #9).
  assert.deepEqual([...behind.matchAll(/\sstyle="([^"]*)"/g)].map(([, value]) => value), ['--kn-one-color-shape: url(&quot;/media/logo.svg&quot;)']);
  assert.match(unmarked(behind), /<\/div><\/div><img class="kn-band-picture" src="\/media\/beds\.webp" alt="Raised beds in the spring" loading="eager"><\/section>\s*$/);
  assert.doesNotMatch(behind, /kn-hero-media/);
  // Left out, the surface is the design's; the design's none is no Surface at all.
  const own = md`::::hero

Words.

::::`;
  assert.match(page(own, { design: testDesign({ hero: { surface: 'raised', picture: 'none' } }) }), /^<section class="kn-band kn-hero" data-kn-surface="raised"/);
  assert.match(page(own, { design: testDesign({ hero: { surface: 'none', picture: 'none' } }) }), /^<section class="kn-band kn-hero"(?! data-kn-surface)/);
  assert.doesNotMatch(page(md`::::hero{surface="page"}

Words.

::::`), /data-kn-surface/);
  // A design with no side for the picture puts it at Hero's default side, since chosen content is never dropped.
  assert.match(page(markdown, { design: testDesign({ hero: { picture: 'none' } }) }), /data-kn-picture="end"/);
  // The H1 under the hero: the hero's heading is a plain paragraph in a plain block.
  assert.match(page(own, { design: testDesign({ hero: { h1: 'below', type: 'display', picture: 'none' } }) }), /<div class="kn-heading-group"><p class="kn-heading-group-heading" data-kn-type="display">Planning a garden<\/p><p class="kn-heading-group-deck" data-kn-type="lead">Words\.<\/p><\/div>/);
  // A hero needs the post's title, which only the page's template knows.
  assert.throws(() => renderMarkdown(own, { title: undefined }), /designPage\(Astro, \{ title \}\)/);
});

test('a hero takes the height its editor writes, and the design\'s where none is written', () => {
  const design = testDesign({ hero: { picture: 'none', height: 'two-thirds' } });
  const opening = (attributes) => page(`::::hero${attributes}\n\nWords.\n\n::::`, { design });
  assert.match(opening(''), /^<section class="kn-band kn-hero" data-kn-height="two-thirds"[ >]/);
  assert.match(opening('{height="full"}'), /^<section class="kn-band kn-hero" data-kn-height="full"[ >]/);
  assert.match(opening('{height="third" surface="tint"}'), /^<section class="kn-band kn-hero" data-kn-surface="tint" data-kn-height="third"[ >]/);
  // A value the core would have refused never reaches the stylesheet as a height it has no rule for.
  assert.match(opening('{height="tall"}'), /^<section class="kn-band kn-hero" data-kn-height="two-thirds"[ >]/);
});

test('a section draws its media, its head and its body by the six rules\' groups, and its own id wins over its heading\'s', () => {
  const html = page(md`:::::section{surface="tint" anchor="plans"}

![A shed with tools](/media/shed.webp)

![Award one](/media/award-1.svg)

![Award two](/media/award-2.svg)

::eyebrow[Tools]

## Plans

Everything in one shed, the tools, the seeds and the soil, delivered at once to your door in spring.

:::list{type="actions"}

- **[See the plans](/plans/)**

:::

Each shed holds what a garden of its size needs.

::::cards

### Small

For a balcony.

### Large

For an acre.

::::

:::::`);
  assert.equal(tight(html), [
    '<section class="kn-band kn-section" id="plans" data-kn-surface="tint"><div class="kn-band-content">',
    '<div class="kn-section-media"><img class="kn-section-picture" src="/media/shed.webp" alt="A shed with tools"><ul class="kn-section-badges" role="list"><li><img src="/media/award-1.svg" alt="Award one"></li><li><img src="/media/award-2.svg" alt="Award two"></li></ul></div>',
    '<header class="kn-section-head"><hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">Tools</p><h2 class="kn-heading-group-heading" data-kn-type="heading-2">Plans</h2><p class="kn-heading-group-deck" data-kn-type="lead" data-kn-deck="long">Everything in one shed, the tools, the seeds and the soil, delivered at once to your door in spring.</p></hgroup><ul class="kn-actions" role="list"><li><a class="kn-action" href="/plans/" data-kn-main>See the plans</a></li></ul></header>',
    '<div class="kn-section-body kn-body-text"><p>Each shed holds what a garden of its size needs.</p><div class="kn-card-grid kn-cards"><article class="kn-card"><h3 class="kn-card-heading" data-kn-type="heading-5" id="small">Small</h3><p class="kn-card-text" data-kn-type="small">For a balcony.</p></article><article class="kn-card"><h3 class="kn-card-heading" data-kn-type="heading-5" id="large">Large</h3><p class="kn-card-text" data-kn-type="small">For an acre.</p></article></div></div>',
    '</div></section>',
  ].join(''));
  // No head without its heading; eyebrows then are labels in the body.
  const loose = page(md`:::section

::eyebrow[Note]

Words only.

:::`);
  assert.equal(tight(loose), '<section class="kn-band kn-section"><div class="kn-band-content"><div class="kn-section-body kn-body-text"><p data-kn-type="label">Note</p><p>Words only.</p></div></div></section>');
});

test('a section takes its body from its slot after the elements the core drew for its media and head: a figure with its dialog, eyebrows, the heading, the deck and actions', () => {
  const markdown = md`:::::section

![A shed](/media/shed.webp)

::eyebrow[Plans]

## Plans

::::list{type="actions"}

Where to go

- **[See the plans](/plans/)**

Or write to us.

::::

::post-list{type="article" presentation="cards"}

::form{name="contact"}

![A bed](/media/bed.webp)

:::::`;
  const html = page(markdown);
  const body = part(html, 'kn-section-body');
  // The body holds what the core drew, the post list, the form and a picture with its lightbox, and nothing of the head.
  assert.match(body, /^<div class="kn-section-body kn-body-text"><div class="test-post-list" data-presentation="cards"><\/div>\n?<form class="konzilo-form" data-name="contact"><\/form>\n?<figure><img src="\/media\/bed\.webp" alt="A bed"><\/figure><dialog class="konzilo-modal konzilo-lightbox"/);
  assert.doesNotMatch(body, /Plans|Where to go|Or write to us|shed\.webp/);
  // The intro and outro of the head's actions stand in the head, drawn from the tree.
  assert.match(part(html, 'kn-section-head'), /<p data-kn-type="label">Where to go<\/p><ul class="kn-actions"[^>]*>.*<\/ul><p>Or write to us\.<\/p>/);
  // The same in the live preview, where the marks find the body's first block, and the same page less the marks.
  const preview = page(markdown, { preview: true });
  assert.equal(unmarked(preview), html);
  assert.match(part(preview, 'kn-section-body'), /^<div class="kn-section-body kn-body-text"><div class="test-post-list" data-konzilo-block="0\.4"/);
});

test('a section\'s photo keeps the caption the editor gave it, under the picture, and a photo without one is the bare picture', () => {
  const markdown = md`:::::section

![A shed with tools](/media/shed.webp)\
The shed in May, *before* the [beds](/beds/).

![Award one](/media/award-1.svg)\
A caption a badge drops.

## Plans

Each shed holds what a garden of its size needs.

![A bed](/media/bed.webp)\
A picture in the body keeps the core's caption.

:::::`;
  const html = page(markdown);
  assert.equal(tight(part(html, 'kn-section-media')), [
    '<div class="kn-section-media"><figure class="kn-section-figure"><img class="kn-section-picture" src="/media/shed.webp" alt="A shed with tools">',
    '<figcaption class="kn-section-caption" data-kn-type="small">The shed in May, <em>before</em> the <a href="/beds/">beds</a>.</figcaption></figure>',
    '<ul class="kn-section-badges" role="list"><li><img src="/media/award-1.svg" alt="Award one"></li></ul></div>',
  ].join(''));
  // The body begins after the media and the head, its deck with it, and keeps the core's own figure and caption.
  assert.match(part(html, 'kn-section-body'), /^<div class="kn-section-body kn-body-text"><figure><img src="\/media\/bed\.webp" alt="A bed"><figcaption>A picture in the body keeps the core's caption\.<\/figcaption><\/figure><dialog/);
  // In the live preview the block's mark stays where it stood, on the picture, and the page is the same less the marks.
  const preview = page(markdown, { preview: true });
  assert.equal(unmarked(preview), html);
  assert.match(part(preview, 'kn-section-media'), /<figure class="kn-section-figure"><img class="kn-section-picture" src="\/media\/shed\.webp" alt="A shed with tools" data-konzilo-block="0\.0"><figcaption class="kn-section-caption" data-kn-type="small">/);
  assert.match(part(preview, 'kn-section-body'), /^<div class="kn-section-body kn-body-text"><figure data-konzilo-block="0\.4">/);
  // Without a caption the photo is drawn exactly as before.
  const bare = page(markdown.replace('\\\nThe shed in May, *before* the [beds](/beds/).', ''));
  assert.match(bare, /<div class="kn-section-media"><img class="kn-section-picture" src="\/media\/shed\.webp" alt="A shed with tools"><ul class="kn-section-badges"/);
  assert.doesNotMatch(part(bare, 'kn-section-media'), /figure|caption/);
});

test('a hero, a card and a band of logos drop a picture\'s caption without a warning', () => {
  const warnings = [];
  const warn = (message) => warnings.push(message);
  const hero = page(md`::::hero

Words.

![Raised beds in the spring](/media/beds.webp)\
A caption from the library.

::::`, { design: testDesign({ hero: { picture: 'end' } }), warn });
  assert.match(hero, /<div class="kn-hero-media"><img src="\/media\/beds\.webp" alt="Raised beds in the spring" loading="eager"><\/div>/);
  const cards = page(md`::::cards

![A balcony box](/media/box.webp)\
A caption from the library.

### A balcony

For a small space.

::::`, { warn });
  assert.match(cards, /<article class="kn-card"><img class="kn-card-picture" src="\/media\/box\.webp" alt="A balcony box"[^>]*><h3/);
  const logos = page(md`:::list{type="logos"}

- ![A name](/media/a.svg)\
  A caption from the library.

:::`, { warn });
  assert.match(logos, /<li><span class="kn-logo kn-one-color" style="--kn-one-color-shape: url\(&quot;\/media\/a\.svg&quot;\)"><img src="\/media\/a\.svg" alt="A name"><\/span><\/li>/);
  for (const html of [hero, cards, logos]) assert.doesNotMatch(html, /figcaption|A caption from the library/);
  assert.deepEqual(warnings, []);
});

test('a section and each item ask for each block\'s slot with the place it stands in, which the core hands what the slot renders (issue #47)', () => {
  const ctx = pageContext({ design: testDesign(), title: 'T', warn: () => {} });
  const given = new Map();
  const postList = (attributes, place) => {
    given.set(attributes.number, place);
    return '<div class="test-post-list"></div>';
  };
  const list = (number) => `::post-list{type="article" number="${number}" presentation="cards"}`;
  renderBody(bodyHtml(md`
${list(1)}

::::section

![A bed](bed.webp)

## Beside its photo

${list(2)}

::::

::::section{align="center"}

## Centred

${list(3)}

::::

::::section{body="columns"}

## In columns

${list(4)}

> A quotation.

::::

:::::section

## An accordion alone beside the head

::::accordion

### Plans

${list(5)}

::::

:::::

:::::section

## Across

::::tabs

### One

${list(6)}

::::

::::cards

### A card

${list(7)}

### Another

Words.

::::

:::::

::::accordion

### Loose

${list(8)}

::::

::::::section

## Questions

:::::accordion

### Why plan?

::::tabs

### Deeper

${list(9)}

::::

### When to plan?

Early.

:::::

::::::
`), ctx, { dialogs: 0, postList });
  assert.deepEqual(Object.fromEntries(given), {
    // At the top of a template's body no part says where it stands.
    1: undefined,
    // A section says its body's row.
    2: 'beside', 3: 'narrow', 4: 'columns',
    // An accordion is told its row, here alone beside the section's head, and says its answer's.
    5: { accordion: 'head' },
    // Deeper than a known place an item says the parts a list stands within, from the outermost in.
    6: { within: ['tabs'] }, 7: { within: [{ series: 2 }] }, 8: { within: ['accordion'] }, 9: { within: ['accordion', 'tabs'] },
  });
});

test('a section takes each block of its body from its slot, the media and head from its tree, and draws its body from the tree where the core gives no slots', () => {
  const ctx = pageContext({ design: testDesign(), title: 'T', warn: () => {} });
  const tree = htmlToHast('<figure><img src="a.webp" alt="A"></figure>\n<h2 id="h">H</h2>\n<div data-directive="form" data-name="contact"></div>\n<p>Rest</p>', { fragment: true });
  // The media and the head are drawn from the tree, so the section asks for the slots of its body's blocks alone, by
  // their indexes in the tree, white space among them.
  // Each is asked for with the place it stands in, here beside the section's photo (issue #47).
  assert.deepEqual(blockSlots('section', {}, tree, ctx), [{ name: 'block-4', place: 'beside' }, { name: 'block-6', place: 'beside' }]);
  const drawn = renderDirective('section', {}, tree, ctx, { slots: { 'block-4': '<form class="konzilo-form"></form>', 'block-6': '<p>Rest</p>' } });
  assert.match(drawn, /<div class="kn-section-body kn-body-text"><form class="konzilo-form"><\/form>\n<p>Rest<\/p><\/div>/);
  assert.doesNotMatch(drawn, /data-directive/);
  // Without its slots, as the core gives none where raw HTML in the body reads otherwise than its tree, the body is the
  // tree's, the form its plain rendering.
  assert.match(renderDirective('section', {}, tree, ctx), /<div class="kn-section-body kn-body-text"><div data-directive="form" data-name="contact"><\/div><p>Rest<\/p><\/div>/);
  // A leaf, and a container whose blocks need none of the core's drawing, ask for none.
  assert.deepEqual(blockSlots('eyebrow', {}, htmlToHast('A label', { fragment: true }), ctx), []);
  assert.deepEqual(blockSlots('accordion', {}, htmlToHast('<h3 id="q">Q</h3><p>A.</p>', { fragment: true }), ctx), []);
  // Asking draws a copy of the tree: the tree, ids and warnings stay untouched.
  const tabs = htmlToHast('<h3 id="one">One</h3><h4 id="more">More</h4><div data-directive="form" data-name="contact"></div>', { fragment: true });
  const before = JSON.stringify(tabs);
  assert.deepEqual(blockSlots('tabs', {}, tabs, ctx), [{ name: 'block-2', place: { within: ['tabs'] } }]);
  assert.equal(JSON.stringify(tabs), before);
  assert.equal(ctx.id('tabs'), 'tabs-1');
});

test('under a tab or an answer, the headings in what a slot drew are raised a level, as the tree\'s are', () => {
  assert.equal(raisedHtml('<aside class="kn-fact-box"><h3 class="kn-fact-box-heading" id="x">X</h3><h2>Kept</h2><div><h6>Six</h6></div></aside><script>"<h4>"</script>'),
    '<aside class="kn-fact-box"><h2 class="kn-fact-box-heading" id="x">X</h2><h2>Kept</h2><div><h5>Six</h5></div></aside><script>"<h4>"</script>');
  const html = page(md`:::::choice

### Yes

::::aside

### In short

Words.

::::

### No

Words.

:::::`);
  assert.match(html, /<div class="kn-choice-panel" data-kn-surface="raised"><aside class="kn-fact-box" data-kn-surface="tint"><h2 class="kn-fact-box-heading" data-kn-type="heading-5" id="in-short">In short<\/h2>/);
});

test('in a body the core drew, eyebrows right before a heading join it in a heading group, and a list\'s label does not', () => {
  assert.equal(groupEyebrows('<p data-kn-type="label">One</p>\n<p data-kn-type="label" data-konzilo-block="2">Two</p>\n<h3 id="x">Heading</h3><p data-kn-type="label">Intro</p><dl></dl>'),
    '<hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">One</p><p class="kn-heading-group-eyebrow" data-kn-type="label" data-konzilo-block="2">Two</p><h3 class="kn-heading-group-heading" id="x">Heading</h3></hgroup><p data-kn-type="label">Intro</p><dl></dl>');
  assert.equal(groupEyebrows('<p data-kn-type="label">Alone</p><p>Text</p>'), '<p data-kn-type="label">Alone</p><p>Text</p>');
});

test('an aside is a fact box on its plate, with its label, its small heading and its anchor', () => {
  const html = page(md`:::aside{anchor="in-short"}

::eyebrow[In short]

### In short

- Water early.
- Mulch.

:::`);
  assert.equal(part(html, 'kn-fact-box'), '<aside class="kn-fact-box" id="in-short" data-kn-surface="tint"><p class="kn-fact-box-label" data-kn-type="label">In short</p><h3 class="kn-fact-box-heading" data-kn-type="heading-5">In short</h3><ul>\n<li>Water early.</li>\n<li>Mulch.</li>\n</ul></aside>');
  // A part drawn through a slot is drawn by its own component, which knows nothing of the plate around it, so it takes
  // the Surface it takes on the page, and the stylesheet finds its ground (docs/spec/plates.md, A plate finds its
  // ground): a card that is a link on a raised answer stands raised in the HTML. Drawn from the tree, where the core
  // gives no slot, it stands on the plate around it, the page's.
  const choice = md`::::choice

### One

:::aside

Facts.

:::

### Two

:::cards

### [A page](/a/)

:::

::::`;
  assert.match(page(choice), /<div class="kn-choice-panel" data-kn-surface="raised"><aside class="kn-fact-box" data-kn-surface="tint">.*<div class="kn-choice-panel" data-kn-surface="raised"><div class="kn-card-grid kn-cards"><article class="kn-card" data-kn-surface="raised">/s);
  const { attributes, content } = treeOf(choice);
  assert.match(renderDirective('choice', attributes, content, pageContext({ design: testDesign(), title: 'T' })), /<div class="kn-choice-panel" data-kn-surface="raised"><div class="kn-card-grid kn-cards"><article class="kn-card" data-kn-surface="page">/);
});

// A logo's colours where it stands (issue #52; directives.md, `hero` and `type="logos"`): the attribute is written as
// `data-kn-colors` on the logo or the list of logos, which logos.css reads over the design's `logos.colors`; left out, or
// with a value the core refuses, nothing is written, and the HTML is as it was.
test('a hero\'s logoColors and a list of logos\' colors are written as data-kn-colors, and nothing where left out', () => {
  const hero = (attributes) => page(`::::hero${attributes}\n\n![Example Gardens](/media/logo.svg)\n\nWords.\n\n::::`);
  const logos = (attributes) => page(`:::list{type="logos"${attributes}}\n\n- ![A name](/media/a.svg)\n\n:::`);
  for (const colors of ['one', 'own']) {
    assert.match(hero(`{logoColors="${colors}"}`), new RegExp(`<span class="kn-logo kn-one-color" data-kn-colors="${colors}" style="--kn-one-color-shape: url\\(&quot;/media/logo\\.svg&quot;\\)"><img class="kn-hero-logo"`));
    assert.match(logos(` colors="${colors}"`), new RegExp(`<div class="kn-logos" data-kn-colors="${colors}"><ul class="kn-logos-list" role="list"><li><span class="kn-logo kn-one-color" style="--kn-one-color-shape: url\\(&quot;/media/a\\.svg&quot;\\)"><img src="/media/a\\.svg" alt="A name"></span></li></ul></div>`));
  }
  assert.equal(hero('{logoColors="two"}'), hero(''));
  assert.equal(logos(' colors="two"'), logos(''));
  assert.doesNotMatch(hero('') + logos(''), /data-kn-colors/);
  // A hero without a logo has none to colour.
  assert.doesNotMatch(page('::::hero{logoColors="own"}\n\nWords.\n\n::::'), /data-kn-colors/);
  // Each directive takes the values its own declaration gives: a value added to one is written there and not by the other.
  const declared = { hero: components.hero.attributes.logoColors.values, list: components.list.attributes.colors.values };
  try {
    declared.hero.push('hero-only');
    declared.list.push('list-only');
    assert.match(hero('{logoColors="hero-only"}'), /data-kn-colors="hero-only"/);
    assert.equal(logos(' colors="hero-only"'), logos(''));
    assert.match(logos(' colors="list-only"'), /data-kn-colors="list-only"/);
    assert.equal(hero('{logoColors="list-only"}'), hero(''));
  } finally {
    declared.hero.pop();
    declared.list.pop();
  }
});

test('a list is drawn by its type: markers, description, values, logos and actions with a known service', () => {
  assert.match(page(md`:::list{markers="1./a)"}

1. First
   1. A sub-item

:::`), /<ol data-kn-numbering="decimal" data-kn-punctuation="period">\n<li>First\n<ol data-kn-numbering="lower-latin" data-kn-punctuation="parenthesis">/);
  assert.match(page(md`:::list{markers="v"}

- Included

:::`), /<ul data-kn-sign="check">/);
  assert.match(page(md`:::list{type="description"}

Words we use

- A term
  - What it means.
  - What else it means.

:::`), /<p data-kn-type="label">Words we use<\/p><dl class="kn-description-list"><div class="kn-description-list-item"><dt data-kn-type="heading-6">A term<\/dt><dd>What it means\.<\/dd><dd>What else it means\.<\/dd><\/div><\/dl>/);
  assert.match(page(md`:::list{type="values"}

- Opening hours
  - 8–17
- Write
  - [hello@gardens.example](mailto:hello@gardens.example)

:::`), /<dl class="kn-value-list"><div class="kn-value-list-item"><dt data-kn-type="small">Opening hours<\/dt><dd class="kn-value-list-value">8–17<\/dd><\/div><div class="kn-value-list-item"><dt data-kn-type="small">Write<\/dt><dd class="kn-value-list-value"><a href="mailto:hello@gardens\.example" data-kn-contact="email">hello@<wbr>gardens<wbr>\.example<\/a><\/dd><\/div><\/dl>/);
  const logos = page(md`:::list{type="logos"}

Trusted by

- ![A name](/media/a.svg)
- [![Another name](/media/b.svg)](https://b.example/)

:::`);
  assert.match(logos, /<div class="kn-logos"><p class="kn-logos-label" id="logos-1" data-kn-type="label">Trusted by<\/p><ul class="kn-logos-list" role="list" aria-labelledby="logos-1"><li><span class="kn-logo kn-one-color" style="--kn-one-color-shape: url\(&quot;\/media\/a\.svg&quot;\)"><img src="\/media\/a\.svg" alt="A name"><\/span><\/li><li><a href="https:\/\/b\.example\/"><span class="kn-logo kn-one-color" style="--kn-one-color-shape: url\(&quot;\/media\/b\.svg&quot;\)"><img src="\/media\/b\.svg" alt="Another name"><\/span><\/a><\/li><\/ul><\/div>/);
  // A logo with versions: the mask reads the narrowest that covers the widest a logo is drawn at, 18rem in a list and
  // 16rem in a hero, at density 2, or the widest where none does (issue #9).
  const logoOf = (html) => /<span class="kn-logo kn-one-color" style="--kn-one-color-shape: url\(&quot;([^&]+)&quot;\)"><img [^>]*src="\/_astro\/m_1600\.webp"/.exec(html)?.[1];
  const versioned = (sizes) => `<img src="/_astro/m_1600.webp" srcset="${sizes.map((width) => `/_astro/m_${width}.webp ${width}w`).join(', ')}" alt="A mark" width="1600" height="400">`;
  const listed = (sizes) => renderDirective('list', { type: 'logos' }, htmlToHast(`<ul><li>${versioned(sizes)}</li></ul>`, { fragment: true }), pageContext({ design: testDesign(), title: 'T' }));
  assert.equal(logoOf(listed([360, 509, 720, 1018, 1600])), '/_astro/m_720.webp');
  assert.equal(logoOf(listed([360, 509])), '/_astro/m_509.webp');
  const opening = renderDirective('hero', {}, htmlToHast(`<p>${versioned([360, 509, 720, 1600])}</p><p>Words.</p>`, { fragment: true }), pageContext({ design: testDesign(), title: 'T' }));
  assert.equal(logoOf(opening), '/_astro/m_720.webp');
  assert.equal(logoOf(renderDirective('hero', {}, htmlToHast(`<p>${versioned([360, 512, 1600])}</p><p>Words.</p>`, { fragment: true }), pageContext({ design: testDesign(), title: 'T' }))), '/_astro/m_512.webp');
  assert.match(page(md`:::list{type="actions"}

- [LinkedIn](https://www.linkedin.com/company/example)

:::`), new RegExp(`<a class="kn-action" href="https://www\\.linkedin\\.com/company/example" data-kn-service="linkedin">${iconHtml('linkedin').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}<span class="kn-action-label">LinkedIn</span></a>`));
});

// A list under a value or under a description (issue #77): drawn inside the value's or the description's element,
// after its own words, as a list in body text is.
test('a list written under a value is drawn inside the value, after its own words', () => {
  assert.equal(tight(page(md`:::list{type="values"}

- Label
  - Value
    - Deeper

:::`)), '<dl class="kn-value-list"><div class="kn-value-list-item"><dt data-kn-type="small">Label</dt><dd class="kn-value-list-value">Value<ul><li>Deeper</li></ul></dd></div></dl>');
});

test('a list written under a description is drawn inside the description, after its own words', () => {
  assert.equal(tight(page(md`:::list{type="description"}

- Label
  - Value
    - Deeper
  - Another

:::`)), '<dl class="kn-description-list"><div class="kn-description-list-item"><dt data-kn-type="heading-6">Label</dt><dd>Value<ul><li>Deeper</li></ul></dd><dd>Another</dd></div></dl>');
});

test('a list under a value is drawn as written: numbered from its start, every level under it, and an item\'s marks and links', () => {
  assert.equal(tight(page(md`:::list{type="values"}

- Opening hours
  - 8–17
    1. Weekdays, *not* on [holidays](/holidays/)
       - Closed for lunch
    2. Saturdays

:::`)), '<dl class="kn-value-list"><div class="kn-value-list-item"><dt data-kn-type="small">Opening hours</dt><dd class="kn-value-list-value">8–17<ol><li>Weekdays, <em>not</em> on <a href="/holidays/">holidays</a><ul><li>Closed for lunch</li></ul></li><li>Saturdays</li></ol></dd></div></dl>');
  // A list that begins at another number than 1 the core's intake refuses in every body; a tree that holds one keeps it.
  const from = (type) => renderDirective('list', { type }, htmlToHast('<ul><li>Label<ul><li>Value<ol start="3"><li>Third<ol start="2"><li>Below</li></ol></li></ol></li></ul></li></ul>', { fragment: true }), pageContext({ design: testDesign(), title: 'T' }));
  assert.match(from('values'), /<dd class="kn-value-list-value">Value<ol start="3"><li>Third<ol start="2"><li>Below<\/li><\/ol><\/li><\/ol><\/dd>/);
  assert.match(from('description'), /<dd>Value<ol start="3"><li>Third<ol start="2"><li>Below<\/li><\/ol><\/li><\/ol><\/dd>/);
});

test('a value\'s own words are drawn as before where a list follows them: a link alone as the key fact it is, an address breaking where it may', () => {
  assert.equal(tight(page(md`:::list{type="values"}

- Write
  - [hello@gardens.example](mailto:hello@gardens.example)
    - Answered on weekdays
- Call
  - [+1 555 0100](tel:+15550100)
    - 8–17

:::`)), [
    '<dl class="kn-value-list">',
    '<div class="kn-value-list-item"><dt data-kn-type="small">Write</dt><dd class="kn-value-list-value"><a href="mailto:hello@gardens.example" data-kn-contact="email">hello@<wbr>gardens<wbr>.example</a><ul><li>Answered on weekdays</li></ul></dd></div>',
    '<div class="kn-value-list-item"><dt data-kn-type="small">Call</dt><dd class="kn-value-list-value"><a href="tel:+15550100" data-kn-contact="phone">+1 555 0100</a><ul><li>8–17</li></ul></dd></div>',
    '</dl>'].join(''));
});

// The core marks a list's items, each by its path, and no list under an item (its block-marks.js).
test('in the live preview each item of a list under a value or a description keeps its mark, and is drawn alike without them', () => {
  for (const type of ['values', 'description']) {
    const markdown = md`:::list{type="${type}"}

- Label
  - Value
    - Deeper
      - Deepest

:::`;
    const preview = page(markdown, { preview: true });
    assert.equal(tight(unmarked(preview)), tight(page(markdown)), type);
    assert.match(tight(preview), /<dd[^>]* data-konzilo-block="0\.0\.0\.0">Value<ul><li data-konzilo-block="0\.0\.0\.0\.0">Deeper\s*<ul><li data-konzilo-block="0\.0\.0\.0\.0\.0">Deepest<\/li><\/ul><\/li><\/ul><\/dd>/, type);
  }
});

test('a list of figures is Key Figures: the label before the value, the value without its bold, and a note from the item\'s sub-item, every mark kept', () => {
  const markdown = md`:::list{type="figures"}

In numbers

- **120** gardens planted
- **15** years in [the trade](/trade/)
  - Since the first bed in *2011*.

:::`;
  assert.equal(tight(page(markdown)), [
    '<p data-kn-type="label">In numbers</p><dl class="kn-key-figures">',
    '<div class="kn-key-figures-item"><dt data-kn-type="small">gardens planted</dt><dd class="kn-key-figures-value" data-kn-type="heading-1">120</dd></div>',
    '<div class="kn-key-figures-item"><dt data-kn-type="small">years in <a href="/trade/">the trade</a></dt><dd class="kn-key-figures-value" data-kn-type="heading-1">15</dd>',
    '<dd class="kn-key-figures-note" data-kn-type="small">Since the first bed in <em>2011</em>.</dd></div></dl>',
  ].join(''));
  const preview = page(markdown, { preview: true });
  const given = [...bodyHtml(markdown, { preview: true }).matchAll(/data-konzilo-block="([^"]+)"/g)].map((match) => match[1]);
  const kept = new Set([...preview.matchAll(/data-konzilo-block="([^"]+)"/g)].map((match) => match[1]));
  // The directive's own level has no element but its list's, and the list's mark stands there.
  for (const mark of given) if (mark !== '0') assert.ok(kept.has(mark), `the mark ${mark} is kept`);
  assert.match(preview, /<p data-kn-type="label" data-konzilo-block="0\.0">In numbers<\/p><dl class="kn-key-figures" data-konzilo-block="0\.1"><div class="kn-key-figures-item" data-konzilo-block="0\.1\.0">/);
  assert.match(preview, /<dd class="kn-key-figures-note" data-kn-type="small" data-konzilo-block="0\.1\.1\.0">/);
  assert.equal(unmarked(preview), page(markdown));
});

test('cards: open, a link as a whole, an action card, a number and an address, steps, reasons, navigation, behind and symbols', () => {
  const html = page(md`::::cards

### [A page](/a/)

![A picture](/media/a.webp)

::eyebrow[An eyebrow]

Its text.

### An office

12 Example Street

[+44 20 7946 0000](tel:+442079460000)

### Something else?

Ask us.

:::list{type="actions"}

- **[Write](/write/)**

:::

::::`);
  // Loose at the top of a body, as here, the series stands alone; the page's template puts it in a band.
  assert.equal(tight(html), [
    '<div class="kn-card-grid kn-cards">',
    '<article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture" src="/media/a.webp" alt="A picture"><p class="kn-card-eyebrow" data-kn-type="label">An eyebrow</p><h3 class="kn-card-heading" data-kn-type="heading-5" id="a-page"><a class="kn-card-link" href="/a/">A page</a></h3><p class="kn-card-text" data-kn-type="small">Its text.</p></article>',
    '<article class="kn-card"><h3 class="kn-card-heading" data-kn-type="heading-5" id="an-office">An office</h3><p class="kn-card-text" data-kn-type="small">12 Example Street</p><p class="kn-card-text" data-kn-type="small"><a href="tel:+442079460000" data-kn-contact="phone">+44 20 7946 0000</a></p></article>',
    '<article class="kn-card" data-kn-surface="tint"><h3 class="kn-card-heading" data-kn-type="heading-5" id="something-else">Something else?</h3><p class="kn-card-text" data-kn-type="small">Ask us.</p><ul class="kn-actions" role="list"><li><a class="kn-action" href="/write/" data-kn-main>Write</a></li></ul></article>',
    '</div>',
  ].join(''));
  assert.match(page(md`::::cards{markers="A."}

### We talk

Over coffee.

### We plant

::::`), /<ol class="kn-timeline" data-kn-numbering="upper-latin" data-kn-punctuation="period"><li class="kn-timeline-item"><h3 class="kn-timeline-heading" data-kn-type="heading-5" id="we-talk">We talk<\/h3><p>Over coffee\.<\/p><\/li>/);
  assert.match(page(md`::::cards{markers="x"}

### A reason

::::`), /<ul class="kn-reasons" role="list" data-kn-sign="cross"><li class="kn-reason"><h3 class="kn-reason-heading" data-kn-type="heading-5" id="a-reason">A reason<\/h3><\/li><\/ul>/);
  const navigation = page(md`::::cards{type="navigation"}

Where next

### [A page](/a/)

Its text.

::::`);
  assert.match(navigation, new RegExp(`<nav class="kn-cards-nav" aria-labelledby="navigation-1"><div class="kn-cards-label" id="navigation-1"><p data-kn-type="label">Where next</p></div><ul class="kn-card-grid kn-cards" role="list"><li><article class="kn-card" data-kn-variant="link" data-kn-surface="raised">.*${iconHtml('arrow-right', 'kn-card-arrow').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</article></li></ul></nav>`));
  // Markers, which the check refuses, are left out with a warning: the cards still lead on, with no steps or marks.
  for (const markers of ['heading', '1.', 'v']) {
    const warnings = [];
    const marked = page(`::::cards{type="navigation" markers="${markers}"}\n\n### [A page](/a/)\n\nIts text.\n\n### [Another](/b/)\n\n::::`, { warn: (message) => warnings.push(message) });
    assert.match(marked, /^<nav class="kn-cards-nav"><ul class="kn-card-grid kn-cards" role="list"><li><article class="kn-card" data-kn-variant="link"/);
    assert.doesNotMatch(marked, /kn-timeline|kn-reasons|data-kn-marker|data-kn-numbering|data-kn-sign/);
    assert.deepEqual(warnings, [`a :::cards of the type navigation takes no markers; markers="${markers}" is left out, and each card is drawn as a link card`]);
  }
  assert.match(page(md`::::cards{picture="behind"}

### [A page](/a/)

![A picture](/media/a.webp)

### No picture

::::`), /<div class="kn-card-grid kn-cards" data-kn-picture="behind"><article class="kn-card" data-kn-surface="picture-dark"><img class="kn-card-picture"[^>]*>.*<article class="kn-card"><h3/);
  const symbols = page(md`::::cards{symbol="heading"}

### A heading

![A symbol](/media/s.svg)

::::`);
  assert.match(symbols, /<div class="kn-card-grid kn-cards" data-kn-symbol="heading"><article class="kn-card"><h3 class="kn-card-heading" data-kn-type="heading-5" id="a-heading"><span class="kn-card-symbol kn-one-color" style="--kn-one-color-shape: url\(&quot;\/media\/s\.svg&quot;\)"><img src="\/media\/s\.svg" alt><\/span>A heading<\/h3><\/article>/);
  assert.match(page(md`::::cards{symbol="item" markers="v"}

### A heading

![A symbol](/media/s.svg)

::::`), /<div class="kn-card-grid kn-cards" data-kn-sign="check" data-kn-symbol="item"><article class="kn-card"><span class="kn-card-symbol kn-one-color" style="--kn-one-color-shape: url\(&quot;\/media\/s\.svg&quot;\)"><img src="\/media\/s\.svg" alt><\/span><h3/);
  // A picture with versions: the mask reads the narrowest, which covers a symbol's box at any density.
  const versions = renderDirective('cards', { symbol: 'item' }, htmlToHast('<h3>A heading</h3><p><img src="/_astro/m_1600.webp" srcset="/_astro/m_720.webp 720w, /_astro/m_360.webp 360w, /_astro/m_1600.webp 1600w" alt="A mark" width="1600" height="1600"></p>', { fragment: true }), pageContext({ design: testDesign(), title: 'T' }));
  assert.match(versions, /<span class="kn-card-symbol kn-one-color" style="--kn-one-color-shape: url\(&quot;\/_astro\/m_360\.webp&quot;\)"><img src="\/_astro\/m_1600\.webp" srcset="[^"]+"[^>]* alt/);
  // A symbol beside a block the card takes through its slot: the symbol is drawn from the tree, in the accent, and only
  // the form's slot is asked for, so the core draws no lightbox for the symbol.
  const beside = htmlToHast('<h3>Signed up</h3><p><img src="/media/s.svg" alt="A symbol"></p><div data-directive="form" data-name="contact"></div>', { fragment: true });
  const ctx = pageContext({ design: testDesign(), title: 'T' });
  assert.deepEqual(blockSlots('cards', { symbol: 'item' }, beside, ctx), [{ name: 'block-2', place: { within: [{ series: 1 }] } }]);
  assert.match(renderDirective('cards', { symbol: 'item' }, beside, ctx, { slots: { 'block-2': '<form class="konzilo-form" data-name="contact" data-from-slot></form>' } }),
    /<article class="kn-card"><span class="kn-card-symbol kn-one-color" style="--kn-one-color-shape: url\(&quot;\/media\/s\.svg&quot;\)"><img src="\/media\/s\.svg" alt><\/span><h3 class="kn-card-heading"[^>]*>Signed up<\/h3><form class="konzilo-form" data-name="contact" data-from-slot><\/form><\/article>/);
});

test('people\'s cards: each a person, the portrait first, the name never a link, the role and the contacts as Card\'s person variant draws them, every mark kept', () => {
  const markdown = md`:::cards{type="people"}

Our team

![Anna in the greenhouse](/media/anna.webp)
### Anna Lind
Head gardener

[anna@example.com](mailto:anna@example.com)

[+44 20 7946 0000](tel:+442079460000)

[Call Anna](tel:+442079460000)

### Erik Berg
Designer
:::`;
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.equal(tight(page(markdown)), [
    '<p>Our team</p><div class="kn-card-grid kn-cards">',
    '<article class="kn-card" data-kn-variant="person"><img class="kn-card-picture" src="/media/anna.webp" alt="Anna in the greenhouse">',
    '<h3 class="kn-card-heading" data-kn-type="heading-5" id="anna-lind">Anna Lind</h3><p class="kn-card-text" data-kn-type="small">Head gardener</p>',
    `<ul class="kn-card-contacts" data-kn-type="small"><li><a href="mailto:anna@example.com">${tight(iconHtml('mail'))}anna@<wbr>example<wbr>.com</a></li>`,
    `<li><a href="tel:+442079460000">${tight(iconHtml('phone'))}+44 20 7946 0000</a></li></ul>`,
    '<p class="kn-card-text" data-kn-type="small"><a href="tel:+442079460000">Call Anna</a></p></article>',
    '<article class="kn-card" data-kn-variant="person"><h3 class="kn-card-heading" data-kn-type="heading-5" id="erik-berg">Erik Berg</h3><p class="kn-card-text" data-kn-type="small">Designer</p></article>',
    '</div>',
  ].join(''));
  // In the live preview each contact's item keeps its paragraph's mark, and every other block its own.
  const preview = page(markdown, { preview: true });
  const given = [...bodyHtml(markdown, { preview: true }).matchAll(/data-konzilo-block="([^"]+)"/g)].map((match) => match[1]);
  const kept = new Set([...preview.matchAll(/data-konzilo-block="([^"]+)"/g)].map((match) => match[1]));
  for (const mark of given) assert.ok(kept.has(mark), `the mark ${mark} is kept`);
  assert.match(preview, new RegExp(`<ul class="kn-card-contacts" data-kn-type="small"><li data-konzilo-block="0\\.4"><a href="mailto:anna@example\\.com">${escape(iconHtml('mail'))}`));
  assert.equal(unmarked(preview), page(markdown));
  // What a person's card cannot hold is not drawn so: a link in the heading stays a link of its own, never one over the
  // card, and markers, a picture behind and a symbol leave a series of people as it is.
  const linked = page(md`:::cards{type="people" markers="1." picture="behind" symbol="item"}

### [Anna Lind](/anna/)

![Anna](/media/anna.webp)

Head gardener
:::`);
  assert.match(linked, /^<div class="kn-card-grid kn-cards"><article class="kn-card" data-kn-variant="person"><img class="kn-card-picture" src="\/media\/anna\.webp" alt="Anna"><h3 class="kn-card-heading" data-kn-type="heading-5" id="anna-lind"><a href="\/anna\/">Anna Lind<\/a><\/h3>/);
  // A person's card takes no Surface, but an action card among cards without takes its own, as in any series.
  assert.match(page(md`::::cards{type="people"}

### Anna Lind

:::list{type="actions"}

- **[Book Anna](/book/)**

:::

### Erik Berg

::::`), /^<div class="kn-card-grid kn-cards"><article class="kn-card" data-kn-variant="person" data-kn-surface="tint">.*<article class="kn-card" data-kn-variant="person"><h3/);
  // A portrait with versions takes the sizes of its square crop in an item of so many people, as wide as its
  // proportions make it.
  const ctx = pageContext({ design: testDesign(), title: 'T' });
  const content = htmlToHast('<h3>Anna Lind</h3><p><img src="/_astro/a.webp" srcset="/_astro/a.400.webp 400w, /_astro/a.800.webp 800w" sizes="100vw" width="800" height="600" alt="Anna"></p><h3>Erik Berg</h3>', { fragment: true });
  const sizes = seriesPicture(ctx.design.resolved, 2, { ratio: 4 / 3, person: true }).sizes;
  assert.notEqual(sizes, seriesPicture(ctx.design.resolved, 2, { ratio: 4 / 3 }).sizes);
  assert.match(renderDirective('cards', { type: 'people' }, content, ctx), new RegExp(`<img class="kn-card-picture" src="/_astro/a\\.webp" srcset="[^"]+" sizes="${escape(sizes)}"`));
});

test('a timeline marked by its headings: each heading, its element and level kept, stands as its step\'s mark, every mark of the preview kept', () => {
  const markdown = md`:::cards{markers="heading"}

From a bed to a business

### 2011

The first bed, behind *the shed*.

### 2019

The greenhouse.

:::`;
  assert.equal(tight(page(markdown)), [
    '<p>From a bed to a business</p>',
    '<ol class="kn-timeline" data-kn-marker="heading">',
    '<li class="kn-timeline-item"><h3 class="kn-timeline-heading" data-kn-type="heading-6" id="2011">2011</h3><p>The first bed, behind <em>the shed</em>.</p></li>',
    '<li class="kn-timeline-item"><h3 class="kn-timeline-heading" data-kn-type="heading-6" id="2019">2019</h3><p>The greenhouse.</p></li>',
    '</ol>',
  ].join(''));
  const preview = page(markdown, { preview: true });
  const given = [...bodyHtml(markdown, { preview: true }).matchAll(/data-konzilo-block="([^"]+)"/g)].map((match) => match[1]);
  const kept = new Set([...preview.matchAll(/data-konzilo-block="([^"]+)"/g)].map((match) => match[1]));
  for (const mark of given) assert.ok(kept.has(mark), `the mark ${mark} is kept`);
  assert.match(preview, /<h3 class="kn-timeline-heading" data-kn-type="heading-6" id="2011" data-konzilo-block="0\.1">2011<\/h3>/);
  assert.equal(unmarked(preview), page(markdown));
  // A heading that is not a number is a mark as it stands, and a numbering beside it is no other value of markers.
  assert.match(page(md`:::cards{markers="heading"}

### Spring 2019

:::`), /<ol class="kn-timeline" data-kn-marker="heading"><li class="kn-timeline-item"><h3 class="kn-timeline-heading" data-kn-type="heading-6" id="spring-2019">Spring 2019<\/h3><\/li><\/ol>/);
});

test('a card\'s picture and eyebrow are its own written before its heading or after it', () => {
  const card = (html) => [...html.matchAll(/<article class="kn-card"[^>]*>(.*?)<\/article>/g)].map((match) => [...match[1].matchAll(/src="([^"]+)"|kn-card-eyebrow"[^>]*>([^<]+)|<h3[^>]*>(?:<a[^>]*>)?([^<]+)/g)].map((one) => one[1] ?? one[2] ?? one[3]).join(' '));
  const after = page(md`::::cards

### One

![One](/media/1.webp)

::eyebrow[First]

Text.

### Two

![Two](/media/2.webp)

::::`);
  const before = page(md`::::cards

![One](/media/1.webp)

::eyebrow[First]

### One

Text.

![Two](/media/2.webp)

### Two

::::`);
  assert.deepEqual(card(after), ['/media/1.webp First One', '/media/2.webp Two']);
  assert.deepEqual(card(before), card(after));
  // Cards with pictures before and none of text: the second picture is the second card's.
  assert.deepEqual(card(page(md`::::cards

![One](/media/1.webp)

### One

![Two](/media/2.webp)

### Two

::::`)), ['/media/1.webp One', '/media/2.webp Two']);
  // Three cards, each with its picture before its heading and text after it: each picture is its own card's.
  assert.deepEqual(card(page(md`::::cards

![One](/media/1.webp)

### One

Text.

![Two](/media/2.webp)

### Two

Text.

![Three](/media/3.webp)

### Three

Text.

::::`)), ['/media/1.webp One', '/media/2.webp Two', '/media/3.webp Three']);
  // After, with a card whose picture is all it holds: the picture stays with its heading.
  assert.deepEqual(card(page(md`::::cards

### One

![One](/media/1.webp)

### Two

Text.

::::`)), ['/media/1.webp One', 'Two']);
});

// What the check refuses of a card that leads on is drawn all the same: a link in any block of the card, its eyebrow
// among them, keeps the card from being a link as a whole, so that every link in it can be followed.
test('a card that leads on is no link as a whole where a block of it holds a link, an eyebrow as a paragraph', () => {
  const card = (block) => tight(page(`:::cards{type="navigation"}\n\n${block}\n\n### [A page](/a/)\n\nIts text.\n\n:::`));
  assert.match(card('::eyebrow[New]'), /<p class="kn-card-eyebrow" data-kn-type="label">New<\/p><h3[^>]*><a class="kn-card-link" href="\/a\/">A page<\/a><\/h3>/);
  const linked = card('::eyebrow[By [us](/us/)]');
  assert.match(linked, /<p class="kn-card-eyebrow" data-kn-type="label">By <a href="\/us\/">us<\/a><\/p><h3[^>]*><a href="\/a\/">A page<\/a><\/h3>/);
  assert.doesNotMatch(linked, /kn-card-link|data-kn-surface/);
  assert.match(linked, /<article class="kn-card" data-kn-variant="link">/);
});

// A table of contents' label is one line of text: a paragraph, an eyebrow and small print are drawn alike, their marks
// kept, and any other block as its words alone.
test('a table of contents draws an eyebrow or small print before its first heading as its label, as a paragraph is drawn', () => {
  const label = (block) => /<p class="kn-toc-label"[^>]*>([\s\S]*?)<\/p>/.exec(page(`:::toc\n\n${block}\n\n### One\n\nWords.\n\n:::`))[1];
  assert.equal(label('In *depth* and [more](/more/)'), 'In <em>depth</em> and <a href="/more/">more</a>');
  assert.equal(label('::eyebrow[In *depth* and [more](/more/)]'), 'In <em>depth</em> and <a href="/more/">more</a>');
  assert.equal(label('::small[In **depth**]'), 'In <strong>depth</strong>');
  assert.equal(label('- In *depth*\n- and more').replace(/\s+/g, ' ').trim(), 'In depth and more');
});

// The main action is the link written in bold: bold round the link, or all the link's words in bold. Bold on a part of
// its words is a mark on a button's label, which a button does not draw.
test('a list of actions marks as main each link in bold as a whole, and none for bold on a part of its words', () => {
  const drawn = tight(page(md`:::list{type="actions"}

- **[Round](/a/)**
- [**Within**](/b/)
- *[**Deep**](/c/)*
- [Read **more**](/d/)
- [Plain](/e/)

:::`));
  assert.equal(drawn, '<ul class="kn-actions" role="list">'
    + '<li><a class="kn-action" href="/a/" data-kn-main>Round</a></li>'
    + '<li><a class="kn-action" href="/b/" data-kn-main>Within</a></li>'
    + '<li><a class="kn-action" href="/c/" data-kn-main>Deep</a></li>'
    + '<li><a class="kn-action" href="/d/">Read more</a></li>'
    + '<li><a class="kn-action" href="/e/">Plain</a></li></ul>');
});

test('an accordion, tabs, a choice and a table of contents, their ids unique on the page and headings raised under a tab and an answer', () => {
  const html = page(md`::::::section

:::::accordion{first="open" expand="one"}

### How long does it take?

A season.

### What does it cost?

Little.

:::::

:::::tabs

Our plans

### Small

A balcony.

#### What you get

::::accordion

#### A part

Inside.

::::

### Large

An acre.

:::::

:::::choice

Do you have a garden?

### Yes

#### Then plan it

Words.

### No

::form{name="contact"}

:::::

:::::toc

In depth

### The first part

Words.

### The second part

Words.

:::::

:::::accordion

### No question

Words.

:::::

::::::`);
  assert.match(html, /<div class="kn-accordion" data-kn-accordion-mode="single" data-kn-questions><details class="kn-accordion-item" name="accordion-1" open><summary class="kn-accordion-summary"><h3 class="kn-accordion-label" data-kn-type="heading-6" id="how-long-does-it-take">How long does it take\?<\/h3><svg class="kn-icon kn-accordion-chevron"[^>]*>.*?<\/svg><\/summary><div class="kn-body-text kn-accordion-content"><p>A season\.<\/p><\/div><\/details><details class="kn-accordion-item" name="accordion-1">/);
  assert.match(html, /<div class="kn-accordion" data-kn-accordion-mode="multiple"><details class="kn-accordion-item"><summary/);
  assert.match(html, /<div class="kn-tabs" role="group" aria-labelledby="tabs-1"><div class="kn-tabs-label" id="tabs-1"><p data-kn-type="label">Our plans<\/p><\/div><details class="kn-tabs-item" name="tabs-1" open><summary class="kn-tabs-tab">Small<\/summary><div class="kn-tabs-panel"><div class="kn-tabs-text"><p>A balcony\.<\/p><h3 id="what-you-get">What you get<\/h3><\/div><div class="kn-tabs-parts"><div class="kn-accordion" data-kn-accordion-mode="multiple"><details class="kn-accordion-item"><summary class="kn-accordion-summary"><h3 class="kn-accordion-label"/);
  assert.match(html, /<details class="kn-tabs-item" name="tabs-1"><summary class="kn-tabs-tab">Large<\/summary><div class="kn-tabs-panel"><p>An acre\.<\/p><\/div><\/details>/);
  assert.match(html, /<div class="kn-choice" role="group" aria-labelledby="choice-1"><div class="kn-choice-label" id="choice-1"><p>Do you have a garden\?<\/p><\/div><details class="kn-choice-item" name="choice-1"><summary class="kn-choice-answer" data-kn-surface="raised">Yes<\/summary><div class="kn-choice-panel" data-kn-surface="raised"><h3 id="then-plan-it">Then plan it<\/h3><p>Words\.<\/p><\/div><\/details><details class="kn-choice-item" name="choice-1"><summary class="kn-choice-answer" data-kn-surface="raised">No<\/summary><div class="kn-choice-panel"><form class="konzilo-form" data-name="contact"><\/form><\/div><\/details><\/div>/);
  assert.match(html, /<div class="kn-reading-area" data-kn-side="start" data-kn-stack="before"><div class="kn-reading-area-aside"><aside class="kn-aside-block" data-kn-sticky="true"><nav class="kn-toc" aria-labelledby="toc-1" data-kn-type="small" data-kn-follow><p class="kn-toc-label" id="toc-1" data-kn-type="heading-6">In depth<\/p><ol role="list"><li><a href="#the-first-part">The first part<\/a><\/li><li><a href="#the-second-part">The second part<\/a><\/li><\/ol><\/nav><\/aside><\/div><div class="kn-reading-area-flow"><h3 id="the-first-part">The first part<\/h3><p>Words\.<\/p><h3 id="the-second-part">The second part<\/h3><p>Words\.<\/p><\/div><\/div>/);
  const found = ids(html);
  assert.deepEqual(found, [...new Set(found)], 'every id once on the page');
  // A table of contents without a label is named in the site's words.
  assert.match(page(md`::::toc

### One

::::`, { words: { contents: 'Innehåll' } }), /<nav class="kn-toc" aria-label="Innehåll"/);
});

test('an item draws a form, a post list, a site\'s own component and a picture with its lightbox through the core\'s slots, at any depth', () => {
  const markdown = md`::::::section

:::::choice

Shall we write to you?

### Yes

::form{name="contact"}

### No

Then we will not.

:::::

:::::cards

### Latest

::post-list{type="article" presentation="cards"}

### Older

In the archive.

:::::

:::::tabs

### Notes

::note[A note of the site's own]

### More

Words.

:::::

:::::accordion

### A picture

![A bed](/media/bed.webp)

### A form in a fact box

::::aside

::form{name="contact"}

::::

:::::

::::::`;
  const warnings = [];
  const html = page(markdown, { warn: (message) => warnings.push(message) });
  assert.deepEqual(warnings, []);
  assert.doesNotMatch(html, /data-directive=/);
  // A panel of only a form takes no Surface.
  assert.match(html, /<summary class="kn-choice-answer" data-kn-surface="raised">Yes<\/summary><div class="kn-choice-panel"><form class="konzilo-form" data-name="contact"><\/form><\/div>/);
  assert.match(html, /<h3 class="kn-card-heading" data-kn-type="heading-5" id="latest">Latest<\/h3><div class="test-post-list" data-presentation="cards"><\/div><\/article>/);
  assert.match(html, /<summary class="kn-tabs-tab">Notes<\/summary><div class="kn-tabs-panel"><p class="test-own" data-component="note">A note of the site's own<\/p><\/div>/);
  assert.match(html, /<div class="kn-body-text kn-accordion-content"><figure><img src="\/media\/bed\.webp" alt="A bed"><\/figure><dialog class="konzilo-modal konzilo-lightbox"/);
  assert.match(html, /<div class="kn-body-text kn-accordion-content"><aside class="kn-fact-box" data-kn-surface="tint"><form class="konzilo-form" data-name="contact"><\/form><\/aside><\/div>/);
  // In the live preview every block keeps its mark, and no element carries two.
  const preview = page(markdown, { preview: true });
  assert.equal(unmarked(preview), html);
  for (const [element, mark] of [['form', '0.0.2'], ['div class="test-post-list"', '0.1.1'], ['p class="test-own"', '0.2.1'], ['figure', '0.3.1'], ['aside', '0.3.3'], ['form', '0.3.3.0']]) {
    assert.match(preview, new RegExp(`<${element}[^>]* data-konzilo-block="${mark.replaceAll('.', '\\.')}"`), `${element} ${mark}`);
  }
  assert.doesNotMatch(preview, /data-konzilo-block="[^"]*"[^>]*data-konzilo-block=/);
});

test('every block given a mark keeps it, and each part\'s own mark stands on its root where no block\'s does', () => {
  const markdown = md`::::::section{surface="raised"}

::eyebrow[A label]

## A heading

:::::cards

Cards

### [One](/one/)

![One](/media/1.webp)

Text.

:::::

::::tabs

### Tab

:::list{type="values"}

- Label
  - Value

:::

::::

:::::choice

### Yes

Words.

### No

Words.

:::::

::::::`;
  const html = page(markdown, { preview: true });
  const source = bodyHtml(markdown, { preview: true });
  const given = [...source.matchAll(/data-konzilo-block="([^"]+)"/g)].map((match) => match[1]);
  const kept = new Set([...html.matchAll(/data-konzilo-block="([^"]+)"/g)].map((match) => match[1]));
  // A list directive's own level has no element of its own but its list's, and its list's mark stands there.
  const levels = new Set(['0.3.1']);
  for (const mark of given) if (!levels.has(mark)) assert.ok(kept.has(mark), `the mark ${mark} is kept`);
  assert.match(html, /^<section data-konzilo-block="0" class="kn-band kn-section"/);
  assert.match(html, /<div data-konzilo-block="0\.2" class="kn-card-grid kn-cards">/);
  assert.match(html, /<summary class="kn-tabs-tab" data-konzilo-block="0\.3\.0">Tab<\/summary>/);
  assert.match(html, /<dl class="kn-value-list" data-konzilo-block="0\.3\.1\.0"><div class="kn-value-list-item" data-konzilo-block="0\.3\.1\.0\.0">/);
  assert.equal(unmarked(html), page(markdown));
  assert.equal(withMark('<script></script><p data-konzilo-block="1.0">A</p><ul></ul>', '1'), '<script></script><p data-konzilo-block="1.0">A</p><ul data-konzilo-block="1"></ul>');
  assert.equal(withMark('<p>A</p>', undefined), '<p>A</p>');
});

test('a part keeps what the core wrote of an image and an embed\'s player in its template, the sizes of where it draws the picture in place of the body\'s', () => {
  const ctx = pageContext({ design: testDesign(), title: 'T' });
  const content = htmlToHast('<h3 id="one">One</h3><figure data-konzilo-block="2.1"><img src="/_astro/a.hash.webp" srcset="/_astro/a.400.webp 400w, /_astro/a.800.webp 800w" sizes="100vw" width="800" height="600" loading="lazy" decoding="async" alt="A bed"></figure><figure class="konzilo-embed" data-embed="youtube"><a href="https://www.youtube.com/watch?v=x">Watch</a><template><iframe src="https://www.youtube-nocookie.com/embed/x" title="A film" allowfullscreen></iframe></template></figure>', { fragment: true });
  const html = renderDirective('cards', {}, content, ctx);
  // The picture's proportions from its width and height, 4:3.
  const sizes = seriesPicture(ctx.design.resolved, 1, { ratio: 4 / 3 }).sizes.replace(/[().]/g, '\\$&');
  assert.match(html, new RegExp(`<img class="kn-card-picture" src="/_astro/a\\.hash\\.webp" srcset="/_astro/a\\.400\\.webp 400w, /_astro/a\\.800\\.webp 800w" sizes="${sizes}" width="800" height="600" loading="lazy" decoding="async" alt="A bed" data-konzilo-block="2\\.1">`));
  assert.match(html, /<figure class="konzilo-embed" data-embed="youtube"><a href="https:\/\/www\.youtube\.com\/watch\?v=x">Watch<\/a><template><iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/x" title="A film" allowfullscreen><\/iframe><\/template><\/figure>/);
});

test('the text roles and the trail: an eyebrow alone, small print, and no trail where only the start page is left to show', () => {
  assert.match(page(md`::eyebrow[A label]

::small[A note.]`), /<p data-kn-type="label">A label<\/p>\n?<p class="kn-fine-print" data-kn-type="small">A note\.<\/p>/);
  assert.match(page('::breadcrumbs'), /<nav class="kn-breadcrumbs"/);
  // The design's `current` says whether the page's own level ends the trail, whatever the core marks hidden by its
  // setting for the page's type. Left out, a page right under the start page has no trail.
  const underStart = [{ name: 'Home', href: '/' }, { name: 'Guides', href: '/guides/', hidden: true }];
  assert.doesNotMatch(page('::breadcrumbs', { breadcrumbs: underStart, design: testDesign({ breadcrumbs: { current: false } }) }), /kn-breadcrumbs/);
  assert.doesNotMatch(page('::breadcrumbs', { breadcrumbs: underStart.map(({ hidden, ...level }) => level), design: testDesign({ breadcrumbs: { current: false } }) }), /kn-breadcrumbs/);
  // Shown, the page's own level counts: a trail of two, the core's hidden mark or not.
  assert.match(page('::breadcrumbs', { breadcrumbs: underStart, design: testDesign({ breadcrumbs: { current: true } }) }), /data-kn-current="true".*<span aria-current="page">Guides<\/span>/s);
  // The site's name as the first step, by the design, and the site's word for the trail.
  assert.match(page('::breadcrumbs', { design: testDesign({ breadcrumbs: { home: 'name' } }), words: { breadcrumb: 'Brödsmulor' } }), /aria-label="Brödsmulor".*<span class="kn-breadcrumbs-label">Example Gardens<\/span>/s);
  assert.equal(page('::breadcrumbs', { breadcrumbs: [], design: testDesign() }).includes('kn-breadcrumbs'), false, 'the start page has no trail');
  assert.equal(page('::breadcrumbs', { design: testDesign({ breadcrumbs: { show: false } }) }).includes('kn-breadcrumbs'), false, 'a design with its trail off');
});

test('the page\'s context: designPage keeps it on Astro.locals, a component without it throws naming the call, and the site\'s words override the defaults', () => {
  const Astro = { locals: {} };
  const ctx = designPage(Astro, { design: testDesign(), title: 'T', words: { search: 'Sök', taxonomies: { topics: 'Ämne' } } });
  assert.equal(contextOf(Astro), ctx);
  assert.equal(ctx.words.search, 'Sök');
  assert.equal(ctx.words.taxonomies.topics, 'Ämne');
  assert.equal(ctx.words.taxonomies.category, 'Category');
  assert.deepEqual([ctx.id('tabs'), ctx.id('tabs'), ctx.id('toc')], ['tabs-1', 'tabs-2', 'toc-1']);
  assert.throws(() => contextOf({ locals: {} }), /designPage\(Astro, \{ design, title, breadcrumbs \}\)/);
  assert.throws(() => designPage(Astro, { title: 'T' }), /design file as `design`/);
});

test('the components draw what the renderer draws, with the page\'s context from Astro.locals and the mark on their root', async () => {
  const locals = {};
  designPage({ locals }, { design: testDesign({ hero: { picture: 'end' } }), title: 'Planning a garden', breadcrumbs: TRAIL });
  const { content } = treeOf(md`:::cards

### One

:::`);
  const html = await render('directives/astro/Cards', { content, 'data-konzilo-block': '3' }, undefined, { locals });
  assert.equal(html.trim(), '<div data-konzilo-block="3" class="kn-card-grid kn-cards"><article class="kn-card"><h3 class="kn-card-heading" data-kn-type="heading-5" id="one">One</h3></article></div>');
  assert.doesNotMatch(html, /content=/);
  const section = treeOf(md`:::section

## Head

Body text.

:::`);
  // A section asks the core for the slot of each block of its body, here the paragraph after the heading, and draws it as
  // the slot holds it.
  const drawn = await render('directives/astro/Section', { content: section.content, surface: 'raised' }, { default: '<h2 id="head">Head</h2>\n<p>Body text.</p>', 'block-0': '<h2 id="head">Not asked for</h2>', 'block-1': '<p>Body text, as the core drew it.</p>' }, { locals });
  assert.equal(drawn.trim(), '<section class="kn-band kn-section" data-kn-surface="raised"><div class="kn-band-content"><header class="kn-section-head"><hgroup class="kn-heading-group"><h2 class="kn-heading-group-heading" data-kn-type="heading-2" id="head">Head</h2></hgroup></header><div class="kn-section-body kn-body-text"><p>Body text, as the core drew it.</p></div></div></section>');
  // The place the core hands a component where the part around it says one is no attribute of its own, and changes
  // nothing it draws itself (issue #47).
  const told = await render('directives/astro/Section', { content: section.content, surface: 'raised', place: { within: ['tabs'] } }, { 'block-1': '<p>Body text, as the core drew it.</p>' }, { locals });
  assert.equal(told, drawn);
  assert.equal((await render('directives/astro/Eyebrow', { content: treeOf('::eyebrow[A label]').content, place: 'across' }, undefined, { locals })).trim(), '<p data-kn-type="label">A label</p>');
  // An item's form through its slot, as the core drew it.
  const tabs = treeOf(md`::::tabs

### One

::form{name="contact"}

### Two

::::`);
  assert.match(await render('directives/astro/Tabs', { content: tabs.content }, { 'block-1': '<form class="konzilo-form"></form>' }, { locals }), /<summary class="kn-tabs-tab">One<\/summary><div class="kn-tabs-panel"><form class="konzilo-form"><\/form><\/div>/);
  assert.match(await render('directives/astro/Breadcrumbs', {}, undefined, { locals }), /<nav class="kn-breadcrumbs"/);
  const eyebrow = treeOf('::eyebrow[A *label*]');
  assert.equal((await render('directives/astro/Eyebrow', { content: eyebrow.content }, undefined, { locals })).trim(), '<p data-kn-type="label">A <em>label</em></p>');
  await assert.rejects(render('directives/astro/Small', { content: treeOf('::small[x]').content }, undefined, { locals: {} }), /designPage/);
});

test('a page\'s bodies keep their ids unique across the parts, however many there are', () => {
  const markdown = md`:::tabs

Label

### A

:::

:::tabs

Label

### B

:::

:::list{type="logos"}

Label

- ![L](/l.svg)

:::

:::list{type="logos"}

Label

- ![L](/l.svg)

:::`;
  const ctx = pageContext({ design: testDesign(), title: 'T' });
  const html = renderBody(bodyHtml(markdown), ctx);
  assert.deepEqual(ids(html).filter((id) => /^(tabs|logos)-/.test(id)), ['tabs-1', 'tabs-2', 'logos-1', 'logos-2']);
});

test('a band in a further colour stands on its own plate, and on the primary\'s where the design lacks that colour', async () => {
  const { derive, defaultInputs } = await import('../src/generator/index.js');
  const two = { project: { name: 'Example Gardens' }, resolved: derive({ ...defaultInputs(), 'brand-colors': { primary: '#168b83', secondary: '#7a3e9d' } }) };
  const section = md`:::section{surface="brand-secondary"}

## Plans

Words.

:::`;
  const hero = md`::::hero{surface="accent-secondary"}

Words.

::::`;
  const warnings = [];
  const warn = (message) => warnings.push(message);
  assert.match(page(section, { design: two, warn }), /^<section class="kn-band kn-section" data-kn-surface="brand-secondary">/);
  assert.match(page(hero, { design: two, warn }), /^<section class="kn-band kn-hero" data-kn-surface="accent-secondary"/);
  assert.deepEqual(warnings, []);
  // One colour: the primary's kind it repeats, and the build says so.
  assert.match(page(section, { warn }), /^<section class="kn-band kn-section" data-kn-surface="brand">/);
  assert.match(page(hero, { warn }), /^<section class="kn-band kn-hero" data-kn-surface="accent"/);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /section on brand-secondary, a Surface of the secondary brand colour, which the design does not have; it stands on brand/);
  // The core's check passes them, since it has no design to ask.
  for (const name of ['hero', 'section']) for (const kind of ['tint', 'brand', 'accent']) for (const rank of ['secondary', 'tertiary'])
    assert.ok(components[name].attributes.surface.values.includes(`${kind}-${rank}`), `${name} ${kind}-${rank}`);
});
