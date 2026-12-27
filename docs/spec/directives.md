# The directives

Records the HTML contract between the directive list Konzilo defines and this design system: for every directive and variant, the HTML a site writes, the `kz-` classes and attributes it carries, what the design reads from the content, and the runtimes that give it behaviour.

> **Since 2026-12-27, Konzilo draws this.** Its HTML, its stylesheet and its scripts are in Konzilo's core, `@konzilo/core`, and the core's `docs/site-design.md` says which classes, attributes and properties they have; where a name or a rule here differs, the core is right. This file is kept as the record of what was decided and why, and of what the design tool lets a person choose. What it says of files under `src/`, of Astro components, of `konzilo.css` and of `fromDesign` was true before the move ([konzilo.md](konzilo.md)).

## Roles

***Decided* by the owner, 2026-11-10:**

- **The directive list Konzilo defines** decides which parts exist and the structure and meaning of their HTML. Its examples' colours, type steps and picture shapes are illustrative only.
- **This design system decides every look:** colour, type, space, columns and states. Everything here works for any design the tool can make, light or dark, in any colours and any typefaces.
- **The site writes only HTML**, with this package's classes (`kz-*`), text types (`data-konzilo-type`) and Surfaces (`data-konzilo-surface`). This file names the class of every part. A site's own classes are its own CSS and no part of this contract.
- **Behaviour belongs to this design system:** tab switching, choosing an answer, one-open accordions, marking the section being read in the following menu, and a head that stays as the page scrolls. It is HTML and CSS, with no script wherever that is possible (principles.md, owner, 2026-11-10): tabs, a choice and an accordion are native `<details>`, and a head or an Aside Block stays by `position: sticky`. The following menu is marked by the browser's CSS scroll markers, and where a browser lacks them by a polyfill its component loads (the owner, 2026-11-23; `toc`).
- **The owner's decisions on look**, made with the directive list, bind this design system and override earlier specs where they clash (Superseded, below).

***Drawn by this package*** (the Konzilo core's ADR 0068, settled by the owner, 2026-11-10; built 2026-11-12): on a Konzilo site this package draws the HTML below itself, by components a site registers (The components, below), and the site writes it by hand only where it renders a directive without them, as a site outside Konzilo does.

***The assistant's choices, 2026-11-10:*** the following menu "In this article" marks the section being read, and fact boxes (`aside`) stand in the reading column, not in the Aside.

***Dropped* by the owner's principle (principles.md, HTML and CSS, not JavaScript), 2026-11-10:** marking the section being read was the assistant's choice and needed a script, so no script marks it now. Where a browser has CSS scroll markers it marks the section itself, as a progressive enhancement that costs nothing elsewhere (`toc`, below). *(Changed twice: the owner removed the scroll markers on 2026-11-11, since only Chromium had them, and on 2026-11-23 brought the mark back in every engine, by the scroll markers and, where a browser lacks them, a polyfill that marks the same link; `toc`, Behaviour.)* Visitor Filters, for `filtered`, runs no script either (the assistant's choice, 2026-11-10).

## How the design reads content

***The assistant's choice, 2026-11-10***, of three options: (a) the CSS infers every layout from semantic HTML with `:has()`; (b) the package exports a pure function that a site calls at build to get a `data-konzilo-layout` value; (c) a mix. **The choice is (c), in three channels:**

1. **Markup.** The site writes what the content is: the elements, the classes of the parts, and a grouping by position, such as a section's head or a tab's text, by the rules in this file. `sectionParts` and `panelParts` implement those rules, so no site writes them again.
2. **Facts.** What lies in text, which no selector can see, a pure function of `@kntnt/konzilo-design/directives` states at build, and the site writes it as a `data-konzilo-*` fact about the content: a deck longer than a line, headings that are all questions, a link whose text is a telephone number, a link to a known service, the numbering of a list's level. A fact never names a layout.
3. **Readings.** Everything else the stylesheet reads from the markup with `:has()`, sibling and child-count selectors: a section's layout, a series' columns, a card that is a link as a whole, a card with an action among cards without, a lone main action after a series.

**Why.** The HTML stays a description of the content, the same for every design. The decisions stay in this package's CSS, so a design or a later version changes a layout without the site changing a line or knowing a rule. A page written by hand, in the gallery, the tool or a site outside Konzilo, gets the same layout from the same HTML. Only text needs a function, and the function states a fact, so a design stays free to do something else with a long deck. Option (b) was rejected because a `data-konzilo-layout` value writes the design's decision into the HTML, which every page must then be rebuilt to change and every hand-written page must compute; (a) alone cannot see a deck's length or a heading's question mark.

**A Surface is an exception.** A Surface is an attribute (names.md, decision 3), and a stylesheet cannot put one on an element. Where the design puts a part on a plate of its own, the site writes the Surface that `surfaceOf` returns, so that choice too stays in this package. Where the site does not know the ground the part stands on, as when the core draws a nested part or a post list's teasers into a band, it gives `surfaceOf` none and writes what it returns: the stylesheet then finds the ground, and a part that stands on a ground of its own kind takes the Surface `surfaceOf` gives on that ground, the third column of the table below, at any depth (since 2026-11-12; plates.md, A plate finds its ground).

**An explicitly paired body** (issue #22, 2026-11-13) is another exception: `body="columns"` on a section pairs a list of teasers with a quotation, and the section writes `data-konzilo-body="columns"`. The editor states that the two belong together; the design chooses their widths and when they stack. An ordinary body still follows the readings below.

**An editor's centring** (issue #32, the owner, 2026-11-25) is the last: `align="center"` on a section writes `data-konzilo-align="center"`, and the design centres it. What a section holds no longer centres it (`section`, A centred section).

### The module

`@kntnt/konzilo-design/directives`, in `src/directives/`. Plain JavaScript with no dependency and nothing of Astro's or the browser's, so a site's build can call it on whatever tree its reader gives it.

| Export | What it gives |
|---|---|
| `sectionParts(blocks)` | A section's grouping and its deck fact. `blocks` is the section's blocks in order, each `{ kind, text }`, `kind` one of `picture` (an image standing alone), `eyebrow`, `heading` (an `h2`), `paragraph` (a plain paragraph), `actions`, `form`, `choice` and `other`; `text` is needed only for a paragraph. It returns `{ media, head, deck, body, deckLong }`: arrays of indexes for the three groups, the deck's index or `null`, and whether the deck is long (Section, below). |
| `DECK_LINE` | 70: about the characters a line of a deck holds beside a heading. A deck is long when its text, its white space collapsed, is longer. |
| `panelParts(blocks)` | A tab's grouping. `blocks` is the panel's blocks in order, each `{ component }`, true for what a directive made. It returns `{ text, parts }`, arrays of indexes, where the panel is a run of text followed by a run of components, both not empty; otherwise `null`, and the panel's blocks stand in order (Tabs, below). |
| `markerAttributes(markers, level, ordered)` | The attributes of one level of a list: `markers` is the directive's value, `level` counts from 1, `ordered` is true for an `<ol>`. It returns an object, empty where the level has no marker (List, below). |
| `contactOf(href, text)` | `'phone'`, `'email'` or `null`: a `tel:` link whose text is a telephone number, or a `mailto:` link whose text is an address. |
| `oneColor(src, attributes)` | The attributes of a one-colour picture round an `<img>`, a card's symbol (`symbol="item"` and `symbol="heading"`) or a logo (a hero's logo and `type="logos"`): `attributes` with `kz-one-color` added to its `class` and `--kz-one-color-shape: url("…")` to its `style`, or unchanged where `src` is missing or relative to the page. From `src/components/one-color.js`. |
| `narrowestVersion(src, srcset, least = 0)` | The narrowest version a `srcset` of widths names that is at least `least` px wide, or its widest where none is, or `src` where it names none. A card's symbol takes the narrowest of all; a logo the narrowest that covers the widest it is drawn at, at density 2. From `src/components/one-color.js`. |
| `serviceOf(href)` | `{ service, icon }` or `null`: a link to a service the design knows, by its host. `SERVICES` holds them. |
| `allQuestions(texts)` | True where there is at least one text and every one, trimmed, ends in a question mark. |
| `surfaceOf(part, ground)` | The Surface kind for a part the design puts on a plate, or `null`. `ground` is the Surface kind of the band around it, left out or `undefined` for the page or where it is not known, and the part then finds its ground by CSS. |
| `iconHtml(name, className)` | An Icon's markup as a string, exactly as `Icon.astro` writes it: `<svg class="kz-icon …" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">…</svg>`. |

`surfaceOf` today:

| `part` | Surface | On a ground of the same kind | On a coloured band |
|---|---|---|---|
| `link-card` | `raised` | `page` | `page` |
| `action-card` | `tint` | `raised` | `tint` |
| `behind-card` | `picture-dark` | `picture-dark` | `picture-dark` |
| `fact-box` | `tint` | `raised` | `tint` |
| `choice-answer` | `raised` | `page` | `page` |
| `choice-panel` | `raised` | `page` | `page` |

A coloured band is the tint, the brand band or the accent band of any brand colour: `tint`, `brand` and `accent` and their `-secondary` and `-tertiary` kinds. A part on the raised grey takes the page's plate there, since the grey is as light as a tint and duller than a dark band's white (***decided* by the owner, 2026-12-07**, issue #66; plates.md, A plate finds its ground). On `page`, `inverse`, a picture and a status Surface every part keeps its own.

`SERVICES` today: `linkedin` (linkedin.com), `facebook` (facebook.com), `instagram` (instagram.com), `youtube` (youtube.com, youtu.be) and `x` (x.com, twitter.com), each matching its host and the host's subdomains. Their icons are `linkedin`, `facebook`, `instagram`, `youtube` and `brand-x` in `src/components/icons.js`, `instagram` and `brand-x` from Tabler, whose licence is beside the icons.

### Rules for every directive

- **Items.** A form's items begin at its headings, as the directive list defines: every heading at the level of the first begins an item, and what follows, up to the next, belongs to it. What stands before the first heading is the intro. The site splits them.
- **What stands where a label is written** (***decided* by the owner, 2026-12-15**, issue #78). Tabs, cards that lead on and a list of logos take their label from their intro, and draw the intro as it is written. Where its first block is a line of text, that block is the label: drawn in the label's look, with its marks, and naming the component. A line of text is a paragraph, an eyebrow or small print, as a table of contents has it. Every other block of the intro is drawn as what it is, in the order written, in an element of the component's own, `.kz-tabs-intro`, `.kz-cards-intro` or `.kz-logos-intro`, after the label and before the row of tabs, the cards or the logos: a second paragraph as a paragraph, a list as a list, a quotation as a quotation, and a block the core draws, a component, a post list, a form or a picture standing alone, through its slot, as an item's block (Items take blocks through slots, below). Where the first block is no line of text, the component has no label and no name taken from one, as with no intro, and every block of the intro is drawn so. Cards that lead on, whose element is a navigation landmark, are then named by a word of the site's (`type="navigation"`, What names the landmark). An intro of one line of text has no such element, and is drawn as before. The check has no reason for any of it, since all of it is drawn as written. A table of contents keeps its label to one line and refuses the rest (`toc`), since it is a narrow menu beside the text with room for one line, and a choice draws its whole intro as its question.

  What a form's items leave an intro decides what can stand there. Tabs and cards begin an item at each heading, so their intro holds none, and an eyebrow right before a card's first heading is that card's own (`cards`). A styled list draws the first Markdown list it holds, so a list written before the logos is the list drawn, and no intro of a list of logos holds one; it may hold a heading, which keeps its level and its id. An eyebrow first there is the label, as any line of text first is, also where a heading follows it: it names the list, as it did before issue #78, and the heading is drawn as a heading under it, not in a heading group with it (2026-12-15, after the review of the issue, which has an eyebrow first as the label; the first build kept such an eyebrow as the heading's own, and left the list with no name). An eyebrow further down the intro, right before a heading, is the heading's own, in a heading group, as in every part, so of two eyebrows before a heading the first is the label and the second the heading's.

  *(CSS)* The blocks stand as in body text, one after another, running text at the reading measure, Narrow's width, as in a section's body. They stand as far under the label as the row did. The row of tabs stands 1.5em under them, as tabs stand under a paragraph before them; the cards a column gap under them, as a series stands under its intro; and the logos the band's own gap, the component gap. Over logos every block stands in the middle. A heading, a heading group and an eyebrow on a line of its own are centred, as the label is, and any other block reads from its start edge, a paragraph, a quotation, a table or code, since only short lines of display text are centred: a paragraph is running text, which may run to many lines, and centred lines of running text have no edge for the eye to return to (the assistant's choices, 2026-12-15, which the owner may veto; the first build centred a paragraph too, which the review of the issue held to this same convention).
- **Pictures** in a hero, a section's media, a card and a logo band are bare `<img>` elements with their `alt`, a card's symbol and a logo each in the span of a one-colour picture round it (`symbol="item"`, `hero` and `type="logos"`). Where the reader wraps one in a `<figure>`, the site writes the image alone, with one exception: a section's photo, its first picture, keeps the caption the editor gave it, under the picture (`section`). A hero's pictures, a section's badges, a card's picture and a logo drop a caption without a warning, since there is no room for one beside them and a warning would fire nearly every time an image from the library, which brings its caption with it, is used there (***decided* by the owner, 2026-11-25**, issue #35, replacing "a caption has no place there").
- **Headings keep their level** as written, except under a tab or an answer, whose own heading is drawn as a button: the headings under it go up one level, never above `h2`, so the page's headings keep their order.
- **Ids** are unique on the page. The site makes them, and the form `<directive>-<n>` used below is only an example. An anchor made from a heading is the id the reader gave the heading, or one made from its text the same way.
- **Body text.** `.kz-body-text` stands on a section's body, an accordion's content, as Accordion writes it, and an article's flow. Everything inside it, tabs, answers and cards included, takes Body Text's typography, and a part with a class of its own takes the part's look.
- **`data-konzilo-type`** is given below for every part that is a single text element. The values are this file's, and this file may change them.
- **No inline style and no `<style>`.** A site's content security policy may refuse them, and every reading here is in the stylesheet. *(Changed 2026-11-26, issue #40: a picture behind a hero was the one exception, the band's `--kz-picture-image` in its `style`, a CSS background that loaded the picture's widest version at every window, and the address it took was refused where relative, since a browser reads one in a style from the stylesheet's folder.)* A picture behind a band's text is an `<img class="kz-band-picture">` after the band's content (`hero`, below), its address written in `src` as given, as every other picture's is, so nothing refuses a relative one: in an `<img>` a browser reads it from the page. *(Changed 2026-11-30, issue #3:)* the one exception is a one-colour picture, a card's symbol and, since issue #9, a logo, whose `style` holds only `--kz-one-color-shape`, the address of its mask, since only the page knows its picture and no CSS can make an address of an attribute (`symbol="item"` and `symbol="heading"`). The Konzilo core's policy admits it by its hash, as it admits every distinct `style` it finds in a release. Where a site's policy refuses it all the same, the picture is drawn as its file, and an address relative to the page is never written there, since a browser would read it from the stylesheet's folder: such a picture too is drawn as its file.
- **No image in a stylesheet.** A site may turn the core's `data:` images off (`security.dataImages`, the core's ADR 0051), so a mark the design draws is either drawn with borders and gradients, as `konzilo.css` draws a select's arrow, or written as an Icon with `iconHtml`. *(Corrected 2026-11-12: this said the core's policy refuses an image at a `data:` address; it allows one unless the site says otherwise.)*
- **The page's own Surface writes nothing.** `surface="page"`, the default of a section, writes no `data-konzilo-surface`, so the page's fill shows and adjoining bands join as page.md says.

### Superseded

- **Card Grid's columns** (components.md, How a component is built, Links and layout): in a card series from the directives, the number of cards sets the columns, three or four, whichever leaves the last row fuller, and two cards stand in two (owner, 2026-11-10, via the directive list). Card Grid's `columns` holds for other uses, and on a window too narrow for four a directive series makes the same choice between three and two, then two and one (owner's rule, applied by the assistant, 2026-11-10); Card Grid's own `data-konzilo-columns="4"` still falls straight to two for other uses.
- **Accordion's FAQ** (components.md, Owner's component review): an accordion whose headings are all questions is drawn as questions and answers, a look of its own read from `data-konzilo-questions` (owner, 2026-11-10, via the directive list). `faq` on the Astro component still adds only structured data, its questions handed to the page's one `FAQPage` (`accordion`, *The standalone Accordion's questions*).
- **Table of Contents' "no scroll-spy is added"** (components.md, Navigation): the following menu marked the section being read by a script (the assistant's choice, 2026-11-10, above), dropped the same day by the owner's principle. It stood again: no script was added, and only a browser's own scroll markers marked the section (`toc`), until they went too on 2026-11-11. ***Superseded* by the owner, 2026-11-23 (the remaining question settled 2026-11-25):** a following menu marks the section being read in every engine, by the browser's scroll markers and, where a browser lacks them, by a polyfill that marks the same link, loaded only there (`toc`, Behaviour), so "no scroll-spy is added" no longer holds for a following menu. A Table of Contents without `data-konzilo-follow` stays as it was.

## The components

***Built* 2026-11-12** (the core's ADR 0060 and ADR 0068; the assistant's technical choices, recorded here): a Konzilo site draws the directives with this package's components, declares them with its declarations and checks them with its checks, and the core keeps its own plain rendering for a site without them.

| What | Where | What it is |
|---|---|---|
| The components | `@kntnt/konzilo-design/directives/<Name>.astro`: `Hero`, `Section`, `Aside`, `List`, `Cards`, `Accordion`, `Tabs`, `Toc`, `Choice`, `Eyebrow`, `Small`, `Breadcrumbs` | One for each directive, registered by its name in `konzilo({ directives })` (`DESIGN_DIRECTIVES`, konzilo.md). Each takes its attributes, its tree and, in the live preview, its mark, and writes the HTML of this file. |
| The renderer | `src/directives/render/` | Plain JavaScript with no dependency, which the components call: a directive's tree to its HTML, and a writer of the core's tree as HTML. |
| The declarations | `@kntnt/konzilo-design/directives/components.json` | What a site description takes by `componentsFrom`: each directive's label, form, body and attributes, and the texts of the reasons its check gives, below. |
| The checks | `@kntnt/konzilo-design/directives/checks` | `componentProblems(name, attributes, blocks)`, which the core's intake runs for a site that names it by `componentChecks`: what each directive cannot draw as it is written, each reason by its name, below. Its texts are the declarations'. |
| The presentations | `@kntnt/konzilo-design/presentations/<Name>.astro`: `Cards`, `Featured`, `Filtered`, `Rows` | The post list's presentations `cards`, `featured`, `filtered` and `rows` (`::post-list`, below), registered by name in `konzilo({ presentations })` (`DESIGN_PRESENTATIONS`). |
| The page's context | `designPage(Astro, { design, title, breadcrumbs, … })` in `design-props` | What a component is not handed by the core, which a page's template gives once, before its body (konzilo.md, How a site takes its design). |

**What the core hands a component** (the core's `docs/site-design.md`): its attributes as props, typed, those not written at their defaults; its body as a tree, a hast root in `content`, the package's own directives within it as the core's plain renderings holding their bodies; its body again as its default slot, rendered by the core, the site's components within it drawn by their components, post lists by their presentations, forms by the site's form and pictures with their lightbox; each block at the top of its body as a slot of its own, `block-<index>` by the block's index in `content.children`, rendered as the default slot renders it, with no slot for white space, a comment or a leaf's label, and none at all where raw HTML in the body reads otherwise than its tree (the core's ADR 0068, since its 0.10.0); and in the live preview its block's mark, `data-konzilo-block`. Nothing else: no post, no title, no trail and no design, which the page's context holds.

**Drawn from the tree.** Every component lays out what it holds by its tree, and draws from the tree its items, their headings, their text and the pictures it draws itself, each with the Surface of the plate or band around it (`surfaceOf(part, ground)`), and every other block as the core wrote it, but for those it takes through their slots (Items take blocks through slots, below). What the core wrote stays:

- **Marks.** Every element drawn for a block of the tree keeps the block's `data-konzilo-block`, a figure's on its image, a section's photo with its caption too, and a list's on the list it becomes, its items' on its items. A level with no element of its own, such as a card, a tab's panel or a styled list around its Markdown list, is found by its first block, as the core's contract has it; a tab's and an answer's heading keep theirs on their `<summary>`. A component's own mark stands on each element at its top that holds none of its own, such as a series' grid beside its intro, so the core writes no wrapper (its ADR 0068).
- **Pictures.** An image keeps the core's `src`, `srcset`, `sizes`, `width`, `height`, `loading` and `decoding`; a hero's pictures load at once. A picture the package draws itself, a section's photo and badges, a figure in a section's body, a hero's picture and logo, a logo in a list of logos, and a card's picture and symbol, takes in place of the body's `sizes` the width the design draws it at, as wide as its proportions make it where the design crops it to cover a box, and an SVG, which has no versions, keeps the core's (issue #38; konzilo.md, Each picture's own sizes, A picture cropped to cover its box). A figure a part passes through, in an accordion's answer, a tab, a choice's panel, a fact box, a hero's text or a card's words, takes the room the part leaves it, whether the part draws it from its tree or takes it through its slot (konzilo.md, A part's room). A card's picture says the width an item of its series is drawn at in the place it stands in where the part around it knows it: a section writes on each series in its body, and in an accordion there, the `sizes` of the place its layout gives it, whether it draws its body from its tree or takes it from its slot, a post list's teasers too, and the page parts say it of the bodies they wrap; where no part says, it keeps the widest of every place (issue #44; konzilo.md, The place it stands in). A post list's presentation is told its place before it draws, as its slot is rendered, and makes its teasers' pictures there (Items take blocks through slots, Each slot with its place, below). A picture the package draws itself has no lightbox, which the core adds only to what it draws; a picture standing alone in an item, which a part takes through its slot, has its own.
- **Ids.** A heading keeps the id the core gave it, which is unique in the body. A section's or a fact box's own `anchor` wins over its heading's id of the same name, which is left out. An id the design writes, such as a tabs' `name` and label, is `<directive>-<n>`, counted on the page.

**Items take blocks through slots** (***built* 2026-11-30**, issue #16, under the owner's triage of 2026-11-29; how the renderer is handed a slot's HTML, and how a heading is raised in it, are the assistant's choices). The tree holds a post list, a form and a site's own component only as the core's empty plain renderings, and a picture without its lightbox. So a component takes each block at the top of its body that is one of these through the block's slot, as the core draws it on any page: a component, a site's own or this package's but a text role (an eyebrow, which an item reads with its heading, small print and the trail stay drawn from the tree), a post list, a form and a picture standing alone. It puts what the slot holds where the block belongs in its item; every other block it draws from the tree as before. A picture the package draws itself, a card's picture and symbol, a section's photo and badges, a hero's picture and logo and a logo in a list of logos, it draws from the tree and never asks the slot for, so it has no lightbox.

- **At any depth.** A component of this package's in an item is drawn through its slot by its own component, which the core gives slots of its own, so a form in a fact box in an accordion's answer is drawn by the site's form.
- **How a component asks.** Astro renders a slot only when a component asks for it, and a block rendered is one more on the page, its dialogs and ids counted, so a component asks only for the slots it draws: `blockSlots(name, attributes, content, ctx, { place })` names them, `{ name, place }` each, by drawing a copy of the tree with no id counted, and the component renders those the core gives, one after another, and hands them to `renderDirective(…, { slots, place })` by name (`renderedSlots(Astro, asked)` in `context.js`). A block whose slot the core does not give, as where raw HTML in the body reads otherwise than its tree, is drawn from the tree, a post list, a form or a site's own component as its plain rendering, with a warning.
- **What the design adds, it adds to the slot's HTML.** What comes out of a slot keeps the core's marks and the lightbox's dialog. Under a tab or an answer every heading from `h3` to `h6` in it is raised a level, as the tree's are, its attributes kept (`raisedHtml()`). In a part drawn within others, a figure or a paragraph of one picture in it, at its top or where a part of this package's places blocks inside it, and a card's picture in a series of `:::cards`, take the `sizes` of the room the parts around them leave, those the part stands in and those the HTML holds around the picture, read from their classes, as from the tree (`withRoom()`; konzilo.md, A part's room); a post list's teasers, its grid of cards among them, keep the `sizes` their presentation made for the place the slot told it.
- **Each slot with its place** (***built* 2026-11-30**, issue #47, on the core's prop `place`, konzilo/konzilo#118). A component renders each block's slot with the place the block stands in as its argument, `Astro.slots.render(name, [place])`, which the core hands each post list's presentation and component that slot renders at its top as the prop `place`; a block whose place the part does not know is rendered with none, as before, and the HTML is the same either way. A section says its body's row by its rules, `head` to an accordion alone beside its head; an accordion told its row says its answer's, `{ accordion, questions }`; and a block deeper than a place known is told the parts it stands within, `{ within }`, those the part was told first (`blockPlace()` in `render.js`; konzilo.md, The place it stands in, Told as a slot is rendered). A component of this package's leaves the `place` it is told out of its attributes and hands it on as it asks for its own slots. A site's own component in an item, or in a section's body, is told its place too, and leaves it out of the props it passes on to its root, as the core's `docs/site-design.md` asks.
- **Marks.** A block through its slot keeps its own `data-konzilo-block`, which the core wrote or a component placed on its root, and no element carries two.
- **Surfaces.** A part drawn through its slot does not know the plate around it, since its component is rendered apart, so it takes `surfaceOf(part)` as on the page, and the stylesheet finds its ground: a card that is a link in a choice's raised panel is written `raised` and drawn `page` (plates.md, A plate finds its ground).

**What a component draws in a section's body finds its ground by CSS.** A part the core draws in a section's slots is drawn without knowing the band around it, since Astro renders a page's components in parallel and nothing passes from one to another, so it takes `surfaceOf(part)` as on the page, and the stylesheet finds the band's Surface for it (plates.md, A plate finds its ground).

**A section takes its body through its blocks' slots** (the report's decision D1, settled by the orchestrator, 2026-11-12; ***changed* 2026-11-30**, issue #16): it draws its media and its head from the tree, and each block of its body after them is what that block's slot holds, as the core drew it there, so a post list, a form, a site's own component and a picture with its lightbox stand in a section's body as on any page. It no longer reads its default slot, and so no longer finds where its body begins by the marks of the live preview or by counting the elements the core drew for its media and head. Where the core gives it no slots, it draws its body from the tree. In the body, eyebrows right before a heading join it in a heading group, as `::eyebrow` says.

**A page's context.** A component reads it from `Astro.locals`, where `designPage()` keeps it; a component on a page whose template did not call it stops the build, naming the call. It holds the design file, the post's title, which a hero shows as the page's H1, the trail's levels as the core's `breadcrumbs(entry, Astro.url)` gives them, the site's search page and its types for a filtered list, the site's own words over the package's British English, and the page's count of ids. Astro renders sibling components in parallel, so nothing passes from one component to another but that count.

### The declarations

`components.json` is their source, and a test holds this table to it. Each label, a directive's and an attribute's, is given in British English and in Swedish, the Swedish in italics below, and an editor sees the one of the interface language. A site takes them whole and gives them labels of its own by language under `componentLabels`. Each attribute that takes listed values or a pattern refuses another value in an editor's words, in British English. Under `reasons` a directive gives the texts of the reasons its check gives (The checks, below). A type's `elements` names a directive by its element.

| Directive | Element | Form | Label | Attributes |
|---|---|---|---|---|
| `hero` | `hero` | container, blocks | Opening, *Inledning* | `surface`: `page`, `raised`, `inverse`, `tint`, `brand` or `accent`, or a further colour's `tint-secondary`, `brand-secondary`, `accent-secondary`, `tint-tertiary`, `brand-tertiary` or `accent-tertiary`, no default, the design's own where it is left out; `height`: `third`, `half`, `two-thirds` or `full`, no default, the design's own where it is left out; `logoColors`: `one` or `own`, no default, the design's `logos.colors` where it is left out |
| `section` | `section` | container, blocks | Section, *Sektion* | `surface`: `page`, `raised`, `inverse`, `tint`, `brand` or `accent`, or a further colour's `tint-secondary`, `brand-secondary`, `accent-secondary`, `tint-tertiary`, `brand-tertiary` or `accent-tertiary`, default `page`; `anchor`: the section's id, of lowercase letters `a` to `z`, digits, hyphens and underscores; `body`: `columns`, no default, a stacked body where it is left out; `align`: `start` or `center`, default `start`; `type`: `cta`, no default, an ordinary section where it is left out |
| `aside` | `aside` | container, blocks | Fact box, *Faktaruta* | `anchor`: the fact box's id, as a section's |
| `list` | `list-directive` | container, blocks | Styled list, *Formaterad lista* | `type`: `description`, `values`, `logos`, `actions` or `figures`, no default, a list with the design's bullets or markers where it is left out; `markers`: a value for each level, apart by `/` (List, below); `colors`: `one` or `own`, with `type="logos"` alone, no default, the design's `logos.colors` where it is left out |
| `cards` | `cards` | container, blocks | Cards, *Kort* | `type`: `navigation` or `people`, no default; `markers`: one value, a sign, a numbering or `heading`; `picture`: `behind`, no default; `symbol`: `item` or `heading`, no default |
| `accordion` | `accordion` | container, blocks | Accordion, *Dragspel* | `first`: `open` or `closed`, default `closed`; `expand`: `one` or `many`, default `many` |
| `tabs` | `tabs` | container, blocks | Tabs, *Flikar* | none |
| `toc` | `toc` | container, blocks | Table of contents, *Innehållsförteckning* | none |
| `choice` | `choice` | container, blocks | Choice, *Val* | none |
| `eyebrow` | `eyebrow` | leaf, text | Eyebrow, *Dårrad* | none |
| `small` | `small` | leaf, text | Small print, *Finstilt* | none |
| `breadcrumbs` | `breadcrumbs` | leaf, none | Breadcrumbs, *Brödsmulor* | none |

**Each is a directive of its own** (the assistant's choice, 2026-11-12): the list and its five forms, cards, accordion, tabs, a table of contents and a choice, as this file and the gallery have always named them, not `:::list{form="…"}`, which the core's ADR 0068, "the list … and its five forms", could also be read as. Only the list takes the element of another name, since the core's Markdown list is `list`.

**The Markdown an editor writes** is given under each directive below. What holds for all: a container's fence is one colon longer than the longest inside it; an item of a form begins at its heading, `###` in a section with a heading and `##` in one without; a picture is a paragraph of its own, since pictures on adjacent lines are a gallery.

### The checks

`componentProblems()` gives a reason for what a directive cannot draw as it is written, and the core's intake refuses the post for each. It reads the core's body model (the core's `src/format/body.js`), and passes a component of a site's own.

**What is refused** (the owner, 2026-12-13: a site refuses only what it cannot present as written, or could present only by dropping or redrawing a part of it, and never a matter of taste or of semantics, since the writer is not to be schooled). A reason stays only where what is written would otherwise be dropped or drawn wrong, and its text says which:

- **a setting the directive has no use for**, which would be dropped, such as a section's alignment where its parts stand side by side, or markers on cards that lead on;
- **a block, or a part of one, that would be left out or drawn elsewhere than written**, such as the words beside an action's link, or a block after a call to action's actions.

Seven reasons stay that the rule, read to the letter, does not cover, and are the owner's to keep or to strike (Reasons that stay against the letter of the rule, below).

What is merely unusual is drawn as written and has no reason: a heading, a gallery or a third picture in an opening; a call to action with no heading, no actions, or more among its words than an eyebrow, a heading and a paragraph; a choice of one answer; two main actions; an item of a styled list that lacks what its type draws it from, a link, a picture, a value, a description or a figure's value in bold; a mark round an action's link, such as emphasis; a step with a picture; a card with no picture where the cards show theirs as symbols; a person's name that is a link; words beside the link in the heading of a card that leads on; and an eyebrow or small print as a table of contents' label. Each of these was refused until 2026-12-14, when every reason was held to the rule, and the component drew each as written already, but the label, whose marks it now draws as a paragraph's.

**A reason is given by name** (the core's ADR 0060, from Konzilo 0.39.0; its `content-format.md`, *What a component's check gives*), never as a sentence:

```js
{ name: 'navigation-markers', attribute: 'markers', acts: [{ act: 'unset', attribute: 'markers' }, { act: 'unset', attribute: 'type' }] }
{ name: 'navigation-no-link', block: '2' }
{ name: 'no-headings', acts: [{ act: 'add', block: 'heading', at: 'start' }] }
```

- **`name`**, by which the directive declares the reason's texts in `components.json`, under `reasons`. A name follows CSS's spelling, as every identifier does (names.md): `centered-picture`, `colors-without-logos`.
- **`attribute`**, the setting it is about, where it is about one, so that the editor tells it at that setting's label and the refusal says where the setting is written.
- **`block`**, the block within the directive it is about, where it is about one, by its place among the blocks the check is handed, from 1: `2` is the second block, and `1.3` the third item of a list that is the first block. The core gives each place as the body's own path, so the refusal stands on that block, such as the heading of the one card that leads nowhere.
- **`acts`**, what would put it right, where there is one plain way to: of the core's five acts, a setting taken out, `unset`, or set, `set`, a block added, `add`, and the links taken out of a text, `unmark`. An editor does each with a button. A reason whose way out is to move or to rewrite a block has none.

**An act never trades its reason for another.** The check tries each act on what it was handed, as the core's structure field would do it, and leaves out one that would bring a reason the directive did not have. So the acts in the table below are those a reason may carry, and a directive is offered each only where it puts the page right: a call to action that is centred is offered to take out its type only where the section this leaves can be centred; cards that lead on with a numbering and a picture behind are offered to take out the markers and not the type, which would leave steps with a picture behind; cards that lead on with no heading are offered no heading to add, since the heading the field adds holds no link; a list with colours for logos is offered the type `logos` only where its items would then be logos and no more; and a section in columns that is centred too is offered to take out the alignment first, where taking out the columns would leave a layout that cannot be centred either. A call to action in columns is never offered to take out its type, since the section this leaves is in columns still, which draw but one pair of blocks.

The core asks for each directive's reasons by itself, those of a directive within another too, and an act is done to the one body both are written in. So an act is tried on the directives the directive holds as well, at any depth, and left out where one of them would get a reason it did not have: cards that lead on within a card that leads on keep `navigation-further-link` on the inner card's heading with no act, since the inner card leads on by that link, and with it taken out the inner cards would be refused with `navigation-no-link` (2026-12-15, after the review of issue #79). The check is handed a directive and what it holds, never what holds it, so an act is not tried on a directive around it; none brings a directive around it a reason, since a section reads of a styled list within it only whether its type is `actions`, which no act sets or takes out, and the links an act takes out are those a card around them is refused for.

**All a directive's reasons are given at once.** A form with no heading is told its other reasons beside that one, a setting that would be dropped and what a table of contents holds before its first heading, so that putting one right shows no other that was there from the start.

No reason takes a value, so no text holds a `{key}`: the block a reason stands on says which card or item it is about.

**Its texts** are three, in British English and Swedish: `short`, a short name, a noun phrase of a few words in sentence case with no article before it and no full stop, one of its own among its directive's; `what`, what is wrong, which says what would be dropped or drawn wrong; and `how`, what to do, which names each act the reason carries. They say what an editor does in the form, never what is written in Markdown: a setting by its label, in the language's quotation marks, as the core's own texts quote a setting's name, *the setting ‘Alignment’* and *inställningen ”Justering”*, so that the one sentence the command line and the build log print says which setting; a value as the form shows it, quoted the same way; and never `align="center"`. The core fills a `{key}` in a text only with a value the reason gives, a text or a number that is the same in every language, so each label is written out in the texts, and a test holds every one to the label `components.json` declares, in both languages. The words are the core's own for what both name: in Swedish *inställning*, *punkt*, *stycke* and *rubrik*, and in English *quote* and, for the block its structure field calls Image, *image*, where a setting keeps its label *Picture*. The Swedish says *ritas* for drawn, *ignoreras* for a setting that would be dropped, *utelämnas* for content that would be left out and *placerar* for where a layout puts a part. A site gives texts of its own over them under `componentLabels`, as it gives labels.

| Directive | Reason | About | What would happen | Acts |
|---|---|---|---|---|
| `section` | `columns-blocks` | `body` | With its body in columns, a body that is anything but one post list with `presentation="cards"` and one plain quotation, in either order, after its head: each root of any other block would take a column of its own, and with fewer than the two there is nothing to set side by side | `unset` `body` |
| `section` | `centered-picture`, `centered-form`, `centered-accordion`, `centered-paragraphs` | `align` | With `align="center"`, a layout that sets parts side by side, a picture first, a heading with a form right after it, or a head with an accordion alone or with paragraphs alone: the alignment would be dropped | `unset` `align` |
| `section` | `centered-columns` | `align` | With `align="center"` and its body in columns: the alignment would be dropped | `unset` `align`, `unset` `body` |
| `section` with `type="cta"` | `cta-columns` | `body` | The setting would be dropped, since the band sets its actions beside its words | `unset` `body` |
| `section` with `type="cta"` | `cta-centered` | `align` | The setting would be dropped, since the band sets its actions beside its words | `unset` `align`, `unset` `type` |
| `section` with `type="cta"` | `cta-after-actions` | a block | A block after a list of actions that is no list of actions: it would be drawn among the words, before the actions | none |
| `list` | `colors-without-logos` | `colors` | With any type but `logos`, or none: the setting would be dropped | `unset` `colors`; with no type, `set` `type` to `logos` too |
| `list` | `no-list` | the directive | No Markdown list: its blocks would stand as plain text, and its type and markers, where it has them, be dropped | `add` a `list` at the end |
| `list` | `further-list` | a list | Each Markdown list after the first: it would be drawn as a plain list | none |
| `list` with `type="actions"` | `action-more-than-link` | an item | An item that holds a link and more, words beside it, a further link, a picture in the link or a list under the item: all but the link's words would be left out | none |
| `list` with `type="logos"` | `logo-more-than-picture` | an item | An item that holds a picture and more, words, a further picture or a list under it: all but the picture, and the link round it, would be left out | none |
| `list` with `type="figures"` | `note-list` | a note | A list under a note: it would be left out | none |
| `cards`, `accordion`, `tabs`, `toc`, `choice` | `no-headings` | the directive | No heading to begin an item at: no item would be drawn, and what it holds would stand as plain blocks, be drawn as a label or be left out | `add` a `heading`, at the start of `cards` and `accordion`, at the end of `tabs`, `toc` and `choice` |
| `toc` | `label-not-paragraph` | a block | A first block before the first heading that is no paragraph, eyebrow or small print: only its words would be drawn, as the label | none |
| `toc` | `before-first-heading` | a block | Each further block before the first heading: it would be left out | none |
| `cards` with `type="navigation"` | `navigation-markers` | `markers` | The markers would be dropped | `unset` `markers`, `unset` `type` |
| `cards` with `type="navigation"` | `navigation-no-link` | a heading | A heading with no link: its card would be drawn as a link card, with its arrow, and lead nowhere | none |
| `cards` with `type="navigation"` | `navigation-heading-links` | a heading | A heading with more than one link: the others would lie under the card's own, where a click cannot reach them | none |
| `cards` with `type="navigation"` | `navigation-further-link` | the place that holds the link | A link anywhere in a card but its heading, where the heading holds the card's, a footnote's mark and an embed among them: the card would not be a link as a whole | `unmark` `a` there, where the core's field takes the links out of the text (Where a further link stands) |
| `cards` with a numbering or `heading` in `markers` | `steps-picture`, `steps-symbol` | `picture`, `symbol` | The setting would be dropped, since steps have no picture behind their text and no symbol | `unset` the setting, `unset` `markers` |
| `cards` with `type="people"` | `people-markers`, `people-picture`, `people-symbol` | `markers`, `picture`, `symbol` | The setting would be dropped | `unset` the setting |

An opening has no reason.

**Where a heading is added.** In cards and an accordion the heading stands first, so that what the form holds becomes the first item's own, where it would otherwise stand as plain blocks before the items. In tabs, a table of contents and a choice it stands last, since what stands before the first heading there has a role of its own, the tabs' and the menu's label and the choice's question, and keeps it.

**Where a further link stands.** `navigation-further-link` stands on the place that holds the link, as deep as the core counts places, with the act that takes the links out wherever the core's structure field does that: a paragraph, a heading, an eyebrow and small print by itself; a list by each of its items that holds a link, with the items under it, which the field holds as that item's own text; and a component in the card by the blocks it holds. A paragraph of a quotation is such a place too, with no act, since the field holds a quotation as one text and takes no mark out of it, and so is a leaf of a site's own, whose body the package does not know.

What holds a link and has no place of its own stands on the block that holds it, once, however many links it holds, and with no act, so the editor takes the link out by hand: a table, for a link in any of its cells (the owner, 2026-12-15, who has no act built in the core for a cell, since the case is rare), in its caption or in the note under it; and a quotation, for a link in its source. Two things the core draws with a link that no editor wrote as one are places too, with no act: a text that holds a footnote's mark, which is drawn as a link to its note and is no mark the field takes out, so that taking the links out of such a text would leave the reason standing; and an embed, whose panel holds the link to its address beside its player. Each would lie under the card's own link as a link in a text would, and the card is drawn as no link as a whole for it.

Every such place is given the one reason, `navigation-further-link`, with its texts as they are (the owner, 2026-12-15, issue #79: a table is refused with the reason there already is, whatever else in such a card can hold a link is closed the same way, and the reason's words are the same on a table as on a text).

**For the owner to look at first** (the assistant's choices, 2026-12-15, which the owner may veto):

- **The reason's words on a footnote's mark and on an embed.** *There is a link here too* and *Take the links out of this text* name nothing the editor wrote there, since the mark and the embed's link are the core's to draw and an embed is no text, and a remedy that cannot be done as said: what there is to take out is the footnote or the embed. That is against the convention that an error names its cause and a correction that can be carried out (WCAG 2.2, 3.3.1 Error Identification and 3.3.3 Error Suggestion). The words are kept, since the triage settled the one reason with its texts as they are. A reason of its own for each such place, with words that fit, is what the convention asks; one name carries one set of texts, and the core fills a text only with a value that is the same in every language, so words of their own take a name of their own, as each layout a centred section is refused for has.
- **The same words on a table and on a quotation's source.** There the editor did write a link, so the cause is named; *this text* is a table or a quotation's source, and the links are taken out of its cells, its caption, its note or its source by hand.
- **That the caption, the note, the source, the mark and the embed are refused at all,** as issue #79 has it for whatever else in such a card can hold a link.

The check and the card agree for every kind of block the core's body model has. The check reads the editor's tree before anything is drawn, and the card what the core drew of it, for an `<a>`, so the two cannot share one statement of where a link is; `test/directive-checks.test.js` holds them to each other on each kind, and `test/konzilo-build.test.js` the core's own intake and build. The rest of the core's blocks hold no link: a picture and a gallery, whose captions take none, a block of code and a formula.

**Reasons that stay against the letter of the rule, for the owner.** The rule refuses what would be dropped or drawn wrong. Each of these refuses a directive that draws everything written, in the order written, and nothing wrongly, at least in some of the bodies it is given for:

| Reason | What is in fact drawn | Why it stays |
|---|---|---|
| `columns-blocks` | A body of fewer than the pair, such as a quotation alone, is drawn in one column; two paragraphs would be drawn in two columns well enough. Any block of several roots, such as cards under their intro, is spread over the columns a root to each. | Drawing any blocks in columns takes a columns container that groups each block's roots, a part of its own that is not built (A quotation beside its teasers, below), and no check can tell the bodies that happen to draw well from those that do not without knowing every block's roots. |
| `no-headings` on `cards` and `accordion` | The blocks as plain text, in the order written, and after them an empty series: no card and no item. Cards of the type `navigation` draw them as their intro instead, a line of text first as their label and every other block as written, over no card. | The directive draws nothing of itself, so what is published is not cards or an accordion but the words alone. |
| `no-headings` on `choice` | The blocks as the question, as written, and no answer. | A choice with nothing to choose. |
| `no-headings` on `tabs` | The blocks as the tabs' intro, a line of text first as the label and every other block as written. No tab. | Tabs with no tab to open. |
| `no-headings` on `toc` | The first block as the label, an empty menu, and nothing else: each further block is left out, which `before-first-heading` tells of that block. | With one block or none, nothing is left out, only no entry is listed. |
| `no-list` | The blocks as plain text. With a type or markers, those are dropped; with neither, nothing is. | The directive draws no list, so what is published is its words alone. |

The owner's rule also says that a directive written wrong is refused, which these may come under: a form with no item, and a styled list with no list, are not written as the directive is. They are listed here because it is his reading to make.

**Not seen by a card that leads on.** What the core draws in a block's slot may hold links that neither the tree nor the body model holds: a form, a post list, whose teasers are links, breadcrumbs, and what a component of a site's own draws beyond its body. The card is drawn as a link as a whole and the check gives no reason, so the two agree, and such a link lies under the card's own, where a click cannot reach it.

**The assistant's choices** (2026-12-14, which the owner may veto): where a heading is added, above; that an act is left out where it would bring another reason, by trying it, and that a call to action in columns is never offered to take out its type; that a block which holds a link in a card that leads on offers to take its links out, and nothing is offered where the way out is to move or to rewrite; that a link in an eyebrow keeps a card from being a link as a whole, as a link in any other block does (`type="navigation"`, below); that a mark round an action's link is no more than the link, and a picture in the link is more (`type="actions"`, below); that a reason about one layout has a name of its own, so that each has its own words; that no reason quotes the text of the block it stands on; and that the labels are given in Swedish too, since the texts name a setting by its label. Three of the Swedish labels take a word that is already someone's: *Platta* for a Surface is the glossary's, *Dårrad* for an eyebrow the core's own, and an accordion's first item is *Första delen*, since the texts call an accordion's item *del* and a list's *punkt*.

## The page parts

***Built* 2026-11-13** (the assistant's technical choices): what a site's templates place around a body, which the core does not draw and no directive gives, so that a template places parts of this package's and writes nothing of its own where a part exists. Each is an Astro component of `@kntnt/konzilo-design/page-parts/<Name>.astro`, which reads the page's context (The components) and takes what a template has in hand from the core.

| Part | What a template gives it | What it draws |
|---|---|---|
| `PageBody` | The body, as its slot: `<Body post page><Content /></Body>`, and anything after it | The body as bands (The body of a page): each hero and section as it is, a run of other blocks at the top in a section of its own, the title band first where the body opens with no hero (`title={false}` leaves it out), and the page's H1 under the hero where the design puts it there |
| `TitleBand` | `title`, the page's context's by default; `eyebrow`, `deck`, `surface`, and `trail={false}` to leave the trail out; what its slot holds, as the section's body | A page's title and trail, as a section's head of its own, and a body under it where the slot holds one, as the search page's search |
| `TermOpening` | `term`, the term's entry as the core's `termPages()` hands a term's page it, its image in `data.image`; `taxonomy`, read from its collection by default; `eyebrow`; `surface` | A term's opening: its image as a round portrait where it has one (A term's portrait, below), its taxonomy's word over its name, the page's H1, and its description as the deck |
| `ArticleOpening` | `entry`, the post's entry; `metaLine`, the core's `metaLine()` pieces; `authors`, the core's `authorsOf()`; `topics`, each `{ name, url }`; `eyebrow`, the category's name by default; `surface`; the slot `after` | An article's opening (An article, The opening), a small portrait before each author in the byline whose term has an image |
| `ArticleBody` | The body, as its slot; `label`; `menu={false}`; the slot `aside` | An article's body and its following menu (An article, The body and its following menu) |
| `ReadMore` | `posts`, as the core's `relatedPosts()` gives them; `heading`; `more`, `{ label, href }`; `surface` | "Read more" (An article, "Read more"), nothing without posts |
| `Section` | `surface`, `anchor`, `align` (`center` centres it, `start` by default), `eyebrow`, `heading`, `level` (2 by default), `headingId`, `deck` or the slot `deck`, `actions` (links, as `Actions` takes them), and its body as the default slot | A section a template writes itself, with the markup a `:::section` in a body gets (`section`, above) |
| `ValueList` | `items`, each `{ label, value }`, the value HTML the template has written safe; `label` | A value list, as `:::list{type="values"}` draws it, an address alone in a value breaking as there; nothing for no value |
| `Actions` | `links`, each `{ label, href, main }`, the first the main action unless one says `main`; `label` | Actions, as `:::list{type="actions"}` draws them, a known service's link as its icon; nothing for no link |
| `SmallPrint` | its words as the slot | Small print, as `::small` draws it |

**Drawn from what the core drew.** `PageBody` and `ArticleBody` take the body as the core's `Body` drew it, so a post list, a form and a picture with its lightbox stand in them as anywhere. Each reads the elements at the top of that HTML and writes them again only where the design adds to them: a class and a text type on the head of a section it makes, `kz-question` on an interview's question, and the `sizes` of a series' pictures by the place it puts the series in, a section of a page's loose blocks by its rules and an article's reading column at Narrow, an accordion there too (issue #44; konzilo.md, The place it stands in). `Section` and a `TitleBand`'s body are read as a section's, and `ReadMore` makes its teasers for a band. The live preview's marks stay on every block.

**A run of loose blocks** at the top of a body is read by the section's rules (`section`, above) from what the core drew: a figure of one image is a picture, whose lightbox's dialog it leaves out of the media, and the first keeps its caption as a section's photo does (2026-11-25); an eyebrow's label, an `h2`, a plain paragraph, actions, a form and a choice are what they are in the tree. So a run of a heading and paragraphs, as a legal page is written, has its head beside them as rule 5 reads it, as if the editor had written `:::section` around it.

**The H1 under the hero** (components.md, The H1, the trail and the hero's heading): where the design's `inputs.hero.h1` is `below`, the hero draws its heading as a paragraph and no trail, and `PageBody` gives the band after the hero the trail first in its head and its heading as the `h1`, with the H1's look; where that band has no heading, a title band stands between them. An article's opening draws its headline as the H1 whatever the design's `h1`, since no band after it holds a heading (the assistant's choice, 2026-11-13).

**A term's page** shows its posts with `Filtered` (`::post-list`, `presentation="filtered"`), in a body of its own: `PageBody` puts the list in a section, under the term's opening.

**A term's portrait** (***built* 2026-12-01, issue #54**; the assistant's choices of size, shape and place, which the owner may veto). A term whose entry has an image, `data.image`, `{ src, alt, focalPoint? }` as the core hands it from the release that gives terms images (an author's portrait, or a term of a site's taxonomy that declares `"image": true`), has it drawn as a portrait in the term's opening, between the trail and the heading group, as the section head's first part after the trail:

```html
<header class="kz-section-head">
  <nav class="kz-breadcrumbs" …>…</nav>
  <img class="kz-portrait" data-konzilo-portrait="term" src="…" srcset="…" sizes="6rem" width="…" height="…" alt="The image's alt text" loading="eager" decoding="async" data-konzilo-focal-y="30">
  <hgroup class="kz-heading-group">…</hgroup>
</header>
```

It is round, 6rem across, cropped to cover its square box (`object-fit: cover`), with the image's own alt text. `portraitPicture(image, ctx, place, getImage)` in `parts.js` makes it through Astro's `getImage()` in the widths and `sizes` of its box, as wide as the picture's proportions make a square crop (`portraitPictureOf()` and `PORTRAIT` in `src/konzilo/images.js`), and `TermOpening` calls it; given its address, as a public folder's picture, it is written as given. No style may say where its focal point is (No inline style, above), so it is written in steps of a tenth as `data-konzilo-focal-x` and `data-konzilo-focal-y`, `0` to `100`, which `portrait.css` reads as the crop's position, the middle, `50`, left unwritten. A term without an image draws as before, with no frame where a portrait would stand.

**A section a template writes itself** (***built* 2026-11-13**, for the bands a template adds that no post holds, such as a band that closes a case study, the other vacancies under a vacancy and a term page's newsletter): `Section` reads its eyebrows, heading, deck, actions and body together by the section's rules, as one blocks list, so that it writes what the same `:::section` in a body writes. A deck before a form, or followed by nothing but paragraphs, is no deck and stands in the body; actions right after the heading or the deck stand in the head, and after anything else in the body; a body of paragraphs alone stands beside the head. `align="center"` centres it as it does a `:::section`, unchecked, so a template's section whose parts stand side by side keeps the start edge. Its heading takes its id from its words, as a body's heading's, and the section's `anchor` wins over an id of the same name. Inside it, and wherever else a template needs them, `ValueList`, `Actions` and `SmallPrint` write what `:::list{type="values"}`, `:::list{type="actions"}` and `::small` write, from the pairs, links and words a template has; a post list goes in its body as the presentation's own component, and a form as the core's `Form`.

## The body of a page

A post's body is a sequence of bands (page.md, point 3): heroes and sections. A run of blocks at the top level outside a hero or a section is written as a section without a Surface, as if the editor had put `:::section` around it, so a list of logos alone at the top stands in a band of its own. `PageBody` writes that section around such a run, reading it by the section's rules (The page parts).

**A page without a hero** (components.md, The H1, the trail and the hero's heading) has its trail and its title as the H1 in a section's head of its own, first, which `TitleBand` writes and `PageBody` puts first:

```html
<section class="kz-band kz-section">
  <div class="kz-band-content">
    <header class="kz-section-head">
      <nav class="kz-breadcrumbs" …>…</nav>
      <hgroup class="kz-heading-group"><h1 class="kz-heading-group-heading" data-konzilo-type="heading-1">The post's title</h1></hgroup>
    </header>
  </div>
</section>
```

No directive has a runtime (2026-11-10): a site's layout imports no script for a body. The following menu's polyfill (since 2026-11-25, `toc`) is none either: the component that draws the menu writes its loader, and the browser fetches it only where it lacks CSS scroll markers. `section.js`, `tabs.js`, `choice.js` and `reading-area.js` are gone, replaced by native `<details>` and CSS, as each part below says; a site that still calls their setups must drop those imports.

### Behaviour in a live preview

***Specified* with the Konzilo core's contract for its live preview, 2026-11-10:**

- **Blocks keep their mark.** In a preview the core writes `data-konzilo-block` on every block of a body, its value a path within containers and lists, such as `2.1`. Markup that renders a directive keeps the attribute on the blocks it is given. No selector of this package reads it, and none is broken by it: an attribute on any element changes no layout, which `test/directives-section.test.js` checks over every directive's fixture.
- **What holds a selected block opens.** The core opens every `<details>` that holds the block an editor selects, and brings the block into view itself. Tabs, a choice and an accordion are all `<details>`, so this package needs nothing for it: an exclusive group (`name`) closes the others as the browser opens one, and a block in a tab inside an answer opens both. The `konzilo-preview-show` event the runtimes of tabs and a choice listened for went with them (2026-11-10).

## `hero`

**Markup.** The Hero's markup, with its choices from the design (`heroProps(design.resolved.hero, …)` and `heroAttributes`), and the directive's `surface` in place of the design's `inputs.hero.surface` for this page. Where the design puts the picture behind the text and the hero has one, the picture's Surface takes the place of both, as `heroProps` says; a hero without a picture keeps the Surface it would have beside one, since `heroProps` gives a picture Surface only to a picture it is given (fixed after 0.6.1).

```html
<section class="kz-band kz-hero" data-konzilo-surface="raised" data-konzilo-picture="end-bleed" data-konzilo-height="two-thirds">
  <div class="kz-band-content kz-hero-content">
    <div class="kz-hero-text">
      <nav class="kz-breadcrumbs" …>…</nav>                       <!-- ::breadcrumbs -->
      <span class="kz-logo kz-one-color" style="--kz-one-color-shape: url(&quot;…&quot;)"><img class="kz-hero-logo" src="…" alt="…"></span>  <!-- a picture before the text -->
      <hgroup class="kz-heading-group">
        <p class="kz-heading-group-eyebrow" data-konzilo-type="label">An eyebrow</p>
        <h1 class="kz-heading-group-heading" data-konzilo-type="heading-1">The post's title</h1>
        <p class="kz-heading-group-deck" data-konzilo-type="lead">The first paragraph.</p>
      </hgroup>
      <ul class="kz-actions" role="list">…</ul>                   <!-- :::list{type="actions"} -->
      <p class="kz-fine-print" data-konzilo-type="small">A note.</p>   <!-- ::small -->
    </div>
    <div class="kz-hero-media"><img src="…" alt="…"></div>        <!-- the last picture -->
  </div>
</section>
```

- The heading is the post's title, as `h1`, or, where the design has `inputs.hero.h1` set to `below`, a paragraph in a `<div class="kz-heading-group">`, as Heading Group writes it (components.md, The H1, the trail and the hero's heading). `data-konzilo-type` is the design's `inputs.hero.type`.
- The first paragraph is the deck. The last picture is the hero's picture, in `.kz-hero-media`; a picture before the text is a logo, `.kz-hero-logo`, first after the trail, at its own proportions, at most 4rem high and 16rem wide, as a section's badges are at most 4rem high and 8rem wide (the assistant's choice, 2026-11-10). ***Decided* by the owner (2026-11-11):** 4rem is a largest height, not a set one, so a small raster logo is never drawn past its own size and blurred; an SVG, whose `src` ends in `.svg` or which is an SVG data address, is drawn 4rem high, since one with only a `viewBox` has no size of its own. Everything else follows the heading group in the order written: a heading of the hero's own, under the title, a gallery, and a picture that is neither the logo nor the last, each as the core wrote it. The check has no reason for an opening.
- **The logo's colours** are the design's, as every logo's in a page's content is, `logos.colors` (`type="logos"`, The colours of the logos): in one colour, the default, the text's of the hero's Surface, over a picture behind it the picture Surface's, by its own shape; or as its file has them. The `<img>` keeps `.kz-hero-logo` and every rule above; the span round it, `.kz-logo`, is as wide as the picture, at its start, and takes its place and the space under it, so the fill lies on the picture (`hero.css`). ***Built* 2026-11-30, issue #9.** ***Settled* by the owner, 2026-11-30, issue #52:** the editor may choose the other where the logo stands, `logoColors`, `one` or `own`, and left out the design's choice holds, the HTML exactly as before. Given, it is written as `data-konzilo-colors` on the `.kz-logo`, `<span class="kz-logo kz-one-color" data-konzilo-colors="own" style="…">`, which `logos.css` reads beside the design's `--kz-logos-colors` (`type="logos"`, The colours of the logos). A value the core refuses, which reaches the renderer all the same, writes nothing, and a hero with no logo writes nothing. ***Built* 2026-11-30, issue #52.**
- Where the design's `inputs.hero.picture` is `none` and the hero holds a picture, it stands at `end`, Hero's default side, since content the editor chose is never dropped.
- **A picture behind** (***decided* by the owner, 2026-11-26**, issue #40, replacing a CSS background on the band): where the design puts it behind the text, the last picture is an `<img class="kz-band-picture">` after `.kz-band-content`, the band's last child, so a screen reader meets the heading first, as with a picture beside the text, and the band has no `.kz-hero-media` and no `data-konzilo-picture`:

  ```html
  <section class="kz-band kz-hero" data-konzilo-surface="picture-dark" data-konzilo-height="half" data-konzilo-place="bottom">
    <div class="kz-band-content kz-hero-content">
      <div class="kz-hero-text">…</div>
    </div>
    <img class="kz-band-picture" src="…" srcset="…" sizes="max(100vw, 75vh)" alt="Raised beds in the spring" width="2400" height="1600" loading="eager">
  </section>
  ```

  It keeps what the core wrote, its `src`, `srcset`, `width`, `height` and `decoding`, the alt text the image came with and its block's mark, and loads eagerly, as a picture beside the text does. Its `sizes` is the band's, in place of the body's, which the core gives every image in a body: the window's width, or, by the hero's height and the picture's proportions, as wide as that share of the window's height makes it, `max(100vw, 75vh)` for a photo of 3:2 in a hero half the window high (konzilo.md, Images, A picture cropped to cover its box), so a phone loads a version near the width the picture is drawn at, not the master's widest. The alt text is the picture's own: the core refuses a body's image without one, and the design, not the editor, puts the picture behind the text or beside it, so a screen reader hears the same wherever the design puts it (the owner, 2026-11-26). *(CSS)* It covers the band from its centre, `object-fit: cover`, as the background it replaces did, under the picture Surface's scrim, which the band lays on its `::after`, and under the text, in a band that isolates them, by the rules a card's picture behind its text shares (`band.css`); in print it is an ordinary picture above all the band's text, the trail too, whole and at most half the page high, with no scrim or fade, and the text in the page's colours (***decided* by the owner, 2026-11-26**, issue #43, where the band printed its colours as they are; konzilo.md, A band's picture).
- `surface` takes `page` (no attribute), `raised`, `inverse`, `tint`, `brand` or `accent`, or a further colour's tint, brand band or accent band, such as `brand-secondary` (since 2026-11-24; plates.md, Every brand colour's plates). The core checks a directive without the design, so one in a colour the design does not have passes its check; it stands on the primary's kind it repeats, `brand` for `brand-secondary`, and the build warns. The same holds for a section. Left out, the hero stands on the design's own, `inputs.hero.surface`, as `resolved.hero.surface` holds it, which `none` leaves without a Surface. *(Changed 2026-11-12, the assistant's choice: the directive's default was `raised`, which overrode the design's choice on every page; with no default, a page departs from the design only where its editor writes a Surface.)*
- `height` takes `third`, `half`, `two-thirds` or `full`, written as `data-konzilo-height` as the design's height is, and meaning the same: a share of what a covering header leaves of the window, or of the whole window where the page starts under a sticky header, which taller content grows past. Left out, the hero takes the design's height, `inputs.hero.height`, as `resolved.hero.height` holds it. The core refuses any other value by the declaration, and the renderer writes the design's height for one that reaches it all the same. ***Decided* by the owner (2026-11-25, issue #31):** a hero chooses its height among the four and no others, the design's height stays the standard for a hero without the attribute, and a new design's height is `half`, where it was `two-thirds`. A hero with its picture behind gets a height of its own from this attribute too, so a design has no separate height for one, and its overlay keeps the least strength at which the text passes its check, with no input to raise it. ***Built* 2026-11-25.** ***The assistant's choices, 2026-11-25:*** the new default is the generator's, in `src/generator/defaults.js`, not only what a new design starts with, so a design file whose `inputs.hero` has no `height`, as the example's and a file written by hand may, takes `half` once it is resolved or saved again, where it had `two-thirds`; until then it keeps the height it was resolved with, since a site reads `resolved.hero`, and the CHANGELOG says so, as the owner asked for a file that lacks the key. A value outside the four that reaches the renderer all the same takes the design's height with no warning, unlike a Surface the design lacks, since the core's check has already refused it in the editor's words. The refusal reads "An opening's height is third, half, two-thirds or full, its share of the screen, not {value}. Leave it out for the design's own.", in the words of the `surface` refusal. The Presentation's Opening a page says the design's height and the three a page may choose instead, by one of four texts, one per height (`opening.height.<height>` in `presentation/copy.json`), such as "An opening takes half of the screen. A page may give its own opening a third, two thirds or all of the screen instead."
- The page's title comes from the page's context: the post's title is its H1, since a body's headings are at levels 2 to 6 (the core's content format), and a heading the hero's body holds stands under it. A hero whose page gives no title stops the build. Where the design puts the H1 below the hero, the hero draws no trail, and `PageBody` gives the band after it the trail and the H1 (The page parts).

**Markdown.**

```markdown
::::hero{surface="tint"}

::breadcrumbs

![Example Gardens](../media/logo.svg)

::eyebrow[A guide]

Start small, and let the beds widen year by year.

:::list{type="actions"}

- **[Get started](/start/)**
- [Read more](/more/)

:::

::small[Free for the first month.]

![Raised beds in the spring](../media/beds.webp)

::::
```

The trail first, where the page has one; a picture before the text is the logo; eyebrows; the first paragraph is the deck; actions and small print in the order written; the last picture is the hero's.

An opening of its own height, here all of the screen, whatever the design's:

```markdown
::::hero{height="full"}

Start small, and let the beds widen year by year.

![Raised beds in the spring](../media/beds.webp)

::::
```

An opening whose logo keeps its own colours, whatever the design's:

```markdown
::::hero{logoColors="own"}

![Example Gardens](../media/logo.svg)

Start small, and let the beds widen year by year.

![Raised beds in the spring](../media/beds.webp)

::::
```

**Read from content.** *(CSS)* Fine print right after the actions is a note under them. Over a picture behind with the text at the bottom, the overlay holds its checked strength from the top of the heading down, and the trail and an eyebrow above the heading stand in its fade, where their contrast over a bright picture is not checked (***decided* by the owner, 2026-11-25**, issue #28; components.md, Band compositions): the checks hold from the heading down. Where the design puts the H1 under the hero, the paragraph with the heading's look counts as the heading (the assistant's choice, the same day). A hero without a picture has no `.kz-hero-media`, and its text takes the content width as Hero's choices say. It keeps its height, the design's or its own `height`, as a hero with a picture does (***decided*** by the owner, 2026-11-13, after a site built with the components asked whether such an opening should be only as tall as its text). *(Changed 2026-11-25: the design's height was two thirds of the window by default; a new design's is half, and a hero may choose its own.)*

**Behaviour.** None.

**Component.** Hero, with Heading Group, Breadcrumb Navigation, Actions and Fine Print. New: the part `.kz-hero-logo`, in `.kz-logo` (issue #9).

## `section`

**Markup.** A Band with the class `kz-section`, its `surface`, its `anchor` as `id`, and `data-konzilo-align="center"` where the editor centres it (A centred section, below). A section of the type `cta` is CTA Band instead, and none of what follows holds for it (A call to action, below). Its content is up to three groups, in this order, as `sectionParts` gives them; a group with nothing in it is not written.

```html
<section class="kz-band kz-section" id="plans" data-konzilo-surface="tint">
  <div class="kz-band-content">
    <div class="kz-section-media">
      <figure class="kz-section-figure">
        <img class="kz-section-picture" src="…" alt="…">
        <figcaption class="kz-section-caption" data-konzilo-type="small">The caption.</figcaption>
      </figure>
      <ul class="kz-section-badges" role="list"><li><img src="…" alt="…"></li></ul>
    </div>
    <header class="kz-section-head">
      <hgroup class="kz-heading-group">
        <p class="kz-heading-group-eyebrow" data-konzilo-type="label">An eyebrow</p>
        <h2 class="kz-heading-group-heading" data-konzilo-type="heading-2">The heading</h2>
        <p class="kz-heading-group-deck" data-konzilo-type="lead" data-konzilo-deck="long">The deck.</p>
      </hgroup>
      <ul class="kz-actions" role="list">…</ul>
    </header>
    <div class="kz-section-body kz-body-text">…the rest, in the order written…</div>
  </div>
</section>
```

`sectionParts` groups the blocks so:

1. **Media** is the run of pictures the section begins with: the first is its photo, `.kz-section-picture`, and the ones after it are its badges, each an item of `.kz-section-badges`. Where the editor gave the photo a caption, the photo is `.kz-section-figure`, the picture and its caption under it, `.kz-section-caption`, small, as a Figure's; without one it is the bare picture, as above, and the HTML is what it was before captions were kept. A badge drops its caption.
2. **The head** begins after the media with any eyebrows and the `h2` right after them; without that `h2` there is no head, and eyebrows not followed by a heading are plain labels, `<p data-konzilo-type="label">`, in the body. The head holds the eyebrows, the heading and its deck in an `hgroup`, and after it any actions that follow the heading or the deck at once.
3. **The deck** is the paragraph right after the heading. It is no deck where nothing but paragraphs follow the heading, or where a form or a choice stands among the section's own blocks, not nested in another part. A deck longer than `DECK_LINE` carries `data-konzilo-deck="long"`.
4. **The body** is everything else, in the order written: other paragraphs, lists, forms, series, accordions, fine print. A form stands directly in the body, as the core writes it, so that a selector can find it.

**Markdown.**

```markdown
:::::section{surface="tint" anchor="plans"}

![A shed with tools](../media/shed.webp)\
The shed in May, before the beds were sown.

![An award for our sheds](../media/award.svg)

::eyebrow[Tools]

## Everything in one shed

The tools, the seeds and the soil, delivered at once.

:::list{type="actions"}

- **[See what is in it](/plans/)**

:::

Each shed holds what a garden of its size needs.

::::cards

### Small

For a balcony.

### Large

For an acre.

::::

:::::
```

The section's pictures first, each a paragraph of its own: the first is its picture, the others its badges. A caption is the line right after a picture, after a hard line break, a backslash or two spaces at the end of the picture's line, as the core reads a caption anywhere; the image library gives it when the image is chosen. Then any eyebrows, the `##` heading, the deck and the actions; everything after them is its body.

**Space in the body** *(the assistant's choice, 2026-11-10; the directive list is silent)*: a part with a class of its own stands a column gap from what is next to it, whatever space it gives itself in other flows, so a description list, a value list and actions are spaced as cards are. A label written as a list's intro, `<p data-konzilo-type="label">`, stands at the component gap over its part, as the labels of Logos and of cards that lead on do. A heading group in the body, as a panel's eyebrow and heading, is spaced as a heading: room above it and a little under it, close to what it heads. Fine print stands at the component gap after a form or a choice, as their terms.

**Read from content.** *(CSS, with the deck fact.)* The stylesheet reads the six rules of the directive list from the groups, the first that matches deciding. `C` below is `.kz-section > .kz-band-content`, and a series is `:is(.kz-cards, .kz-cards-nav, .kz-timeline, .kz-reasons, .kz-post-list)`: cards that lead on stand in their `<nav>`, so the nav stands for them in the body. *(Corrected 2026-11-10: the list lacked `.kz-cards-nav`, which `section.css` and `cards.css` already read.)*

| | The section holds | Read by | The design draws |
|---|---|---|---|
| 1 | A picture first | `C:has(> .kz-section-media)` | The picture beside the head and body, its badges with it. A head and body shorter than the picture stand in the middle of its height; where they are taller, the picture grows to their height and is cropped to fill it (`object-fit: cover`), never short of its own proportions, up to a square and `85svh`; beside text longer still it keeps that size and stays at the top of the window as the text scrolls by, as a following menu does. With badges, the picture and its badges stay together at their own size and follow together (***decided*** by the owner, 2026-11-11). With a form in the body, `C:has(> .kz-section-body > form)`, the picture is what the form offers. A caption stands under the picture, the component gap below it, in `text-muted` on the section's Surface, and above the head on a narrow window; the picture with its caption grows, is cropped and follows as the picture alone does, the two together a square at the most and within `85svh`, so the caption stays in the window (the owner, 2026-11-25; the measure of the two together is the assistant's choice). With badges, the caption stands between the picture and its badges; under the picture a form offers it is no wider than the room the picture has. Which side the picture stands on, and whether it meets the next section's picture corner to corner, is the design's (The side of the picture, below; issue #37). |
| 2 | A heading with a form right after it | A head with neither deck nor actions, and `.kz-section-body > form:first-child` | The form beside the heading, with any fine print under the form. |
| 3 | Another form or a choice | `C:has(> .kz-section-body > :is(form, .kz-choice))` | The head and body in a column of Narrow's width at the start edge (***decided*** by the owner, 2026-11-25: what a section holds centres it no more; this rule centred the whole section, as a page's end, and the editor now centres one with `align="center"`, A centred section, below). |
| 4 | A head, its actions and an accordion | A head, and `.kz-section-body > .kz-accordion:only-child` | The head beside the accordion, staying in view as the page scrolls. |
| 5 | A head and paragraphs only | A head, and a body of `p` elements only | The paragraphs beside the head. |
| 6 | A head and a series | A head, and a series in the body; the first series decides | The head at the start edge, as every other head (***decided*** by the owner, 2026-11-13: a section's head over a series always keeps the start edge; it was centred over `.kz-reasons`, over cards without a `.kz-card-picture` or `.kz-card-symbol`, and over exactly two cards). The heading beside its deck where the deck has `data-konzilo-deck="long"`, and the series has pictures and five cards or more, which is more than one row at three or four columns, unless the section is centred. Otherwise the head above. |
| – | Anything else | | The head above the body. |

On a narrow window everything beside stands above and below in document order, a picture that meets its neighbours corner to corner first at its band's edge (The side of the picture, below). The editor's `align="center"` centres a section whose parts stack, and the check refuses it where rules 1, 2, 4 and 5 or `body="columns"` set them side by side (A centred section, below). Rule 2 lets eyebrows stand over the heading, which the directive list's wording allows; rule 4 also holds with no actions, which is how the directive list's own build reads it.

**Behaviour.** *(CSS)* Rule 4's head stays in view under the header as the page scrolls, by `position: sticky` at `--kz-reading-sticky-inset`. It is at most as tall as the window below that inset less the component gap, and a head taller than that scrolls inside itself, so it never hides its own end (the assistant's choice, 2026-11-10, replacing `section.js`, which let a head too tall for the window scroll with the page).

**Component.** New: Section, a composition of Band, Heading Group and Actions. Its parts are `.kz-section-media`, `.kz-section-picture`, `.kz-section-figure` and `.kz-section-caption` (2026-11-25), `.kz-section-badges`, `.kz-section-head` and `.kz-section-body`.

### A quotation beside its teasers

***Built* 2026-11-13, for issue #22 (the assistant's choice):** `body="columns"` pairs one post list in `cards` with one plain Markdown quotation, in either order. The section's media and head are grouped as before; the head keeps the start edge. Its body carries the two blocks as the core drew them in the slot, including the list's empty text or pager and the quotation's `<cite>`. No Quotation directive is needed, and no part of issue #20 is built.

```markdown
:::section{body="columns"}

## A courtyard made for growing

::post-list{type="article" number="1" presentation="cards"}

> We used to walk straight through. Now we stop to see what has grown.
>
> <cite>A. Gardener, resident and volunteer</cite>

:::
```

The post list's type and selection are the site's own. A deck and actions may stand in the head as usual. The check refuses extra body blocks, a missing partner and a list in another presentation, at the setting, `columns-blocks`, with the act that takes the setting out; other content belongs in another section or in an ordinary stacked body. It refuses more than would be drawn wrong, since a body of fewer than the pair is drawn in one column and some other bodies, such as two paragraphs, would stand in two columns well enough, and it stays so until a columns container is built (Why this choice, below; The checks, Reasons that stay against the letter of the rule, above).

**Markup and layout.** The section adds `data-konzilo-body="columns"` to its band; its head and body have the same markup as above. The body is a grid of two equal columns with the column gap between them, each at least 18rem wide where that fits; otherwise the two stack in document order, at the same gap. The blocks stand in the middle of each other's height. A lone teaser fills its own column here; a series elsewhere keeps its existing columns. A list that asked for one post stacks its teaser in its column unless the column is 40rem or wider, where its picture stands beside its words (issue #17, `presentation="cards"`). A quotation keeps Body Text's own look and source, with no new plate, type recipe or script.

**Why this choice.** The editor explicitly pairs two related blocks under one head, so an ordinary list followed by an independent quotation keeps stacking. A body arrangement leaves the list's presentation responsible for its own posts, and lets the core keep rendering it as it does every other list. Text and Image gives its picture a media role, with cropping, badges and sticky behaviour that a quotation should not take. A post-list presentation that leaves room for its next sibling would make a list responsible for content outside it. A general columns container with arbitrary content would need to group the core's multiple-root blocks into columns; this option supports only the pair this issue needs, whose blocks each have one root.

### A centred section

***Built* 2026-11-25, for issue #32 (decided by the owner, 2026-11-25; where it meets a layout that sets parts side by side, the assistant's choices of the same day, which the owner may veto):** `align="center"` centres a section, whatever it holds; `start`, the default, keeps the start edge, as a section without the attribute does. What a section holds no longer centres it: rule 3 centred a section with a form or a choice, as a page's end, and now keeps it at the start edge (Read from content, above).

```markdown
::::section{align="center" surface="brand"}

## Ready for the first bed?

Tell us where you live, and we will send what grows there.

:::list{type="actions"}

- **[Start a garden](/start/)**
- [Compare the plans](/plans/)

:::

::::
```

**Markup and layout.** The section adds `data-konzilo-align="center"` to its band; `start` writes nothing, so a section without the attribute keeps its markup. Its head and body have the same markup as above. The head stands in the middle, its eyebrows, heading, deck and actions centred, and the body stands in a column of Narrow's width in the middle, its running text centred, as rule 3 drew a section with a form until 2026-11-25. A form, its button and its terms after it, and what a chosen answer shows, keep the start edge inside that column, so labels, fields and the button read down one edge (the assistant's choice, 2026-11-10, moved here from rule 3). A fact box stands in the middle of the column, as the text does (`aside`). On a window narrower than Narrow the column is the content's width.

What that means for what a section holds:

- **A series** in a centred section stands in the column of Narrow's width, as the whole body did under the old rule 3, and not across the content width. Its head stands in the middle over it, and rule 6 gives way: a long deck stays under its heading, never beside it.
- **A heading and one paragraph cannot be centred.** The paragraph is no deck, since nothing but paragraphs follows the heading, so rule 5 sets it beside the head, and the check refuses `align="center"`, which would be dropped. The way round is actions after the paragraph, as in the example: the paragraph is then the deck, the actions stand in the head, and the section stacks.
- **Where a rule sets parts side by side**, a picture first (rule 1), a heading with a form right after it (rule 2), a head with an accordion alone (rule 4) or with paragraphs alone (rule 5), or `body="columns"`, the check refuses `align="center"`, at the setting, by a reason of each layout's own, which says that the alignment would be dropped and offers to take it out (The checks, above). Where such a section reaches the stylesheet with the attribute all the same, it keeps the start edge at every width, its parts side by side as without it.
- **A template's `Section`** takes `align` too (The page parts, above), so a band a template adds, such as a newsletter at the page's end, can be centred as the same `:::section` is. No check reads a template's section, so there the stylesheet's start edge is what holds a side-by-side layout.

**Why these choices** (the assistant's, 2026-11-25, which the owner may veto):

- *The check refuses the attribute where parts stand side by side, and the layout keeps the start edge where it comes all the same.* A head beside a picture, a form, an accordion or paragraphs stands in a column of its own, half the content or less, and has no middle of the section to stand in. Stacking such a section to centre it would let the attribute overrule the layout its content chose, which the owner's decision did not ask for. Ignoring the attribute without a word would leave an editor who asked for a centred section with one that is not, and no reason why; the checks exist to say what a page would otherwise drop. The stylesheet keeps the start edge as well, since a section can reach it unchecked, as a template's does.
- *Rule 6's deck gives way.* Whether the deck stands beside the heading depends on how many cards a post list shows, which only the build knows, so no check can refuse it ahead; and a heading with its deck in a second column has no middle to stand in. The deck stays under its heading, and the head stands in the middle as one.
- *The page parts' `Section` takes `align`.* A template writes the same markup as a `:::section`, and the bands it adds are the ones most likely to close a page, as a newsletter does; without the prop a template could not centre what an editor can.

### The side of the picture

***Built* 2026-11-25, for issue #37 (decided by the owner in triage, 2026-11-25, after he saw the four drawn at full scale; what the brief left open, the assistant's choices of the same day, which the owner may veto):** the design's `section.picture-side` says where the picture stands in every section with a picture beside its text, rule 1. It is the design's, not the editor's: no attribute sets one section's side. The core writes it as `--kz-section-picture-side`, and `section.css` reads it by a style query, so a section's HTML is the same for all four values. The owner's reason, from #30: every change from one band to the next needs a cue a reader sees, and a picture on the other side than in the band before is one, beside space, a hairline and a new layout.

- **`start`** (the default): the picture at the start, as rule 1 drew it before. A design without the key, and a file resolved before it, draws every section as before.
- **`alternate`**: the picture at the start in the first section with a picture beside its text, at the end in the next, and so on; otherwise as rule 1 draws it. The count runs in page order over every such section, by `:nth-child(even of .kz-section:has(> .kz-band-content > .kz-section-media))` on the sections that stand together, so a band without a picture between two of them does not restart it.
- **`corners`**: the sides alternate as with `alternate`, and the picture fills its band's full height, with no band space above or below it, and exactly half the content area, from the content area's edge to its middle, with square corners, so the pictures of two adjacent sections meet corner to corner. The text keeps the band's space above and below, so it never comes close to a picture over or under it, and the column gap towards its own picture. Beside short text the band is as tall as the picture's own proportions make it at that width, up to `85svh`; beside taller text the picture grows with it, cropped to fill (`object-fit: cover`). It neither stays in view nor stops at a square, as rule 1's picture does, since it must reach both its band's edges.
- **`corners-bleed`**: as `corners`, but each picture runs from the middle of the content area to the window's edge on its side. The text stays within the content area.

**Built** on the lines a Hero with a picture beside it uses (components.md, Band compositions): the section's content runs from window edge to window edge, `[window-start] 1fr [rail-start] half [middle] half [rail-end] 1fr [window-end]`, where half is half the content area, so the two corner-to-corner values differ only in where the picture ends. The picture reaches over the band's space by a negative margin of that space, and the band keeps both its spaces for the text. `test/picture-side.test.js` measures every value in Gecko, WebKit and Chromium, wide and narrow.

**The assistant's choices** (2026-11-25, which the owner may veto):

- *A picture a form offers takes its turn.* It counts in the alternation and stands on its side, since the cue holds only where no section with a picture is skipped. It keeps its own rule all the same: shown whole, never cropped, in the band's space, so under the corner-to-corner values it does not meet its neighbours at their corners. A picture with badges does the same, since the owner's rule of 2026-11-11 keeps a picture and its badges together at their own size.
- *A photo's caption stays with the text.* Under the corner-to-corner values the picture alone meets its neighbours, and its caption (issue #35) stands at the foot of the text's column, the band's space below it and at least the column gap above it, small and `text-muted` as under a picture. On a narrow window it stands under the picture again. A caption under the picture would leave it a caption's height short of the next picture's corner, and leaving the caption out would lose the editor's words.
- *Such a band meets the bands around it as at a change of background* (page.md, point 3): its picture runs to its edge, and a reader sees that as a change of background. It keeps both its band spaces, the band before it keeps its end space, and no hairline stands between them, even where the design draws one between bands on one background. A shared space would bring the text of the band before, or of the band after, within reach of the picture's edge. **This departs from the brief**, which said that the space between bands follows #30's rule: under that rule a band before it on the same background keeps no end space, so its last line would stand against the picture's top edge, and a hairline would cross the picture's corner. The brief's own rule that text keeps the band's space from a picture over or under it is kept instead. The assistant's choice, awaiting the owner's confirmation.
- *On a narrow window the corner-to-corner values stack* with the picture first, at its band's top edge with no space above it, as wide as the content area (`corners`) or the window (`corners-bleed`), with square corners and its own proportions, then its caption, and the text under them, the column gap apart, with the band's space below. Rule 1 stacks every section below 48rem, so no side alternates there; the picture against the band's edge keeps the value's look on a phone.
- *Under a header the page starts under*, a first band that is such a section keeps the header's room at its top, so its text clears the bar, and its picture starts under the bar rather than behind it.

### A call to action

***Built* 2026-11-30, for issue #51 (settled by the owner in triage, 2026-11-29: a call-to-action band is a type of `section`, so no section that stands today changes; what the brief left open, the assistant's choices of the same day, which the owner may veto):** `type="cta"` draws a section as CTA Band: its heading and one short paragraph, and its actions at the end side, wrapping below on a narrow window. A section without `type` is drawn as before, byte for byte.

**Markup.** CTA Band's, with the section's `anchor` as `id` and its `surface`, which writes nothing for `page`, as a section's does. The eyebrow and the heading stand in a heading group, the heading as the element of the level it is written at, `h2` to `h6`, and in the `heading-3` look at every level, as CTA Band's Heading Group draws it, and the paragraph under it; the actions stand after the text, as `:::list{type="actions"}` draws them. Every element drawn for a block keeps the block's mark in the live preview, and the band the section's own.

```html
<section class="kz-band kz-cta-band" id="visit" data-konzilo-surface="accent">
  <div class="kz-band-content kz-cta-band-content">
    <div class="kz-cta-band-text">
      <hgroup class="kz-heading-group">
        <p class="kz-heading-group-eyebrow" data-konzilo-type="label">No cost</p>   <!-- ::eyebrow -->
        <h2 class="kz-heading-group-heading" data-konzilo-type="heading-3" id="ready-for-the-first-bed">Ready for the first bed?</h2>
      </hgroup>
      <p>We visit your garden at no cost.</p>
    </div>
    <div class="kz-cta-band-actions"><ul class="kz-actions" role="list">…</ul></div>   <!-- :::list{type="actions"} -->
  </div>
</section>
```

**Markdown.**

```markdown
::::section{type="cta" surface="accent" anchor="visit"}

::eyebrow[No cost]

## Ready for the first bed?

We visit your garden at no cost.

:::list{type="actions"}

- **[Book a visit](/contact/)**
- [See the plans](/plans/)

:::

::::
```

An eyebrow where it has one, its heading, a short paragraph, and the actions last. None of them is needed, and its words may be more: whatever stands before the actions is drawn in the order written. The heading is written at any level a body takes, `##` to `######`: the first heading is the call to action's, and `### Ready for the first bed?` is drawn as the `##` above is, as an `h3`.

**Read from content.** Nothing: the order is the markup's. The band's text is all it holds but its lists of actions, in the order written: an eyebrow right before the first heading stands with it in the heading group, a paragraph as it is, and any other block, a second paragraph, a further heading, a picture, a form or a series, as any item's block does, through its slot where it is a form, a post list, a component or a picture, so that the core draws it rather than leaving its plain rendering empty. Its lists of actions stand after the text, at the end side, and a band with none has its text alone. An eyebrow, a heading, a paragraph and the actions need nothing of the core's drawing, so a call to action of those alone asks the core for no slot. What the check refuses, where it reaches the component all the same, it draws with a warning: a block written after the actions stands among the words, before them, and `body="columns"` and `align="center"` write nothing, so the band keeps its one row at the start edge.

**Behaviour.** *(CSS)* CTA Band's: the text and the actions in a row that wraps, the text wanting 28rem and the actions at the end side, under the text where the row is too narrow; the paragraph in `text-muted`, at most Narrow wide. The heading's look is its role's, `heading-3`, and no rule reads its element, so the band is the same at every level, on screen and on paper. It is a Band, so it joins a run of bands on its Surface as a section does (page.md, point 3). Where the design puts the page's H1 under the hero and a call to action follows the hero, a title band stands between them, as before a band with no heading: a call to action's heading calls for an action and names no page.

**Component.** CTA Band, which takes `eyebrow` since 2026-11-30, so that a template writes the same markup; Heading Group and Actions.

**The assistant's choices** (2026-11-30, which the owner may veto):

- *The heading was required, and the actions too*, and a block that was none of the eyebrow, the heading, one paragraph and the actions, in that order, was refused as one that had no place. ***Superseded* 2026-12-14**, below.
- *It takes its heading's id* as every section's heading does, and its `anchor` wins over an id of the same name.
- *The page's H1 is never its heading*, as the band after the hero, above.

**The heading's level is the writer's** (the owner, 2026-12-13: a site refuses only what it cannot present as written, or could present only by dropping or redrawing a part of it, and never a matter of taste or of semantics). The band draws a heading of every level alike, so the check has no reason for the level, and an editor who makes the heading in the core's structure field, where a new heading starts at level 3, is not refused. The HTML keeps the level as written, so the page's outline is the one the writer wrote.

**Its words are the writer's too** (2026-12-14, by the same rule; the assistant's reading of it, which the owner may veto). The band draws whatever stands before its actions in the order written, and stands as well with no heading or no actions, so the check has no reason for a missing heading, missing actions, a second paragraph, a further heading or any other block among its words. What it still cannot draw as written is refused: a block after the actions, which it would draw before them, since the actions stand last, at the end side, and `body="columns"` and `align="center"`, which it would drop.

## `aside`

**Markup.** A fact box, on the Surface `surfaceOf('fact-box', ground)` gives, with its `anchor` as `id`.

```html
<aside class="kz-fact-box" id="in-short" data-konzilo-surface="tint">
  <p class="kz-fact-box-label" data-konzilo-type="label">In short</p>   <!-- ::eyebrow -->
  <h2 class="kz-fact-box-heading" data-konzilo-type="heading-5">The heading</h2>
  <p>…</p>
  <ul>…</ul>
</aside>
```

**Markdown.**

```markdown
:::aside{anchor="in-short"}

::eyebrow[In short]

### Plant in spring

- Water early.
- Mulch the beds.

:::
```

Its first heading is its heading, at any level; the eyebrow is its label.

**Read from content.** *(CSS)* Its eyebrow is a plain label, its heading small and a list in it in small type, with the design's bullets. In a section's body it keeps to the reading column too, at the start, or in the middle of a centred section, as the text does (fixed after 0.6.1; it spanned the content width). In an article, a fact box with an `id` is a stop in the following menu, its heading the stop's name. In a `toc`'s flow it is no stop, its anchor or not: the menu lists the items' headings, and the fact box's heading, inside it, begins no item (the assistant's choice, 2026-11-12).

**Behaviour.** None of its own; in an article, the following menu marks a fact box with an anchor as it marks a crosshead (`toc`, Behaviour).

**Component.** New: Fact Box. It stands in the reading column, in the flow; Aside Block keeps the Aside.

## `list`

Each `:::list` holds one Markdown list. The intro and outro paragraphs stand before and after it as written, except where a type below makes the intro a label.

### No `type`: the design's bullets, or `markers`

**Markup.** The list as written, `<ul>` or `<ol>`, its `start` kept, with `markerAttributes(markers, level, ordered)` on each level's list element. A level with no marker carries nothing and has the design's bullets or numbers.

```html
<ol data-konzilo-numbering="decimal" data-konzilo-punctuation="period">
  <li>First
    <ol data-konzilo-numbering="lower-latin" data-konzilo-punctuation="parenthesis"><li>a sub-item</li></ol>
  </li>
</ol>
<ul data-konzilo-sign="check"><li>Included</li></ul>
```

`markers` holds a value per level, the levels apart by `/`. `markerAttributes` reads it so:

- **A sign**, `v` or `✓` a check and `x` or `✗` a cross, on a level of bullets: `data-konzilo-sign="check|cross"`.
- **A numbering** on a numbered level: `data-konzilo-numbering`, from the value's last part: `1` `decimal`, `a` `lower-latin`, `A` `upper-latin`, `i` `lower-roman`, `I` `upper-roman`, `α` `lower-greek`, `aa` `double-latin`. `data-konzilo-punctuation` is `period` for a trailing `.`, `parenthesis` for a trailing `)` and `brackets` for `(…)`, and absent for none. A dotted value, such as `1.1` or `A.1`, below the first level, adds `data-konzilo-dotted`: the number of the item above stands before the level's own, with a full stop between.
- **A level without a value of its own** takes the nearest level above of its kind, a numbering for a numbered level and a sign for bullets, so `1/1.1` numbers a third level 2.1.1. A value of the other kind gives the level none, and an empty value gives it none of its own.

**Markdown.**

```markdown
:::list{markers="1./a)"}

1. Dig the bed
   1. A spade's depth

:::
```

**Read from content.** *(CSS)* `lower-latin`, `upper-latin` and `lower-greek` double after the last letter: y, z, aa, bb. `double-latin` counts aa, bb, …, zz, aaa. A list without `markers` has the design's bullets, in a card, a text block and a fact box too. A check or a cross is drawn before each item, without an image.

**Behaviour.** None.

**Component.** Body Text, with new list markers. A single level is numbered by an `@counter-style` of this package, `kz-<numbering>` with its punctuation, so the list stays a real `<ol>`; a dotted level needs the number above, which a counter style cannot hold, so it is drawn before the item from counters of each level. Safari draws no `content` on `::marker`, which is why the dotted form is not a `::marker`.

### `type="description"`

**Markup.** Terms and their descriptions: each item's text is a term, its sub-items its descriptions. The intro is a label.

```html
<p data-konzilo-type="label">Words we use</p>
<dl class="kz-description-list">
  <div class="kz-description-list-item">
    <dt data-konzilo-type="heading-6">A term</dt>
    <dd>What it means.</dd>
    <dd>What else it means.</dd>
  </div>
</dl>
```

A list written under a description is drawn inside that description's `<dd>`, after its own words, as written: `<ul>` or `<ol>`, its `start` kept, each item with its marks and links, and every level under it. The check has no reason for it (***built* 2026-12-15**, issue #77: it was left out, and nothing said so).

```html
<dd>What it means.
  <ul><li>In one case<ul><li>And a case within it</li></ul></li></ul>
</dd>
```

**Markdown.** Each item is a term, and its sub-items its descriptions:

```markdown
:::list{type="description"}

Words we use

- A bed
  - A plot of soil raised above the path.

:::
```

**Read from content.** *(CSS)* The reader looks for the term, so it stands beside its descriptions, and above them on a narrow window. It looks like a heading but is none, since HTML allows no heading in a `<dt>`. A list under a description looks as a list in body text does, with the design's bullets or numbers, set in under the description's own words, and each level under it set in again.

**Behaviour.** None. **Component.** New: Description List.

### `type="values"`

**Markup.** Values with their labels: each item's text is the label, its sub-item the value. The intro is a label. An item with no sub-item is drawn as its label alone, here and in a list of descriptions.

```html
<dl class="kz-value-list">
  <div class="kz-value-list-item">
    <dt data-konzilo-type="small">Opening hours</dt>
    <dd class="kz-value-list-value">8–17</dd>
  </div>
</dl>
```

A value may be a link, such as `tel:`, kept as written. An address alone in a value, a `mailto:` link whose words are the address, may break after its `@` and before each full stop, `<wbr>`, as in a card (the assistant's choice, 2026-11-12, since a long address in a narrow column broke anywhere).

A list written under a value is drawn inside that value's `<dd>`, after its own words, as a list under a description is, above; the value's own words are drawn as with no list under them, a link alone and an address that may break too. The check has no reason for it, where the same under a figure's note is `note-list`, since a note is one line of text (***built* 2026-12-15**, issue #77).

```html
<dd class="kz-value-list-value">8–17
  <ul><li>Weekdays</li><li>Saturdays until 14</li></ul>
</dd>
```

**Markdown.** Each item is a label, and its one sub-item the value:

```markdown
:::list{type="values"}

- Opening hours
  - 8–17
- Write to us
  - [hello@gardens.example](mailto:hello@gardens.example)

:::
```

**Read from content.** *(CSS)* The value is what the reader looks for, so it stands out; the pairs stand side by side where they fit. A list under a value looks as a list in body text does, in the body's text style and not the value's, with the design's bullets or numbers, set in under the value and nearer it than the next pair, and each level under it set in again. In a fact box it is in small type, as every list there.

*The look of a list under a value or a description* (the assistant's choices, 2026-12-15, issue #77, which the owner may veto; the owner settled that it is drawn as a list in body text is, set in under what it belongs to): the list stands inside the `<dd>`, which HTML lets hold a list, so that a screen reader reads it as part of that value or description; under a value it is in the body's text style, smaller than the value it stands under, so that the value stays the one key fact; its items are set in by the 1.5em a list in body text has, the bullet or number hanging in that room and a second line under the first word; it stands a third of an em under the words it belongs to, as a list under an item in body text does, and so nearer them than the next pair; and the presentation and the tool show each type once, as before, with no list under a value.

**Behaviour.** None. **Component.** New: Value List. Key Figures is for a few large numbers; values are also telephone numbers and opening hours.

### `type="logos"`

**Markup.** Each item an image, or an image that is a link, whose `alt` names it. The intro's first block is the band's label where it is a line of text, and names the list; what else the intro holds stands in `.kz-logos-intro` between the label and the logos, drawn as written, a heading at its level (Rules for every directive, What stands where a label is written). An item with no image is drawn as its words; what an item holds beside its image would be left out, which the check refuses on the item, `logo-more-than-picture`.

```html
<div class="kz-logos">
  <p class="kz-logos-label" id="logos-1" data-konzilo-type="label">Trusted by</p>
  <ul class="kz-logos-list" role="list" aria-labelledby="logos-1">
    <li><span class="kz-logo kz-one-color" style="--kz-one-color-shape: url(&quot;…&quot;)"><img src="…" alt="A name"></span></li>
    <li><a href="…"><span class="kz-logo kz-one-color" style="--kz-one-color-shape: url(&quot;…&quot;)"><img src="…" alt="Another name"></span></a></li>
  </ul>
</div>
```

With more in the intro than its label, a paragraph or an eyebrow first and a heading after it, and with a heading first, which is no label:

```html
<div class="kz-logos">
  <p class="kz-logos-label" id="logos-1" data-konzilo-type="label">Trusted by</p>
  <div class="kz-logos-intro"><h3 id="those-who-plant">Those who plant</h3><p>…</p></div>
  <ul class="kz-logos-list" role="list" aria-labelledby="logos-1">…</ul>
</div>

<div class="kz-logos">
  <div class="kz-logos-intro"><h3 id="trusted-by">Trusted by</h3></div>
  <ul class="kz-logos-list" role="list">…</ul>
</div>
```

Each logo is its `<img>` as the core writes it, in the span of a one-colour picture, `oneColor(source, { class: 'kz-logo' })` (`symbol="item"`, which brought it), whose shape is `narrowestVersion(src, srcset, least)`: the narrowest of the core's versions that covers the widest the design draws the logo at, at density 2, 576 px in a list (four times 4.5rem) and 512 px in a hero (16rem), or the widest where none does, or the `src` where there are no versions, as for an SVG (the assistant's choice, 2026-11-30, for the owner to veto: a card's symbol takes the narrowest of all, which a logo, drawn up to four times as wide, would blur on a screen of density 2, and the widest would fetch a large file for a photo only to tell it apart). Without an address, or with one relative to the page, the span is a plain `.kz-logo`, and the picture is drawn as its file. The span is written whatever the design's choice, so the HTML is the same for both and only the stylesheet reads it.

**Markdown.**

```markdown
:::list{type="logos"}

Trusted by

- ![Example Seeds](../media/seeds.svg)
- [![Example Tools](../media/tools.svg)](https://tools.example/)

:::
```

**Read from content.** *(CSS)* The logos stand in a band under their label (owner, 2026-11-10). At the top level, the list stands in a section of its own (The body of a page). A logo is almost twice as high on a wide screen as it was, 4.5rem, and 2.5rem in the narrowest window, between them following the window as space does, at most four times as wide as high (the owner's wish, 2026-11-12; the measures are the assistant's). A section that holds nothing but a logos list stands as far from the band before it as from the band after it (the owner, 2026-11-12): beside a band of its own colour it takes the band space on that side, where a run of bands would leave only its smaller space, `:is(X + L)` and `L:has(+ X)` for each Surface X, since a strip of logos under its small label does not read as a section's start; after a Hero of its colour, which keeps its end space, it adds none of its own. ***Subsumed* 2026-11-25 (issue #30):** two bands on one background now share one band's space, or each keeps its own round the design's hairline (page.md, point 3), which gives a band of logos the same space on both sides, so `logos.css` no longer has rules of its own for it (the assistant's choice).

**The colours of the logos** *(design)*. ***Settled* by the owner, 2026-11-29, issue #9, for a list's logos and a hero's logo alike (issue #2 folded in):** the design chooses, in the design tool and the design file, between logos in one colour and logos as their files have them, and one colour is the default, for a design file that does not say, since a dark logo is lost on a dark band. The design's `logos.colors` is `one` or `own`, which the core CSS writes as `--kz-logos-colors` and `logos.css` reads by a style query, so no site writes it, as the tabs' line and the picture's side are read. In one colour each logo is drawn by its own shape, the mechanism of a card's symbol (`one-color.css`), filled with `text` of the Surface it stands on, `.kz-logo`'s `color`, in both Modes, over a hero's picture behind it too; a picture with no transparency, such as a photo, is drawn as it is. In its own colours the fill and the masks are put away (`content: none` on the fill, `mask-image: none` on the `<img>`), and the page is drawn as it was before the span, byte for byte, which `test/logos.test.js` holds. Each logo keeps its alternative text, its link and its box: the span is as wide and as high as the `<img>`, whose rules stand as they were, in a list as wide as at most four times the logos' height. In forced colours the fill is the system's text colour, and in print it prints, as a symbol's does. Not taken (the owner, 2026-11-29): drawing the design's own light and dark logos in a hero, which holds only where the logo is the site's own, and a dark variant an editor uploads, which the core's image model would have to hold. ***Built* 2026-11-30, issue #9;** the assistant's choices, for the owner to veto: the key and its values, `logos.colors` with `one` and `own`, spelt `color` as every identifier is (names.md); the control's label, Logos, with In one colour and In their own colours, on the tool's Sections page; and `text` rather than `text-muted`, so a logo reads as the name it is and not as a footnote, and the hero's logo as strong as its heading.

**The colours where a logo stands** *(Markdown)*. ***Settled* by the owner, 2026-11-30, issue #52:** the default stays the design's `logos.colors`, as long as an editor can easily keep a logo's colours where it stands, since a campaign page whose hero holds the site's own logo would otherwise show it white over the hero's picture, unless every list of logos on the site took its colours too. A list of logos takes `colors`, and a hero `logoColors` (`hero`), each `one` or `own`, and left out the design's choice holds, the HTML exactly as before, byte for byte. Given, the list is `<div class="kz-logos" data-konzilo-colors="own">`, and `logos.css` sets `--kz-logos-colors` to the value on it, or on a hero's `.kz-logo`, so the one style query above decides for its logos as for every other: a picture with no transparency is drawn as its file under either value, and forced colours and print are as they are. Another list on the same page keeps the design's choice. `colors` belongs to a list of logos alone: the core refuses another value by the declaration, and the checks refuse `colors` on a list of any other type or of none, since it would be dropped. The header's and the footer's logos keep the design's own as their files have them, and a card's symbol keeps the accent. ***Built* 2026-11-30, issue #52;** the assistant's choices, for the owner to veto: the attributes' names in camelCase, `logoColors` where the issue wrote `logo-colors`, since the core names every attribute so and refuses a declaration with a hyphen; `data-konzilo-colors` on the hero's `.kz-logo` and on the list's `.kz-logos`, read by setting the design's custom property there; the labels, Logo's colours and Logos' colours; and the refusals, "An opening's logo is drawn in one colour, one, or in its own colours, as its file has them, own, not {value}. Leave it out for the design's own.", "A styled list of logos draws them in one colour, one, or in their own colours, as their files have them, own, not {value}. Leave it out for the design's own." and "Only a styled list of logos takes colours, so colors="own" would be dropped. Leave it out, or make the list's type logos."

```markdown
:::list{type="logos" colors="own"}

Our partners

- ![Example Seeds](../media/seeds.svg)

:::
```

**Behaviour.** None. **Component.** New: Logos; the part `.kz-logo`, a one-colour picture (issue #9).

### `type="actions"`

**Markup.** Each item a link and nothing else; the one in bold is the main action. The intro is a label. An item with no link is drawn as its words. A button is drawn from the link's words alone, so what an item holds beside them would be left out, words beside the link, a further link, a picture in the link and a list under the item, which the check refuses on the item, `action-more-than-link`. A mark on the words, round the link or within it, such as emphasis, is no more than the link: the button shows the words without it, and the check has no reason for it.

```html
<ul class="kz-actions" role="list">
  <li><a class="kz-action" href="…" data-konzilo-main>Get started</a></li>
  <li><a class="kz-action" href="…">Read more</a></li>
  <li><a class="kz-action" href="https://www.linkedin.com/…" data-konzilo-service="linkedin"><svg class="kz-icon" …>…</svg><span class="kz-action-label">LinkedIn</span></a></li>
</ul>
```

- `data-konzilo-main` marks the bold link, each one that is written in bold as a whole, the bold round the link or all the link's words in bold: one main action is the design's intent, and the check has no reason for a second. Bold on a part of a link's words is a mark on the label, which a button does not draw, and marks no main action.
- A link `serviceOf` knows carries `data-konzilo-service`, its icon from `iconHtml(icon)` and its text in `.kz-action-label`.

**Markdown.** The main action is the link in bold, the strong around the link:

```markdown
:::list{type="actions"}

- **[Get started](/start/)**
- [Read more](/more/)
- [LinkedIn](https://www.linkedin.com/company/example)

:::
```

**Read from content.** *(CSS)*

- The main action is a filled button and the others outlined (owner, 2026-11-10).
- A link to a known service is drawn as its icon, its text kept for a screen reader; where every action is one, they stand as a row of icons.
- A lone main action right after a series, `:is(.kz-cards, .kz-cards-nav, .kz-timeline, .kz-reasons, .kz-post-list) + .kz-actions:has(> li:only-child > [data-konzilo-main])`, shows more of the series, drawn as such. *(Corrected 2026-11-10: cards that lead on, `.kz-cards-nav`, are a series here too.)*
- In a hero, in a section's head and in a card, the actions take the place the part gives them.

**Behaviour.** None. **Component.** New: Actions, drawn with Button's recipes; Link Group stays for sites outside Konzilo.

### `type="figures"`

***Built* 2026-11-30** (issue #48; the owner settled on 2026-11-29 that key figures are a type of `list`, each item a figure).

**Markup.** Key Figures: each item a figure, the bold text it begins with the value, the rest of its words the label, and a sub-item, where it has one, the note. The label stands before the value in document order. The intro is a label. An item is drawn as it is written: one that begins with no bold as a label alone, one of a value alone with an empty label, and each further sub-item as a further note. A note is one line of text, so a list under a note would be left out, which the check refuses on the note, `note-list`.

```html
<p data-konzilo-type="label">In numbers</p>
<dl class="kz-key-figures">
  <div class="kz-key-figures-item">
    <dt data-konzilo-type="small">gardens planted</dt>
    <dd class="kz-key-figures-value" data-konzilo-type="heading-1">120</dd>
  </div>
  <div class="kz-key-figures-item">
    <dt data-konzilo-type="small">years in the trade</dt>
    <dd class="kz-key-figures-value" data-konzilo-type="heading-1">15</dd>
    <dd class="kz-key-figures-note" data-konzilo-type="small">Since the first bed in 2011.</dd>
  </div>
</dl>
```

The value and the label keep what the editor wrote in them, such as a link or emphasis, and lose the bold, which only marks the value.

**Markdown.** Each item begins with its value in bold, its label after it; a note is the item's one sub-item:

```markdown
:::list{type="figures"}

In numbers

- **120** gardens planted
- **15** years in the trade
  - Since the first bed in 2011.

:::
```

*The note is a sub-item, not a second paragraph* (the assistant's choice, 2026-11-30): the issue wrote the note as a second paragraph in the item, but the Konzilo core's reader refuses a list item with more than one paragraph, and a list with blank lines between its items, in every body (its `refusal.list-item-blocks` and `refusal.list-loose`, core 0.12.1), so that Markdown could not be published. A sub-item is what the core takes, and is how a value's and a term's own text stand under them in `values` and `description`. Where the core comes to take a second paragraph in an item, the note may be written so too.

**Read from content.** *(CSS)* As Key Figures draws them: the value first, in the heading-1 look with tabular digits, the label and the note after it, small and muted, in four columns, or two, or one, never three and one.

**Behaviour.** None. **Component.** Key Figures, as it is; the directive adds nothing to its stylesheet.

## Task lists

**Markup.** As the core's reader writes a GFM task list, untouched:

```html
<ul class="contains-task-list">
  <li class="task-list-item"><input type="checkbox" disabled> A question to answer</li>
  <li class="task-list-item"><input type="checkbox" checked disabled> One that is done</li>
</ul>
```

**Read from content.** *(CSS)* A box in place of the bullet, item by item, wherever body text stands: in a section, a card, a fact box, a tab and an article.

**Behaviour.** None. **Component.** Body Text, through `konzilo.css`, which already styles them in `.kz-body-text`.

## `cards`

**Markup.** A series is a Card Grid with the class `kz-cards`, its cards Cards. The intro stands before it as written.

```html
<div class="kz-card-grid kz-cards">
  <article class="kz-card" data-konzilo-surface="raised">                    <!-- a link as a whole -->
    <img class="kz-card-picture" src="…" alt="…">
    <p class="kz-card-eyebrow" data-konzilo-type="label">An eyebrow</p>
    <h3 class="kz-card-heading" data-konzilo-type="heading-5"><a class="kz-card-link" href="…">A heading</a></h3>
    <p class="kz-card-text" data-konzilo-type="small">Its text.</p>
  </article>
  <article class="kz-card">                                             <!-- open -->
    <h3 class="kz-card-heading" data-konzilo-type="heading-5">An office</h3>
    <p class="kz-card-text" data-konzilo-type="small">12 Example Street</p>
    <p class="kz-card-text" data-konzilo-type="small"><a href="tel:+442079460000" data-konzilo-contact="phone">+44 20 7946 0000</a></p>
    <ul>…</ul>
  </article>
  <article class="kz-card" data-konzilo-surface="tint">                       <!-- an action among cards without -->
    <h3 class="kz-card-heading" data-konzilo-type="heading-5">Something else?</h3>
    <p class="kz-card-text" data-konzilo-type="small">…</p>
    <ul class="kz-actions" role="list">…</ul>
  </article>
</div>
```

- An item's picture is `.kz-card-picture`, first in the card; its eyebrows are `.kz-card-eyebrow`; its paragraphs `.kz-card-text`; lists, actions and the rest stand as written.
- **A link as a whole:** where the heading holds a link and the card holds no other link, that link is `.kz-card-link` and the card takes `surfaceOf('link-card', ground)`.
- **An action card:** a card that holds actions, in a series where some card holds none, takes `surfaceOf('action-card', ground)`.
- **A number or an address:** a paragraph whose only content is one link, for which `contactOf(href, text)` gives a kind, carries it on the link as `data-konzilo-contact`; an address may break after its `@` and before each full stop, `<wbr>`.

**Markdown.**

```markdown
::::cards

Our plans

### [A balcony](/plans/balcony/)

![Pots on a balcony](../media/balcony.webp)

::eyebrow[Small]

Pots and a trough.

### An office

12 Example Street

[+44 20 7946 0000](tel:+442079460000)

::::
```

A card begins at its heading, and what stands before the first heading is the intro. **A card's picture and eyebrows are its own written right after its heading or right before it** (settled by the orchestrator, 2026-11-12): an editor may write them in the order the page shows them. A run of pictures and eyebrows at the end of one card, right before the next heading, is the next card's, unless it is all the card before it holds, or the next card has a picture or an eyebrow of its own after its heading. A run at the end of that card's blocks is not its own where the card after it takes it in turn, so three cards each written with its picture before its heading and its text after it each have their own picture (issue #57). A heading that is a link, where the card holds no other link, makes the card a link as a whole.

**Read from content.** *(CSS, with the contact fact and the Surfaces above.)*

- The number of cards sets the columns: two for two, three for one or three, and from four on three or four, whichever leaves the last row fuller, four where both do alike (owner, 2026-11-10). With `n` cards from four on that is three where `n` is 5, 6 or 9 more than a multiple of 12, and four otherwise, which child-count selectors read: `:has(> :nth-child(12n+5):last-child)` and so on.
- A card is open, with the design's hairline, unless it is a link as a whole, which stands on its plate and lifts on hover (owner, 2026-11-10): its heading is underlined and, where it casts a shadow, it rises a hair with its shadow following, while a mark that it leads on, such as the arrow of `type="navigation"`, stays still (owner, 2026-11-12; components.md, The owner's review of a site built with the components).
- All card series are drawn alike (owner, 2026-11-10), post lists and "Read more" too.
- A number or an address has the design's look for them; "Call us" stays an ordinary link.
- Cards in an accordion make the section denser, `.kz-accordion .kz-cards`.

**Behaviour.** None.

**Component.** Card and Card Grid. New: the class `kz-cards`, the part `.kz-card-symbol` drawn as a one-colour picture (`symbol="item"` and `symbol="heading"`) and the readings above.

### `markers` with a numbering: steps

**Markup.** Steps are a timeline, numbered from the first level of `markers`, by `markerAttributes(markers, 1, true)`. `picture` and `symbol` do not go with it.

```html
<ol class="kz-timeline" data-konzilo-numbering="decimal">
  <li class="kz-timeline-item">
    <h3 class="kz-timeline-heading" data-konzilo-type="heading-5">We talk</h3>
    <p>…</p>
  </li>
</ol>
```

**Markdown.**

```markdown
:::cards{markers="1."}

### We talk

Over coffee, about your garden.

### We plant

:::
```

**Read from content.** *(CSS)* The number stands as written, `markers="1"` 1, 2, 3 and `markers="A."` A., B., C.; the number of steps sets the columns as for cards.

**Behaviour.** None. **Component.** Timeline, moved out of "Not now" (components.md).

### `markers="heading"`: steps marked by their headings

***Built* 2026-11-30, issue #50** (settled by the owner, 2026-11-29: a timeline by years is `cards` with `markers="heading"`, each heading standing as its step's mark).

**Markup.** Steps are a timeline, as numbered steps are, with no number: each step's heading stands where its number would, as its mark, and what follows the heading is the step. The heading keeps its element and level, as the editor wrote it, so the outline and a screen reader read each mark as a heading; only its look and place are the mark's, so it takes the heading-6 recipe of the number it stands for. `picture` and `symbol` do not go with it.

```html
<ol class="kz-timeline" data-konzilo-marker="heading">
  <li class="kz-timeline-item">
    <h3 class="kz-timeline-heading" data-konzilo-type="heading-6">2011</h3>
    <p>The first bed, behind the shed.</p>
  </li>
</ol>
```

**Markdown.**

```markdown
:::cards{markers="heading"}

### 2011

The first bed, behind the shed.

### 2019

The greenhouse.

:::
```

An intro before the first heading stands before the timeline, as with numbered steps. A heading need not be a year: "Spring 2024" is a mark as it stands.

**Read from content.** *(CSS)* The heading stands on the number's plate, in its look, and the line runs from it to the step's end; a heading longer than a number makes its plate wider, and one longer than its column wraps in it. The number of steps sets the columns as for cards. In the live preview the heading and every block of the step keep their marks, as in numbered steps.

**Behaviour.** None. **Component.** Timeline, with the heading as its mark (`timeline.css`).

*The assistant's choices, 2026-11-30, for the owner to veto:* the timeline says that it is marked by its headings with `data-konzilo-marker="heading"`, not with a value of `data-konzilo-numbering`, since `markers.css` reads every numbering as a counter style; the heading takes `data-konzilo-type="heading-6"`, the number's recipe, in place of numbered steps' `heading-5`, so the mark looks as a number does; and the checks refused a step with a picture or a gallery, which the step, words under its mark, was to have no place for, as the brief asked. ***Superseded* 2026-12-14:** a picture in such a step is drawn among its words, as in a numbered step, so the check has no reason for it (The checks, above). `picture` and `symbol` are still refused, at each setting, since a step has no picture behind its text and no symbol, and each would be dropped.

### `markers` with a check or a cross, no pictures: reasons

**Markup.** Where no item has a picture and the series has neither `picture`, `symbol` nor a `type`:

```html
<ul class="kz-reasons" role="list" data-konzilo-sign="check">
  <li class="kz-reason">
    <h3 class="kz-reason-heading" data-konzilo-type="heading-5">A reason</h3>
    <p>…</p>
  </li>
</ul>
```

With pictures, the series stays cards, `<div class="kz-card-grid kz-cards" data-konzilo-sign="check">`.

**Read from content.** *(CSS)* The mark before each heading, in reasons and in signed cards alike, drawn without an image.

**Behaviour.** None. **Component.** New: Reasons.

### `type="navigation"`

**Markup.** Cards that lead on, under their label: a `<nav>` named by its label, which is the intro's first block where that is a line of text (What names the landmark, below), the series a list, every card a Card of the `link` variant whose heading's link is its only link. Words beside the link in a heading are drawn as written, and the link is still the card's. The check refuses what would keep a card from leading on as a whole: a heading with no link, `navigation-no-link`, whose card would have its arrow and lead nowhere; a heading with more than one, `navigation-heading-links`, whose further links would lie under the card's own; and a link anywhere else in the card, `navigation-further-link`, on the place that holds it, with which the card is no link as a whole, since a link cannot hold another. Drawn all the same, such a card is drawn with no link over it, whichever block holds the further link, its eyebrow, a table, a quotation's source, a footnote's mark and an embed among them, so that each link in it can be followed, and only the words of its heading lead on.

```html
<nav class="kz-cards-nav" aria-labelledby="navigation-1">
  <div class="kz-cards-label" id="navigation-1"><p data-konzilo-type="label">Where next</p></div>
  <ul class="kz-card-grid kz-cards" role="list">
    <li><article class="kz-card" data-konzilo-variant="link" data-konzilo-surface="raised">
      <h3 class="kz-card-heading" data-konzilo-type="heading-5"><a class="kz-card-link" href="…">A page</a></h3>
      <p class="kz-card-text" data-konzilo-type="small">…</p>
      <svg class="kz-icon kz-card-arrow" …>…</svg>                     <!-- iconHtml('arrow-right', 'kz-card-arrow') -->
    </article></li>
  </ul>
</nav>
```

The intro's first block is the label where it is a line of text. What else the intro holds stands in `.kz-cards-intro` between the label and the cards, drawn as written (Rules for every directive, What stands where a label is written):

```html
<nav class="kz-cards-nav" aria-labelledby="navigation-1">
  <div class="kz-cards-label" id="navigation-1"><p data-konzilo-type="label">Where next</p></div>
  <div class="kz-cards-intro"><p>…</p><ul>…</ul></div>
  <ul class="kz-card-grid kz-cards" role="list">…</ul>
</nav>
```

Without a label, where there is no intro or its first block is no line of text, such as a quotation, the `<nav>` has no `.kz-cards-label` and no `aria-labelledby`.

**What names the landmark.** A `<nav>` is a navigation landmark, and a page has the header's already, so each further one takes a name that tells them apart (APG, Landmark Regions). The label names it, by `aria-labelledby`, where the intro's first block is a line of text. Where the intro opens with anything else, a quotation, a list or a picture, there is no label to take the name from, and the `<nav>` takes an `aria-label` in the site's language, the page's context's word `seeAlso`, "See also" by default, as a table of contents with no label takes `contents`: `<nav class="kz-cards-nav" aria-label="See also">`. Before issue #78 any intro named the cards, so without this such an intro would have taken a name away (2026-12-15, after the review of the issue). With no intro at all the `<nav>` has no name, as it had none before: the issue holds cards with no intro to what 0.33.0 drew, to the byte, so naming those too is the owner's to choose (the assistant's choices, which the owner may veto: the word, the established one over a list of onward references, in Swedish *Se även*, and that cards with no intro stay as they were).

Cards that lead on take no `markers`, which the check refuses at the setting, `navigation-markers`: drawn all the same, the markers are left out with a warning, and each card is a link card (***built* 2026-11-30**, after the review of the integration branch).

**Markdown.**

```markdown
:::cards{type="navigation"}

Where next

### [Our plans](/plans/)

What each plan holds.

:::
```

**Read from content.** As for cards. **Behaviour.** None. **Component.** Card's `link` variant in Card Grid.

### `type="people"`

***Built* 2026-11-30** (issue #49; the owner settled on 2026-11-29 that people's cards are a type of `cards`, each card a person).

**Markup.** People's cards: a series as for cards, every card a Card of the `person` variant. Its picture is the portrait, its heading the name, which is never a link over the card, and its paragraphs its text, the first the role. A paragraph whose only content is one link, for which `contactOf(href, text)` gives a kind, is a contact: the contacts stand together in `.kz-card-contacts`, where the first of them is written, each an item holding its link as written, with the Icon of its kind, `mail` or `phone`, before its words, an address breaking as in a card. The intro stands before the series as written.

```html
<div class="kz-card-grid kz-cards">
  <article class="kz-card" data-konzilo-variant="person">
    <img class="kz-card-picture" src="…" alt="Anna in the greenhouse">
    <h3 class="kz-card-heading" data-konzilo-type="heading-5">Anna Lind</h3>
    <p class="kz-card-text" data-konzilo-type="small">Head gardener</p>
    <ul class="kz-card-contacts" data-konzilo-type="small">
      <li><a href="mailto:anna@example.com"><svg class="kz-icon" …>…</svg>anna@<wbr>example<wbr>.com</a></li>   <!-- iconHtml('mail') -->
      <li><a href="tel:+442079460000"><svg class="kz-icon" …>…</svg>+44 20 7946 0000</a></li>               <!-- iconHtml('phone') -->
    </ul>
  </article>
  <article class="kz-card" data-konzilo-variant="person">
    <h3 class="kz-card-heading" data-konzilo-type="heading-5">Erik Berg</h3>
    <p class="kz-card-text" data-konzilo-type="small">Designer</p>
  </article>
</div>
```

- A contact's link carries no `data-konzilo-contact`, since a person's contacts are ordinary links, not a card's key fact. A link whose words are no number or address, such as "Call Anna", stays a paragraph of the card's text.
- In the live preview each contact's item keeps its paragraph's mark; the list around them is drawn for no block and has none.
- A person's card takes no Surface: it is open, with the design's hairline, or its portrait in its place, as Card's `person` variant without one. An action card among cards without takes `surfaceOf('action-card', ground)` as in any series.

**Markdown.**

```markdown
:::cards{type="people"}

![Anna in the greenhouse](../media/anna.webp)
### Anna Lind
Head gardener

[anna@example.com](mailto:anna@example.com)

### Erik Berg
Designer
:::
```

A card's picture is its own written before its heading or after it, as for cards.

*The contacts stand where the first is written* (the assistant's choice, 2026-11-30, for the owner to veto): the issue named the contacts but not their place among a card's other paragraphs. Card's `person` variant draws them last, after the role; drawn where the editor first writes one, they stand there too in the usual case, and a paragraph written after them stays after them.

**Read from content.** *(CSS)* As Card's `person` variant draws it (components.md): the portrait cropped to a square, the name in the heading-5 look, the role and the text small and muted, and the contacts in `link`, each an ordinary link and a tab stop, its icon 0.5em before its words. The number of people sets the columns, as for cards. The portrait takes the `sizes` of the width it is drawn at, an item of a series of so many in the place it stands in, as wide as its proportions make its square crop (Pictures, above; konzilo.md, Each picture's own sizes).

**What it takes.** The series takes no `markers`, `picture` or `symbol`: the check refuses each at its setting, `people-markers`, `people-picture` and `people-symbol`, saying that it would be dropped, and drawn all the same the attributes are left out. A person's name is meant to be no link, and one that is written as a link is drawn as written, a link in the heading and not over the card, which the check has no reason for.

**Behaviour.** None. **Component.** Card's `person` variant in Card Grid, with the series' readings above.

### `picture="behind"`

**Markup.** `data-konzilo-picture="behind"` on the series; each card with a picture takes `surfaceOf('behind-card', ground)`, whatever else it is.

```html
<div class="kz-card-grid kz-cards" data-konzilo-picture="behind">
  <article class="kz-card" data-konzilo-surface="picture-dark">
    <img class="kz-card-picture" src="…" alt="…">
    <h3 class="kz-card-heading" data-konzilo-type="heading-5"><a class="kz-card-link" href="…">A heading</a></h3>
    <p class="kz-card-text" data-konzilo-type="small">…</p>
  </article>
</div>
```

**Read from content.** *(CSS)* The text on the picture, over the Surface's checked scrim. A card without a picture in the series is drawn as an ordinary card. In print a card with its picture behind is an ordinary card too, its picture above its text, cropped to 16:9 of its width as an ordinary card's is, with no scrim and in the colours of what it stands on, the page's on the page (***decided* by the owner, 2026-11-26**, issue #43; konzilo.md, A band's picture). It drops its plate, its frame, padding and shadow (the assistant's choice, the same day), and a card in a band of another colour takes that band's colours, as an ordinary card there does (the assistant's reading of "in the page's colours", awaiting the owner; konzilo.md, A band's picture).

**Behaviour.** None. **Component.** Card, with a picture Surface.

### `symbol="item"` and `symbol="heading"`

**Markup.** `data-konzilo-symbol` on the series. A card's picture is then a symbol in `.kz-card-symbol`: by the card, first in it, for `item`; in the heading, before its words, for `heading`. A card with no picture has no symbol, and is drawn as written.

```html
<div class="kz-card-grid kz-cards" data-konzilo-symbol="heading">
  <article class="kz-card">
    <h3 class="kz-card-heading" data-konzilo-type="heading-5"><span class="kz-card-symbol kz-one-color" style="--kz-one-color-shape: url(&quot;…&quot;)"><img src="…" alt=""></span>A heading</h3>
    <p class="kz-card-text" data-konzilo-type="small">…</p>
  </article>
</div>
```

The symbol is the image as the core writes it, an `<img>`, its alternative text empty, since it is decorative beside the heading that names the card. The core writes every image so, an SVG as it was uploaded and any other picture as WebP, and never inlines one. The span round it is a one-colour picture, `oneColor(source, { class: 'kz-card-symbol' })` from `src/components/one-color.js`, also exported from `@kntnt/konzilo-design/directives`: the class `kz-one-color` and the custom property `--kz-one-color-shape`, the picture's address as a CSS `url()`, which the mask reads. The address is `narrowestVersion(src, srcset)`, the narrowest version in the core's `srcset`, or its `src` where it has none, as an SVG has not (the assistant's choice, 2026-11-30, for the owner to veto, where the brief said the `src`, which is the widest version: a symbol is drawn at most about 4rem wide, which the narrowest version the core makes, 360 px by default, covers at density 3, and a photo, drawn as it is, then fetches no 1600 px version only to be told apart). Without an address, or with one relative to the page, the span is a plain `.kz-card-symbol` and the picture is drawn as its file (No inline style, above). ***Built* 2026-11-30, issue #3** (settled by the owner, 2026-11-29: one mechanism, a CSS mask, for a card's symbol and for logos, with no SVG inlined, no file of the site's media read and the core unchanged). *(Corrected 2026-11-12, then built on 2026-11-30: this said the core writes small SVG files inline, which then follow the text's colour; it writes every image as an `<img>`, so until issue #3 a symbol kept its own colours.)*

**Markdown.** Each card's picture, before or after its heading, is its symbol:

```markdown
:::cards{symbol="item"}

### Sowing

![A seed](../media/seed.svg)

When and how deep.

:::
```

**Read from content.** *(CSS)* A symbol is shown whole, with its proportions, in a box the same on every card for its place, however large its file, at the start of the box, so at its right on a page written from right to left.

A symbol is always drawn in the accent of the Surface its card stands on, in both Modes, by its own shape (the owner, 2026-11-29, issue #3; `one-color.css`). The span lays over the picture its `::before`, filled with `currentColor`, which `.kz-card-symbol` sets to `--kz-accent`, and masked by the picture: `mask-size: contain` at `--kz-one-color-position`, which the symbol sets to `left center` and, in right-to-left, `right center`, as the picture's own `object-position`. An SVG and a WebP or PNG with transparency become their shape in the accent; a picture of several colours becomes its outline in one, its details only where they are cut out of it. A picture with no transparency, such as a photo, would become a filled box, so it is drawn as it is. How it is told apart is the assistant's choice, 2026-11-30, for the owner to veto: by the picture's four corners, which the CSS reads with no script and no file of the site's media. Each corner is a mask layer of the same picture scaled to 10000% of the box's width at its own proportions, so that a corner of at most a hundredth of the picture alone covers the box, and an SVG of other proportions than the box is not letterboxed, which would make its corners transparent. Where all four corners are opaque, the `<img>` shows and the fill does not; where any of them is transparent, the fill shows and the `<img>` does not, its mask the four corners intersected and the fill's the picture less them, so the two are each other's complement and no edge of the file's colour shows beside the accent. A one-colour symbol touching all four corners of its file is so drawn as it is.

The `<img>` stays in the page as the core wrote it, its alternative text its accessible name and an empty one decorative; the fill is a pseudo-element that takes no pointer. In forced colours the fill is the system's text colour, `currentColor` with `forced-color-adjust: preserve-parent-color`, so that it inherits the colour the browser forces on the span and is not itself made `Canvas` as a background would be (`none` where a browser lacks that value; WebKit forces no colours); in print the fill prints, `print-color-adjust: exact`, since a browser leaves backgrounds out by default (the assistant's choices, 2026-11-30, for the owner to veto: the symbol in the system's text colour rather than as its file, and in print in the accent rather than as its file). The mask is fetched beside the version the `<img>` takes from its `srcset`, often the same one; a browser fetches a mask in CORS mode, so a site that served its media from another origin without CORS would show no symbol (the core serves them from the site's own). Where the `style` is refused, the masks fall back to `--kz-one-color-whole` for the picture and `--kz-one-color-none` for the fill, so the picture shows as its file and no fill does.

**Behaviour.** None. **Component.** Card. New: the part `.kz-card-symbol`, and the one-colour picture, `.kz-one-color` and `oneColor`, a class and a helper of their own, which a logo takes too (`type="logos"`, built 2026-11-30, issue #9).

## `accordion`

**Markup.** Accordion's markup, each item a `<details>` whose `<summary>` holds the item's heading, at its own level. The intro stands before it as written.

```html
<div class="kz-accordion" data-konzilo-accordion-mode="single" data-konzilo-questions>
  <details class="kz-accordion-item" name="accordion-1" open>
    <summary class="kz-accordion-summary">
      <h3 class="kz-accordion-label" data-konzilo-type="heading-6">How long does it take?</h3>
      <svg class="kz-icon kz-accordion-chevron" …>…</svg>               <!-- iconHtml('chevron-down', 'kz-accordion-chevron') -->
    </summary>
    <div class="kz-body-text kz-accordion-content">…</div>
  </details>
</div>
```

- `first="open"` writes `open` on the first item; `closed` and none write it on no item.
- `expand="one"` writes `data-konzilo-accordion-mode="single"` and one `name`, unique on the page, on every item; `many` and none write `multiple` and no `name`.
- `data-konzilo-questions` where `allQuestions` holds for the items' headings.

**Markdown.**

```markdown
:::accordion{first="open" expand="one"}

### How long does it take?

A season, from sowing to the first harvest.

### What does it cost?

Less than a dinner out.

:::
```

**Read from content.** *(CSS, with the questions fact.)* An accordion of questions is drawn as questions and answers (owner, 2026-11-10).

**Behaviour.** The browser's own: `name` keeps one open at a time, and an answer opens at once, with no animation, in every engine (the owner, 2026-11-11).

**Component.** Accordion, its FAQ look superseded above.

**Its questions in the page's structured data** (issue #65, on the core's ADR 0090). The accordion's declaration says that it holds questions and answers, `"questions": true` in `components.json`, the key the core reads on a container alone. So the core reads every accordion in a body by the two rules this package draws it by, and where every item's heading is a question it names the page an `FAQPage` beside its own type, each item a `Question`, its heading's text the question and its blocks' the answer; an accordion with a heading that is no question gives none. The editor marks nothing: what the core names is what a visitor sees drawn as questions and answers. The two rules are kept alike in both repositories, and a change to one is a change to the other:

- **Its items:** every heading at the level of the first begins an item, and what follows, up to the next, is its own; what stands before the first belongs to none (`seriesItems()` in `src/directives/items.js`, `itemsOf()` in the core's `src/format/questions.js`).
- **A question:** a heading whose text, trimmed, ends in a question mark, `?`, `？` or `؟` (`allQuestions()` in `src/directives/accordion.js`, `isQuestion()` in the core's). A heading's text is its plain text, without its anchor, which the core writes empty; a heading holds no image or footnote, which the core's rule data does not let it, so the two read the same text.

Nothing else of the package changes: the accordion's look and markup, with and without `data-konzilo-questions`, are as they were, and no other directive says it holds questions and answers (the assistant's choices, 2026-12-07, which the owner may veto).

**The standalone Accordion's questions** (issue #69, on the core's ADR 0090, from Konzilo 0.35.0). A page holds at most one `FAQPage`, with the questions of every component and directive on it, in the page's order (the owner, 2026-12-09). So `Accordion.astro` with `faq` and `items` writes no `FAQPage` of its own: it hands its questions to the core by the core's mark of a template's questions, which the core's `docs/site-design.md` names, a `<script type="application/ld+json" data-konzilo-questions>` holding an `FAQPage` of them, placed after the accordion. Once the page is drawn, the core takes every mark out and holds their questions with the body's in the page's one `FAQPage`: those of a mark drawn before the body first, then the body's, then the rest, each in the order the page shows them. A template that draws the Accordion before the page's body says so with `beforeBody`, which writes the mark's value `before-body`; without it, its questions follow the body's. Each item with a question is a `Question`, its question's text trimmed its `name` and its answer's text or HTML, as given, its `acceptedAnswer`'s `text`; an item whose question is empty is drawn but named in no `Question`, as the core's own `Questions` leaves it out; with no such item, or without `faq`, no script is written. The JSON's `<` is written `\u003c`, so no answer ends the script. Where no core takes the mark out, as in the gallery, it stays a plain `FAQPage`, the page's structured data as before. The accordion's look and markup are unchanged. A core before 0.35.0 leaves the mark where it stands, a second `FAQPage` beside its own, as the component's script was before.

The assistant's choices, 2026-12-09, which the owner may veto: the component writes the mark itself rather than through the core's `Questions.astro`, since the package imports nothing of the core's (konzilo.md, *How a site takes its design*) and the Accordion stands on pages without Konzilo; `faq` stays, its meaning now the page's one `FAQPage`; `beforeBody` is the core's name for the same choice, and a template that says nothing puts the Accordion's questions after the body's; and an item without a question is left out of the questions as the core leaves it out.

## `tabs`

**Markup.** An exclusive group of `<details>`, the first open: the intro's first block names the tabs where it is a line of text, each item's heading is a tab's `<summary>`, and what follows it the tab's panel, its headings raised a level.

```html
<div class="kz-tabs" role="group" aria-labelledby="tabs-1">
  <div class="kz-tabs-label" id="tabs-1"><p data-konzilo-type="label">Our plans</p></div>
  <details class="kz-tabs-item" name="tabs-1" open>
    <summary class="kz-tabs-tab">Small</summary>
    <div class="kz-tabs-panel">
      <div class="kz-tabs-text">…paragraphs, pictures…</div>
      <div class="kz-tabs-parts">…an accordion, a list…</div>
    </div>
  </details>
  <details class="kz-tabs-item" name="tabs-1">
    <summary class="kz-tabs-tab">Large</summary>
    <div class="kz-tabs-panel">…in order…</div>
  </details>
</div>
```

- Every `<details>` of one tabs carries the same `name`, unique on the page, so the browser keeps one open; the first carries `open`.
- What the intro holds beside its label stands in `.kz-tabs-intro`, between the label and the first tab, drawn as written: `<div class="kz-tabs-intro"><p>…</p><ul>…</ul></div>` (Rules for every directive, What stands where a label is written).
- Without a label, where there is no intro or its first block is no line of text, such as a list, there is no `.kz-tabs-label`, no `role` and no `aria-labelledby`.
- Where `panelParts` gives a grouping, the panel's blocks stand in `.kz-tabs-text` and `.kz-tabs-parts`; otherwise they stand directly in `.kz-tabs-panel`, in order.
- A tab's heading keeps its block's mark on its `<summary>`.

**Markdown.** A line of text first in the intro is the tabs' label; a heading under a tab is written a level below the tab's, and raised:

```markdown
::::tabs

Our plans

### Small

A balcony's worth of pots and seeds.

#### What you get

:::list{type="values"}

- Pots
  - Six

:::

### Large

An acre, a shed and the tools for both.

::::
```

**Read from content.** *(CSS)* Each `<details>` gives way to its summary and its `::details-content`: the summaries stand in a row that wraps, as tabs, and the open panel takes the whole line under them; in right-to-left the row runs from the right. A tab's text and its components stand in two columns (owner, 2026-11-10), where the panel has both groups; a panel of anything else keeps its order in one column. A browser without `::details-content` draws each summary over its own panel, as an accordion. In print every panel shows under its tab's name.

**The line across the tabs** (*(design)*, the owner, 2026-11-12; components.md, The owner's review of a site built with the components). The design's `tabs.rule-place` says where the rule across the whole width stands. `below`, the default: under the row of tabs, at the top of the open panel, the open tab's bar standing on it. `above`: between the label and the row of tabs, the open tab's bar lying on it, centred on the hairline, the panel following half the component gap below with no rule of its own, so a tab is drawn as a value under it is, a rule, a label and the content; each tab hangs from the rule, its corners round at its foot, and its fill under the pointer starts at the rule and leaves it whole. A row that wraps has the rule under its last line, or, above, a rule over each of its lines, across the whole width, so that an open tab on a later line has its bar on its own line (since 0.6.0, below). The lines of a row that wraps stand 0.5em apart under either choice, so the open tab's bar, at its foot or its head, lies nearer its own label than the label of a tab on the next line, and a row of one line stands as before. **The HTML is the same for both:** the generated core writes the choice on the root as `--kz-tabs-rule-place`, and `tabs.css` reads it by a style query, so a site writes nothing for it and changes nothing when the design does (the assistant's choice, as How the design reads content, above, has it for every look). A design file resolved before 0.5.0 has no `tabs`, and its tabs keep the rule below. A browser without `::details-content` reads the tabs as an accordion with the line under each tab, whichever the design chose.

**Behaviour.** The browser's own, with no script (the assistant's choice, 2026-11-10, replacing `tabs.js`, by the owner's principle). A click, Enter or Space on a tab opens it and closes the others; a click on the open tab keeps it open, while Enter or Space on it closes it, as on any disclosure. Tab moves through the tabs in document order, each followed by what its open panel holds. **Given up:** the arrow keys, Home and End between tabs and the roving `tabindex` of the ARIA tabs pattern; a screen reader hears each tab as a disclosure, expanded or collapsed, not as a tab of a tab list. A link to something in a closed panel opens it, as the browser opens any `<details>` that holds a link's target.

**Component.** Tabs, moved out of "Not now" (components.md).

## `toc`

**Markup.** A Reading Area whose Aside holds a sticky Aside Block with a following menu, and whose flow holds the items, each heading carrying its anchor. It stands in a section's body.

```html
<div class="kz-reading-area" data-konzilo-side="start" data-konzilo-stack="before">
  <div class="kz-reading-area-aside">
    <aside class="kz-aside-block" data-konzilo-sticky="true">
      <nav class="kz-toc" aria-labelledby="toc-1" data-konzilo-type="small" data-konzilo-follow>
        <p class="kz-toc-label" id="toc-1" data-konzilo-type="heading-6">In depth</p>
        <ol role="list"><li><a href="#first-part">The first part</a></li><li><a href="#second-part">The second part</a></li></ol>
        <script data-konzilo-polyfill="scroll-markers">…</script>
      </nav>
    </aside>
  </div>
  <div class="kz-reading-area-flow">
    <h3 id="first-part">The first part</h3>
    <p>…</p>
    <h3 id="second-part">The second part</h3>
    <p>…</p>
  </div>
</div>
```

The intro is the menu's label; without one, the `<nav>` takes an `aria-label` in the site's language, the page's context's word `contents`, "Contents" by default.

The `<nav>` ends with the loader of the polyfill that marks the section being read where a browser lacks CSS scroll markers (Behaviour), its text the same in every menu: `(function(){const src = "<the polyfill's address>";`, a line break, and `if (!CSS.supports('scroll-target-group: auto')) import(src);})();`. `followingMenuLoader(src)` of `components/table-of-contents.js` writes it, `components/scroll-markers-loader.js` gives it the polyfill's address as the build has it, every component that draws a following menu takes it from there, and `Toc.astro` hands it to the renderer (since 2026-11-25).

**Markdown.**

```markdown
:::toc

In depth

### The first part

Words on the first part.

### The second part

Words on the second part.

:::
```

One block before the first heading is the label, a line of text, and nothing else stands there. A paragraph, an eyebrow and small print are each such a line, drawn alike with their marks. A first block that is none of them, such as a list, a quotation or a picture, would be drawn as its words alone, and each further block would be left out, which the check refuses on that block, `label-not-paragraph` and `before-first-heading`.

**Read from content.** *(CSS)* As Reading Area and Table of Contents. `data-konzilo-side="start"` puts the menu before the text. An Aside Block that begins with a table of contents has no rule above it, so the menu's label stands level with the text (the owner, 2026-11-12).

**Behaviour.** ***Decided* by the owner (2026-11-23, the remaining question settled 2026-11-25; issue #25):** the menu stands on a rail along its links, stays in view as Reading Area keeps its Aside, and marks the link of the section being read: the link in the text colour with an accent bar on the rail (`currentColor` in forced colours), only colours, so no line moves. It looks the same in Gecko, WebKit and Chromium, in both modes and on every Surface the Aside can take.

- **Native first.** `scroll-target-group: auto` on `.kz-toc[data-konzilo-follow]` lets a browser with CSS scroll markers mark the link itself with `:target-current`, with no script: Chromium, as of 2026-11-25.
- **A polyfill where a browser lacks them**, Firefox and WebKit as of 2026-11-25. `scroll-markers-polyfill.js` loads only where `CSS.supports('scroll-target-group: auto')` is false, by the loader that ends the menu, in the package's loader pattern (`data-konzilo-polyfill`, as the header's: header.md, How it is built, Polyfills), so it passes the Konzilo core's content security policy as they do (konzilo.md). It sets `aria-current="location"` on the link and nothing else, and the CSS draws that state exactly as it draws `:target-current`. Each state stands in a rule of its own, since a browser that does not know `:target-current` drops every selector of a rule naming it. It names the feature it stands in for, and is to be deleted once every engine has scroll markers.
- **Chromium's rule, not the draft's example.** The polyfill marks the link Chromium marks, by the rule of its `ScrollMarkerChooser`: a target stands where scrolling it into view takes the page, under the scroll padding, its scroll margin counted twice, as Chromium counts it (probably a fault of Chromium's, copied so that the two agree); positions within an eighth of the window of either end of the page are spread over that eighth, so that every link can be marked, the last ones too where the page cannot scroll to their headings; and of the last target at or above the scroll position and the first less than half a window below it, the nearer is marked, so the mark moves halfway between two headings. It follows the reader both ways. `test/following-menu.test.js` holds it to Chromium's own marker at every scroll position of a page, in steps of 7 to 13 px, down and up, at three widths, and holds Firefox and WebKit to the same links, moving within a pixel of where Chromium's do.
- **No `aria-current` where the browser marks** (the owner, 2026-11-25): where the native marker works, no script runs, so only the polyfill exposes the state to assistive technology.
- **Without script**, a browser without scroll markers marks nothing: the rail and its links, as before 2026-11-23. A Table of Contents without `data-konzilo-follow` is unchanged and loads nothing.
- **Smooth scrolling.** Chromium moves the mark at once to where the scroll will end, and the polyfill moves it as the page scrolls; accepted as harmless (the owner, 2026-11-25).

***The assistant's choices, 2026-11-25:***

- **The loader is the `<nav>`'s last element.** After it, a script would be the last child of the Aside Block or of a section's body, which would change their `:last-child` margins and with them the join between adjoining bands.
- **The renderers take the loader from the component.** `renderDirective` and the page parts' `articleBody` are plain JavaScript, which cannot know the polyfill's address that Vite gives a component, so `Toc.astro` and `ArticleBody.astro` pass it in (`loader`). A page drawn by `renderDirective` without one, or by hand, is marked only where the browser has scroll markers.
- **One loader text everywhere**, written as Astro writes the header's, so the core's policy needs one hash for it, and the offline copies find the polyfill's address in it as in the header's.
- **A page that cannot scroll marks its last link**, as Chromium's source does.
- **The test page is of blocks of a fixed height**, not text, so the three engines lay it out alike and their marks can be compared to the pixel.

*Earlier:* No script (the owner's principle, 2026-11-10). The menu stands on a rail along its links and stays in view as Reading Area keeps its Aside, and nothing marks the section being read. ***Removed* by the owner, 2026-11-11, under his rule that a site behaves the same in Gecko, WebKit and Chromium:** the assistant's choice of 2026-11-10, `scroll-target-group: auto` on `.kz-toc[data-konzilo-follow]`, by which a browser with CSS scroll markers marked the link whose section was being read with `:target-current`, drawn as the rail's accent; only Chromium had them (Firefox 157 and Safari 27.2 had neither). *(Superseded by the owner, 2026-11-23, above: the scroll markers are back, and a polyfill makes the other engines mark alike, which meets the same rule.)*

**Component.** Reading Area, Aside Block and Table of Contents, which gains `data-konzilo-follow`, with no runtime but the polyfill's loader (since 2026-11-25; until then with no runtime at all). `Toc.astro` hands the renderer the loader; Table of Contents writes it itself where it follows.

## `choice`

**Markup.** An exclusive group of `<details>`, none open: the intro names the answers; each item's heading is an answer's `<summary>`, and what follows it the answer's panel, its headings raised a level. A choice is meant to offer two answers or more, and one of a single answer is drawn as that answer.

```html
<div class="kz-choice" role="group" aria-labelledby="choice-1">
  <div class="kz-choice-label" id="choice-1"><p>Do you have an account?</p></div>
  <details class="kz-choice-item" name="choice-1">
    <summary class="kz-choice-answer" data-konzilo-surface="raised">Yes</summary>
    <div class="kz-choice-panel" data-konzilo-surface="raised">…more than a form…</div>
  </details>
  <details class="kz-choice-item" name="choice-1">
    <summary class="kz-choice-answer" data-konzilo-surface="raised">No</summary>
    <div class="kz-choice-panel"><form class="konzilo-form" …>…</form></div>
  </details>
</div>
```

- Every `<details>` of one choice carries the same `name`, unique on the page; none carries `open`.
- The intro stands as written in `.kz-choice-label`; without one there is no label, no `role` and no `aria-labelledby`.
- Every answer takes `surfaceOf('choice-answer', ground)`. A panel that holds more than a form takes `surfaceOf('choice-panel', ground)`; a panel of only a form takes none. A form in an answer is drawn through its slot by the site's form (The components, Items take blocks through slots; ***built* 2026-11-30**, issue #16).

**Markdown.** The intro is the question; a heading under an answer is written a level below the answer's, and raised:

```markdown
:::choice

Do you have a garden?

### Yes

#### Then plan it

What to sow first, and when.

### No

Start with a balcony: [see the small plan](/plans/small/).

:::
```

**Read from content.** *(CSS)* The answers are big buttons side by side, each at least 14rem, none chosen beforehand, their number setting their columns so that no answer stands alone on a row: two for two or four, three for any other number, fewer where the window holds fewer at 14rem (the assistant's choice after 0.6.1, which the owner may veto; four answers fell three and one); an answer with more than a form stands on a plate (owner, 2026-11-10). The chosen answer is marked, and its panel takes the whole line under the answers. A browser without `::details-content` puts each panel under its own answer; in print every panel shows under its answer. A section holding a choice is read by rule 3.

**Behaviour.** The browser's own, with no script (the assistant's choice, 2026-11-10, replacing `choice.js`). A click, Enter or Space chooses an answer and shows its panel alone; a click on the chosen answer keeps it chosen, while Enter or Space on it closes it, as on any disclosure. A link to something in a panel chooses its answer, as the browser opens any `<details>` that holds a link's target. **Given up:** the runtime's scrolling of a panel that opened far below the window into view.

**Component.** New: Choice.

## Text with a role

### `::eyebrow`

**Markup.** A label over a heading, in the heading's group:

- in a hero's or a section's head: `<p class="kz-heading-group-eyebrow" data-konzilo-type="label">`, in the `hgroup`;
- in a card: `<p class="kz-card-eyebrow" data-konzilo-type="label">`;
- in a fact box: `<p class="kz-fact-box-label" data-konzilo-type="label">`, a plain label;
- before a heading anywhere else, such as in a panel: the eyebrows and the heading in `<hgroup class="kz-heading-group">`, as in a head;
- with no heading after it: `<p data-konzilo-type="label">`.

In a section's body, which the core draws, eyebrows right before a heading join it in `<hgroup class="kz-heading-group">` all the same, the section adding the classes (The components).

**Markdown.** Its words in brackets, on a line of their own, right before its heading:

```markdown
::eyebrow[A guide]
```

**Read from content.** None beyond its place. **Behaviour.** None. **Component.** Heading Group, Card and Fact Box.

### `::small`

**Markup.** `<p class="kz-fine-print" data-konzilo-type="small">`, where it stands.

**Markdown.**

```markdown
::small[Free for the first month, and you may stop whenever you like.]
```

**Read from content.** *(CSS)* Under a hero's actions it is their note; after a form, `form + .kz-fine-print`, it is the form's terms, standing with the form; after a choice, `.kz-choice + .kz-fine-print`, it is the terms of the forms its answers hold, standing with it (the assistant's choice, 2026-11-10: the contract named only a form).

**Behaviour.** None. **Component.** New: Fine Print.

### `::breadcrumbs`

**Markup.** Breadcrumb Navigation's markup, its steps from the core's `breadcrumbs()` and its look from `breadcrumbProps(design.resolved.breadcrumbs, …)`:

```html
<nav class="kz-breadcrumbs" aria-label="Breadcrumb" data-konzilo-type="small" data-konzilo-separator="slash" data-konzilo-home="word" data-konzilo-current="false" data-konzilo-narrow="trail">
  <ol role="list">
    <li><a href="/"><svg class="kz-icon kz-breadcrumbs-house" …>…</svg><span class="kz-breadcrumbs-label">Home</span></a></li>
    <li><span class="kz-breadcrumbs-separator" aria-hidden="true"></span><a href="/guides/"><span class="kz-breadcrumbs-label">Guides</span></a></li>
    <li><span class="kz-breadcrumbs-separator" aria-hidden="true"></span><span aria-current="page">This page</span></li>
  </ol>
</nav>
```

- The markup is Breadcrumbs.astro's, with the design's settings (components.md, How breadcrumbs show): `data-konzilo-separator`, `data-konzilo-home` and `data-konzilo-narrow` from `breadcrumbProps`, and the house, `iconHtml('house', 'kz-breadcrumbs-house')`, always first in the first step, shown only where `data-konzilo-home="icon"`, its word then kept for a screen reader. `aria-label` is the component's default, "Breadcrumb", or the same in the site's language. *(Corrected 2026-11-10: the example had "Breadcrumbs" and lacked the house and `data-konzilo-narrow`; the component, its test and the design's settings were right.)*
- The page's own level is always the last item, kept in the markup, since the narrow form, the way up one level, counts from it. `data-konzilo-current` is the design's `current`, which says whether the trail ends with the page itself, whatever the core's setting for the page's type, by which the core marks the level `hidden` for its own Breadcrumbs (***settled* 2026-11-13**, the assistant's choice: the trail is the design's to show, as components.md's How breadcrumbs show has it, and one setting of the design's, not two, decides it; until then the core's hid the level wherever it was off, which is by default).
- A trail with no step but the start page left to show is none: nothing is written, so a hidden current level needs three levels for a trail.
- The trail stands directly before the page's H1 (components.md, The H1, the trail and the hero's heading): first in the hero's text, where the editor writes it.
- Its levels are the page's context's, as the core's `breadcrumbs(entry, Astro.url)` gives them; its first step's word is the start page's name there, and its name for a screen reader the context's word `breadcrumb`.

**Markdown.**

```markdown
::breadcrumbs
```

**Read from content.** *(CSS)* `data-konzilo-current="false"` hides the last item. **Behaviour.** None. **Component.** Breadcrumb Navigation, which must count only the steps it shows when it decides there is no trail.

## `::post-list`

The core lists the posts at each build and gives them to the presentation the site declares. `cards`, `featured` and `filtered` write teaser cards: a post's teaser image, its category over its teaser headline as a label, its teaser headline as the card's only link, and its teaser text. `rows` writes the same parts and the post's date as Content Loop's rows, and the documents a post names (`presentation="rows"`, below).

```html
<article class="kz-card" data-konzilo-surface="raised">
  <img class="kz-card-picture" src="…" alt="…">
  <p class="kz-card-eyebrow" data-konzilo-type="label">A category</p>
  <h3 class="kz-card-heading" data-konzilo-type="heading-5"><a class="kz-card-link" href="…">A teaser headline</a></h3>
  <p class="kz-card-text" data-konzilo-type="small">A teaser text.</p>
</article>
```

A teaser card is a link as a whole, so it takes `surfaceOf('link-card', ground)`; a post of a type with no address is an open card, its headline no link.

- **Its parts** (the assistant's choices, 2026-11-12): the picture is the post's teaser image, else its featured image, made by Astro's `getImage()` with `srcset` and `sizes`, in the widths and with the `sizes` of where the design draws it in its presentation, by the number of posts the list draws (konzilo.md, Images, A post list's teasers; issue #39, 2026-11-26), in the place the part around the list tells the presentation as it renders the list's slot, the prop `place` (issue #47), and where none tells it, in the widest place a list stands in, the section around the list writing the `sizes` of the place it stands in (issue #44); the label is the name of its category, else its eyebrow; the headline is its teaser headline, else its main headline, else its title; the text is the core's `ownSummary()`: its excerpt, else its teaser's text, else its standfirst.
- **One post asked for** (***built* 2026-11-30**, issue #17, *decided* by the owner on 2026-11-29). A list whose `number` is 1, in `cards` or `featured`, writes `data-konzilo-number="1"` on its root, its card's heading as `heading-3`, and the card's eyebrow, heading and text together in `div.kz-card-body` after its picture. The presentation knows the number from the core's `list.number`, how many posts one page of the list asks for, which Konzilo 0.15.0 hands every presentation (***built* 2026-11-30**, issue #53): a list of `number="1"` draws so whatever it matches, one post or more. Where a core hands no `list.number`, as one before Konzilo 0.15.0, the presentation works it out from the core's `list.total` and pager: one post shown of more the list matches was asked for alone, and a list that matches one post in all, whose number nothing then tells, is drawn as before (konzilo.md, A post list's teasers, The one post a list asked for). A list that asked for more and found one in all draws so too (***built* 2026-12-02**, issue #59, the demo's triage of 2026-12-01 overruling issue #17's choice that it keep its column): nothing stands beside its teaser, so it fills its row. It found one where the core's `list.total`, every post it matches after its offset and what it leaves out, is 1, and where a core hands no total, where it shows one post on a list of one page (`foundOne()` in `teasers.js`). A lone teaser on the last of several pages of a list that asked for more, and `filtered`, keep the series' markup: the pages before it drew the series in its columns, and the last page goes on with them (*the assistant's choice*, 2026-12-02, which the owner may veto). The mark stays `data-konzilo-number="1"`, the number of posts the list draws as its whole, one asked for or one found, so a site's CSS and `seriesAt()` read it as before (*the assistant's choice*, 2026-12-02, which the owner may veto).
- **One root.** Each presentation writes one `div.kz-post-list`, with its mark in the live preview. The core's pager, where the list has pages of its own, stands last in it, after the cards or the rows, as the core's `Pager.astro` writes it, from the pager's data. A list that matches nothing writes the list's text in it, `<p>`, and nothing else.

**Markdown,** the core's own: the presentation by its name, and its options after the list's attributes:

```markdown
::post-list{type="article" number="9" presentation="filtered" filters="category topics search"}
```

### `presentation="cards"`

**Markup.**

```html
<div class="kz-post-list" data-konzilo-presentation="cards">
  <div class="kz-card-grid kz-cards">…teaser cards…</div>
</div>
```

**One post asked for.**

```html
<div class="kz-post-list" data-konzilo-presentation="cards" data-konzilo-number="1">
  <div class="kz-card-grid kz-cards">
    <article class="kz-card" data-konzilo-surface="raised">
      <img class="kz-card-picture" src="…" alt="…">
      <div class="kz-card-body">…label, <h3 class="kz-card-heading" data-konzilo-type="heading-3">…</h3>, text…</div>
    </article>
  </div>
</div>
```

**Read from content.** *(CSS)* As cards: the number sets the columns. A list that asked for one post (***built* 2026-11-30**, issue #17, *decided* by the owner on 2026-11-29) draws its teaser across the list's width: from a list of 40rem its picture stands at the start edge and its words beside it, each half the list less half the column gap, the words in the middle of the picture's height; the picture keeps its 16:9 crop, and on a Surface meets the card's frame at the start edge and the top, the card still a link as a whole; narrower, it stacks as a card as wide as the list. Beside a quotation, `body="columns"`, it so stacks in its column unless the column is 40rem or wider. The shares and the width are *the assistant's choices*, 2026-11-30, which the owner may veto. A list that asked for more and found one in all draws its teaser so too, and beside a quotation fills its column so (issue #59); a lone teaser on the last of several pages keeps its column, as every lone card does. The core's pager, `nav.konzilo-pager`, where the list has pages, stands a column gap under the cards, inside the list or right after it, as a section's body spaces its parts (fixed after 0.6.1; it stood at the component gap, close under the cards). **Behaviour.** None. **Component.** New: Post List, of Card and Card Grid.

### `presentation="featured"`

**Markup.** The latest first, its heading larger, then the next two.

```html
<div class="kz-post-list" data-konzilo-presentation="featured">
  <div class="kz-featured">
    <article class="kz-card" data-konzilo-surface="raised">…<h3 class="kz-card-heading" data-konzilo-type="heading-3">…</h3>…</article>
    <article class="kz-card" data-konzilo-surface="raised">…</article>
    <article class="kz-card" data-konzilo-surface="raised">…</article>
  </div>
</div>
```

**Read from content.** *(CSS)* The first large, the next two small beside it; any further posts follow as the small ones. A list that asked for one post, or found one in all, writes `data-konzilo-number="1"` and draws its one teaser across its width as `presentation="cards"` does, its picture beside its words from 40rem and stacked under it (issues #17 and #59). The columns follow the list's own width: one under 32rem, two from 32rem, the latest across both, and three from 50rem, the latest over two columns and two rows. The latest post's picture and the others' are made in widths and `sizes` of their own, each in the place the part around the list tells the presentation (issue #47), and where none tells it, the widest each is drawn in any place a list stands in, the section around the list writing each the `sizes` of the place it stands in (konzilo.md, Images, A post list's teasers, The place it stands in). **Behaviour.** None. **Component.** Post List.

### `presentation="rows"`

(***built* 2026-11-30**, issue #12, *settled* by the owner on 2026-11-30.) Content Loop's rows, for posts read by their facts: each post's label, its category else its eyebrow, as a card's, over its teaser headline, which is the row's link and its heading; then the post's date; then its teaser text. Pictures only where the list asks for them.

**Markup.** Content Row's list and Content Row's markup, as `ContentRow.astro` writes it from the same parts (`teaserRow()`, which a test holds to the component), so a site that styles Content Loop's rows styles these.

```html
<div class="kz-post-list" data-konzilo-presentation="rows">
  <ul class="kz-content-items kz-content-rows" role="list">
    <li class="kz-content-item">
      <article class="kz-content-row" data-konzilo-image-ratio="3:2">
        <a class="kz-content-picture" href="…" aria-hidden="true" tabindex="-1"><img src="…" srcset="…" sizes="…" alt="" …></a> <!-- with pictures="true" -->
        <div class="kz-content-body">
          <p class="kz-content-meta" data-konzilo-type="label" data-konzilo-meta="1" data-konzilo-separator="dot"><span class="kz-content-meta-item">A category</span></p>
          <h3 class="kz-content-heading" data-konzilo-type="heading-5"><a class="kz-content-link" href="…">A teaser headline</a></h3>
          <p class="kz-content-meta" data-konzilo-type="label" data-konzilo-meta="2" data-konzilo-separator="dot"><span class="kz-content-meta-item" data-konzilo-meta-kind="date"><time datetime="2026-10-05T08:00:00.000Z">5 October 2026</time></span></p>
          <p class="kz-content-text" data-konzilo-type="small">A teaser text.</p>
        </div>
      </article>
    </li>
  </ul>
</div>
```

**A report with documents, its cover and its year** (issue #45), with `pictures="true" group="year"`:

```html
<ul class="kz-content-items kz-content-rows" role="list">
  <li class="kz-content-group" data-konzilo-content-group="2026" data-konzilo-type="small"><span>2026</span></li>
  <li class="kz-content-item">
    <article class="kz-content-row" data-konzilo-image-ratio="3:2">
      <a class="kz-content-picture" href="…" aria-hidden="true" tabindex="-1" data-konzilo-cover><img src="…" srcset="…" sizes="…" alt="" …></a>
      <div class="kz-content-body">
        …the headline, the date and the teaser text, as above…
        <ul class="kz-content-documents" data-konzilo-type="small" role="list">
          <li><a class="kz-content-document" href="/documents/prospectus-2026.pdf"><span class="kz-content-document-title">Prospectus</span> <span class="kz-content-file">PDF, 2.4 MB</span></a></li>
          <li><a class="kz-content-document" href="/documents/supplement-2026.pdf"><span class="kz-content-document-title">Supplementary prospectus</span> <span class="kz-content-file">PDF, 0.8 MB</span></a></li>
        </ul>
      </div>
    </article>
  </li>
</ul>
```

- **The date** is the post's `date` as `<time datetime>`, its moment in ISO form, in the page's language's words as the core's meta line writes a date, a long date, its day in the site's time zone: in the language the page's context is given, `designPage(Astro, { language })`, the core's `publicSite(Astro.url).languageTag`, British English where it is given none, in the zone it is given, `designPage(Astro, { timeZone })`, the core's `publicSite(Astro.url).timeZone`, UTC where it is given none, and the page's context's `words.date` where a site gives one (konzilo.md, The page's context; *fixed* 2026-12-01 with issue #45: it was British English on every page that gave no `words.date`; ***built* 2026-12-02**, issue #55: it was the day in UTC, so a post at 00:30 on 5 November in Stockholm said 5 November on its page and 4 November in a row). The moment in `datetime` stays in UTC. A post without a date has no second line.
- **`pictures`**, an option the site declares as a toggle, off by default, `pictures="true"`. On, each row starts with the post's teaser picture, its teaser image else its featured image, small, linked as its heading is but hidden from a screen reader, which reads the heading, made by Astro's `getImage()` with `srcset` and `sizes` in the widths and `sizes` of where a row draws it, in the place the part around the list tells the presentation, and where none tells it, in the widest place a list stands in, the section around the list writing the `sizes` of the place it stands in, as for a card's (konzilo.md, A post list's teasers, In `rows`); a post without one gets Content Row's plate for a missing picture, `div.kz-content-picture[data-konzilo-placeholder]`. Off, a row has no picture element.
- **A post with no address** is a row with no link: its heading is text, and its picture, with `pictures`, stands in a `div`. Its documents are links all the same.
- **Its documents** (***built* 2026-12-01**, issue #45, *settled* by the owner on 2026-11-30). A post of a type with a field of the kind `document` names documents of the core's document library, and the core hands each post in a list its `documents`, in the order its type declares those fields and each lists them, each as the core's `documentOf()` gives it: its address, title, type (`PDF`), size, size as a visitor reads it (`sizeText`, `2.4 MB`), page count and cover (the core's `docs/site-design.md`). Under its teaser text a row lists them in that order, `ul.kz-content-documents`, each a link straight to its file, `a.kz-content-document`, holding its title, `span.kz-content-document-title`, and after a space its type and size in `span.kz-content-file`, `PDF, 2.4 MB`, the words the core writes after a link to a document in a body, so that the link's accessible name says it is a file. One row per post, every document an equal link, so a company's share issue reads with its prospectus and its supplements. A post that names none is drawn as before. A list of a type with no address leads straight to its documents, its headline text.
- **A document's cover.** With `pictures`, a post with no teaser picture of its own takes its first document's cover, made by Astro's `getImage()` from the cover's master, as a teaser picture is, its box marked `data-konzilo-cover`; a post with neither, or whose first document has no cover, gets the plate. A cover is drawn whole, upright at its own proportions, not cropped to the row's 3:2: as wide as a row's picture, 22% of the row, at least 5rem and at most 14rem, and as tall as its proportions make it, its page's edge a hairline inside it; and on a window of 24rem or less, where a picture stacks over its words, it stays beside them, smaller, at the column's least. Its `sizes` says that width in its place, which the section around the list writes too (konzilo.md, A post list's teasers, In `rows`).
- **`group`**, an option the site declares as a choice of one value, off by default, `group="year"` (issue #45): the rows grouped by the year of each post's date, in the site's time zone, `designPage(Astro, { timeZone })`, as the core writes a post's date, UTC where the page's context is given none (issue #55: it was UTC, so a post at 00:30 on 1 January in Stockholm stood under the year before), each year's first row after Content Loop's group label, `li.kz-content-group[data-konzilo-content-group="2026"]`, in the order the list hands them, so a list by date reads its latest year first, and one oldest first its earliest. A post without a date, which a post of the core never is, starts no label and ends none, so the next post of the same year stands under the same label. **Only a list by date is grouped** (*the assistant's choice*, 2026-12-01, after the review of #45): the core hands a presentation no order of its list, so the presentation reads it from the years, each year in the site's time zone, and a list whose years do not each stand together, as one with `order="title"`, whose years come and go, 2026, 2025, 2026, and would label a year twice, is drawn ungrouped, with a warning that names `group="year"` and the list's order. Another value draws the rows ungrouped, with a warning, and the core refuses it where the site declares the option as a choice.
- **Beyond that as the other presentations:** one root with its mark, the core's pager last, the list's text where nothing matches, and the number from the core's `list.number`; a list that asked for one post keeps its row, since a row is drawn the same whatever the number.

***The assistant's choices*** (2026-12-01, issue #45, which the owner may veto): the documents' list is `small` type, each link the link's colour, underlined under the pointer and at a keyboard's focus, its type and size the muted text and kept on one line, and pointing at a document, or a document holding the focus by any means, a mouse's click among them, no longer marks the row's heading, which the row's other links do (*fixed* after the review: a document clicked kept the focus, and the row's `:focus-within` marked the heading once the pointer left); Content Summary takes the same list as `documents`, so `ContentRow.astro` writes the row as `teaserRow()` does, which a test holds, and Content Card takes none, since a card is a link as a whole; a cover links as the headline does, to the post, and in a `div` where the post has no address; a cover takes the first document's even where a later one has one and the first has none; and Content Summary's `.kz-content-file` paragraph keeps its line of its own while the same class on a span, in a row or after a body's link to a document, stays in its line of text (it was a flex box wherever it stood, which would have broken a body's line at the core's span).

***The assistant's choices*** (2026-11-30, which the owner may veto): the option is named `pictures`, a toggle, declared as `filtered` declares `filters`; the date is the post's `date`, in the words of `words.date`, the page's context's, since the package cannot read the page's language without the core; the heading is `h3` with `heading-5`, as a card's; the label carries no `data-konzilo-meta-kind`, since it may be an eyebrow rather than a category, and the date `date`; the row writes Content Row's markup itself rather than through the component, since every presentation writes its HTML in plain JavaScript, and a test renders `ContentRow.astro` from the same parts and holds the two equal; Content Row takes a picture's `srcset`, `sizes`, `width`, `height` and `decoding` for it.

**Read from content.** *(CSS)* Content Loop's rows (`content-loop.css`): each row on its own hairline, the picture at the start, 22% of the row, at least 5rem and at most 14rem, in its 3:2 box, the words beside it, and on a window of 24rem or less the picture stacked over the words as wide as the row, but a document's cover, which stays beside them, smaller. A year's label stands over its rows, the muted small text with a hairline after it to the row's end. In a section's body no margin of body text's lists stands between the rows (fixed with this issue: `.kz-body-text li` gave Content Loop's items 0.35em above and below). **Behaviour.** None. **Component.** Post List, of Content Row.

**Markdown.**

```markdown
::post-list{type="article" number="5" presentation="rows" pictures="true"}
::post-list{type="report" number="20" presentation="rows" pictures="true" group="year"}
```

### `presentation="filtered"`

**Rows** (***decided* by the owner, 2026-11-12**, replacing one row of topics): Visitor Filters over the cards, in rows. Each taxonomy the list filters by is a row of pills, and search is a row of its own. Choices on one row are joined by OR and the rows by AND, so a topic chosen and then a search searches only within that topic. Which rows a list has is chosen where it is placed, from the taxonomies its posts' type takes and search; a site writes them in a fixed order, whatever order they were chosen in: the category, then the topics, then any other taxonomy of the site's in the order its description declares them, and search last (the order is the assistant's, from the owner's own example: Category, Topics, Search). A list placed with no rows chosen has one row of topics, as before. **A row the page settles is left out:** on a category's page the list has no category row, and on a topic's page no topic row; an author's page keeps them all, since authors are no row.

**Markup.**

```html
<div class="kz-post-list" data-konzilo-presentation="filtered">
  <form class="kz-visitor-filters" role="search" method="get" action="/search/">
    <input type="hidden" name="type" value="article">                     <!-- with a search row: what the list settles -->
    <input type="hidden" name="category" value="guides">                  <!-- and what the page settles, on a term's page -->
    <div class="kz-visitor-filter-panel">
      <fieldset class="kz-visitor-filter-group"><legend>Category</legend>
        <div class="kz-visitor-filter-toggles">
          <label class="kz-pill"><input type="checkbox" name="category" value="guides" aria-controls="posts-1" data-konzilo-match="1-1">Guides</label>
          <label class="kz-pill"><input type="checkbox" name="category" value="news" aria-controls="posts-1" data-konzilo-match="1-2">News</label>
        </div>
      </fieldset>
      <fieldset class="kz-visitor-filter-group"><legend>Topic</legend>
        <div class="kz-visitor-filter-toggles">
          <label class="kz-pill"><input type="checkbox" name="topics" value="planning" aria-controls="posts-1" data-konzilo-match="2-1">Planning</label>
          <label class="kz-pill"><input type="checkbox" name="topics" value="costs" aria-controls="posts-1" data-konzilo-match="2-2">Costs</label>
        </div>
      </fieldset>
      <div class="kz-field kz-visitor-filter-search">
        <label class="kz-field-label" for="posts-1-search">Search</label>
        <div class="kz-visitor-filter-input"><svg class="kz-icon" …>…</svg><input class="kz-field-control" id="posts-1-search" name="q" type="search"></div>
      </div>
      <button class="kz-button kz-visitor-filter-submit" type="submit" data-konzilo-variant="outline">Search</button>
    </div>
    <p class="kz-visitor-filter-count" data-konzilo-type="small">Showing 12 articles</p>
  </form>
  <div class="kz-card-grid kz-cards" id="posts-1">
    <article class="kz-card" data-konzilo-surface="raised" data-konzilo-item data-konzilo-matches="1-1 2-1 2-2">…</article>
  </div>
</div>
```

- **A row of pills** is a `fieldset.kz-visitor-filter-group` with its `legend`, the taxonomy's name in the site's language, and a `.kz-visitor-filter-toggles` of pills. A pill is a checkbox in its label, `name` the taxonomy's query key, its own name (`category`, `topics`, or a site's own taxonomy's), and `value` the term's slug, with `aria-controls` the list's `id`. Its terms are those of every post the list matches, on every page, where the core gives them (its `list`), else those of the posts on the page; the terms with the most posts first, then by name, at most 24. *(Changed 2026-11-12, with the core: a taxonomy's query key is its own name, so `topics` where the example had `topic`.)*
- **Its legend** is the page's context's word for the taxonomy, "Category", "Topic" and "Author" by default, and another taxonomy's name.
- **Keys.** A pill's `data-konzilo-match` is `g-v`: `g` the row's place among the rows of pills, from 1, and `v` the term's place in its row, from 1. A card's `data-konzilo-matches` holds the keys of all its terms, in every row, separated by spaces. `filterKeys`, `filterGroups` and `itemMatches` in `components/visitor-filters.js` give both at build, with the rows of pills as `toggles` in their order. The stylesheet knows 3 rows of 24 (`FILTER_GROUPS`, `FILTER_VALUES`).
- **The search row** is Visitor Filters' search field, `.kz-field.kz-visitor-filter-search`, its `label` the site's word for search and its field `name="q"`, last among the rows, followed by the submit button with the site's word for search. Without a search row the button is the same with the site's word for show, and the stylesheet hides it.
- **Where a search goes.** With a search row, the form's `action` is the site's search page, and the form begins with a hidden field for what the list itself settles, the posts' type as `type`, and on a term's page one for the term the page settles, by its taxonomy's query key, so that a search from a category's page searches only within that category. Without a search row the form has no hidden field and `action=""`. The search page and the type are the core's `list` where it gives them, else the page's context's `search` and `types`; a list that knows no search page leaves its search row out, saying so at the build.
- **The count** is the core's total, over every page, where it gives it ("Showing 9 of 17 articles"), else the posts on the page ("Showing 9 articles"), in the page's context's words.
- **What a page settles.** A term's page, which calls the presentation itself, gives it `settled: { taxonomy, term }`, and the core gives it the same, with `list`, from a version that has them.

**Read from content.** *(CSS)* The rows over the cards, as Visitor Filters draws them: each row of pills spans the panel, the field of the search row stands up to 30rem wide with the button beside it, as high as the field, and under it in a panel of 15rem or less. **Behaviour.** No script (the owner's principle, 2026-11-10). With no pill checked every card shows; pills checked on one row show the cards with any of them, and pills on another row narrow those to the cards with one of that row's too, by CSS alone (components.md, Visitor Filters). A search sends the form, as an ordinary GET form, to the site's search page with `q`, every checked pill and the hidden fields, which answers with the posts that match all of them; nothing filters the cards as the visitor types, which would need a script. A form of pills alone needs no "Show", so the stylesheet hides it. The count is the server's: it stands while no pill differs from how the page was sent and steps aside once one does, since nothing can count again; it is no live region. A screen-reader user hears each pill's state as a checkbox, and the cards that do not match are `display: none`, so they leave the accessibility tree and reading on finds only the matching cards. The columns stay those of all the cards while pills narrow them (cards.css). **Component.** Post List, with Visitor Filters, which takes `hidden` for the hidden fields. ***Superseded* (the assistant's choice, 2026-11-10):** the pills were submit buttons with `aria-pressed`, the form carried `data-konzilo-for`, `data-konzilo-page-size` and `data-konzilo-count-text`, the count was a polite live region, a pagination place followed it, and each card carried `data-konzilo-filter` as JSON, all for `visitor-filters.js`, which is gone; the Konzilo core writes the markup above instead.

## `::form`

**Markup.** The form as the core writes it, `form.konzilo-form` (konzilo.md), standing directly where the directive stands, with any fine print after it.

**Read from content.** *(CSS)* Rules 1 to 3 of a section read it. **Behaviour.** The core's. **Component.** `konzilo.css`, in Form's look.

## An article

An article's page is laid out by its fields, not by directives: an opening, the body with its following menu, and "Read more". The page parts `ArticleOpening`, `ArticleBody` and `ReadMore` write them, from what the template has from the core (The page parts), and a type of the site's own made like an article takes them too.

### The opening

**Markup.** A Hero, its picture the main image:

```html
<section class="kz-band kz-hero kz-article-opening" …the design's hero attributes…>
  <div class="kz-band-content kz-hero-content">
    <div class="kz-hero-text">
      <nav class="kz-breadcrumbs" …>…</nav>
      <hgroup class="kz-heading-group">
        <p class="kz-heading-group-eyebrow" data-konzilo-type="label">The eyebrow, or the category</p>
        <h1 class="kz-heading-group-heading" data-konzilo-type="heading-1">The main headline</h1>
        <p class="kz-heading-group-subheadline">The subheadline</p>
        <p class="kz-heading-group-deck" data-konzilo-type="lead">The standfirst</p>
      </hgroup>
      <p class="kz-article-meta" data-konzilo-type="small">
        <span class="kz-article-line">By <span class="kz-article-byline"><a href="/author/a-writer/"><img class="kz-portrait" data-konzilo-portrait="byline" src="…" srcset="…" sizes="1.5rem" width="…" height="…" alt loading="eager" decoding="async">A. Writer</a>, B. Writer</span> • Published <time class="kz-article-date" datetime="2026-10-10">10 October 2026</time> in <a class="kz-article-category" href="/category/guides/">Guides</a></span>
        <span class="kz-article-topics"><a class="kz-pill" href="/topic/soil/">Soil</a><a class="kz-pill" href="/topic/tools/">Tools</a></span>
      </p>
    </div>
    <div class="kz-hero-media"><img src="…" alt="…"></div>
  </div>
</section>
```

- Where the design puts the picture behind the text, the main image is the band's `<img class="kz-band-picture">` after `.kz-band-content`, with the `srcset` and `sizes` it is made with, its alt text and `loading="eager"`, as the `hero` directive draws its picture behind. Behind the text or beside it, `openingPicture()` in `parts.js` makes the main image through Astro's `getImage()` in the widths and `sizes` of a hero's picture where the design puts it, as tall as the design's hero height makes its box, by the master's proportions (konzilo.md, Images, An article's opening; issue #39, 2026-11-26).
- The headline is in up to three parts: the eyebrow above the main headline, and the subheadline under it.
- The category stands over the headline as its label, unless the article has an eyebrow.
- **The meta line** (***decided* by the owner, 2026-11-12**, in his words for an article, its own names left out, "By [the author] • Published [the date] in [the category] • [THE TOPIC]", the author's name and the category as links and the topic as a pill; replacing three spans the design parted, which did not match the sentence the core writes) is two parts in `p.kz-article-meta`:
  - `.kz-article-line`, the core's line, written by the format its type has in the site's settings (the core's ADR 0062), such as `By {authors} • Published {date} in {category}`, or the core's default, `Published on {date} in {category} by {authors}`: the format's own words as text, and each variable's value an element of its own. The authors are `span.kz-article-byline`, each author a link to the author's page where authors have pages, with the core's words between them; the published date is `time.kz-article-date` with its `datetime`; the category is `a.kz-article-category`, a link to the category's page, or a `span` where categories have no pages. A variable the format does not name, or the article lacks, is left out with its words, as the core's writer drops it. The order and the words, the bullet between "By A. Writer" and "Published" included, are the format's, the site's own.
  - `.kz-article-topics`, after the line, the article's topics, each `a.kz-pill` linking to its topic's page, in the article's order; absent where the article has none.
- **An author's portrait in the byline** (***built* 2026-12-01, issue #54**; the assistant's choices, which the owner may veto): each author whose term has an image has it before the name, inside the link to the author's page where there is one, so the picture leads there too: `img.kz-portrait[data-konzilo-portrait="byline"]`, round, 1.5rem across, about a line of the meta line's small type, in the middle of the line and 0.375rem before the name, cropped round its focal point as on the term's page (The page parts, A term's portrait). Its alt text is empty, since the name it stands before says who it is, and a screen reader so reads the line's words as before. `ArticleOpening` takes `authors`, the core's `authorsOf()`, in the byline's order, and matches each with the byline's next piece of its name, so a comma between two is never taken for one and the portraits stand in the byline's order. The line's words and the bullet the design draws are as before, since the portraits stand inside the byline. An author without an image, and every author where a template gives no `authors`, are drawn exactly as before.

**Read from content.** *(CSS)* The meta line is small and muted. The byline's and the category's links are underlined in its colour and turn the text colour under the pointer; a topic is a pill in the label style, filled in the button colours, underlined under the pointer. A bullet the design draws parts the topics from the line, staying with the line, so a wrapped meta line never starts with one, and the pills stand 0.4em apart. **Behaviour.** None. **Component.** Hero and Heading Group. New: the parts `.kz-heading-group-subheadline` and `.kz-article-meta`, with `.kz-article-line`, `.kz-article-byline`, `.kz-article-date`, `.kz-article-category` and `.kz-article-topics`, and the class `kz-article-opening`; and, with issue #54, `.kz-portrait` (`portrait.css`).

### The body and its following menu

**Markup.** A band holding a Reading Area, its Aside the following menu "In this article", its flow the body:

```html
<section class="kz-band kz-article-body">
  <div class="kz-band-content">
    <div class="kz-reading-area" data-konzilo-side="start" data-konzilo-stack="before">
      <div class="kz-reading-area-aside">
        <aside class="kz-aside-block" data-konzilo-sticky="true">
          <nav class="kz-toc" aria-labelledby="article-menu" data-konzilo-type="small" data-konzilo-follow>
            <p class="kz-toc-label" id="article-menu" data-konzilo-type="heading-6">In this article</p>
            <ol role="list"><li><a href="#a-crosshead">A crosshead</a></li><li><a href="#in-short">In short</a></li></ol>
            <script data-konzilo-polyfill="scroll-markers">…</script>
          </nav>
        </aside>
      </div>
      <div class="kz-reading-area-flow kz-body-text">
        <p>The lede…</p>
        <h2 id="a-crosshead">A crosshead</h2>
        <p class="kz-question"><strong>What did you find?</strong></p>
        <p>…</p>
        <aside class="kz-fact-box" id="in-short" data-konzilo-surface="tint">…</aside>
      </div>
    </div>
  </div>
</section>
```

- The body is a lede, the paragraphs before the first crosshead, and then sections, each a crosshead, `h2`, with what follows it. The lede is body text with no look of its own.
- The menu's stops, in document order, are every crosshead and every fact box with an `id`; its label is in the site's language. With fewer than two stops there is no menu, and no Aside (the assistant's choice, 2026-11-12, as Table of Contents writes nothing for fewer than two headings).
- **The interview's question:** a paragraph whose only content, apart from white space, is one `<strong>` carries the class `kz-question`.

**Read from content.** *(CSS)* Crossheads and the headings under them take the article's steps, which the design sets by place, so the body's headings carry no `data-konzilo-type`. A question is drawn as an interview's question.

**Behaviour.** The menu marks the section being read as `toc`'s does: by the browser's scroll markers, or by the polyfill whose loader ends the menu, which `ArticleBody.astro` hands `articleBody()` (since 2026-11-25); the Reading Area's CSS places the menu and keeps it in view. *(Changed 2026-11-25: this said only a browser's own scroll markers marked it, which none did after 2026-11-11.)*

**Component.** Reading Area, Aside Block, Table of Contents with `data-konzilo-follow` and its polyfill's loader (no runtime until 2026-11-25), Fact Box and Body Text. New: the class `kz-article-body` and the part `.kz-question`.

### "Read more"

**Markup.** A section of up to three teaser cards, chosen by the core's rule, under a heading in the site's language, and a lone main action to the rest:

```html
<section class="kz-band kz-section">
  <div class="kz-band-content">
    <header class="kz-section-head"><hgroup class="kz-heading-group"><h2 class="kz-heading-group-heading" data-konzilo-type="heading-2">Read more</h2></hgroup></header>
    <div class="kz-section-body kz-body-text">
      <div class="kz-card-grid kz-cards">…up to three teaser cards…</div>
      <ul class="kz-actions" role="list"><li><a class="kz-action" href="…" data-konzilo-main>More articles</a></li></ul>
    </div>
  </div>
</section>
```

**Read from content.** *(CSS)* As a section and its series: a lone card keeps its column, and the action shows more of the series. Each teaser's picture is made in the widths and `sizes` of an item of a series of so many across a band, where "Read more" always stands (konzilo.md, Images, A post list's teasers; issue #44). **Behaviour.** None. **Component.** Section, Cards and Actions.

## Open

- **A deck in a section with a choice.** The directive list says a paragraph is no deck where it leads to a form. The rule above also takes a choice, as the directive list's own build does, since a choice's answers usually hold forms; a section with a choice is centred as a page's end either way.
- **The trail's last level.** *Settled 2026-11-13* (`::breadcrumbs`): the design's `current` decides it; the core's setting per type governs the core's own Breadcrumbs alone.
- **"All topics".** Visitor Filters shows every card when no pill is checked and lets several be checked, so `filtered` has no "All" pill in any row, and checking two topics shows the cards of either.
- **Which rows a filtered list has** (2026-11-12). *Settled 2026-11-12:* an option of the presentation, `filters`, which a site declares in its description as a string with the control `text` (konzilo.md), and the core hands the presentation as any option: the rows' names apart by spaces, from `category`, `topics`, a site's own taxonomy's name and `search`, such as `filters="category topics search"`; the presentation writes the rows in the fixed order above whatever order they are given in.
- **More than 24 terms.** The stylesheet knows 24 keys a row (components.md, Visitor Filters), so a row of `filtered` shows the 24 terms with the most posts. Whether a site with more wants another way in is open.
- **Captions in cards.** *Settled 2026-11-25* (the owner, issue #35): a section's photo shows its caption (Rules for every directive, Pictures); a picture in a card, a hero, a section's badges or a logo band drops one without a warning, and the core's intake refuses none.
