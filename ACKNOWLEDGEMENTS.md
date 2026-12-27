# Acknowledgements

Konzilo Design stands on the work of others. This file names what it is built on, with thanks to those who made it, and says under which licence each part comes. [`THIRD-PARTY.md`](THIRD-PARTY.md) lists every package the repository installs, each with its licence.

## Typefaces

The library ships 47 variable typefaces in [`src/fonts/`](src/fonts/), each with its licence beside it as `LICENSE-<name>.txt`, which travels with the font into every export. `bin/design-fonts` fetches each from its source: the designers' own repository where that is better, and otherwise the family download from Google Fonts. The files are used as published. Two kinds of change are made: a TTF is recompressed to WOFF2, and three fonts are cut, Google Sans Flex, Noto Sans and Roboto Serif, to the Latin characters. A cut version may not carry a Reserved Font Name: their licences reserve none, so each keeps its own name. Mona Sans, Mona Sans Mono and STIX Two Math, in which every design's formulas are drawn, stand also in [`core/src/design/default/typefaces/`](core/src/design/default/typefaces/), as Konzilo's default design has them.

| Typeface | By | Licence |
|---|---|---|
| Mona Sans, Hubot Sans and Mona Sans Mono | Tobias Bjerrome Ahlin and GitHub, with Degarism Studio and Sebastian Carewe | OFL-1.1 |
| Inter | Rasmus Andersson | OFL-1.1 |
| Source Sans 3 and Source Code Pro | Paul D. Hunt, for Adobe | OFL-1.1 |
| Source Serif 4 | Frank Grießhammer, for Adobe | OFL-1.1 |
| IBM Plex Sans and IBM Plex Mono | Mike Abbink and Bold Monday, for IBM | OFL-1.1 |
| Roboto | Christian Robertson, with ParaType and Font Bureau, for Google | OFL-1.1 |
| Roboto Mono | Christian Robertson, for Google | OFL-1.1 |
| Roboto Slab | Christian Robertson, for Google | Apache-2.0 |
| Roboto Flex | Font Bureau, David Berlow and others, for Google | OFL-1.1 |
| Roboto Serif | Commercial Type and Greg Gazdowicz, for Google | OFL-1.1 |
| Google Sans Flex | Google | OFL-1.1 |
| Noto Sans and Noto Serif | Google's Noto project | OFL-1.1 |
| Schibsted Grotesk | Bakken & Bæck and Henrik Kongsvoll, for Schibsted | OFL-1.1 |
| Archivo | Omnibus-Type | OFL-1.1 |
| Geist and Geist Mono | Vercel: Andrés Briganti, Mateo Zaragoza, Guillermo Rauch, Evil Rabbit, José Rago and Facundo Santana | OFL-1.1 |
| Instrument Sans | Rodrigo Fuenzalida and Jordan Egstad, for Instrument | OFL-1.1 |
| Atkinson Hyperlegible Next and Atkinson Hyperlegible Mono | Braille Institute, with Applied Design Works, Elliott Scott, Megan Eiswerth and Letters From Sweden | OFL-1.1 |
| Josefin Sans and Josefin Slab | Santiago Orozco | OFL-1.1 |
| Bitter | Sol Matas, of Huerta Tipográfica | OFL-1.1 |
| Aleo | Alessio Laiso | OFL-1.1 |
| Rokkitt | Vernon Adams | OFL-1.1 |
| Lora | Cyreal | OFL-1.1 |
| Newsreader | Production Type | OFL-1.1 |
| Literata | TypeTogether, for Google | OFL-1.1 |
| Alegreya and Piazzolla | Juan Pablo del Peral, of Huerta Tipográfica | OFL-1.1 |
| Fraunces | Undercase Type: Phaedra Charles and Flavia Zimbardi | OFL-1.1 |
| Merriweather | Sorkin Type | OFL-1.1 |
| Crimson Pro | Jacques Le Bailly | OFL-1.1 |
| EB Garamond | Georg Duffner and Octavio Pardo | OFL-1.1 |
| Cormorant and Cormorant Garamond | Christian Thalmann, of Catharsis Fonts | OFL-1.1 |
| Playfair | Claus Eggers Sørensen | OFL-1.1 |
| Bodoni Moda | Owen Earl | OFL-1.1 |
| Red Hat Display, Red Hat Text and Red Hat Mono | MCKL, for Red Hat | OFL-1.1 |
| JetBrains Mono | JetBrains: Philipp Nurullin and Konstantin Bulenkov | OFL-1.1 |
| Recursive | Arrow Type and Stephen Nixon | OFL-1.1 |
| STIX Two Math | The STIX Fonts Project: Ross Mills, John Hudson and Paul Hanslow, of Tiro Typeworks, with MicroPress and Coen Hoffman | OFL-1.1 |

## What Konzilo's own parts hold

The package carries the parts of `@konzilo/core` that it draws a design with, in [`core/`](core/), byte for byte as that release has them. [`core/ACKNOWLEDGEMENTS.md`](core/ACKNOWLEDGEMENTS.md) names what Konzilo as a whole is built on. These are the work of others in what is carried:

| Part | Where | Licence |
|---|---|---|
| [Lucide](https://lucide.dev) icons, by Lucide Icons and its contributors | The components' icons, in `core/src/design/directives/icon-set.js` | ISC ([`core/src/design/directives/LICENSE-lucide.txt`](core/src/design/directives/LICENSE-lucide.txt)) |
| [Tabler](https://tabler.io/icons) icons, by Paweł Kuna | The icons for social media and feeds, in the same file | MIT ([`core/src/design/directives/LICENSE-tabler.txt`](core/src/design/directives/LICENSE-tabler.txt)) |
| [Temml](https://temml.org)'s stylesheet, by Ron Kok | The rules Temml's MathML relies on, without its font rules, in `core/src/design/css/core.css` | MIT ([`core/src/design/css/LICENSE-temml.txt`](core/src/design/css/LICENSE-temml.txt)) |

## Photos

| Part | Where | Licence |
|---|---|---|
| Six sample photos from [Unsplash](https://unsplash.com) | The sample pages, in `presentation/pictures/`; [`presentation/pictures/README.md`](presentation/pictures/README.md) names each source | The [Unsplash License](https://unsplash.com/license) |

The export for AI and the presentation carry the icons' licences with them.

## Formats and tools

| Part | What it does for Konzilo Design | Licence |
|---|---|---|
| [`DESIGN.md`](https://github.com/google-labs-code/design.md), Google Labs' open format | The format of the export for AI agents | Apache-2.0 |
| [CSSTree](https://github.com/csstree/csstree) (`css-tree`), by Roman Dvornov | Reads the stylesheets in the tests | MIT |
| [Playwright](https://playwright.dev) (`playwright-core`) | Runs the browser tests in Firefox, WebKit and Chromium | Apache-2.0 |
| [Sätteri](https://github.com/bruits/satteri) (`satteri`), by Bruits | Reads the sample pages' Markdown as Konzilo reads it | MIT |
| [Temml](https://temml.org) (`temml`), by Ron Kok | Writes a formula as Konzilo writes it | MIT |
| [Konzilo](https://github.com/konzilo/konzilo) (`@konzilo/core`) | Draws every component, and judges every design | AGPL-3.0-or-later |
| [Node.js](https://nodejs.org) | Runs the generator, the design tool and the commands | MIT, with parts under licences of their own |

Each of these stands on many more. `THIRD-PARTY.md` names them all.

## How the licences fit

Konzilo Design's own files are under the GNU Affero General Public License, version 3 or later ([`LICENSE`](LICENSE)), with the site exception ([`SITE-EXCEPTION.md`](SITE-EXCEPTION.md)). The typefaces, icons and photos above are files of their own, keep the licences they came under, and bind no other file. Konzilo's parts in `core/` are under the same licence as Konzilo Design, with Konzilo's own site exception ([`core/SITE-EXCEPTION.md`](core/SITE-EXCEPTION.md)). Temml's rules stand among them under the MIT licence, which asks only that its notice go with them. Of the packages, Sätteri and Temml are installed with the tool, both under the MIT licence; the others are used only to develop and test it, and none is published with it.
