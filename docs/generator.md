# Generator

From a design's choices the generator makes ramps, the Surface kinds with their context roles in
both modes, the contrast matrix, typography, space, radii, shadows, frame, layout and motion, and
writes them as a design in Konzilo's format. What draws a page from that design is Konzilo's core
(docs/spec/konzilo.md).

## Module API

The modules in `src/generator/` are ES modules with JSON module imports and standard JavaScript
APIs. They need no packages, and run in Node and in a browser, where the tool's window uses them
while a control is dragged. Serve them over HTTP with JavaScript and JSON MIME types.

```js
import { defaultInputs, derive } from './src/generator/index.js';
import { choicesOf, designOf } from './src/generator/design.js';

const inputs = defaultInputs();
const made = derive(inputs);
const design = designOf({ inputs, project: { name: 'Example' } });
const { inputs: again, project } = choicesOf(design);
```

- `defaultInputs()` returns a fresh, complete input object. Only `brand-colors.primary` is
  required. Missing groups and leaves receive defaults; unknown controls, non-finite numbers and
  values outside the schema are refused.
- `derive(inputs)` returns everything the generator makes, by family: `ramps`, `surfaces`, `type`,
  `type-scale`, `typefaces`, `space`, `radius`, `shadow`, `frame`, `theme`, `layout`, `duration`,
  `easing` and `contrast-check`, with `inputs`, the choices with their defaults filled in. It is
  synchronous and does not mutate its argument. No file holds the object: the text below calls it
  `resolved`, as it was named where a design's file held it, and calls what writes its values, which
  is `made.js`, the *emitter*. The live tool checks the returned
  `contrast-check` before replacing its preview.
- `madeOf(derived)`, in `made.js`, returns what the choices give in Konzilo's format: `values` by
  custom property and `settings` by component.
- `designOf({ inputs, project, kept }, { konzilo, assets })` returns a design in Konzilo's format,
  made for the release `konzilo` names: what `madeOf` gives, with the values of the design's own in
  its place, `assets` as given, and the choices under `tool`. It refuses choices whose colours fail
  the contrast check.
- `kept`, in `kept.js`, is what a design's file holds that its choices do not give: `values` by
  custom property, `settings` by path, such as `header.search`, `files`, the pictures those values
  lead to, and what the file names and nobody can show, which a save writes as it stood.
  `stillKept(kept, before, after)` returns what is left of it when the choices give `after` where
  they gave `before`, and `settingsBehind(name)`, in `behind.js`, the inputs that a value or a
  setting follows (docs/spec/konzilo.md, Values of the design's own).
- `choicesOf(design)` returns the choices and the sample content of a design, checked, or throws
  where the design has none.
- `validateInputs(inputs)` and `validateProject(project)` return their argument or throw. Their
  small validator implements only the vocabulary that `schema/choices.schema.json` uses of JSON
  Schema 2020-12; it is not a general schema validator.
- Low-level exports include `hexToRgb`, `rgbToHex`, `hexToOklch`, `rgbToOklch`,
  `oklchToRgb`, `oklchToHex`, `oklchToLinearRgb`, `inGamut`, `fitChroma`,
  `luminance`, `contrast`, `solveLightness`, `ramp`, `ramps`, `typeScale`,
  `spacing`, `radii`, `fluid`, `endpoints`, `rem`, `number`, `shadow`,
  `resolveColor`, `shadowsForSurface`, `frameFollows` and `grayChroma`. Constants `STEPS`, `TARGETS`,
  `SCALES`, `BAND_MINIMUM`, `BAND_STEPS`, `BASE_SPACE`, `SPACE_ROLES`, `LEVELS` and `REFERENCE` are also exported.
  Low-level mathematical functions expect valid arguments; input validation occurs
  at `derive`.

`src/design-file/index.js` is what reads and writes a design's file, with its images and typefaces:
`savedDesign`, `exportZip`, `openDesign`, and `judgeDesign`, which asks Konzilo's own check. It
needs Node.

**Konzilo's default design is the measure.** Its own file has the choices it is made from, and the
generator gives its values and its settings from them, byte for byte
(`test/design.test.js`). Where Konzilo changes a value of its default design, the test names
it, and the generator follows.

The commands are in the README: `konzilo-design check` and `konzilo-design resolve` are the two that
concern the generator.

Optional `inputs.typefaces.heading-1` selects the first-heading stack and its
own tuning; otherwise it follows `heading`. Optional `inputs.type.heading-1-color`
is `text` (the default) or `accent`, which the design has as the setting
`type.heading-1.color`.

Optional `project.name` and `project.slogan` are strings: the brand's words, which the
header and footer show by `header.identity` in the tool's samples, and the presentation and
DESIGN.md carry. A site has its own.
Optional `project.brief` is a string, who the site is for and how it should feel, which
opens DESIGN.md and is not shown in the presentation.

The tool's document also has `project.logo`, `project.logo-dark` and `project.icon`, each a data
URI, so that a step back brings an image back too. In the design's file they are files beside it,
named under `assets`.

Optional `project.version` is a string with presentation/tool default `1.0`. It is the approval document's version, and changes no value.

Optional `project.introduction`, `project.contact` (`name`, `email`) and
`project.explanations` are presentation metadata only. Explanation keys are
`colour`, `typefaces`, `type-scale`, `space-shape`, `shadow` and `components`.
All leaves are strings. Blank lines separate paragraphs, with no markup. These
fields are validated by the schema and change no value. Unknown project and explanation keys are errors.

Optional `project.menu` and `project.footer` are the client's own menu and footer words,
which the tool's preview and the presentation show in place of their samples: `menu` a list
of entries, each with a `label`, an optional `description` and `items` under it, no address;
`footer` the words of the footer's cells, a cell left out keeping the sample's. The schema
holds their shape. They are not design: they change no value, and no site reads them.

Optional `project.cta` is the client's own call to action, the button the header ends with
where `inputs.header.cta` is on, which the tool's preview and the presentation show in place
of the sample's, `Contact`: `label`, its words, and `href`, where it leads, each a non-empty
string and each optional. Words without an address lead to a fragment named for them, as the
menu's do, and an address alone keeps the sample's words. Like the menu and the footer, it is
not design: it changes no value, and no site reads it.

## Algorithms and storage

### Colour and ramps

Hex colours accept three or six digits without alpha. sRGB channels are normalised
to 0–1, converted to linear light, then to OKLab and cylindrical OKLCH (`L` 0–1,
`C` absolute chroma, `H` degrees). Conversion back fits the largest chroma that
stays inside sRGB with 32 bisections, preserving lightness and hue. WCAG 2.x
luminance uses the sRGB transfer function and coefficients 0.2126, 0.7152 and
0.0722; contrast is `(lighter + 0.05) / (darker + 0.05)`.

Each ramp solves lightness with 48 bisections against the white page. Its twelve
steps 100–800, 850, 900, 950 and 975 target contrasts 1.12, 1.4, 2, 3.2, 4.8, 6, 8,
11, 13.5, 16, 18.5 and 19.5. Each mode reads ten of them (`SCALES`): light mode
100–950 without 850, as it always has, and dark mode 100–800 with 850 and 975, its own
steps for lighter plates and a blacker page (owner, 2026-11-11; plates.md), where it
read 900 and 950 before. So light mode is exactly as it was in v0.2.0.
The low-level `ramp(seed, options)` retains generic chroma scaling and tint
handling: light steps 100–300 scale their in-gamut chroma by `tint`. The seed replaces
by default the nearest step in lightness on the light scale, and also dark mode's own
step where it lies nearest 850 or 975 on the dark scale, unless the light scale already
put it on 800, which both modes read. A seed on 800 darker than 800's target takes 850
down with it, keeping their spacing of 13.5 to 11. Consequently an anchor
can depart from its target, and hex quantisation also introduces small contrast
differences. A ramp does not certify a Surface's contrast.

The seed must not erase a band (owner, 2026-11-05). On a step that carries a band the
seed is not anchored if it lies less than `BAND_MINIMUM` from a page. The light scale keeps
the guard it always had, on 100, 700, 800 and 900 against white and grey 950, so light mode
keeps its anchors; `ramp` takes those pages as `pages`, its solving page by default. Dark
mode's own steps are guarded on the steps its bands stand on (`BAND_STEPS`: 100, 700, 800,
850) against `darkPages`, white and grey 975. `ramps` gives both. The solved step stays, and
the seed still gives the ramp its hue and chroma.

The fill `background-hover` must differ visibly from both `background` and `background-alt` on every Surface and seed, which a test checks. On steps 700 and 800 it goes one or two steps darker, because a lighter step fails `link-hover`; on the two darkest steps of its mode it goes lighter. The table is under Surfaces.

The status ramps carry a ceiling of their own on the steps behind the status Surfaces (100, 200, 800, 850 and 900), so that green does not shout beside blue, amber and red; the status roles use steps 300 and 600, uncapped.

Tool inputs have no chroma or tint dials: brand ramps use both factors at 1.
Instead the brand ramps' tint steps carry a chroma ceiling (`TINT_CEILING`:
0.03 at step 100, 0.06 at 200 and 850, and 0.06 at 900, which carried the dark tint
until 2026-11-11 and keeps its ceiling so light mode is unchanged), decided by the owner on 2026-11-01, so a
loud seed gives a calm tint in both modes while a muted seed's steps, already
below the ceiling, stay as they are. Steps 300 and 800 have none: the first is a
foreground on dark Surfaces, the second carries the brand Surface. An anchored
seed is kept exactly even on a capped step. `ramps(brandColors, temperature)` generates each supplied ranked brand and
an unanchored grey ramp. Grey temperature runs from −100 (cool hue 260°) through
0 (achromatic) to 100 (warm hue 80°), with chroma `abs(temperature) × 0.0001`
(`grayChroma`): at most 0.01 as solved, half the former strength (owner, 2026-11-05), so every
position stays a grey that cannot be mistaken for the Tint band; rounding to hex reads up to
about 0.011. The hue mapping is independent of brand hue. Resolved ramps store hex
colours keyed by shade; no raw ramp custom properties are exported.

### Type and units

`typeScale(type)` sums steps from body through heading-6, heading-5 and so on to
display. Lead steps start above body; small steps below it. Each endpoint is body
size times that endpoint's ratio raised to the cumulative step count, floored at
12px and rounded to whole pixels. Eyebrow takes small's size; mono takes body's.
These are visual styles, independent of semantic HTML heading levels.

The endpoints belong to the breakpoints `inputs.type.breakpoints`, 390 and 1440px by
default. Between them the body size and the ratio each follow a straight line, so a
size is `body * ratio ** step` at every width: `sizeAt(scale, step, width)` in
`src/generator/type.js`. A recipe stores its `step`, and `resolved.type-scale` holds the
breakpoints, ratio and body size. The design has each size as its formula,
`calc(var(--kz-type-body-size) * pow(var(--kz-type-base), step))`, floored at 0.75rem below
the body size. `--kz-type-window` is how far the window has come, from 0 to 1, and
`--kz-type-base` the ratio there. Two breakpoints on one width make a step at that
width: `--kz-type-window` runs over its last pixel, so the wide values hold from that width on.
A recipe also stores the `clamp()` between the two ends, for DESIGN.md and for what shows a
size's range. On paper every size is its size at the narrow Breakpoint, which Konzilo's
stylesheet sees to (components.md, Print).

All numeric resolved lengths are pixels at the default browser setting, including
layout and radii; durations are milliseconds and tracking is in em. Fluid values
store `{ min, max, css }`, where min/max mean the narrow/wide-window endpoints.
The stored CSS uses rem at 16 default-setting pixels per rem. `fluid(min, max, from, to)`
interpolates between two windows, by default 20rem and 90rem, rounding CSS coefficients to four decimals;
it also handles equal and descending endpoints. For example, 17–19px yields
`clamp(1.0625rem, 1.0268rem + 0.1786vw, 1.1875rem)`.
The root gets no font size. Line-height is unitless. Shadows and frame retain px.

### Space and shape

`spacing(profile)` uses base endpoint pairs 6–8, 10–12, 14–16, 20–24, 28–32,
32–40, 36–48 and 40–64px. A 0–100 density slider maps linearly to a multiplier
of 0.5–1.5; endpoints are rounded to whole pixels before fluid CSS is built.
The four roles map to steps 3 (component-gap), 6 (column-gap), 8 (band) and
4 (plate), and store copies of those resolved values. A fifth, band-run on step
5, the smaller space of a run of bands on one background, was retired on
2026-11-25, when two such bands came to share one band's space (page.md, point
3) and the footer got spaces of its own.
`--kz-space-plate` supplies the inner space of a coloured box. It shared step 6
with column-gap until the owner found the padding round the text in a card too
large while the gaps were right (2026-11-12): the gaps stay, and a plate's
inner space is step 4, between the component gap and band-run's step 5, 25–30px
at the default density.

`radii(profile)` maps the first quarter of the corner slider linearly from 0 to
3px for both controls and cards. Above 25, radii continue linearly to 12px for
controls and 24px for cards at 100. This preserves an almost-square region while
allowing larger cards more rounding. Radii stay numeric until CSS converts to rem.

### Shadows and frame

`LEVELS` contains six immutable pairs of near/far tuples `[y, blur, spread, alpha]`.
`shadow(level, controls, hexColor, boost = 1)` applies the transformation:
elevation scales geometry relative to 50, strength scales alpha relative to 50,
and angle rotates the offset from vertically downwards. Below hardness 20, blur
and spread grow to double; above 20 they shrink towards zero, the near shadow
fades, and the far shadow approaches full opacity quadratically. Strength zero
always emits `none`. At hardness 100, nonzero strength produces one solid offset
with whole-pixel lengths; otherwise lengths use two decimals and alpha three.

`shadowsForSurface(settings, { polarity, text, colors })` generates all six strings.
Header controls both header elevations; box controls both box elevations; panel
and page control their own. Target switches are independent of strength. With a
default colour on a dark Surface, it uses black with an opacity boost of three
before hardness interpolation. Explicit colours retain their colour and opacity.
Each Surface supplies its polarity and text colour (see Surfaces). The page's shadow on the footer falls on the footer's first band, so it takes that band's ink (2026-11-12): for each Surface whose `page` shadow differs from the page's, the emitter writes it on the page's main where that Surface is the footer's first band, `[data-konzilo-surface]:has(> footer > [data-konzilo-surface="brand"]:first-child) > main`, naming no class as the clear header's rules do; with no shadow, or on a light band, it writes nothing.

Shadow colour choices are `default` (text), `primary`, `secondary`, `tertiary`,
`gray` (grey step 500), `black`, or an explicit hex colour. An absent brand rank
is refused when selected. Root shadows provisionally use grey step 900 as text.
Frame width is independent, 0–3px, always solid when used by a component.
Frame `default` follows the shadow's colour setting before the dark-Surface
exception, so on a dark Surface a default frame takes the light text colour and
stays visible while the shadow turns black; other choices use the same colour
encoding. The frame alone has one more choice, `border`, the quiet edge (owner,
2026-11-11): each Surface's frame colour is its own `border` role, so a plated card's
frame follows its kind and the mode, grey 200 on grey 100 in light and grey 800 on
grey 850 in dark for `raised`. With it the emitter gives every Surface
`--kz-frame-ring: var(--kz-button-background-hover)`, which a filled button reads
before `--kz-frame-color`: a filled button is a small plate whose quiet edge is its
hover fill, the step beside its fill, where the Surface's border would draw a pale
line inside a dark button or a dark one round a white button. `frameFollows(surfaces,
role)` tells whether every Surface's frame is its own role of that name; the emitter
and DESIGN.md read the quiet edge from it, and `resolved` stores nothing more. At 1px
the text colour is what makes a frame heavy, not its width: there is no width below
1px, since in the three engines at scale factors 1 and 2 (Playwright's, 2026-11-11)
Gecko and Chromium drew a 0.5px border as 1px, WebKit drew it as a device pixel only
at scale 2, and a 0.5px inset ring is unsnapped, a faint half pixel at scale 1, so
cards and buttons would disagree. A target uses its own corner radius; filled buttons draw the frame as
an inset ring, outline buttons keep at least a hairline, and plated cards take the frame as a border. Only plated cards
use the box and lifted-box shadows among the first six components.

### Surfaces

`surfaces(settings, palette)` builds the eight base kinds, four status kinds and any further colour's tint, brand band
and accent band in light and dark mode, each
with seventeen context roles, a polarity, its six shadows and its frame colour.
Each role is a recipe over the ramps (a ramp and step, or white or black).

- **Polarity:** a background's step gives it: white and 100 are light, 700 and darker dark. So `brand`, `inverse` and
  `accent` are dark in both modes, and `page`, `raised` and the tints follow the mode. `picture-dark` is dark in both
  modes and `picture-light` light in both.
- **Backgrounds (the owner's rule, 2026-11-05, with dark mode's own steps of 2026-11-11; plates.md):** page white (dark
  mode grey 975); raised grey 100 (850); tint primary 100 (850), and each rank tint and status kind its colour's 100 (850);
  brand primary 800; accent primary 700; inverse grey 950 (dark mode grey 800, since a dark band is never darker than 800
  in dark mode); the picture kinds a white or black scrim over the image.
- **What stands on a background (the same rule):** every other role follows the mode and the background's step, on that
  mode's scale, in `ON_STEP`, never its kind. Each mode solves a role along its own scale too (`solveRole`'s `steps`), and a
  picture along the light scale in both modes, so it is the same in both. A kind contributes only its family, for fills and lines alike, except that accent's muted text and borders are
  grey, and a light band's muted text (raised, the tints and the status kinds) is grey in both modes, so that in dark mode it
  is not the colour of the links and the accent (owner, 2026-11-10). Light polarity's muted text is always grey 600, and strong borders are 500 in light polarity and 400 in dark. Pictures
  stand on no step: their own fill is also their alternate fill, and their other roles are grey, as in the last two rows.

  | Mode | Background | Alternate fill | Hover fill | Muted text | Border |
  |---|---|---|---|---|---|
  | light | white | 100 | 200 | grey 600 | 200 |
  | light | 100 | white | 200 | grey 600 | 200 |
  | light | 700 | 800 | 900 | 300 | 800 |
  | light | 800 | 900 | 950 | 200 | 700 |
  | light | 950 | 900 | 800 | 300 | 800 |
  | dark | 700 | 800 | 850 | 300 | 800 |
  | dark | 800 | 850 | 975 | 200 | 700 |
  | dark | 850 | 975 | 800 | 300 | 800 |
  | dark | 975 | 850 | 800 | 300 | 800 |
  | both | `picture-light` | white | 200 | grey 600 | 200 |
  | both | `picture-dark` | black | 800 | 300 | 800 |
- **A translucent background** (2026-11-12, for the owner's hint of the page through the header; header.md): every
  Surface but a picture's stores `translucent`, the least opacity, in hundredths and at least `TRANSLUCENT_LEAST`, 0.85, at
  which each of `TRANSLUCENT_ROLES`, text, muted text, link, strong border, focus and button background, holds its target
  over its background laid on black and on white, composited in encoded sRGB as a picture's scrim is
  (`translucentOpacity`). The emitter writes it as `--kz-background-translucent`, the background's colour at that opacity
  in each mode, and `checkContrast` refuses a
  stored value that is not the one its roles give. For the page in light mode it is 0.88 for every design, set by grey 600's
  muted text; in dark mode 0.85.
- **Rank tints:** `tint-secondary` and `tint-tertiary` exist only when that
  brand colour does (`kindsFor(palette)`); each is the tint recipe on its own
  colour's ramp, following the mode.
- **A further colour's bands (2026-11-24; plates.md, Every brand colour's plates):** `brand-secondary`,
  `accent-secondary`, `brand-tertiary` and `accent-tertiary` likewise exist only with their colour, after the rank tints
  in `kindsFor`. Each is the primary's kind on its own colour's ramp: brand on 800 and accent on 700, dark in both modes,
  with every other role on the step they stand on as in the table above, accent's muted text and borders grey.
  `RANK_KINDS` gives each further kind its rank and the primary's kind it repeats. `SURFACE_INPUTS` lists the inputs that
  choose a kind, and `checkSurfaceInputs`, which `derive` calls, refuses one in a colour the design does not have.
- **Alternate backgrounds (decided with the components, 2026-11-02):**
  `background-alt`, emitted as `--kz-background-alt`, is a fixed fill recipe,
  outside foreground solving, in the table above. A background on step 800 takes the next
  step down, 900 in light mode and 850 in dark: 700 misses `link-alt` at about 4:1 for the teal, yellow, blue, red and near-black test
  seeds. That preserves the approved foregrounds and the 4.5:1 target.
- **Rank:** links, buttons and the primary's Surfaces from the primary; `accent` and `focus`
  from the secondary when there is one, else the primary, on every Surface,
  a further colour's own included. Optional `inputs.accent-color`, `default` or `primary`, keeps
  them in the primary despite a secondary, at the same steps; the status kinds keep their own
  accent, and `primary` without a secondary resolves as `default` does. A tertiary feeds only its own Surfaces. Status roles come from fixed
  blue, green, amber and red seeds, ramped like the brand colours (`STATUS_SEEDS`,
  `statusRamp`).
- **The warning apart from the brand's tints (2026-11-13):** a brand colour near amber gave
  its tint almost the warning's values, so a warning Surface could not be told from the tint
  Surface, in light mode `#fff0dc` beside `#fff0dd`. `warningSeed(palette)` keeps the amber
  seed unless a brand tint's background (step 100 in light mode, 850 in dark) stands nearer
  the warning's than `WARNING_NEAR`, 0.01 in OKLab (`oklabDistance`), in either mode. Then the
  seed turns its hue, keeping its lightness and its chroma where the gamut allows, by the
  fewest whole degrees up to `WARNING_TURN`, 30, either way and away from the nearest tint
  first, that set the warning's backgrounds `WARNING_APART`, 0.02, from every brand tint's and
  from the other statuses' in both modes; where no turn does, the turn within 30 degrees that
  sets them farthest from the nearest of those. 0.02 is CSS Color 4's just noticeable
  difference in OKLab and about the least the four statuses stand from one another in light
  mode, 0.0224. The whole warning ramp follows the seed, so the `status-warning` Surface and the
  `warning` role on every Surface change together, and the contrast check holds them as before.
  It touches brand colours with an OKLCH hue of about 60 to 93 degrees, ambers and golden
  yellows: an amber turns some 12 to 30 degrees towards yellow, and a golden yellow near 90
  degrees, which no turn sets 0.02 apart from both the tint and the error, takes the
  compromise. Every other design keeps the seed `#b77900`, and with it every resolved value.
  Only the warning does this: a blue, green or red brand colour stands as near the info,
  success or error tint, and those keep their seeds.
- **Buttons (decided with the components, 2026-11-01):** light polarity takes
  `button-background` from primary 700, `button-text` from white and
  `button-background-hover` from primary 800. Dark polarity, including accent,
  takes white, primary 700 and primary 100 respectively. These recipes stay
  fixed; the foreground solver never adjusts them against the Surface.
- **Solving:** a recipe whose colour misses its target on that Surface moves
  along its own ramp to the nearest passing step (ties keep the polarity's
  direction) and never jumps to another ramp; the move is recorded as an
  adjustment. If no step passes, the colour stays and the matrix fails. A colour must
  pass on every fill its role is checked over, the background and any alternate and hover
  fill, so a seed anchored at the dark end of a step moves where a lighter hover fill needs it.
- **Pictures:** the scrim takes the least opacity, in hundredths, at which every
  role passes over both a black and a white image, each on the nearest step of its
  own ramp; the worse ratio counts. So the picture shows as much as text on it
  allows, and the roles move lighter or darker for it rather than the scrim growing.
  For some brand colours contrast needs as much as 0.58; the owner accepted that on
  2026-11-10 rather than a lower ceiling.
  The CSS gives each picture kind `--kz-scrim`, the scrim as one colour at that
  opacity, for a component whose text stands on part of the picture, with two masks
  for a layer in that colour: `--kz-scrim-fade`, from clear to whole over
  `--kz-scrim-fade-length`, along `--kz-scrim-fade-direction` (`to bottom` unless a
  component turns it round), and `--kz-scrim-header`, whole behind a header and then
  clearing. Masks add up to at most the whole layer, so however they overlap, no
  point of the picture passes the checked opacity.
- **Contrast check:** `contrastCheck` records every pair per kind and mode with its
  ratio, target and samples: text, text-muted, link, info, success, warning and error at
  4.5:1; border-strong, accent and focus at 3:1; border is decorative and only
  reported. The three button pairs are `button-background` over the Surface
  background at 3:1 (using both scrim samples on pictures), `button-text` over
  button-background at 4.5:1, and `button-text-hover` over
  button-background-hover at 4.5:1. All three participate in failure and
  stale-report checks. `status` is `passed` or `failed`; every export refuses `failed`.
  The alternate-fill pairs `text-alt`, `text-muted-alt` and `link-alt` check the
  existing foreground roles over `background-alt` at 4.5:1 and participate in
  the same failure and stale-report guards. These are pairs, not extra foreground
  roles. Alternate fills are opaque, including on pictures, so these pairs have
  no image samples and never send a foreground through solving a second time.
  The pair `background-page` holds a band apart from the page (owner, 2026-11-05): the
  Surface's background against the page's in the same mode, at `BAND_MINIMUM`, 1.1, just below
  the lowest legitimate value, about 1.11 in light; in dark mode it is about 1.42, and about 1.24 for a seed
  held on 800 darker than its target, which takes 850 down with it. The page and the picture kinds
  do not have this pair. It joins the same failure guard.
- **CSS and modes:** `[data-konzilo-surface="<kind>"]` redeclares the roles as
  `--kz-<role>`, `--kz-polarity`, the six shadows and the frame colour, and sets
  `background`, `color` and `color-scheme`; `:root` is the page. A kind whose
  values differ by mode writes them as `light-dark(light, dark)` and takes its
  `color-scheme` from `--kz-mode`, which `data-konzilo-mode="light|dark"` sets on any
  element and which inherits. Mode-following kinds therefore follow the nearest
  mode setting, not the polarity of the Surface around them, and a light card in
  a dark region, or the reverse, needs only `data-konzilo-mode` on it. Fixed-polarity
  kinds set their own `color-scheme`, and `light-dark()` answers to that scheme and not to the mode, so
  a fixed-polarity kind whose values differ by mode, `inverse` today, writes them as
  `var(--kz-in-light, light) var(--kz-in-dark, dark)`. The two switches are set wherever `--kz-mode` is: the
  current mode's is `initial`, giving its fallback, and the other is empty, giving nothing. No Surface
  written for its ground depends on style queries or `if()`. Shadow geometry is shared; only the ink and
  alpha differ by mode. Each block declares its kind first, `--kz-surface-kind`, which inherits.
- **On paper** (issue #46; components.md, Print): a last `@media print` block turns every
  `[data-konzilo-mode="dark"]`, and a header the page starts under on such a first band, to light Mode, and
  gives every Surface whose light Mode is dark, and a header the page starts under on one, the page's own
  block, its kind and its `background` and `color` left out, with `--kz-scrim: transparent` and
  `background: none`. It sets no `print-color-adjust`.
- **A part on its ground** (2026-11-12, the assistant's choice; plates.md, A plate finds its ground): for
  each kind on which a part the design puts on a plate takes another, as `surfaceOf` gives it, the emitter
  writes inside `@container style(--kz-surface-kind: <kind>)` a rule for those parts written with the plate
  they have alone, which declares the other plate's whole block, its kind included, for each such kind the
  design has. `groundPlates()` in `src/directives/surfaces.js` gives them from `surfaceOf`'s table, with each
  part's selector as directives.md writes it: today `raised` on `raised` and on every coloured band, `tint`,
  `brand` and `accent` and their `-secondary` and `-tertiary` kinds (`COLOURED_GROUNDS`, since 2026-12-07,
  issue #66), takes `page` (link card, a choice's answer and panel), and `tint` on `tint` takes `raised`
  (action card, fact box). These are the only rules of the core that name classes. A Surface written for its
  ground is what `surfaceOf` gives there, never the plate it gives alone where the two differ, so they meet
  none.
- **A clear header** (2026-11-10, the assistant's choice, with the header's rebuild without script,
  header.md, How it is built): inside `@container style(--kz-header-clear: 1)`, which a Page sets while
  its sticky header is transparent over its start, each kind's roles, polarity, `color-scheme`, shadows and
  frame colour are written again, without its background, for the header of a page whose first band is
  that kind, and a first band's `data-konzilo-mode` for its mode. The selectors name no class:
  `[data-konzilo-surface]:has(> main > :first-child[data-konzilo-surface="<kind>"]) > [data-konzilo-start="under"]`, the
  page kind matching a first child with no Surface too.

### Layout, motion and CSS

Wide defaults to 75rem, Narrow to 45rem and Aside minimum to 14rem. Side margin
grows from 1rem to 3rem. The content-area property stores the decided
`min(100% − 2 × side margin, Wide)` relation. Layout and motion add no inputs.
Feedback and movement defaults are 180ms and 240ms, with
`cubic-bezier(0.2, 0, 0, 1)`; a reduced-motion media query sets both durations to zero.

The generator writes no stylesheet. Konzilo's core makes one from the design's values and its own
rules, in layers of its own, so that a site's own CSS overrides them.

Two values are literals, `--kz-theme-primary`, the primary brand seed exactly, and
`--kz-theme-base`, the page's background in light mode, since what reads a colour outside a page, as
a browser's address bar, cannot take a formula, and a seed is not always a step of its ramp.

## Defaults

The complete executable defaults are in `src/generator/defaults.js`. The invented
brand is teal and the main and monospace typefaces are the system stacks, with
labels in the main family; headings follow the main typeface and display text the
headings. A typeface input is a CSS family stack; one that does not end in a generic
family gets the matching system stack appended, because a named family may never
load. Body endpoints are 17–19px, ratios 1.067–1.125, chained
heading/display steps 0, 1, 1, 1, 1, 3, 3, lead 1, small 2 below and
label 3 below (5 until the owner asked for eyebrows a step larger, 2026-11-12). Grey is
achromatic. Density 75 gives a looser-leaning multiplier of 1.25; corner 25 gives
3px radii. Shadows are off through strength zero, with hardness 30, angle 0, elevation 50,
the text colour and all targets enabled. Frame is off.

Initial type recipes use line-height 1.1 for display, 1.3 for headings, 1.4 for
lead and 1.55 elsewhere; headings/display use weight 600 and −0.01em tracking,
other styles weight 400 and zero tracking. These are generic starting recipes,
not typeface-specific tuning. The label recipe is decided: components.md, Typefaces
and labels.

A typeface's own tuning is one entry in `TUNING`, `src/generator/typefaces.js`. A
recipe whose typeface has tuning and which reaches its size stores `features`, with
`from-window` 0 when always on, or else the window in px where its size crosses
that size. The design has the features as the value `--kz-type-<style>-features`, and the window as
the setting `type.<style>.features-from`.

Optional `inputs.header`, `inputs.footer`, `inputs.page`, `inputs.breadcrumbs`, `inputs.hero`, `inputs.tabs`, `inputs.section` and `inputs.logos` pass with their defaults to the design's `settings`, by the same names; Konzilo's schema says what each does. Three are values instead: `header.logo-height` (24 to 64 default-setting pixels, 36 by default) is `--kz-header-logo-height` in rem, and `page.fill-light` and `page.fill-dark` are `--kz-page-fill-light` and `--kz-page-fill-dark`. `header.language` stays a choice of the tool's alone, for the sample: a site shows its languages wherever it has several. `inputs.layout.wide` and `.narrow` set the two widths.

Optional `inputs.type.roles` sets a role's look: `main` (body, lead and small text),
`heading`, `heading-1`, `display`, `label` and `monospace`, each with optional `weight`,
`letter-spacing`, `line-height-shift`, `axes` (variation axes by tag) and `features` (OpenType
tags). A style then stores them in its recipe: `wdth` as `stretch`, the other axes as
`variation`, and chosen features with `from-window` 0, an empty list turning a typeface's
tuning off. `line-height-shift`, from −0.2 to 0.3 (the tool moves it in steps of 0.05), is
added to the `line-height` of every style the role serves, each keeping its own, rounded to
three decimals and never below 1, so +0.1 on `main` gives body and small 1.65 and the lead
1.5 (issue #13). A first heading takes the shift of the role it follows, and its own
replaces that where it has one, as its other settings do. No key, or zero, moves nothing. The
design has them as `--kz-type-<style>-stretch` and `--kz-type-<style>-variation`, each `normal`
without a setting.

`fitRolesToFaces(inputs, own)` fits the role settings to the typefaces each role reads, in place,
and returns a line for each change: a weight and each axis within the typeface's range, an
axis or a set of alternate letters the typeface lacks left out, and a role left with nothing
removed. `own` is the design's own typefaces (`docs/spec/konzilo.md`, A typeface of one's own), and
where one has a file for each weight, a role takes the nearest of those. A typeface that is only on a
computer has no axes or sets known, so a role on it keeps only its weight, letter spacing and
line-height shift; an empty choice of sets stays. The tool runs it
when a typeface changes, and `resolve` every time, so settings made for one typeface never
outlive it in a file written by hand or by an older tool.

Optional `inputs.typefaces.label` gives labels a typeface of their own; otherwise
`inputs.type.label` picks the main or the monospace family.

Optional `inputs.type.heading-1-role` is `heading` (the default) or `display`. In the
display role the first heading keeps its size and takes display text's line height, its
stack unless `typefaces.heading-1` names another, and its settings, with any set for
`heading-1` alone on top.

## Open questions

- Decided inputs cannot express separate tint and chroma dials per brand colour;
  this generator keeps factors at 1.
- Grey temperature has no brand-relative hue selector. The current cool and warm
  hues are provisional and cannot reproduce arbitrary hue-and-chroma tuning.
- One density slider, one corner slider and fixed layout/type defaults cannot
  express every independent combination of section space, layout measures, radii
  and type recipes.
  Role-to-step mappings and the slider ranges need visual design validation.
- The decided shared shadow controls preserve the six tuned shapes but cannot
  express an individual strength per elevation.
- Weights, leading and tracking for the main family and the mono style still use
  generic recipes; no extra controls have been added for them.
- Further components must assign their frame, shadow and hairline behaviour.
  Reading Area breakout behaviour was resolved with its layout implementation
  on 2026-11-01 (components.md and page.md).

The automated tests retain only neutral values and generic constants.


## Component review additions (2026-11-02)

***Decided* with the components, 2026-11-02:** add `background-hover` (emitted as `--kz-background-hover`), `info` (`--kz-info`, seed `#1d6fd1`) and four mode-following status kinds. `STATUS_KINDS` exports `status-info`, `status-success`, `status-warning`, `status-error` beside `KINDS`; `kindsFor` always includes them before optional ranked tints. The schema requires every new kind, role and pair, so stored pre-review results need CLI re-resolution.

Each status kind is the tint recipe on its own status ramp: background 100/850, alternate white/975, border 200/800, strong border 500/400, muted text gray-600 / gray-300 (owner, 2026-11-10), accent own-600/300 in light/dark respectively. Status accent deliberately uses that status ramp even when there is a secondary brand seed. Link/focus and Button recipes retain their usual rank/polarity policies. Every ordinary Surface pair applies, including the information status foreground at 4.5:1.

Hover fills are opaque and fixed recipes, independent of foreground solving. `text-hover` and `link-hover` check existing text/link over that fill at 4.5:1, including pictures without scrim samples. They join the failure and stale-report guards. No extra foreground roles are introduced.

| Kind | Light hover recipe | Dark hover recipe |
|---|---|---|
| page | gray-200 | gray-800 |
| raised | gray-200 | gray-800 |
| tint / rank tint | own-200 | own-800 |
| status kind | own-200 | own-800 |
| brand | primary-950 | primary-975 |
| inverse | gray-800 | gray-975 |
| accent | primary-900 | primary-850 |
| picture-light | gray-200 | gray-200 |
| picture-dark | gray-800 | gray-800 |

**The assistant’s recipe correction, 2026-11-02:** the requested raised-dark, tint-dark, status-dark and brand 700 recipes miss `link-hover` at about 4:1 for teal, yellow, blue, red and near-black seeds. Accent 600 also misses. Use one darker step (800 and 700 respectively), preserving the foregrounds and target. On dark tints/raised this makes hover equal to the alternate fill; brand/accent hover equals the base fill. This is the contrast-constrained result of the requested recipe correction, not a relaxed target. The test matrix also checks white, saturated magenta/green, gray, both rank configurations and temperatures −100/0/100. The table above and the step table under Surfaces hold the recipes as they now stand (owner's rule, 2026-11-05).
