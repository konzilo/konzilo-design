// The widths and sizes in which the design draws an image, by the core's contexts (docs/spec/konzilo.md, Images), as
// fromDesign hands them to the core's konzilo({ images }): each context's `sizes` against the width the design's CSS
// draws its image at, worked out here straight from the specs' words, and in every engine against the browser's own
// layout.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { chromium, firefox, webkit } from 'playwright-core';
import { derive, defaultInputs } from '../src/generator/index.js';
import { coreCss } from '../src/css/index.js';
import { componentsCss } from '../src/css/components.js';
import { heroProps } from '../src/components/design-props.js';
import { pageContext } from '../src/directives/render/context.js';
import { articleBody, articleOpening, looseSection, openingPicture, pageBody, portraitPicture, readMore, readMorePicture, section, titleBand } from '../src/page-parts/parts.js';
import { renderDirective, withRoom } from '../src/directives/render/render.js';
import { presentationHtml, teaserCard, teaserImageOf, teaserOf } from '../src/presentations/teasers.js';
import { imageContexts } from '../src/konzilo/index.js';
import {
  ACCORDION, BADGE, CARD, FEATURED, GALLERY, HEADER, HERO_HEIGHTS, HERO_STACKED, LOGO, LOGOS, OFFER, ONE_POST, PORTRAIT, ROW, SECTION, SWITCH, SYMBOL, WIDEST,
  bandPictureSizes, bodyPictures, cornerToCorner, drawnWidths, heroPictureOf, masterWidths, noWider, pictureSizes, placeRows, seriesPicture,
  teaserPictures, teaserRows,
} from '../src/konzilo/images.js';
import { htmlToHast } from 'satteri';
import { render } from './helpers/render.js';
import { bodyHtml, renderBody, treeOf } from './helpers/konzilo-body.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Designs at the ends of what the tool allows (schema: Narrow 480–960, Wide 800–1800), one where Narrow is wider than
// Wide, a hero's picture in each place the design may put it, and a section's picture on each side.
const hero = (picture) => ({ hero: { ...defaultInputs().hero, picture } });
const side = (picture) => ({ section: { 'picture-side': picture } });
const DESIGNS = {
  default: {},
  other: { layout: { narrow: 560, wide: 1440 }, 'density-profile': 100, ...hero('end'), ...side('alternate') },
  small: { layout: { narrow: 480, wide: 800 }, 'density-profile': 0, ...hero('start-bleed'), ...side('corners-bleed') },
  large: { layout: { narrow: 960, wide: 1800 }, ...hero('end-bleed'), ...side('corners') },
  inverted: { layout: { narrow: 960, wide: 800 }, ...hero('start') },
  none: hero('none'),
};
const design = (inputs) => derive({ ...defaultInputs(), ...inputs });
// A camera's photo, 3:2, which a card's or a teaser's 16:9 crop draws as wide as its card, for a picture whose
// proportions a test's drawing does not turn on; a picture the CSS crops always has its own (konzilo.md, Images).
const PHOTO = 1.5;
const photos = (count) => Array(count).fill(PHOTO);

// The design's measures straight from page.md's words, in px at a 16px root, with the clamps' own endpoints
// unrounded: the side margin 16–48 px over windows of 320–1440 px, the content area min(window − 2 × margin, Wide),
// and Narrow within it.
const fluid = ({ min, max }, px) => Math.min(Math.max(min, max), Math.max(Math.min(min, max), min + (max - min) * (px - 320) / 1120));
const contentArea = (r, px) => Math.min(px - 2 * fluid({ min: 16, max: 48 }, px), r.layout.wide);
const readingColumn = (r, px) => Math.min(contentArea(r, px), r.layout.narrow);
// A series of two items as its grid lays it out (cards.css, the owner's rule of 2026-11-10): `auto-fill` tracks at
// least the greatest of its terms wide, `gap` apart, the item in the first. Two items are the widest a series draws an
// item at, whatever the number, since one item takes a third. The terms times 999 are the CSS's switches.
function widestOfSeries(row, minimum, gap) {
  const two = (row - gap) * 0.99 / 2;
  const least = Math.max(two, Math.min(two, (3 * minimum + 2 * gap - row) * 999), Math.min(row, (2 * minimum + gap - row) * 999));
  const tracks = Math.max(1, Math.floor((row + gap) / (least + gap)));
  return (row - (tracks - 1) * gap) / tracks;
}
const DRAWN = {
  // A body's figure stands in the reading column, at most its width (konzilo.css, page.md's Reading Area).
  body: readingColumn,
  // A gallery in that column: its pictures in columns of at least 12rem, the component gap apart (konzilo.css).
  gallery: (r, px) => widestOfSeries(readingColumn(r, px), 12 * 16, fluid(r.space.roles['component-gap'], px)),
  // The core's lightbox fits the whole picture in the window, at most its width (its modal.css).
  lightbox: (r, px) => px,
  // A hero's picture where the design puts it, a picture of 16:9 cropped to cover its box at the design's height in a
  // window `high` tall (the owner, 2026-11-26): behind its text the band, the window's width; beside it, half the
  // content area less half the column gap, out to the window's edge where it bleeds, and above the text on a window up
  // to 40rem, as wide as the content area or, bleeding, the window (hero.css); each as wide as its height makes a
  // picture of 16:9 where that is wider. With no picture in the design, a hero's picture stands at the end
  // (directives.md, hero).
  hero: (r, px, high = 900) => heroCovered(r, px, high, 16 / 9),
  // A card in a series across the content area, each at least 15rem, the column gap apart (cards.css).
  card: (r, px) => widestOfSeries(contentArea(r, px), 15 * 16, fluid(r.space.roles['column-gap'], px)),
};

// The sizes of a `sizes`, split at the commas outside any parentheses.
function sizesIn(sizes) {
  const all = [''];
  let depth = 0;
  for (const character of sizes) {
    depth += character === '(' ? 1 : character === ')' ? -1 : 0;
    if (character === ',' && depth === 0) all.push('');
    else all[all.length - 1] += character;
  }
  return all.map((one) => one.trim());
}

// A length a `sizes` holds, as a browser reads it in a window `px` wide and `high` tall: rem, vw, vh and px, added and
// taken away in calc(), and the least or the greatest of several in min() and max(), as the core writes a display
// width, min(…, 632px), and a picture cropped to cover a box as tall as a share of the window says max(…, 75vh).
function lengthAt(text, px, high) {
  let at = 0;
  const space = () => { while (text[at] === ' ') at += 1; };
  const term = () => {
    space();
    const call = /^(calc|min|max)\(/.exec(text.slice(at));
    if (call) {
      at += call[0].length;
      const all = [expression()];
      for (space(); text[at] === ','; space()) {
        at += 1;
        all.push(expression());
      }
      assert.equal(text[at], ')', `a parenthesis closes ${call[1]}() in ${text}`);
      at += 1;
      return { calc: all[0], min: Math.min(...all), max: Math.max(...all) }[call[1]];
    }
    const unit = /^(-?[\d.]+)(rem|vw|vh|px)/.exec(text.slice(at));
    if (!unit) throw new Error(`not a length a sizes holds: ${text}`);
    at += unit[0].length;
    return Number(unit[1]) * { rem: 16, vw: px / 100, vh: high / 100, px: 1 }[unit[2]];
  };
  function expression() {
    let value = term();
    for (space(); text[at] === '+' || text[at] === '-'; space()) {
      const sign = text[at] === '-' ? -1 : 1;
      at += 1;
      value += sign * term();
    }
    return value;
  }
  const value = expression();
  assert.equal(at, text.length, `one length in ${text}`);
  return value;
}

// What a `sizes` says at a window `px` wide and `high` tall, read as a browser reads one: the first size whose condition
// holds.
function sizesAt(sizes, px, high = 900) {
  for (const size of sizesIn(sizes)) {
    const condition = /^\(min-width: ([\d.]+)rem\) (.+)$/.exec(size);
    if (!condition) return lengthAt(size, px, high);
    if (px >= Number(condition[1]) * 16) return lengthAt(condition[2], px, high);
  }
  throw new Error(`${sizes} says nothing for a window ${px}px wide`);
}

test('fromDesign\'s contexts give a body\'s image the reading column\'s width, Narrow on a wide window', () => {
  const { body } = imageContexts(design({}));
  assert.equal(body.sizes, '(min-width: 48.6363rem) 45rem, calc(94.2858vw - 0.8572rem)');
  assert.equal(body.ratio, undefined, 'a body\'s image is drawn whole');
});

// The windows' heights a context's drawing is held at: the hero's grows with the window's height, the others do not.
const HEIGHTS = { hero: [420, 900, 1600] };
test('each context\'s sizes is the width the design draws its image at, at every window from a phone to a wide screen', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    const contexts = imageContexts(r);
    for (const [context, drawn] of Object.entries(DRAWN)) {
      for (const high of HEIGHTS[context] ?? [900]) {
        for (let px = 320; px <= 3200; px += 0.25) {
          const said = sizesAt(contexts[context].sizes, px, high);
          const why = `${name}, ${context} at ${px} × ${high}px: sizes says ${said}, the design draws ${drawn(r, px, high)}`;
          assert.ok(said > drawn(r, px, high) - 0.05, why);
          // Where the drawing jumps, as a series changes its columns, the CSS's rounded numbers and the words' exact
          // ones may part by a hair, and there the wider of the two holds.
          const jumps = Math.abs(drawn(r, px - 0.1, high) - drawn(r, px + 0.1, high)) > 1;
          if (!jumps) assert.ok(said < drawn(r, px, high) + 0.05, why);
        }
      }
    }
  }
});

// The hero context counts a picture of 16:9, cropped to cover the hero's box at the design's height, as an article's
// opening draws one (the owner, 2026-11-26), so a hero the core draws loads a version that covers any picture no wider.
test('the hero context says how wide a picture of 16:9 is drawn, cropped to cover the hero\'s box at the design\'s height', () => {
  const r = design({});
  // Behind the text, half the window high: on a phone 390 × 844 the picture is drawn 750 px wide, nearly twice the
  // band's width, and on a wide screen 1440 × 900 as wide as the band.
  const { hero: context } = imageContexts(r);
  assert.equal(context.sizes, 'max(100vw, 88.8889vh)');
  assert.equal(Math.round(sizesAt(context.sizes, 390, 844)), 750);
  assert.equal(sizesAt(context.sizes, 1440, 900), 1440);
  assert.deepEqual(context, heroPictureOf(r, { ratio: 16 / 9 }));
  for (const name of ['other', 'small', 'large', 'none']) assert.deepEqual(imageContexts(design(DESIGNS[name])).hero, heroPictureOf(design(DESIGNS[name]), { ratio: 16 / 9 }), name);
});

// The presentation tells a reader how wide each context's picture is drawn on a phone and on a wide screen, from the
// same derivation as its sizes, so the two never disagree; the hero's at the window's height too.
test('the width each context draws its picture at in a window is the width the specs\' words make it', () => {
  const whole = (widths) => Object.fromEntries(Object.entries(widths).map(([context, px]) => [context, Math.round(px)]));
  assert.deepEqual(whole(drawnWidths(design({}), 390, 844)), { body: 354, gallery: 354, lightbox: 390, hero: 750, card: 354 });
  assert.deepEqual(whole(drawnWidths(design({}), 1440, 900)), { body: 720, gallery: 350, lightbox: 1440, hero: 1440, card: 575 });
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    for (const high of [420, 900, 1600]) {
      for (let px = 320; px <= 3200; px += 3.25) {
        const widths = drawnWidths(r, px, high);
        for (const [context, drawn] of Object.entries(DRAWN)) {
          const jumps = Math.abs(drawn(r, px - 0.1, high) - drawn(r, px + 0.1, high)) > 1;
          if (!jumps) assert.ok(Math.abs(widths[context] - drawn(r, px, high)) < 0.05, `${name}, ${context} at ${px} × ${high}px: ${widths[context]}, the design draws ${drawn(r, px, high)}`);
        }
      }
    }
  }
});

test('a gallery\'s pictures are drawn in its widest columns, cropped to 4:3, as the design crops them', () => {
  const { gallery } = imageContexts(design({}));
  // One column up to a window of 27.5585rem, then two, from a 32nd of a pixel on, which every engine tells apart, until the column is Narrow, and the gap still grows to 90rem.
  assert.equal(gallery.sizes, '(min-width: 89.9776rem) 21.875rem, (min-width: 48.6363rem) calc(21.9553rem - 0.0893vw), (min-width: 27.5604rem) calc(47.0536vw - 0.9733rem), calc(94.2858vw - 0.8572rem)');
  assert.equal(gallery.ratio, '4:3');
  assert.deepEqual(gallery.widths, [360, 509, 720, 1018]);
});

test('a card\'s, a hero\'s and the lightbox\'s pictures are cropped to no ratio, the lightbox\'s and a hero\'s behind its text across the window', () => {
  const { lightbox, hero: opening, card } = imageContexts(design({}));
  assert.ok(!('ratio' in lightbox) && !('ratio' in opening), 'the core takes no ratio for the lightbox, and none means the image\'s own');
  // A card crops its picture to 16:9, but a person's card to a square and a card with its picture behind to the card's
  // own height, so a crop to any one ratio would be cropped again, and a square lose its sides.
  assert.ok(!('ratio' in card), 'a card\'s picture is cropped by its card alone');
  assert.match(read('../src/components/card.css'), /\.kn-card\[data-kn-variant="person"\] > \.kn-card-picture \{ aspect-ratio: 1; \}/);
  assert.match(read('../src/components/cards.css'), /\.kn-cards\[data-kn-picture="behind"\] \.kn-card > \.kn-card-picture \{ aspect-ratio: auto; \}/);
  assert.match(read('../src/components/band.css'), /\.kn-cards\[data-kn-picture="behind"\] \.kn-card > \.kn-card-picture \{ z-index: -2; max-inline-size: none; object-fit: cover; object-position: center; \}/);
  assert.equal(lightbox.sizes, '100vw');
  // The context counts a picture of 16:9 behind the text, the band's width or as wide as half the window's height makes
  // it, as a Hero of that height says for one (the owner, 2026-11-26).
  assert.equal(opening.sizes, bandPictureSizes({ height: 'half', ratio: 16 / 9 }));
  // Up to the cap, the master's longest side, which a hero across a wide, dense screen gets and no more.
  assert.deepEqual(lightbox.widths, [360, 509, 720, 1018, 1440, 2036, 2520]);
  assert.deepEqual(opening.widths, lightbox.widths);
  // Two columns of the content area at the most, 575 px on a wide window, so 1150 at density 2.
  assert.deepEqual(card.widths, [360, 509, 720, 1018, 1440]);
  // Beside the text too, a picture of 16:9 grows with the window's height, up to the cap.
  assert.deepEqual(imageContexts(design(DESIGNS.none)).hero.widths, lightbox.widths);
});

test('a sizes says its windows by min-width alone, which every engine reads and which holds no angle bracket for a reader of the HTML to stop at', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    for (const [context, { sizes }] of Object.entries(imageContexts(design(inputs)))) assert.doesNotMatch(sizes, /[<>]/, `${name}, ${context}: ${sizes}`);
  }
});

test('a sizes has no stretch of windows narrower than a hundredth of a rem, where two of the design\'s clamps end together', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    for (const [context, { sizes }] of Object.entries(imageContexts(design(inputs)))) {
      const edges = [...sizes.matchAll(/\(min-width: ([\d.]+)rem\)/g)].map((match) => Number(match[1]));
      edges.forEach((edge, i) => assert.ok(i === 0 || edges[i - 1] - edge >= 0.01, `${name}, ${context}: ${sizes}`));
    }
  }
});

test('a body\'s widths are steps of one ladder from Narrow, from a phone at density 1 to the widest drawing at density 2', () => {
  assert.deepEqual(imageContexts(design({})).body.widths, [360, 509, 720, 1018, 1440]);
  assert.deepEqual(imageContexts(design(DESIGNS.other)).body.widths, [396, 560, 792, 1120]);
});

test('the lengths the CSS draws by, not the design file, are the CSS\'s own', () => {
  const gallery = read('../src/konzilo/konzilo.css');
  assert.match(gallery, new RegExp(`\\.konzilo-gallery \\{\\n\\s+--kn-series-minimum: ${GALLERY.minimum}rem;`));
  assert.match(gallery, new RegExp(`\\.konzilo-gallery > figure img \\{[^}]*aspect-ratio: ${GALLERY.ratio.replace(':', ' / ')};[^}]*object-fit: cover;`));
  assert.match(read('../src/components/cards.css'), new RegExp(`:is\\(\\.kn-card-grid\\.kn-cards, \\.kn-timeline, \\.kn-reasons\\) \\{\\n\\s+--kn-series-minimum: ${CARD.minimum}rem;`));
  for (const file of ['../src/konzilo/konzilo.css', '../src/components/cards.css']) {
    assert.ok(read(file).includes(`min(100%, (2 * var(--kn-series-minimum) + var(--kn-series-gap) - 100%) * ${SWITCH})`), file);
  }
  assert.match(read('../src/components/hero.css'), new RegExp(`@media \\(width <= ${HERO_STACKED}rem\\) \\{\\n\\s+\\.kn-hero\\[data-kn-picture\\] > \\.kn-hero-content`));
});

test('the lengths the CSS draws the pictures from a body by are the CSS\'s own', () => {
  const sectionCss = read('../src/components/section.css');
  assert.match(sectionCss, new RegExp(`@media \\(width >= ${SECTION.beside}rem\\) \\{\\n\\s+/\\* Rule 1: a picture first\\.`));
  assert.match(sectionCss, new RegExp(`@media \\(width >= ${SECTION.wide}rem\\) \\{\\n\\s+/\\* Rule 4: a head and an accordion alone\\.`));
  assert.equal(SECTION.share, 3 / 5);
  assert.equal((sectionCss.match(/grid-template-columns: minmax\(0, 2fr\) minmax\(0, 3fr\);/g) ?? []).length, 3, 'rules 2, 4 and 5');
  assert.ok(sectionCss.includes(`grid-template-columns: repeat(auto-fit, minmax(min(100%, ${SECTION.columns}rem), 1fr));`));
  assert.match(sectionCss, new RegExp(`max-inline-size: min\\(100%, var\\(--kn-section-offer-size, ${OFFER.narrow}rem\\)\\)`));
  assert.ok(sectionCss.includes(`--kn-section-offer-size: ${OFFER.wide}rem;`));
  assert.ok(sectionCss.includes(`.kn-section-badges img { display: block; inline-size: auto; block-size: auto; max-block-size: ${BADGE.height}rem; max-inline-size: ${BADGE.widest}rem;`));
  assert.ok(read('../src/components/hero.css').includes(`.kn-hero-logo { display: block; justify-self: start; inline-size: auto; block-size: auto; max-block-size: ${LOGO.height}rem; max-inline-size: min(100%, ${LOGO.widest}rem);`));
  const logos = read('../src/components/logos.css');
  assert.ok(logos.includes(`--kn-logo-height: ${LOGOS.height};`));
  assert.ok(logos.includes(`max-inline-size: min(${LOGOS.widest} * var(--kn-logo-height), 100%)`));
  const cards = read('../src/components/cards.css');
  assert.ok(cards.includes(`inline-size: calc(${SYMBOL.itemBox} * ${SYMBOL.size} * var(--kn-type-heading-2-size));\n    block-size: calc(${SYMBOL.size} * var(--kn-type-heading-2-size));`));
  assert.ok(cards.includes(`inline-size: ${SYMBOL.size}em;\n    block-size: ${SYMBOL.size}em;`));
  const accordion = read('../src/components/accordion.css');
  // An answer pads with the inline padding it states for a table to reach across (issue #74).
  assert.ok(accordion.includes(`.kn-accordion-content { --kn-part-inline-start: ${ACCORDION.padding / 2}em; --kn-part-inline-end: ${ACCORDION.padding / 2}em; padding-block-end: 1em; padding-inline: var(--kn-part-inline-start) var(--kn-part-inline-end); }`));
  const indent = ACCORDION.questions - ACCORDION.padding / 2;
  assert.ok(accordion.includes(`--kn-part-inline-start: calc(${indent}em - var(--kn-accordion-rule-place) - var(--kn-accordion-rule-width));\n    position: relative;\n    padding-inline: ${indent}em var(--kn-part-inline-end);`));
  // A picture cropped to cover its box: a card's at 16:9, or behind its text at least 20rem high; a section's photo up to
  // a square and 85svh beside the text, and corner to corner as tall as its band, up to 85svh beside text no taller; and
  // a hero's at least its share of the window less the header (card.css, cards.css, section.css, hero.css).
  assert.ok(read('../src/components/card.css').includes('.kn-card-picture { display: block; inline-size: 100%; aspect-ratio: 16 / 9; object-fit: cover;'));
  assert.equal(CARD.box, 9 / 16);
  assert.ok(cards.includes(`justify-content: flex-end;\n    min-block-size: ${CARD.behind}rem;`));
  assert.ok(sectionCss.includes(`min-block-size: min(100%, 100cqi, ${SECTION.most * 100}svh);`));
  assert.ok(sectionCss.includes(`max-block-size: ${SECTION.most * 100}svh;`));
  const heroCss = read('../src/components/hero.css');
  for (const [height, share] of Object.entries(HERO_HEIGHTS)) {
    const written = { 1: '', [1 / 3]: ' / 3', [1 / 2]: ' / 2', [2 / 3]: ' * 2 / 3' }[share];
    assert.ok(heroCss.includes(`.kn-hero[data-kn-height="${height}"] { --kn-hero-height: ${written ? 'calc(' : ''}var(--kn-hero-screen, calc(100svh - var(--kn-header-height)))${written}${written ? ')' : ''}; }`), height);
  }
  // The header's height, which a hero's picture bleeding beside its text reaches over (header.css).
  const header = read('../src/components/header.css');
  assert.ok(header.includes(`--kn-header-height: calc(max(${HEADER.least}rem, var(--kn-header-identity) + ${2 * HEADER.padding}rem) + ${HEADER.hairline}rem);`));
  assert.ok(header.includes(`--kn-header-cap: ${HEADER.cap};`));
  assert.ok(header.includes(`--kn-header-slogan-gap: ${HEADER.gap}rem;`) && header.includes(`calc(var(--kn-header-logo) + ${HEADER.gap}rem + var(--kn-header-name))`));
});

test('every context\'s widths cover it from the narrowest window at density 1 to its widest drawing at density 2, up to the cap, and no two widths of a design are near duplicates', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    const contexts = imageContexts(r);
    const all = [...new Set(Object.values(contexts).flatMap(({ widths }) => widths))].sort((a, b) => a - b);
    all.forEach((one, i) => assert.ok(i === 0 || all[i - 1] < 0.9 * one, `${name}: ${all[i - 1]} and ${one} are within a tenth`));
    assert.equal(all.at(-1), WIDEST, `${name}: the cap is the widest`);
    for (const [context, drawn] of Object.entries(DRAWN)) {
      const { widths } = contexts[context];
      // At its narrowest on the narrowest window, and the lowest, where a hero's picture is drawn as wide as its box;
      // growing with the window's width or, a hero's, its height, up to the cap.
      const narrowest = drawn(r, 320, 0);
      let widest = 0;
      for (let px = 320; px <= 3200; px += 1) widest = Math.max(widest, drawn(r, px));
      const growing = drawn(r, 3200) > drawn(r, 3100) || drawn(r, 3200, 1e4) > drawn(r, 3200, 900);
      const most = growing ? WIDEST : Math.min(2 * widest, WIDEST);
      const why = `${name}, ${context}: ${widths} for ${narrowest} at the narrowest and ${most} at the most`;
      assert.ok(widths[0] >= narrowest && all.filter((one) => one < widths[0]).every((one) => one < narrowest), why);
      assert.ok(widths.at(-1) >= most && widths.slice(0, -1).every((one) => one < most), why);
      assert.deepEqual(widths, all.filter((one) => one >= widths[0] && one <= widths.at(-1)), `${name}, ${context}: every step between`);
    }
  }
});

// ---------- The pictures the package draws from a body (issue #38) ----------

// A type size from page.md's words: from its least at a window of 390 px to its most at 1440 px (the design's type
// breakpoints).
const typeSize = ({ min, max }, px) => Math.min(Math.max(min, max), Math.max(Math.min(min, max), min + (max - min) * (px - 390) / 1050));
// A heading's size by the owner's formula: the body size times the base to the power of its step, the base, too, a
// straight line from its least at 390 px to its most at 1440 px.
function scaleSize(r, name, px) {
  const { ratio, 'body-size': body } = r['type-scale'];
  const share = Math.min(1, Math.max(0, (px - 390) / 1050));
  return (body.min + (body.max - body.min) * share) * (ratio.min + (ratio.max - ratio.min) * share) ** r.type[name].step;
}
const gaps = (r, px) => ({ column: fluid(r.space.roles['column-gap'], px), component: fluid(r.space.roles['component-gap'], px) });
const halfOf = (r, px) => (contentArea(r, px) - gaps(r, px).column) / 2;
// A section lays its picture beside its text from a window of 48rem, and its head beside an accordion from 60rem; a
// part of 2fr and 3fr takes three fifths (section.css).
const sideBySide = (px) => px >= 48 * 16;

// An item of a series of `count` items in a row `row` wide, `gap` apart, as cards.css lays it out: its tracks at least
// the greatest of its terms, four, three or two shares of the row a hair under each, or the whole row, each switched
// on by its term times 999 once the row is short of so many items of 15rem; the number of items sets the shares: two
// for two, three for one, three, and 5, 6 or 9 more than a multiple of 12, four and then two for 4 more than a multiple
// of 6, and four and then three for any other (the owner's rule of 2026-11-10).
function seriesItem(row, gap, count) {
  const minimum = 15 * 16;
  const [four, three, two] = [4, 3, 2].map((k) => (row - (k - 1) * gap) * 0.99 / k);
  let [wide, middle] = [four, three];
  if (count % 6 === 4) middle = two;
  if (count === 1 || count === 3 || [5, 6, 9].includes(count % 12)) [wide, middle] = [three, three];
  if (count === 2) [wide, middle] = [two, two];
  const least = Math.max(wide, Math.min(middle, (4 * minimum + 3 * gap - row) * 999), Math.min(two, (3 * minimum + 2 * gap - row) * 999), Math.min(row, (2 * minimum + gap - row) * 999));
  const tracks = Math.max(1, Math.floor((row + gap) / (least + gap)));
  return (row - (tracks - 1) * gap) / tracks;
}

// The places a series of the directives stands in, each its row and its gap in a window `px` wide: across a band's
// content area; in a section's body beside its picture, beside a heading with a form, at Narrow, or in two columns of at
// least 18rem; and in an accordion in each of them but two columns, which holds none, or beside a section's head, whose
// answer stands 0.75em in from each edge, or 1.75em from its start where it is of questions, and whose series takes the
// component gap (konzilo.md, Images, The widest place it stands in).
function seriesPlaces(r, px) {
  const { column, component } = gaps(r, px);
  const area = contentArea(r, px);
  const body = typeSize(r.type.body.size, px);
  const share = sideBySide(px) ? (area - column) * 3 / 5 : area;
  const rows = [area, sideBySide(px) ? halfOf(r, px) : area, share, Math.min(area, r.layout.narrow)];
  // Where the design sets its pictures corner to corner, the text beside a cropped picture stands in half the content
  // area less the column gap (section.css).
  if (r.section['picture-side'].startsWith('corners')) rows.push(sideBySide(px) ? area / 2 - column : area);
  return [
    ...rows.map((row) => [row, column]),
    [area >= 2 * 18 * 16 + column ? halfOf(r, px) : area, column],
    ...[...rows, px >= 60 * 16 ? (area - column) * 3 / 5 : area].flatMap((row) => [[row - 1.5 * body, component], [row - 2.5 * body, component]]),
  ];
}
const widestItem = (r, px, count) => Math.max(...seriesPlaces(r, px).map(([row, gap]) => seriesItem(row, gap, count)));

test('a series\' picture says the widest an item of so many is drawn in any place a series stands in, at every window', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    for (const count of [1, 2, 3, 4, 5, 6, 7, 9, 10, 12]) {
      const { sizes } = seriesPicture(r, count, { ratio: PHOTO });
      for (let px = 320; px <= 3200; px += 0.5) {
        const [said, drawn] = [sizesAt(sizes, px), widestItem(r, px, count)];
        const why = `${name}, a series of ${count} at ${px}px: sizes says ${said}, the widest item is ${drawn}`;
        // An answer's 2.5em takes the body size's clamp, whose vw the CSS rounds to four places, two and a half times.
        assert.ok(said > drawn - 0.1, why);
        // Where the widest place changes its columns, the next widest may be a fraction of a pixel narrower, and a
        // width never grows by more than a fifth of a pixel over a fifth of one where it does not jump.
        const jumps = Math.abs(widestItem(r, px - 0.1, count) - widestItem(r, px + 0.1, count)) > 0.3;
        if (!jumps) assert.ok(said < drawn + 0.1, why);
      }
    }
  }
});

test('a series of three or four in a band across a wide window says about as wide as it draws its items, where the card context says two columns', () => {
  const r = design({});
  // 22.9rem and 16.4rem across the band at 90rem (the triage of issue #38); an accordion draws three a little wider, and
  // a section at Narrow draws four in two.
  assert.equal(Math.round(sizesAt(seriesPicture(r, 3, { ratio: PHOTO }).sizes, 1440)), Math.round(widestItem(r, 1440, 3)));
  assert.ok(sizesAt(seriesPicture(r, 3, { ratio: PHOTO }).sizes, 1440) < 24 * 16);
  assert.ok(sizesAt(seriesPicture(r, 4, { ratio: PHOTO }).sizes, 1440) < 21 * 16);
  assert.ok(sizesAt(imageContexts(r).card.sizes, 1440) > 35 * 16);
  // One item takes a column of three, so it says as three do.
  assert.equal(seriesPicture(r, 1, { ratio: PHOTO }).sizes, seriesPicture(r, 3, { ratio: PHOTO }).sizes);
  // Its widths are the ladder's steps that cover it from the narrowest window at density 1 to its widest at density 2.
  const steps = imageContexts(r).lightbox.widths;
  for (const count of [1, 2, 3, 4, 7]) {
    let widest = 0;
    for (let px = 320; px <= 3200; px += 1) widest = Math.max(widest, widestItem(r, px, count));
    const { widths } = seriesPicture(r, count, { ratio: PHOTO });
    const why = `a series of ${count}: ${widths}, for ${widestItem(r, 320, count)} at the narrowest and ${widest} at the widest`;
    assert.equal(widths[0], steps.find((step) => step >= widestItem(r, 320, count)), why);
    assert.equal(widths.at(-1), steps.find((step) => step >= 2 * widest), why);
    assert.deepEqual(widths, steps.filter((step) => step >= widths[0] && step <= widths.at(-1)), why);
  }
  assert.throws(() => seriesPicture(r, 0), /a series of at least one item/);
});

// The places the package knows a series stands in (issue #44), each its row and its gap in a window `px` wide, by the
// section's rules (section.css): at the top of a section's body across the content area, as "Read more" and a page's
// loose blocks stand too; beside its photo, half the content area less half the column gap from 48rem; beside a photo
// corner to corner, half the content area less the column gap; after a form beside the heading, three fifths of the
// content area less the column gap from 48rem; at Narrow, as a centred section's, one with a form or a choice, and an
// article's reading column; and in a column of two of at least 18rem, body="columns". In an accordion in one of them,
// 1.5em narrower, or 2.5em where it is of questions, at the component gap; and an accordion alone beside a section's
// head stands in three fifths from 60rem (rule 4).
function knownRow(r, px, place) {
  const { column, component } = gaps(r, px);
  const area = contentArea(r, px);
  const rows = {
    across: area,
    beside: sideBySide(px) ? halfOf(r, px) : area,
    corners: sideBySide(px) ? area / 2 - column : area,
    form: sideBySide(px) ? (area - column) * 3 / 5 : area,
    narrow: Math.min(area, r.layout.narrow),
    columns: area >= 2 * 18 * 16 + column ? halfOf(r, px) : area,
    head: px >= 60 * 16 ? (area - column) * 3 / 5 : area,
  };
  if (typeof place === 'string') return [rows[place], column];
  return [rows[place.accordion] - (place.questions ? 2.5 : 1.5) * typeSize(r.type.body.size, px), component];
}
const KNOWN = [
  'across', 'beside', 'corners', 'form', 'narrow', 'columns',
  ...['across', 'beside', 'narrow', 'head'].flatMap((accordion) => [{ accordion }, { accordion, questions: true }]),
];

test('a series whose place the package knows says exactly the width an item of so many is drawn at there, at every window, and the widest where it does not', () => {
  for (const name of ['default', 'other', 'small', 'large']) {
    const r = design(DESIGNS[name]);
    for (let count = 1; count <= 12; count++) {
      for (const place of [...KNOWN, undefined]) {
        const { sizes } = seriesPicture(r, count, { ratio: PHOTO, place });
        const at = (px) => (place === undefined ? widestItem(r, px, count) : seriesItem(...knownRow(r, px, place), count));
        for (let px = 320; px <= 3200; px += 1.5) {
          const [said, drawn] = [sizesAt(sizes, px), at(px)];
          const why = `${name}, a series of ${count} ${JSON.stringify(place) ?? 'in an unknown place'} at ${px}px: sizes says ${said}, an item is drawn ${drawn}`;
          // An answer's 2.5em takes the body size's clamp, whose vw the CSS rounds to four places, two and a half times.
          assert.ok(said > drawn - 0.1, why);
          // Where the row changes its columns, the width jumps, and the sizes says the wider for a 32nd of a pixel.
          const jumps = Math.abs(at(px - 0.1) - at(px + 0.1)) > 0.3;
          if (!jumps) assert.ok(said < drawn + 0.1, why);
        }
      }
    }
  }
  // Three cards across a band on a 64rem window are drawn 17.9rem wide, where the widest of their places is a narrower
  // row's one column, 31.11rem (konzilo.md, Images).
  const r = design({});
  assert.equal(Math.round(sizesAt(seriesPicture(r, 3, { ratio: PHOTO, place: 'across' }).sizes, 1024) / 16 * 10) / 10, 17.9);
  assert.equal(Math.round(sizesAt(seriesPicture(r, 3, { ratio: PHOTO }).sizes, 1024) / 16 * 100) / 100, 31.11);
  // Its widths are the ladder's steps for that drawing, from the one that covers it on the narrowest window at density 1
  // to the one that covers its widest at density 2: steps √2 apart from Narrow, below it too, and the cap.
  const steps = [...Array.from({ length: 24 }, (_, k) => Math.round(r.layout.narrow * 2 ** ((k - 12) / 2))).filter((step) => step < WIDEST * 0.9), WIDEST];
  for (const place of KNOWN) {
    for (const count of [1, 2, 4, 7]) {
      let widest = 0;
      for (let px = 320; px <= 3200; px += 1) widest = Math.max(widest, seriesItem(...knownRow(r, px, place), count));
      const { widths } = seriesPicture(r, count, { ratio: PHOTO, place });
      const narrowest = seriesItem(...knownRow(r, 320, place), count);
      const why = `${JSON.stringify(place)}, a series of ${count}: ${widths}, for ${narrowest} at the narrowest and ${widest} at the widest`;
      assert.deepEqual(widths, steps.filter((step) => step >= steps.find((one) => one >= narrowest) && step <= steps.find((one) => one >= 2 * widest)), why);
    }
  }
  assert.throws(() => seriesPicture(r, 3, { ratio: PHOTO, place: 'aside' }), /a series stands in no place aside/);
});

// Every place the package knows a series stands in, in a design: each row a series stands in, beside a photo corner to
// corner only where the design sets its pictures so, and an accordion in each but a body in columns, which holds none,
// and alone beside a section's head, of plain answers and of questions (konzilo.md, Images, The widest place it stands
// in).
function knownPlaces(r) {
  const rows = ['across', 'beside', ...(r.section['picture-side'].startsWith('corners') ? ['corners'] : []), 'form', 'narrow', 'columns'];
  return [...rows, ...[...rows.filter((row) => row !== 'columns'), 'head'].flatMap((accordion) => [{ accordion }, { accordion, questions: true }])];
}

test('a series whose place no part says says at least the width an item of so many is drawn at in every place the package knows, at every window', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    const places = knownPlaces(r);
    for (let count = 1; count <= 12; count++) {
      const { sizes } = seriesPicture(r, count, { ratio: PHOTO });
      for (let px = 320; px <= 3200; px += 1) {
        const said = sizesAt(sizes, px);
        for (const place of places) {
          const drawn = seriesItem(...knownRow(r, px, place), count);
          // An answer's 2.5em takes the body size's clamp, whose vw the CSS rounds to four places, two and a half times.
          assert.ok(said > drawn - 0.1, `${name}, a series of ${count} at ${px}px: sizes says ${said}, an item is drawn ${drawn} ${JSON.stringify(place)}`);
        }
      }
    }
  }
});

test('a teaser whose list\'s place the package knows says exactly the width it is drawn at there, by its presentation', () => {
  for (const name of ['default', 'other', 'small']) {
    const r = design(DESIGNS[name]);
    for (const place of ['across', 'beside', 'corners', 'form', 'narrow', 'columns']) {
      for (const count of [1, 2, 3, 4, 7]) {
        for (const presentation of ['cards', 'filtered', 'featured']) {
          const pictures = teaserPictures(r, presentation, count, photos(count), { place });
          pictures.forEach(({ sizes }, n) => {
            const at = (px) => {
              const [row, gap] = knownRow(r, px, place);
              if (presentation === 'featured') return featuredItem(row, gap, n === 0);
              // A lone teaser of `cards` fills its column beside a quotation (section.css, body="columns").
              if (presentation === 'cards' && count === 1 && place === 'columns') return row;
              return seriesItem(row, gap, count);
            };
            for (let px = 320; px <= 3200; px += 2.5) {
              const [said, drawn] = [sizesAt(sizes, px), at(px)];
              const why = `${name}, ${presentation} of ${count} ${place}, teaser ${n} at ${px}px: sizes says ${said}, drawn ${drawn}`;
              assert.ok(said > drawn - 0.1, why);
              if (Math.abs(at(px - 0.1) - at(px + 0.1)) <= 0.3) assert.ok(said < drawn + 0.1, why);
            }
          });
        }
      }
      // A row's picture in `rows`, by its list's width there, whatever the number of posts (issue #12), and a document's
      // cover there, which stays beside its words on a phone (issue #45).
      const [{ sizes: photo }, { sizes: coverSizes }] = teaserPictures(r, 'rows', 2, [PHOTO, A4], { place, covers: [false, true] });
      for (const [kind, sizes, at] of [['picture', photo, (v) => rowPicture(knownRow(r, v, place)[0], v)], ['cover', coverSizes, (v) => rowCover(knownRow(r, v, place)[0])]]) {
        for (let px = 320; px <= 3200; px += 2.5) {
          const [said, drawn] = [sizesAt(sizes, px), at(px)];
          const why = `${name}, rows' ${kind} ${place} at ${px}px: sizes says ${said}, drawn ${drawn}`;
          assert.ok(said > drawn - 0.1, why);
          if (Math.abs(at(px - 0.1) - at(px + 0.1)) <= 0.3) assert.ok(said < drawn + 0.1, why);
        }
      }
    }
  }
  // A list of three across a band on a 64rem window: 17.9rem, as three cards.
  const r = design({});
  assert.equal(teaserPictures(r, 'cards', 3, photos(3), { place: 'across' })[0].sizes, seriesPicture(r, 3, { ratio: PHOTO, place: 'across' }).sizes);
});

// How wide a teaser of `presentation`, the `n`th of `count`, is drawn in a list `row` wide, where the list stands in no
// section's body in columns: featured by its list's own width, the column gap apart wherever it stands, and else as an
// item of a series of `count`, `gap` apart, the component gap in an accordion (post-list.css, cards.css).
const teaserIn = (presentation, count, n, row, gap, r, px) => (presentation === 'featured' ? featuredItem(row, gaps(r, px).column, n === 0) : seriesItem(row, gap, count));
// The ladder's steps √2 apart from Narrow, below it too, and the cap.
const ladderOf = (r) => [...Array.from({ length: 24 }, (_, k) => Math.round(r.layout.narrow * 2 ** ((k - 12) / 2))).filter((step) => step < WIDEST * 0.9), WIDEST];

test('a teaser in an item says exactly the width it is drawn at in an accordion\'s answer whose place is known, and deeper at least the widest its room lets it be drawn (issue #47)', () => {
  for (const name of ['default', 'other', 'small']) {
    const r = design(DESIGNS[name]);
    for (const place of KNOWN.filter((one) => typeof one !== 'string')) {
      for (const count of [1, 2, 3, 7]) {
        for (const presentation of ['cards', 'filtered', 'featured']) {
          teaserPictures(r, presentation, count, photos(count), { place }).forEach(({ sizes }, n) => {
            const at = (px) => teaserIn(presentation, count, n, ...knownRow(r, px, place), r, px);
            for (let px = 320; px <= 3200; px += 2.5) {
              const [said, drawn] = [sizesAt(sizes, px), at(px)];
              const why = `${name}, ${presentation} of ${count} ${JSON.stringify(place)}, teaser ${n} at ${px}px: sizes says ${said}, drawn ${drawn}`;
              assert.ok(said > drawn - 0.1, why);
              if (Math.abs(at(px - 0.1) - at(px + 0.1)) <= 0.3) assert.ok(said < drawn + 0.1, why);
            }
          });
        }
      }
    }
  }
  const r = design({});
  for (const px of [320, 390, 600, 768, 1024, 1280, 1440, 1920]) {
    const area = contentArea(r, px);
    const body = typeSize(r.type.body.size, px);
    const { column } = gaps(r, px);
    for (const count of [1, 2, 3, 4]) {
      for (const presentation of ['cards', 'filtered', 'featured']) {
        // In an accordion whose place no part says, any place an accordion stands in; in a tab, a fact box in a tab, an
        // answer in a tab and a card's words, any row up to its room.
        const accordion = KNOWN.filter((one) => typeof one !== 'string').map((place) => knownRow(r, px, place));
        for (const [within, rows] of [
          [['accordion'], accordion],
          [['tabs'], [[area, column]]], [['tabs', 'aside'], [[area, column]]], [['tabs', 'accordion'], [[area - 1.5 * body, column]]], [[{ series: 2 }], [[widestItem(r, px, 2), column]]],
        ]) {
          teaserPictures(r, presentation, count, photos(count), { place: { within } }).forEach(({ sizes }, n) => {
            const said = sizesAt(sizes, px);
            let most = 0;
            for (const [room, gap] of rows) {
              const deeper = within.length > 1 || typeof within[0] !== 'string' || within[0] !== 'accordion';
              for (let row = deeper ? Math.min(room, 100) : room; row <= room; row += 0.25) most = Math.max(most, teaserIn(presentation, count, n, row, gap, r, px));
            }
            assert.ok(said >= most - 0.5, `${presentation} of ${count} ${JSON.stringify(within)}, teaser ${n} at ${px}px: says ${said}, drawn up to ${most}`);
          });
        }
      }
    }
  }
  // An item's place is the package's: one of SERIES_ROWS, an accordion in one of them, or the parts a list stands within.
  assert.throws(() => teaserPictures(r, 'cards', 3, photos(3), { place: 'aside' }), /a series stands in no place aside/);
});

test('a teaser whose place is said is made in the ladder\'s steps from its narrowest drawing at density 1 to its widest there at density 2, no wider (issue #47)', () => {
  for (const name of ['default', 'other']) {
    const r = design(DESIGNS[name]);
    const steps = ladderOf(r);
    for (const place of ['across', 'beside', 'form', 'narrow', 'columns', { accordion: 'beside' }, { accordion: 'head', questions: true }]) {
      for (const [presentation, count] of [['cards', 1], ['cards', 3], ['filtered', 4], ['featured', 3]]) {
        teaserPictures(r, presentation, count, photos(count), { place }).forEach(({ widths }, n) => {
          const at = (px) => {
            const [row, gap] = knownRow(r, px, place);
            return presentation === 'cards' && count === 1 && place === 'columns' ? row : teaserIn(presentation, count, n, row, gap, r, px);
          };
          let most = 0;
          for (let px = 320; px <= 3200; px += 0.5) most = Math.max(most, at(px));
          const why = `${name}, ${presentation} of ${count} ${JSON.stringify(place)}, teaser ${n}: ${widths}, for ${at(320)} at the narrowest and ${most} at the widest`;
          assert.equal(widths[0], steps.find((step) => step >= at(320)), why);
          assert.equal(widths.at(-1), steps.find((step) => step >= Math.min(2 * most, WIDEST)), why);
        });
      }
    }
  }
  // The latest post of `featured` beside a section's photo is drawn at most 36rem wide in the default design, so it needs
  // no step above 1440 px at density 2, where the widest place a list stands in, across a band, asks for 2036 px.
  const r = design({});
  const [beside, widest] = [teaserPictures(r, 'featured', 3, photos(3), { place: 'beside' })[0], teaserPictures(r, 'featured', 3, photos(3))[0]];
  assert.deepEqual([beside.widths.at(-1), widest.widths.at(-1)], [1440, 2036]);
});

// How wide the one teaser of a list that asked for one post is drawn in a list `row` wide, in cards and featured alike
// (post-list.css): its picture beside its words from a list of 40rem, half the list less half the column gap, and under
// it stacked as a card as wide as the list (issue #17).
const onePost = (row, column) => (row >= 40 * 16 ? (row - column) / 2 : row);

test('the teaser of a list that asked for one post says exactly the width it is drawn at beside its words or stacked, in each place known, and at least the widest where none is or deeper (issue #17)', () => {
  for (const name of ['default', 'other', 'small', 'large']) {
    const r = design(DESIGNS[name]);
    for (const presentation of ['cards', 'featured']) {
      for (const place of [...KNOWN, undefined, { within: ['tabs'] }, { within: ['accordion'] }]) {
        const [{ sizes, widths }] = teaserPictures(r, presentation, 1, [PHOTO], { place, number: 1 });
        const rows = (px) => {
          if (place === undefined) return listPlaces(r, px);
          if (place.within?.[0] === 'tabs') return Array.from({ length: 200 }, (_, k) => contentArea(r, px) * (k + 1) / 200);
          if (place.within) return knownPlaces(r).map((one) => knownRow(r, px, one)[0]);
          return [knownRow(r, px, place)[0]];
        };
        const at = (px) => Math.max(...rows(px).map((row) => onePost(row, gaps(r, px).column)));
        let most = 0;
        for (let px = 320; px <= 3200; px += 2.5) {
          const [said, drawn] = [sizesAt(sizes, px), at(px)];
          most = Math.max(most, drawn);
          const why = `${name}, ${presentation} of one asked ${JSON.stringify(place)} at ${px}px: sizes says ${said}, drawn ${drawn}`;
          assert.ok(said > drawn - 0.5, why);
          const exact = place !== undefined && !place.within;
          if (exact && Math.abs(at(px - 0.1) - at(px + 0.1)) <= 0.3) assert.ok(said < drawn + 0.1, why);
        }
        if (place !== undefined && !place.within) {
          const steps = ladderOf(r);
          const why = `${name}, ${presentation} ${JSON.stringify(place)}: ${widths}`;
          assert.equal(widths[0], steps.find((step) => step >= at(320)), why);
          assert.equal(widths.at(-1), steps.find((step) => step >= Math.min(2 * most, WIDEST)), why);
        }
      }
    }
  }
  // Across a band on a 90rem window in the default design: half its 75rem less half the column gap, where a lone card
  // of a series takes a third of it.
  const r = design({});
  const [one] = teaserPictures(r, 'cards', 1, [16 / 9], { place: 'across', number: 1 });
  assert.equal(Math.round(sizesAt(one.sizes, 1440) / 16 * 100) / 100, Math.round((75 * 16 - gaps(r, 1440).column) / 2 / 16 * 100) / 100);
  assert.equal(teaserPictures(r, 'featured', 1, [16 / 9], { place: 'across', number: 1 })[0].sizes, one.sizes);
  // A list that asked for one post and drew more, which no core does, or filtered, draws as every other list.
  assert.equal(teaserPictures(r, 'filtered', 1, [PHOTO], { place: 'across', number: 1 })[0].sizes, teaserPictures(r, 'filtered', 1, [PHOTO], { place: 'across' })[0].sizes);
  assert.deepEqual(teaserPictures(r, 'cards', 2, photos(2), { place: 'across', number: 1 }), teaserPictures(r, 'cards', 2, photos(2), { place: 'across' }));
});

// The header's height at the most, in px (header.css): the taller of 4rem and its identity with 0.75rem above and below,
// and its 1px hairline, the identity the taller of the logo and a line of the name or the slogan, 0.66 of their size at
// its largest.
const headerMost = (r) => Math.max(64, Math.max(r.header['logo-height'], 0.66 * scaleSize(r, 'heading-5', 1e5), 0.66 * scaleSize(r, 'small', 1e5)) + 24) + 1;

// A hero's picture beside its text at `place`, of proportions `ratio`, by the hero's share of the window's height, in a
// window `px` wide and `high` tall, as tall as its media: past 40rem the hero less its band space, and bleeding the hero
// and the header; above the text, at least 16:9 of its width, and the hero less its band space and the column gap, or
// bleeding, less one band space and with the header; the hero's text none (hero.css).
function heroBesideAt(r, place, share, ratio, px, high) {
  const bleed = place.endsWith('-bleed');
  const whole = bleed ? px : contentArea(r, px);
  const header = bleed ? headerMost(r) : 0;
  const { column } = gaps(r, px);
  const band = fluid(r.space.roles.band, px);
  if (px > 40 * 16) return Math.max(whole / 2 - column / 2, ratio * (bleed ? share * high + (1 - share) * header : share * high - 2 * band));
  return Math.max(whole, ratio * Math.max(whole * 9 / 16 + header, share * high - (bleed ? band - header : 2 * band) - column));
}
// A hero's picture where the design puts it, of proportions `ratio`, cropped to cover its box at the design's height:
// behind its text the band, the window's width and at least its share of the window's height, the header's not taken
// off; beside it as heroBesideAt() says, at the end where the design has no picture.
function heroCovered(r, px, high, ratio) {
  const share = HERO_HEIGHTS[r.hero.height] ?? 0;
  if (r.hero.picture === 'behind') return Math.max(px, share * high * ratio);
  return heroBesideAt(r, r.hero.picture === 'none' ? 'end' : r.hero.picture, share, ratio, px, high);
}

// How wide the package's CSS draws each other picture it draws from a body, from the specs' words, in a window `px`
// wide and `high` tall: { picture, options, drawn }. `ratio` is a picture's width over its height. A picture cropped to
// cover its box is drawn as wide as the box, or as its height times the picture's proportions where that is wider: a
// hero's box at least its share of the window, the header's height not taken off, and the hero's text none; a
// section's photo beside its text up to a square and 85% of the window's height; and one corner to corner as tall as its
// band, up to 85% of the window's height beside text no taller.
function otherPictures(r) {
  const area = (px) => contentArea(r, px);
  const column = (px) => gaps(r, px).column;
  const beside = (px, then) => (sideBySide(px) ? then : area(px));
  // A hero's text beside its picture, and the picture, from a window past 40rem (hero.css).
  const heroHalf = (px, whole) => (px > 40 * 16 ? whole / 2 - column(px) / 2 : whole);
  const side = r.section['picture-side'];
  const heroBeside = (place, share, ratio) => (px, high) => heroBesideAt(r, place, share, ratio, px, high);
  const cropped = (ratio) => (px, high) => {
    if (!sideBySide(px)) return side === 'corners-bleed' ? px : area(px);
    if (side === 'corners') return Math.max(area(px) / 2, 0.85 * high * ratio);
    if (side === 'corners-bleed') return Math.max(px / 2, 0.85 * high * ratio);
    return Math.max(halfOf(r, px), ratio * Math.min(halfOf(r, px), 0.85 * high));
  };
  const pictures = [
    // A section's photo fills its media: beside the text half the content area less half the column gap, corner to
    // corner exactly half of it, or from the middle to the window's edge, and above the text on a narrower window the
    // content area's width or the window's (section.css), cropped to cover it beside the text.
    ...[1.5, 0.75, 16 / 9].map((ratio) => ({ picture: 'section-photo', options: { layout: 'cropped', ratio }, drawn: cropped(ratio) })),
    // A picture behind a band's text covers the band, as wide as the window, and in a hero as tall as its share.
    ...[[undefined, 0, 16 / 9], ['third', 1 / 3, 1.5], ['half', 1 / 2, 3], ['full', 1, 0.75], ['two-thirds', 2 / 3, 16 / 9]].map(([height, share, ratio]) => ({
      picture: 'band', options: { height, ratio }, drawn: (px, high) => Math.max(px, share * high * ratio),
    })),
    { picture: 'section-photo', options: { layout: 'badges' }, drawn: (px) => beside(px, halfOf(r, px)) },
    // Beside a form it is shown whole, at most 16rem wide, and 26rem beside the text.
    { picture: 'section-photo', options: { layout: 'offered' }, drawn: (px) => (sideBySide(px) ? Math.min(halfOf(r, px), 26 * 16) : Math.min(area(px), 16 * 16)) },
    // A figure in a section's body takes the body's width: across the content area, beside the picture, beside the
    // picture corner to corner, at Narrow, or in three fifths after a form beside the heading.
    { picture: 'section-body', options: { layout: 'across' }, drawn: area },
    { picture: 'section-body', options: { layout: 'beside' }, drawn: (px) => beside(px, halfOf(r, px)) },
    { picture: 'section-body', options: { layout: 'corners' }, drawn: (px) => beside(px, area(px) / 2 - column(px)) },
    { picture: 'section-body', options: { layout: 'narrow' }, drawn: (px) => Math.min(area(px), r.layout.narrow) },
    { picture: 'section-body', options: { layout: 'form' }, drawn: (px) => beside(px, (area(px) - column(px)) * 3 / 5) },
    ...['start', 'end', 'start-bleed', 'end-bleed'].flatMap((place) => [[undefined, 0, 1.5], ['half', 1 / 2, 1.5], ['full', 1, 16 / 9], ['third', 1 / 3, 3]].map(([height, share, ratio]) => ({
      picture: 'hero', options: { side: place, height, ratio }, drawn: heroBeside(place, share, ratio),
    }))),
    // A logo is 4rem high, its width by its proportions, at most 16rem and its text's width; a badge 4rem high, at most
    // 8rem wide (hero.css, section.css).
    ...[[0.5, undefined], [3, 'end'], [5, 'start-bleed'], [undefined, undefined]].map(([ratio, place]) => ({
      picture: 'hero-logo', options: { ratio, side: place }, drawn: (px) => Math.min(16 * 16, 4 * 16 * (ratio ?? Infinity), place ? heroHalf(px, area(px)) : area(px)),
    })),
    ...[0.5, 1.5, 3, undefined].map((ratio) => ({ picture: 'badge', options: { ratio }, drawn: () => Math.min(8 * 16, 4 * 16 * (ratio ?? Infinity)) })),
    // A logo in a list of logos is as high as the list's logos, 2.5rem on the narrowest window to 4.5rem at 90rem, and
    // at most four times as wide (logos.css).
    ...[0.5, 2, 6, undefined].map((ratio) => ({ picture: 'logo', options: { ratio }, drawn: (px) => fluid({ min: 40, max: 72 }, px) * Math.min(4, ratio ?? Infinity) })),
    // A card's symbol is shown whole in a box twice as wide as high at 1.25 times the size of a heading 2, or in a square
    // of 1.25em of the card's heading, a heading 5 (cards.css).
    ...[0.5, 1.5, 4, undefined].flatMap((ratio) => [
      { picture: 'symbol', options: { layout: 'item', ratio }, drawn: (px) => 1.25 * scaleSize(r, 'heading-2', px) * Math.min(2, ratio ?? Infinity) },
      { picture: 'symbol', options: { layout: 'heading', ratio }, drawn: (px) => 1.25 * scaleSize(r, 'heading-5', px) * Math.min(1, ratio ?? Infinity) },
    ]),
  ];
  return pictures;
}

test('each other picture the package draws from a body says the width its CSS draws it at, at every window', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    for (const { picture, options, drawn } of otherPictures(r)) {
      const sizes = pictureSizes(r, picture, options);
      // Every half pixel of a window 900 px tall, and every few pixels of a short and a tall one.
      for (const [high, step] of [[900, 0.5], [420, 3.25], [1600, 3.25]]) {
        for (let px = 320; px <= 3200; px += step) {
          const said = sizesAt(sizes, px, high);
          const why = `${name}, ${picture} ${JSON.stringify(options)} at ${px} × ${high}px: sizes ${sizes} says ${said}, the CSS draws ${drawn(px, high)}`;
          // Where the drawing jumps, a sizes holds the side whose box is the wider a 32nd of a pixel past the edge (The
          // edges), which beside a picture cropped to cover a box as tall as a share of the window may be the narrower.
          const [before, after] = [drawn(px - 0.1, high), drawn(px + 0.1, high)];
          const jumps = Math.abs(before - after) >= 1;
          assert.ok(said > (jumps ? Math.min(before, after, drawn(px, high)) : drawn(px, high)) - 0.05, why);
          if (!jumps) assert.ok(said < drawn(px, high) + 0.05, why);
        }
      }
    }
  }
});

test('a picture cropped to cover a box as tall as a share of the window says how wide its proportions make it there, in vh', () => {
  const r = design({});
  // The default design's hero, half the window's height, its picture behind the text: on a phone 390 × 844 a picture of
  // 1920 × 1281 is drawn 632 px wide, 422 px of its height times its proportions, where the band is 390 px wide.
  const sizes = pictureSizes(r, 'band', { height: 'half', ratio: 1920 / 1281 });
  assert.equal(sizes, 'max(100vw, 74.9415vh)');
  assert.equal(Math.round(sizesAt(sizes, 390, 844)), 633);
  assert.equal(sizesAt(sizes, 1440, 900), 1440);
  // A band as tall as its text says the window's width, whatever the picture's proportions.
  assert.equal(pictureSizes(r, 'band', { ratio: 3 }), '100vw');
  assert.equal(bandPictureSizes(), '100vw');
  assert.equal(bandPictureSizes({ height: 'third', ratio: 1.5 }), pictureSizes(design(DESIGNS.small), 'band', { height: 'third', ratio: 1.5 }), 'whatever the design');
  // A section's photo beside its text crops a portrait to no more than its own width.
  assert.equal(pictureSizes(r, 'section-photo', { layout: 'cropped', ratio: 0.75 }), pictureSizes(r, 'section-photo', { layout: 'badges' }));
  // A picture whose box grows with the window's height is made in every step up to the cap.
  assert.deepEqual(heroPictureOf(r, { ratio: 1.5 }).widths, [360, 509, 720, 1018, 1440, 2036, 2520]);
  assert.deepEqual(heroPictureOf(design(DESIGNS.other), { ratio: 1.5 }), { widths: imageContexts(design(DESIGNS.other)).lightbox.widths, sizes: pictureSizes(design(DESIGNS.other), 'hero', { side: 'end', height: 'half', ratio: 1.5 }) });
});

// A picture the CSS crops to cover its box is drawn by its proportions, which every picture the package draws so has:
// one from a body by the width and height the core writes on every raster image it makes, one made through getImage()
// by its master's, and a Band's or a Hero's by the width and height it requires. So none is guessed (the owner,
// 2026-11-26): a sizes asked for without them is refused, and a picture made through getImage() whose proportions are
// not known is no master, made in no versions, and is written as given.
test('a picture cropped to cover its box is never taken to have proportions it was not given', async () => {
  const r = design({});
  for (const [picture, options] of [['band', { height: 'half' }], ['hero', { side: 'end' }], ['section-photo', { layout: 'cropped' }], ['series', { count: 3 }], ['series', { count: 3, behind: true }]]) {
    assert.throws(() => pictureSizes(r, picture, options), /needs its proportions, its width over its height/, `${picture} ${JSON.stringify(options)}`);
  }
  assert.throws(() => bandPictureSizes({ height: 'full' }), /needs its proportions/);
  // What draws a picture whole takes one of unknown proportions at the widest it may be.
  assert.equal(pictureSizes(r, 'badge', {}), '8rem');
  // A picture made through getImage() has none where its proportions are not given.
  assert.equal(seriesPicture(r, 3), null);
  assert.equal(heroPictureOf(r), null);
  assert.deepEqual(teaserPictures(r, 'cards', 3, [1.6, undefined, 1.5]).map((picture) => picture?.sizes ?? null), [teaserPictures(r, 'cards', 3, [1.6, 1.6, 1.6])[0].sizes, null, teaserPictures(r, 'cards', 3, [1.6, 1.6, 1.6])[0].sizes]);
  // A teaser of a picture given by its address, or of a master without its size, is written as given; the others are made.
  const ctx = contextFor();
  const posts = postsOf(3).map((post, at) => ({ ...post, entry: { ...post.entry, data: { ...post.entry.data, image: [{ src: { name: 'soil', width: 1600, height: 1000 }, alt: '' }, { src: '/public/soil.webp', alt: '' }, { src: { name: 'loose', src: '/_astro/loose.webp' }, alt: '' }][at] } } }));
  const pictures = imagesIn(await presentationHtml('cards', { posts, options: {} }, ctx, { getImage })).filter((image) => image.class === 'kn-card-picture');
  assert.deepEqual(pictures.map((picture) => [picture.src, picture.sizes]), [['/_astro/soil.webp', teaserPictures(r, 'cards', 3, [1.6, 1.6, 1.6])[0].sizes], ['/public/soil.webp', undefined], ['/_astro/loose.webp', undefined]]);
});

test('a card\'s picture says as wide as its proportions make its 16:9 crop, and behind its text the card\'s, at least 20rem high', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    for (const count of [1, 2, 3, 4, 7]) {
      for (const [ratio, behind] of [[2.8, false], [1.5, false], [16 / 9, true], [0.75, true]]) {
        const { sizes } = seriesPicture(r, count, { ratio, behind });
        for (let px = 320; px <= 3200; px += 2.5) {
          const item = widestItem(r, px, count);
          const drawn = behind ? Math.max(item, 20 * 16 * ratio) : item * Math.max(1, ratio * 9 / 16);
          const jumps = Math.abs(widestItem(r, px - 0.1, count) - widestItem(r, px + 0.1, count)) > 0.3;
          const said = sizesAt(sizes, px);
          const why = `${name}, ${count} cards of ${ratio}${behind ? ' behind' : ''} at ${px}px: says ${said}, drawn ${drawn}`;
          assert.ok(said > drawn - 0.2, why);
          if (!jumps) assert.ok(said < drawn + 0.2, why);
        }
      }
    }
  }
});

// A person's card crops its portrait to a square (card.css), so a picture wider than that is drawn as wide as its
// proportions make the square's crop, and one narrower at the item's width (issue #49).
test('a person\'s portrait says as wide as its proportions make its square crop', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    for (const count of [1, 2, 3, 4, 7]) {
      for (const ratio of [1.5, 1, 0.75]) {
        const { sizes } = seriesPicture(r, count, { ratio, person: true });
        for (let px = 320; px <= 3200; px += 2.5) {
          const drawn = widestItem(r, px, count) * Math.max(1, ratio);
          const jumps = Math.abs(widestItem(r, px - 0.1, count) - widestItem(r, px + 0.1, count)) > 0.3;
          const said = sizesAt(sizes, px);
          const why = `${name}, ${count} people of ${ratio} at ${px}px: says ${said}, drawn ${drawn}`;
          assert.ok(said > drawn - 0.2, why);
          if (!jumps) assert.ok(said < drawn + 0.2, why);
        }
      }
    }
  }
});

// The widest an item of a series of `count` is drawn in any row up to `room` px wide, at either gap, by brute force.
function widestWithin(r, px, room, count) {
  const { column, component } = gaps(r, px);
  let widest = 0;
  for (let row = Math.min(room, 100); row <= room; row += 0.25) for (const gap of [column, component]) widest = Math.max(widest, seriesItem(row, gap, count));
  return widest;
}

test('a series or a figure deeper in a part than the places a series is counted in says at least the widest the room it stands in lets it be drawn', () => {
  const r = design({});
  for (const px of [320, 390, 600, 768, 1024, 1280, 1440, 1920]) {
    const area = contentArea(r, px);
    const body = typeSize(r.type.body.size, px);
    for (const count of [1, 2, 3, 4, 10]) {
      // In a tab, a choice's panel or a fact box, the content area at most; in an answer of an accordion in a tab, 1.5em
      // less; and in a card's words, the widest item of its own series.
      for (const [within, room] of [[['tabs'], area], [['choice', 'aside'], area], [['tabs', 'accordion'], area - 1.5 * body], [[{ series: 2 }], widestItem(r, px, 2)]]) {
        const said = sizesAt(seriesPicture(r, count, { within, ratio: PHOTO }).sizes, px);
        const most = widestWithin(r, px, room, count);
        assert.ok(said >= most - 0.5, `${JSON.stringify(within)}, ${count} at ${px}px: says ${said}, drawn up to ${most}`);
        assert.ok(said <= room + 0.5, `${JSON.stringify(within)}, ${count} at ${px}px: says ${said}, wider than its room ${room}`);
      }
    }
    // A figure the part passes through fills the room, at most its own width.
    assert.ok(Math.abs(sizesAt(pictureSizes(r, 'figure', { within: ['accordion'] }), px) - (area - 1.5 * body)) < 0.1, `an answer's figure at ${px}px`);
    assert.ok(Math.abs(sizesAt(pictureSizes(r, 'figure', { within: ['tabs'] }), px) - area) < 0.1, `a tab's figure at ${px}px`);
    assert.ok(Math.abs(sizesAt(pictureSizes(r, 'figure', { within: [{ series: 3 }] }), px) - widestItem(r, px, 3)) < 0.1, `a card's figure at ${px}px`);
    assert.ok(Math.abs(sizesAt(pictureSizes(r, 'figure', { within: ['tabs'], display: 300 }), px) - Math.min(area, 300)) < 0.1, `a tab's figure of 300 px at ${px}px`);
  }
  // A series in an accordion at the top of a section's body is one of the places counted, so it says what it says there.
  assert.equal(seriesPicture(r, 3, { within: ['accordion'], ratio: PHOTO }).sizes, seriesPicture(r, 3, { ratio: PHOTO }).sizes);
});

// The core gives a body's image the body's widths and the lightbox's (its versionsInBody()), so a picture the package
// draws from a body finds a version near its own width wherever it is wider than the body's narrowest version.
test('a body\'s image has a version that covers each picture the package draws from it at its widest on a dense screen, up to the cap', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    const { body, lightbox } = imageContexts(r);
    const srcset = [...new Set([...body.widths, ...lightbox.widths])].sort((a, b) => a - b);
    const all = [...otherPictures(r).map(({ picture, options }) => [`${picture} ${JSON.stringify(options)}`, pictureSizes(r, picture, options)]),
      ...[1, 2, 3, 4, 7].map((count) => [`a series of ${count}`, seriesPicture(r, count, { ratio: PHOTO }).sizes])];
    for (const [what, sizes] of all) {
      let widest = 0;
      for (let px = 320; px <= 3200; px += 1) widest = Math.max(widest, sizesAt(sizes, px));
      assert.ok(srcset.some((step) => step >= Math.min(2 * widest, WIDEST)), `${name}, ${what}: ${widest} px at the widest, versions ${srcset}`);
    }
    // From the body's narrowest version to the cap, every step of the ladder, each √2 wider than the one before.
    assert.equal(srcset.at(-1), WIDEST, name);
    srcset.slice(0, -1).forEach((step, i) => assert.ok(i === 0 || Math.abs(step / srcset[i - 1] - Math.SQRT2) < 0.01, `${name}: ${srcset}`));
  }
});

test('a picture the editor gave a display width says each size no wider where the CSS draws it no wider than its width, and not where it stretches it', () => {
  const r = design({});
  // A badge, a hero's logo, a picture beside a form and a figure in a section's body are drawn at most their own width.
  assert.equal(pictureSizes(r, 'badge', { ratio: 3, display: 100 }), 'min(8rem, 100px)');
  for (const [picture, options] of [['hero-logo', { ratio: 2 }], ['section-photo', { layout: 'offered' }], ['section-body', { layout: 'across' }], ['section-body', { layout: 'narrow' }], ['section-body', { layout: 'beside' }]]) {
    const plain = sizesIn(pictureSizes(r, picture, options));
    const capped = sizesIn(pictureSizes(r, picture, { ...options, display: 200 }));
    assert.deepEqual(capped, plain.map((size) => size.replace(/^(\(min-width: [\d.]+rem\) )?(.+)$/, '$1min($2, 200px)')), picture);
  }
  // A section's photo, a hero's picture beside its text, a logo in a list, a card's symbol and its picture are stretched to
  // their boxes, whatever their width.
  for (const [picture, options] of [['section-photo', { layout: 'cropped', ratio: PHOTO }], ['section-photo', { layout: 'badges' }], ['hero', { side: 'end', ratio: PHOTO }], ['logo', { ratio: 2 }], ['symbol', { layout: 'item', ratio: 1 }]]) {
    assert.equal(pictureSizes(r, picture, { ...options, display: 200 }), pictureSizes(r, picture, options), picture);
  }
  assert.throws(() => pictureSizes(r, 'gallery', {}), /draws no picture gallery from a body/);
});

// A picture as the core writes it into a body: its versions with the body's sizes, at its widest version's size, or at
// the display width the editor gave it, its sizes then no wider; an SVG as it is, with no versions.
const BODY_SIZES = imageContexts(design({})).body.sizes;
const master = (name, { width = 2520, height = 1680, display } = {}) => {
  const [w, h] = display ? [display, Math.round(display * height / width)] : [width, height];
  return `<img src="/_astro/${name}.webp" srcset="/_astro/${name}_360.webp 360w, /_astro/${name}_${width}.webp ${width}w" sizes="${display ? noWider(BODY_SIZES, display) : BODY_SIZES}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async">`;
};
const svgMaster = (name) => `<img src="/_astro/${name}.svg" alt="" width="200" height="50">`;
const figure = (image) => `<figure>${image}</figure>`;
const contextFor = (inputs = {}) => pageContext({ design: { project: { name: 'Example' }, resolved: design(inputs) }, title: 'A page', warn: () => {}, id: (prefix) => `${prefix}-1` });
const imagesIn = (html) => [...html.matchAll(/<img ([^>]*)>/g)].map(([, attributes]) => Object.fromEntries([...attributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, key, value]) => [key, (value ?? '').replaceAll('&amp;', '&')])));
const imageOf = (html, className) => imagesIn(html).find((image) => (image.class ?? '').split(' ').includes(className));
const cardsOf = (count, pictures = (i) => figure(master(`card-${i}`))) => Array.from({ length: count }, (_, i) => `<h3>Card ${i}</h3>${pictures(i)}<p>Its words.</p>`).join('');

test('a card\'s picture in :::cards says the widest an item of its series is drawn, by the number of cards, in every series layout', () => {
  const ctx = contextFor();
  const r = ctx.design.resolved;
  for (const count of [1, 2, 3, 4, 7]) {
    for (const attributes of [{}, { picture: 'behind' }, { type: 'navigation' }]) {
      const html = renderDirective('cards', attributes, htmlToHast(cardsOf(count), { fragment: true }), ctx);
      const pictures = imagesIn(html).filter((image) => image.class === 'kn-card-picture');
      assert.equal(pictures.length, count);
      // A picture of 3:2 in a crop of 16:9 is drawn as wide as its card; behind the text it covers a card at least 20rem
      // high, as wide as its proportions make that.
      const expected = seriesPicture(r, count, { ratio: 1.5, behind: attributes.picture === 'behind' }).sizes;
      for (const picture of pictures) assert.equal(picture.sizes, expected, `${count} cards ${JSON.stringify(attributes)}`);
      assert.match(pictures[0].srcset, /_360\.webp 360w/, 'the core\'s versions stay');
    }
  }
  assert.equal(seriesPicture(r, 3, { ratio: 1.5 }).sizes, seriesPicture(r, 3, { ratio: 16 / 9 }).sizes);
  assert.equal(sizesAt(seriesPicture(r, 3, { ratio: 1.5, behind: true }).sizes, 1440), 30 * 16);
  // A panorama is drawn wider than its card's 16:9.
  const wide = renderDirective('cards', {}, htmlToHast(cardsOf(3, (i) => figure(master(`wide-${i}`, { width: 2800, height: 1000 }))), { fragment: true }), ctx);
  assert.equal(imageOf(wide, 'kn-card-picture').sizes, seriesPicture(r, 3, { ratio: 2.8 }).sizes);
  assert.notEqual(seriesPicture(r, 3, { ratio: 2.8 }).sizes, seriesPicture(r, 3, { ratio: 16 / 9 }).sizes);
  // Every card counts, with a picture or not, as the grid counts its items.
  const some = renderDirective('cards', {}, htmlToHast(cardsOf(4, (i) => (i === 0 ? figure(master('only')) : '')), { fragment: true }), ctx);
  assert.equal(imageOf(some, 'kn-card-picture').sizes, seriesPicture(r, 4, { ratio: 1.5 }).sizes);
  // A symbol is drawn in its box by its proportions; an SVG keeps what the core wrote.
  for (const symbol of ['item', 'heading']) {
    const html = renderDirective('cards', { symbol }, htmlToHast(cardsOf(3, (i) => (i === 0 ? figure(svgMaster('mark')) : figure(master(`mark-${i}`, { width: 1600, height: 800 })))), { fragment: true }), ctx);
    const symbols = imagesIn(html);
    assert.equal(symbols[0].sizes, undefined, 'an SVG has no versions');
    assert.equal(symbols[1].sizes, pictureSizes(r, 'symbol', { layout: symbol, ratio: 2 }), symbol);
  }
});

test('a figure a part passes through, and a series deeper than the places counted, say the widest the parts they stand in let them be drawn', () => {
  const ctx = contextFor();
  const r = ctx.design.resolved;
  const tree = (html) => htmlToHast(html, { fragment: true });
  const nested = (html) => `<div data-directive="cards">${html}</div>`;
  // In an answer, 1.5em narrower than the room the accordion stands in, the content area at most; in a tab, a choice's
  // panel and a fact box, the content area; with a display width, no wider; an SVG as the core wrote it.
  const answer = renderDirective('accordion', {}, tree(`<h3>Which plan?</h3><p>Words.</p>${figure(master('answer'))}${figure(master('small', { display: 300 }))}${figure(svgMaster('seal'))}`), ctx);
  assert.deepEqual(imagesIn(answer).map((image) => image.sizes), [pictureSizes(r, 'figure', { within: ['accordion'] }), pictureSizes(r, 'figure', { within: ['accordion'], display: 300 }), undefined]);
  const tab = renderDirective('tabs', {}, tree(`<h3>One</h3>${figure(master('tab'))}`), ctx);
  assert.equal(imagesIn(tab)[0].sizes, pictureSizes(r, 'figure', { within: ['tabs'] }));
  const fact = renderDirective('aside', {}, tree(`<h3>Note</h3>${figure(master('fact'))}`), ctx);
  assert.equal(imagesIn(fact)[0].sizes, pictureSizes(r, 'figure', { within: ['aside'] }));
  // A card's words stand in an item of its series; a second picture in them is passed through so.
  const card = renderDirective('cards', {}, tree(`<h3>One</h3>${figure(master('lead'))}<p>Words.</p>${figure(master('inner'))}<h3>Two</h3><p>Words.</p>`), ctx);
  assert.deepEqual(imagesIn(card).map((image) => image.sizes), [seriesPicture(r, 2, { ratio: 1.5 }).sizes, pictureSizes(r, 'figure', { within: [{ series: 2 }] })]);
  // A series in an accordion at the top is counted; in a tab, or in an accordion in a tab, it says its room's widest.
  const counted = renderDirective('accordion', {}, tree(`<h3>Plans</h3>${nested(cardsOf(3))}`), ctx);
  assert.equal(imageOf(counted, 'kn-card-picture').sizes, seriesPicture(r, 3, { ratio: 1.5 }).sizes);
  const deep = renderDirective('tabs', {}, tree(`<h3>Plans</h3>${nested(cardsOf(3))}`), ctx);
  assert.equal(imageOf(deep, 'kn-card-picture').sizes, seriesPicture(r, 3, { ratio: 1.5, within: ['tabs'] }).sizes);
  const deeper = renderDirective('tabs', {}, tree(`<h3>Plans</h3><div data-directive="accordion"><h4>Which?</h4>${nested(cardsOf(4))}${figure(master('deep'))}</div>`), ctx);
  assert.equal(imageOf(deeper, 'kn-card-picture').sizes, seriesPicture(r, 4, { ratio: 1.5, within: ['tabs', 'accordion'] }).sizes);
  assert.equal(imagesIn(deeper).at(-1).sizes, pictureSizes(r, 'figure', { within: ['tabs', 'accordion'] }));
  assert.notEqual(seriesPicture(r, 3, { within: ['tabs'], ratio: 1.5 }).sizes, seriesPicture(r, 3, { ratio: 1.5 }).sizes);
  // A figure at the top of a section's body keeps the section's own (withBodySizes()), as before.
  const top = renderDirective('section', {}, tree(`<h2>Plans</h2><p>Words.</p>${figure(master('top'))}`), ctx);
  assert.equal(imagesIn(top)[0].sizes, pictureSizes(r, 'section-body', { layout: 'across' }));
});

test('a picture an item takes through its slot says the room of every part around it, as one drawn from its tree, and a card\'s picture keeps its own', () => {
  const ctx = contextFor();
  const r = ctx.design.resolved;
  // The sizes of each picture of a body drawn as the core draws it, through the slots, and of the same directive drawn
  // from its tree, by the pictures' ids; the lightbox's copies left out.
  const unboxed = (html) => html.replace(/<dialog[\s\S]*?<\/dialog>/g, '');
  const slotted = (markdown) => imagesIn(unboxed(rendered(markdown, ctx))).filter((image) => image.id).map((image) => [image.id, image.sizes]);
  const fromTree = (markdown) => {
    const { attributes, body } = treeOf(markdown);
    return imagesIn(renderDirective(treeOf(markdown).name, attributes, htmlToHast(withVersions(body), { fragment: true }), ctx)).filter((image) => image.id).map((image) => [image.id, image.sizes]);
  };
  for (const [markdown, expected] of [
    // A picture alone in an answer, the answer's room; in a fact box in a tab, the room of both.
    [`::::accordion\n\n### A bed\n\n${pic('answer')}\n\n::::`, [['answer', pictureSizes(r, 'figure', { within: ['accordion'] })]]],
    [`:::::tabs\n\n### Facts\n\n::::aside\n\n${pic('fact')}\n\n::::\n\n:::::`, [['fact', pictureSizes(r, 'figure', { within: ['tabs', 'aside'] })]]],
    // A series in an accordion in a tab, and a picture after it, in the room of both.
    [`::::::tabs\n\n### Plans\n\n:::::accordion\n\n#### Which?\n\n${cardsMd('s', 4, 4)}\n\n${pic('deep')}\n\n:::::\n\n::::::`, [
      ...Array.from({ length: 4 }, (_, i) => [`s-${i}`, seriesPicture(r, 4, { ratio: 16 / 9, within: ['tabs', 'accordion'] }).sizes]),
      ['deep', pictureSizes(r, 'figure', { within: ['tabs', 'accordion'] })],
    ]],
    // A picture under the label of tabs, of cards that lead on and of a list of logos, in an answer: the answer's room
    // (issue #78).
    [`:::::accordion\n\n### Which?\n\n::::tabs\n\nOur plans\n\n${pic('tabs')}\n\n#### One\n\nWords.\n\n::::\n\n:::::`, [['tabs', pictureSizes(r, 'figure', { within: ['accordion'] })]]],
    [`:::::accordion\n\n### Which?\n\n::::cards{type="navigation"}\n\nWhere next\n\n${pic('cards')}\n\nMore words.\n\n#### [A page](/a/)\n\n::::\n\n:::::`, [['cards', pictureSizes(r, 'figure', { within: ['accordion'] })]]],
    [`:::::accordion\n\n### Which?\n\n::::list{type="logos"}\n\nTrusted by\n\n${pic('logos')}\n\n- A name\n\n::::\n\n:::::`, [['logos', pictureSizes(r, 'figure', { within: ['accordion'] })]]],
    // A card's own picture is drawn from the tree, at its series' width, and a second one in its words through its slot,
    // in the room an item of its series leaves.
    [`::::cards\n\n### One\n\n${pic('lead')}\n\nWords.\n\n${pic('inner')}\n\n### Two\n\nWords.\n\n::::`, [
      ['lead', seriesPicture(r, 2, { ratio: 1.5 }).sizes], ['inner', pictureSizes(r, 'figure', { within: [{ series: 2 }] })],
    ]],
  ]) {
    const why = markdown.replace(/\n+/g, ' ');
    assert.deepEqual(slotted(markdown), expected, why);
    assert.deepEqual(fromTree(markdown), expected, `${why}, from its tree`);
  }
  // Through its slot a picture has its lightbox; a card's own has none.
  const card = rendered(`::::cards\n\n### One\n\n${pic('lead')}\n\nWords.\n\n${pic('inner')}\n\n::::`, ctx);
  assert.match(card, /<img class="kn-card-picture"[^>]* id="lead"[^>]*><h3/);
  assert.match(card, /<figure><img id="inner"[^>]*><\/figure><dialog class="konzilo-modal konzilo-lightbox"/);
  assert.equal((card.match(/<dialog/g) ?? []).length, 1);
});

test('a section\'s photo, its badges and a figure in its body say the widths the section draws them at, by its layout', () => {
  const tree = (html) => htmlToHast(html, { fragment: true });
  for (const inputs of [{}, side('corners'), side('corners-bleed')]) {
    const ctx = contextFor(inputs);
    const r = ctx.design.resolved;
    // A photo beside the text, cropped, with a figure after the body's words.
    const cropped = renderDirective('section', {}, tree(`${figure(master('photo'))}<h2>Plans</h2><p>Words.</p><p>More words.</p>${figure(master('after'))}`), ctx);
    assert.equal(imageOf(cropped, 'kn-section-picture').sizes, pictureSizes(r, 'section-photo', { layout: 'cropped', ratio: 1.5 }));
    const corners = r.section['picture-side'].startsWith('corners');
    assert.equal(imagesIn(cropped).at(-1).sizes, pictureSizes(r, 'section-body', { layout: corners ? 'corners' : 'beside' }));
    // With badges, which the core gave display widths, the photo is not cropped to the band's corners.
    const badged = renderDirective('section', {}, tree(`${figure(master('photo'))}${figure(master('badge', { width: 1200, height: 400, display: 240 }))}${figure(svgMaster('seal'))}<h2>Plans</h2><p>Words.</p>`), ctx);
    assert.equal(imageOf(badged, 'kn-section-picture').sizes, pictureSizes(r, 'section-photo', { layout: 'badges' }));
    const [, badge, seal] = imagesIn(badged);
    assert.equal(badge.sizes, pictureSizes(r, 'badge', { ratio: 3, display: 240 }));
    assert.equal(seal.sizes, undefined);
    // Beside a form the photo is offered, shown whole.
    const offered = renderDirective('section', {}, tree(`${figure(master('product'))}<h2>Order</h2><div data-directive="form" data-name="contact"></div>`), ctx);
    assert.equal(imageOf(offered, 'kn-section-picture').sizes, pictureSizes(r, 'section-photo', { layout: 'offered' }));
  }
  const ctx = contextFor();
  const r = ctx.design.resolved;
  const bodyFigure = (html, attributes = {}, options = {}) => imagesIn(renderDirective('section', attributes, tree(html), ctx, options)).at(-1).sizes;
  const capped = (layout) => pictureSizes(r, 'section-body', { layout, display: 600 });
  const late = figure(master('late', { display: 600 }));
  assert.equal(bodyFigure(`<h2>Plans</h2><p>Words.</p>${late}`), capped('across'));
  assert.equal(bodyFigure(`<h2>Plans</h2><p>Words.</p>${late}`, { align: 'center' }), capped('narrow'));
  assert.equal(bodyFigure(`<h2>Plans</h2><p>Words.</p><div data-directive="form" data-name="contact"></div>${late}`), capped('narrow'));
  assert.equal(bodyFigure(`<h2>Plans</h2><div data-directive="form" data-name="contact"></div>${late}`), capped('form'));
  // Its body as the core drew it in its blocks' slots: the figure, and the lightbox's dialog after it, which keeps its own.
  const slot = `<figure><button class="konzilo-lightbox-open" type="button">${master('late', { display: 600 })}</button></figure><dialog class="konzilo-modal konzilo-lightbox"><img src="/_astro/late.webp" srcset="/_astro/late_2520.webp 2520w" sizes="100vw" alt=""></dialog>`;
  const fromSlot = renderDirective('section', {}, tree(`<h2>Plans</h2><p>Words.</p>${late}`), ctx, { slots: { 'block-1': '<p>Words.</p>', 'block-2': slot } });
  assert.deepEqual(imagesIn(fromSlot).map((image) => image.sizes), [capped('across'), '100vw']);
});

test('the page parts\' Section draws its photo, badges and the figures in its body with the sizes a section draws them at', () => {
  const ctx = contextFor();
  const r = ctx.design.resolved;
  const drawn = (html) => `${html}<dialog class="konzilo-modal konzilo-lightbox"><img src="/_astro/x.webp" sizes="100vw" alt=""></dialog>`;
  const body = [figure(master('photo')), figure(master('badge', { width: 800, height: 400 })), '<h2>Plans</h2>', '<p>Words.</p>', figure(master('after'))].map(drawn).join('');
  const html = looseSection(body, ctx);
  assert.deepEqual(imagesIn(html).filter((image) => image.sizes !== '100vw').map((image) => image.sizes), [
    pictureSizes(r, 'section-photo', { layout: 'badges' }), pictureSizes(r, 'badge', { ratio: 2 }), pictureSizes(r, 'section-body', { layout: 'beside' }),
  ]);
  const plain = section({ heading: 'Plans', body: `<p>Words.</p>${drawn(figure(master('after')))}`, align: 'center' }, ctx);
  assert.equal(imagesIn(plain)[0].sizes, pictureSizes(r, 'section-body', { layout: 'narrow' }));
  // A page's body draws its loose blocks so too.
  assert.equal(imagesIn(pageBody(body, ctx, { title: false }))[0].sizes, pictureSizes(r, 'section-photo', { layout: 'badges' }));
  // Without the page's design, as a template that never called designPage() has it, a picture keeps the core's sizes.
  assert.equal(imagesIn(section({ heading: 'Plans', body: drawn(figure(master('after'))) }))[0].sizes, BODY_SIZES);
});

// A body's Markdown as the core renders it with the package's components, its post lists drawn by `lists`, each its
// presentation's HTML in the order they stand, and its pictures with versions.
const rendered = (markdown, ctx, lists = []) => renderBody(withVersions(bodyHtml(markdown)), ctx, { dialogs: 0, postList: () => lists.shift() });
const sizesOf = (html, prefix) => imagesIn(html).filter((image) => image.id?.startsWith(prefix)).map((image) => image.sizes);

test('a section writes on each series in its body, and in an accordion there, the sizes of the place its layout gives it, from its tree or its slot', async () => {
  for (const name of ['default', 'small', 'large']) {
    const ctx = contextFor(DESIGNS[name]);
    const r = ctx.design.resolved;
    const corners = cornerToCorner(r);
    const series = (place, count = 3, options = {}) => Array(count).fill(seriesPicture(r, count, { ratio: 16 / 9, place, ...options }).sizes);
    // Each place by the section's rules; the cards' pictures are 16:9, which a card's crop draws as wide as its card.
    for (const [markdown, place] of [
      [`::::section\n\n## Plans\n\n${cardsMd('s', 3)}\n\n::::`, 'across'],
      [`::::section\n\n${pic('photo')}\n\n## Plans\n\n${cardsMd('s', 3)}\n\n::::`, corners ? 'corners' : 'beside'],
      [`::::section\n\n${pic('photo')}\n\n${pic('badge', 800, 400)}\n\n## Plans\n\n${cardsMd('s', 3)}\n\n::::`, 'beside'],
      [`::::section{align="center"}\n\n## Plans\n\n${cardsMd('s', 3)}\n\n::::`, 'narrow'],
      [`::::section\n\n## Plans\n\nWords.\n\n::form{name="contact"}\n\n${cardsMd('s', 3)}\n\n::::`, 'narrow'],
      [`::::section\n\n## Order\n\n::form{name="contact"}\n\n${cardsMd('s', 3)}\n\n::::`, 'form'],
      [`::::section{body="columns"}\n\n## Plans\n\n${cardsMd('s', 3)}\n\n> A quotation.\n\n::::`, 'columns'],
      [`:::::section\n\n::::accordion{first="open"}\n\n### Plans\n\n${cardsMd('s', 3)}\n\n::::\n\n:::::`, { accordion: 'across' }],
      [`:::::section\n\n::::accordion{first="open"}\n\n### Which plan?\n\n${cardsMd('s', 3)}\n\n::::\n\n:::::`, { accordion: 'across', questions: true }],
      [`:::::section\n\n${pic('photo')}\n\n## Plans\n\n::::accordion{first="open"}\n\n### Plans\n\n${cardsMd('s', 3)}\n\n::::\n\n:::::`, { accordion: corners ? 'corners' : 'beside' }],
      // A head and an accordion alone stand side by side from 60rem, centred or not (rule 4); with an intro before its
      // items, the accordion is not alone, and stands across.
      [`:::::section\n\n## Plans\n\n::::accordion{first="open"}\n\n### Plans\n\n${cardsMd('s', 3)}\n\n::::\n\n:::::`, { accordion: 'head' }],
      [`:::::section{align="center"}\n\n## Plans\n\n::::accordion{first="open"}\n\n### Which plan?\n\n${cardsMd('s', 3)}\n\n::::\n\n:::::`, { accordion: 'head', questions: true }],
      [`:::::section\n\n## Plans\n\n::::accordion{first="open"}\n\nOur plans.\n\n### Plans\n\n${cardsMd('s', 3)}\n\n::::\n\n:::::`, { accordion: 'across' }],
    ]) {
      const why = `${name}: ${markdown.replace(/\n+/g, ' ')}`;
      // The section takes its body from its slot, as the core drew it, and draws it from its tree where it has none.
      assert.deepEqual(sizesOf(rendered(markdown, ctx), 's-'), series(place), why);
      const tree = treeOf(markdown);
      assert.deepEqual(sizesOf(renderDirective('section', tree.attributes, htmlToHast(withVersions(tree.body), { fragment: true }), ctx), 's-'), series(place), `${why}, from its tree`);
    }
  }
  const ctx = contextFor();
  const r = ctx.design.resolved;
  // Behind their text, and of navigation, the cards say their place's too.
  assert.deepEqual(sizesOf(rendered(`::::section\n\n## Plans\n\n${cardsMd('s', 4, 3, { attributes: '{picture="behind"}' })}\n\n::::`, ctx), 's-'), Array(4).fill(seriesPicture(r, 4, { ratio: 16 / 9, behind: true, place: 'across' }).sizes));
  assert.deepEqual(sizesOf(rendered(`::::section\n\n## Plans\n\n${cardsMd('s', 2, 3, { attributes: '{type="navigation"}' })}\n\n::::`, ctx), 's-'), Array(2).fill(seriesPicture(r, 2, { ratio: 16 / 9, place: 'across' }).sizes));
  // People's portraits say their place's, cropped to a square, from the section's slot and from its tree, and in a tab
  // its room's upper bound (issue #49).
  const people = `::::section\n\n## Our team\n\n${cardsMd('s', 3, 3, { attributes: '{type="people"}' })}\n\n::::`;
  const square = Array(3).fill(seriesPicture(r, 3, { ratio: 16 / 9, person: true, place: 'across' }).sizes);
  assert.deepEqual(sizesOf(rendered(people, ctx), 's-'), square);
  const peopleTree = treeOf(people);
  assert.deepEqual(sizesOf(renderDirective('section', peopleTree.attributes, htmlToHast(withVersions(peopleTree.body), { fragment: true }), ctx), 's-'), square);
  assert.deepEqual(sizesOf(rendered(`:::::section\n\n::::tabs\n\n### Team\n\n${cardsMd('s', 3, 3, { attributes: '{type="people"}' })}\n\n### Prices\n\nWords.\n\n::::\n\n:::::`, ctx), 's-'), Array(3).fill(seriesPicture(r, 3, { ratio: 16 / 9, person: true, within: ['tabs'] }).sizes));
  // A series in a tab, deeper than the places a section knows, keeps the room's upper bound.
  assert.deepEqual(sizesOf(rendered(`:::::section\n\n::::tabs\n\n### Plans\n\n${cardsMd('s', 3)}\n\n### Prices\n\nWords.\n\n::::\n\n:::::`, ctx), 's-'), Array(3).fill(seriesPicture(r, 3, { ratio: 16 / 9, within: ['tabs'] }).sizes));
  // A post list in a section's body, which only its slot holds, says its place's, each teaser by its own proportions; an
  // SVG, which has no versions, and a teaser of no master keep what they had.
  const lists = await Promise.all([['cards', 3], ['featured', 3], ['filtered', 4], ['cards', 1]].map(([presentation, count]) => presentationHtml(presentation, { posts: postsOf(count), options: {} }, ctx, { getImage })));
  const teasers = (html) => imagesIn(html).filter((image) => image.class === 'kn-card-picture').map((image) => image.sizes);
  const across = rendered(`::::section\n\n## Journal\n\n::post-list{type="article" number="3" presentation="cards"}\n\n::::`, ctx, [lists[0]]);
  assert.deepEqual(teasers(across), teaserPictures(r, 'cards', 3, Array(3).fill(1.6), { place: 'across' }).map(({ sizes }) => sizes));
  const narrow = rendered(`:::::section\n\n## Journal\n\n::post-list{type="article" number="3" presentation="featured"}\n\n::post-list{type="article" number="4" presentation="filtered"}\n\n::form{name="contact"}\n\n:::::`, ctx, [lists[1], lists[2]]);
  assert.deepEqual(teasers(narrow), [...teaserPictures(r, 'featured', 3, Array(3).fill(1.6), { place: 'narrow' }), ...teaserPictures(r, 'filtered', 4, Array(4).fill(1.6), { place: 'narrow' })].map(({ sizes }) => sizes));
  const columns = rendered(`::::section{body="columns"}\n\n## Journal\n\n::post-list{type="article" number="1" presentation="cards"}\n\n> A quotation.\n\n::::`, ctx, [lists[3]]);
  assert.deepEqual(teasers(columns), [teaserPictures(r, 'cards', 1, [1.6], { place: 'columns' })[0].sizes]);
  assert.notEqual(teasers(columns)[0], teaserPictures(r, 'cards', 1, [1.6])[0].sizes);
  // A list that asked for one post says its place's for its teaser across its row, in cards and featured, beside a
  // quotation too, where it stacks in its column unless the column is wide enough (issue #17).
  const ones = await Promise.all(['cards', 'featured', 'cards'].map((presentation) => presentationHtml(presentation, { posts: postsOf(1), options: {}, list: { total: 4 } }, ctx, { getImage })));
  const oneAcross = rendered(`:::::section\n\n## Journal\n\n::post-list{type="article" number="1" presentation="cards"}\n\n::post-list{type="article" number="1" presentation="featured"}\n\n:::::`, ctx, [ones[0], ones[1]]);
  assert.deepEqual(teasers(oneAcross), ['cards', 'featured'].map((presentation) => teaserPictures(r, presentation, 1, [1.6], { place: 'across', number: 1 })[0].sizes));
  const oneColumn = rendered(`::::section{body="columns"}\n\n## Journal\n\n::post-list{type="article" number="1" presentation="cards"}\n\n> A quotation.\n\n::::`, ctx, [ones[2]]);
  assert.deepEqual(teasers(oneColumn), [teaserPictures(r, 'cards', 1, [1.6], { place: 'columns', number: 1 })[0].sizes]);
  // A list of rows with pictures says its place's for each row's picture, at Narrow beside a form (issue #12).
  const rowsList = await presentationHtml('rows', { posts: postsOf(3), options: { pictures: true } }, ctx, { getImage });
  const rowPictures = (html) => [...html.matchAll(/<a class="kn-content-picture"[^>]*><img ([^>]*)>/g)].map(([, attributes]) => /sizes="([^"]*)"/.exec(attributes)[1]);
  assert.deepEqual(rowPictures(rowsList), Array(3).fill(teaserPictures(r, 'rows', 3, Array(3).fill(1.6))[0].sizes));
  const rowsNarrow = rendered(`:::::section\n\n## Journal\n\n::post-list{type="article" number="3" presentation="rows" pictures="true"}\n\n::form{name="contact"}\n\n:::::`, ctx, [rowsList]);
  assert.deepEqual(rowPictures(rowsNarrow), Array(3).fill(teaserPictures(r, 'rows', 3, Array(3).fill(1.6), { place: 'narrow' })[0].sizes));
  assert.notEqual(rowPictures(rowsNarrow)[0], rowPictures(rowsList)[0]);
  // A document's cover in a row, where its post has no picture of its own, says its place's as a cover (issue #45).
  const reports = postsOf(2).map((post, at) => ({ ...post, entry: { ...post.entry, data: { title: `Report ${at}` } }, documents: [{ address: `/documents/r${at}.pdf`, title: 'R', type: 'PDF', sizeText: '1\u00a0MB', cover: { src: { name: `cover-${at}`, width: 1240, height: 1754 }, alt: '' } }] }));
  const coversList = await presentationHtml('rows', { posts: [postsOf(1)[0], ...reports], options: { pictures: true } }, ctx, { getImage: async (options) => ({ ...(await getImage(options)), attributes: options.src.name.startsWith('cover') ? { width: 1240, height: 1754 } : { width: 1600, height: 1000 } }) });
  const covers = rendered(`:::::section\n\n## Reports\n\n::post-list{type="report" number="3" presentation="rows" pictures="true"}\n\n::form{name="contact"}\n\n:::::`, ctx, [coversList]);
  const [narrowPhoto, narrowCover] = teaserPictures(r, 'rows', 2, [1.6, 1240 / 1754], { place: 'narrow', covers: [false, true] });
  assert.deepEqual(rowPictures(covers), [narrowPhoto.sizes, narrowCover.sizes, narrowCover.sizes]);
  assert.notEqual(narrowPhoto.sizes, narrowCover.sizes);
  assert.equal((covers.match(/data-kn-cover/g) ?? []).length, 2);
  const loose = await presentationHtml('cards', { posts: [{ entry: { id: 'loose', data: { title: 'Loose', image: { src: '/public/soil.webp', alt: '' } } }, url: '/loose/' }, ...postsOf(1)], options: {} }, ctx, { getImage });
  assert.deepEqual(teasers(rendered(`::::section\n\n## Journal\n\n::post-list{type="article" number="2" presentation="cards"}\n\n::::`, ctx, [loose])), [undefined, teaserPictures(r, 'cards', 2, [undefined, 1.6], { place: 'across' })[1].sizes]);
});

test('the page parts write on each series the sizes of where they put it, and a body no part wraps keeps the widest of every place', () => {
  const ctx = contextFor();
  const r = ctx.design.resolved;
  const series = (place, count = 3) => Array(count).fill(seriesPicture(r, count, { ratio: 16 / 9, place }).sizes);
  const cards = rendered(cardsMd('s', 3), ctx);
  const accordion = (heading) => rendered(`::::accordion{first="open"}\n\n### ${heading}\n\n${cardsMd('s', 3)}\n\n::::`, ctx);
  // Where nothing says where a body stands, as a template that draws <Body> alone, the widest of every place.
  assert.deepEqual(sizesOf(cards, 's-'), series(undefined));
  // A page's loose blocks stand in a section of their own, read by its rules: across a band, and a head and an accordion
  // alone side by side; a band of the body keeps its own.
  assert.deepEqual(sizesOf(pageBody(cards, ctx, { title: false }), 's-'), series('across'));
  assert.deepEqual(sizesOf(pageBody(`<h2 id="plans">Plans</h2>${accordion('Plans')}`, ctx, { title: false }), 's-'), series({ accordion: 'head' }));
  assert.deepEqual(sizesOf(pageBody(rendered(`::::section{align="center"}\n\n## Plans\n\n${cardsMd('s', 3)}\n\n::::`, ctx), ctx), 's-'), series('narrow'));
  // A template's Section by its own rules, and its title band's body as a section's; without the page's design the
  // series keeps what it has.
  assert.deepEqual(sizesOf(section({ heading: 'Plans', body: cards }, ctx), 's-'), series('across'));
  assert.deepEqual(sizesOf(section({ heading: 'Plans', body: cards, align: 'center' }, ctx), 's-'), series('narrow'));
  assert.deepEqual(sizesOf(section({ heading: 'Plans', body: cards }), 's-'), series(undefined));
  assert.deepEqual(sizesOf(titleBand(ctx, { body: cards }), 's-'), series('across'));
  assert.deepEqual(sizesOf(titleBand(ctx, { body: accordion('Which plan?') }), 's-'), series({ accordion: 'head', questions: true }));
  // An article's body, its reading column at Narrow, an accordion in it too.
  assert.deepEqual(sizesOf(articleBody(cards, ctx), 's-'), series('narrow'));
  assert.deepEqual(sizesOf(articleBody(accordion('Plans'), ctx), 's-'), series({ accordion: 'narrow' }));
  // "Read more" stands across a band: its teasers' widths and sizes are a list's of so many there, by each picture's
  // proportions.
  const image = { src: { name: 'soil', width: 1600, height: 1000 }, alt: '' };
  assert.deepEqual(readMorePicture(ctx, 3, image), seriesPicture(r, 3, { list: true, ratio: 1.6, place: 'across' }));
  assert.equal(readMorePicture(ctx, 3, { src: '/public/soil.webp', alt: '' }), null);
});

test('the Details page lists a card\'s sizes across a band by its number of cards, and each other place where they differ', () => {
  for (const name of ['default', 'inverted', 'large']) {
    const r = design(DESIGNS[name]);
    // Across a band, from one card to eight, those of one sizes together, for a photo of 3:2; behind its text too.
    const series = bodyPictures(r).filter(({ picture }) => picture === 'series');
    assert.deepEqual(series.flatMap(({ counts }) => counts).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8], name);
    for (const { counts, sizes } of series) for (const count of counts) assert.equal(sizes, seriesPicture(r, count, { ratio: PHOTO, place: 'across' }).sizes, `${name}, ${count} cards`);
    for (const { counts, sizes } of bodyPictures(r).filter(({ picture }) => picture === 'series-behind')) {
      for (const count of counts) assert.equal(sizes, seriesPicture(r, count, { ratio: PHOTO, behind: true, place: 'across' }).sizes, `${name}, ${count} cards behind`);
    }
    // Each other place, a row of what differs there from across a band: a card's by its number of cards, `featured`'s
    // teasers where a list stands, and where no part says where it stands, a list's teasers too.
    const rows = placeRows(r);
    const across = (count) => seriesPicture(r, count, { ratio: PHOTO, place: 'across' }).sizes;
    const [first, other] = teaserPictures(r, 'featured', 2, photos(2), { place: 'across' });
    for (const { key, place, entries } of rows) {
      assert.ok(entries.length > 0, `${name}, ${key}: only a place that differs has a row`);
      for (const entry of entries) {
        const why = `${name}, ${key}, ${entry.key}`;
        if (entry.picture === 'series') {
          for (const count of entry.counts) {
            assert.equal(entry.sizes, seriesPicture(r, count, { ratio: PHOTO, place }).sizes, why);
            assert.notEqual(entry.sizes, across(count), why);
          }
        } else if (entry.picture === 'teaser') {
          for (const count of entry.counts) assert.equal(entry.sizes, teaserPictures(r, 'filtered', count, photos(count), { place })[0].sizes, why);
        } else if (entry.picture === 'teaser-one') {
          // The one post a list asked for, across its row (issue #17).
          assert.equal(entry.sizes, teaserPictures(r, 'cards', 1, [PHOTO], { place, number: 1 })[0].sizes, why);
          assert.notEqual(entry.sizes, teaserPictures(r, 'cards', 1, [PHOTO], { place: 'across', number: 1 })[0].sizes, why);
        } else if (entry.picture === 'teaser-cover') {
          // A document's cover in `rows`, whole (issue #45).
          assert.equal(entry.sizes, teaserPictures(r, 'rows', 1, [A4], { place, covers: [true] })[0].sizes, why);
          assert.notEqual(entry.sizes, teaserPictures(r, 'rows', 1, [A4], { place: 'across', covers: [true] })[0].sizes, why);
        } else if (entry.picture === 'teaser-row') {
          // A row's picture in `rows`, whatever the number of posts (issue #12).
          assert.equal(entry.sizes, teaserPictures(r, 'rows', 1, [PHOTO], { place })[0].sizes, why);
          assert.notEqual(entry.sizes, teaserPictures(r, 'rows', 1, [PHOTO], { place: 'across' })[0].sizes, why);
        } else {
          const [latest, next] = teaserPictures(r, 'featured', 2, photos(2), { place });
          assert.equal(entry.sizes, (entry.picture === 'featured-first' ? latest : next).sizes, why);
          assert.notEqual(entry.sizes, (entry.picture === 'featured-first' ? first : other).sizes, why);
        }
      }
    }
    const keys = rows.map(({ key }) => key);
    assert.ok(keys.includes('accordion-head-questions') && keys.at(-1) === 'unknown', `${name}: ${keys}`);
    assert.equal(keys.includes('corners'), cornerToCorner(r), `${name}: corner to corner where the design sets it`);
    // Where Narrow is wider than Wide, a section at Narrow draws a series as across a band.
    assert.equal(keys.includes('narrow'), r.layout.narrow < r.layout.wide, `${name}: ${keys}`);
  }
  // A lone teaser of `cards` fills its column beside a quotation; each teaser is made in the widths of its place, which
  // the section around its list tells the presentation (issue #47).
  const r = design({});
  const lone = teaserRows(r).find(({ key }) => key === 'teaser-lone');
  assert.deepEqual([lone.sizes, lone.widths], ['sizes', 'widths'].map((key) => teaserPictures(r, 'cards', 1, [PHOTO], { place: 'columns' })[0][key]));
  // The one post a list asked for, in cards or featured, across a band beside its words (issue #17).
  const one = teaserRows(r).find(({ key }) => key === 'teaser-one');
  assert.deepEqual([one.sizes, one.widths], ['sizes', 'widths'].map((key) => teaserPictures(r, 'featured', 1, [PHOTO], { place: 'across', number: 1 })[0][key]));
  assert.ok(placeRows(r).find(({ key }) => key === 'narrow').entries.some(({ picture }) => picture === 'teaser-one'));
  // A row's picture in rows, across a band, and at Narrow, where it is drawn narrower (issue #12).
  const row = teaserRows(r).find(({ key }) => key === 'teaser-row');
  assert.deepEqual([row.sizes, row.widths], ['sizes', 'widths'].map((key) => teaserPictures(r, 'rows', 3, photos(3), { place: 'across' })[0][key]));
  assert.ok(placeRows(r).find(({ key }) => key === 'narrow').entries.some(({ picture }) => picture === 'teaser-row'));
  // A document's cover in rows, across a band, and at Narrow, where it is drawn narrower (issue #45).
  const coverRow = teaserRows(r).find(({ key }) => key === 'teaser-cover');
  assert.deepEqual([coverRow.sizes, coverRow.widths], ['sizes', 'widths'].map((key) => teaserPictures(r, 'rows', 1, [A4], { place: 'across', covers: [true] })[0][key]));
  assert.ok(placeRows(r).find(({ key }) => key === 'narrow').entries.some(({ picture }) => picture === 'teaser-cover'));
  for (const { counts, sizes, widths } of teaserRows(r).filter(({ picture }) => picture === 'teaser')) {
    for (const count of counts) assert.deepEqual([sizes, widths], ['sizes', 'widths'].map((key) => teaserPictures(r, 'filtered', count, photos(count), { place: 'across' })[0][key]));
  }
});

test('a hero\'s picture beside its text and its logo, and a logo in a list of logos, say the widths they are drawn at', () => {
  for (const place of ['start', 'end', 'start-bleed', 'end-bleed', 'behind']) {
    const ctx = contextFor(hero(place));
    const r = ctx.design.resolved;
    const html = renderDirective('hero', {}, htmlToHast(`${figure(master('logo', { width: 1000, height: 250 }))}<p>Start small.</p>${figure(master('beds'))}`, { fragment: true }), ctx);
    const beside = place !== 'behind';
    assert.equal(imageOf(html, 'kn-hero-logo').sizes, pictureSizes(r, 'hero-logo', { ratio: 4, side: beside ? place : undefined }), place);
    // Beside the text or behind it, by the hero's height, the design's or the directive's own, and the picture's
    // proportions, 3:2 here.
    const picture = imagesIn(html).at(-1);
    assert.equal(picture.sizes, beside ? pictureSizes(r, 'hero', { side: place, height: 'half', ratio: 1.5 }) : pictureSizes(r, 'band', { height: 'half', ratio: 1.5 }), place);
    const full = imagesIn(renderDirective('hero', { height: 'full' }, htmlToHast(`<p>Start small.</p>${figure(master('beds'))}`, { fragment: true }), ctx)).at(-1);
    assert.equal(full.sizes, beside ? pictureSizes(r, 'hero', { side: place, height: 'full', ratio: 1.5 }) : 'max(100vw, 150vh)', place);
  }
  const ctx = contextFor();
  const html = renderDirective('list', { type: 'logos' }, htmlToHast(`<p>Trusted by</p><ul><li>${master('grower', { width: 900, height: 300 })}</li><li><a href="/a/">${svgMaster('mark')}</a></li></ul>`, { fragment: true }), ctx);
  const [grower, mark] = imagesIn(html);
  assert.equal(grower.sizes, pictureSizes(ctx.design.resolved, 'logo', { ratio: 3 }));
  assert.equal(mark.sizes, undefined);
});

// ---------- A post list's teasers and an article's opening (issue #39) ----------

// `featured` lays out by its list's own width, wherever the list stands (post-list.css): one column under 32rem; from
// 32rem two, the latest across both; from 50rem three, the latest over two; the column gap apart.
function featuredItem(row, gap, first) {
  if (row >= 50 * 16) return first ? 2 * (row - 2 * gap) / 3 + gap : (row - 2 * gap) / 3;
  if (row >= 32 * 16) return first ? row : (row - gap) / 2;
  return row;
}
// The places a post list stands in, each its row in a window `px` wide: only directly in a section, which the checks
// hold it to, since a part drawn from its tree cannot draw one (directives.md, What only the core can draw), so a
// series' places but an accordion's: across a band's content area, as a page's loose blocks and a term's page put it
// too; in a section's body beside its picture, corner to corner where the design sets pictures so, after a form beside
// the heading, at Narrow, as an article's reading column is, and in two columns of at least 18rem.
function listPlaces(r, px) {
  const area = contentArea(r, px);
  const { column } = gaps(r, px);
  const rows = [area, sideBySide(px) ? halfOf(r, px) : area, sideBySide(px) ? (area - column) * 3 / 5 : area, Math.min(area, r.layout.narrow), area >= 2 * 18 * 16 + column ? halfOf(r, px) : area];
  if (r.section['picture-side'].startsWith('corners')) rows.push(sideBySide(px) ? area / 2 - column : area);
  return rows;
}
// The widest a teaser of each kind is drawn in any place a post list stands in, in a window `px` wide: one of a series
// of `count`, as cards and filtered draw them; the latest post of `featured` and another; and a lone teaser of `cards`,
// which fills its column beside a quotation (section.css, body="columns"), where an item of a series of one takes a
// third of its row.
const widestTeaser = (r, px, count) => Math.max(...listPlaces(r, px).map((row) => seriesItem(row, gaps(r, px).column, count)));
// A row's picture in `rows`, its row the list's width (content-loop.css): 22% of the row, at least 5rem and at most
// 14rem, beside its words, and the row's own width on a window of 24rem or less, where it stacks; whatever the number
// of posts.
const rowPicture = (row, px) => (px <= 24 * 16 ? row : Math.min(14 * 16, Math.max(5 * 16, 0.22 * row)));
// A document's cover in `rows` (issue #45): in the same column, whole and as wide as it, and on a phone it stays beside
// its words, so never as wide as the row.
const rowCover = (row) => Math.min(14 * 16, Math.max(5 * 16, 0.22 * row));
// A cover's proportions, an A4 page's, upright.
const A4 = 210 / 297;
const TEASERS = {
  ...Object.fromEntries([1, 2, 3, 4, 5, 7].map((count) => [`filtered-${count}`, (r, px) => widestTeaser(r, px, count)])),
  ...Object.fromEntries([1, 3, 7].map((count) => [`rows-${count}`, (r, px) => Math.max(...listPlaces(r, px).map((row) => rowPicture(row, px)))])),
  'rows-cover': (r, px) => Math.max(...listPlaces(r, px).map((row) => rowCover(row))),
  'featured-first': (r, px) => Math.max(...listPlaces(r, px).map((row) => featuredItem(row, gaps(r, px).column, true))),
  'featured-other': (r, px) => Math.max(...listPlaces(r, px).map((row) => featuredItem(row, gaps(r, px).column, false))),
  'cards-1': (r, px) => Math.max(widestTeaser(r, px, 1), contentArea(r, px) >= 2 * 18 * 16 + gaps(r, px).column ? halfOf(r, px) : contentArea(r, px)),
};
const teaserOfKind = (r, kind) => {
  const [presentation, which] = kind.split('-');
  if (presentation === 'featured') return teaserPictures(r, presentation, 3, photos(3))[which === 'first' ? 0 : 1];
  if (which === 'cover') return teaserPictures(r, presentation, 2, [PHOTO, A4], { covers: [false, true] })[1];
  return teaserPictures(r, presentation, Number(which), photos(Number(which)))[0];
};

test('a teaser\'s picture says the widest it is drawn in any place a post list stands in, at every window, by its presentation and number of posts', () => {
  for (const [name, inputs] of Object.entries(DESIGNS)) {
    const r = design(inputs);
    for (const [kind, widest] of Object.entries(TEASERS)) {
      const { sizes, widths } = teaserOfKind(r, kind);
      // A cover, at least 5rem wide on a phone, takes the ladder's steps below the narrowest version too, since the
      // package makes it itself through getImage() (issue #45).
      // The ladder starts from Narrow, or from Wide where Wide is the narrower.
      const steps = kind === 'rows-cover' ? ladderOf({ layout: { narrow: Math.min(r.layout.narrow, r.layout.wide) } }) : imageContexts(r).lightbox.widths;
      let most = 0;
      for (let px = 320; px <= 3200; px += 0.5) {
        const [said, drawn] = [sizesAt(sizes, px), widest(r, px)];
        most = Math.max(most, drawn);
        const why = `${name}, ${kind} at ${px}px: sizes says ${said}, the widest teaser is ${drawn}`;
        assert.ok(said > drawn - 0.1, why);
        const jumps = Math.abs(widest(r, px - 0.1) - widest(r, px + 0.1)) > 0.3;
        if (!jumps) assert.ok(said < drawn + 0.1, why);
      }
      // The ladder's steps that cover it from the narrowest window at density 1 to its widest at density 2.
      const why = `${name}, ${kind}: ${widths}, for ${widest(r, 320)} at the narrowest and ${most} at the widest`;
      assert.equal(widths[0], steps.find((step) => step >= widest(r, 320)), why);
      assert.equal(widths.at(-1), steps.find((step) => step >= Math.min(2 * most, WIDEST)), why);
      assert.deepEqual(widths, steps.filter((step) => step >= widths[0] && step <= widths.at(-1)), why);
    }
  }
});

test('the lengths the CSS draws a post list\'s teasers by are the CSS\'s own', () => {
  const postList = read('../src/components/post-list.css');
  assert.ok(postList.includes(`@container (width >= ${FEATURED.two}rem) {\n    .kn-featured { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n    .kn-featured > .kn-card:first-child { grid-column: 1 / -1; }`));
  assert.ok(postList.includes(`@container (width >= ${FEATURED.three}rem) {\n    .kn-featured { grid-template-columns: repeat(3, minmax(0, 1fr)); }\n    .kn-featured > .kn-card:first-child { grid-column: span 2;`));
  assert.ok(postList.includes('.kn-featured { display: grid; gap: var(--kn-space-column-gap);'));
  // The one post a list asked for stands beside its words from a list of 40rem, each half the list less half the column
  // gap, its picture cropped to 16:9 of its width (issue #17).
  assert.ok(postList.includes(`@container (width >= ${ONE_POST.beside}rem) {\n    .kn-post-list[data-kn-number="1"] .kn-card:has(> .kn-card-picture) {\n      display: grid;\n      grid-template-columns: repeat(2, minmax(0, 1fr));\n      column-gap: var(--kn-space-column-gap);`));
  assert.ok(postList.includes('.kn-post-list[data-kn-number="1"] .kn-card[data-kn-surface] > .kn-card-picture {\n      inline-size: 100%;\n      margin: 0;'));
  // A row's picture, in `rows` (issue #12), by Content Row's own lengths.
  const loop = read('../src/components/content-loop.css');
  assert.ok(loop.includes(`.kn-content-row > .kn-content-picture { flex: 0 0 clamp(${ROW.least}rem, ${ROW.share * 100}%, ${ROW.most}rem); }`));
  assert.ok(loop.includes(`@media (width <= ${ROW.stacked}rem) { .kn-content-row { flex-wrap: wrap; } .kn-content-row > .kn-content-picture { flex-basis: 100%; } }`));
  assert.ok(loop.includes('.kn-content-picture { display: block; min-inline-size: 0; min-block-size: 0; border-radius: var(--kn-radius-card); overflow: clip; background: var(--kn-background-alt); aspect-ratio: 3 / 2; }'));
  assert.equal(ROW.box, 2 / 3);
  // A document's cover, in the same column whole, which stays beside its words on a phone (issue #45).
  assert.ok(loop.includes(`.kn-content-row > .kn-content-picture[data-kn-cover] { flex-basis: clamp(${ROW.least}rem, ${ROW.share * 100}%, ${ROW.most}rem); }`));
  assert.ok(loop.includes('.kn-content-picture[data-kn-cover] { aspect-ratio: auto; background: none; }'));
  assert.ok(loop.includes('.kn-content-picture[data-kn-cover] img { box-sizing: border-box; block-size: auto; object-fit: contain;'));
  // A lone teaser of `cards` fills its column beside a quotation.
  assert.ok(read('../src/components/section.css').includes('.kn-section[data-kn-body="columns"] > .kn-band-content > .kn-section-body > .kn-post-list[data-kn-presentation="cards"] > .kn-cards:has(> :only-child) {\n    grid-template-columns: minmax(0, 1fr);'));
});

// Astro's getImage() as a presentation hands it, here a version of each width asked for, of a master 1600 × 1000, as
// Astro's import gives each post's image.
const getImage = async ({ src, widths }) => ({
  src: `/_astro/${src.name}.webp`,
  srcSet: { attribute: widths.map((width) => `/_astro/${src.name}_${width}.webp ${width}w`).join(', ') },
  attributes: { width: 1600, height: 1000 },
});
const postsOf = (count) => Array.from({ length: count }, (_, i) => ({ entry: { id: `post-${i}`, collection: 'articles', data: { title: `Post ${i}`, image: { src: { name: `post-${i}`, width: 1600, height: 1000 }, alt: '' } } }, url: `/post-${i}/` }));
// The widths a master 1600 px wide is made in: those asked for below 1440 px, a tenth below it, and the master's own in
// place of the rest (the core's ADR 0022; the owner, 2026-11-26).
const ofMaster = (widths) => (widths.every((width) => width < 1440) ? widths : [...widths.filter((width) => width < 1440), 1600]);
const widthsIn = (srcset) => srcset.split(', ').map((candidate) => Number(candidate.split(' ')[1].slice(0, -1)));
// A list that asked for nine and shows `count` posts on the last of its three pages, as the core hands it: a series of so
// many, whose lone teaser keeps its column, since one found in all fills its row (issue #59).
const lastPage = (count) => ({
  list: { number: 9, total: 18 + count },
  pager: { label: 'Pages', items: [1, 2, 3].map((number) => ({ number, url: `/${number}/`, label: `Page ${number}`, current: number === 3 })), previous: { url: '/2/', label: 'Previous' }, next: null },
});

test('each teaser\'s picture in a presentation is made in the ladder\'s widths with the sizes of where the design draws it, by the number of posts', async () => {
  for (const name of ['default', 'other', 'small']) {
    const ctx = contextFor(DESIGNS[name]);
    const r = ctx.design.resolved;
    const ladder = imageContexts(r).lightbox.widths;
    for (const presentation of ['cards', 'featured', 'filtered']) {
      for (const count of [1, 2, 3, 4, 7]) {
        const html = await presentationHtml(presentation, { posts: postsOf(count), options: {}, ...lastPage(count) }, ctx, { getImage });
        const pictures = imagesIn(html).filter((image) => image.class === 'kn-card-picture');
        const expected = teaserPictures(r, presentation, count, Array(count).fill(1.6));
        const where = `${name}, ${presentation} of ${count}`;
        assert.equal(pictures.length, count, where);
        pictures.forEach((picture, at) => {
          assert.equal(picture.sizes, expected[at].sizes, `${where}, teaser ${at}`);
          assert.deepEqual(widthsIn(picture.srcset), ofMaster(expected[at].widths), `${where}, teaser ${at}`);
          assert.ok(expected[at].widths.every((width) => ladder.includes(width)), `${where}: ${expected[at].widths} on the ladder ${ladder}`);
        });
        // A series' own, by its number of items, in the places a post list stands in, but for a lone teaser of `cards`,
        // which may fill its column.
        if (presentation !== 'featured' && !(presentation === 'cards' && count === 1)) assert.deepEqual(expected[0], seriesPicture(r, count, { list: true, ratio: 1.6 }), where);
      }
    }
  }
  // On a wide window the default design draws the latest post of `featured` wider than the others, and a lone teaser of
  // `cards` beside a quotation wider than an item of a series of one.
  const r = design({});
  const [first, other] = teaserPictures(r, 'featured', 3, photos(3));
  assert.ok(sizesAt(first.sizes, 1440) > 1.5 * sizesAt(other.sizes, 1440));
  assert.ok(sizesAt(teaserPictures(r, 'cards', 1, photos(1))[0].sizes, 1440) > 1.5 * sizesAt(seriesPicture(r, 1, { ratio: PHOTO }).sizes, 1440));
  // With no accordion to stand in, a list of three across a band on a 90rem window says what it draws, 22.92rem, where
  // a series of three cards says 23.57rem.
  assert.equal(sizesAt(teaserPictures(r, 'cards', 3, photos(3))[0].sizes, 1440), 22.9167 * 16);
  assert.ok(sizesAt(seriesPicture(r, 3, { ratio: PHOTO }).sizes, 1440) > 23.5 * 16);
  assert.deepEqual(teaserPictures(r, 'filtered', 0), []);
  assert.throws(() => teaserPictures(r, 'table', 2), /no post-list presentation table/);
  // A row's picture is cropped to 3:2 of its box, so a panorama of 2:1 says a third wider than a photo of 3:2, and one of
  // 3:2 or narrower, its box's width; and a list in a section's body beside its photo says its row there.
  const [row, panorama, tall] = teaserPictures(r, 'rows', 3, [1.5, 2, 1]);
  assert.ok(Math.abs(sizesAt(panorama.sizes, 1440) - sizesAt(row.sizes, 1440) * 4 / 3) < 0.01);
  assert.equal(sizesAt(tall.sizes, 1440), sizesAt(row.sizes, 1440));
  assert.equal(sizesAt(row.sizes, 1440), 14 * 16);
  assert.ok(sizesAt(teaserPictures(r, 'rows', 3, photos(3), { place: 'narrow' })[0].sizes, 1440) < 14 * 16);
  // A teaser's picture is cropped to 16:9 of its card, so a panorama, whose proportions its master gives, says as wide as
  // they make that, and one of 16:9 or narrower, its card's width.
  const ctx = contextFor();
  const posts = postsOf(3).map((post, at) => (at === 1 ? { ...post, entry: { ...post.entry, data: { ...post.entry.data, image: { src: { name: 'wide', width: 2800, height: 1000 }, alt: '' } } } } : post));
  const sizes = imagesIn(await presentationHtml('cards', { posts, options: {} }, ctx, { getImage })).map((image) => image.sizes);
  const [plain, wide] = teaserPictures(r, 'cards', 3, [1.6, 2.8, 1.6]);
  assert.deepEqual(sizes, [plain.sizes, wide.sizes, plain.sizes]);
  assert.ok(sizesAt(sizes[1], 1440) > 1.5 * sizesAt(sizes[0], 1440));
  assert.deepEqual(teaserPictures(r, 'featured', 2, [1.5, 4 / 3]), teaserPictures(r, 'featured', 2, [16 / 9, 16 / 9]));
});

test('a post list a part takes through its slot keeps the sizes its presentation made its teasers in for the place it was told', async () => {
  const ctx = contextFor();
  const teasers = (html) => imagesIn(html).filter((image) => image.class === 'kn-card-picture').map((image) => image.sizes);
  const body = (markdown, place, postList) => renderBody(withVersions(bodyHtml(markdown)), ctx, { dialogs: 0, postList }, place);
  for (const [presentation, count] of [['cards', 3], ['featured', 3], ['filtered', 4], ['cards', 1]]) {
    const list = `::post-list{type="article" number="${count}" presentation="${presentation}"}`;
    for (const [markdown, place] of [
      [`::::cards\n\n### Journal\n\n${list}\n\n### Two\n\nWords.\n\n::::`],
      [`::::tabs\n\n### Journal\n\n${list}\n\n### Prices\n\nWords.\n\n::::`],
      [`:::::tabs\n\n### Journal\n\n::::accordion\n\n#### Latest\n\n${list}\n\n::::\n\n### Prices\n\nWords.\n\n:::::`],
      [`:::::section\n\n## Journal\n\n::::accordion{first="open"}\n\n### Latest\n\n${list}\n\n::::\n\n:::::`],
      // An accordion told the row it stands in, as a section's slot tells it, tells its answer's list the same, and the
      // presentation draws its teasers exactly as wide as there, where an accordion's room alone would say the widest of
      // every place.
      [`::::accordion{first="open"}\n\n### Latest\n\n${list}\n\n::::`, 'across'],
      [`::::accordion{first="open"}\n\n### Which is new?\n\n${list}\n\n::::`, 'beside'],
    ]) {
      // The place the part asks for the list's slot with, as the core hands it the presentation, and the list drawn there.
      const told = [];
      body(markdown, place, (attributes, at) => told.push(at) && '');
      assert.equal(told.length, 1);
      const drawn = await presentationHtml(presentation, { posts: postsOf(count), options: {}, place: told[0] }, ctx, { getImage });
      const why = `${presentation} of ${count}${place ? ` told ${place}` : ''}: ${markdown.replace(/\n+/g, ' ')}`;
      assert.equal(teasers(drawn).length, count, why);
      assert.deepEqual(teasers(body(markdown, place, () => drawn)), teasers(drawn), why);
    }
  }
  // Called on its own, withRoom() writes no teaser's sizes, whatever the parts.
  const html = '<div class="kn-post-list" data-kn-presentation="cards"><div class="kn-card-grid kn-cards"><article class="kn-card"><img class="kn-card-picture" src="/a.webp" srcset="/a-400.webp 400w, /a-800.webp 800w" width="1600" height="1000" sizes="ORIGINAL"><h3 class="kn-card-heading">A</h3></article></div></div>';
  assert.equal(withRoom(html, { ...ctx, parts: [{ series: 2 }] }), html);
  assert.equal(withRoom(html, { ...ctx, parts: ['tabs', 'accordion'] }), html);
});

test('an article\'s opening makes its main image in the widths and sizes of a hero\'s picture, by the design\'s hero height and the picture\'s proportions', async () => {
  // The master's proportions, 3:2, as Astro's image import gives them.
  const image = { src: { name: 'soil', width: 2400, height: 1600 }, alt: 'A spade in soil' };
  for (const place of ['behind', 'start', 'end', 'start-bleed', 'end-bleed', 'none']) {
    const ctx = contextFor(hero(place));
    const r = ctx.design.resolved;
    const expected = heroPictureOf(r, { ratio: 1.5 });
    const picture = await openingPicture(image, ctx, getImage);
    assert.equal(picture.sizes, expected.sizes, place);
    assert.equal(picture.sizes, place === 'behind' ? pictureSizes(r, 'band', { height: 'half', ratio: 1.5 }) : pictureSizes(r, 'hero', { side: place === 'none' ? 'end' : place, height: 'half', ratio: 1.5 }), place);
    // Its box grows with the window's height, so it is made in every step up to the cap, which its master's 2400 px takes
    // the place of.
    assert.equal(expected.widths.at(-1), WIDEST, place);
    assert.deepEqual(widthsIn(picture.srcset), [...expected.widths.slice(0, -1), 2400], place);
    const html = articleOpening(ctx, { data: { headline: 'Know your soil' }, picture });
    const drawn = imagesIn(html).at(-1);
    assert.equal(drawn.class, place === 'behind' ? 'kn-band-picture' : undefined, place);
    assert.deepEqual([drawn.sizes, drawn.srcset], [expected.sizes, picture.srcset], place);
  }
  // Behind the text it covers the band, the window's width, or as wide as half the window's height makes it, by a
  // picture's proportions, here 16:9.
  const behind = await openingPicture({ src: { name: 'soil', width: 1600, height: 900 }, alt: '' }, contextFor(hero('behind')), getImage);
  assert.equal(behind.sizes, 'max(100vw, 88.8889vh)');
  // A picture of its own address, as a site's public folder holds it, is written as given.
  assert.deepEqual(await openingPicture({ src: '/public/soil.webp', alt: '' }, contextFor(), getImage), { src: '/public/soil.webp', alt: '' });
});

// A term's image, such as an author's portrait, is drawn round in a square box (issue #54): 6rem on its term's page and
// 1.5rem in an article's byline, cropped to cover it, so a picture wider than it is high is drawn as wide as its
// proportions make the box's height.
test('a term\'s portrait is made in the widths and sizes of its square box, on its page and in a byline, cropped round its focal point', async () => {
  const ctx = contextFor();
  const portrait = { src: { name: 'ada', width: 800, height: 1200 }, alt: 'Ada Lind on the quay', focalPoint: { x: 0.24, y: 0.3 } };
  for (const [place, rem] of [['term', 6], ['byline', 1.5]]) {
    const picture = await portraitPicture(portrait, ctx, place, getImage);
    assert.equal(picture.sizes, `${rem}rem`, place);
    // From the version that covers the box at density 1 to the one that covers it at density 2.
    const widths = widthsIn(picture.srcset);
    assert.ok(widths[0] >= rem * 16 && widths.at(-1) >= rem * 32 && widths.slice(0, -1).every((width) => width < rem * 32), `${place}: ${widths}`);
    assert.deepEqual([picture.alt, picture.loading, picture['data-kn-focal-x'], picture['data-kn-focal-y']], ['Ada Lind on the quay', 'eager', '20', '30'], place);
  }
  // A picture of 3:2 covers the square at its height, half as wide again; one with its focal point in the middle, or none,
  // writes none.
  const wide = await portraitPicture({ src: { name: 'ben', width: 1500, height: 1000 }, alt: 'Ben Holm', focalPoint: { x: 0.5, y: 0.5 } }, ctx, 'byline', getImage);
  assert.equal(wide.sizes, '2.25rem');
  assert.ok(!('data-kn-focal-x' in wide && wide['data-kn-focal-x'] !== undefined) && wide['data-kn-focal-y'] === undefined);
  // A picture of its own address is written as given; a term without an image has no portrait.
  assert.deepEqual(await portraitPicture({ src: '/public/ada.webp', alt: 'Ada' }, ctx, 'term', getImage), { src: '/public/ada.webp', alt: 'Ada', loading: 'eager', decoding: 'async', 'data-kn-focal-x': undefined, 'data-kn-focal-y': undefined });
  assert.equal(await portraitPicture(undefined, ctx, 'term', getImage), null);
  // The CSS draws each in the box its sizes say, round and cropped to cover it, round its focal point by the steps the
  // markup writes, the middle where it writes none.
  const css = read('../src/components/portrait.css');
  assert.ok(css.includes(`.kn-portrait { display: block; inline-size: ${PORTRAIT.term}rem; block-size: ${PORTRAIT.term}rem; max-inline-size: none; border-radius: 50%; object-fit: cover; object-position: var(--kn-focal-x, 50%) var(--kn-focal-y, 50%); }`));
  assert.ok(css.includes(`.kn-portrait[data-kn-portrait="byline"] { display: inline-block; inline-size: ${PORTRAIT.byline}rem; block-size: ${PORTRAIT.byline}rem;`));
  for (const step of [0, 10, 20, 30, 40, 60, 70, 80, 90, 100]) {
    for (const axis of ['x', 'y']) assert.ok(css.includes(`.kn-portrait[data-kn-focal-${axis}="${step}"] { --kn-focal-${axis}: ${step}%; }`), `${axis} ${step}`);
  }
  assert.ok(read('../src/components/index.css').includes('@import "./portrait.css";'));
});

// The core makes a body's image in the body's and the lightbox's widths, which reach past any master, so it makes the
// master's own width in place of those wider and of one within a tenth below it (its versionWidths(), ADR 0022). A
// teaser or an opening made through getImage() asks for its widths by the same rule against its master, whether or not
// one is wider, so it makes no near duplicate and shares the body's files (the owner, 2026-11-26).
test('a picture made through getImage() asks for no width within a tenth below its master, the master\'s own in its place, as a body\'s image is made', async () => {
  // The triage's examples: three teasers of a master 1600 px wide, and of one 1000 px wide.
  assert.deepEqual(masterWidths([360, 509, 720, 1018, 1440], 1600), [360, 509, 720, 1018, 1600]);
  assert.deepEqual(masterWidths([360, 509, 720, 1018, 1440], 1000), [360, 509, 720, 1000]);
  // An opening, whose widths reach the cap, as the core makes it: a master wider than the cap is made at the cap.
  assert.deepEqual(masterWidths([360, 509, 720, 1018, 1440, 2036, 2520], 1600), [360, 509, 720, 1018, 1600]);
  assert.deepEqual(masterWidths([360, 509, 720, 1018, 1440, 2036, 2520], 4000), [360, 509, 720, 1018, 1440, 2036, 2520]);
  assert.deepEqual(masterWidths([360, 509, 720, 1018, 1440, 2036], 2200), [360, 509, 720, 1018, 1440, 2200]);
  // None within a tenth below it: as asked; a master narrower than every width, at its own.
  assert.deepEqual(masterWidths([360, 509, 720], 1600), [360, 509, 720]);
  assert.deepEqual(masterWidths([360, 509], 300), [300]);
  // A presentation's teasers and an article's opening ask Astro's getImage() for those widths.
  const ctx = contextFor();
  const asked = [];
  const made = async (options) => {
    asked.push(options.widths);
    return getImage(options);
  };
  const masters = (count, width, height) => postsOf(count).map((post) => ({ ...post, entry: { ...post.entry, data: { ...post.entry.data, image: { src: { ...post.entry.data.image.src, width, height }, alt: '' } } } }));
  for (const [width, widths] of [[1600, [360, 509, 720, 1018, 1600]], [1000, [360, 509, 720, 1000]]]) {
    const pictures = imagesIn(await presentationHtml('cards', { posts: masters(3, width, width * 5 / 8), options: {} }, ctx, { getImage: made })).filter((image) => image.class === 'kn-card-picture');
    assert.equal(pictures.length, 3);
    for (const picture of pictures) assert.deepEqual(widthsIn(picture.srcset), widths, `a master ${width} px wide`);
  }
  assert.deepEqual(asked.at(-1), [360, 509, 720, 1000]);
  const opening = await openingPicture({ src: { name: 'soil', width: 1600, height: 1000 }, alt: '' }, ctx, made);
  assert.deepEqual(widthsIn(opening.srcset), [360, 509, 720, 1018, 1600]);
});

// In the browser: a page of each context as the package draws it, an article's body with a figure and galleries of
// two, three and four pictures, a hero by the design's choices, a series of cards across a section and the core's
// lightbox, with every stylesheet a site has, in each engine that is there.
const BROWSERS = Object.entries({ firefox, webkit, chromium }).filter(([, type]) => existsSync(type.executablePath()));
const browsers = [];
let components;
before(async () => {
  components = await componentsCss();
  for (const [name, type] of BROWSERS) browsers.push([name, await type.launch()]);
}, { timeout: 120000 });
after(() => Promise.all(browsers.map(([, browser]) => browser.close())));

const flat = (path) => read(path).replace(/@import "(.+?)";/g, (_, file) => readFileSync(new URL(file, new URL(path, import.meta.url)), 'utf8'));
const svg = (width, height) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#8a8"/></svg>`)}`;
// A picture as the core writes it, at its widest version's size, in the button that opens the lightbox.
const shown = (id, width = 2520, height = 1680) => `<button class="konzilo-lightbox-open" type="button"><img id="${id}" alt="" width="${width}" height="${height}" src="${svg(width, height)}"></button>`;
const gallery = (count) => `<figure class="konzilo-gallery">${Array.from({ length: count }, (_, i) => `<figure>${shown(`gallery-${count}-${i}`, 1600, 1200)}</figure>`).join('')}<figcaption>A gallery.</figcaption></figure>`;
const cards = (count) => `<section class="kn-band kn-section"><div class="kn-band-content"><div class="kn-section-body kn-body-text"><div class="kn-card-grid kn-cards" id="cards-${count}">${
  Array.from({ length: count }, () => teaserCard({ href: '/a/', headline: 'A teaser', text: 'Its words.', picture: { src: svg(1600, 900), alt: '', width: 1600, height: 900 } })).join('')}</div></div></div></section>`;

async function page(r) {
  const ctx = pageContext({ design: { resolved: r, project: { name: 'Example' } } });
  const props = heroProps(r.hero, { behind: svg(2520, 1680), side: svg(1600, 1200), alt: 'A bed' });
  // A design with no picture in its hero puts the one a page gives at the end.
  if (r.hero.picture === 'none') Object.assign(props, { picture: svg(1600, 1200), side: 'end', alt: 'A bed' });
  const hero = await render('Hero', { ...props, heading: 'A heading', id: 'hero' });
  const body = articleBody(`<p>Words.</p><figure>${shown('body')}<figcaption>A caption.</figcaption></figure>${gallery(2)}${gallery(3)}${gallery(4)}`, ctx);
  const lightbox = `<dialog class="konzilo-modal konzilo-lightbox" id="lightbox" aria-label="Image"><ul class="konzilo-lightbox-strip" tabindex="0"><li><figure><img id="whole" alt="" width="4000" height="1000" src="${svg(4000, 1000)}"></figure></li></ul></dialog>`;
  const styles = [coreCss(r), flat('../src/konzilo/body-styles.css'), read('../src/konzilo/konzilo.css'), read('fixtures/konzilo-modal.css'), components].join('\n');
  // No classic scrollbar, so the window a sizes reads is the one the page is cut from.
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${styles}:root { scrollbar-width: none; }</style></head><body data-kn-surface="page"><main>${hero}${body}${cards(2)}${cards(3)}${lightbox}</main></body></html>`;
}

// The width a sizes says, as the browser reads it: an image of one candidate 1000 px wide, `1000w`, is drawn at its
// density-corrected width, which is the sizes' width, wherever nothing else sizes it. Chromium draws it at a density
// it rounds, 281.25 px for 288, so there it is read as the image's natural width, which is the sizes' to the pixel.
const said = (tab, all, engine) => tab.evaluate(async ([all, engine]) => {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1000, 1];
  const candidate = `${canvas.toDataURL()} 1000w`;
  const box = document.createElement('div');
  box.style.cssText = 'position: fixed; inset: 0; overflow: hidden; visibility: hidden;';
  document.body.append(box);
  const widths = {};
  for (const [name, sizes] of Object.entries(all)) {
    const probe = new Image();
    probe.style.cssText = 'position: absolute; inset-block-start: 0; inset-inline-start: 0; display: block; inline-size: auto; block-size: auto; max-inline-size: none;';
    probe.sizes = sizes;
    probe.srcset = candidate;
    box.append(probe);
    await probe.decode();
    widths[name] = engine === 'chromium' ? probe.naturalWidth : probe.getBoundingClientRect().width;
  }
  box.remove();
  return widths;
}, [all, engine]);

// The widths the CSS draws each context's picture at. A hero's, a picture of 16:9, which the context counts (the owner,
// 2026-11-26), cropped to cover the box its picture fills, beside the text its media and behind it the band: as wide as
// the box, or as the box's height makes it where that is wider.
const drawn = (tab) => tab.evaluate(() => {
  const width = (selector) => document.querySelector(selector).getBoundingClientRect().width;
  const box = document.querySelector('#hero .kn-hero-media img') ?? document.querySelector('#hero > .kn-band-picture');
  const hero = Math.max(box.getBoundingClientRect().width, box.getBoundingClientRect().height * 16 / 9);
  const lightbox = document.querySelector('#lightbox');
  lightbox.showModal();
  const whole = width('#whole');
  lightbox.close();
  return {
    body: width('#body'), gallery: width('#gallery-2-0'), gallery3: width('#gallery-3-0'), gallery4: width('#gallery-4-0'),
    hero, card: width('#cards-2 .kn-card-picture'), card3: width('#cards-3 .kn-card-picture'), lightbox: whole,
  };
});

for (const name of ['default', 'other', 'small', 'large']) {
  test(`in every engine each context's sizes is the width the CSS draws its picture at, on each side of every breakpoint: ${name}`, { timeout: 300000 }, async () => {
    const r = design(DESIGNS[name]);
    const contexts = imageContexts(r);
    const sizes = Object.fromEntries(Object.entries(contexts).map(([context, { sizes: text }]) => [context, text]));
    const edges = Object.values(sizes).flatMap((text) => [...text.matchAll(/\(min-width: ([\d.]+)rem\)/g)].map((match) => Number(match[1]) * 16));
    const windows = [...new Set([320, 360, 390, 430, 600, 768, 1024, 1280, 1440, 1920, 2560, ...edges.flatMap((edge) => [Math.floor(edge) - 1, Math.floor(edge), Math.ceil(edge) + 1])])].sort((a, b) => a - b);
    const html = await page(r);
    for (const [engine, browser] of browsers) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const tab = await context.newPage();
      await tab.setContent(html);
      for (const px of windows) {
        await tab.setViewportSize({ width: px, height: 900 });
        const [is, says] = [await drawn(tab), await said(tab, sizes, engine)];
        const where = (context) => `${engine}, ${name}, ${context} at ${px}px: drawn ${is[context]}, sizes says ${says[context]}`;
        const near = engine === 'chromium' ? 1 : 0.6;
        for (const context of ['body', 'gallery', 'card']) assert.ok(Math.abs(is[context] - says[context]) <= near, where(context));
        // A hero's picture is cropped to cover a box as tall as a share of the window, whose layout's rounding a picture
        // of 16:9 takes 16/9 times; beside the text above it on a phone, or bleeding, the sizes says no less than is
        // drawn, by the text's height or the header's, which it cannot know (konzilo.md, Images).
        const nearHero = engine === 'chromium' ? 1 + 6 / 64 : 0.6;
        if (atLeast(r, 'hero-picture', px)) assert.ok(says.hero >= is.hero - nearHero, where('hero'));
        else assert.ok(Math.abs(is.hero - says.hero) <= nearHero, where('hero'));
        // A gallery of three or four, and a series of three, have narrower columns than the widest a sizes says.
        for (const [context, more] of [['gallery', 'gallery3'], ['gallery', 'gallery4'], ['card', 'card3']]) assert.ok(is[more] <= says[context] + near, where(more));
        // The core's lightbox leaves room for its arrows beside the picture on a wide window.
        assert.ok(is.lightbox <= says.lightbox + near && is.lightbox >= says.lightbox - 8 * 16 - near, where('lightbox'));
      }
      await context.close();
    }
  });
}

// ---------- In the browser: the pictures the package draws from a body (issue #38) ----------

// A picture of `width` × `height` pixels, all of one colour, as a PNG, to stand for a version of `width` px: a browser
// draws it at its sizes' width wherever the CSS sizes it by its own, as the density its descriptor gives says.
const PNGS = new Map();
function png(width, height) {
  const key = `${width}x${height}`;
  if (PNGS.has(key)) return PNGS.get(key);
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])));
    return Buffer.concat([length, Buffer.from(type), data, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([0x88, 0xaa, 0x88]))]);
  const data = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
  const url = `data:image/png;base64,${data.toString('base64')}`;
  PNGS.set(key, url);
  return url;
}

// A body as Markdown, as an editor writes it, each picture `![](../media/<id>-<width>x<height>.webp)`, which the core
// writes with versions, a single one here, and the body's sizes, at its widest version's size.
const pic = (id, width = 2520, height = 1680) => `![](../media/${id}-${width}x${height}.webp)`;
// The version is 720 px wide, which every picture's proportions here divide, so it has them exactly.
const withVersions = (html) => html.replace(/<img src="\/_astro\/([\w-]+)-(\d+)x(\d+)\.webp" alt(?:="[^"]*")?>/g, (_, id, width, height) => {
  const version = png(720, 720 * Number(height) / Number(width));
  return `<img id="${id}" src="${version}" srcset="${version} 720w" sizes="${BODY_SIZES}" alt="" width="${width}" height="${height}" loading="eager" decoding="async">`;
});
const cardsMd = (id, count, colons = 3, { attributes = '', width = 1600, height = 900 } = {}) => `${':'.repeat(colons)}cards${attributes}\n\n${Array.from({ length: count }, (_, i) => `### Card ${i}\n\n${pic(`${id}-${i}`, width, height)}\n\nIts words.`).join('\n\n')}\n\n${':'.repeat(colons)}`;
const COUNTS = [2, 3, 4, 7];
// Each place a series stands in, as a body holds it, for a series of `count`: its first card's picture is `s-<place>-<count>-0`.
// A section knows each of them, by its layout (issue #44).
const SERIES_PLACES = {
  band: (count) => `::::section\n\n## Plans\n\n${cardsMd(`s-band-${count}`, count)}\n\n::::`,
  beside: (count) => `::::section\n\n${pic(`p-beside-${count}`)}\n\n${pic(`b-beside-${count}`, 800, 400)}\n\n## Plans\n\n${cardsMd(`s-beside-${count}`, count)}\n\n::::`,
  cropped: (count) => `::::section\n\n${pic(`p-cropped-${count}`)}\n\n## Plans\n\n${cardsMd(`s-cropped-${count}`, count)}\n\n::::`,
  form: (count) => `::::section\n\n## Order\n\n::form{name="contact"}\n\n${cardsMd(`s-form-${count}`, count)}\n\n::::`,
  narrow: (count) => `::::section{align="center"}\n\n## Plans\n\n${cardsMd(`s-narrow-${count}`, count)}\n\n::::`,
  columns: (count) => `::::section{body="columns"}\n\n## Plans\n\n${cardsMd(`s-columns-${count}`, count)}\n\n> A quotation.\n\n::::`,
  accordion: (count) => `:::::section\n\n::::accordion{first="open"}\n\n### Plans\n\n${cardsMd(`s-accordion-${count}`, count)}\n\n::::\n\n:::::`,
  questions: (count) => `:::::section\n\n::::accordion{first="open"}\n\n### Which plan?\n\n${cardsMd(`s-questions-${count}`, count)}\n\n::::\n\n:::::`,
  head: (count) => `:::::section\n\n## Plans\n\n::::accordion{first="open"}\n\n### Plans\n\n${cardsMd(`s-head-${count}`, count)}\n\n::::\n\n:::::`,
  headQuestions: (count) => `:::::section\n\n## Plans\n\n::::accordion{first="open"}\n\n### Which plan?\n\n${cardsMd(`s-headQuestions-${count}`, count)}\n\n::::\n\n:::::`,
};
// The places a page part puts a series in, each a body of its own: a page's loose blocks, a series alone and a head with
// an accordion alone, in a section of their own (pageBody()); and an article's reading column, a series and one in an
// accordion there (articleBody()).
const accordionMd = (heading, cards) => `::::accordion{first="open"}\n\n### ${heading}\n\n${cards}\n\n::::`;
const PART_PLACES = {
  loose: (count, ctx) => pageBody(renderBody(withVersions(bodyHtml(cardsMd(`s-loose-${count}`, count))), ctx), ctx, { title: false }),
  looseHead: (count, ctx) => pageBody(renderBody(withVersions(bodyHtml(`## Plans\n\n${accordionMd('Plans', cardsMd(`s-looseHead-${count}`, count))}`)), ctx), ctx, { title: false }),
  article: (count, ctx) => articleBody(renderBody(withVersions(bodyHtml(`Words.\n\n${cardsMd(`s-article-${count}`, count)}\n\n${accordionMd('Plans', cardsMd(`s-articleAccordion-${count}`, count))}`)), ctx), ctx, { menu: false }),
};
// The other pictures, by id: a section's photo cropped, beside short words and beside words taller than it may grow,
// with badges and offered; a figure in a section's body in each layout; a hero's logo and its picture beside or behind
// its text, where the design puts it; badges, logos and symbols of several proportions; a series of cards with its
// pictures behind their text, one of navigation, one of people and one of panoramas, each across a band; and the
// pictures a part passes through and a series in a tab, deeper than the places a series is counted in, a figure in a
// card's words in an accordion of questions beside a section's photo among them, whose card is as wide as a series'
// item in any place.
const TALL = Array.from({ length: 40 }, (_, i) => `Words, line ${i}.`).join('\n\n');
const OTHERS_MD = [
  `::::hero\n\n${pic('hero-logo', 1000, 250)}\n\nStart small.\n\n${pic('hero-picture')}\n\n::::`,
  `::::section\n\n${pic('photo-offered')}\n\n## Order\n\n::form{name="contact"}\n\n::::`,
  `::::section\n\n${pic('photo-badged')}\n\n${pic('badge-wide', 1200, 400)}\n\n${pic('badge-narrow', 600, 400)}\n\n## Plans\n\nWords.\n\n${pic('figure-beside')}\n\n::::`,
  `::::section\n\n${pic('photo-cropped')}\n\n## Plans\n\nWords.\n\n${pic('figure-cropped')}\n\n::::`,
  `::::section\n\n${pic('photo-tall')}\n\n## Plans\n\n${TALL}\n\n::::`,
  `::::section\n\n${pic('photo-short')}\n\n## Plans\n\nWords.\n\n::::`,
  `::::section\n\n## Plans\n\n${cardsMd('behind-3', 3, 3, { attributes: '{picture="behind"}' })}\n\n::::`,
  `::::section\n\n## Plans\n\n${cardsMd('nav-3', 3, 3, { attributes: '{type="navigation"}' })}\n\n::::`,
  `::::section\n\n## Our team\n\n${cardsMd('people-3', 3, 3, { attributes: '{type="people"}' })}\n\n::::`,
  `::::section\n\n## Plans\n\n${cardsMd('wide-3', 3, 3, { width: 2880, height: 1080 })}\n\n::::`,
  `:::::section\n\n::::accordion{first="open"}\n\n### Plans\n\nWords.\n\n${pic('f-answer')}\n\n::::\n\n:::::`,
  `:::::section\n\n::::tabs\n\n### Plans\n\n${pic('f-tab')}\n\n### Prices\n\nWords.\n\n::::\n\n:::::`,
  `::::::section\n\n:::::tabs\n\n### Plans\n\n::::accordion{first="open"}\n\n#### Plans\n\n${pic('f-deep')}\n\n::::\n\n### Prices\n\n${cardsMd('d-tab-3', 3, 4)}\n\n:::::\n\n::::::`,
  `::::section\n\n:::cards\n\n### One\n\n${pic('f-lead', 1600, 900)}\n\nWords.\n\n${pic('f-card')}\n\n### Two\n\nWords.\n\n:::\n\n::::`,
  `:::::section\n\n${pic('p-cropped-accordion')}\n\n## Plans\n\n::::accordion{first="open"}\n\n### Which plan?\n\n:::cards\n\n### One\n\n${pic('f-accordion-lead', 1600, 900)}\n\nWords.\n\n${pic('f-accordion-card')}\n\n:::\n\n::::\n\n:::::`,
  `::::section\n\n## Plans\n\nWords.\n\nMore words.\n\n${pic('figure-across')}\n\n::::`,
  `::::section{align="center"}\n\n## Plans\n\nWords.\n\nMore words.\n\n${pic('figure-narrow')}\n\n::::`,
  `::::section\n\n## Order\n\n::form{name="contact"}\n\n${pic('figure-form')}\n\n::::`,
  `::::section\n\n:::list{type="logos"}\n\nTrusted by\n\n- ${pic('logo-wide', 900, 300)}\n- ${pic('logo-long', 1800, 200)}\n- ${pic('logo-tall', 300, 600)}\n\n:::\n\n::::`,
  `::::section\n\n:::cards{symbol="item"}\n\n### One\n\n${pic('symbol-item', 1600, 800)}\n\nWords.\n\n### Two\n\n${pic('symbol-tall', 400, 800)}\n\nWords.\n\n:::\n\n:::cards{symbol="heading"}\n\n### One\n\n${pic('symbol-heading', 1600, 800)}\n\nWords.\n\n:::\n\n::::`,
].join('\n\n');

// A figure in a title band's body, which the band reads as a section's (issue #44): under the title alone and under a
// deck, across the content area; after a form under the title alone, in three fifths beside it; and after a form under a
// deck, at Narrow.
const TITLE_BANDS = {
  'title-across': [undefined, `Words.\n\n${pic('title-across')}`],
  'title-deck': ['A deck.', `Words.\n\n${pic('title-deck')}`],
  'title-form': [undefined, `::form{name="contact"}\n\n${pic('title-form')}`],
  'title-narrow': ['A deck.', `::form{name="contact"}\n\n${pic('title-narrow')}`],
};
const titleBands = (ctx) => Object.values(TITLE_BANDS).map(([deck, markdown]) => titleBand(ctx, { deck, body: renderBody(withVersions(bodyHtml(markdown)), ctx) })).join('');

async function picturesPage(r) {
  const ctx = pageContext({ design: { resolved: r, project: { name: 'Example' } }, title: 'A page', warn: () => {} });
  const markdown = [OTHERS_MD, ...COUNTS.flatMap((count) => Object.values(SERIES_PLACES).map((place) => place(count)))].join('\n\n');
  const html = renderBody(withVersions(bodyHtml(markdown)), ctx) + COUNTS.flatMap((count) => Object.values(PART_PLACES).map((place) => place(count, ctx))).join('') + titleBands(ctx);
  const styles = [coreCss(r), flat('../src/konzilo/body-styles.css'), read('../src/konzilo/konzilo.css'), components].join('\n');
  // What each picture's sizes says, by its id; and the page with every one of them so wide that the CSS alone draws
  // each picture, one it draws at its own width at the most the CSS lets it be.
  // The lightbox's dialog after a figure holds the picture again, which keeps the body's sizes, and stands after it.
  const sizes = {};
  for (const image of imagesIn(html)) if (image.id && image.srcset && !(image.id in sizes)) sizes[image.id] = image.sizes;
  const page = html.replace(/ sizes="[^"]*"/g, ' sizes="10000px"');
  return { sizes, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${styles}:root { scrollbar-width: none; }</style></head><body data-kn-surface="page"><main class="kn-page-main">${page}</main></body></html>` };
}

// The width each picture is drawn at, by its id: the picture's own within its box, where the box is not as wide as its
// proportions make it at its height, as wider where the CSS crops it to cover its box, and narrower where it shows it
// whole within it, as a symbol's.
const drawnPictures = (tab, ids, boxes = []) => tab.evaluate(([ids, boxes]) => Object.fromEntries(ids.map((id) => {
  const image = document.getElementById(id);
  const { width, height } = image.getBoundingClientRect();
  // Its proportions, its width and height as written, which its version has, loaded or, lazy, not yet.
  const own = height * Number(image.getAttribute('width')) / Number(image.getAttribute('height'));
  const fit = boxes.includes(id) ? 'fill' : getComputedStyle(image).objectFit;
  return [id, fit === 'cover' ? Math.max(width, own) : fit === 'contain' ? Math.min(width, own) : width];
})), [ids, boxes]);

// The pictures whose sizes says no less than they are drawn, but more on this page (konzilo.md, Images): by a part of
// their box's height the sizes cannot know, a hero's picture beside its text above it on a phone, or bleeding, the
// header's height, and a section's photo beside words shorter than it may grow; and by the places they may stand in,
// deeper than a section knows, a picture in a card's words, as wide as the widest item of its series anywhere, and a
// series in a tab, as wide as its widest item in any row the tab leaves room for.
function atLeast(r, id, px) {
  if (id === 'hero-picture') return r.hero.picture !== 'behind' && (r.hero.picture.endsWith('-bleed') || px <= 40 * 16);
  if (['photo-cropped', 'photo-short', 'f-card', 'f-accordion-card'].includes(id)) return true;
  return ['p-cropped-', 'd-tab-'].some((prefix) => id.startsWith(prefix));
}

for (const name of ['default', 'other', 'small', 'large', 'inverted']) {
  test(`in every engine each picture the package draws from a body says the width the CSS draws it at, on each side of every breakpoint: ${name}`, { timeout: 900000 }, async () => {
    const r = design(DESIGNS[name]);
    const { sizes, html } = await picturesPage(r);
    const ids = Object.keys(sizes);
    for (const required of ['hero-logo', 'hero-picture', 'photo-offered', 'photo-badged', 'photo-cropped', 'photo-tall', 'photo-short', 'badge-wide', 'figure-across', 'figure-narrow', 'figure-form', 'figure-beside', 'logo-wide', 'symbol-item', 'symbol-heading', 's-band-3-0', 's-head-7-0', 'behind-3-0', 'nav-3-0', 'people-3-0', 'wide-3-0', 'f-answer', 'f-tab', 'f-deep', 'f-card', 'f-accordion-lead', 'f-accordion-card', 'd-tab-3-0', ...Object.keys(TITLE_BANDS)]) assert.ok(ids.includes(required), `${name}: ${required} is drawn with versions`);
    // Corner to corner, a photo beside words taller than 85% of the window, as beside the tall words, a figure or a
    // series, is drawn wider than its sizes says, which the sizes leaves out, since it cannot know the words' height
    // (konzilo.md, Images); beside short words it is drawn no wider.
    const corners = r.section['picture-side'].startsWith('corners');
    const checked = ids.filter((id) => !(corners && (['photo-tall', 'photo-cropped'].includes(id) || id.startsWith('p-cropped-'))));
    const panorama = (2880 / 1080) * 9 / 16;
    // Each series in each place the package knows, by a section's layout or a page part.
    const places = [...Object.keys(SERIES_PLACES), ...Object.keys(PART_PLACES), 'articleAccordion'];
    for (const count of COUNTS) for (const place of places) assert.ok(ids.includes(`s-${place}-${count}-0`), `${name}: a series of ${count} ${place} is drawn with versions`);
    const distinct = Object.fromEntries([...new Set(Object.values(sizes))].map((text, i) => [i, text]));
    const edges = Object.values(distinct).flatMap((text) => [...text.matchAll(/\(min-width: ([\d.]+)rem\)/g)].map((match) => Number(match[1]) * 16));
    // A pixel either side of every edge; on the edge of 48rem itself, where the section sets its picture beside its text,
    // the sizes says the wider stacked width for a 32nd of a pixel, as every narrowing does (konzilo.md, The edges).
    const windows = [...new Set([320, 390, 600, 1024, 1440, 1920, 2560, ...edges.flatMap((edge) => [Math.floor(edge) - 1, Math.ceil(edge) + 1])])].filter((px) => px >= 320 && px <= 3200).sort((a, b) => a - b);
    for (const [engine, browser] of browsers) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const tab = await context.newPage();
      await tab.setContent(html);
      for (const px of windows) {
        await tab.setViewportSize({ width: px, height: 900 });
        const read = await said(tab, distinct, engine);
        const told = Object.fromEntries(ids.map((id) => [id, read[Object.keys(distinct).find((key) => distinct[key] === sizes[id])]]));
        const drawn = await drawnPictures(tab, ids);
        // Chromium's reading is a natural width, a whole pixel, and its layout a 64th of one, which a picture cropped to
        // cover its box takes times its proportions, up to three times here.
        const near = engine === 'chromium' ? 1 + 6 / 64 : 0.6;
        const where = (id, is) => `${engine}, ${name}, ${id} at ${px}px: drawn ${is}, sizes ${sizes[id] ?? ''} says ${told[id]}`;
        // Each series in a place the package knows says exactly the width an item is drawn at there (issue #44).
        for (const id of checked) {
          if (atLeast(r, id, px)) assert.ok(told[id] >= drawn[id] - near, where(id, drawn[id]));
          else assert.ok(Math.abs(drawn[id] - told[id]) <= near, where(id, drawn[id]));
        }
        // A series of navigation is laid out as any series, and a panorama's crop as wide as its proportions make it; a
        // card with its picture of 16:9 behind its text, and words shorter than it, is 20rem high.
        assert.ok(Math.abs(drawn['nav-3-0'] - drawn['s-band-3-0']) <= near, where('nav-3-0', drawn['nav-3-0']));
        // A person's portrait of 16:9 is cropped to a square of its item, so drawn as wide as its proportions make it.
        assert.ok(Math.abs(drawn['people-3-0'] - drawn['s-band-3-0'] * 16 / 9) <= near * 2, where('people-3-0', drawn['people-3-0']));
        assert.ok(Math.abs(drawn['behind-3-0'] - Math.max(drawn['s-band-3-0'], 20 * 16 * 16 / 9)) <= near, where('behind-3-0', drawn['behind-3-0']));
        assert.ok(Math.abs(told['wide-3-0'] - panorama * told['s-band-3-0']) <= 2 * near, where('wide-3-0', drawn['wide-3-0']));
      }
      await context.close();
    }
  });
}

// ---------- In the browser: a post list's teasers and an article's opening (issue #39) ----------

// A post list by its presentation and number of posts, as an editor places it, in each place a post list stands in: a
// band's section; beside a section's photo, with badges and cropped; after a form beside the heading; centred, at
// Narrow; and in two columns beside a quotation, each of which the section knows (issue #44) and tells the presentation
// as it renders the list's slot (issue #47). `featured` and `filtered` stand there too, though the checks refuse them
// beside a quotation, since a list's sizes says that place whatever its presentation. In an item (issue #16): in an
// accordion's answer alone beside a section's head, which the accordion is told, and in a tab, deeper than any place
// known, where it says an upper bound. Beside them, lists in an article's reading column and in a page's loose blocks,
// whose presentation no part tells, and "Read more".
// A list of one post asked for alone, `[presentation, 1, 1]`, draws its teaser across its row (issue #17), as one that
// found one does (issue #59); the others stand on the last of a list's three pages, where a lone teaser keeps its column.
const LISTS = [['cards', 1], ['cards', 2], ['cards', 3], ['cards', 4], ['cards', 7], ['filtered', 1], ['filtered', 4], ['featured', 3], ['cards', 1, 1], ['featured', 1, 1]];
const listMd = ([presentation, count]) => `::post-list{type="article" number="${count}" presentation="${presentation}"}`;
const LIST_PLACES = {
  band: (list) => `::::section\n\n## Plans\n\n${listMd(list)}\n\n::::`,
  beside: (list, id) => `::::section\n\n${pic(`p-${id}`)}\n\n${pic(`b-${id}`, 800, 400)}\n\n## Plans\n\n${listMd(list)}\n\n::::`,
  cropped: (list, id) => `::::section\n\n${pic(`p-${id}`)}\n\n## Plans\n\n${listMd(list)}\n\n::::`,
  form: (list) => `::::section\n\n## Order\n\n::form{name="contact"}\n\n${listMd(list)}\n\n::::`,
  narrow: (list) => `::::section{align="center"}\n\n## Plans\n\n${listMd(list)}\n\n::::`,
  columns: (list) => `::::section{body="columns"}\n\n## Plans\n\n${listMd(list)}\n\n> A quotation.\n\n::::`,
  answer: (list) => `:::::section\n\n## Plans\n\n::::accordion{first="open"}\n\n### Our plans\n\n${listMd(list)}\n\n::::\n\n:::::`,
  tab: (list) => `:::::section\n\n## Plans\n\n::::tabs\n\n### Our plans\n\n${listMd(list)}\n\n### Others\n\nWords.\n\n::::\n\n:::::`,
};
// The places deeper than a place known, where a teaser says no less than it is drawn.
const DEEPER = ['tab'];
// Astro's getImage() for a teaser, here one version 720 px wide of a master 1600 × 900, which a card crops to 16:9.
const teaserImage = async ({ widths }) => {
  assert.ok(widths.length > 0);
  return { src: png(720, 405), srcSet: { attribute: `${png(720, 405)} 720w` }, attributes: { width: 1600, height: 900 } };
};
// The same, noting the widths each teaser's picture is asked for in, by its post's name.
const notingImage = (asked) => async (options) => {
  asked.push(options.widths);
  return teaserImage(options);
};
const openingImage = async () => ({ src: png(720, 480), srcSet: { attribute: `${png(720, 480)} 720w` }, attributes: { width: 1620, height: 1080 } });
const teaserPosts = (count) => Array.from({ length: count }, (_, i) => ({ entry: { id: `post-${i}`, collection: 'articles', data: { title: `Post ${i}`, excerpt: 'Its words.', image: { src: { name: `post-${i}`, width: 1600, height: 900 }, alt: '' } } }, url: `/post-${i}/` }));

async function teasersPage(r) {
  const ctx = pageContext({ design: { resolved: r, project: { name: 'Example' } }, title: 'A page', warn: () => {} });
  // The lists in the order they stand, each its teasers' pictures `t-<presentation>-<count>-<place>-<n>`, drawn by their
  // presentations before the section that holds them, as the core draws a section's slot.
  // Each list is given the place the part around it says, as the core gives its presentation the place its slot was
  // rendered with: read from a first drawing of the body, and the widths each teaser's picture is asked for noted.
  const placed = Object.entries(LIST_PLACES).flatMap(([place, markdown]) => LISTS.map((list) => ({ list, id: `${list.join('-')}-${place}`, markdown: markdown(list, `${list.join('-')}-${place}`) })));
  const widths = {};
  const drawnList = async ([presentation, count, number], id, place) => {
    let n = 0;
    const asked = [];
    // The core's list and pager: one post asked for of four, or the last of three pages.
    const shown = number === 1 ? { list: { number: 1, total: 4 } } : lastPage(count);
    const html = (await presentationHtml(presentation, { posts: teaserPosts(count), options: {}, ...shown, place }, ctx, { getImage: notingImage(asked) }))
      .replace(/<img class="kn-card-picture"/g, () => `<img id="t-${id}-${n++}" class="kn-card-picture"`);
    asked.forEach((one, at) => { widths[`t-${id}-${at}`] = one; });
    return html;
  };
  const markdown = withVersions(bodyHtml(placed.map((one) => one.markdown).join('\n\n')));
  const told = [];
  renderBody(markdown, ctx, { dialogs: 0, postList: (attributes, place) => told.push(place) && '' });
  const lists = await Promise.all(placed.map(({ list, id }, at) => drawnList(list, id, told[at])));
  const places = Object.fromEntries(placed.map(({ id }, at) => [id, told[at]]));
  let body = renderBody(markdown, ctx, { dialogs: 0, postList: () => lists.shift() });
  // In an article's reading column, and in a page's loose blocks, each list a body of its own.
  for (const list of LISTS) {
    body += articleBody(await drawnList(list, `${list.join('-')}-article`), ctx, { menu: false });
    body += pageBody(await drawnList(list, `${list.join('-')}-loose`), ctx, { title: false });
  }
  // "Read more" of three posts, across a band.
  const more = await Promise.all(teaserPosts(3).map((post) => teaserOf(post, { getImage: teaserImage, picture: readMorePicture(ctx, 3, teaserImageOf(post.entry)) })));
  body += readMore(ctx, { teasers: more.map((teaser, n) => ({ ...teaser, picture: { ...teaser.picture, id: `t-more-3-${n}` } })) });
  // An article's opening, its main image where the design puts a hero's picture, its master of 3:2.
  const picture = await openingPicture({ src: { name: 'soil', width: 1620, height: 1080 }, alt: '' }, ctx, openingImage);
  const html = articleOpening(ctx, { data: { headline: 'Know your soil', standfirst: 'All about soil.' }, picture: { ...picture, id: 'opening' } }) + body;
  const sizes = {};
  for (const image of imagesIn(html)) if (image.id && image.srcset && !(image.id in sizes)) sizes[image.id] = image.sizes;
  const styles = [coreCss(r), flat('../src/konzilo/body-styles.css'), read('../src/konzilo/konzilo.css'), components].join('\n');
  // Every sizes so wide that the CSS alone draws each picture.
  const page = html.replace(/ sizes="[^"]*"/g, ' sizes="10000px"');
  return { sizes, widths, places, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${styles}:root { scrollbar-width: none; }</style></head><body data-kn-surface="page"><main class="kn-page-main">${page}</main></body></html>` };
}

for (const name of ['default', 'other', 'small', 'large']) {
  test(`in every engine a teaser's sizes in each presentation, in each place the package knows, and an article opening's, is the width the CSS draws it at, on each side of every breakpoint: ${name}`, { timeout: 900000 }, async () => {
    const r = design(DESIGNS[name]);
    const { sizes, widths, places, html } = await teasersPage(r);
    const ids = Object.keys(sizes);
    // Each list in a section's body or an item is told its place (issue #47): its section's row, an accordion's answer
    // in it, or the parts it stands within; one in an article's reading column or a page's loose blocks none.
    for (const list of LISTS) {
      const of = (place) => places[`${list.join('-')}-${place}`];
      assert.deepEqual([of('band'), of('beside'), of('cropped'), of('form'), of('narrow'), of('columns'), of('answer'), of('tab')],
        ['across', 'beside', cornerToCorner(r) ? 'corners' : 'beside', 'form', 'narrow', 'columns', { accordion: 'head' }, { within: ['tabs'] }], `${name}: ${list}`);
    }
    // Each teaser's picture, the first of a series and the latest and the next of `featured`, in each place, and "Read
    // more"'s.
    const where = [...Object.keys(LIST_PLACES), 'article', 'loose'];
    const teasers = LISTS.flatMap((list) => where.flatMap((place) => (list[0] === 'featured' && list[1] > 1 ? [0, 1] : [0]).map((n) => `t-${list.join('-')}-${place}-${n}`)));
    const deeper = (id) => DEEPER.some((place) => id.endsWith(`-${place}-0`) || id.endsWith(`-${place}-1`));
    // The widest each teaser told its place is drawn at, as the browser reads its sizes, which says exactly that width.
    const widest = {};
    teasers.push('t-more-3-0', 't-more-3-2');
    for (const id of teasers) assert.ok(ids.includes(id), `${name}: ${id} is drawn with versions`);
    const latest = ids.filter((id) => id.startsWith('t-featured-') && id.endsWith('-0'));
    assert.ok(ids.includes('opening'), `${name}: the opening's picture`);
    const distinct = Object.fromEntries([...new Set(Object.values(sizes))].map((text, i) => [i, text]));
    const edges = Object.values(distinct).flatMap((text) => [...text.matchAll(/\(min-width: ([\d.]+)rem\)/g)].map((match) => Number(match[1]) * 16));
    // A pixel either side of every edge (konzilo.md, The edges).
    const windows = [...new Set([320, 390, 600, 1024, 1440, 1920, 2560, ...edges.flatMap((edge) => [Math.floor(edge) - 1, Math.ceil(edge) + 1])])].filter((px) => px >= 320 && px <= 3200).sort((a, b) => a - b);
    for (const [engine, browser] of browsers) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const tab = await context.newPage();
      await tab.setContent(html);
      for (const px of windows) {
        await tab.setViewportSize({ width: px, height: 900 });
        const read = await said(tab, distinct, engine);
        const told = (id) => read[Object.keys(distinct).find((key) => distinct[key] === sizes[id])];
        // The latest post of `featured` grows to the height of the two beside it from a list of 50rem, by their words,
        // which a sizes cannot know, so it says its 16:9 crop's width, its box's (konzilo.md, Images).
        const drawn = await drawnPictures(tab, ids, latest);
        // Chromium's reading is a natural width, a whole pixel, and its layout a 64th of one, which a picture cropped to
        // cover its box takes times its proportions, up to three times here.
        const near = engine === 'chromium' ? 1 + 6 / 64 : 0.6;
        const opening = `${engine}, ${name}, the opening at ${px}px: drawn ${drawn.opening}, sizes ${sizes.opening} says ${told('opening')}`;
        if (atLeast(r, 'hero-picture', px)) assert.ok(told('opening') >= drawn.opening - near, opening);
        else assert.ok(Math.abs(drawn.opening - told('opening')) <= near, opening);
        // A teaser says exactly the width it is drawn at in the place it stands in (issue #44), and deeper than a place
        // known, no less (issue #47).
        for (const id of teasers) {
          const why = `${engine}, ${name}, ${id} at ${px}px: drawn ${drawn[id]}, sizes ${sizes[id]} says ${told(id)}`;
          if (deeper(id)) assert.ok(told(id) >= drawn[id] - near, why);
          else assert.ok(Math.abs(drawn[id] - told(id)) <= near, why);
          widest[id] = Math.max(widest[id] ?? 0, told(id));
        }
      }
      await context.close();
    }
    // A teaser told its place is made in no step of the ladder wider than the one that covers its widest drawing there at
    // density 2 (issue #47).
    const ladder = imageContexts(r).lightbox.widths;
    for (const id of teasers.filter((one) => places[one.slice(2).replace(/-\d+$/, '')] !== undefined && !deeper(one))) {
      // As its master, 1600 px wide, is made in it: its own width in place of a step within a tenth below it or above.
      const most = masterWidths([ladder.find((step) => step >= Math.min(2 * widest[id], WIDEST)) ?? WIDEST], 1600).at(-1);
      assert.ok(widths[id].at(-1) <= most, `${name}, ${id}: made up to ${widths[id].at(-1)} px, drawn at most ${widest[id]} px`);
    }
  });
}
