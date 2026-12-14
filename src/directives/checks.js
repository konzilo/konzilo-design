// What the design's directives may hold, beyond their attributes, which components.json declares and the core checks by
// its patterns: the module a site names under `componentChecks` in its site description (the core's ADR 0060), as
//
//   "componentChecks": "@kntnt/konzilo-design/directives/checks"
//
// The core's intake calls componentProblems(name, attributes, blocks) for each of the site's components it reads, and
// refuses the post for each reason given. `blocks` is the core's body model of a container's blocks (its
// src/format/body.js): `paragraph`, `heading { level, anchor }`, `list { ordered, items }`, `image`, `gallery`,
// `directive { element, name, attributes, children | label }`, `embed`, `table`, `quote` and `code`, inline nodes as
// `text`, `strong`, `em`, `link { href }`, `image { alt, src }` and the like. A component of a site's own, which this
// package does not know, passes; a site with components of its own names a module of its own, which may ask this.
//
// A reason is given by name, in the shape the core takes one (its content-format.md, What a component's check gives):
//
//   { name, attribute?, block?, acts? }
//
// `name` is the reason's, by which components.json gives its texts under the component's `reasons`, a short name, what
// is wrong and what to do, in British English and Swedish; `attribute` the setting it is about, where it is about one;
// `block` the block within the component it is about, where it is about one, by its place among `blocks`, from 1, a
// list's item as `2.1`; and `acts` what would put it right where there is one plain way to: a setting taken out or set,
// a block added, the links taken out of a text. The core gives each place as the body's own path, so nothing here
// counts one.
//
// A reason stays only for what would otherwise be dropped or drawn wrong, and its texts say which: a setting the
// component has no use for, a block or a part of one it would leave out or draw elsewhere than written, and a component
// with nothing to draw itself from. What is merely unusual, a heading in an opening, a call to action with no actions, a
// list of figures whose figure has no value, is drawn as written and has no reason. A post list, a form and a component
// of a site's own stand anywhere: a part takes each through its block's slot, as the core draws it (render.js,
// throughSlot()).
import { seriesItems } from './items.js';
import { markerAttributes } from './markers.js';
import { sectionParts } from './section.js';

const textOf = (nodes = []) => nodes.map((node) => (node.type === 'text' || node.type === 'code' ? node.value : textOf(node.children))).join('');
const isDirective = (block, name) => block?.type === 'directive' && (name === undefined || block.name === name);
const isHeading = (block) => block?.type === 'heading';
const levelOf = (block) => (isHeading(block) ? block.level : null);
const kindOf = (block) => (block?.type === 'image' ? 'picture' : isDirective(block, 'eyebrow') ? 'eyebrow' : null);
// Inline nodes without the white space between them.
const visible = (nodes = []) => nodes.filter((node) => !(node.type === 'text' && node.value.trim() === ''));
const linksIn = (nodes = []) => nodes.flatMap((node) => (node.type === 'link' ? [node] : linksIn(node.children)));
const imagesIn = (nodes = []) => nodes.flatMap((node) => (node.type === 'image' ? [node] : imagesIn(node.children)));
// Every inline node a block holds, its list's items and the blocks of a directive within it too.
function inlineOf(block) {
  if (!block || typeof block !== 'object') return [];
  if (block.type === 'paragraph' || block.type === 'heading') return block.children ?? [];
  if (block.type === 'list') return block.items.flatMap((item) => [...(item.children ?? []), ...inlineOf(item.list)]);
  if (block.type === 'directive') return [...(block.label ?? []), ...(block.children ?? []).flatMap(inlineOf)];
  if (block.type === 'quote') return (block.children ?? []).flatMap(inlineOf);
  return [];
}

// A reason about one setting of the component's, with the acts that would put it right.
const about = (name, attribute, ...acts) => ({ name, attribute, acts });
const unset = (attribute) => ({ act: 'unset', attribute });
// A block's place among the blocks the check is handed, as the core counts it, from 1.
const placeOf = (blocks, block) => String(blocks.indexOf(block) + 1);

// A block the core draws as a paragraph, <p>, in a section's body: a paragraph, small print, or an eyebrow with no
// heading after it, which stands as a label.
const drawnAsParagraph = (block) => block.type === 'paragraph' || isDirective(block, 'small') || isDirective(block, 'eyebrow');

// Where section.css sets a section's parts side by side, by its rules 1, 2, 4 and 5 and its body in columns, the reason
// the section cannot be centred, by its name; none where the parts stack. The stylesheet reads the same from the HTML,
// and keeps a side-by-side layout at the start edge where the attribute reaches it all the same (directives.md, A
// centred section), so the alignment would be dropped. The two cannot share one statement of it: this reads the editor's
// tree before anything is drawn, the stylesheet the drawn HTML, by selectors. directive-checks.test.js and
// directives-section.test.js hold them to the same sections.
function besideReason(attributes, parts, blocks) {
  const head = parts.head.map((at) => blocks[at]);
  const body = parts.body.map((at) => blocks[at]);
  if (parts.media.length) return about('centred-picture', 'align', unset('align'));
  if (attributes.body === 'columns') return about('centred-columns', 'align', unset('align'), unset('body'));
  if (!head.length || !body.length) return null;
  if (parts.deck === null && !head.some((block) => isDirective(block, 'list')) && isDirective(body[0], 'form')) return about('centred-form', 'align', unset('align'));
  if (body.length === 1 && isDirective(body[0], 'accordion')) return about('centred-accordion', 'align', unset('align'));
  if (body.every(drawnAsParagraph)) return about('centred-paragraphs', 'align', unset('align'));
  return null;
}

const isActions = (block) => isDirective(block, 'list') && block.attributes?.type === 'actions';

// A call to action (directives.md, A call to action): CTA Band draws its words in the order written, an eyebrow and the
// first heading as a heading group, and its lists of actions after them, at the end side. So a block written after a
// list of actions would be drawn before it, and the band stands neither in columns nor centred, so each of those
// settings would be dropped. A heading at any level, no heading, no actions and any block among its words are drawn as
// written, and have no reason.
function callToAction(attributes, blocks) {
  const reasons = [];
  if (attributes.body === 'columns') reasons.push(about('cta-columns', 'body', unset('body'), unset('type')));
  if (attributes.align === 'center') reasons.push(about('cta-centred', 'align', unset('align'), unset('type')));
  const first = blocks.findIndex(isActions);
  for (const block of first < 0 ? [] : blocks.slice(first + 1)) if (!isActions(block)) reasons.push({ name: 'cta-after-actions', block: placeOf(blocks, block) });
  return reasons;
}

// Columns pair a list of teasers with the words about it. Both are single roots in the core's slot, so neither needs
// drawing again from its tree, and a list that is empty or has a pager stays one column beside the quotation. Any other
// block is drawn there a root to a column, so one of several roots, such as cards under their intro, is spread over them.
function section(attributes, blocks) {
  if (attributes.type === 'cta') return callToAction(attributes, blocks);
  if (attributes.body !== 'columns' && attributes.align !== 'center') return [];
  const parts = sectionParts(blocks.map((block) => ({
    kind: kindOf(block) ?? (isHeading(block) && block.level === 2 ? 'heading'
      : block.type === 'paragraph' ? 'paragraph'
      : isActions(block) ? 'actions'
      : isDirective(block, 'form') ? 'form' : isDirective(block, 'choice') ? 'choice' : 'other'),
    text: textOf(block.children),
  })));
  const reasons = [];
  const body = parts.body.map((at) => blocks[at]);
  const list = body.find((block) => isDirective(block, 'post-list'));
  if (attributes.body === 'columns' && !(body.length === 2 && body.some((block) => block.type === 'quote') && list?.attributes?.presentation === 'cards')) {
    reasons.push(about('columns-blocks', 'body', unset('body')));
  }
  const beside = attributes.align === 'center' ? besideReason(attributes, parts, blocks) : null;
  if (beside) reasons.push(beside);
  return reasons;
}

// Every inline node of a list's item and of the items under it, at any depth.
const itemInline = (item) => [...(item.children ?? []), ...(item.list?.items ?? []).flatMap(itemInline)];

// A styled list (directives.md, `list`) draws the first Markdown list it holds by its type and markers, what stands
// before it as its label and what stands after it as written. With no list, its type and markers would be dropped and
// its blocks stand as plain text, and a further list would be drawn as a plain one. Within the list, an item of a type
// is drawn from one thing it holds, an action from its link and a logo from its picture, and a figure's note as one line
// of text, so what else such an item holds would be left out. What an item lacks, a link, a picture, a value or a
// description under it, a figure's value or its words, is drawn as written, and has no reason.
function list(attributes, blocks) {
  const reasons = [];
  // A list's own colours are its logos'; any other list has none for them to decide, so the setting would be dropped.
  if (attributes.colors !== undefined && attributes.type !== 'logos') reasons.push(about('colours-without-logos', 'colors', unset('colors'), { act: 'set', attribute: 'type', value: 'logos' }));
  const [first, ...further] = blocks.filter((block) => block.type === 'list');
  if (!first) return [...reasons, { name: 'no-list', acts: [{ act: 'add', block: 'list', at: 'end' }] }];
  for (const block of further) reasons.push({ name: 'further-list', block: placeOf(blocks, block) });
  const place = placeOf(blocks, first);
  first.items.forEach((item, index) => {
    const at = `${place}.${index + 1}`;
    const own = visible(item.children);
    if (attributes.type === 'actions') {
      const bold = own.length === 1 && own[0].type === 'strong' ? visible(own[0].children) : null;
      const alone = (bold ?? own).length === 1 && (bold ?? own)[0].type === 'link' && !item.list;
      if (!alone && linksIn(itemInline(item)).length > 0) reasons.push({ name: 'action-more-than-link', block: at });
    }
    if (attributes.type === 'logos') {
      const picture = (nodes) => nodes.length === 1 && nodes[0].type === 'image';
      const alone = (picture(own) || (own.length === 1 && own[0].type === 'link' && picture(visible(own[0].children)))) && !item.list;
      if (!alone && imagesIn(itemInline(item)).length > 0) reasons.push({ name: 'logo-more-than-picture', block: at });
    }
    if (attributes.type === 'figures') {
      (item.list?.items ?? []).forEach((note, under) => {
        if (note.list) reasons.push({ name: 'note-list', block: `${at}.${under + 1}` });
      });
    }
  });
  return reasons;
}

// A block whose text is its own, which a mark can be taken out of: a paragraph, a heading and this package's text roles.
const holdsText = (block) => block.type === 'paragraph' || isHeading(block) || isDirective(block, 'eyebrow') || isDirective(block, 'small');

// A form (directives.md, Rules for every directive) begins each item at a heading. With none it has no item to draw:
// what it holds would stand as plain blocks, as a label, or be left out, so that is its one reason, with a heading to
// add before what it holds, which then is the first item's own. A choice of one answer is drawn as one answer.
function form(name, attributes, blocks) {
  const { intro, items } = seriesItems(blocks, { levelOf, kindOf, leading: name === 'cards' });
  if (items.length === 0) return [{ name: 'no-headings', acts: [{ act: 'add', block: 'heading', at: 'start' }] }];
  if (name === 'toc') return contents(blocks, intro);
  if (name === 'cards') return attributes.type === 'people' ? people(attributes) : cards(attributes, blocks, items);
  return [];
}

// A table of contents draws the first block before its first heading as its label, one line of text, and nothing else
// there: a label that is no paragraph would be drawn as its words alone, and each further block would be left out.
function contents(blocks, [label, ...further]) {
  const reasons = [];
  if (label && label.type !== 'paragraph') reasons.push({ name: 'label-not-paragraph', block: placeOf(blocks, label) });
  for (const block of further) reasons.push({ name: 'before-first-heading', block: placeOf(blocks, block) });
  return reasons;
}

// Cards (directives.md, `cards`). Those that lead on are link cards, each a link as a whole by the one link in its
// heading, with an arrow and no marker: markers would be dropped, a heading with no link would leave a link card that
// leads nowhere, a further link in the heading would lie under the card's own, and a link in a block of the card would
// keep the card from being one. Numbered cards and cards marked by their headings are steps, which have no picture
// behind their text and no symbol, so those settings would be dropped. A picture in a step, a card with no picture for
// its symbol and words beside the link in a heading are drawn as written, and have no reason.
function cards(attributes, blocks, items) {
  const reasons = [];
  // Cards that lead on are never steps, so their markers are refused once and not as steps'.
  const navigation = attributes.type === 'navigation';
  if (navigation && attributes.markers !== undefined) reasons.push(about('navigation-markers', 'markers', unset('markers'), unset('type')));
  const steps = !navigation && (attributes.markers === 'heading' || !!markerAttributes(attributes.markers, 1, true)['data-kn-numbering']);
  for (const setting of ['picture', 'symbol']) if (steps && attributes[setting] !== undefined) reasons.push(about(`steps-${setting}`, setting, unset(setting), unset('markers')));
  for (const item of navigation ? items : []) {
    const links = linksIn(item.heading.children).length;
    if (links !== 1) {
      reasons.push({ name: links === 0 ? 'navigation-no-link' : 'navigation-heading-links', block: placeOf(blocks, item.heading) });
      continue;
    }
    for (const block of blocks.filter((one) => item.before.includes(one) || item.blocks.includes(one))) {
      if (linksIn(inlineOf(block)).length === 0) continue;
      const place = placeOf(blocks, block);
      reasons.push({ name: 'navigation-further-link', block: place, ...(holdsText(block) ? { acts: [{ act: 'unmark', path: place, mark: 'a' }] } : {}) });
    }
  }
  return reasons;
}

// People's cards are Card's person variant (directives.md, `type="people"`): a portrait above the name, and no number,
// mark or symbol, so each of those settings would be dropped. A link in a name is drawn as a link in the heading.
const people = (attributes) => ['markers', 'picture', 'symbol'].filter((setting) => attributes[setting] !== undefined).map((setting) => about(`people-${setting}`, setting, unset(setting)));

/**
 * The reasons a site cannot publish one of this package's directives as it is written, each by its name.
 * @param {string} name The directive's name.
 * @param {Record<string, unknown>} attributes Its attributes, as written.
 * @param {object[]} blocks Its blocks, as the core's body model holds them; none for a leaf.
 * @returns {{ name: string, attribute?: string, block?: string, acts?: object[] }[]}
 */
export function componentProblems(name, attributes = {}, blocks = []) {
  const own = Array.isArray(blocks) ? blocks : [];
  switch (name) {
    case 'section': return section(attributes ?? {}, own);
    case 'list': return list(attributes ?? {}, own);
    case 'cards':
    case 'accordion':
    case 'tabs':
    case 'toc':
    case 'choice':
      return form(name, attributes ?? {}, own);
    default:
      return [];
  }
}
