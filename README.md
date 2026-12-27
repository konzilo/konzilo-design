# Konzilo Design

The tool that makes a design for a Konzilo site. You set a handful of things, such as brand
colours, typefaces, type scale, corners, shadows and density, and see real pages in the design as
you do. From them it makes a complete, checked design: colours for every surface in light and dark
mode, a fluid type scale, spacing, and the choices of each component.

What you export is one zip that a Konzilo site takes in. A client can approve it first, in a
presentation made from the same design.

## Why use it

- **You see what the site will show.** Konzilo draws every page in the tool, with the components
  and the stylesheet a site has. The tool has no copy of its own of either.
- **Colours that pass contrast checks.** You pick the brand colours, and the tool derives every
  background, text, link, border and button colour for each surface, in both modes. It refuses a
  design whose text would fail WCAG contrast.
- **Built for real sites.** All lengths are in rem, so a visitor's larger text size is respected.
- **Approval before sketches.** The presentation is one self-contained HTML file. The client opens
  it offline, sees the colours, the type and every component in the design, and can comment.
- **For AI agents too.** `DESIGN.md` describes the design to an agent that builds with any
  technique.

## Requirements

- Node.js 26 or later.
- A modern browser. Firefox is the reference; the engines behind Safari and Edge are tested too.

## Install

```sh
npx @konzilo/design
```

opens the tool, with nothing but Node.js on your computer. Each release is published on npm after it
stands on GitHub. Where npm does not have it yet, or to work on the tool itself, take it from its
repository:

```sh
git clone https://github.com/konzilo/konzilo-design.git
cd konzilo-design
npm ci
node bin/konzilo-design.js
```

Either way the command is `konzilo-design`, and that is how the text below writes it: put
`npx @konzilo/design` or `node bin/konzilo-design.js` in its place. It runs from any folder.

## Quick start

1. Run `konzilo-design`. The tool opens in your browser with Konzilo's default design.
2. Work through the chapters: Start, Colour, Typography, Shape, Frame and Components.
3. Click **Save…** and choose a name and a folder. From then on every change is saved by itself.
4. Click **Export**, and choose **Export design**. You get a zip.
5. Give the zip to a site: `konzilo design import <zip>`, or the site's own page for its design.

To go on with a design another day, name its file: `konzilo-design ~/designs/acme.design.json`.

## What you get

| Output | What it is | How to get it |
|---|---|---|
| Design | `name.design.json`, with its logos and typefaces of its own beside it: the design in Konzilo's format, and the choices it is made from | Saved by the tool as you work |
| Design for a site | A zip with the design, the typefaces it uses with their licences, its logos and its icon | **Export**, **Export design** in the tool, or `konzilo-design export` |
| Presentation | A zip with one offline HTML file, for a client's approval | **Export**, **Create presentation** in the tool, or `konzilo-design presentation` |
| For AI agents | A zip with `DESIGN.md`, logos, font files and icons | **Export**, **Export for AI** in the tool, or `konzilo-design design-md` |

## The tool

```sh
konzilo-design [<design>] [--port N] [--no-open]
konzilo-design tool --status
konzilo-design tool --stop [<design>]
```

- **What it opens.** With no design it opens Konzilo's default design, which has no file until you
  save it. A design file that does not exist is made. A zip that the tool or a site has exported
  opens as a design that is not saved yet.
- **Where it runs.** Only on your own machine, one tool for each design, on
  `http://127.0.0.1:4174` or the next free port. `--port` picks another port, and `--no-open`
  starts it without opening a browser. Nothing of the design leaves the machine.
- **Running and stopping.** The command returns at once, and the tool stops by itself 30 seconds
  after its last window closes. A design that has no file goes with it, so the window asks before it
  closes. `--status` lists the tools running, and `--stop` stops them, or the one with the design
  open. A window whose tool has stopped says so, and goes on when it is back.
- **Two windows on one design** follow each other's changes. A change made while the file changed
  elsewhere is never saved over it: the window asks which to keep.
- **Saving.** Once the design has a file, changes are saved by themselves. Before the first change
  in a session, the file is copied to `name.design.bak.json`. `bin/design-restore <design>` puts
  that copy back after asking.
- **Controls on the left, preview on the right.** The preview shows a real page at a phone's and a
  desktop's width.
  - **Both, Mobile and Desktop** choose which preview to show.
  - The desktop width can be 1440, 1024 or 768. The percentage shows the zoom; click it for real
    size.
  - **Pictures and None** turn the sample photos on and off, and **Light and Dark** switch mode.
  - **Full window** gives the preview the whole window. **Own window** moves it to a second window,
    for example on another screen.
- **Undo and Redo** are in the menu, and on Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z.
- **Contrast.** If a change would make text fail its contrast check, the tool keeps the last good
  design in the preview, and saves and exports nothing until you put it right.

- **Values of the design's own.** A design's file may hold values that were set there and not by a
  setting in the tool, such as a picture in the page's background. The tool keeps them, shows the
  design with them, and lists them on the page **Start**, where **Reset** has the settings give one
  again. Changing a setting that a value belongs to may replace it: that setting is marked with a
  dot, its page says so beforehand, and Undo brings the value back. Their contrast is not checked.
- **A file that is not there.** Where a picture, a logo or a typeface that the design names cannot be
  shown, the tool says so, and the design's file goes on naming it. Put the file back beside the
  design, and it is shown again.

The tool remembers nothing between runs. Everything is in the design.

### A typeface of your own

The tool has 47 typefaces to choose from. To use another, choose **Add a typeface…** on the main
typeface's page:

1. Choose its WOFF2 files: one for a variable typeface, or one for each weight, and the italics where
   it has them. The tool shows the weights, the axes and the other features it finds.
2. Give it a name, which is how the design names it, and say what kind it is, so that a page can show
   the visitor's own of that kind until it has come.
3. Choose its licence, as a text file, or paste its words. The licence goes with the typeface to every
   site that uses it, so make sure that it lets a website serve the files.

It is then chosen for the text you were setting, and stands first in every list of typefaces. The
files lie in `typefaces/` beside the design, and leave your machine only in what you export yourself:
the zip for a site, the presentation and the export for AI agents, and only where the design uses
them. The tool takes WOFF2 alone. A typeface in another format usually comes as WOFF2 too, from where
you got it, for use on the web.

## Giving a design to a site

**Export design**, under **Export**, writes a zip that holds `design.json`, the typefaces the design uses with their
licences, and its logo, its logo for dark ground and its icon where it has them. A site takes it in
with `konzilo design import <zip>`, or on its page for the design.

Before the tool saves or exports a design, it asks Konzilo's own check whether a site would take it
in, and says what is wrong if not. A design is made for one release of Konzilo, which `konzilo-design --version`
names, and a site of that release or a later one with the same first number takes it.

The design file alone is not enough for a site where it uses a typeface or a logo, since those stand
beside it or in the tool. Give a site the zip.

[`docs/spec/konzilo.md`](docs/spec/konzilo.md) says how the design, the tool and Konzilo hang
together.

## The presentation

```sh
konzilo-design presentation <design> [-o out.zip]
```

The command writes `name-presentation-YYYY-MM-DD.zip` beside the design. It holds one HTML file that
works offline, with fonts, pictures and scripts inside it. The client can leave comments in it and
send them back.

## For AI agents

```sh
konzilo-design design-md <design> [-o out.zip | -o out.md]
```

The command writes `name-design-md.zip` beside the design. It holds:

- `DESIGN.md`, in Google Labs' open format: every token, every surface in both modes, a recipe for
  every component, and how to draw a figure with text in it for the design's column;
- the logos;
- the font files, the formulas' font among them, with their licences and `fonts.css`;
- the icons the components use, with their licences.

An agent can build a site from it with any technique. With `-o out.md` you get `DESIGN.md` alone.

## Commands

| Command | What it does |
|---|---|
| `konzilo-design [<design>]` | Opens the tool: on the design named, or on Konzilo's default design |
| `konzilo-design export <design> [-o out.zip]` | Makes the zip a site takes in |
| `konzilo-design presentation <design> [-o out.zip]` | Makes the client's presentation |
| `konzilo-design design-md <design> [-o out.zip\|out.md]` | Makes the export for AI agents |
| `konzilo-design check <design>` | Says whether Konzilo takes the design in, whether its values are those its choices give, and which are the design's own |
| `konzilo-design resolve <design>` | Makes the design's values anew from its choices, but for the design's own, and brings an older file to today's format, after a backup |
| `konzilo-design --version` | Says the tool's version, and the Konzilo release it makes designs for |

`<design>` is a design's file, or a zip that the tool or a site has exported. `resolve` takes a file alone, for it
writes the design back where it was.

In a clone of this repository there are also `bin/design-tool`, `bin/design-presentation`,
`bin/design-md` and `bin/design-check`, which run the same commands, and:

| Command | What it does |
|---|---|
| `bin/design-restore <design>` | Puts back the backup from before the last session's first change |
| `bin/design-gallery` | Builds the gallery of every component, in the default design, and opens it |
| `bin/design-test` | Runs the tests |
| `bin/design-fonts` | Fetches the typefaces again into `src/fonts/` (needs [uv](https://docs.astral.sh/uv/)) |

## The design file

`name.design.json` is a design in Konzilo's format:

- `konzilo`: the release it is made for;
- `values`: every colour, size and space, by the custom property it sets;
- `settings`: how each component is drawn, by component;
- `assets`: the typefaces, the logos and the icon it brings, each a file by its path;
- `tool`: what you set in the tool, and the sample content the preview shows. A site keeps it unread,
  so that a design exported from a site opens in the tool with its choices.

Change it in the tool. The values are made from the choices each time the design is saved. A value
that you set in the file yourself is kept, until you reset it or a choice it belongs to replaces it.
`konzilo-design check` lists these values, and to have one made from the choices again without the
tool you take it out of the file. `examples/example.design.json` is an example.

A file that an earlier version of the tool wrote, with `inputs` and `resolved`, opens as it is, and
the tool saves it in today's format, after a backup.

## Repository layout

```text
bin/            the commands
core/           what the package carries of Konzilo's core, which draws everything: never edited here
src/            the generator, the design file, the sample pages, the DESIGN.md writer, the typefaces
tool/           the tool: its server and its window
presentation/   the client's presentation
gallery/        the gallery of the components
schema/         the JSON schema of the choices
examples/       an example design
docs/           specifications and decisions
scripts/        what writes core/ and THIRD-PARTY.md
test/           the tests
```

## Development

```sh
npm test               # all tests; browser tests need Playwright's browsers
npm run gallery        # builds gallery/dist/index.html, every component in the default design
npm run core           # writes core/ anew, after another release of Konzilo's core is named in package.json
```

Install the browsers once with `npx playwright-core install firefox webkit chromium`.

The specifications in `docs/spec/` record every decision and are the reference when you change
something. `AGENTS.md` lists which one to read for what, and [`GLOSSARY.md`](GLOSSARY.md) says what
the project's words mean.

[`CONTRIBUTING.md`](CONTRIBUTING.md) says how to report a fault, propose a change and send a pull
request. [`CHANGELOG.md`](CHANGELOG.md) lists what has changed.

## Licence

Konzilo Design is free software under the GNU Affero General Public License, version 3 or later
([`LICENSE`](LICENSE)), the same licence as the rest of Konzilo.

[`SITE-EXCEPTION.md`](SITE-EXCEPTION.md) adds one permission. Design files, everything the tool
makes from them, and the stylesheets, components and page scripts a website uses may be used in any
site or theme, on any platform, on any terms. So a design you make from Konzilo's default design is
yours to keep private or to sell. The tool itself stays under the AGPL: if you change it and offer it
to others over a network, you share your changes.

The typefaces, icons and sample photos are the work of others and keep their own licences, which
are copied with every export. A typeface of your own is used on the terms of its licence, which is
yours to keep to. [`ACKNOWLEDGEMENTS.md`](ACKNOWLEDGEMENTS.md) names them, and
[`THIRD-PARTY.md`](THIRD-PARTY.md) lists every package the tool installs, and those its development
adds.

A contribution to this repository needs the contributor agreement
([`CONTRIBUTOR-AGREEMENT.md`](CONTRIBUTOR-AGREEMENT.md)), the same as the Konzilo core's. The name
Konzilo is a trademark, and [`TRADEMARKS.md`](TRADEMARKS.md) says how it may be used.
