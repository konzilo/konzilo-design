read when working on how the tool and Konzilo hang together: the core the package carries, the design's format, what an export holds, the release a design is made for, or a design from an earlier version

# The tool and Konzilo

Records what this package takes from Konzilo's core, what it gives a Konzilo site, and how the two are held together.

## The seam

Konzilo decides which components there are, what their HTML is, and which values, settings and files a design consists of. It draws a site from a design, and it has one design of its own, the default, which a site has until an Admin imports another. This package makes designs, and hands them over as files: a site never has the package installed, and the core depends on nothing here.

- **From the core to the tool:** the format of a design, the check of one, the default design, and what draws a body, a page's frame and a stylesheet.
- **From the tool to a site:** one zip, which `konzilo design import` or the site's page for its design takes in.

So nothing this package shows is a drawing of its own. The preview, the gallery and the presentation call the core's `draw()` with sample content in place of a site's, and the core's stylesheet with the values of the design in hand. `test/own-parts.test.js` holds that no file outside `core/` writes a component's markup, says how one looks, or holds a copy of one of the core's files.

What is this package's own is the look of what stands round the components: the tool's window, the presentation's pages, a specimen's name and a variant's caption.

## The core in the package

The core is released as a tarball on GitHub and is not on npm, and a package on npm may not count on one that is not there. So this package carries, in the folder `core/`, the parts of the core it draws with, as the release named in `package.json` has them, byte for byte: the modules and all they import, the stylesheets, the default design with its typefaces, the schema, and the licences.

- `devDependencies` in `package.json` names the release, by the address of its tarball. That is the one place where it is named.
- `npm run core` writes `core/` from the release installed. Nothing in `core/` is edited by hand.
- `test/core.test.js` holds that `core/` is that release's, byte for byte, with nothing over and nothing missing, and that the two npm packages it needs, Sätteri and Temml, are this package's dependencies at the versions the core has.

`core/` measures 4.2 MB, most of it the default design's typefaces. The other ways were weighed: a dependency on the tarball's address makes `npx` fetch a second archive with every package a site's build needs, among them Astro, and npm refuses such an address in some set-ups; a dependency bundled at publishing time has no file in the repository for a test to look at, and leaves a clone without it.

**To take another release of the core:** change the address in `package.json`, run `npm install`, `npm run core` and `node scripts/third-party.js`, and then the tests. Where the default design's values have changed, `test/design.test.js` names them, and the generator follows the core.

## The design's format

The format is the core's: its `src/design/schema.json`, carried here in `core/`, and its documents say what each part means. In short:

| Key | What it holds |
|---|---|
| `konzilo` | The release the design is made for, as `0.45` |
| `values` | Every colour, size and space, by the custom property it sets: a length, a colour, or a formula where a value follows the window or another value |
| `settings` | How each component is drawn, by component |
| `assets` | The typefaces, the logos and the icon it brings, each a file by its path from the design |
| `tool` | What this package keeps in it: `inputs`, the choices; `project`, the sample content; and `written` and `kept`, by which it knows what it made from what was put there by hand |

The tool writes every value and every setting, not only those that differ from the default design's, so that a design does not change with the default. Konzilo gives `tool` back unread, so a design exported from a site opens here with its choices.

**The choices are the source.** `values` and `settings` are made from `tool.inputs` each time a design is saved or exported, save the design's own (below). `schema/choices.schema.json` is the schema of what `tool` holds; it is this package's, and Konzilo never reads it. A design without `tool`, written by hand or by another program, cannot be opened: values do not tell which choices gave them, and the tool says so.

### Values of the design's own

A design's file may set a value or a setting that its choices do not give: a picture in the page's ground, a shadow in two layers, a corner of its own. Someone wrote it there, or another program did, and Konzilo draws it. The tool has no control that makes it, and keeps it (***decided* 2026-12-27**, issue #86; before that a save made every value anew, and it was gone).

- **What is kept** is every value and every setting that differs from what the choices give, as it stands, to the character. The tool draws with it, so that what is seen is what is saved, and an export has it too. The pictures its values lead to come along: they lie beside the design where they lay, and in the zip.
- **When a setting replaces it.** A value of the design's own stands in the place of what a choice gives, so it goes when the choices give something else there than they did. Another choice leaves it alone. A value that no choice reaches, such as a duration, stays until someone resets it. The tool says all this before (tool.md), and a step back brings the value back with the choice.
- **How the tool knows its own work.** Beside the choices it writes `written`, a hash of the values and the settings as it wrote them, and `kept`, the names of those that are the design's own. Where the hash still holds, nobody has touched them, so only what `kept` names is kept and the rest is made anew: choices changed in the file by a program give their values, and so does a later version of the tool that makes a value in another way. Where the hash does not hold, or there is none, nothing tells what was made from what was put there, and all that differs is kept, since what a person has made must not go without a word. That holds for a file from a version of the tool without the hash too: choices changed in such a file by hand change nothing until its old values are reset.
- **What cannot be shown** is told when the design is opened, with the reason, and left out of what is drawn and exported. Where that is for a file that is away, or is no picture, or no font, a value, a logo, an icon or a typeface stays in the design's file as it stands: a file may be away for a moment, and what only the design's file says must not be lost by a change to something else. No other file takes its name, and once it is there again it is the design's. A person who does not want it resets the value, or removes the logo or the typeface where it is chosen. A picture is looked at by its first bytes, as Konzilo looks at it.
- **What Konzilo refuses** or has no place for, a value it cannot read, a name or a part it does not know, an address that is no path, cannot be saved, since the tool writes nothing that Konzilo would refuse. That is told too, and that the next save is without it. `$schema`, and what somebody has put under `tool`, where Konzilo says to keep what it does not read, are carried through.
- **A typeface of the design's own that is taken out** takes along the design's own values that name it.
- **The contrast check** is of the choices. A colour of the design's own is not checked, which the tool, the presentation and `DESIGN.md` say where they list these values. So the tool's window wears what the choices give, and the samples in it and the preview what the design has.
- **To reset one** outside the tool, take it out of the file: what a design lacks is made from its choices.

`src/generator/kept.js` has what is kept and when a setting replaces it, and `src/generator/behind.js` which settings each value follows. `test/kept.test.js` changes every setting and holds the second to the first.

**The default design has choices too,** in the core's own file, and the generator gives its values and its settings from them byte for byte (`test/design.test.js`). So the tool starts from the core's file and holds no copy of its choices.

**Formulas.** A size that follows the window is written as its formula, from `--kz-type-window` and `--kz-type-base`, and a typeface role that follows another as that role's property. Colours are written out, one for each mode, since no formula of CSS's gives them.

## Konzilo is the judge

Every design is put before the core's `checkDesign` before the tool saves or exports it, and what the check refuses is written nowhere. The generator's own checks come first, since they speak of the choices: a colour that fails its contrast is told by the control that sets it. What only the core refuses is told in the tool's words where a person can have written it, such as a typeface's name or what fills the page, and otherwise in the core's own.

## A typeface of one's own

A design may bring a typeface as WOFF2 files with a licence, and the core names it under `assets.typefaces` as any other: an entry for each pair of an upright and its italic, with the weights, the widths and the slant that the files say they have. `src/fonts/font-file.js` reads those from the files, and `src/fonts/own.js` makes the typeface of them.

- **Which files go together** is told by what they say. An upright and an italic of the same weight and width are a pair, and so are a variable upright and its one italic. Two uprights of one weight, and an italic with no upright of its weight, are refused.
- **The licence** is text, since that is what the core takes and what a site shows. The tool asks for it and does not read it: whether it lets a website serve the files is for whoever adds it to know.
- **Its name** may not be one of the library's, whose files the tool would then not know from its own, nor a word CSS has for a kind of typeface.
- **A weight with a file of its own.** Where a typeface has a file for each weight, a role takes the nearest of those, since a browser would otherwise show another weight than the design says.
- **In the tool** the document names the files by what is in them, and the tool holds their bytes while it runs. So a step back brings a typeface back, and a window saves a design without sending the files each time.
- **Opened again,** a typeface whose name or files are not the library's is read from beside the design. Where a file is missing the design opens without the typeface, its file goes on naming it, and the tool says which file it looked for.

## The files of a design

**As saved,** a design is `name.design.json` with its images beside it, `logo.svg`, `logo-dark.svg` and `icon.svg` or their like, and its own typefaces in `typefaces/`, whether it uses them or not. The pictures that its own values lead to lie beside it too. A file that is there already is never written over: one with other bytes takes the next free name. A typeface of the library is named under `assets` as an export brings it, and not written beside the file, since the tool has it. Such a file alone is not enough for a site, which would find no typeface at the path; the export is.

**As exported,** it is a zip with `design.json`, `typefaces/` with the files of the typefaces the design uses and their licences, the library's and its own alike, and its logo, logo for dark ground and icon where it has them, with the pictures that its own values lead to. The typefaces that Konzilo's default design brings are in it too, so that the zip holds all that the design needs. The one typeface it leaves out is the formulas', STIX Two Math, which Konzilo adds to every design by itself.

**The sample content** that the preview shows, a menu, a call to action, footer words, stands in `project` and draws nothing on a site, which has its own. A client's own photos lie in a folder beside the saved design, and are in no export to a site.

## Releases

A design says which release of Konzilo it is made for, and that is the release this package carries, by its first two numbers. The core's rule decides what happens at a site: one of a later release brings the design forward by the core's own steps, and one of an earlier release refuses a design made for a newer one. The tool does the same with a design it opens: an earlier one is brought forward by the same steps, and a newer one is refused with the advice to get a newer version of the tool.

The package's own version follows Semantic Versioning, and says nothing of which core it carries. `konzilo-design --version` tells both.

## A design from an earlier version

Before the tool wrote Konzilo's format it had one of its own, with `format`, `inputs`, `project` and `resolved`. Such a file is brought forward when it is opened: its choices and its sample content are the same, and what was resolved from them is made anew. The tool says so in a notice, and the next save writes the new format, after a backup. `konzilo-design resolve` does the same without a window, and `konzilo-design check` says that it needs to be done. It costs one module, `src/design-file/older.js`.

What such a design draws may differ from before, since the components are Konzilo's now, and their recipes with them.

## What went, and where it is now

| What this package had | Where it is |
|---|---|
| The components, the directives' HTML, the post lists' presentations, the page's parts, the header and the footer, and their stylesheets | `@konzilo/core`, which draws them. Their classes, attributes and properties are described there, in `docs/site-design.md`, which a site's own CSS may rely on |
| `wire`, `fromDesign`, the `fonts`, `logos`, `css` and `components-css` commands, and the Astro components | Gone. A site imports a design, and needs nothing of this package in its code |
| The fingerprint and the recipes' version | Gone. A design holds its values, and the choices they are made from |
| `resolved` | `values` and `settings` |
