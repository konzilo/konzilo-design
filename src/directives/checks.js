// What the design's directives may hold, beyond their attributes, which components.json declares and the core checks by
// its patterns: the module a site names under `componentChecks` in its site description (the core's ADR 0060), as
//
//   "componentChecks": "@kntnt/konzilo-design/directives/checks"
//
// The core's intake calls componentProblems(name, attributes, blocks) for each of the site's components it reads, and
// refuses the post for each reason given, in the editor's words. `blocks` is the core's body model of a container's
// blocks (its src/format/body.js): `paragraph`, `heading { level, anchor }`, `list { ordered, items }`, `image`,
// `gallery`, `directive { element, name, attributes, children | label }`, `embed`, `table`, `quote` and `code`, inline
// nodes as `text`, `strong`, `em`, `link { href }`, `image { alt, src }` and the like. A component of a site's own, which
// this package does not know, passes; a site with components of its own names a module of its own, which may ask this.
//
// Each reason says what would otherwise be dropped or drawn wrong. A post list, a form and a component of a site's own
// stand anywhere: a part takes each through its block's slot, as the core draws it (render.js, throughSlot()).
import { seriesItems } from './items.js';
import { markerAttributes } from './markers.js';
import { sectionParts } from './section.js';

const textOf = (nodes = []) => nodes.map((node) => (node.type === 'text' || node.type === 'code' ? node.value : textOf(node.children))).join('');
const quoted = (text) => `“${text.replace(/\s+/g, ' ').trim()}”`;
const isDirective = (block, name) => block?.type === 'directive' && (name === undefined || block.name === name);
const isHeading = (block) => block?.type === 'heading';
const levelOf = (block) => (isHeading(block) ? block.level : null);
const kindOf = (block) => (block?.type === 'image' ? 'picture' : isDirective(block, 'eyebrow') ? 'eyebrow' : null);
// Inline nodes without the white space between them.
const visible = (nodes = []) => nodes.filter((node) => !(node.type === 'text' && node.value.trim() === ''));
const linksIn = (nodes = []) => nodes.flatMap((node) => (node.type === 'link' ? [node] : linksIn(node.children)));
// Every inline node a block holds, its list's items and the blocks of a directive within it too.
function inlineOf(block) {
  if (!block || typeof block !== 'object') return [];
  if (block.type === 'paragraph' || block.type === 'heading') return block.children ?? [];
  if (block.type === 'list') return block.items.flatMap((item) => [...(item.children ?? []), ...inlineOf(item.list)]);
  if (block.type === 'directive') return [...(block.label ?? []), ...(block.children ?? []).flatMap(inlineOf)];
  if (block.type === 'quote') return (block.children ?? []).flatMap(inlineOf);
  return [];
}

function hero(blocks) {
  const reasons = [];
  if (blocks.some(isHeading)) reasons.push('An opening holds no heading of its own: it shows the post\'s title as its heading. Write the heading as the title, or the words as a paragraph.');
  if (blocks.some((block) => block.type === 'gallery')) reasons.push('An opening holds its pictures one to a paragraph: a logo before its text and its picture last. A gallery cannot stand in it.');
  const pictures = blocks.filter((block) => block.type === 'image').length;
  if (pictures > 2) reasons.push(`An opening holds at most two pictures, a logo before its text and its picture last, and this holds ${pictures}.`);
  return reasons;
}

// A block the core draws as a paragraph, <p>, in a section's body: a paragraph, small print, or an eyebrow with no
// heading after it, which stands as a label.
const drawnAsParagraph = (block) => block.type === 'paragraph' || isDirective(block, 'small') || isDirective(block, 'eyebrow');

// Where section.css sets a section's parts side by side, by its rules 1, 2, 4 and 5 and body="columns", the reason
// align="center" cannot centre it; none where the parts stack. The stylesheet reads the same from the HTML, and keeps a
// side-by-side layout at the start edge where the attribute reaches it all the same (directives.md, A centred section).
// The two cannot share one statement of it: this reads the editor's tree before anything is drawn, the stylesheet the
// drawn HTML, by selectors. directive-checks.test.js and directives-section.test.js hold them to the same sections.
function besideReason(attributes, parts, blocks) {
  const head = parts.head.map((at) => blocks[at]);
  const body = parts.body.map((at) => blocks[at]);
  if (parts.media.length) return 'A section that begins with a picture sets the picture beside its head and body, so it cannot be centred. Leave out align="center", or write the picture after the heading.';
  if (attributes.body === 'columns') return 'A section with its body in columns sets its two blocks side by side, so it cannot be centred. Leave out align="center" or body="columns".';
  if (!head.length || !body.length) return null;
  if (parts.deck === null && !head.some((block) => isDirective(block, 'list')) && isDirective(body[0], 'form')) {
    return 'A section with a form right after its heading sets the form beside the heading, so it cannot be centred. Leave out align="center", or write a paragraph between the heading and the form.';
  }
  if (body.length === 1 && isDirective(body[0], 'accordion')) return 'A section with a heading and an accordion alone sets the accordion beside the heading, so it cannot be centred. Leave out align="center".';
  if (body.every(drawnAsParagraph)) return 'A section with a heading and paragraphs alone sets the paragraphs beside the heading, so it cannot be centred. Leave out align="center".';
  return null;
}

// A block that has no place in a call to action, as a reason names it: a directive by the label components.json gives
// it where that is not its name, which a test holds to it, and any other by its name.
export const COMPONENT_LABELS = Object.freeze({ hero: 'opening', aside: 'fact box', list: 'styled list', toc: 'table of contents', small: 'small print' });
const BLOCK_NAMES = { gallery: 'a gallery', list: 'a list', quote: 'a quotation', table: 'a table', code: 'a code block', embed: 'an embed', footnotes: 'footnotes' };
const shortly = (text) => {
  const words = text.replace(/\s+/g, ' ').trim();
  return quoted(words.length > 60 ? `${words.slice(0, 59).trimEnd()}…` : words);
};
function blockName(block) {
  if (block.type === 'paragraph') return `the paragraph ${shortly(textOf(block.children))}`;
  if (block.type === 'heading') return `the heading ${shortly(textOf(block.children))}`;
  if (block.type === 'image') return block.alt ? `the picture ${shortly(block.alt)}` : 'a picture';
  if (block.type === 'directive') {
    if (block.name === 'eyebrow') return 'an eyebrow';
    if (block.name === 'list' && block.attributes?.type === 'actions') return 'a second styled list of actions';
    return `the ${COMPONENT_LABELS[block.name] ?? block.name.replaceAll('-', ' ')}`;
  }
  return BLOCK_NAMES[block.type] ?? 'a block';
}

// A call to action (directives.md, A call to action): CTA Band draws an eyebrow and the heading over one short
// paragraph, and its actions beside them, so anything else would stand out of place among its words, and it stands
// neither in columns nor centred. The blocks are read in order: what comes where nothing more of that kind may stand
// has no place. Its first heading is its heading at whatever level it is written, since the band draws every level alike.
function callToAction(attributes, blocks) {
  const reasons = [];
  if (attributes.body === 'columns') reasons.push('A call to action sets its actions beside its words already, so its body cannot be in columns. Leave out body="columns" or type="cta".');
  if (attributes.align === 'center') reasons.push('A call to action sets its actions beside its words, so it cannot be centred. Leave out align="center" or type="cta".');
  const stray = [];
  let stage = 0;
  let heading = null;
  let actions = null;
  for (const block of blocks) {
    if (stage === 0 && isDirective(block, 'eyebrow')) stage = 1;
    else if (stage <= 1 && isHeading(block)) [stage, heading] = [2, block];
    else if (stage === 2 && block.type === 'paragraph') stage = 3;
    else if (stage < 4 && isDirective(block, 'list') && block.attributes?.type === 'actions') [stage, actions] = [4, block];
    else stray.push(block);
  }
  if (!heading) reasons.push('A call to action has a heading, and this has none, so its words would stand without one.');
  if (!actions) reasons.push('A call to action ends with its actions, a styled list of actions, and this has none, so it would call for nothing.');
  for (const block of stray) reasons.push(`A call to action holds an eyebrow, its heading, one short paragraph and its actions, in that order, and ${blockName(block)} has no place in it, so it would be drawn out of place among its words. Put it in a section of its own.`);
  return reasons;
}

// Columns pair a list of teasers with the words about it. Both are single roots in the core's slot, so neither needs
// drawing again from its tree, and a list that is empty or has a pager stays one column beside the quotation.
function section(attributes, blocks) {
  if (attributes.type === 'cta') return callToAction(attributes, blocks);
  if (attributes.body !== 'columns' && attributes.align !== 'center') return [];
  const parts = sectionParts(blocks.map((block) => ({
    kind: kindOf(block) ?? (isHeading(block) && block.level === 2 ? 'heading'
      : block.type === 'paragraph' ? 'paragraph'
      : isDirective(block, 'list') && block.attributes?.type === 'actions' ? 'actions'
      : isDirective(block, 'form') ? 'form' : isDirective(block, 'choice') ? 'choice' : 'other'),
    text: textOf(block.children),
  })));
  const reasons = [];
  const body = parts.body.map((at) => blocks[at]);
  const list = body.find((block) => isDirective(block, 'post-list'));
  if (attributes.body === 'columns' && !(body.length === 2 && body.some((block) => block.type === 'quote') && list?.attributes?.presentation === 'cards')) {
    reasons.push('A section with its body in columns holds one post list with presentation="cards" and one quotation, in either order, after its head. Put other blocks in a section of their own, or leave out body="columns" to stack them.');
  }
  const beside = attributes.align === 'center' ? besideReason(attributes, parts, blocks) : null;
  if (beside) reasons.push(beside);
  return reasons;
}

// A list item's text, for a reason to name it.
const itemText = (item) => quoted(textOf(item.children) || '…');

function list(attributes, blocks) {
  const reasons = [];
  // A list's own colours are its logos' (issue #52); any other list has none for them to decide.
  if (attributes.colors !== undefined && attributes.type !== 'logos') reasons.push(`Only a styled list of logos takes colours, so colors="${attributes.colors}" would be dropped. Leave it out, or make the list's type logos.`);
  const lists = blocks.filter((block) => block.type === 'list');
  if (lists.length !== 1) {
    reasons.push(lists.length === 0
      ? 'A styled list holds one Markdown list, and this holds none.'
      : `A styled list holds one Markdown list, and this holds ${lists.length}. Give each list a styled list of its own.`);
    return reasons;
  }
  const [{ items }] = lists;
  switch (attributes.type) {
    case 'actions': {
      let main = 0;
      for (const item of items) {
        const own = visible(item.children);
        const bold = own.length === 1 && own[0].type === 'strong' ? visible(own[0].children) : null;
        const link = bold ? (bold.length === 1 && bold[0].type === 'link' ? bold[0] : null) : own.length === 1 && own[0].type === 'link' ? own[0] : null;
        if (!link || item.list) reasons.push(`Each action in a styled list of actions is one link and nothing else, in bold for the main action, and ${itemText(item)} is not.`);
        if (bold) main += 1;
      }
      if (main > 1) reasons.push(`A styled list of actions has at most one main action, the one link in bold, and this has ${main}.`);
      break;
    }
    case 'values':
    case 'description': {
      const what = attributes.type === 'values' ? ['value', 'label'] : ['description', 'term'];
      for (const item of items) {
        if (!item.list?.items?.length) reasons.push(`Each ${what[1]} in a styled list of ${attributes.type === 'values' ? 'values' : 'descriptions'} has its ${what[0]} under it, as a list inside the item, and ${itemText(item)} has none.`);
      }
      break;
    }
    case 'logos': {
      for (const item of items) {
        const own = visible(item.children);
        const image = own.length === 1 && (own[0].type === 'image' || (own[0].type === 'link' && visible(own[0].children).length === 1 && visible(own[0].children)[0].type === 'image'));
        if (!image || item.list) reasons.push(`Each logo in a styled list of logos is one picture, or one picture that is a link, and ${quoted(textOf(item.children) || 'an item')} is not.`);
      }
      break;
    }
    case 'figures': {
      for (const item of items) {
        const fault = figureFault(item);
        if (fault) reasons.push(`Each figure in a styled list of figures begins with its value in bold, its words after it, and at most one note under it, written as an item inside it, and ${itemText(item)} ${fault}.`);
      }
      break;
    }
    default:
  }
  return reasons;
}

// What keeps a list item from being drawn as a figure, its value, its label and its note (directives.md, `type="figures"`),
// or null: Key Figures draws the value from the bold it begins with, the label from the words after it, and the note
// from its one sub-item.
function figureFault(item) {
  const [first, ...rest] = visible(item.children);
  if (first?.type !== 'strong') return 'does not begin with its value in bold';
  if (!textOf(rest).trim()) return 'has no words after its value';
  const notes = item.list?.items ?? [];
  if (notes.length > 1) return `has ${notes.length} notes`;
  if (notes[0]?.list) return 'has a list under its note';
  return null;
}

// The reason for a form with no heading to begin its items at.
const NONE = {
  cards: 'Cards begin at their headings, each card at one, and these have none.',
  accordion: 'An accordion\'s items begin at their headings, each item at one, and this has none.',
  tabs: 'Tabs begin at their headings, each tab at one, and these have none.',
  toc: 'A table of contents lists the headings that follow its label, and this has none.',
  choice: 'A choice\'s answers begin at their headings, each answer at one, and this has none.',
};

function form(name, attributes, blocks) {
  const none = NONE[name];
  const reasons = [];
  const { intro, items } = seriesItems(blocks, { levelOf, kindOf, leading: name === 'cards' });
  if (items.length === 0) return [none];
  if (name === 'choice' && items.length < 2) reasons.push('A choice offers at least two answers, each at a heading, and this offers one.');
  if (name === 'toc' && (intro.length > 1 || (intro.length === 1 && intro[0].type !== 'paragraph'))) {
    reasons.push('A table of contents takes one paragraph before its first heading, its label, and nothing else there.');
  }
  if (name === 'cards' && attributes.type === 'people') return [...reasons, ...people(attributes, items)];
  if (name === 'cards') {
    // Cards that lead on are link cards, never steps or reasons, so their markers are refused once and not as steps'.
    const navigation = attributes.type === 'navigation';
    if (navigation && attributes.markers !== undefined) reasons.push(`Cards that lead on take no markers: each is a link card with its arrow, so markers="${attributes.markers}" would be dropped. Leave out the markers, or the type.`);
    const numbered = !navigation && !!markerAttributes(attributes.markers, 1, true)['data-kn-numbering'];
    const marked = !navigation && attributes.markers === 'heading';
    if (numbered && (attributes.picture || attributes.symbol)) reasons.push('Numbered cards are drawn as steps, which take no picture behind and no symbol. Leave out the numbering, or the picture and the symbol.');
    if (marked && (attributes.picture || attributes.symbol)) reasons.push('Steps marked by their headings take no picture behind and no symbol, which would be left out. Leave out the picture and the symbol, or the markers.');
    for (const item of items) {
      const heading = quoted(textOf(item.heading.children));
      const own = [...item.before, ...item.blocks];
      if (navigation) {
        const words = visible(item.heading.children);
        if (words.length !== 1 || words[0].type !== 'link') reasons.push(`Each card that leads on has a link for its whole heading, and the card ${heading} has not.`);
        else if (own.some((block) => linksIn(inlineOf(block)).length > 0)) reasons.push(`A card that leads on has its heading as its only link, and the card ${heading} has another.`);
      }
      if (attributes.symbol && !own.some((block) => block.type === 'image')) reasons.push(`Each card shows its picture as a symbol here, and the card ${heading} has no picture.`);
      if (marked && own.some((block) => block.type === 'image' || block.type === 'gallery')) reasons.push(`A step marked by its heading holds words and no picture, and the step ${heading} has one, which would stand among the words with no place of its own. Leave out the picture, or the markers to draw cards.`);
    }
  }
  return reasons;
}

// People's cards are Card's person variant (directives.md, `type="people"`): a portrait above the name, which is no link,
// and no number, mark or symbol, so each of these would be dropped.
function people(attributes, items) {
  const reasons = [];
  if (attributes.markers !== undefined) reasons.push(`People's cards take no markers: a person's card has no number or mark, so markers="${attributes.markers}" would be dropped. Leave it out.`);
  if (attributes.picture !== undefined) reasons.push(`People's cards show each picture as a portrait above the name, so picture="${attributes.picture}" would be dropped. Leave it out.`);
  if (attributes.symbol !== undefined) reasons.push(`People's cards show each picture as a portrait, not as a symbol, so symbol="${attributes.symbol}" would be dropped. Leave it out.`);
  for (const item of items) {
    if (linksIn(item.heading.children).length) reasons.push(`A person's name is not a link, and the card ${quoted(textOf(item.heading.children))} has one, which would stand in its heading and not lead from the card. Write the link as a paragraph of its own under the name: an email address or a phone number is drawn as a contact.`);
  }
  return reasons;
}

/**
 * The reasons a site cannot publish one of this package's directives as it is written, in the editor's words.
 * @param {string} name The directive's name.
 * @param {Record<string, unknown>} attributes Its attributes, as written.
 * @param {object[]} blocks Its blocks, as the core's body model holds them; none for a leaf.
 * @returns {string[]}
 */
export function componentProblems(name, attributes = {}, blocks = []) {
  const own = Array.isArray(blocks) ? blocks : [];
  switch (name) {
    case 'hero': return hero(own);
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
