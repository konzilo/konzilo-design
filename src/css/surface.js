import { ROLES, frameFollows, translucentOpacity } from '../generator/surface.js';
import { hexToRgb } from '../generator/color.js';
import { groundPlates } from '../directives/surfaces.js';

// light-dark() answers to the element's own colour scheme, so it serves only a kind whose scheme follows the mode.
const pair = (light, dark) => light === dark ? light : `light-dark(${light}, ${dark})`;
// A kind that keeps one colour scheme in both modes reads the mode from two switches instead. The switch of the current
// mode is `initial`, which gives the fallback, and the other is empty, which gives nothing.
const switched = (light, dark) => light === dark ? light : `var(--kn-in-light, ${light}) var(--kn-in-dark, ${dark})`;
const switches = { light: '  --kn-in-light: initial;\n  --kn-in-dark: ;', dark: '  --kn-in-light: ;\n  --kn-in-dark: initial;' };

// Geometry is shared by both modes; only the generated shadow ink/alpha changes.
function shadowPair(light, dark, choose) {
  const inks = dark.match(/rgb\([^)]*\)/g) ?? [];
  let i = 0;
  return light.replace(/rgb\([^)]*\)/g, (ink) => choose(ink, inks[i++]));
}

// A Surface's background as a translucent layer shows it, at the least opacity at which its roles hold over any page
// (generator.md, Surfaces). A file resolved before the opacity was stored gets it from its roles, which give the same.
function translucent(surface) {
  const [r, g, b] = hexToRgb(surface.roles.background).map((channel) => Math.round(channel * 255));
  return `rgb(${r} ${g} ${b} / ${surface.translucent ?? translucentOpacity(surface)})`;
}

// A sticky header over the page's start is clear at the top (header.css): transparent, with the roles and mode of the
// page's first band, which these rules give it while its page sets --kn-header-clear. Like the rest of the core they
// name no class: the page is the parent of the header, the only element with a page start, and of the main.
const firstBand = (test) => `[data-kn-surface]:has(> main > :first-child${test}) > [data-kn-start="under"]`;
// The page casts its shadow on the footer in the ink of what it falls on, the footer's first band, as every shadow on a
// dark plate is black at three times the opacity (tool.md, point 2): in the page's own ink it hardly shows on a dark
// footer. Only a kind whose ink differs from the page's needs a rule. Like the rules above they name no class: the page
// is the parent of its main and of the footer, whose first child is its first band.
const footerGround = (kind) => `[data-kn-surface]:has(> footer > [data-kn-surface="${kind}"]:first-child) > main`;

// A part the design puts on a plate of its own, written with the Surface surfaceOf gives it without its ground, takes
// the other plate surfaceOf gives where it stands on a ground of its own kind, or the raised grey on a coloured band:
// everything that plate's own block declares, its kind among them, so a part inside it finds its ground in turn
// (plates.md, A plate finds its ground). A style query reads the kind on the part's parent, which is the ground's, since
// the kind inherits. A Surface written for its ground is what surfaceOf gives there, never the plate it gives alone, so
// no rule here meets it. Unlike the rest of the core these rules name classes, the parts' as directives.md writes them,
// since nothing else tells a part from another Surface.
const kindLine = (kind) => `  --kn-surface-kind: ${kind};`;
function onGround(own) {
  return groundPlates().filter(({ ground, surface }) => own[ground] && own[surface]).map(({ ground, written, surface, selector }) =>
    `@container style(--kn-surface-kind: ${ground}) {\n${selector}[data-kn-surface="${written}"] {\n${[kindLine(surface), ...own[surface]].join('\n')}\n}\n}`);
}

export function surfaceCss(surfaces) {
  // With the quiet edge a plate's frame is its own border role. A filled button is a small plate on the Surface, whose
  // own quiet edge is its hover fill, the step beside its fill; it reads --kn-frame-ring before --kn-frame-color.
  const quiet = frameFollows(surfaces, 'border');
  const clear = [
    `${firstBand('[data-kn-mode="light"]')} {\n  --kn-mode: light;\n  color-scheme: light;\n${switches.light}\n}`,
    `${firstBand('[data-kn-mode="dark"]')} {\n  --kn-mode: dark;\n  color-scheme: dark;\n${switches.dark}\n}`,
  ];
  const blocks = [
    `:where(:root) {\n  --kn-mode: light;\n${switches.light}\n}`,
    `:where([data-kn-mode="light"]) {\n  --kn-mode: light;\n  color-scheme: light;\n${switches.light}\n}`,
    `:where([data-kn-mode="dark"]) {\n  --kn-mode: dark;\n  color-scheme: dark;\n${switches.dark}\n}`,
  ];
  const own = {};
  for (const kind of Object.keys(surfaces)) {
    const { light, dark } = surfaces[kind];
    const selector = kind === 'page' ? ':root,\n[data-kn-surface="page"]' : `[data-kn-surface="${kind}"]`;
    const polarity = light.polarity === dark.polarity ? light.polarity : 'var(--kn-mode)';
    const choose = light.polarity === dark.polarity ? switched : pair;
    // The kind first, which inherits, so a part inside knows the ground it stands on (sameGround).
    const lines = [kindLine(kind), ...ROLES.map((role) => `  --kn-${role}: ${choose(light.roles[role], dark.roles[role])};`)];
    lines.push(`  --kn-polarity: ${polarity};`, `  color-scheme: ${polarity};`);
    for (const name of Object.keys(light.shadow)) lines.push(`  --kn-shadow-${name}: ${shadowPair(light.shadow[name], dark.shadow[name], choose)};`);
    lines.push(`  --kn-frame-color: ${choose(light['frame-color'], dark['frame-color'])};`);
    if (quiet) lines.push('  --kn-frame-ring: var(--kn-button-background-hover);');
    if (!light.scrim) lines.push(`  --kn-background-translucent: ${choose(translucent(light), translucent(dark))};`);
    clear.push(`${firstBand(kind === 'page' ? ':is(:not([data-kn-surface]), [data-kn-surface="page"])' : `[data-kn-surface="${kind}"]`)} {\n${lines.join('\n')}\n}`);
    lines.push('  background: var(--kn-background);', '  color: var(--kn-text);');
    if (light.scrim) {
      const { color, opacity } = light.scrim;
      const scrim = `rgb(from ${color} r g b / ${opacity})`;
      const length = 'var(--kn-scrim-fade-length)';
      const share = (value) => `rgb(0 0 0 / ${value})`;
      lines.push(
        `  background-image: linear-gradient(${scrim}, ${scrim}), var(--kn-picture-image, none);`,
        // For a component whose text stands on part of the picture: one layer in this colour, with these as its masks.
        // Masks add up to at most the whole layer, so however they overlap it never passes the tested strength. To have
        // the fade strongest at the top and clear downwards, the component turns it round with --kn-scrim-fade-direction.
        `  --kn-scrim: ${scrim};`,
        `  --kn-scrim-fade: linear-gradient(var(--kn-scrim-fade-direction, to bottom), ${share(0)} 0, ${share(0.16)} calc(${length} * 0.25), ${share(0.5)} calc(${length} * 0.5), ${share(0.84)} calc(${length} * 0.75), ${share(1)} ${length});`,
        `  --kn-scrim-header: linear-gradient(to bottom, ${share(1)} var(--kn-header-height), ${share(0)} calc(var(--kn-header-height) + 6rem));`,
      );
    }
    blocks.push(`${selector} {\n${lines.join('\n')}\n}`);
    own[kind] = lines.slice(1);
  }
  blocks.push(...onGround(own));
  const page = surfaces.page;
  for (const kind of Object.keys(surfaces)) {
    const { light, dark } = surfaces[kind];
    if (kind === 'page' || (light.shadow.page === page.light.shadow.page && dark.shadow.page === page.dark.shadow.page)) continue;
    const choose = light.polarity === dark.polarity ? switched : pair;
    blocks.push(`${footerGround(kind)} {\n  --kn-shadow-page: ${shadowPair(light.shadow.page, dark.shadow.page, choose)};\n}`);
  }
  blocks.push(`@container style(--kn-header-clear: 1) {\n${clear.join('\n\n')}\n}`);
  blocks.push(printed(surfaces, own.page));
  return blocks.join('\n\n');
}

// On paper a page is in its light Mode, whatever Mode it or a part of it has on screen, and a Surface dark in light Mode
// takes everything the page's own block declares, which in light Mode are its light colours, with no background of its
// own, so a page prints the same in every engine and with or without backgrounds, and no light text stands on paper the
// reader did not ask to print (issue #46). A header the page starts under, which takes its first band's Mode and colours
// (`clear`), takes the page's too. No background is forced onto the paper: nothing here sets print-color-adjust.
function printed(surfaces, page) {
  const lines = [...page.filter((line) => !/^ {2}(?:background|color):/.test(line)), '  --kn-scrim: transparent;', '  background: none;'];
  const dark = Object.keys(surfaces).filter((kind) => surfaces[kind].light.polarity === 'dark');
  // Two rules, so the root's mode never reads a Surface's selector.
  const rules = [':where([data-kn-mode="dark"])', firstBand('[data-kn-mode="dark"]')].map((selector) => `${selector} {\n  --kn-mode: light;\n  color-scheme: light;\n${switches.light}\n}`);
  if (dark.length) {
    const selectors = dark.flatMap((kind) => [`[data-kn-surface="${kind}"]`, firstBand(`[data-kn-surface="${kind}"]`)]);
    rules.push(`${selectors.join(',\n')} {\n${lines.join('\n')}\n}`);
  }
  return `@media print {\n${rules.join('\n\n')}\n}`;
}
