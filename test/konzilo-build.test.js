// A Konzilo site built by the real core with this package's directives, presentations and page parts, as
// docs/spec/konzilo.md tells a site to take them: the packed tarball installed, its components registered by
// DESIGN_DIRECTIVES and DESIGN_PRESENTATIONS, its declarations and checks named in the site description, and templates
// of every kind, a page, an article, a term's page, the search page and the 404 page, as konzilo.md's own.
//
// Opt-in, since it needs the core and its dependencies: set KONZILO_CORE to a checkout of the core whose packages are
// installed, as `KONZILO_CORE=~/Projects/konzilo node --test test/konzilo-build.test.js`. Nothing here imports the core:
// the site does, as a site would, by the core's own Astro. KONZILO_BUILD_OUT names an empty folder to build the site in
// and leave there, to look at its pages, `dist/` public and `preview/` as the live preview builds them.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';
import { defaultInputs, resolve as resolveDesign, DESIGN_FORMAT } from '../src/generator/index.js';
import { MATH } from '../src/fonts/catalog.js';
import { copyFonts } from '../src/konzilo/fonts.js';
import { imageContexts } from '../src/konzilo/index.js';
import { heroPictureOf, masterWidths, pictureSizes, ratioFrom, seriesPicture, teaserPictures } from '../src/konzilo/images.js';
import { iconHtml } from '../src/directives/icons.js';
import { cardBlocks, cardsOf } from './helpers/card-blocks.js';
import { decodePng } from './helpers/ink.js';
import { encodePng } from './helpers/png.js';
import { serve } from './helpers/serve.js';
import { steady } from './helpers/settle.js';

const repo = fileURLToPath(new URL('..', import.meta.url));
const core = process.env.KONZILO_CORE ? resolve(process.env.KONZILO_CORE.replace(/^~(?=\/)/, process.env.HOME ?? '~')) : null;
const why = !core ? 'set KONZILO_CORE to a checkout of the Konzilo core with its packages installed to build a site with it'
  : !existsSync(join(core, 'node_modules/astro/bin/astro.mjs')) ? `${core} holds no installed core: run npm install there` : null;

const md = String.raw;
// The core's package, by the name a site imports it by, put together so that this file is not taken for an import of it.
const CORE = ['@kntnt', 'konzilo'].join('/');
const ELEMENTS = ['paragraph', 'heading', 'list', 'quote', 'image', 'gallery', 'post-list', 'form', 'hero', 'section', 'aside', 'list-directive', 'cards', 'accordion', 'tabs', 'toc', 'choice', 'eyebrow', 'small', 'breadcrumbs', 'inline-math', 'block-math', 'table', 'note', 'code', 'embed', 'footnotes'];
const description = {
  language: 'en_GB',
  // The site's time zone, in which a row's date and its year are reckoned (issue #55).
  timeZone: 'Europe/Stockholm',
  componentsFrom: '@kntnt/konzilo-design/directives/components.json',
  componentChecks: '@kntnt/konzilo-design/directives/checks',
  // A component of the site's own, beside the package's.
  components: { note: { label: 'Note', form: 'leaf', body: 'text' } },
  types: {
    page: { collection: 'pages', hierarchical: true, address: '/pages/{path}/', elements: ELEMENTS },
    article: { collection: 'articles', address: '/articles/{slug}/', elements: ['paragraph', 'heading', 'list', 'aside', 'image', 'gallery'] },
    // A type of the site's own whose posts name documents of the document library (issue #45).
    report: { label: 'Report', plural: 'Reports', collection: 'reports', address: '/reports/{slug}/', elements: ['paragraph'], fields: { date: {}, excerpt: {}, documents: { label: 'Documents', type: 'document', control: 'document' } } },
  },
  taxonomies: { category: { address: '/category/{slug}/' }, topics: { address: '/topic/{slug}/' } },
  search: { address: '/search/' },
  presentations: {
    cards: { label: 'Cards' },
    featured: { label: 'Featured' },
    filtered: { label: 'Filtered', options: { filters: { label: 'Filters', type: 'string', control: 'text' } } },
    rows: { label: 'Rows', options: { pictures: { label: 'Pictures', type: 'boolean', control: 'toggle' }, group: { label: 'Group', type: 'string', control: 'select', options: ['year'] } } },
  },
  images: { smallestWidth: 400, displayWidth: 1280 },
  forms: { contact: { label: 'Write to us', fields: [{ name: 'email', label: 'Email', kind: 'email', required: true }] } },
};

const PICTURE = 'garden-898a545757.webp';
// Every kind of block the core can hand a card, each in a card that leads on, with a link in it where it can hold one
// (helpers/card-blocks.js).
const CARD_BLOCKS = cardBlocks(`../media/${PICTURE}`);
const page = (title, body) => `---\ntitle: "${title}"\ndate: 2026-10-01T08:00:00Z\nmodified: 2026-10-01T08:00:00Z\n---\n\n${body}\n`;
const article = (slug, { headline, category, topics, day, body = `Words on ${slug}.`, authors = ['a-writer'] }) => [`content/articles/${slug}.md`, [
  '---', `title: "${headline}"`, `date: 2026-10-${day}T08:00:00Z`, `modified: 2026-10-${day}T08:00:00Z`,
  `image: {"src":"../media/${PICTURE}","alt":"A bed of ${slug}"}`, `headline: "${headline}"`, `standfirst: "All about ${slug}."`,
  `authors: ${JSON.stringify(authors)}`, `category: ["${category}"]`, `topics: ${JSON.stringify(topics)}`, '---', '', body, ''].join('\n')];

// An article's body: a lede, crossheads, an interview's question and a fact box with an anchor.
const SOIL = md`The lede.

## <a id="what-lies-below"></a>What lies below

**What did you find?**

That the soil was dry.

:::aside{anchor="in-short"}

### In short

- Water early.

:::

## Planting

Words on planting.`;

// The bands a template writes with Section, ValueList, Actions and SmallPrint, as a page's body writes them, for the
// build to hold the two to each other.
const BANDS = md`::::section{surface="brand"}

## Find out what your garden can do

A gardener visits and, within two weeks, [writes it down](/pages/garden/).

:::list{type="actions"}

- **[Book a visit](/pages/garden/)**
- [Ask for a reference](/pages/garden/)

:::

::::

::::section{surface="tint" anchor="newsletter"}

## One e-mail a month

The month's guides, and nothing else.

::form{name="contact"}

::small[We keep your address only to send it. Read [how](/pages/legal/).]

::::

:::list{type="values"}

- Office
  - Leeds
- Write
  - [jobs@gardens.example](mailto:jobs@gardens.example)

:::`;

// A series of three cards with pictures in a band across the content area (issue #38).
// A card's symbol drawn in the accent of each Surface by its shape (issue #3): a black one-colour SVG, the same disc as a
// WebP with transparency, and the garden's photo, which has none. Each master is named as the core names one, by the
// first ten digits of its SHA-256.
const MARK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.8"/></svg>';
const masterName = (stem, bytes, extension) => `${stem}-${createHash('sha256').update(bytes).digest('hex').slice(0, 10)}.${extension}`;
const SYMBOL_SURFACES = ['page', 'inverse', 'brand'];
const symbols = (svg, webp) => SYMBOL_SURFACES.map((surface) => md`::::section{surface="${surface}" anchor="on-${surface}"}

## Symbols on ${surface}

:::cards{symbol="item"}

### A drawn mark

![A drawn mark](../media/${svg})

### A mark with transparency

![A mark with transparency](../media/${webp})

### A photo

![A photo](../media/${PICTURE})

:::

::::`).join('\n\n');

// A hero's logo and a list's logos drawn in the text's colour of their Surface by their shape (issue #9), the design's
// default: the same marks and photo as the symbols, a hero on each Surface and one with its picture behind, as the
// default design puts it, and a list of logos on each Surface, one of them a link; and a hero and a list on each Surface
// in their own colours, by the editor's choice (issue #52).
const LOGO_SURFACES = ['page', 'inverse'];
const logos = (svg, webp) => [
  md`::::hero{surface="inverse"}

![A drawn mark](../media/${svg})

A mark on inverse.

::::`,
  md`::::hero{surface="page"}

![A mark with transparency](../media/${webp})

A mark on the page.

::::`,
  md`::::hero

![A drawn mark](../media/${svg})

A mark over a picture.

![Raised beds](../media/${PICTURE})

::::`,
  md`::::hero{surface="inverse"}

![A photo](../media/${PICTURE})

A photo on inverse.

::::`,
  // A hero's logo and a list's logos in their own colours, by the editor's choice over the design's (issue #52).
  md`::::hero{logoColors="own"}

![A drawn mark](../media/${svg})

A mark over a picture, in its own colours.

![Raised beds](../media/${PICTURE})

::::`,
  ...LOGO_SURFACES.flatMap((surface) => ['', 'own'].map((colors) => md`::::section{surface="${surface}" anchor="${colors ? `${colors}-` : ''}logos-on-${surface}"}

## Logos on ${surface}

:::list{type="logos"${colors ? ` colors="${colors}"` : ''}}

Trusted by

- ![A drawn mark](../media/${svg})
- [![A mark with transparency](../media/${webp})](/pages/garden/)
- ![A photo](../media/${PICTURE})

:::

::::`)),
].join('\n\n');

const BEDS = md`::::section

## Kinds of bed

:::cards

### Raised

![A raised bed](../media/${PICTURE})

Easy on the back.

### Sunken

![A sunken bed](../media/${PICTURE})

Holds water.

### Keyhole

![A keyhole bed](../media/${PICTURE})

Compost in the middle.

:::

::::`;

// A post list of three teasers in a band across the content area (issue #39).
const JOURNAL = md`::::section

## From the journal

::post-list{type="article" number="3" presentation="cards"}

::::`;

// Lists of one post in a band across the content area (issue #17): one asked for alone in cards and in featured, whose
// teaser stands across the row, and one that asked for three past every post but one, whose teaser keeps its column.
// Then the same of a topic only one post holds, which the core's list.number tells apart (issue #53): one asked for
// alone that matches one post, in cards and in featured, across its row; three asked for that found one, in its column.
const ONE = md`::::section

## The latest

::post-list{type="article" number="1" leaveOutShown="false" presentation="cards"}

::post-list{type="article" number="1" leaveOutShown="false" presentation="featured"}

::post-list{type="article" offset="3" number="3" leaveOutShown="false" presentation="cards"}

::post-list{type="article" include="topics:water" number="1" leaveOutShown="false" presentation="cards"}

::post-list{type="article" include="topics:water" number="1" leaveOutShown="false" presentation="featured"}

::post-list{type="article" include="topics:water" number="3" leaveOutShown="false" presentation="cards"}

::::`;

// The package's presentations, each a list with pages of its own (issue #46).
const PAGED = ['cards', 'featured', 'filtered', 'rows'];

// Lists of rows in a band across the content area (issue #12): three posts without pictures, and three with them.
const ROWS = md`::::section

## In rows

::post-list{type="article" number="3" leaveOutShown="false" presentation="rows"}

::post-list{type="article" number="3" leaveOutShown="false" presentation="rows" pictures="true"}

::::`;

// A list of reports in rows across a band, grouped by year, with pictures (issue #45): each report's documents under its
// text, and its first document's cover where it has no picture of its own.
const REPORTS = md`::::section

## Reports

::post-list{type="report" number="5" presentation="rows" pictures="true" group="year"}

::::`;
// The documents the reports name, each with its facts as the core publishes them, `documents/<slug>.json`, and a cover,
// one master of an upright page, where it has one; a notice's has none.
const DOCUMENTS = [
  ['prospectus-2026', 'Prospectus', 2418204, true],
  ['supplement-2026', 'Supplementary prospectus', 812000, true],
  ['annual-2025', 'Annual report 2025', 4100000, true],
  ['notice-2025', 'Notice', 98000, false],
];
// Each report's day, at 08:00 UTC, or its moment; the annual report's, 00:30 on 1 January 2026 in the site's zone, is
// still 2025 in UTC (issue #55).
const REPORT_POSTS = [
  ['share-issue-2026', 'Share issue 2026', '2026-05-04', ['prospectus-2026', 'supplement-2026']],
  ['annual-report-2025', 'Annual report 2025', '2025-12-31T23:30:00Z', ['annual-2025']],
  ['notice-2025', 'A notice to members', '2025-04-20', ['notice-2025']],
];

// What an item holds that only the core draws, each through its block's slot (issue #16): a form in a choice's answer,
// a post list in a card, a component of the site's own in a tab, a picture with its lightbox in an accordion's answer,
// and a form in a fact box there, which the fact box takes through a slot of its own; and a form in a card beside its
// symbol, which is drawn from the tree in the accent (issue #3).
const SLOTS = md`::::::section

:::::choice

Shall we write to you?

### Yes

::form{name="contact"}

### No

Then we will not.

:::::

:::::cards

### Latest

::post-list{type="article" number="2" presentation="cards"}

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

![A bed in the answer](../media/${PICTURE})

### A form in a fact box

::::aside

::form{name="contact"}

::::

:::::

:::::cards{symbol="item"}

### Signed up

![A mark](../media/${PICTURE})

::form{name="contact"}

:::::

::::::`;

// A page with no hero, as a legal page is written: its blocks loose at the top.
// Formulas in a page's body, in the text and as a block, which the core writes as Temml's MathML (issue #33).
const FORMULAS = md`Euler's identity, $e^{i\pi} + 1 = 0$, ties five constants together.

$$
\int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
$$

The words after it.`;

const LEGAL = md`## What we keep

What you write in a form, for ninety days.

What you do not, we do not keep.`;

// A body of plain text, as the core's body field opens one too (issue #62): headings, a list, a quote, a table with its
// caption (issue #67) and a figure.
const TEXT = md`The lede.

## Beds

Words on beds.

### Raised beds

- Water early.
- Mulch late.

> A garden is never finished.

<table>
<caption>Yields by bed</caption>
<thead>
<tr><th>Bed</th><th>Kilos</th></tr>
</thead>
<tbody>
<tr><td>Raised</td><td>40</td></tr>
</tbody>
</table>

![A bed of herbs](../media/${PICTURE})\
The herb bed in May`;

const GARDEN = md`::::hero

::breadcrumbs

::eyebrow[A guide]

Start small and let the beds widen year by year.

:::list{type="actions"}

- **[Get started](/pages/garden/)**
- [Read more](/pages/garden/)

:::

::small[Free for the first month.]

![Raised beds](../media/${PICTURE})\
A caption a hero drops.

::::

::::::section{surface="raised" anchor="plans"}

![A shed](../media/${PICTURE})\
The shed in *May*.

::eyebrow[Plans]

## Our plans

A plan for every garden, from a balcony to an acre, each with the tools it needs and the seeds for its soil.

:::::cards

### [Small](/pages/garden/)

![A balcony](../media/${PICTURE})

For a balcony.

### Large

For an acre.

[hello@gardens.example](mailto:hello@gardens.example)

:::::

::::tabs

What you get

### Tools

A spade and a fork.

#### Seeds

:::list{type="values"}

- Seeds
  - Twelve kinds
    - Sown in *spring*

:::

### Soil

Good soil.

::::

::::::

:::::section{anchor="latest"}

::eyebrow[Latest]

## From the journal

::post-list{type="article" number="3" presentation="featured"}

::post-list{type="article" presentation="filtered" filters="category topics search"}

::form{name="contact"}

::small[We answer within a day.]

:::::

:::section{anchor="courtyard" body="columns"}

## A courtyard made for growing

::post-list{type="article" number="1" leaveOutShown="false" presentation="cards"}

> We stop to see what has grown.
>
> <cite>A. Gardener, resident</cite>

:::

::::section{anchor="numbers"}

## In numbers

:::list{type="figures"}

- **120** gardens planted
- **15** years in the trade
  - Since the first bed in 2011.

:::

::::

::::section{anchor="team"}

## Our team

:::cards{type="people"}

![Anna in the greenhouse](../media/${PICTURE})
### Anna Lind
Head gardener

[anna@example.com](mailto:anna@example.com)

### Erik Berg
Designer

[+44 20 7946 0000](tel:+442079460000)

:::

::::

::::section{type="cta" surface="accent" anchor="visit"}

::eyebrow[No cost]

## Ready for the first bed?

We visit your garden at no cost.

:::list{type="actions"}

- **[Book a visit](/pages/garden/)**

:::

::::

::::section{type="cta" surface="tint" anchor="write"}

#### Rather write to us?

:::list{type="actions"}

- [Write to us](/pages/garden/)

:::

::::`;

const QUESTIONS = md`::::section

## Before you start

:::aside{anchor="in-short"}

::eyebrow[In short]

### Plant in spring

- Water early.

:::

:::accordion{first="open" expand="one"}

### How long does it take?

A season.

:::

::::

::::section{surface="tint"}

:::choice

Do you have a garden?

### Yes

Then plan it.

### No

Then start with a balcony.

:::

::::

::::section

:::toc

In depth

### Soil

Words on soil.

### Water

Words on water.

:::

::::

::::section{surface="raised"}

## How it goes

:::cards{markers="1."}

### We talk

Over coffee.

### We plant

In spring.

:::
:::cards{markers="heading"}

### 2011

The first bed, behind the shed.

### 2019

The greenhouse.

:::

:::list{type="logos"}

Trusted by

- ![A grower](../../media/${PICTURE})

:::

::::`;

let site;
before(async () => {
  if (why) return;
  site = process.env.KONZILO_BUILD_OUT ? resolve(process.env.KONZILO_BUILD_OUT) : mkdtempSync(join(tmpdir(), 'kn-konzilo-build-'));
  if (process.env.KONZILO_BUILD_OUT && existsSync(site) && readdirSync(site).length > 0) throw new Error(`KONZILO_BUILD_OUT names ${site}, which is not empty`);
  const write = (path, text) => {
    mkdirSync(dirname(join(site, path)), { recursive: true });
    writeFileSync(join(site, path), text);
  };
  // The core's packages, each linked, the core itself among them, as a site of the core's own new-site has them, and
  // this package as its tarball installs it.
  mkdirSync(join(site, 'node_modules/@kntnt'), { recursive: true });
  for (const entry of readdirSync(join(core, 'node_modules'))) {
    if (!entry.startsWith('.') && entry !== '@kntnt') symlinkSync(join(core, 'node_modules', entry), join(site, 'node_modules', entry));
  }
  symlinkSync(core, join(site, 'node_modules/@kntnt/konzilo'));
  const [{ filename }] = JSON.parse(execFileSync('npm', ['pack', '--json', '--silent', '--pack-destination', site], { cwd: repo, encoding: 'utf8' }));
  mkdirSync(join(site, 'node_modules/@kntnt/konzilo-design'));
  execFileSync('tar', ['-xzf', join(site, filename), '-C', join(site, 'node_modules/@kntnt/konzilo-design'), '--strip-components=1']);
  write('package.json', JSON.stringify({ name: 'fixture-site', private: true, type: 'module' }));
  write('astro.config.mjs', [
    `import konzilo from '${CORE}/astro';`,
    "import { DESIGN_DIRECTIVES, DESIGN_PRESENTATIONS, fromDesign } from '@kntnt/konzilo-design/konzilo';",
    '',
    "process.env.KONZILO_ORIGIN ??= 'https://www.example.com';",
    '',
    'export default {',
    "  cacheDir: './.astro-cache', vite: { cacheDir: './.astro-cache/vite' },",
    '  integrations: [konzilo({',
    "    ...await fromDesign('./design/site.design.json'),",
    `    directives: { ...DESIGN_DIRECTIVES, form: '${CORE}/astro/Form.astro', note: './src/components/Note.astro' },`,
    '    presentations: { ...DESIGN_PRESENTATIONS },',
    "    termPage: './src/components/TermPage.astro',",
    "    searchPage: './src/components/SearchPage.astro',",
    '  })],',
    "  markdown: { shikiConfig: { theme: 'css-variables' } },",
    '  devToolbar: { enabled: false },',
    '};',
    '',
  ].join('\n'));
  write('src/content.config.mjs', `import { collections as konziloCollections } from '${CORE}/astro';\n\nexport const collections = konziloCollections();\n`);
  write('site-description.json', JSON.stringify(description, null, 2));
  write('src/pages/[...page].astro', [
    '---',
    "import { render } from 'astro:content';",
    `import Body from '${CORE}/astro/Body.astro';`,
    `import { breadcrumbs } from '${CORE}/astro/breadcrumbs';`,
    `import { entryPages } from '${CORE}/astro/languages';`,
    `import { publicSite } from '${CORE}/astro';`,
    "import { designPage } from '@kntnt/konzilo-design/design-props';",
    "import PageBody from '@kntnt/konzilo-design/page-parts/PageBody.astro';",
    "import design from '../../design/site.design.json';",
    "import '@kntnt/konzilo-design/components.css';",
    `import Head from '${CORE}/astro/Head.astro';`,
    '',
    "export function getStaticPaths() { return entryPages('pages', 'page'); }",
    'const { entry, page } = Astro.props;',
    'const { Content } = await render(entry);',
    // The page's language and the site's time zone, as konzilo.md's template gives them, in which a row's date is
    // written (issues #45 and #55).
    "designPage(Astro, { design, title: entry.data.title, breadcrumbs: await breadcrumbs(entry, Astro.url), search: '/search/', language: publicSite(Astro.url).languageTag, timeZone: publicSite(Astro.url).timeZone });",
    '---',
    // The core's head, which writes the page's graph, its questions and answers among it (issue #65).
    '<html lang="en"><head><meta charset="utf-8"><Head entry={entry} page={page} /></head><body><main><PageBody><Body post={entry} page={page}><Content /></Body></PageBody></main></body></html>',
    '',
  ].join('\n'));
  write('src/pages/articles/[...article].astro', [
    '---',
    "import { getEntries, render } from 'astro:content';",
    `import Body from '${CORE}/astro/Body.astro';`,
    `import { breadcrumbs } from '${CORE}/astro/breadcrumbs';`,
    `import { authorsOf, metaLine } from '${CORE}/astro/helpers';`,
    `import { relatedPosts } from '${CORE}/astro/post-lists';`,
    "import ArticleOpening from '@kntnt/konzilo-design/page-parts/ArticleOpening.astro';",
    "import ArticleBody from '@kntnt/konzilo-design/page-parts/ArticleBody.astro';",
    "import ReadMore from '@kntnt/konzilo-design/page-parts/ReadMore.astro';",
    "import Actions from '@kntnt/konzilo-design/page-parts/Actions.astro';",
    "import Section from '@kntnt/konzilo-design/page-parts/Section.astro';",
    "import ValueList from '@kntnt/konzilo-design/page-parts/ValueList.astro';",
    "import Cards from '@kntnt/konzilo-design/presentations/Cards.astro';",
    `import { listedPosts } from '${CORE}/astro/post-lists';`,
    "import { designPage } from '@kntnt/konzilo-design/design-props';",
    "import { getCollection } from 'astro:content';",
    "import design from '../../../design/site.design.json';",
    "import '@kntnt/konzilo-design/components.css';",
    '',
    "export async function getStaticPaths() { return (await getCollection('articles')).map((entry) => ({ params: { article: entry.id }, props: { entry } })); }",
    'const { entry } = Astro.props;',
    'const { Content } = await render(entry);',
    "designPage(Astro, { design, title: entry.data.headline, breadcrumbs: await breadcrumbs(entry, Astro.url) });",
    "const topics = (await getEntries(entry.data.topics)).map((topic) => ({ name: topic.data.name, url: `/topic/${topic.id}/` }));",
    '---',
    "<html lang=\"en\"><head><meta charset=\"utf-8\"><title>{entry.data.headline}</title></head><body><main><ArticleOpening entry={entry} metaLine={await metaLine(entry, Astro.url)} authors={await authorsOf(entry)} topics={topics}><Fragment slot=\"after\"><ValueList items={[{ label: 'Office', value: 'Leeds' }, { label: 'Write', value: '<a href=\"mailto:jobs@gardens.example\">jobs@gardens.example</a>' }]} /><Actions links={[{ label: 'How to apply', href: '#planting' }]} /></Fragment></ArticleOpening><ArticleBody><Body post={entry}><Content /></Body></ArticleBody><ReadMore posts={await relatedPosts(entry)} more={{ label: 'More articles', href: '/articles/' }} surface=\"raised\" /><Section surface=\"raised\" heading=\"Other articles\"><Cards posts={await listedPosts({ type: 'article', number: 2 }, { post: entry })} options={{}} empty=\"\" /><Actions links={[{ label: 'All articles', href: '/articles/' }]} /></Section><Section surface=\"brand\" heading=\"Find out what your garden can do\" actions={[{ label: 'Book a visit', href: '/pages/garden/' }, { label: 'Ask for a reference', href: '/pages/garden/' }]}><Fragment slot=\"deck\">A gardener visits and, within two weeks, <a href=\"/pages/garden/\">writes it down</a>.</Fragment></Section></main></body></html>",
    '',
  ].join('\n'));
  write('src/components/SearchPage.astro', [
    '---',
    `import Search from '${CORE}/astro/Search.astro';`,
    `import { breadcrumbs } from '${CORE}/astro/breadcrumbs';`,
    "import TitleBand from '@kntnt/konzilo-design/page-parts/TitleBand.astro';",
    "import PageBody from '@kntnt/konzilo-design/page-parts/PageBody.astro';",
    "import ReadingArea from '@kntnt/konzilo-design/components/ReadingArea.astro';",
    "import { designPage } from '@kntnt/konzilo-design/design-props';",
    "import design from '../../design/site.design.json';",
    "import '@kntnt/konzilo-design/components.css';",
    '',
    "designPage(Astro, { design, title: 'Search', breadcrumbs: await breadcrumbs(null, Astro.url, { title: 'Search' }) });",
    '---',
    '<html lang="en"><head><meta charset="utf-8"><title>Search</title></head><body><main><TitleBand><ReadingArea side="end"><Search /></ReadingArea></TitleBand></main></body></html>',
    '',
  ].join('\n'));
  write('src/pages/404.astro', [
    '---',
    "import { render } from 'astro:content';",
    `import Body from '${CORE}/astro/Body.astro';`,
    `import { notFoundPage } from '${CORE}/astro/site-settings';`,
    "import PageBody from '@kntnt/konzilo-design/page-parts/PageBody.astro';",
    "import { designPage } from '@kntnt/konzilo-design/design-props';",
    "import design from '../../design/site.design.json';",
    "import '@kntnt/konzilo-design/components.css';",
    '',
    'const page = await notFoundPage(Astro.url);',
    'const { Content } = await render(page);',
    'designPage(Astro, { design, title: page.data.title });',
    '---',
    '<html lang="en"><head><meta charset="utf-8"><title>{page.data.title}</title></head><body><main><PageBody><Body post={page}><Content /></Body></PageBody></main></body></html>',
    '',
  ].join('\n'));
  // A page of the site's own with a Video Player and a link to another site (issue #46): the core numbers both, as on
  // any page, though the player writes a poster and a link to its file for paper.
  write('src/pages/walk.astro', [
    '---',
    "import VideoPlayer from '@kntnt/konzilo-design/components/VideoPlayer.astro';",
    "import PageBody from '@kntnt/konzilo-design/page-parts/PageBody.astro';",
    "import { designPage } from '@kntnt/konzilo-design/design-props';",
    "import design from '../../design/site.design.json';",
    "import '@kntnt/konzilo-design/components.css';",
    '',
    "designPage(Astro, { design, title: 'A garden walk' });",
    '---',
    '<html lang="en"><head><meta charset="utf-8"><title>A garden walk</title></head><body><main><PageBody title={false}><p>Read <a href="https://example.org/guide/">the guide</a>.</p><VideoPlayer title="A garden walk" poster="/walk.webp" sources={[{ src: \'/media/walk.webm\', type: \'video/webm\' }]} /></PageBody></main></body></html>',
    '',
  ].join('\n'));
  // A page of the site's own that draws the questions page with a standalone Accordion with `faq` before its body and one
  // after it, beside the body's accordion of questions (issue #69): the core holds them all in the page's one FAQPage.
  write('src/pages/asked.astro', [
    '---',
    "import { getEntry, render } from 'astro:content';",
    `import Body from '${CORE}/astro/Body.astro';`,
    `import Head from '${CORE}/astro/Head.astro';`,
    "import Accordion from '@kntnt/konzilo-design/components/Accordion.astro';",
    "import PageBody from '@kntnt/konzilo-design/page-parts/PageBody.astro';",
    "import { designPage } from '@kntnt/konzilo-design/design-props';",
    "import design from '../../design/site.design.json';",
    "import '@kntnt/konzilo-design/components.css';",
    '',
    "const entry = await getEntry('pages', 'garden/questions');",
    'const { Content } = await render(entry);',
    'designPage(Astro, { design, title: entry.data.title });',
    "const first = [{ question: 'Who plans it?', answer: '<p>We do.</p>' }];",
    "const last = [{ question: 'What does it cost?', answer: '<p>A <strong>fee</strong>.</p>' }, { question: 'Can I wait?', answer: '<p>Until spring.</p>' }];",
    '---',
    '<html lang="en"><head><meta charset="utf-8"><Head entry={entry} /></head><body><main><Accordion faq beforeBody items={first} /><PageBody><Body post={entry}><Content /></Body></PageBody><Accordion faq items={last} /></main></body></html>',
    '',
  ].join('\n'));
  write('src/components/Note.astro', '---\n// A component of the site\'s own: a note, its label as its slot.\n---\n<p class="site-note"><slot /></p>\n');
  write('src/components/TermPage.astro', [
    '---',
    `import { termPages } from '${CORE}/astro/post-lists';`,
    `import { breadcrumbs } from '${CORE}/astro/breadcrumbs';`,
    "import Filtered from '@kntnt/konzilo-design/presentations/Filtered.astro';",
    "import TermOpening from '@kntnt/konzilo-design/page-parts/TermOpening.astro';",
    "import Section from '@kntnt/konzilo-design/page-parts/Section.astro';",
    "import SmallPrint from '@kntnt/konzilo-design/page-parts/SmallPrint.astro';",
    `import Form from '${CORE}/astro/Form.astro';`,
    "import PageBody from '@kntnt/konzilo-design/page-parts/PageBody.astro';",
    "import { designPage } from '@kntnt/konzilo-design/design-props';",
    "import design from '../../design/site.design.json';",
    "import '@kntnt/konzilo-design/components.css';",
    '',
    'export async function getStaticPaths({ routePattern }) { return termPages(routePattern); }',
    'const { term, posts, pager, empty } = Astro.props;',
    "const taxonomy = { categories: 'category', topics: 'topics' }[term.collection];",
    "designPage(Astro, { design, title: term.data.name, breadcrumbs: await breadcrumbs(term, Astro.url), search: '/search/', types: { articles: { name: 'article', label: 'Article', plural: 'Articles' } } });",
    '---',
    "<html lang=\"en\"><head><meta charset=\"utf-8\"><title>{term.data.name}</title></head><body><main><TermOpening term={term} surface=\"tint\" /><PageBody title={false}><Filtered posts={posts} pager={pager} empty={empty} options={{ filters: 'category topics search' }} settled={{ taxonomy, term: term.id }} /></PageBody><Section surface=\"tint\" anchor=\"newsletter\" heading=\"One e-mail a month\" deck=\"The month's guides, and nothing else.\"><Form name=\"contact\" /><SmallPrint>We keep your address only to send it. Read <a href=\"/pages/legal/\">how</a>.</SmallPrint></Section></main></body></html>",
    '',
  ].join('\n'));
  mkdirSync(join(site, 'content/media'), { recursive: true });
  copyFileSync(join(core, 'site-template/demo-content/media/golden-harbours-and-the-harbour-898a545757.webp'), join(site, 'content/media', PICTURE));
  write('content/pages/garden.md', page('Planning a garden', GARDEN));
  write('content/pages/legal.md', page('What we keep about you', LEGAL));
  write('content/pages/text.md', page('Plain text', TEXT));
  write('content/pages/formulas.md', page('Formulas', FORMULAS));
  write('content/pages/prices.md', page('Prices', md`Our plans.

| Plan | Term | Price |
| --- | :---: | ---: |
| Small | Monthly | 1200 |
| Large | Yearly | 11 |`));
  // A table with its title, its caption, and a note under it, its source, in the form the core keeps them (issue #61); and
  // one wider than the column, with a note, whose box scrolls.
  write('content/pages/sources.md', page('Sources', md`Our yields.

<figure>
<table>
<caption>Yields by bed</caption>
<thead>
<tr><th>Bed</th><th style="text-align: right">Kilos</th></tr>
</thead>
<tbody>
<tr><td>Raised</td><td style="text-align: right">40</td></tr>
<tr><td>Sunken</td><td style="text-align: right">25</td></tr>
</tbody>
</table>
<figcaption>Source: <a href="https://example.org/survey/">the garden survey</a>, 2026</figcaption>
</figure>

Every bed, week by week.

<figure>
<table>
<thead>
<tr>${Array.from({ length: 14 }, (_, at) => `<th>Week ${at + 1}</th>`).join('')}</tr>
</thead>
<tbody>
<tr>${Array.from({ length: 14 }, (_, at) => `<td>${at * 3}</td>`).join('')}</tr>
</tbody>
</table>
<figcaption>Source: the garden survey</figcaption>
</figure>`));
  write('content/pages/bands.md', page('Bands', BANDS));
  write('content/pages/beds.md', page('Kinds of bed', BEDS));
  write('content/pages/journal.md', page('From the journal', JOURNAL));
  write('content/pages/one.md', page('The latest', ONE));
  write('content/pages/rows.md', page('In rows', ROWS));
  // A list with pages of its own in each of the package's presentations, one post a page (issue #46).
  for (const presentation of PAGED) write(`content/pages/paged-${presentation}.md`, page(`Paged ${presentation}`, md`::post-list{type="article" number="1" pages="true" presentation="${presentation}"}`));
  // The reports and their documents (issue #45): each document's PDF and facts, its cover an upright page, 1240 × 1754.
  write('content/pages/reports.md', page('Reports', REPORTS));
  const sharp = createRequire(join(core, 'package.json'))('sharp');
  const coverBytes = await sharp({ create: { width: 1240, height: 1754, channels: 3, background: { r: 247, g: 245, b: 239 } } }).webp().toBuffer();
  const coverName = masterName('cover', coverBytes, 'webp');
  writeFileSync(join(site, 'content/media', coverName), coverBytes);
  mkdirSync(join(site, 'content/documents'), { recursive: true });
  for (const [slug, title, size, cover] of DOCUMENTS) {
    const pdf = Buffer.from(`%PDF-1.4\n% ${title}\n%%EOF\n`);
    writeFileSync(join(site, `content/documents/${slug}.pdf`), pdf);
    const facts = { title, type: 'pdf', size, pages: 12, hash: createHash('sha256').update(pdf).digest('hex'), cover: cover ? { src: `../media/${coverName}`, alt: '' } : null };
    write(`content/documents/${slug}.json`, `${JSON.stringify(facts, null, 2)}\n`);
  }
  for (const [slug, title, day, documents] of REPORT_POSTS) {
    write(`content/reports/${slug}.md`, ['---', `title: "${title}"`, `date: ${day.includes('T') ? day : `${day}T08:00:00Z`}`, `excerpt: "On ${title.toLowerCase()}."`, `documents: ${JSON.stringify(documents.map((one) => `/documents/${one}.pdf`))}`, '---', '', `Words on ${slug}.`, ''].join('\n'));
  }
  // The symbols' masters: the disc as a lossless WebP with transparency, made by the core's own image library.
  const disc = encodePng(400, 400, (x, y) => ((x - 200) ** 2 + (y - 200) ** 2 < 180 ** 2 ? [0, 0, 0, 255] : [0, 0, 0, 0]));
  const webp = await createRequire(join(core, 'package.json'))('sharp')(disc).webp({ lossless: true }).toBuffer();
  const svgName = masterName('mark', MARK_SVG, 'svg');
  const webpName = masterName('clear', webp, 'webp');
  writeFileSync(join(site, 'content/media', svgName), MARK_SVG);
  writeFileSync(join(site, 'content/media', webpName), webp);
  write('content/pages/symbols.md', page('Symbols', symbols(svgName, webpName)));
  write('content/pages/logos.md', page('Logos', logos(svgName, webpName)));
  write('content/pages/slots.md', page('In the items', SLOTS));
  write('content/pages/links.md', page('Links in cards that lead on', cardsOf(CARD_BLOCKS)));
  write('content/not-found.md', '---\ntitle: "This page is not here"\n---\n\nTry the [start page](/pages/garden/).\n');
  // The core's own demo settings, which hold every group the core asks for, with the articles' meta line in a format of the
  // owner's sentence and the pictures they name.
  const settings = JSON.parse(readFileSync(join(core, 'site-template/demo-content/settings.json'), 'utf8'));
  settings.metaLine.types.article.format = 'By {authors} • Published {date} in {category}';
  // Less what this site has none of: a canvas, a setting of the demo's own, and feeds.
  for (const group of Object.values(settings)) if (group?.types) delete group.types.canvas;
  delete settings.footerText;
  delete settings.feeds;
  write('content/settings.json', JSON.stringify(settings));
  for (const media of [settings.logo?.src, settings.icon?.src].filter(Boolean)) copyFileSync(join(core, 'site-template/demo-content', media), join(site, 'content', media));
  write('content/pages/garden/questions.md', page('Questions on a garden', QUESTIONS));
  write('content/pages/garden/tools.md', page('Tools for a garden', md`::::hero

::breadcrumbs

Words.

::::`));
  for (const [path, text] of [
    article('soil', { headline: 'Know your soil', category: 'guides', topics: ['soil'], day: '05', body: SOIL }),
    article('tools', { headline: 'The right tools', category: 'guides', topics: ['tools', 'soil'], day: '04', authors: ['b-writer', 'a-writer'] }),
    article('water', { headline: 'Water early', category: 'news', topics: ['water'], day: '03', body: `Words on water.\n\n![A watering can](../media/${PICTURE})\n\nMore words on water.` }),
    article('seeds', { headline: 'Seeds that last', category: 'news', topics: ['soil'], day: '02', body: `Words on seeds.\n\n![A packet of seeds](../media/${PICTURE})\n![A tray of seedlings](../media/${PICTURE})\nA spring.` }),
  ]) write(path, text);
  for (const [path, name] of [['authors/a-writer', 'A. Writer'], ['categories/guides', 'Guides'], ['categories/news', 'News'], ['topics/soil', 'Soil'], ['topics/tools', 'Tools'], ['topics/water', 'Water']]) {
    write(`content/${path}.json`, JSON.stringify({ name, description: `On ${name.toLowerCase()}.` }));
  }
  // An author with a portrait, the term's image (issue #54), its focal point in its upper part.
  write('content/authors/b-writer.json', JSON.stringify({ name: 'B. Writer', description: 'On tools.', image: { src: `../media/${PICTURE}`, alt: 'B. Writer in the garden', focalPoint: { x: 0.5, y: 0.3 } } }));
});
after(() => { if (site && !process.env.KONZILO_BUILD_OUT) rmSync(site, { recursive: true, force: true }); });


// The site built into `out`, with the build's environment.
function build(out, environment = {}) {
  const inputs = defaultInputs();
  const designFile = join(site, 'design/site.design.json');
  if (!existsSync(designFile)) {
    mkdirSync(dirname(designFile), { recursive: true });
    return resolveDesign(inputs).then(async (resolved) => {
      writeFileSync(designFile, JSON.stringify({ format: DESIGN_FORMAT, inputs, project: { name: 'Example Gardens' }, resolved }));
      // Every design takes its fonts folder, for the formulas' font, copied from this repository as a site's is.
      await copyFonts(designFile, join(site, 'design/fonts'));
      return build(out, environment);
    });
  }
  const built = spawnSync(process.execPath, [join(core, 'node_modules/astro/bin/astro.mjs'), 'build', '--outDir', out], {
    cwd: site, encoding: 'utf8',
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', ASTRO_DISABLE_UPDATE_CHECK: 'true', KONZILO_ORIGIN: 'https://www.example.com', ...environment },
  });
  return Promise.resolve({ status: built.status, output: `${built.stdout}\n${built.stderr}`, page: (path) => readFileSync(join(site, out, path, 'index.html'), 'utf8') });
}
// A page's main content, without the numbers and the list of addresses the core writes for paper from its release 0.20.0
// (its ADR 0085), which konzilo.css draws and test/print.test.js holds: what the tests below compare is the screen's.
const main = (html) => /<main>([\s\S]*)<\/main>/.exec(html)[1].replace(/<span class="konzilo-link-note" data-konzilo-print>\[\d+\]<\/span>/g, '').replace(/<div class="konzilo-link-notes" data-konzilo-print>[\s\S]*?<\/div>/g, '');

test('a site built by the core draws every directive with the package\'s components, a section\'s post lists and form in its body, and every template its page parts', { skip: why ?? false, timeout: 600000 }, async () => {
  const built = await build('dist');
  assert.equal(built.status, 0, built.output);
  assert.doesNotMatch(built.output, /@kntnt\/konzilo-design:/, 'no part warns');
  const html = main(built.page('pages/garden'));
  assert.doesNotMatch(html, /content="\[object Object\]"|data-directive=/, 'every directive drawn, none given its tree as an attribute');
  const courtyard = /<section class="kn-band kn-section" id="courtyard" data-kn-body="columns">[\s\S]*?<\/section>/.exec(html)?.[0];
  assert.ok(courtyard, 'the section takes body="columns" through the core');
  assert.match(courtyard, /<div class="kn-section-body kn-body-text"><div class="kn-post-list" data-kn-presentation="cards" data-kn-number="1">[\s\S]*?<article class="kn-card"[\s\S]*?<\/div>\s*<blockquote>\s*<p>We stop to see what has grown\.<\/p>\s*<p><cite>A\. Gardener, resident<\/cite><\/p>\s*<\/blockquote>/);
  // The hero: the trail, the post's title, the eyebrow, deck, actions, small print and the picture behind, as the
  // default design has it. The trail ends with the page itself, as the design's `current` says, though the core's setting
  // for the type, off by default, marks the level hidden.
  assert.match(html, /^<section class="kn-band kn-hero" data-kn-surface="picture-dark"[^>]*><div class="kn-band-content kn-hero-content"><div class="kn-hero-text"><nav class="kn-breadcrumbs"[^>]* data-kn-current="true"[^>]*>.*?<span aria-current="page">Planning a garden<\/span><\/li><\/ol><\/nav><hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">A guide<\/p><h1 class="kn-heading-group-heading" data-kn-type="heading-1">Planning a garden<\/h1><p class="kn-heading-group-deck" data-kn-type="lead">Start small/s);
  assert.match(html, /<ul class="kn-actions" role="list"><li><a class="kn-action" href="\/pages\/garden\/" data-kn-main>Get started<\/a><\/li>/);
  // Its picture behind is an <img> after its content, with the core's srcset, the band's sizes and its own alt text.
  const hero = /^<section class="kn-band kn-hero"[\s\S]*?<\/section>/.exec(html)[0];
  assert.doesNotMatch(hero, /^<section[^>]*\sstyle=/);
  const behind = /<\/div><\/div><img class="kn-band-picture" ([^>]*)><\/section>$/.exec(hero)?.[1];
  assert.ok(behind, 'the band\'s last child');
  // Its sizes the band's, as wide as half the window's height makes a picture of 16:10 where that is wider than the window.
  for (const attribute of [/\bsrc="\/_astro\/[^"]+\.webp"/, /\bsrcset="[^"]+ \d+w"/, /\bsizes="max\(100vw, 80vh\)"/, /\balt="Raised beds"/, /\bloading="eager"/]) assert.match(behind, attribute);
  // The core's image service made the pictures, and the components keep what it wrote.
  assert.match(html, /<img class="kn-section-picture" src="\/_astro\/[^"]+\.webp" alt="A shed"[^>]* width="\d+" height="\d+"/);
  // A section's photo keeps its caption under it; a hero's picture drops its own, with no warning (issue #35).
  assert.match(html, /<div class="kn-section-media"><figure class="kn-section-figure"><img class="kn-section-picture"[^>]*><figcaption class="kn-section-caption" data-kn-type="small">The shed in <em>May<\/em>\.<\/figcaption><\/figure><\/div>/);
  assert.doesNotMatch(html, /A caption a hero drops/);
  // The section of plans: its head drawn from the tree, cards and tabs in its body.
  const plans = /<section class="kn-band kn-section" id="plans" data-kn-surface="raised">[\s\S]*?<\/section>/.exec(html)[0];
  assert.match(plans, /<header class="kn-section-head"><hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">Plans<\/p><h2 class="kn-heading-group-heading" data-kn-type="heading-2" id="our-plans">Our plans<\/h2><p class="kn-heading-group-deck" data-kn-type="lead" data-kn-deck="long">/);
  assert.match(plans, /<div class="kn-section-body kn-body-text"><div class="kn-card-grid kn-cards"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture"[^>]*alt="A balcony"[^>]*><h3 class="kn-card-heading" data-kn-type="heading-5" id="small"><a class="kn-card-link" href="\/pages\/garden\/">Small<\/a><\/h3>/);
  assert.match(plans, /data-kn-contact="email">hello@<wbr>gardens<wbr>\.example<\/a>/);
  assert.match(plans, /<div class="kn-tabs" role="group" aria-labelledby="tabs-1">.*<h3 id="seeds">Seeds<\/h3>.*<dl class="kn-value-list">/s);
  // A list under a value passes the core's intake and is drawn inside the value, after its own words (issue #77).
  assert.match(plans, /<dd class="kn-value-list-value">Twelve kinds<ul>\s*<li>Sown in <em>spring<\/em><\/li>\s*<\/ul><\/dd>/);
  // Key figures in a section's body, as :::list{type="figures"} writes them (issue #48).
  const numbers = /<section class="kn-band kn-section" id="numbers">[\s\S]*?<\/section>/.exec(html)[0];
  assert.match(numbers.replace(/>\s+</g, '><'), /<div class="kn-section-body kn-body-text"><dl class="kn-key-figures"><div class="kn-key-figures-item"><dt data-kn-type="small">gardens planted<\/dt><dd class="kn-key-figures-value" data-kn-type="heading-1">120<\/dd><\/div><div class="kn-key-figures-item"><dt data-kn-type="small">years in the trade<\/dt><dd class="kn-key-figures-value" data-kn-type="heading-1">15<\/dd><dd class="kn-key-figures-note" data-kn-type="small">Since the first bed in 2011\.<\/dd><\/div><\/dl><\/div>/);
  // People's cards in a section's body, as :::cards{type="people"} writes them, the portrait at the sizes of its square
  // crop in a series of two across a band (issue #49).
  const team = /<section class="kn-band kn-section" id="team">[\s\S]*?<\/section>/.exec(html)[0].replace(/>\s+</g, '><');
  const icon = (name) => iconHtml(name).replace(/>\s+</g, '><').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.match(team, new RegExp(`<div class="kn-section-body kn-body-text"><div class="kn-card-grid kn-cards"><article class="kn-card" data-kn-variant="person"><img class="kn-card-picture" src="/_astro/[^"]+"[^>]*alt="Anna in the greenhouse"[^>]*><h3 class="kn-card-heading" data-kn-type="heading-5" id="anna-lind">Anna Lind</h3><p class="kn-card-text" data-kn-type="small">Head gardener</p><ul class="kn-card-contacts" data-kn-type="small"><li><a href="mailto:anna@example\\.com">${icon('mail')}anna@<wbr>example<wbr>\\.com</a></li></ul></article><article class="kn-card" data-kn-variant="person"><h3 class="kn-card-heading" data-kn-type="heading-5" id="erik-berg">Erik Berg</h3><p class="kn-card-text" data-kn-type="small">Designer</p><ul class="kn-card-contacts" data-kn-type="small"><li><a href="tel:\\+442079460000">${icon('phone')}\\+44 20 7946 0000</a></li></ul></article></div></div>`));
  const gardenDesign = JSON.parse(readFileSync(join(site, 'design/site.design.json'), 'utf8')).resolved;
  assert.match(/<img class="kn-card-picture"[^>]*>/.exec(team)[0], /\bsrcset="[^"]+ \d+w"/, 'the portrait keeps the core\'s versions');
  assert.equal(attributeOf(/<img class="kn-card-picture"[^>]*>/.exec(team)[0], 'sizes'), seriesPicture(gardenDesign, 2, { ratio: 1.6, person: true, place: 'across' }).sizes, 'a portrait\'s sizes, its square crop in a series of two across a band');
  // A call to action in the body, as CTA Band draws it (issue #51).
  const visit = /<section class="kn-band kn-cta-band" id="visit"[\s\S]*?<\/section>/.exec(html)[0];
  assert.equal(visit.replace(/>\s+</g, '><'), '<section class="kn-band kn-cta-band" id="visit" data-kn-surface="accent"><div class="kn-band-content kn-cta-band-content"><div class="kn-cta-band-text"><hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">No cost</p><h2 class="kn-heading-group-heading" data-kn-type="heading-3" id="ready-for-the-first-bed">Ready for the first bed?</h2></hgroup><p>We visit your garden at no cost.</p></div><div class="kn-cta-band-actions"><ul class="kn-actions" role="list"><li><a class="kn-action" href="/pages/garden/" data-kn-main>Book a visit</a></li></ul></div></div></section>');
  // Its heading at the level it is written, drawn as the band's heading all the same.
  const write = /<section class="kn-band kn-cta-band" id="write"[\s\S]*?<\/section>/.exec(html)[0];
  assert.equal(write.replace(/>\s+</g, '><'), '<section class="kn-band kn-cta-band" id="write" data-kn-surface="tint"><div class="kn-band-content kn-cta-band-content"><div class="kn-cta-band-text"><hgroup class="kn-heading-group"><h4 class="kn-heading-group-heading" data-kn-type="heading-3" id="rather-write-to-us">Rather write to us?</h4></hgroup></div><div class="kn-cta-band-actions"><ul class="kn-actions" role="list"><li><a class="kn-action" href="/pages/garden/">Write to us</a></li></ul></div></div></section>');
  // The latest: the presentations and the core's form in the section's body, each where it was written.
  const latest = /<section class="kn-band kn-section" id="latest">[\s\S]*?<\/section>/.exec(html)[0];
  assert.match(latest, /<header class="kn-section-head"><hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">Latest<\/p><h2[^>]*>From the journal<\/h2><\/hgroup><\/header><div class="kn-section-body kn-body-text"><div class="kn-post-list" data-kn-presentation="featured"><div class="kn-featured"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture" src="\/_astro\/[^"]+" srcset="[^"]+"[^>]*><p class="kn-card-eyebrow" data-kn-type="label">Guides<\/p><h3 class="kn-card-heading" data-kn-type="heading-3"><a class="kn-card-link" href="\/articles\/soil\/">Know your soil<\/a><\/h3><p class="kn-card-text" data-kn-type="small">All about soil\.<\/p>/);
  assert.match(latest, /<div class="kn-post-list" data-kn-presentation="filtered"><form class="kn-visitor-filters" role="search" method="get" action="\/search\/"><input type="hidden" name="type" value="article"><div class="kn-visitor-filter-panel"><fieldset class="kn-visitor-filter-group"><legend>Category<\/legend>.*value="news".*<legend>Topic<\/legend>.*value="soil"/s);
  assert.match(latest, /<\/div><\/div>\s*<form class="konzilo-form[^"]*"[\s\S]*<\/form>\s*<p class="kn-fine-print" data-kn-type="small">We answer within a day\.<\/p><\/div><\/div><\/section>$/);
  // A list that asked for one post draws its teaser across its row, its words together beside its picture, in cards and
  // featured (issue #17); and so does one that asked for three and found one (issue #59).
  const one = main(built.page('pages/one')).replace(/>\s+</g, '><');
  for (const [presentation, grid] of [['cards', 'kn-card-grid kn-cards'], ['featured', 'kn-featured']]) {
    assert.match(one, new RegExp(`<div class="kn-post-list" data-kn-presentation="${presentation}" data-kn-number="1"><div class="${grid}"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture"[^>]*><div class="kn-card-body"><p class="kn-card-eyebrow" data-kn-type="label">Guides</p><h3 class="kn-card-heading" data-kn-type="heading-3"><a class="kn-card-link" href="/articles/soil/">Know your soil</a></h3><p class="kn-card-text" data-kn-type="small">All about soil\\.</p></div></article></div></div>`), presentation);
  }
  assert.match(one, /<div class="kn-post-list" data-kn-presentation="cards" data-kn-number="1"><div class="kn-card-grid kn-cards"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture"[^>]*><div class="kn-card-body"><p class="kn-card-eyebrow" data-kn-type="label">News<\/p><h3 class="kn-card-heading" data-kn-type="heading-3"><a class="kn-card-link" href="\/articles\/seeds\/">Seeds that last<\/a>/);
  // Of a topic only one post holds (issue #53): one asked for alone that matches one post across its row in cards and
  // featured, and three asked for that found it across its row too (issue #59).
  for (const [presentation, grid] of [['cards', 'kn-card-grid kn-cards'], ['featured', 'kn-featured']]) {
    assert.match(one, new RegExp(`<div class="kn-post-list" data-kn-presentation="${presentation}" data-kn-number="1"><div class="${grid}"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture"[^>]*><div class="kn-card-body"><p class="kn-card-eyebrow" data-kn-type="label">News</p><h3 class="kn-card-heading" data-kn-type="heading-3"><a class="kn-card-link" href="/articles/water/">Water early</a></h3>`), `${presentation} of the one post a topic holds`);
  }
  assert.equal(one.match(/<div class="kn-post-list" data-kn-presentation="cards" data-kn-number="1"><div class="kn-card-grid kn-cards"><article class="kn-card" data-kn-surface="raised"><img class="kn-card-picture"[^>]*><div class="kn-card-body"><p class="kn-card-eyebrow" data-kn-type="label">News<\/p><h3 class="kn-card-heading" data-kn-type="heading-3"><a class="kn-card-link" href="\/articles\/water\/">Water early<\/a>/g)?.length, 2, 'cards of one asked for alone, and of three that found one');
  // Rows, in Content Row's markup: the label, the headline as the row's link, the date as the core's meta line writes
  // it, and the teaser text; with pictures, each row's teaser picture first, linked and hidden from a screen reader
  // (issue #12).
  const rows = main(built.page('pages/rows')).replace(/>\s+</g, '><');
  const row = (picture) => `<li class="kn-content-item"><article class="kn-content-row" data-kn-image-ratio="3:2">${picture}<div class="kn-content-body"><p class="kn-content-meta" data-kn-type="label" data-kn-meta="1" data-kn-separator="dot"><span class="kn-content-meta-item">Guides</span></p><h3 class="kn-content-heading" data-kn-type="heading-5"><a class="kn-content-link" href="/articles/soil/">Know your soil</a></h3><p class="kn-content-meta" data-kn-type="label" data-kn-meta="2" data-kn-separator="dot"><span class="kn-content-meta-item" data-kn-meta-kind="date"><time datetime="2026-10-05T08:00:00.000Z">5 October 2026</time></span></p><p class="kn-content-text" data-kn-type="small">All about soil\\.</p></div></article></li>`;
  assert.match(rows, new RegExp(`<div class="kn-section-body kn-body-text"><div class="kn-post-list" data-kn-presentation="rows"><ul class="kn-content-items kn-content-rows" role="list">${row('')}(<li class="kn-content-item"><article class="kn-content-row"(?:(?!kn-content-picture).)*?</li>){2}</ul></div>`));
  assert.match(rows, new RegExp(`<div class="kn-post-list" data-kn-presentation="rows"><ul class="kn-content-items kn-content-rows" role="list">${row('<a class="kn-content-picture" href="/articles/soil/" aria-hidden="true" tabindex="-1"><img src="/_astro/[^"]+" srcset="[^"]+" sizes="[^"]+" width="\\d+" height="\\d+" alt loading="lazy" decoding="async"></a>')}`));
  // Reports in rows, grouped by year, each with the documents the core hands with it, each a link straight to its file
  // with its title, type and size, and its first document's cover where it has no picture, linked as its headline is,
  // or the plate where its first document has none (issue #45).
  const reports = main(built.page('pages/reports')).replace(/>\s+</g, '><');
  const space = '(?:\u00a0|&nbsp;|&#160;)';
  const documentLink = (slug, title, size) => `<li><a class="kn-content-document" href="/documents/${slug}.pdf"><span class="kn-content-document-title">${title}</span><span class="kn-content-file">PDF, ${size.replace('.', '\\.').replace(' ', space)}</span></a></li>`;
  const coverOf = (slug) => `<a class="kn-content-picture" href="/reports/${slug}/" aria-hidden="true" tabindex="-1" data-kn-cover><img src="/_astro/[^"]+" srcset="[^"]+" sizes="[^"]+" width="\\d+" height="\\d+" alt loading="lazy" decoding="async"></a>`;
  const report = (slug, title, picture, links) => `<li class="kn-content-item"><article class="kn-content-row" data-kn-image-ratio="3:2">${picture}<div class="kn-content-body"><h3 class="kn-content-heading" data-kn-type="heading-5"><a class="kn-content-link" href="/reports/${slug}/">${title}</a></h3><p class="kn-content-meta"[^>]*><span class="kn-content-meta-item" data-kn-meta-kind="date"><time datetime="[^"]+">[^<]+</time></span></p><p class="kn-content-text" data-kn-type="small">On ${title.toLowerCase()}\\.</p><ul class="kn-content-documents" data-kn-type="small" role="list">${links.join('')}</ul></div></article></li>`;
  const year = (label) => `<li class="kn-content-group" data-kn-content-group="${label}" data-kn-type="small"><span>${label}</span></li>`;
  assert.match(reports, new RegExp(`<div class="kn-post-list" data-kn-presentation="rows"><ul class="kn-content-items kn-content-rows" role="list">${year(2026)}`
    + report('share-issue-2026', 'Share issue 2026', coverOf('share-issue-2026'), [documentLink('prospectus-2026', 'Prospectus', '2.4 MB'), documentLink('supplement-2026', 'Supplementary prospectus', '812 kB')])
    + report('annual-report-2025', 'Annual report 2025', coverOf('annual-report-2025'), [documentLink('annual-2025', 'Annual report 2025', '4.1 MB')])
    + year(2025)
    + report('notice-2025', 'A notice to members', '<div class="kn-content-picture" data-kn-placeholder aria-hidden="true"></div>', [documentLink('notice-2025', 'Notice', '98 kB')])
    + '</ul></div>'), reports);
  // The annual report's moment, 23:30 on 31 December 2025 in UTC, is its day in the site's zone, 1 January 2026, under
  // 2026 above (issue #55).
  assert.match(reports, /<a class="kn-content-link" href="\/reports\/annual-report-2025\/">Annual report 2025<\/a>.*?<time datetime="2025-12-31T23:30:00\.000Z">1 January 2026<\/time>/);
  // The type and size stand a space after the title, inside the link, so that its accessible name reads them.
  assert.equal((built.page('pages/reports').match(/<\/span> <span class="kn-content-file">/g) ?? []).length, 4);
  // Each link leads to a document the build published.
  for (const [slug] of DOCUMENTS) assert.ok(existsSync(join(site, `dist/documents/${slug}.pdf`)), slug);
  // A page below it has its trail first in its hero, from the core's levels.
  assert.match(main(built.page('pages/garden/tools')), /^<section class="kn-band kn-hero"[^>]*><div class="kn-band-content kn-hero-content"><div class="kn-hero-text"><nav class="kn-breadcrumbs" aria-label="Breadcrumb" data-kn-type="small"[^>]* data-kn-current="true"[^>]*><ol role="list"><li><a href="\/">.*<span class="kn-breadcrumbs-label">[^<]+<\/span><\/a><\/li><li><span class="kn-breadcrumbs-separator" aria-hidden="true"><\/span><a href="\/pages\/garden\/"><span class="kn-breadcrumbs-label">Planning a garden<\/span><\/a><\/li><li><span class="kn-breadcrumbs-separator" aria-hidden="true"><\/span><span aria-current="page">Tools for a garden<\/span><\/li><\/ol><\/nav><hgroup/s);
  // A page's ids once each.
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(ids, [...new Set(ids)]);
  // What an item holds that only the core draws, each through its slot as a page's body draws it (issue #16).
  const slots = main(built.page('pages/slots'));
  assert.doesNotMatch(slots, /data-directive=/);
  assert.match(slots, /<summary class="kn-choice-answer" data-kn-surface="raised">Yes<\/summary><div class="kn-choice-panel"><form class="konzilo-form[^"]*"/, 'a form in a choice\'s answer, its panel with no Surface');
  assert.match(slots, /<h3 class="kn-card-heading" data-kn-type="heading-5" id="latest">Latest<\/h3><div class="kn-post-list" data-kn-presentation="cards"><div class="kn-card-grid kn-cards">.*?<a class="kn-card-link" href="\/articles\//s, 'a post list in a card');
  assert.match(slots, /<summary class="kn-tabs-tab">Notes<\/summary><div class="kn-tabs-panel"><p class="site-note">A note of the site's own<\/p><\/div>/, 'a component of the site\'s own in a tab');
  const answer = /<div class="kn-body-text kn-accordion-content"><figure><button class="konzilo-lightbox-open"[^>]*><img ([^>]*)><\/button><\/figure><dialog class="konzilo-modal konzilo-lightbox"/.exec(slots)?.[1];
  assert.ok(answer, 'a picture with its lightbox in an accordion\'s answer');
  const { resolved } = JSON.parse(readFileSync(join(site, 'design/site.design.json'), 'utf8'));
  assert.equal(attributeOf(`<img ${answer}>`, 'sizes'), pictureSizes(resolved, 'figure', { within: ['accordion'] }), 'the picture takes the room of its answer');
  assert.match(slots, /<div class="kn-body-text kn-accordion-content"><aside class="kn-fact-box" data-kn-surface="tint"><form class="konzilo-form[^"]*"[\s\S]*?<\/form><\/aside><\/div>/, 'a form in a fact box in an answer');
  assert.match(slots, /<article class="kn-card"><span class="kn-card-symbol kn-one-color" style="--kn-one-color-shape: url\(&quot;\/_astro\/garden-[^"&]+\.webp&quot;\)"><img [^>]*><\/span><h3 class="kn-card-heading"[^>]*>Signed up<\/h3><form class="konzilo-form[^"]*"/, 'a form in a card beside its symbol, drawn in the accent');
  // A card's own picture is drawn from its tree, with no lightbox.
  assert.doesNotMatch(plans, /<article class="kn-card"[^>]*><button/);
  // The other parts, each drawn, none left as the core's plain rendering.
  const questions = main(built.page('pages/garden/questions'));
  assert.doesNotMatch(questions, /data-directive=/);
  for (const part of ['<aside class="kn-fact-box" id="in-short" data-kn-surface="tint">', '<div class="kn-accordion" data-kn-accordion-mode="single" data-kn-questions>', '<div class="kn-choice" role="group" aria-labelledby="choice-1">', '<nav class="kn-toc" aria-labelledby="toc-1"', '<ol class="kn-timeline" data-kn-numbering="decimal" data-kn-punctuation="period">', '<ol class="kn-timeline" data-kn-marker="heading"><li class="kn-timeline-item"><h3 class="kn-timeline-heading" data-kn-type="heading-6" id="2011">2011</h3><p>The first bed, behind the shed.</p></li>', '<div class="kn-logos"><p class="kn-logos-label" id="logos-1" data-kn-type="label">Trusted by</p>']) {
    assert.ok(questions.includes(part), part);
  }
  // The accordion's declaration says that it holds questions and answers, so the core names those it draws as questions in
  // the page's graph, an FAQPage beside the page's own type, and none where a heading is no question (issue #65).
  const graphOf = (path) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(built.page(path))[1])['@graph'];
  const isFaqPage = (node) => [node['@type']].flat().includes('FAQPage');
  const asked = graphOf('pages/garden/questions').find(isFaqPage);
  assert.ok(asked, 'a page whose accordion holds questions is an FAQPage');
  assert.deepEqual([asked['@type']].flat().at(-1), 'FAQPage');
  assert.deepEqual(asked.mainEntity, [{ '@type': 'Question', name: 'How long does it take?', acceptedAnswer: { '@type': 'Answer', text: 'A season.' } }]);
  assert.match(main(built.page('pages/slots')), /<div class="kn-accordion" data-kn-accordion-mode="multiple">/, 'an accordion whose headings are no questions is drawn without the questions fact');
  assert.ok(!graphOf('pages/slots').some(isFaqPage), 'and the core names no questions on its page');
  // A standalone Accordion with `faq` hands its questions to the core, which holds them with the body's in the page's one
  // FAQPage, in the page's order: the one drawn before the body first, then the body's, then the one after (issue #69).
  const standalone = built.page('asked');
  assert.doesNotMatch(standalone, /data-konzilo-questions/, 'the core takes every mark out');
  assert.equal((main(standalone).match(/<div class="kn-accordion"/g) ?? []).length, 3, 'and leaves every accordion drawn');
  const scripts = [...standalone.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(([, json]) => JSON.parse(json));
  const faqPages = scripts.flatMap((script) => script['@graph'] ?? [script]).filter(isFaqPage);
  assert.equal(faqPages.length, 1, 'one FAQPage on the page');
  assert.deepEqual(faqPages[0].mainEntity.filter((node) => node['@type'] === 'Question').map(({ name, acceptedAnswer }) => [name, acceptedAnswer.text]), [
    ['Who plans it?', '<p>We do.</p>'],
    ['How long does it take?', 'A season.'],
    ['What does it cost?', '<p>A <strong>fee</strong>.</p>'],
    ['Can I wait?', '<p>Until spring.</p>'],
  ]);
  // The page parts, each in a template of its kind (konzilo.md, The templates). A page with no hero: its title band, then
  // its loose blocks as a section, the heading beside its paragraphs.
  assert.match(main(built.page('pages/legal')), /^<section class="kn-band kn-section"><div class="kn-band-content"><header class="kn-section-head"><nav class="kn-breadcrumbs".*?<\/nav><hgroup class="kn-heading-group"><h1 class="kn-heading-group-heading" data-kn-type="heading-1">What we keep about you<\/h1><\/hgroup><\/header><\/div><\/section>\s*<section class="kn-band kn-section"><div class="kn-band-content"><header class="kn-section-head"><hgroup class="kn-heading-group"><h2 class="kn-heading-group-heading" id="what-we-keep" data-kn-type="heading-2">What we keep<\/h2><\/hgroup><\/header><div class="kn-section-body kn-body-text"><p>What you write in a form/s);
  // An article: its opening with the core's meta line, its body with its following menu and question, and Read more.
  const soil = main(built.page('articles/soil'));
  assert.match(soil, /^<section class="kn-band kn-hero kn-article-opening" data-kn-surface="picture-dark"[^>]*><div class="kn-band-content kn-hero-content"><div class="kn-hero-text"><nav class="kn-breadcrumbs".*?<span aria-current="page">Know your soil<\/span><\/li><\/ol><\/nav><hgroup class="kn-heading-group"><p class="kn-heading-group-eyebrow" data-kn-type="label">Guides<\/p><h1 class="kn-heading-group-heading" data-kn-type="heading-1">Know your soil<\/h1><p class="kn-heading-group-deck" data-kn-type="lead">All about soil\.<\/p><\/hgroup><p class="kn-article-meta" data-kn-type="small"><span class="kn-article-line">By <span class="kn-article-byline">A\. Writer<\/span> • Published <time class="kn-article-date" datetime="2026-10-05T08:00:00\.000Z">5 October 2026<\/time> in <a class="kn-article-category" href="\/category\/guides\/">Guides<\/a><\/span><span class="kn-article-topics"><a class="kn-pill" href="\/topic\/soil\/">Soil<\/a><\/span><\/p>/s);
  // An article with two authors, the first with a portrait: that one portrait, before its author's name, in the byline's
  // order; the article whose author has none draws its byline as before, above (issue #54).
  const tools = main(built.page('articles/tools'));
  assert.match(tools, /<span class="kn-article-line">By <span class="kn-article-byline"><img class="kn-portrait" data-kn-portrait="byline" src="\/_astro\/[^"]+" srcset="[^"]+" sizes="[\d.]+rem" width="\d+" height="\d+" alt loading="eager" decoding="async" data-kn-focal-y="30">B\. Writer, A\. Writer<\/span> • Published /);
  assert.equal((tools.match(/class="kn-portrait"/g) ?? []).length, 1);
  assert.doesNotMatch(soil, /kn-portrait/);
  assert.match(soil, /<ol role="list"><li><a href="#what-lies-below">What lies below<\/a><\/li><li><a href="#in-short">In short<\/a><\/li><li><a href="#planting">Planting<\/a><\/li><\/ol>/);
  assert.match(soil, /<p class="kn-question"><strong>What did you find\?<\/strong><\/p>/);
  assert.match(soil, /<section class="kn-band kn-section" data-kn-surface="raised">.*<h2 class="kn-heading-group-heading" data-kn-type="heading-2">Read more<\/h2>.*<article class="kn-card" data-kn-surface="page">.*href="\/articles\/tools\/".*<a class="kn-action" href="\/articles\/" data-kn-main>More articles<\/a>/s);
  // The search page: one section, its title and trail as its head and the core's search in a Reading Area as its body.
  const search = main(built.page('search'));
  assert.match(search, /^<section class="kn-band kn-section"><div class="kn-band-content"><header class="kn-section-head"><nav class="kn-breadcrumbs".*<h1 class="kn-heading-group-heading" data-kn-type="heading-1">Search<\/h1><\/hgroup><\/header><div class="kn-section-body kn-body-text"><div class="kn-reading-area" data-kn-side="end" data-kn-stack="before"><div class="kn-reading-area-flow"><div class="konzilo-search"/s);
  assert.equal((search.match(/<section/g) ?? []).length, 1);
  // The 404 page: the chosen page's title as its H1 and its body as a section.
  assert.match(main(readFileSync(join(site, 'dist/404.html'), 'utf8')), /<h1 class="kn-heading-group-heading" data-kn-type="heading-1">This page is not here<\/h1>.*<div class="kn-section-body kn-body-text"><p>Try the <a href="\/pages\/garden\/">start page<\/a>\.<\/p>/s);
  // The bands a template writes with Section, ValueList, Actions and SmallPrint are what the same Markdown in a page's
  // body is, as the core draws it, but for the heading's id, which a template gives from its words, and the core's form,
  // whose ids are its own. Drawn with white space between blocks as the core's are; compared without it.
  const tight = (html) => html.replace(/>\s+</g, '><').trim();
  const bands = tight(main(built.page('pages/bands')));
  const sectionAt = (html, start) => html.slice(html.indexOf(start), html.indexOf('</section>', html.indexOf(start)) + '</section>'.length);
  const closing = '<section class="kn-band kn-section" data-kn-surface="brand">';
  assert.equal(tight(sectionAt(soil, closing)), sectionAt(bands, closing));
  assert.match(sectionAt(bands, closing), /<header class="kn-section-head"><hgroup class="kn-heading-group"><h2 class="kn-heading-group-heading" data-kn-type="heading-2" id="find-out-what-your-garden-can-do">Find out what your garden can do<\/h2><p class="kn-heading-group-deck" data-kn-type="lead">A gardener visits and, within two weeks, <a href="\/pages\/garden\/">writes it down<\/a>\.<\/p><\/hgroup><ul class="kn-actions" role="list"><li><a class="kn-action" href="\/pages\/garden\/" data-kn-main>Book a visit<\/a><\/li><li><a class="kn-action" href="\/pages\/garden\/">Ask for a reference<\/a><\/li><\/ul><\/header>/);
  const newsletter = '<section class="kn-band kn-section" id="newsletter" data-kn-surface="tint">';
  const [own, inBody] = [tight(sectionAt(main(built.page('category/guides')), newsletter)), sectionAt(bands, newsletter)];
  const formless = (html) => html.replace(/<form class="konzilo-form[\s\S]*<\/form>/, '<form/>');
  assert.equal(formless(own), formless(inBody));
  assert.match(own, /<h2 class="kn-heading-group-heading" data-kn-type="heading-2" id="one-e-mail-a-month">One e-mail a month<\/h2><\/hgroup><\/header><div class="kn-section-body kn-body-text"><p>The month's guides, and nothing else\.<\/p><form class="konzilo-form[\s\S]*<\/form><p class="kn-fine-print" data-kn-type="small">We keep your address only to send it\. Read <a href="\/pages\/legal\/">how<\/a>\.<\/p><\/div>/);
  // A value list and actions in an opening's slot, as the same Markdown draws them.
  const values = bands.slice(bands.indexOf('<dl class="kn-value-list">'), bands.indexOf('</dl>') + 5);
  assert.ok(tight(soil).includes(values), 'the value list is the Markdown\'s');
  assert.match(values, /<a href="mailto:jobs@gardens\.example" data-kn-contact="email">jobs@<wbr>gardens<wbr>\.example<\/a>/);
  assert.match(tight(soil), /<\/dl><ul class="kn-actions" role="list"><li><a class="kn-action" href="#planting" data-kn-main>How to apply<\/a><\/li><\/ul><\/div><\/div><img class="kn-band-picture"[^>]*><\/section>/);
  // A section's head over a list a presentation draws, and a lone action after the list in its body.
  assert.match(tight(soil), /<section class="kn-band kn-section" data-kn-surface="raised"><div class="kn-band-content"><header class="kn-section-head"><hgroup class="kn-heading-group"><h2 class="kn-heading-group-heading" data-kn-type="heading-2" id="other-articles">Other articles<\/h2><\/hgroup><\/header><div class="kn-section-body kn-body-text"><div class="kn-post-list" data-kn-presentation="cards">.*<\/div><ul class="kn-actions" role="list"><li><a class="kn-action" href="\/articles\/" data-kn-main>All articles<\/a><\/li><\/ul><\/div><\/div><\/section>/);
  // A term's page calls the presentation itself, the row it settles left out and kept with a search.
  const term = main(built.page('category/guides'));
  assert.match(term, /^<section class="kn-band kn-section" data-kn-surface="tint"><div class="kn-band-content"><header class="kn-section-head"><nav class="kn-breadcrumbs".*<p class="kn-heading-group-eyebrow" data-kn-type="label">Category<\/p><h1 class="kn-heading-group-heading" data-kn-type="heading-1">Guides<\/h1><p class="kn-heading-group-deck" data-kn-type="lead">On guides\.<\/p>/s);
  assert.match(term, /<div class="kn-section-body kn-body-text"><div class="kn-post-list" data-kn-presentation="filtered"><form class="kn-visitor-filters" role="search" method="get" action="\/search\/"><input type="hidden" name="type" value="article"><input type="hidden" name="category" value="guides"><div class="kn-visitor-filter-panel"><fieldset class="kn-visitor-filter-group"><legend>Topic<\/legend>/);
});

// The formulas' font is cut to the characters of one Temml, bin/design-fonts' TEMML, the one the core installs. A core
// that moves to another Temml may write a character the cut lacks, which a browser then draws in another font, unseen.
test('the formulas\' font is cut to the characters of the Temml the core installs', { skip: why ?? false }, () => {
  const installed = JSON.parse(readFileSync(join(core, 'node_modules/temml/package.json'), 'utf8')).version;
  assert.equal(MATH.subset, `temml ${installed}`, `The core installs Temml ${installed}, but the formulas' font is cut to ${MATH.subset}: set TEMML in bin/design-fonts to ${installed} and run it again.`);
});

test('a site built by the core writes a body\'s formulas as konzilo.css draws them, and serves the formulas\' font from its fonts folder', { skip: why ?? false, timeout: 600000 }, async () => {
  const built = await build('dist');
  assert.equal(built.status, 0, built.output);
  const html = main(built.page('pages/formulas'));
  assert.match(html, /<p>Euler's identity, <math><semantics>[\s\S]*?<annotation encoding="application\/x-tex">e\^\{i\\pi\} \+ 1 = 0<\/annotation><\/semantics><\/math>, ties five constants together\.<\/p>/);
  assert.match(html, /<div class="konzilo-math"><math display="block" class="tml-display" style="display:block math;"><semantics>[\s\S]*?<msubsup>/);
  // The site's stylesheets, as the core bundles bodyStyles: konzilo.css's rules on math, and the fonts folder's
  // @font-face, its font served by the site itself.
  const assets = join(site, 'dist/_astro');
  const css = readdirSync(assets).filter((name) => name.endsWith('.css')).map((name) => readFileSync(join(assets, name), 'utf8')).join('\n');
  assert.match(css, /font-family:\s*"?STIX Two Math"?,\s*math/);
  const face = /@font-face\s*\{[^}]*font-family:\s*"?STIX Two Math"?;[^}]*src:\s*url\("?([^)"]+)"?\)/.exec(css);
  assert.ok(face, 'the formulas\' font is declared');
  assert.match(face[1], /^\/_astro\/STIXTwoMath-Regular\.[\w-]+\.woff2$/);
  assert.deepEqual(readFileSync(join(site, 'dist', face[1])), readFileSync(join(repo, 'src/fonts/STIXTwoMath-Regular.woff2')));
});

test('a site built by the core aligns a table\'s columns by its data-align, as table.css reads it, with tabular figures at the end, in every engine', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/pages/prices/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const html = main(readFileSync(join(site, 'dist/pages/prices/index.html'), 'utf8'));
  assert.match(html, /<td data-align="center">Monthly<\/td>\s*<td data-align="end">1200<\/td>/);
  assert.doesNotMatch(html, /<t[dh][^>]*style=/, 'no cell has a style');
  const server = await serve(join(site, 'dist'));
  try {
    for (const [name, type] of ENGINES) {
      const browser = await type.launch();
      try {
        const tab = await browser.newPage({ viewport: { width: 1024, height: 900 } });
        await tab.goto(`${server.origin}/pages/prices/`);
        const cells = await tab.evaluate(() => [...document.querySelectorAll('tbody tr:first-child td')].map((cell) => {
          const style = getComputedStyle(cell);
          return [style.textAlign, style.fontVariantNumeric];
        }));
        assert.deepEqual(cells, [['start', 'normal'], ['center', 'normal'], ['end', 'tabular-nums']], name);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

test('a site built by the core draws a table\'s caption above it and its note under it, the note still while a wide table scrolls, in every engine (issue #61)', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/pages/sources/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const html = main(readFileSync(join(site, 'dist/pages/sources/index.html'), 'utf8')).replace(/>\s+</g, '><');
  assert.match(html, /<figure class="konzilo-table-figure"><div class="konzilo-table"><table><caption>Yields by bed<\/caption><thead>[^]*?<\/table><\/div><figcaption>Source: <a href="https:\/\/example\.org\/survey\/"[^>]*>the garden survey<\/a>, 2026<\/figcaption><\/figure>/);
  const server = await serve(join(site, 'dist'));
  try {
    for (const [name, type] of ENGINES) {
      const browser = await type.launch();
      try {
        for (const width of [1024, 390]) {
          const tab = await browser.newPage({ viewport: { width, height: 900 } });
          await tab.goto(`${server.origin}/pages/sources/`);
          const read = () => tab.evaluate(() => [...document.querySelectorAll('.konzilo-table-figure')].map((figure) => {
            const box = figure.querySelector('.konzilo-table');
            const caption = figure.querySelector('caption')?.getBoundingClientRect();
            const rows = [...figure.querySelectorAll('tr')].map((row) => row.getBoundingClientRect());
            const note = figure.querySelector('figcaption');
            const words = document.createRange();
            words.selectNodeContents(note);
            const { top, left } = words.getBoundingClientRect();
            const image = getComputedStyle(note);
            return {
              caption: caption ? caption.bottom <= Math.min(...rows.map((row) => row.top)) + 0.5 : null,
              under: top - box.getBoundingClientRect().bottom, note: { top, left }, scrolls: box.scrollWidth > box.clientWidth + 1,
              look: [image.color, image.fontSize],
              text: Number.parseFloat(getComputedStyle(figure.querySelector('table')).fontSize),
            };
          }));
          const [titled, wide] = await read();
          const label = `${name} at ${width}px`;
          assert.equal(titled.caption, true, `${label}: the caption above the rows`);
          assert.ok(titled.under > 4, `${label}: the note a gap under the box, ${titled.under}`);
          assert.equal(titled.look[1], `${titled.text}px`, `${label}: the note in the table's small size`);
          assert.notEqual(titled.look[0], await tab.evaluate(() => getComputedStyle(document.querySelector('.kn-body-text p')).color), `${label}: the note muted`);
          if (width === 390) {
            assert.equal(wide.scrolls, true, `${label}: the wide table scrolls in its box`);
            await tab.evaluate(() => { document.querySelectorAll('.konzilo-table')[1].scrollLeft = 300; });
            assert.deepEqual((await read())[1].note, wide.note, `${label}: its note stays put`);
            assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth), 390, `${label}: the page does not scroll`);
          }
          await tab.close();
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

// What the core's editor makes of the site's body styles: `konzilo-cms` writes its configuration, and the body field's
// stylesheet beside it, as at a site's start.
function editorConfig() {
  const out = join(site, 'cms');
  const made = spawnSync(process.execPath, [join(core, 'bin/konzilo-cms.js'), site, join(out, 'config.json')], {
    cwd: site, encoding: 'utf8',
    env: { ...process.env, KONZILO_FORGEJO_ORIGIN: 'http://localhost:1', KONZILO_SITE_ORIGIN: 'https://www.example.com', KONZILO_REPOSITORY: 'site/site', KONZILO_OAUTH_CLIENT: 'client' },
  });
  assert.equal(made.status, 0, `${made.stdout}\n${made.stderr}`);
  return { config: JSON.parse(readFileSync(join(out, 'config.json'), 'utf8')), css: readFileSync(join(out, 'body.css'), 'utf8') };
}

test('the core\'s editor takes a designed site\'s body class, and builds the design\'s body rules for its body field, lifted to the field\'s text (issue #62)', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/pages/text/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const { config, css } = editorConfig();
  assert.deepEqual(config.konzilo.bodyStyles, { stylesheet: 'body.css', bodyClass: 'kn-body-text' });
  // A rule of the body text's for `element`, written within `scope`, confined to the field's text, which carries the
  // class, and lifted above the editor's own.
  const WITHIN = ':is\\(\\.konzilo-site-body,\\s*\\.konzilo-site-body \\*\\):not\\(#konzilo-lift[^)]*\\)';
  const lifted = (element, scope = '\\.kn-body-text') => new RegExp(`${scope}${WITHIN}\\s*${element}`);
  assert.match(css, lifted('h2:not\\(\\[data-kn-type\\]\\)'), 'a heading');
  assert.match(css, lifted('li'), 'a list');
  assert.match(css, lifted('blockquote'), 'a quotation');
  assert.match(css, new RegExp(`:is\\(\\.kn-table,\\s*\\.kn-table-scroll\\s*>\\s*table,\\s*\\.kn-body-text table\\)${WITHIN}[^{]*\\{[^}]*font-size`), 'a table');
  assert.match(css, lifted('figcaption', ':where\\(\\.kn-body-text\\)'), 'a figure\'s caption');
  assert.match(css, /--kn-text:/, 'the design\'s roles reach the field\'s text');

  // A body in the field's text, `.konzilo-site-body` with the class, the field's stylesheet alone, against the same body
  // on its page: its headings, list, quotation, table, table's caption and figure's caption take the type, colour and
  // spacing there that they take on the page, in both modes. One engine is enough, since the rules are the page's own.
  // The field holds a table's caption as a paragraph of its own above its table, which the core marks
  // `data-konzilo-table-caption`, and the page as the table's `caption` (issue #67): the same size, colour, alignment
  // and space under it in both.
  const LOOK = ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color', 'marginBlockStart', 'marginBlockEnd'];
  const PARTS = ['h2', 'h3', 'li', 'blockquote', 'table', 'figcaption'];
  const CAPTION = { page: 'caption', field: '[data-konzilo-table-caption]', look: [...LOOK, 'textAlign', 'paddingBlockEnd'] };
  const looks = (tab, root, captionSelector) => tab.evaluate(([root, parts, look, caption, captionLook]) => {
    const lookOf = (element, names) => {
      const style = getComputedStyle(element);
      return Object.fromEntries(names.map((name) => [name, style[name]]));
    };
    const text = document.querySelector(root);
    return { ...Object.fromEntries(parts.map((part) => [part, lookOf(text.querySelector(part), look)])), caption: lookOf(text.querySelector(caption), captionLook) };
  }, [root, PARTS, LOOK, captionSelector, CAPTION.look]);
  const [engine, type] = ENGINES.find(([name]) => name === 'chromium') ?? ENGINES[0];
  const server = await serve(join(site, 'dist'));
  const browser = await type.launch();
  try {
    for (const colorScheme of ['light', 'dark']) {
      const tab = await browser.newPage({ viewport: { width: 1024, height: 900 }, colorScheme });
      await tab.goto(`${server.origin}/pages/text/`);
      const body = 'main .kn-body-text:has(> ul)';
      const onPage = await looks(tab, body, CAPTION.page);
      const paragraph = await tab.evaluate((body) => getComputedStyle(document.querySelector(`${body} > p`)).color, body);
      assert.notEqual(onPage.caption.color, paragraph, `${colorScheme}: the caption muted on the page`);
      const html = await tab.evaluate((body) => document.querySelector(body).innerHTML, body);
      await tab.setContent(`<!doctype html><html lang="en"><head><style>${css}</style></head><body><div class="ProseMirror konzilo-site-body kn-body-text" contenteditable="true" translate="no">${html}</div></body></html>`);
      // The caption as the field draws it: a paragraph of its own, directly before its table where the field's table
      // stands, and no caption in the table.
      await tab.evaluate(() => {
        const caption = document.querySelector('.konzilo-site-body caption');
        const line = document.createElement('p');
        line.className = 'konzilo-table-caption';
        line.setAttribute('data-konzilo-table-caption', '');
        line.dataset.hint = 'The table’s title';
        line.append(...caption.childNodes);
        const table = caption.closest('table');
        (table.closest('.konzilo-table') ?? table).before(line);
        caption.remove();
      });
      assert.deepEqual(await looks(tab, '.konzilo-site-body', CAPTION.field), onPage, `${engine}, ${colorScheme}`);
      await tab.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
});

test('in the core\'s live preview every part keeps its block\'s mark, and a section still finds its body', { skip: why ?? false, timeout: 600000 }, async () => {
  const built = await build('preview', { KONZILO_PREVIEW: '1' });
  assert.equal(built.status, 0, built.output);
  const html = main(built.page('pages/garden'));
  assert.match(html, /^<section data-konzilo-block="0" class="kn-band kn-hero"/);
  assert.match(html, /<section data-konzilo-block="1" class="kn-band kn-section" id="plans"/);
  assert.match(html, /<figure class="kn-section-figure"><img class="kn-section-picture"[^>]* data-konzilo-block="1\.0"[^>]*><figcaption class="kn-section-caption"/, 'a photo with its caption keeps its mark on its picture');
  assert.match(html, /<div class="kn-section-body kn-body-text"><div data-konzilo-block="1\.4" class="kn-card-grid kn-cards">/);
  assert.match(html, /<div data-konzilo-block="2\.2" class="kn-post-list" data-kn-presentation="featured">/);
  assert.match(html, /<section data-konzilo-block="3" class="kn-band kn-section" id="courtyard" data-kn-body="columns">/);
  assert.match(html, /<div data-konzilo-block="3\.1" class="kn-post-list" data-kn-presentation="cards" data-kn-number="1">/);
  assert.match(html, /<blockquote data-konzilo-block="3\.2">/);
  assert.match(html, /<ul class="kn-card-contacts" data-kn-type="small"><li data-konzilo-block="5\.1\.3">/, 'a contact keeps its paragraph\'s mark on its item');
  assert.match(html, /<dl class="kn-key-figures" data-konzilo-block="4\.1\.0">[\s\S]*?<div class="kn-key-figures-item" data-konzilo-block="4\.1\.0\.1">[\s\S]*?<dd class="kn-key-figures-note" data-kn-type="small" data-konzilo-block="4\.1\.0\.1\.0">/, 'key figures keep their list\'s, items\' and notes\' marks');
  assert.match(html, /<section data-konzilo-block="6" class="kn-band kn-cta-band" id="visit" data-kn-surface="accent">[\s\S]*?<p class="kn-heading-group-eyebrow" data-kn-type="label" data-konzilo-block="6\.0">No cost<\/p><h2 class="kn-heading-group-heading" data-kn-type="heading-3" id="ready-for-the-first-bed" data-konzilo-block="6\.1">[\s\S]*?<p data-konzilo-block="6\.2">[\s\S]*?<ul class="kn-actions" role="list" data-konzilo-block="6\.3\.0">/, 'a call to action keeps its blocks\' marks');
  assert.match(html, /<p class="kn-heading-group-eyebrow" data-kn-type="label" data-konzilo-block="1\.1">Plans<\/p>/);
  assert.doesNotMatch(html, /konzilo-preview-part/, 'no wrapper stands between a part and its band');
  assert.doesNotMatch(html, /data-directive=/);
  // Every block an item takes through its slot keeps its mark, and no element carries two.
  const slots = main(built.page('pages/slots'));
  for (const [element, mark] of [['form', '0.0.2'], ['div class="kn-post-list"', '0.1.1'], ['p class="site-note"', '0.2.1'], ['figure', '0.3.1'], ['aside class="kn-fact-box"', '0.3.3'], ['form', '0.3.3.0'], ['form', '0.4.2']]) {
    const [name, ...rest] = element.split(' ');
    const look = rest.length ? `(?=[^>]*${rest.join(' ')})` : '';
    assert.match(slots, new RegExp(`<${name}${look}[^>]* data-konzilo-block="${mark.replaceAll('.', '\\.')}"`), `${element} ${mark}`);
  }
  assert.doesNotMatch(slots, /<[^>]*\sdata-konzilo-block="[^"]*"[^>]*\sdata-konzilo-block=/);
});

// The core's own body check, as its intake reads a post, with the package's declarations and checks: the core's modules
// from its checkout, as the intake would load them.
test('the core\'s body check reads the package\'s declarations and runs its checks', { skip: why ?? false }, async () => {
  const from = (path) => import(new URL(`file://${join(core, path)}`).href);
  const [{ readBody }, { embedOf }, { readComponents, withComponents }, { reader }, { default: rules }, { componentChecksOf }, { readSiteDescription }] = await Promise.all([
    from('src/format/body.js'), from('src/format/embeds.js'), from('src/format/components.js'), from('src/intake/reader.js'),
    import(new URL(`file://${join(core, 'src/format/rules.json')}`).href, { with: { type: 'json' } }), from('src/intake/component-checks.js'), from('src/site-description.js'),
  ]);
  const declared = JSON.parse(readFileSync(join(repo, 'src/directives/components.json'), 'utf8'));
  const problems = [];
  // The package's components, and the site's own beside them.
  const components = readComponents({ ...declared, ...description.components }, rules, 'componentsFrom', problems, (label) => label);
  assert.deepEqual(problems, [], 'the core takes the declarations as they are');
  // The package's check as the intake hands it to the body check: found from the site as it names it, and held to what
  // the core takes of a reason, which throws for one it cannot take.
  const hands = {
    reader, rules: withComponents(rules, components), elements: ELEMENTS, embedOf, adminHost: null, declared: { forms: ['contact'] },
    link: (id) => ({ href: `/${id}/` }), image: (address) => ({ src: address }), components: await componentChecksOf(readSiteDescription(join(site, 'site-description.json')), site),
  };
  const reasons = (body) => readBody(body, hands).problems.map(({ reason }) => (typeof reason === 'string' ? reason : reason.name));
  assert.deepEqual(reasons(GARDEN), []);
  assert.deepEqual(reasons(QUESTIONS), []);
  assert.deepEqual(reasons(md`::::tabs

### One

::form{name="contact"}

::::`), []);
  assert.deepEqual(reasons(SLOTS), []);
  // What is merely unusual is drawn as written: two main actions, and a figure with no value in bold.
  assert.deepEqual(reasons(md`:::list{type="actions"}

- **[One](/one/)**
- **[Two](/two/)**

:::`), []);
  assert.deepEqual(reasons(md`:::list{type="figures"}

- 120 gardens planted

:::`), []);
  // An action is drawn from its link's words: a mark round the link is the link still, and a picture in it is refused.
  assert.deepEqual(reasons(':::list{type="actions"}\n\n- *[One](/one/)*\n- ~~**[Two](/two/)**~~\n\n:::'), []);
  assert.deepEqual(reasons(':::list{type="actions"}\n\n- [![A mark](../media/mark.svg) Words](/two/)\n\n:::'), ['action-more-than-link']);
  // A table of contents' label is a line of text: a paragraph, an eyebrow or small print.
  for (const label of ['In depth', '::eyebrow[In depth]', '::small[In depth]']) assert.deepEqual(reasons(`:::toc\n\n${label}\n\n### One\n\nWords.\n\n:::`), [], label);
  assert.deepEqual(reasons(':::toc\n\n> In depth\n\n### One\n\nWords.\n\n:::'), ['label-not-paragraph']);
  // What stands where the label of tabs, of cards that lead on and of a list of logos is written is drawn as written,
  // a list, a quotation and a heading among it, and has no reason (issue #78).
  for (const body of [':::tabs\n\n- A list\n\n## One\n\nWords.\n\n:::', ':::cards{type="navigation"}\n\nWhere next\n\n> A quotation\n\n### [A page](/a/)\n\n:::', ':::list{type="logos"}\n\n### Trusted by\n\nMore words.\n\n- ![A mark](../media/mark.svg)\n\n:::']) assert.deepEqual(reasons(body), [], body);
  // A link in what stands above cards that lead on is no card's, so it is no further link of one (issues #78 and #79).
  assert.deepEqual(reasons(':::cards{type="navigation"}\n\nWhere next\n\n| A |\n|---|\n| [x](/x/) |\n\nSee [also](/c/).\n\n### [A page](/a/)\n\nIts text.\n\n:::'), []);
  // A figure's note is a sub-item, since the core takes no second paragraph in an item.
  assert.ok(reasons(md`:::list{type="figures"}

- **15** years in the trade

  Since the first bed in 2011.

:::`).includes('refusal.list-item-blocks'), 'the core refuses a second paragraph in an item');
  assert.match(reasons(':::list{type="numbers"}\n\n- One\n\n:::').join(), /A styled list is description, values, logos, actions or figures, not numbers\./);
  // A call to action: its type declared, and what CTA Band cannot draw refused (issue #51).
  const cta = (attributes, inside) => reasons(`::::section{type="cta"${attributes}}\n\n## Ready?\n\n${inside}:::list{type="actions"}\n\n- [Book a visit](/visit/)\n\n:::\n\n::::`);
  assert.deepEqual(cta(' surface="accent"', 'We visit your garden.\n\n'), []);
  // Its heading at any level a body takes, and none refused.
  for (const marks of ['###', '####', '#####', '######']) assert.deepEqual(reasons(`::::section{type="cta"}\n\n${marks} Ready?\n\n:::list{type="actions"}\n\n- [Book a visit](/visit/)\n\n:::\n\n::::`), [], marks);
  // No heading, and any words before its actions: drawn as written. What it cannot draw as written is refused by name.
  assert.deepEqual(reasons('::::section{type="cta"}\n\n:::list{type="actions"}\n\n- [Book a visit](/visit/)\n\n:::\n\n::::'), []);
  assert.deepEqual(cta('', 'One.\n\nTwo.\n\n### More\n\n'), []);
  assert.deepEqual(cta(' align="center"', ''), ['cta-centered']);
  assert.match(reasons('::::section{type="banner"}\n\nWords.\n\n::::').join(), /A section's type is cta, a call to action, not banner\. Leave the type out for an ordinary section\./);
  // People's cards take no markers, picture behind or symbol, and a link in a name is drawn as written.
  assert.deepEqual(reasons(md`:::cards{type="people" symbol="item"}

![Anna](../media/anna.webp)

### [Anna Lind](/anna/)

Head gardener

:::`), ['people-symbol']);
  assert.match(reasons(':::cards{type="team"}\n\n### One\n\n:::').join(), /Cards are of the type navigation or people, or of none, not team\./);
  assert.match(reasons('::::section{surface="green"}\n\nWords.\n\n::::').join(), /A section stands on page, raised, inverse, tint, brand or accent, or on tint, brand or accent in the second or third colour, such as tint-secondary or brand-tertiary, not on green\./);
  assert.match(reasons('::::hero{height="tall"}\n\nWords.\n\n::::').join(), /An opening's height is third, half, two-thirds or full, its share of the screen, not tall\. Leave it out for the design's own\./);
  for (const height of ['third', 'half', 'two-thirds', 'full']) assert.deepEqual(reasons(`::::hero{height="${height}"}\n\nWords.\n\n::::`), [], height);
  // A logo's colours where it stands, one or own, and a list's with the type logos alone (issue #52).
  for (const colors of ['one', 'own']) {
    assert.deepEqual(reasons(`::::hero{logoColors="${colors}"}\n\n![A mark](../media/mark.svg)\n\nWords.\n\n::::`), [], colors);
    assert.deepEqual(reasons(`:::list{type="logos" colors="${colors}"}\n\n- ![A mark](../media/mark.svg)\n\n:::`), [], colors);
  }
  assert.deepEqual(reasons('::::hero{logoColors="two"}\n\nWords.\n\n::::'), ['An opening\'s logo is drawn in one colour, one, or in its own colours, as its file has them, own, not two. Leave it out for the design\'s own.']);
  assert.deepEqual(reasons(':::list{type="logos" colors="two"}\n\n- ![A mark](../media/mark.svg)\n\n:::'), ['A styled list of logos draws them in one colour, one, or in their own colours, as their files have them, own, not two. Leave it out for the design\'s own.']);
  assert.deepEqual(reasons(':::list{type="actions" colors="own"}\n\n- [Book a visit](/visit/)\n\n:::'), ['colors-without-logos']);
  assert.deepEqual(reasons(':::list{colors="one"}\n\n- One\n\n:::'), ['colors-without-logos']);
  assert.match(reasons(':::section{body="split"}\n\nWords.\n\n:::').join(), /A section's body is columns, or stacked where this is left out, not split\./);
  assert.deepEqual(reasons(':::section{body="columns"}\n\n> Only a quotation.\n\n:::'), ['columns-blocks']);
  assert.match(reasons(':::section{align="middle"}\n\nWords.\n\n:::').join(), /A section's alignment is start or center, and start where this is left out, not middle\./);
  // A list of rows takes the option pictures its site declares, and the core refuses one it does not (issue #12).
  const [{ readPostList }, { postListModel, siteDescription }] = await Promise.all([from('src/format/post-list.js'), from('src/site-description.js')]);
  const lists = postListModel(siteDescription(description));
  const list = (given) => readPostList({ type: 'article', presentation: 'rows', ...given }, lists, { attributes: rules.elements['post-list'].directive.attributes }).problems.map((problem) => problem.name ?? problem);
  assert.deepEqual(list({ pictures: 'true' }), []);
  assert.deepEqual(list({}), []);
  assert.deepEqual(list({ picture: 'true' }), ['refusal.list-option']);
  // And group="year", which it declares as a choice of one, and refuses another (issue #45).
  assert.deepEqual(list({ group: 'year' }), []);
  assert.notDeepEqual(list({ group: 'month' }), []);
  assert.deepEqual(reasons(':::section{align="center"}\n\n## Ready?\n\nTell us where you live.\n\n::form{name="contact"}\n\n:::'), []);
  assert.deepEqual(reasons(':::section{align="center"}\n\n## Our story\n\nOne.\n\nTwo.\n\n:::'), ['centered-paragraphs']);
});

// The core's intake, with the package's check as the site names it, found from the site and held to what the core takes
// of a reason: a post's refusals, each without the words that say where its post is.
async function intakeOf() {
  const from = (path) => import(new URL(`file://${join(core, path)}`).href);
  const [{ intake }, { componentChecksOf }, { readSiteDescription }, { partsIn }, { bodyAfter }] = await Promise.all([
    from('src/intake/index.js'), from('src/intake/component-checks.js'), from('src/site-description.js'), from('src/refusals.js'), from('src/cms/structure/acts.js'),
  ]);
  const read = readSiteDescription(join(site, 'site-description.json'));
  const components = await componentChecksOf(read, site);
  // What a master's name says of its original, which the command fills with sharp: none is read here.
  const images = (path) => ({ hash: Buffer.from(path).toString('hex').padEnd(64, '0').slice(-64), extension: path.endsWith('.svg') ? 'svg' : 'webp', svg: path.endsWith('.svg'), width: 1600, height: 1000, contents: `the master of ${path}` });
  const source = (body) => `---\ntitle: "Refused"\nslug: "refused"\nstatus: "published"\n---\n\n${body}\n`;
  // The check as the intake calls it, with what it was handed kept.
  const handed = [];
  const checks = (name, attributes, blocks) => {
    handed.push({ name, blocks });
    return components(name, attributes, blocks);
  };
  const refusals = (body) => intake({ files: [{ path: 'pages/1a2b3c4d5e6f.md', contents: source(body) }], site: read, now: new Date('2026-11-03T12:00:00Z'), images, components: checks }).refusals;
  // The blocks the core hands the check for a body's first component of a name, as its model holds them.
  const blocksOf = (body, name) => {
    handed.length = 0;
    refusals(body);
    return JSON.parse(JSON.stringify(handed.find((one) => one.name === name)?.blocks ?? null));
  };
  // A body with an act done as the core's structure field does it, or null where the field cannot do it.
  const done = (body, act) => bodyAfter(body, act, { levels: [2, 3, 4, 5, 6], words: { text: 'New text', heading: 'New heading', item: 'New item' } });
  return { refusals, blocksOf, partsIn, done, lineOf: (body, line) => source(body).split('\n')[line - 1] };
}

// Each reason the check gives: its component, a body whose one component it is given for, the block its refusal stands
// on, by path and element, the setting it is about as it is written, and its acts as the refusal carries them.
const ACTIONS = ':::list{type="actions"}\n\n- [Book a visit](/visit/)\n\n:::';
const unsetAt = (attribute) => ({ act: 'unset', path: '1', attribute });
const addAt = (block, at) => ({ act: 'add', path: '1', block, at });
const REASONS = [
  ['section', 'columns-blocks', ':::section{body="columns"}\n\n> Only a quotation.\n\n:::', '1', 'section', 'body="columns"', [unsetAt('body')]],
  ['section', 'centered-picture', ':::section{align="center"}\n\n![A shed](../media/shed.webp)\n\n## A shed\n\nWords.\n\n:::', '1', 'section', 'align="center"', [unsetAt('align')]],
  ['section', 'centered-columns', ':::section{align="center" body="columns"}\n\n## A shared garden\n\n::post-list{type="article" presentation="cards"}\n\n> We stop to see what has grown.\n\n:::', '1', 'section', 'align="center"', [unsetAt('align'), unsetAt('body')]],
  ['section', 'centered-form', ':::section{align="center"}\n\n## Write to us\n\n::form{name="contact"}\n\n:::', '1', 'section', 'align="center"', [unsetAt('align')]],
  ['section', 'centered-accordion', '::::section{align="center"}\n\n## Questions\n\n:::accordion\n\n### A question\n\nAn answer.\n\n:::\n\n::::', '1', 'section', 'align="center"', [unsetAt('align')]],
  ['section', 'centered-paragraphs', ':::section{align="center"}\n\n## Our story\n\nOne.\n\nTwo.\n\n:::', '1', 'section', 'align="center"', [unsetAt('align')]],
  ['section', 'cta-columns', `::::section{type="cta" body="columns"}\n\n## Ready?\n\n${ACTIONS}\n\n::::`, '1', 'section', 'body="columns"', [unsetAt('body')]],
  ['section', 'cta-centered', `::::section{type="cta" align="center"}\n\n## Ready?\n\n${ACTIONS}\n\n::::`, '1', 'section', 'align="center"', [unsetAt('align'), unsetAt('type')]],
  ['section', 'cta-after-actions', `::::section{type="cta"}\n\n## Ready?\n\n${ACTIONS}\n\n::small[No strings attached.]\n\n::::`, '1.3', 'small'],
  ['list', 'colors-without-logos', ':::list{colors="one"}\n\n- One\n\n:::', '1', 'list-directive', 'colors="one"', [unsetAt('colors'), { act: 'set', path: '1', attribute: 'type', value: 'logos' }]],
  ['list', 'no-list', ':::list{type="values"}\n\nOnly words.\n\n:::', '1', 'list-directive', undefined, [addAt('list', 'end')]],
  ['list', 'further-list', ':::list\n\n- One\n\nBetween.\n\n- Two\n\n:::', '1.3', 'list'],
  ['list', 'action-more-than-link', ':::list{type="actions"}\n\n- [One](/one/)\n- See [two](/two/)\n\n:::', '1.1.2', 'list'],
  ['list', 'logo-more-than-picture', ':::list{type="logos"}\n\n- ![A mark](../media/mark.svg)\n- ![A mark](../media/mark.svg) and its name\n\n:::', '1.1.2', 'list'],
  ['list', 'note-list', ':::list{type="figures"}\n\n- **15** years in the trade\n  - A note\n    - Below it.\n\n:::', '1.1.1.1', 'list'],
  ['cards', 'no-headings', ':::cards\n\nOnly words.\n\n:::', '1', 'cards', undefined, [addAt('heading', 'start')]],
  ['cards', 'navigation-markers', ':::cards{type="navigation" markers="1."}\n\n### [A page](/a/)\n\n:::', '1', 'cards', 'markers="1."', [unsetAt('markers'), unsetAt('type')]],
  ['cards', 'steps-picture', ':::cards{markers="1." picture="behind"}\n\n### One\n\n:::', '1', 'cards', 'picture="behind"', [unsetAt('picture'), unsetAt('markers')]],
  ['cards', 'steps-symbol', ':::cards{markers="heading" symbol="item"}\n\n### 2011\n\n:::', '1', 'cards', 'symbol="item"', [unsetAt('symbol'), unsetAt('markers')]],
  ['cards', 'navigation-no-link', ':::cards{type="navigation"}\n\n### [A page](/a/)\n\n### Another\n\nIts text.\n\n:::', '1.2', 'heading'],
  ['cards', 'navigation-heading-links', ':::cards{type="navigation"}\n\n### [A](/a/) and [B](/b/)\n\n:::', '1.1', 'heading'],
  ['cards', 'navigation-further-link', ':::cards{type="navigation"}\n\n### [A page](/a/)\n\nSee [also](/b/).\n\n:::', '1.2', 'paragraph', undefined, [{ act: 'unmark', path: '1.2', mark: 'a' }]],
  ['cards', 'navigation-table-link', ':::cards{type="navigation"}\n\n### [A page](/a/)\n\n| A |\n|---|\n| [x](/x/) |\n\n:::', '1.2', 'table'],
  ['cards', 'navigation-citation-link', ':::cards{type="navigation"}\n\n### [A page](/a/)\n\n> We stop to see what has grown.\n>\n> <cite>[A. Gardener](/b/)</cite>\n\n:::', '1.2', 'quote'],
  ['cards', 'navigation-footnote', ':::cards{type="navigation"}\n\n### [A page](/a/)\n\nIts text.[^p]\n\n:::\n\n[^p]: A note.', '1.2', 'paragraph'],
  ['cards', 'navigation-embed', ':::cards{type="navigation"}\n\n### [A page](/a/)\n\nhttps://www.youtube.com/watch?v=aqz-KE-bpKQ\n\n:::', '1.2', 'embed'],
  ['cards', 'people-markers', ':::cards{type="people" markers="v"}\n\n### Anna Lind\n\n:::', '1', 'cards', 'markers="v"', [unsetAt('markers')]],
  ['cards', 'people-picture', ':::cards{type="people" picture="behind"}\n\n### Anna Lind\n\n:::', '1', 'cards', 'picture="behind"', [unsetAt('picture')]],
  ['cards', 'people-symbol', ':::cards{type="people" symbol="heading"}\n\n### Anna Lind\n\n:::', '1', 'cards', 'symbol="heading"', [unsetAt('symbol')]],
  ['accordion', 'no-headings', ':::accordion\n\nOnly words.\n\n:::', '1', 'accordion', undefined, [addAt('heading', 'start')]],
  ['tabs', 'no-headings', ':::tabs\n\nOnly words.\n\n:::', '1', 'tabs', undefined, [addAt('heading', 'end')]],
  ['toc', 'no-headings', ':::toc\n\nIn depth\n\n:::', '1', 'toc', undefined, [addAt('heading', 'end')]],
  ['toc', 'label-not-paragraph', ':::toc\n\n- A list\n\n### One\n\n:::', '1.1', 'list'],
  ['toc', 'before-first-heading', ':::toc\n\nIn depth\n\nMore words.\n\n### One\n\n:::', '1.2', 'paragraph'],
  ['choice', 'no-headings', ':::choice\n\nA question?\n\n:::', '1', 'choice', undefined, [addAt('heading', 'end')]],
];

// Every reason the check gives, through the core's intake: the core takes it, which it does only for a name the
// component declares texts for, a setting its block declares, a place that holds a block and acts that can be done, and
// its refusal stands on the block it is about, with the texts components.json gives.
test('the core\'s intake takes every reason the package\'s check gives, and refuses the block it is about', { skip: why ?? false }, async () => {
  const { refusals, partsIn, lineOf } = await intakeOf();
  const declared = JSON.parse(readFileSync(join(repo, 'src/directives/components.json'), 'utf8'));
  assert.deepEqual(Object.fromEntries(Object.entries(declared).filter(([, one]) => one.reasons).map(([name, one]) => [name, Object.keys(one.reasons)])),
    Object.fromEntries(Object.keys(declared).filter((name) => declared[name].reasons).map((name) => [name, REASONS.filter(([component]) => component === name).map(([, reason]) => reason)])), 'every reason declared, in order');
  for (const [component, name, body, path, element, written, acts] of REASONS) {
    const at = `${component}: ${name}`;
    const [refusal, ...rest] = refusals(body);
    assert.deepEqual(rest.map((one) => one.name), [], at);
    assert.equal(refusal?.name, name, at);
    assert.equal(refusal.block.path, path, at);
    assert.equal(refusal.block.name, element, at);
    assert.deepEqual(refusal.acts, acts, at);
    // The setting it is about, where it is about one, with where it is written on the component's line.
    if (written === undefined) assert.ok(refusal.attribute === undefined && refusal.written === undefined, at);
    else {
      assert.equal(refusal.attribute, written.split('=')[0], at);
      assert.equal(lineOf(body, refusal.written.line).slice(refusal.written.column - 1, refusal.written.column - 1 + refusal.written.length), written, at);
    }
    for (const language of ['en', 'sv']) {
      assert.deepEqual(partsIn(language, refusal), Object.fromEntries(Object.entries(declared[component].reasons[name]).map(([part, words]) => [part, words[language]])), `${at} in ${language}`);
    }
    const { what, how } = declared[component].reasons[name];
    assert.equal(refusal.reason, `${what.en} ${how.en}`, at);
  }
});

// Every act the check offers, done as an editor's button does it, by the core's own structure field, and the body it
// writes read by the core's intake again: the field can do it, the reason it was offered for is gone, and the body has
// no refusal it did not have before, the core's own among them.
test('each act the check offers, done by the core\'s structure field, puts its reason right and brings no refusal the body did not have', { skip: why ?? false }, async () => {
  const { refusals, done } = await intakeOf();
  const card = (...blocks) => `::::cards{type="navigation"}\n\n${blocks.join('\n\n')}\n\n::::`;
  // Bodies beside those of each reason: every place a further link stands on, a form with no heading told its other
  // reasons too, and each act that is offered only where it brings no other reason.
  const FURTHER = [
    card('::eyebrow[By [us](/us/)]', '### [A page](/a/)', '::small[See [also](/b/).]'),
    card('### [A page](/a/)', '- Plain\n- See [also](/b/)\n- Words\n  - [Below](/c/)'),
    card('### [A page](/a/)', ':::aside\n\nPlain.\n\nSee [also](/b/).\n\n- [One](/c/)\n\n:::'),
    card('### [A page](/a/)', '> See [also](/b/).'),
    ':::cards{type="people" markers="1." symbol="item"}\n\nOnly words.\n\n:::',
    ':::cards{type="navigation" markers="v"}\n\nOnly words.\n\n:::',
    ':::cards{type="navigation" markers="1." picture="behind"}\n\n### [A page](/a/)\n\n:::',
    ':::toc\n\nIn depth\n\nMore words.\n\n:::',
    ':::choice\n\nA question?\n\n- With a list\n\n:::',
    `::::section{type="cta" body="columns" align="center"}\n\n## Ready?\n\n${ACTIONS}\n\n::::`,
    `::::section{type="cta" align="center"}\n\n![A bed](../media/bed.webp)\n\n## Ready?\n\n${ACTIONS}\n\n::::`,
    ':::section{align="center" body="columns"}\n\n## Our story\n\nOne.\n\nTwo.\n\n:::',
    ':::list{type="actions" colors="own"}\n\n- [Book a visit](/visit/)\n\n:::',
    ':::list{colors="own"}\n\n- ![A mark](../media/mark.svg) and its name\n\n:::',
    ':::list{colors="own"}\n\nOnly words.\n\n:::',
    // Cards that lead on within a card that leads on: the link of an inner card's heading is that card's own.
    card('### [A page](/a/)', ':::cards{type="navigation"}\n\n#### [Inner](/b/)\n\nIts text.\n\n:::'),
    // A text with a link and a footnote's mark: told of both, and its links taken out as any text's.
    `${card('### [A page](/a/)', 'See [also](/b/).[^n]')}\n\n[^n]: A note.`,
  ];
  const times = (found, name) => found.filter((one) => one.name === name).length;
  let acts = 0;
  for (const body of [...REASONS.map(([, , one]) => one), ...FURTHER]) {
    const before = refusals(body);
    assert.ok(before.length > 0, body);
    for (const refusal of before) {
      for (const act of refusal.acts ?? []) {
        const at = `${refusal.name}: ${JSON.stringify(act)} in\n${body}`;
        const after = done(body, act);
        assert.notEqual(after, null, `the field does it: ${at}`);
        const left = refusals(after);
        assert.ok(times(left, refusal.name) < times(before, refusal.name), `its reason is gone: ${at}\n${after}`);
        assert.deepEqual([...new Set(left.map((one) => one.name))].filter((name) => times(left, name) > times(before, name)), [], `no new refusal: ${at}\n${after}`);
        acts += 1;
      }
    }
  }
  assert.ok(acts > 45, `${acts} acts`);
  // What the bodies above hold to: where an act would bring another reason, it is not offered.
  const offered = (body, name) => refusals(body).filter((one) => one.name === name).map((one) => (one.acts ?? []).map((act) => [act.act, act.attribute ?? act.block ?? act.mark, act.path]));
  assert.deepEqual(offered(FURTHER[0], 'navigation-further-link'), [[['unmark', 'a', '1.1']], [['unmark', 'a', '1.3']]]);
  assert.deepEqual(offered(FURTHER[1], 'navigation-further-link'), [[['unmark', 'a', '1.2.2']], [['unmark', 'a', '1.2.3']]]);
  assert.deepEqual(offered(FURTHER[2], 'navigation-further-link'), [[['unmark', 'a', '1.2.2']], [['unmark', 'a', '1.2.3.1']]]);
  assert.deepEqual(refusals(FURTHER[3]).map((one) => [one.name, one.block.path, one.acts ?? []]), [['navigation-further-link', '1.2.1', []]]);
  assert.deepEqual(refusals(FURTHER[4]).map((one) => one.name), ['no-headings', 'people-markers', 'people-symbol']);
  assert.deepEqual(offered(FURTHER[5], 'no-headings'), [[]]);
  assert.deepEqual(offered(FURTHER[6], 'navigation-markers'), [[['unset', 'markers', '1']]]);
  assert.deepEqual(refusals(FURTHER[7]).map((one) => [one.name, one.block.path]), [['no-headings', '1'], ['before-first-heading', '1.2']]);
  assert.deepEqual(offered(FURTHER[9], 'cta-centered'), [[['unset', 'align', '1']]]);
  assert.deepEqual(offered(FURTHER[10], 'cta-centered'), [[['unset', 'align', '1']]]);
  assert.deepEqual(offered(FURTHER[11], 'columns-blocks'), [[]]);
  assert.deepEqual(offered(FURTHER[12], 'colors-without-logos'), [[['unset', 'colors', '1']]]);
  assert.deepEqual(offered(FURTHER[13], 'colors-without-logos'), [[['unset', 'colors', '1']]]);
  assert.deepEqual(refusals(FURTHER[15]).map((one) => [one.name, one.block.path, one.acts ?? []]), [['navigation-further-link', '1.2.1', []]]);
  assert.deepEqual(refusals(FURTHER[16]).map((one) => [one.name, one.block.path, one.acts ?? []]), [['navigation-further-link', '1.2', [{ act: 'unmark', path: '1.2', mark: 'a' }]], ['navigation-footnote', '1.2', []]]);
});

// A card that leads on is a link as a whole unless a block of it holds a link, which the check reads from the editor's
// tree and the card from what the core drew (konzilo/konzilo-design#79). For every kind of block the core can hand a
// card, the core's model of it is the one test/directive-checks.test.js holds the check to, its intake refuses the place
// that holds the link, with the act where its field can do it, and its build draws that card, and no other, as no link
// as a whole.
test('for every kind of block the core hands a card that leads on, its intake refuses a further link exactly where its build draws the card as no link as a whole', { skip: why ?? false, timeout: 600000 }, async () => {
  const { refusals, blocksOf } = await intakeOf();
  const { default: rules } = await import(new URL(`file://${join(core, 'src/format/rules.json')}`).href, { with: { type: 'json' } });
  // A master's address is written by the intake with its hash, so a model is compared without it.
  const model = (blocks) => JSON.parse(JSON.stringify(blocks, (key, value) => (key === 'src' ? 'a master' : value)));
  // The core's elements a model shows: a block by its type, a component by its element, and a formula and a footnote's
  // mark in a text.
  const shown = new Set();
  const elementsIn = (node) => {
    if (node === null || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(elementsIn);
    if (typeof node.type === 'string') shown.add(node.type === 'directive' ? node.element : { math: 'inline-math', footnote: 'footnotes' }[node.type] ?? node.type);
    Object.values(node).forEach(elementsIn);
  };
  for (const one of CARD_BLOCKS) {
    const body = cardsOf([one]);
    const [heading, ...blocks] = blocksOf(body, 'cards');
    assert.equal(heading.type, 'heading', one.kind);
    assert.deepEqual(model(blocks), model(one.blocks), `${one.kind}: the core's model`);
    elementsIn(blocks);
    assert.deepEqual(refusals(body).map((refusal) => [refusal.name, refusal.block.path, refusal.acts ?? []]),
      one.reasons.map(({ place, act, name }) => [name, `1.${place}`, act ? [{ act: 'unmark', path: `1.${place}`, mark: 'a' }] : []]), one.kind);
  }
  // Every element of the core's stands in a card above, but the one this site's pages do not take, a leaf with no body
  // as a form is: an element the core adds fails here until a card holds it.
  assert.deepEqual(Object.keys(rules.elements).filter((name) => !shown.has(name)), ['consent-objection']);
  if (!existsSync(join(site, 'dist/pages/links/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const html = main(readFileSync(join(site, 'dist/pages/links/index.html'), 'utf8'));
  // Each card from its own tag on, a card's eyebrow and its picture standing before its heading.
  const cards = html.split(/(?=<article class="kn-card")/);
  for (const one of CARD_BLOCKS) {
    const card = cards.map((from) => new RegExp(`^<article class="kn-card" data-kn-variant="link"[^>]*>.*?<h3 class="kn-card-heading"[^>]*><a( class="kn-card-link")? href="/a/">${one.kind}</a>`, 's').exec(from)).find(Boolean);
    assert.ok(card, `${one.kind}: a card`);
    assert.equal(card[1] !== undefined, one.reasons.length === 0, `${one.kind}: a link as a whole only where no block of it holds a link`);
  }
});

// A page of the kind the demo's are, an opening over bands of cards and a call to action, with three of them written
// as the site cannot draw them: each refusal stands on the block it is about, the setting, the heading and the block
// after the actions, and is told in the interface language.
test('a refused component on a page of bands gives its refusal on the right block, in Swedish and in British English', { skip: why ?? false }, async () => {
  const { refusals, partsIn, lineOf } = await intakeOf();
  const body = md`::::hero

Solar, storage and charging for the buildings you already own.

:::list{type="actions"}

- **[Book a visit](/visit/)**

:::

::::

::::section{surface="tint" align="center"}

![A roof of panels](../media/roof.webp)

## What we build

Rooftop solar, battery storage and fleet charging.

::::

::::section

:::cards{type="navigation"}

Where most visitors are going

### [Solutions](/solutions/)

Rooftop solar and battery storage.

### Customers

What we built, and what it changed.

:::

::::

::::section{type="cta" surface="accent"}

## Ready for the first roof?

:::list{type="actions"}

- **[Book a visit](/visit/)**

:::

We visit at no cost.

::::`;
  const found = refusals(body);
  assert.deepEqual(found.map((one) => [one.name, one.block.path, one.block.name]), [
    ['centered-picture', '2', 'section'],
    ['navigation-no-link', '3.1.4', 'heading'],
    ['cta-after-actions', '4.3', 'paragraph'],
  ]);
  const [centred, link, after] = found;
  // The section's, at its setting, with the act that takes it out.
  assert.equal(centred.attribute, 'align');
  assert.equal(lineOf(body, centred.written.line).slice(centred.written.column - 1, centred.written.column - 1 + centred.written.length), 'align="center"');
  assert.deepEqual(centred.acts, [{ act: 'unset', path: '2', attribute: 'align' }]);
  assert.deepEqual(partsIn('sv', centred), {
    short: 'Centrerad sektion som börjar med en bild',
    what: 'En sektion som börjar med en bild placerar bilden bredvid rubriken och texten. Då finns det ingen mitt som de kan stå i, så inställningen ”Justering” skulle ignoreras.',
    how: 'Ta bort inställningen ”Justering”, eller flytta ned bilden under rubriken.',
  });
  assert.deepEqual(partsIn('en', centred), {
    short: 'Centred section that begins with an image',
    what: 'A section that begins with an image sets the image beside its heading and text. Then there is no middle for them to stand in, so the setting ‘Alignment’ would be dropped.',
    how: 'Take out the setting ‘Alignment’, or move the image down below the heading.',
  });
  // The heading of the card that leads nowhere, within the cards within the section, on its own line.
  assert.equal(lineOf(body, link.line), '### Customers');
  assert.deepEqual(partsIn('sv', link), {
    short: 'Länkkort utan länk',
    what: 'Ett kort av typen ”navigation” leder vidare genom länken i sin rubrik. Den här rubriken innehåller ingen länk, så kortet skulle ritas som ett länkkort, med sin pil, utan att leda någonstans.',
    how: 'Gör rubriken till en länk dit kortet ska leda.',
  });
  assert.deepEqual(partsIn('en', link), {
    short: 'Link card without a link',
    what: 'A card of the type ‘navigation’ leads on by the link in its heading. This heading holds no link, so its card would be drawn as a link card, with its arrow, and lead nowhere.',
    how: 'Make the heading a link to where the card leads.',
  });
  // The one sentence the command line and the build log print, in British English: where, what is wrong and what to do.
  assert.match(link.message, /block 3\.1\.4 \(heading\), line \d+: A card of the type ‘navigation’ leads on by the link in its heading\. This heading holds no link, so its card would be drawn as a link card, with its arrow, and lead nowhere\. Make the heading a link to where the card leads\.$/);
  assert.match(centred.message, /so the setting ‘Alignment’ would be dropped\. Take out the setting ‘Alignment’, or move the image down below the heading\.$/);
  // The paragraph after the call to action's actions.
  assert.equal(lineOf(body, after.line), 'We visit at no cost.');
  assert.deepEqual(partsIn('sv', after), {
    short: 'Block efter knapparna',
    what: 'En sektion av typen ”cta”, en uppmaning, ritar sina knappar, en formaterad lista av typen ”actions”, sist, bredvid texten eller under den. Det här blocket står efter knapparna, så det skulle ritas före dem och inte där det står.',
    how: 'Flytta upp det ovanför knapparna, eller till en egen sektion.',
  });
  assert.deepEqual(partsIn('en', after), {
    short: 'Block after the actions',
    what: 'A section of the type ‘cta’, a call to action, draws its actions, a styled list of the type ‘actions’, last, beside its text or under it. This block stands after the actions, so it would be drawn before them, not where it is written.',
    how: 'Move it up above the actions, or to a section of its own.',
  });
});

// A body's image drawn by the package's article body in a site the core builds, at a phone's width: a browser loads the
// version of it that covers the width the design draws it at, at the screen's density, and no other (issue #36; the
// core's ADR 0022 measured the same of its own defaults).
const ENGINES = Object.entries({ firefox, webkit, chromium }).filter(([, type]) => existsSync(type.executablePath()));
// An attribute of an <img> as the built HTML writes it, its entities read; and its srcset's candidates, each its address
// and width.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#38': '&', '#39': "'" };
const attributeOf = (img, name) => new RegExp(`\\b${name}="([^"]*)"`).exec(img)?.[1].replace(/&(amp|lt|gt|quot|#38|#39);/g, (_, entity) => ENTITIES[entity]);
const candidatesOf = (img) => attributeOf(img, 'srcset').split(', ').map((candidate) => {
  const [url, w] = candidate.trim().split(/\s+/);
  return { url, width: Number(w.slice(0, -1)) };
});
test('in a designed site built by the core, a body\'s image at a phone\'s width loads the version that covers how wide the design draws it, and about twice as wide at density 2', { skip: why ?? false, timeout: 600000 }, async (t) => {
  if (!existsSync(join(site, 'dist/articles/water/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const { body } = imageContexts(JSON.parse(readFileSync(join(site, 'design/site.design.json'), 'utf8')).resolved);
  const html = readFileSync(join(site, 'dist/articles/water/index.html'), 'utf8');
  const img = /<div class="kn-reading-area-flow kn-body-text">[\s\S]*?<figure><button class="konzilo-lightbox-open"[^>]*><img ([^>]*)>/.exec(html)?.[1];
  assert.ok(img, 'the article\'s body draws its image');
  assert.equal(attributeOf(img, 'sizes'), body.sizes, 'the core writes the design\'s sizes');
  const candidates = candidatesOf(img);
  // The master is 1600 px wide, so each of the body's and the lightbox's widths up to it, and the master's own in place
  // of those wider and of 1440, within a tenth of it (the core's ADR 0022).
  assert.deepEqual(candidates.map(({ width }) => width), [360, 509, 720, 1018, 1600]);
  const server = await serve(join(site, 'dist'));
  try {
    for (const [engine, type] of ENGINES) {
      const browser = await type.launch();
      try {
        const loaded = {};
        for (const density of [1, 2]) {
          const context = await browser.newContext({ viewport: { width: 400, height: 800 }, deviceScaleFactor: density });
          const tab = await context.newPage();
          const requested = new Set();
          tab.on('request', (request) => requested.add(new URL(request.url()).pathname));
          await tab.goto(`${server.origin}/articles/water/`);
          const figure = tab.locator('.kn-reading-area-flow figure img').first();
          await figure.scrollIntoViewIfNeeded();
          await tab.waitForFunction(() => { const image = document.querySelector('.kn-reading-area-flow figure img'); return image.complete && image.naturalWidth > 0; });
          const { drawn, current, elsewhere } = await figure.evaluate((image) => ({
            drawn: image.getBoundingClientRect().width,
            current: new URL(image.currentSrc).pathname,
            // The same master's versions other pictures on the page draw, as the article's opening and the lightbox do.
            elsewhere: [...document.querySelectorAll('img')].filter((other) => other !== image && other.currentSrc).map((other) => new URL(other.currentSrc).pathname),
          }));
          const where = `${engine} at density ${density}: drawn ${drawn} px, ${current} loaded of ${candidates.map(({ width }) => width)}`;
          const chosen = candidates.find(({ url }) => url === current);
          assert.ok(chosen, where);
          // The narrowest version at least as wide as the image is drawn at this density, or the one under it, which
          // Chromium takes where it is near enough: never one wider than covers it.
          const need = drawn * density;
          const covering = candidates.find(({ width }) => width >= need);
          const under = candidates.filter(({ width }) => width < need).at(-1);
          assert.ok(chosen === covering || chosen === under, where);
          assert.deepEqual([...requested].filter((path) => candidates.some(({ url }) => url === path) && (path === current || !elsewhere.includes(path))), [current], `${where}: no other version of it is loaded`);
          loaded[density] = chosen.width;
          t.diagnostic(`${engine}, density ${density}: drawn ${drawn} px, loaded the ${chosen.width} px version`);
          await context.close();
        }
        assert.ok(loaded[2] / loaded[1] >= 1.4 && loaded[2] / loaded[1] <= 2.9, `${engine}: ${loaded[1]} px at density 1 and ${loaded[2]} px at density 2`);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

// A hero's picture behind its text in a site the core builds, at a phone's width: a browser loads the version of it that
// covers the picture as the band draws it, at the screen's density, where as a CSS background it loaded the widest
// (issue #40). The band is half the window's height less the header's, taller in its proportions than the picture, so
// the picture is drawn wider than the band, as its height makes it, which its sizes says (konzilo.md, Images).
test('in a designed site built by the core, a hero\'s picture behind its text at a phone\'s width loads the version that covers it as the band draws it, and about twice as wide at density 2', { skip: why ?? false, timeout: 600000 }, async (t) => {
  if (!existsSync(join(site, 'dist/pages/garden/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const resolved = JSON.parse(readFileSync(join(site, 'design/site.design.json'), 'utf8')).resolved;
  const html = readFileSync(join(site, 'dist/pages/garden/index.html'), 'utf8');
  const img = /<img class="kn-band-picture" ([^>]*)>/.exec(html)?.[1];
  assert.ok(img, 'the hero draws its picture behind');
  // The band's, by the hero's height and the picture's proportions, 1600 × 1000.
  assert.deepEqual([attributeOf(img, 'width'), attributeOf(img, 'height')], ['1600', '1000']);
  assert.equal(attributeOf(img, 'sizes'), pictureSizes(resolved, 'band', { height: resolved.hero.height, ratio: 1.6 }), 'the band\'s sizes, as tall as the hero');
  assert.equal(attributeOf(img, 'sizes'), 'max(100vw, 80vh)');
  const candidates = candidatesOf(img);
  // The core gives a body's image the body's and the lightbox's widths, up to the master's 1600 px.
  assert.deepEqual(candidates.map(({ width }) => width), [360, 509, 720, 1018, 1600]);
  const server = await serve(join(site, 'dist'));
  try {
    for (const [engine, type] of ENGINES) {
      const browser = await type.launch();
      try {
        const loaded = {};
        for (const density of [1, 2]) {
          const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: density });
          const tab = await context.newPage();
          const requested = new Set();
          tab.on('request', (request) => requested.add(new URL(request.url()).pathname));
          await tab.goto(`${server.origin}/pages/garden/`);
          await tab.waitForFunction(() => { const image = document.querySelector('.kn-band-picture'); return image.complete && image.naturalWidth > 0; });
          const { band, drawn, current, elsewhere } = await tab.evaluate(() => {
            const image = document.querySelector('.kn-band-picture');
            const box = image.getBoundingClientRect();
            return {
              band: image.parentElement.getBoundingClientRect(),
              // Covering its box, as wide as the box or as its height times the picture's proportions.
              drawn: Math.max(box.width, box.height * image.naturalWidth / image.naturalHeight),
              current: new URL(image.currentSrc).pathname,
              // The same master's versions other pictures on the page draw, as the section's photo and a card's.
              elsewhere: [...document.querySelectorAll('img')].filter((other) => other !== image && other.currentSrc).map((other) => new URL(other.currentSrc).pathname),
            };
          });
          const where = `${engine} at density ${density}: drawn ${drawn} px, ${current} loaded of ${candidates.map(({ width }) => width)}`;
          // The band is taller in its proportions than the picture, so the picture is drawn wider than it, by its height.
          assert.ok(drawn > band.width * 1.2, `${where}: wider than the band, ${band.width} × ${band.height} px`);
          const chosen = candidates.find(({ url }) => url === current);
          assert.ok(chosen, where);
          // The narrowest version at least as wide as the picture is drawn at this density, which all three engines take
          // here; with the band's width alone, 100vw, they took 509 px and 1018 px, narrower than drawn.
          assert.equal(chosen, candidates.find(({ width }) => width >= drawn * density), where);
          assert.deepEqual([...requested].filter((path) => candidates.some(({ url }) => url === path) && (path === current || !elsewhere.includes(path))), [current], `${where}: no other version of it is loaded`);
          loaded[density] = chosen.width;
          t.diagnostic(`${engine}, density ${density}: drawn ${drawn} px, loaded the ${chosen.width} px version`);
          await context.close();
        }
        assert.ok(loaded[2] / loaded[1] >= 1.4 && loaded[2] / loaded[1] <= 2.9, `${engine}: ${loaded[1]} px at density 1 and ${loaded[2]} px at density 2`);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

// A card's picture in a series of three across a band, in a site the core builds, at a phone's width, a 64rem window
// and a wide one: a browser loads the narrowest version that covers the width the design draws it at, by the number of
// cards, where it loaded the body's, Narrow's on a wide window (issue #38); and on the 64rem window, where the widest of
// every place a series stands in is a narrower row's one column, 31.11rem, the band's own, 17.9rem, 360 px at density 1
// and 720 px at density 2, where it loaded 509 and 1018 px (issue #44).
test('in a designed site built by the core, a card\'s picture in :::cards loads the version that covers how wide its series draws it, on a phone, a 64rem window and a wide screen, at density 1 and 2', { skip: why ?? false, timeout: 600000 }, async (t) => {
  if (!existsSync(join(site, 'dist/pages/beds/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const resolved = JSON.parse(readFileSync(join(site, 'design/site.design.json'), 'utf8')).resolved;
  const html = readFileSync(join(site, 'dist/pages/beds/index.html'), 'utf8');
  const pictures = [...html.matchAll(/<img class="kn-card-picture" ([^>]*)>/g)].map(([, attributes]) => attributes);
  assert.equal(pictures.length, 3, 'the series draws its three pictures');
  // A picture of 16:10 in a crop of 16:9 is as wide as its card, in the band its section's layout puts it across.
  for (const img of pictures) assert.equal(attributeOf(img, 'sizes'), seriesPicture(resolved, 3, { ratio: 1.6, place: 'across' }).sizes, 'a series of three\'s sizes across a band, in place of the body\'s');
  const candidates = candidatesOf(pictures[0]);
  // The core's body's and lightbox's widths, up to the master's 1600 px.
  assert.deepEqual(candidates.map(({ width }) => width), [360, 509, 720, 1018, 1600]);
  const server = await serve(join(site, 'dist'));
  try {
    for (const [engine, type] of ENGINES) {
      const browser = await type.launch();
      try {
        for (const [width, height] of [[390, 844], [1024, 768], [1440, 900]]) {
          for (const density of [1, 2]) {
            const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: density });
            const tab = await context.newPage();
            const requested = new Set();
            tab.on('request', (request) => requested.add(new URL(request.url()).pathname));
            await tab.goto(`${server.origin}/pages/beds/`);
            const card = tab.locator('.kn-card-picture').first();
            await card.scrollIntoViewIfNeeded();
            await tab.waitForFunction(() => [...document.querySelectorAll('.kn-card-picture')].every((image) => image.complete && image.naturalWidth > 0));
            const { drawn, current } = await card.evaluate((image) => ({ drawn: image.getBoundingClientRect().width, current: new URL(image.currentSrc).pathname }));
            const chosen = candidates.find(({ url }) => url === current);
            const where = `${engine} at ${width} px, density ${density}: drawn ${drawn} px, ${current} loaded of ${candidates.map(({ width: w }) => w)}`;
            assert.ok(chosen, where);
            // The narrowest version at least as wide as the picture is drawn at this density, which all three engines
            // take here; with the body's sizes a wide window loaded the 720 px version, and 1600 px at density 2.
            assert.equal(chosen, candidates.find(({ width: w }) => w >= drawn * density), where);
            if (width === 1024) assert.equal(chosen.width, [360, 720][density - 1], `${where}: across a band on a 64rem window`);
            assert.deepEqual([...requested].filter((path) => candidates.some(({ url }) => url === path)), [current], `${where}: the three cards load that version alone`);
            t.diagnostic(`${engine}, ${width} px, density ${density}: drawn ${drawn} px, loaded the ${chosen.width} px version`);
            await context.close();
          }
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

// The pictures the package's presentations, "Read more" and an article's opening make through Astro's getImage(), in
// a site the core builds: each in the widths and with the sizes of where the design draws it (issue #39).
// Each post list on a page, its presentation and its teasers' pictures, up to the next list or the end of its section.
const listsOf = (html) => html.split('<div class="kn-post-list"').slice(1).map((chunk) => ({
  presentation: /^[^>]*data-kn-presentation="(\w+)"/.exec(chunk)[1],
  number: /^[^>]*data-kn-number="1"/.test(chunk) ? 1 : undefined,
  pictures: [...chunk.split('</section>')[0].matchAll(/<img class="kn-card-picture" ([^>]*)>/g)].map(([, attributes]) => attributes),
}));
// A picture of the fixture's master, 1600 px wide, has no version above it or within a tenth below it, such as 1440 px
// (issue #42).
function noNearDuplicate(img, what) {
  const widths = candidatesOf(img).map(({ width }) => width);
  assert.ok(widths.every((width) => width < 0.9 * 1600 || width === 1600), `${what}: ${widths}`);
}

test('in a designed site built by the core, each teaser\'s picture and an article opening\'s carry the widths and sizes of where the design draws them', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/pages/journal/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const resolved = JSON.parse(readFileSync(join(site, 'design/site.design.json'), 'utf8')).resolved;
  // The master is 1600 px wide, so each picture is made in the widths asked for below 1440 px, a tenth below the master,
  // and the master's own in place of those from 1440 px up, whether or not one asked for is wider than it: the package
  // asks for them so, and the core makes them so where one is wider (its versionWidths(), ADR 0022; the owner,
  // 2026-11-26).
  const ofMaster = (widths) => (widths.every((width) => width < 0.9 * 1600) ? widths : [...widths.filter((width) => width < 0.9 * 1600), 1600]);
  // A section's featured and filtered lists, which stand at Narrow beside its form, and a lone teaser beside a quotation,
  // which fills its column, each told its place by the section as it renders the list's slot (issue #47).
  const garden = listsOf(readFileSync(join(site, 'dist/pages/garden/index.html'), 'utf8')).map((list, at) => ({ ...list, place: ['narrow', 'narrow', 'columns'][at], told: true }));
  assert.deepEqual(garden.map(({ presentation }) => presentation), ['featured', 'filtered', 'cards']);
  // A list in a section across a band, and one in a card's words there, told the parts it stands within (issue #47).
  const journal = listsOf(readFileSync(join(site, 'dist/pages/journal/index.html'), 'utf8')).map((list) => ({ ...list, place: 'across', told: true }));
  const inCard = listsOf(readFileSync(join(site, 'dist/pages/slots/index.html'), 'utf8')).slice(0, 1).map((list) => ({ ...list, place: { within: [{ series: 2 }] }, told: true }));
  assert.deepEqual([...journal, ...inCard].map(({ presentation, pictures }) => [presentation, pictures.length]), [['cards', 3], ['cards', 2]]);
  // A term's page, a list across a band of its own; an article's "Other articles", a list a template places in a section:
  // each drawn by a template, which tells its presentation nothing.
  const term = listsOf(readFileSync(join(site, 'dist/category/guides/index.html'), 'utf8')).map((list) => ({ ...list, place: 'across' }));
  const soil = readFileSync(join(site, 'dist/articles/soil/index.html'), 'utf8');
  // Lists of one post across a band: one asked for alone, in cards and in featured, and one of three that found one, each
  // across its row (issues #17 and #59); then the same of a topic only one post holds (issue #53).
  const one = listsOf(readFileSync(join(site, 'dist/pages/one/index.html'), 'utf8')).map((list) => ({ ...list, place: 'across', told: true }));
  assert.deepEqual(one.map(({ presentation, number, pictures }) => [presentation, number, pictures.length]), [['cards', 1, 1], ['featured', 1, 1], ['cards', 1, 1], ['cards', 1, 1], ['featured', 1, 1], ['cards', 1, 1]]);
  for (const { presentation, number, pictures, place, told = false } of [...garden, ...journal, ...inCard, ...one, ...term, ...listsOf(soil).map((list) => ({ ...list, place: 'across' }))]) {
    // Each of the master, 1600 × 1000: made in the widths of its place where the part around it told the presentation
    // (issue #47), else in those of the widest place a list stands in, and given by the section around it the sizes of
    // where it stands (issue #44), the one post a list asked for across its row (issue #17).
    const ratios = Array(pictures.length).fill(1.6);
    const [made, said] = [teaserPictures(resolved, presentation, pictures.length, ratios, told ? { place, number } : { number }), teaserPictures(resolved, presentation, pictures.length, ratios, { place, number })];
    assert.ok(pictures.length > 0, presentation);
    pictures.forEach((img, at) => {
      const what = `${presentation} of ${pictures.length} ${JSON.stringify(place)}, teaser ${at}`;
      assert.equal(attributeOf(img, 'sizes'), said[at].sizes, what);
      assert.deepEqual(candidatesOf(img).map(({ width }) => width), ofMaster(made[at].widths), what);
      noNearDuplicate(img, what);
    });
  }
  assert.equal(garden[2].pictures.length, 1, 'one teaser beside the quotation');
  // The pictures of a list of rows across a band, told their place by the section around it (issue #12).
  const inRows = [...readFileSync(join(site, 'dist/pages/rows/index.html'), 'utf8').matchAll(/<a class="kn-content-picture"[^>]*><img ([^>]*)>/g)].map(([, attributes]) => attributes);
  assert.equal(inRows.length, 3);
  // Made by the presentation from the master's proportions, 1600 × 1000; the section writes each its sizes from the
  // picture's own width and height, as it does a card's, which a row's 3:2 crop draws a hair wider than 16:10 says.
  const [row] = teaserPictures(resolved, 'rows', 3, [1.6, 1.6, 1.6], { place: 'across' });
  const placed = teaserPictures(resolved, 'rows', 3, inRows.map((img) => ratioFrom(attributeOf(img, 'width'), attributeOf(img, 'height'))), { place: 'across' });
  inRows.forEach((img, at) => {
    assert.equal(attributeOf(img, 'sizes'), placed[at].sizes);
    assert.ok(Math.abs(ratioFrom(attributeOf(img, 'width'), attributeOf(img, 'height')) - 1.6) < 0.005);
    assert.deepEqual(candidatesOf(img).map(({ width }) => width), ofMaster(row.widths));
  });
  // The covers in a list of reports across a band, as wide as a row's picture and whole, told their place by the section
  // around it, made from their master, 1240 × 1754 (issue #45).
  const covers = [...readFileSync(join(site, 'dist/pages/reports/index.html'), 'utf8').matchAll(/<a class="kn-content-picture"[^>]*data-kn-cover><img ([^>]*)>/g)].map(([, attributes]) => attributes);
  assert.equal(covers.length, 2);
  const [, cover] = teaserPictures(resolved, 'rows', 2, [1.6, 1240 / 1754], { place: 'across', covers: [false, true] });
  for (const img of covers) {
    assert.equal(attributeOf(img, 'sizes'), cover.sizes);
    assert.notEqual(cover.sizes, row.sizes);
    assert.deepEqual(candidatesOf(img).map(({ width }) => width), masterWidths(cover.widths, 1240));
    noNearDuplicate(img, 'a cover');
  }
  // "Read more", a series of its related posts across a band, where it always stands, so it is made in the widths of an
  // item there too.
  const more = /<h2 class="kn-heading-group-heading" data-kn-type="heading-2">Read more<\/h2>[\s\S]*?<\/section>/.exec(soil)[0];
  const related = [...more.matchAll(/<img class="kn-card-picture" ([^>]*)>/g)].map(([, attributes]) => attributes);
  assert.ok(related.length > 0);
  const across = seriesPicture(resolved, related.length, { list: true, ratio: 1.6, place: 'across' });
  for (const img of related) {
    assert.equal(attributeOf(img, 'sizes'), across.sizes);
    assert.deepEqual(candidatesOf(img).map(({ width }) => width), ofMaster(across.widths));
  }
  // The opening's main image behind its text, as the default design puts it, across the band and as tall as the hero, by
  // the picture's proportions, 1600 × 1000.
  const opening = /<section class="kn-band kn-hero kn-article-opening"[\s\S]*?<img class="kn-band-picture" ([^>]*)><\/section>/.exec(soil)?.[1];
  assert.ok(opening, 'the opening draws its main image behind its text');
  const hero = heroPictureOf(resolved, { ratio: 1.6 });
  assert.equal(attributeOf(opening, 'sizes'), hero.sizes);
  assert.equal(hero.sizes, 'max(100vw, 80vh)');
  assert.deepEqual(candidatesOf(opening).map(({ width }) => width), ofMaster(hero.widths));
  noNearDuplicate(opening, 'the opening');
});

// A teaser card's picture in a list of three across a band, at a phone's width, a 64rem window and a wide one: a browser
// loads the narrowest version that covers the width the design draws it at, where the hand-set sizes loaded wider
// (issue #39), and on the 64rem window, by the band's own width, 360 px at density 1 and 720 px at density 2 (issue #44).
test('in a designed site built by the core, a teaser card\'s picture loads the version that covers how wide it is drawn, on a phone, a 64rem window and a wide screen, at density 1 and 2', { skip: why ?? false, timeout: 600000 }, async (t) => {
  if (!existsSync(join(site, 'dist/pages/journal/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const resolved = JSON.parse(readFileSync(join(site, 'design/site.design.json'), 'utf8')).resolved;
  const [list] = listsOf(readFileSync(join(site, 'dist/pages/journal/index.html'), 'utf8'));
  assert.equal(list.pictures.length, 3, 'the list draws three teasers');
  for (const img of list.pictures) assert.equal(attributeOf(img, 'sizes'), teaserPictures(resolved, 'cards', 3, [1.6, 1.6, 1.6], { place: 'across' })[0].sizes);
  const candidates = candidatesOf(list.pictures[0]);
  // The ladder's steps from the one that covers it on the narrowest window to the one that covers it at its widest on a
  // dense screen, 1440 px, which is within a tenth below the 1600 px master, so made at the master's width instead.
  assert.deepEqual(candidates.map(({ width }) => width), [360, 509, 720, 1018, 1600]);
  const server = await serve(join(site, 'dist'));
  try {
    for (const [engine, type] of ENGINES) {
      const browser = await type.launch();
      try {
        for (const [width, height] of [[390, 844], [1024, 768], [1440, 900]]) {
          for (const density of [1, 2]) {
            const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: density });
            const tab = await context.newPage();
            const requested = new Set();
            tab.on('request', (request) => requested.add(new URL(request.url()).pathname));
            await tab.goto(`${server.origin}/pages/journal/`);
            const card = tab.locator('.kn-card-picture').first();
            await card.scrollIntoViewIfNeeded();
            await tab.waitForFunction(() => [...document.querySelectorAll('.kn-card-picture')].every((image) => image.complete && image.naturalWidth > 0));
            const { drawn, current } = await card.evaluate((image) => ({ drawn: image.getBoundingClientRect().width, current: new URL(image.currentSrc).pathname }));
            const chosen = candidates.find(({ url }) => url === current);
            const where = `${engine} at ${width} px, density ${density}: drawn ${drawn} px, ${current} loaded of ${candidates.map(({ width: w }) => w)}`;
            assert.ok(chosen, where);
            // The narrowest version at least as wide as the picture is drawn at this density.
            assert.equal(chosen, candidates.find(({ width: w }) => w >= drawn * density), where);
            if (width === 1024) assert.equal(chosen.width, [360, 720][density - 1], `${where}: across a band on a 64rem window`);
            assert.deepEqual([...requested].filter((path) => candidates.some(({ url }) => url === path)), [current], `${where}: the three teasers load that version alone`);
            t.diagnostic(`${engine}, ${width} px, density ${density}: drawn ${drawn} px, loaded the ${chosen.width} px version`);
            await context.close();
          }
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

// A row's picture in a list of rows across a band, as Content Row draws it in a section's body: a browser loads the
// narrowest version that covers it, and each row stands on its own hairline, no margin of body text's lists between them
// (issue #12).
test('in a designed site built by the core, a row\'s picture and a document\'s cover load the version that covers how wide its row draws it, on two phones, a 64rem window and a wide screen, at density 1 and 2', { skip: why ?? false, timeout: 600000 }, async (t) => {
  if (!existsSync(join(site, 'dist/pages/rows/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const [img] = [...readFileSync(join(site, 'dist/pages/rows/index.html'), 'utf8').matchAll(/<a class="kn-content-picture"[^>]*><img ([^>]*)>/g)].map(([, attributes]) => attributes);
  const candidates = candidatesOf(img);
  const server = await serve(join(site, 'dist'));
  try {
    for (const [engine, type] of ENGINES) {
      const browser = await type.launch();
      try {
        for (const [width, height] of [[360, 780], [390, 844], [1024, 768], [1440, 900]]) {
          for (const density of [1, 2]) {
            const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: density });
            const tab = await context.newPage();
            await tab.goto(`${server.origin}/pages/rows/`);
            const picture = tab.locator('.kn-content-picture img').first();
            await picture.scrollIntoViewIfNeeded();
            await tab.waitForFunction(() => [...document.querySelectorAll('.kn-content-picture img')].every((image) => image.complete && image.naturalWidth > 0));
            const { drawn, current, row, margins } = await picture.evaluate((image) => ({
              drawn: image.getBoundingClientRect().width,
              current: new URL(image.currentSrc).pathname,
              row: image.closest('.kn-content-row').getBoundingClientRect().width,
              margins: [...document.querySelectorAll('.kn-content-item')].map((item) => getComputedStyle(item).marginBlockStart + ' ' + getComputedStyle(item).marginBlockEnd),
            }));
            const chosen = candidates.find(({ url }) => url === current);
            const where = `${engine} at ${width} px, density ${density}: drawn ${drawn} px in a row of ${row} px, ${current} loaded of ${candidates.map(({ width: w }) => w)}`;
            assert.ok(chosen, where);
            assert.equal(chosen, candidates.find(({ width: w }) => w >= drawn * density), where);
            // Small beside its words: 22% of its row, at least 5rem and at most 14rem; as wide as its row on a phone of 24rem or less.
            assert.ok(Math.abs(drawn - (width <= 24 * 16 ? row : Math.min(224, Math.max(80, 0.22 * row)))) < 1, where);
            assert.ok(margins.every((margin) => margin === '0px 0px'), `${where}: ${margins}`);
            t.diagnostic(`${engine}, ${width} px, density ${density}: drawn ${drawn} px, loaded the ${chosen.width} px version`);
            // A document's cover in a list of reports (issue #45): as wide as a row's picture beside its words, whole at its
            // own proportions, upright, and on a phone still beside its words, smaller; it loads the narrowest version that
            // covers it.
            await tab.goto(`${server.origin}/pages/reports/`);
            const page = tab.locator('.kn-content-picture[data-kn-cover] img').first();
            await page.scrollIntoViewIfNeeded();
            await tab.waitForFunction(() => [...document.querySelectorAll('.kn-content-picture img')].every((image) => image.complete && image.naturalWidth > 0));
            const shown = await page.evaluate((image) => {
              const box = image.getBoundingClientRect();
              const body = image.closest('.kn-content-row').querySelector('.kn-content-body').getBoundingClientRect();
              return { wide: box.width, high: box.height, top: box.top, bodyTop: body.top, beside: body.left >= box.right, current: new URL(image.currentSrc).pathname, row: image.closest('.kn-content-row').getBoundingClientRect().width, srcset: image.getAttribute('srcset') };
            });
            const coverCandidates = shown.srcset.split(', ').map((candidate) => ({ url: candidate.split(' ')[0], width: Number(candidate.split(' ')[1].slice(0, -1)) }));
            const at = `${engine} at ${width} px, density ${density}: a cover drawn ${shown.wide} × ${shown.high} px in a row of ${shown.row} px, ${shown.current} loaded`;
            assert.ok(Math.abs(shown.wide - Math.min(224, Math.max(80, 0.22 * shown.row))) < 1, at);
            assert.ok(Math.abs(shown.high / shown.wide - 1754 / 1240) < 0.02, at);
            assert.ok(shown.beside && Math.abs(shown.top - shown.bodyTop) < 1, at);
            assert.equal(coverCandidates.find(({ url }) => url === shown.current), coverCandidates.find(({ width: w }) => w >= shown.wide * density), at);
            // A document clicked by the mouse keeps the focus, but once the pointer leaves, the row's headline does not look
            // active, as it does while a document is pointed at or focused (issue #45).
            if (width === 1440 && density === 1) {
              const documentLink = tab.locator('.kn-content-document').first();
              await documentLink.evaluate((link) => link.addEventListener('click', (event) => event.preventDefault()));
              const headline = tab.locator('.kn-content-row').first().locator('.kn-content-link');
              const marked = () => headline.evaluate((link) => getComputedStyle(link).textDecorationLine);
              await documentLink.hover();
              assert.equal(await marked(), 'none', `${at}: a document pointed at`);
              await documentLink.click();
              await tab.mouse.move(1, 1);
              assert.equal(await marked(), 'none', `${at}: a document clicked, the pointer gone`);
              await headline.hover();
              assert.equal(await marked(), 'underline', `${at}: the headline pointed at`);
            }
            await context.close();
          }
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

// A WebP's width and height, from its first chunk: lossy, lossless or extended.
function webpSize(bytes) {
  const chunk = bytes.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  if (chunk === 'VP8L') {
    const bits = bytes.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
  }
  if (chunk === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  throw new Error(`not a WebP: ${chunk}`);
}

// A picture an article shows in its body and a list shows as its teaser, the same master, is made once at each width
// the two share: the teaser's widths are the body's ladder, and Astro names a version by the options it is made with,
// which the core's image service makes the same for both, WebP at the core's quality (issue #39).
test('in a designed site built by the core, a picture shown both in an article\'s body and as its teaser is made once at each width the two share', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/pages/journal/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const body = /<div class="kn-reading-area-flow kn-body-text">[\s\S]*?<figure><button class="konzilo-lightbox-open"[^>]*><img ([^>]*)>/.exec(readFileSync(join(site, 'dist/articles/water/index.html'), 'utf8'))?.[1];
  assert.ok(body, 'the article\'s body draws its picture');
  const teaser = /<article class="kn-card"[^>]*><img class="kn-card-picture" ([^>]*)>(?:(?!<\/article>)[\s\S])*href="\/articles\/water\/"/.exec(readFileSync(join(site, 'dist/pages/journal/index.html'), 'utf8'))?.[1];
  assert.ok(teaser, 'the list draws the article\'s teaser with its picture');
  const [inBody, asTeaser] = [body, teaser].map((img) => new Map(candidatesOf(img).map(({ width, url }) => [width, url])));
  // The body's are the body's and the lightbox's widths, up to the master's 1600 px in place of 1440 and those wider; the
  // teaser's go up to 1440, which is within a tenth below the master, so it asks for the master's 1600 px in its place,
  // as the body's does (the owner, 2026-11-26), and shares every version it has.
  const shared = [...asTeaser.keys()].filter((width) => inBody.has(width));
  assert.deepEqual([[...inBody.keys()], [...asTeaser.keys()]], [[360, 509, 720, 1018, 1600], [360, 509, 720, 1018, 1600]]);
  assert.deepEqual(shared, [...asTeaser.keys()]);
  noNearDuplicate(teaser, 'the teaser');
  // The build's files of the master, by their size: each version of the whole picture, 1600 × 1000, once.
  const assets = join(site, 'dist/_astro');
  const files = readdirSync(assets).filter((name) => name.startsWith(PICTURE.replace(/\.webp$/, '')) && name.endsWith('.webp'));
  const whole = files.map((name) => ({ name, ...webpSize(readFileSync(join(assets, name))) })).filter(({ width, height }) => Math.abs(height - width * 1000 / 1600) <= 1);
  for (const width of shared) {
    assert.equal(inBody.get(width), asTeaser.get(width), `${width} px: one address`);
    assert.deepEqual(whole.filter((file) => file.width === width).map(({ name }) => `/_astro/${name}`), [inBody.get(width)], `${width} px: one file, ${whole.map(({ name, width: w }) => `${name} ${w}`).join(', ')}`);
  }
});

// The design crops a gallery's pictures to 4:3, so it names the ratio, and the core makes each version of the crop alone
// around the picture's focal point, while the lightbox shows the whole picture (the core's ADR 0022).
test('in a designed site built by the core, a gallery\'s pictures are versions of their crop to the design\'s ratio, and its lightbox shows them whole', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/articles/seeds/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const { gallery, lightbox } = imageContexts(JSON.parse(readFileSync(join(site, 'design/site.design.json'), 'utf8')).resolved);
  const html = readFileSync(join(site, 'dist/articles/seeds/index.html'), 'utf8').replaceAll('&gt;', '>').replaceAll('&lt;', '<');
  const figure = /<figure class="konzilo-gallery">[\s\S]*?<\/figure>\s*<dialog/.exec(html)?.[0];
  assert.ok(figure, 'the article\'s body draws its gallery');
  assert.doesNotMatch(figure, /data-konzilo-whole/, 'the hidden whole picture is the lightbox\'s, out of the gallery\'s figures');
  const widths = (srcset) => srcset.split(', ').map((candidate) => Number(candidate.trim().split(/\s+/)[1].slice(0, -1)));
  const shown = [...figure.matchAll(/<img ([^>]*?)>/g)].map(([, attributes]) => attributes);
  assert.equal(shown.length, 2);
  for (const attributes of shown) {
    assert.equal(/\bsizes="([^"]*)"/.exec(attributes)[1], gallery.sizes);
    // The 1600 × 1000 master cropped to 4:3 is 1333 × 1000, wider than every width the gallery asks for.
    assert.deepEqual(widths(/\bsrcset="([^"]*)"/.exec(attributes)[1]), gallery.widths);
    // Its size its widest version's, 1018 × 764, 4:3 to the pixel.
    assert.ok(Math.abs(Number(/\bwidth="(\d+)"/.exec(attributes)[1]) / Number(/\bheight="(\d+)"/.exec(attributes)[1]) - 4 / 3) < 0.005, attributes);
  }
  const dialog = /<dialog class="konzilo-modal konzilo-lightbox"[\s\S]*?<\/dialog>/.exec(html.slice(html.indexOf(figure) + figure.length - '<dialog'.length))[0];
  for (const [, attributes] of dialog.matchAll(/<img ([^>]*?)>/g)) {
    assert.deepEqual(widths(/\bsrcset="([^"]*)"/.exec(attributes)[1]), [...lightbox.widths.filter((width) => width < 1440), 1600], 'the whole picture, up to its master');
    assert.ok(Math.abs(Number(/\bwidth="(\d+)"/.exec(attributes)[1]) / Number(/\bheight="(\d+)"/.exec(attributes)[1]) - 1.6) < 0.005, attributes);
  }
});

// The colour a screenshot shows in the middle of an element's start square, where a card's symbol is drawn, once what is
// drawn there holds still.
async function drawnAt(tab, locator) {
  const box = await locator.boundingBox();
  const shot = decodePng(await steady(tab, { clip: { x: box.x, y: box.y, width: box.height, height: box.height } }));
  const at = (Math.floor(shot.height / 2) * shot.width + Math.floor(shot.width / 2)) * shot.channels;
  return [...shot.pixels.subarray(at, at + 3)];
}
const nearColour = (a, b) => a.every((value, i) => Math.abs(value - b[i]) <= 8);
// Every one-colour picture's mask in `scope` decoded, a picture the page asks for apart from its own load, so that the
// engine has it to draw.
const masksDecoded = (scope) => scope.evaluate((element) => Promise.all([...element.querySelectorAll('.kn-one-color')].map((one) => {
  const picture = new Image();
  picture.src = /url\(\s*(["']?)(.*?)\1\s*\)/.exec(getComputedStyle(one).getPropertyValue('--kn-one-color-shape'))[2];
  return picture.decode();
})));

test('in a designed site built by the core, a card\'s symbol is drawn in the accent of its Surface by its shape, in both modes and every engine, and a photo as it is', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/pages/symbols/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const html = main(readFileSync(join(site, 'dist/pages/symbols/index.html'), 'utf8'));
  const marks = [...html.matchAll(/<span class="kn-card-symbol kn-one-color" style="--kn-one-color-shape: url\(&quot;([^"&]+)&quot;\)">(<img [^>]*>)/g)];
  assert.equal(marks.length, 9, 'each symbol is a one-colour picture');
  for (const [, shape, img] of marks) {
    assert.match(img, /\salt(?=[\s>])/, 'its alternative text empty');
    const versions = attributeOf(img, 'srcset') ? candidatesOf(img) : [];
    assert.equal(shape, versions.length ? versions.reduce((a, b) => (b.width < a.width ? b : a)).url : attributeOf(img, 'src'), 'the mask reads the narrowest of the core\'s versions');
  }
  assert.match(marks[0][1], /^\/_astro\/[^"]+\.svg$/, 'an SVG as it was uploaded, from the site\'s root');
  assert.match(marks[1][1], /^\/_astro\/[^"]+\.webp$/, 'any other picture as WebP');
  assert.match(marks[2][1], /^\/_astro\/garden-[^"]+\.webp$/, 'the photo\'s narrowest version');
  const server = await serve(join(site, 'dist'));
  try {
    for (const [engine, type] of ENGINES) {
      const browser = await type.launch();
      try {
        const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        await tab.goto(`${server.origin}/pages/symbols/`);
        for (const mode of ['light', 'dark']) {
          await tab.evaluate((value) => document.documentElement.setAttribute('data-kn-mode', value), mode);
          for (const surface of SYMBOL_SURFACES) {
            const section = tab.locator(`#on-${surface}`);
            await section.scrollIntoViewIfNeeded();
            await tab.waitForFunction((id) => [...document.querySelectorAll(`#${id} .kn-card-symbol img`)].every((image) => image.complete && image.naturalWidth > 0), `on-${surface}`);
            // A swatch of the Surface's accent, beside the series, as the screenshot draws it.
            const fills = await section.evaluate((band) => {
              const swatch = band.querySelector('.kn-band-content').appendChild(document.createElement('i'));
              swatch.className = 'swatch';
              swatch.style.cssText = 'display: block; inline-size: 2rem; block-size: 2rem; background-color: var(--kn-accent)';
              const accent = getComputedStyle(swatch).backgroundColor;
              return [...band.querySelectorAll('.kn-card-symbol')].map((symbol) => getComputedStyle(symbol, '::before').backgroundColor === accent);
            });
            const where = `${engine}, ${mode}, ${surface}`;
            assert.deepEqual(fills, [true, true, true], `${where}: the mask is filled with the accent`);
            await masksDecoded(section);
            const accent = await drawnAt(tab, section.locator('.swatch'));
            const [svg, webp, photo] = await Promise.all([1, 2, 3].map((n) => drawnAt(tab, section.locator(`.kn-card:nth-child(${n}) .kn-card-symbol`))));
            await section.evaluate((band) => band.querySelector('.swatch').remove());
            assert.ok(nearColour(svg, accent), `${where}: the SVG is ${svg}, the accent ${accent}`);
            assert.ok(nearColour(webp, accent), `${where}: the WebP is ${webp}, the accent ${accent}`);
            assert.ok(!nearColour(photo, accent), `${where}: the photo is drawn as it is, ${photo}, not in the accent`);
          }
        }
        assert.equal(await tab.locator('#on-page').getByRole('img').count(), 0, `${engine}: a symbol is decorative beside its heading`);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

test('in a designed site built by the core, a hero\'s logo and a list\'s logos are drawn in the text\'s colour of their Surface by their shape, in both modes and every engine, and a photo as it is', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/pages/logos/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const html = main(readFileSync(join(site, 'dist/pages/logos/index.html'), 'utf8'));
  const marks = [...html.matchAll(/<span class="kn-logo kn-one-color"(?: data-kn-colors="own")? style="--kn-one-color-shape: url\(&quot;([^"&]+)&quot;\)">(<img [^>]*>)<\/span>/g)];
  assert.equal(marks.length, 5 + 2 * 3 * LOGO_SURFACES.length, 'each logo is a one-colour picture');
  // The editor's own colours, as the renderer writes them, and nowhere else (issue #52).
  assert.equal([...html.matchAll(/<span class="kn-logo kn-one-color" data-kn-colors="own" style="[^"]*"><img class="kn-hero-logo"/g)].length, 1, 'the hero\'s logo in its own colours');
  assert.equal([...html.matchAll(/<div class="kn-logos" data-kn-colors="own">/g)].length, LOGO_SURFACES.length, 'each list in its own colours');
  assert.equal([...html.matchAll(/data-kn-colors/g)].length, 1 + LOGO_SURFACES.length, 'no other logo or list has colours of its own');
  for (const [, shape, img] of marks) {
    assert.match(img, /\salt="A [^"]+"/, 'its alternative text kept');
    const versions = attributeOf(img, 'srcset') ? candidatesOf(img) : [];
    const least = /class="kn-hero-logo"/.test(img) ? 512 : 576;
    const covering = versions.filter((one) => one.width >= least);
    const expected = !versions.length ? attributeOf(img, 'src') : covering.length ? covering.reduce((a, b) => (b.width < a.width ? b : a)).url : versions.reduce((a, b) => (b.width > a.width ? b : a)).url;
    assert.equal(shape, expected, 'the mask reads the narrowest of the core\'s versions that covers the logo at density 2');
  }
  assert.match(html, /<a href="\/pages\/garden\/"><span class="kn-logo kn-one-color"[^>]*><img [^>]*alt="A mark with transparency"/, 'a logo that is a link keeps it');
  const server = await serve(join(site, 'dist'));
  try {
    for (const [engine, type] of ENGINES) {
      const browser = await type.launch();
      try {
        const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        await tab.goto(`${server.origin}/pages/logos/`);
        for (const mode of ['light', 'dark']) {
          await tab.evaluate((value) => document.documentElement.setAttribute('data-kn-mode', value), mode);
          const bands = tab.locator('main > .kn-band');
          for (let n = 0; n < await bands.count(); n++) {
            const band = bands.nth(n);
            await band.scrollIntoViewIfNeeded();
            await band.evaluate((element) => Promise.all([...element.querySelectorAll('.kn-logo img')].map((image) => image.decode())));
            // A swatch of the Surface's text colour, in the band's text, as the screenshot draws it.
            const fills = await band.evaluate((element) => {
              const swatch = (element.querySelector('.kn-hero-text') ?? element.querySelector('.kn-band-content')).appendChild(document.createElement('i'));
              swatch.className = 'swatch';
              swatch.style.cssText = 'display: block; inline-size: 2rem; block-size: 2rem; background-color: var(--kn-text)';
              const text = getComputedStyle(swatch).backgroundColor;
              return [...element.querySelectorAll('.kn-logo')].map((one) => one.closest('[data-kn-colors="own"]') !== null || getComputedStyle(one, '::before').backgroundColor === text);
            });
            const where = `${engine}, ${mode}, band ${n + 1}`;
            assert.ok(fills.length > 0 && fills.every(Boolean), `${where}: the mask is filled with the text's colour`);
            await masksDecoded(band);
            // The last band ends below the window, where its swatch stands, so the swatch is brought into view.
            await band.locator('.swatch').scrollIntoViewIfNeeded();
            const text = await drawnAt(tab, band.locator('.swatch'));
            const logos = band.locator('.kn-logo');
            for (let at = 0; at < await logos.count(); at++) {
              const box = await logos.nth(at).boundingBox();
              const shot = decodePng(await steady(tab, { clip: box }));
              const middle = (Math.floor(shot.height / 2) * shot.width + Math.floor(shot.width / 2)) * shot.channels;
              const shown = [...shot.pixels.subarray(middle, middle + 3)];
              const photo = (await logos.nth(at).locator('img').getAttribute('alt')) === 'A photo';
              const own = await logos.nth(at).evaluate((one) => one.closest('[data-kn-colors="own"]') !== null);
              if (photo) assert.ok(!nearColour(shown, text), `${where}: the photo is drawn as it is, ${shown}, not in the text's colour`);
              else if (own) assert.ok(nearColour(shown, [0, 0, 0]), `${where}: logo ${at + 1} in its own colours is ${shown}, its file's black`);
              else assert.ok(nearColour(shown, text), `${where}: logo ${at + 1} is ${shown}, the text ${text}`);
            }
            await band.evaluate((element) => element.querySelector('.swatch').remove());
          }
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

// On paper a list with pages prints the page that is printed, without its pager, and the core's line saying which page
// of how many it is, which konzilo.css draws in small type after where the pager stood, in each of the package's
// presentations; on screen the pager shows and the line does not (issue #46; the core's docs/site-design.md, Printing).
test('in a designed site built by the core, a list with pages prints its line and no pager in each presentation, in every engine, and on screen the pager alone', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/pages/paged-rows/page/2/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  for (const presentation of PAGED) {
    const html = main(readFileSync(join(site, `dist/pages/paged-${presentation}/page/2/index.html`), 'utf8'));
    assert.match(html, new RegExp(`<div class="kn-post-list" data-kn-presentation="${presentation}"[\\s\\S]*<nav class="konzilo-pager"[\\s\\S]*?</nav><p class="konzilo-printed-page" data-konzilo-print>Page 2 of 4 of the list at https://www\\.example\\.com/pages/paged-${presentation}/</p>`), presentation);
  }
  const server = await serve(join(site, 'dist'));
  try {
    for (const [engine, type] of ENGINES) {
      const browser = await type.launch();
      try {
        const tab = await browser.newPage({ viewport: { width: 718, height: 1043 } });
        for (const presentation of PAGED) {
          const label = `${engine}, ${presentation}`;
          await tab.goto(`${server.origin}/pages/paged-${presentation}/page/2/`);
          const seen = async () => tab.evaluate(() => {
            const shown = (node) => node.getClientRects().length > 0;
            const line = document.querySelector('.konzilo-printed-page');
            const list = document.querySelector('.kn-post-list');
            const small = document.createElement('p');
            small.dataset.knType = 'small';
            list.append(small);
            const size = parseFloat(getComputedStyle(small).fontSize);
            small.remove();
            return { pager: [...document.querySelectorAll('.konzilo-pager')].some(shown), line: shown(line), size: parseFloat(getComputedStyle(line).fontSize), small: size, below: line.getBoundingClientRect().top >= list.querySelector('.kn-card, .kn-content-row').getBoundingClientRect().bottom };
          });
          const screen = await seen();
          assert.deepEqual([screen.pager, screen.line], [true, false], `${label}: on screen the pager and not the line`);
          await tab.emulateMedia({ media: 'print' });
          const paper = await seen();
          assert.deepEqual([paper.pager, paper.line, paper.below], [false, true, true], `${label}: on paper the line under the list and no pager`);
          assert.equal(paper.size, paper.small, `${label}: the line in small type`);
          await tab.emulateMedia({ media: 'screen' });
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
});

// A Video Player's poster and link for paper are the design's own, not what the core writes for paper: the core numbers
// the page's links and closes its main content with their addresses, the video's file among them, and gives the page
// its rule, on a page that holds one (issue #46; the core's docs/site-design.md, Printing).
test('in a site built by the core, a page with a Video Player prints its links\' notes, the list of addresses and the core\'s rule', { skip: why ?? false, timeout: 600000 }, async () => {
  if (!existsSync(join(site, 'dist/walk/index.html'))) {
    const built = await build('dist');
    assert.equal(built.status, 0, built.output);
  }
  const html = readFileSync(join(site, 'dist/walk/index.html'), 'utf8');
  assert.match(html, /<style>@media not print\{\.konzilo-link-note,/, 'the core\'s rule');
  assert.match(html, /<a href="https:\/\/example\.org\/guide\/">the guide<\/a><span class="konzilo-link-note" data-konzilo-print>\[1\]<\/span>/, 'the outside link\'s number');
  assert.match(html, /<a class="kn-video-address" href="\/media\/walk\.webm"[^>]*>A garden walk<\/a><span class="konzilo-link-note" data-konzilo-print>\[2\]<\/span>/, 'the video\'s link\'s number');
  const notes = /<div class="konzilo-link-notes" data-konzilo-print>([\s\S]*?)<\/div>/.exec(html)?.[1] ?? '';
  assert.match(notes, /\[1\]<\/span> https:\/\/example\.org\/guide\/</, 'the outside address in the list');
  assert.match(notes, /\[2\]<\/span> https:\/\/www\.example\.com\/media\/walk\.webm</, 'the video\'s address in the list, once');
  assert.equal(notes.match(/walk\.webm/g).length, 1, 'the video\'s address once');
});
