import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  resolve, defaultInputs, contrast, KINDS, STATUS_KINDS, MODES, ROLES, ROLE_TARGETS, STEPS, kindsFor, TINT_CEILING, ramps, hexToOklch, solveRole, checkContrast, validateDesignFile, shadowsForSurface, pictureContrast, derive,
  STATUS_SEEDS, WARNING_APART, WARNING_NEAR, WARNING_TURN, oklabDistance, fitChroma, oklchToHex, statusRamp, warningSeed,
} from '../src/generator/index.js';
import { coreCss, emitCss } from '../src/css/index.js';
import { groundPlates } from '../src/directives/surfaces.js';

const design = async (inputs = defaultInputs()) => ({ format: 1, inputs, project: {}, resolved: await resolve(inputs) });

test('every kind and mode passes all required pairs for the example, yellow and near-black brands', async () => {
  const example = JSON.parse(await readFile(new URL('../examples/example.design.json', import.meta.url)));
  for (const inputs of [example.inputs, { 'brand-colors': { primary: '#fff066' } }, { 'brand-colors': { primary: '#101016', secondary: '#c76532' } }]) {
    const file = await design(inputs);
    validateDesignFile(file);
    assert.equal(checkContrast(file.resolved), true);
    assert.equal(file.resolved['contrast-check'].status, 'passed');
    const kinds = kindsFor(inputs['brand-colors']);
    assert.deepEqual(Object.keys(file.resolved.surfaces), kinds);
    for (const kind of kinds) for (const mode of MODES) {
      const surface = file.resolved.surfaces[kind][mode];
      assert.deepEqual(Object.keys(surface.roles), ROLES);
      assert.equal(surface.polarity, ['page', 'raised'].includes(kind) || (kind.startsWith('tint') || kind.startsWith('status-')) ? mode : kind === 'picture-light' ? 'light' : 'dark');
      for (const [role, pair] of Object.entries(file.resolved['contrast-check'].matrix[kind][mode].pairs)) {
        assert.equal(pair.target, ROLE_TARGETS[role]);
        assert.ok(pair.passed && pair.ratio >= pair.target, `${kind}/${mode}/${role}`);
        if (!surface.scrim || role === 'button-text' || role === 'button-text-hover' || (role.endsWith('-alt') || ['text-hover', 'link-hover'].includes(role))) assert.equal(pair.ratio, contrast(pair.foreground, pair.background));
      }
    }
    assert.ok((await emitCss(file)).includes('[data-kn-surface="picture-dark"]'));
  }
});

test('recipes preserve rank use; each further brand colour adds its own plates and changes nothing else', async () => {
  const inputs = { 'brand-colors': { primary: '#168b83', secondary: '#c76532' } };
  const two = await resolve(inputs);
  const three = await resolve({ 'brand-colors': { ...inputs['brand-colors'], tertiary: '#8646b0' } });
  for (const kind of KINDS) for (const mode of MODES) {
    const a = two.surfaces[kind][mode], b = three.surfaces[kind][mode];
    assert.match(a.recipes.link, /^primary-/);
    assert.match(a.recipes.accent, /^secondary-/);
    assert.match(a.recipes.focus, /^secondary-/);
    for (const role of ROLES) assert.equal(a.roles[role], b.roles[role]);
  }
  assert.deepEqual(Object.keys(two.surfaces), [...KINDS, ...STATUS_KINDS, 'tint-secondary', 'brand-secondary', 'accent-secondary']);
  assert.deepEqual(Object.keys(three.surfaces), [...KINDS, ...STATUS_KINDS, 'tint-secondary', 'tint-tertiary', 'brand-secondary', 'accent-secondary', 'brand-tertiary', 'accent-tertiary']);
  // The secondary's kinds are the same with a tertiary beside it.
  for (const kind of ['tint-secondary', 'brand-secondary', 'accent-secondary']) assert.deepEqual(two.surfaces[kind], three.surfaces[kind], kind);
  // Each further colour's bands are the primary's on its own ramp: links and buttons stay the primary's, accent and focus
  // the secondary's, as on every Surface (plates.md, Every brand colour's plates).
  for (const rank of ['secondary', 'tertiary']) for (const [base, step] of [['brand', 800], ['accent', 700]]) for (const mode of MODES) {
    const own = three.surfaces[`${base}-${rank}`][mode], primary = three.surfaces[base][mode];
    assert.equal(own.polarity, 'dark');
    assert.equal(own.recipes.background, `${rank}-${step}`);
    for (const role of ['background-alt', 'background-hover', ...(base === 'brand' ? ['text-muted', 'border', 'border-strong'] : [])])
      assert.equal(own.recipes[role], primary.recipes[role].replace(/^primary-/, `${rank}-`), `${base}-${rank}/${mode}/${role}`);
    if (base === 'accent') for (const role of ['text-muted', 'border', 'border-strong']) assert.match(own.recipes[role], /^gray-/);
    assert.match(own.recipes.link, /^primary-/);
    assert.match(own.recipes.accent, /^secondary-/);
    assert.match(own.recipes.focus, /^secondary-/);
    for (const role of ['button-background', 'button-text', 'button-background-hover']) assert.equal(own.roles[role], primary.roles[role]);
  }
  assert.deepEqual(Object.keys((await resolve(defaultInputs())).surfaces), [...KINDS, ...STATUS_KINDS]);
  for (const [kind, rank] of [['tint', 'primary'], ['tint-secondary', 'secondary'], ['tint-tertiary', 'tertiary']]) {
    assert.equal(three.surfaces[kind].light.recipes.background, `${rank}-100`);
    assert.equal(three.surfaces[kind].dark.recipes.background, `${rank}-850`);
    assert.equal(three.surfaces[kind].light.recipes.border, `${rank}-200`);
    assert.match(three.surfaces[kind].light.recipes.link, /^primary-/);
    assert.match(three.surfaces[kind].light.recipes.focus, /^secondary-/);
  }
  assert.match((await resolve(defaultInputs())).surfaces.page.light.recipes.focus, /^primary-/);
});

test('a design with a secondary may keep accent and focus in the primary on every Surface, the status kinds keeping their own accent', async () => {
  for (const brand of [{ primary: '#168b83', secondary: '#c76532' }, { primary: '#168b83', secondary: '#c76532', tertiary: '#8646b0' }]) {
    const { surfaces } = derive({ 'brand-colors': brand, 'accent-color': 'primary' });
    assert.deepEqual(Object.keys(surfaces), kindsFor(brand));
    for (const kind of kindsFor(brand)) for (const mode of MODES) {
      const { polarity, recipes } = surfaces[kind][mode];
      // The steps a one-colour design takes: 600 on a light ground, 300 on a dark one (plates.md, Every brand colour's plates).
      const step = polarity === 'dark' ? 300 : 600;
      assert.equal(recipes.accent, `${kind.startsWith('status-') ? kind.slice('status-'.length) : 'primary'}-${step}`, `${kind}/${mode}`);
      assert.equal(recipes.focus, `primary-${step}`, `${kind}/${mode}`);
    }
  }
});

test('keeping accent and focus in the primary moves nothing else, and nothing at all without a secondary', () => {
  for (const brand of [{ primary: '#168b83' }, { primary: '#168b83', secondary: '#c76532' }, { primary: '#fff066', secondary: '#101016', tertiary: '#8646b0' }]) {
    const none = derive({ 'brand-colors': brand });
    assert.deepEqual(derive({ 'brand-colors': brand, 'accent-color': 'default' }), none);
    const primary = derive({ 'brand-colors': brand, 'accent-color': 'primary' });
    if (!brand.secondary) assert.deepEqual(primary, none);
    assert.equal(primary['contrast-check'].status, 'passed');
    for (const kind of Object.keys(none.surfaces)) for (const mode of MODES) for (const role of ROLES.filter((name) => !['accent', 'focus'].includes(name)))
      assert.equal(primary.surfaces[kind][mode].roles[role], none.surfaces[kind][mode].roles[role], `${kind}/${mode}/${role}`);
  }
  // The first heading's accent option reads the role, so it takes the primary with it.
  const resolved = derive({ 'brand-colors': { primary: '#168b83', secondary: '#c76532' }, 'accent-color': 'primary', type: { 'heading-1-color': 'accent' } });
  const css = coreCss(resolved);
  const page = css.slice(css.indexOf('[data-kn-surface="page"] {'));
  const own = (role) => page.match(new RegExp(`--kn-${role}: ([^;]+);`))[1];
  assert.equal(own('accent'), `light-dark(${resolved.ramps.primary[600]}, ${resolved.ramps.primary[300]})`);
  assert.equal(own('focus'), own('accent'));
  assert.match(css, /--kn-text-heading-1: var\(--kn-accent\)/);
});

test('solver selects the nearest passing ordered step, records adjustments and leaves impossible recipes failed', async () => {
  const palette = { primary: Object.fromEntries(STEPS.map((step) => [step, '#888888'])) };
  palette.primary[400] = '#000000';
  palette.primary[700] = '#ffffff';
  const ratio = (hex) => contrast(hex, '#ffffff');
  assert.deepEqual(solveRole('primary-500', palette, 4.5, ratio, 'light'), { recipe: 'primary-400', color: '#000000' });
  assert.equal(solveRole('primary-500', palette, 22, ratio, 'light').recipe, 'primary-500');
  assert.equal(solveRole('white', palette, 4.5, ratio, 'light').color, '#ffffff');
  const { resolved } = await design();
  let adjustments = 0;
  for (const kind of KINDS) for (const mode of MODES) {
    const surface = resolved.surfaces[kind][mode];
    assert.deepEqual(resolved['contrast-check'].matrix[kind][mode].adjustments, surface.adjustments);
    for (const [role, { from, to }] of Object.entries(surface.adjustments)) {
      adjustments++;
      assert.equal(from, surface.recipes[role]);
      const [rank, step] = to.split('-');
      if (resolved.ramps[rank]) assert.equal(surface.roles[role], resolved.ramps[rank][step]);
    }
  }
  assert.ok(adjustments > 0);
});

test('picture scrims use both image extrema and the worst ratio, in both modes', async () => {
  const { resolved } = await design();
  for (const kind of ['picture-light', 'picture-dark']) for (const mode of MODES) {
    const surface = resolved.surfaces[kind][mode];
    assert.ok(surface.scrim.opacity > 0 && surface.scrim.opacity < 1);
    for (const [role, pair] of Object.entries(resolved['contrast-check'].matrix[kind][mode].pairs)) {
      if (role === 'button-text' || role === 'button-text-hover' || (role.endsWith('-alt') || ['text-hover', 'link-hover'].includes(role))) {
        assert.deepEqual(pair.samples, {});
        assert.equal(pair.ratio, contrast(pair.foreground, pair.background));
        continue;
      }
      assert.deepEqual(Object.keys(pair.samples), ['#000000', '#ffffff']);
      for (const image of Object.keys(pair.samples)) assert.equal(pair.samples[image], pictureContrast(surface.roles[role], surface.scrim, image));
      assert.equal(pair.ratio, Math.min(...Object.values(pair.samples)));
    }
    const weaker = { ...surface.scrim, opacity: surface.scrim.opacity - 0.01 };
    assert.ok(Object.entries(ROLE_TARGETS).filter(([role]) => !['button-text', 'button-text-hover'].includes(role) && !(role.endsWith('-alt') || ['text-hover', 'link-hover'].includes(role))).some(([role, target]) => Math.min(...['#000000', '#ffffff'].map((image) => pictureContrast(surface.roles[role], weaker, image))) < target));
  }
});

test('an overlay is only as strong as text on any picture needs, and every role holds on its own ramp', () => {
  for (const primary of ['#6366F1', '#0b2f6b', '#168b83', '#e6c700', '#c0392b', '#111111', '#ff66cc']) {
    const inputs = defaultInputs();
    inputs['brand-colors'].primary = primary;
    const resolved = derive(inputs);
    assert.equal(resolved['contrast-check'].status, 'passed', primary);
    for (const mode of MODES) {
      assert.ok(resolved.surfaces['picture-dark'][mode].scrim.opacity <= 0.6, `${primary}: a dark overlay leaves the picture visible`);
      assert.ok(resolved.surfaces['picture-light'][mode].scrim.opacity <= 0.65, `${primary}: a light overlay leaves the picture visible`);
    }
  }
});

test('exports refuse failed status, a tampered failing pair, altered roles and stale successful reports', async () => {
  for (const tamper of [
    (r) => { r['contrast-check'].status = 'failed'; },
    (r) => { r['contrast-check'].matrix.page.light.pairs.text.ratio = 1; },
    (r) => { r['contrast-check'].matrix.page.light.pairs.text.passed = false; },
    (r) => { r.surfaces.page.light.roles.text = '#ffffff'; },
    (r) => { r['contrast-check'].matrix.page.light.pairs.text.ratio += 0.1; },
    (r) => { r.surfaces['picture-dark'].light.scrim.opacity = 0; },
  ]) {
    const file = await design();
    tamper(file.resolved);
    await assert.rejects(emitCss(file), /contrast check failed/);
  }
  const file = await design();
  delete file.resolved['contrast-check'].matrix.brand.dark.pairs.focus;
  assert.throws(() => validateDesignFile(file), /missing focus/);
});

test('Surface shadows follow polarity and frames take ink before the dark exception', async () => {
  for (const shadowColor of ['default', 'secondary', '#abc']) {
    const inputs = defaultInputs();
    inputs['brand-colors'].secondary = '#c76532';
    inputs.shadow.strength = 50;
    inputs.shadow.hardness = 20;
    inputs.shadow.color = shadowColor;
    inputs.frame.width = 2;
    const file = await design(inputs);
    validateDesignFile(file);
    for (const kind of KINDS) for (const mode of MODES) {
      const surface = file.resolved.surfaces[kind][mode];
      const colors = { ...inputs['brand-colors'], gray: file.resolved.ramps.gray[500] };
      assert.deepEqual(surface.shadow, shadowsForSurface(inputs.shadow, { polarity: surface.polarity, text: surface.roles.text, colors }));
      assert.equal(surface['frame-color'], shadowColor === 'default' ? surface.roles.text : shadowColor === 'secondary' ? colors.secondary : shadowColor);
    }
    const css = await emitCss(file);
    assert.ok(!css.includes('undefined'));
    if (shadowColor === 'default') assert.match(css, /light-dark\(rgb\([^)]*\), rgb\(0 0 0 \/ 0\.054\)\)/);
    // Only the quiet edge gives a filled button a ring of its own.
    assert.doesNotMatch(css, /--kn-frame-ring/);
  }
});

test('the quiet edge frames each plate in its own border role, in both modes, and a filled button in its hover fill', async () => {
  for (const brand of [{ primary: '#168b83' }, { primary: '#ffd400', secondary: '#7a3e9d', tertiary: '#168b83' }]) {
    const inputs = { ...defaultInputs(), 'brand-colors': brand, frame: { width: 1, color: 'border' }, shadow: { ...defaultInputs().shadow, color: 'secondary' in brand ? 'secondary' : 'black' } };
    const file = await design(inputs);
    validateDesignFile(file);
    for (const [kind, modes] of Object.entries(file.resolved.surfaces)) for (const mode of MODES) {
      // It follows neither the shadow's colour nor the text, but the Surface and the mode.
      assert.equal(modes[mode]['frame-color'], modes[mode].roles.border, `${kind}/${mode}`);
    }
    assert.equal(file.resolved.frame.color, file.resolved.surfaces.page.light.roles.border);
    const css = await emitCss(file);
    const rules = css.match(/^(?::root,\n)?\[data-kn-surface="[a-z-]+"\] \{[^}]*\}/gm);
    assert.equal(rules.length, Object.keys(file.resolved.surfaces).length);
    for (const rule of rules) assert.match(rule, /--kn-frame-color: [^;]+;\n  --kn-frame-ring: var\(--kn-button-background-hover\);/);
    // A clear header over a first band takes that band's ring too, and so does a part that takes another plate on a
    // ground the design has (plates.md, A plate finds its ground), and on paper a dark Surface, which takes the page's
    // (components.md, Print).
    const turns = groundPlates().filter(({ ground }) => Object.hasOwn(file.resolved.surfaces, ground)).length;
    assert.equal(css.match(/--kn-frame-ring/g).length, 2 * rules.length + turns + 1);
  }
  // The shadow has no border role to take.
  assert.throws(() => derive({ 'brand-colors': { primary: '#168b83' }, shadow: { color: 'border' } }), /inputs\.shadow\.color: invalid format/);
});

test('CSS mode selection inherits independently of fixed polarity, and Surface contexts are complete', async () => {
  const css = await emitCss(await design());
  assert.match(css, /:where\(:root\) \{\s*--kn-mode: light;/);
  for (const mode of MODES) assert.ok(css.includes(`:where([data-kn-mode="${mode}"]) {\n  --kn-mode: ${mode};\n  color-scheme: ${mode};`));
  // Each local declaration replaces the inherited mode, at any depth, including
  // the root. A Surface reads that mode directly, never an ancestor selector.
  assert.ok(!/data-kn-mode[^}]+\[data-kn-surface/s.test(css));
  for (const kind of kindsFor({ primary: true })) {
    const body = css.match(new RegExp(`\\[data-kn-surface="${kind}"\\] \\{([^}]+)\\}`))[1];
    for (const role of ROLES) assert.match(body, new RegExp(`--kn-${role}:`));
    for (const name of ['header', 'header-panel', 'panel', 'page', 'box', 'box-lifted']) assert.match(body, new RegExp(`--kn-shadow-${name}:`));
    assert.ok(body.includes('background: var(--kn-background);'));
    assert.ok(body.includes('color: var(--kn-text);'));
    if (['page', 'raised'].includes(kind) || (kind.startsWith('tint') || kind.startsWith('status-'))) {
      assert.match(body, /--kn-polarity: var\(--kn-mode\);/);
      assert.match(body, /color-scheme: var\(--kn-mode\);/);
      assert.match(body, /--kn-background: light-dark\(/);
    } else assert.match(body, new RegExp(`color-scheme: ${kind === 'picture-light' ? 'light' : 'dark'};`));
    if (kind.startsWith('picture-')) assert.match(body, /background-image: linear-gradient\(rgb\(from #[a-f0-9]{6} r g b \/ [\d.]+\)/);
  }
  assert.match(css, /:root,\s*\[data-kn-surface="page"\]/);
  assert.ok([...css.matchAll(/--[a-z][a-z0-9-]*/g)].every(([name]) => name.startsWith('--kn-')));
  assert.ok([...css.matchAll(/\[(data-[a-z-]+)/g)].every(([, name]) => name.startsWith('data-kn-')));
});

test('the tint steps of brand ramps have a chroma ceiling; steps 300 and 800 and the grays keep theirs', () => {
  const loud = ramps({ primary: '#168b83', secondary: '#d9a514' }, 0);
  for (const name of ['primary', 'secondary']) for (const [step, cap] of Object.entries(TINT_CEILING)) {
    assert.ok(hexToOklch(loud[name][step]).C <= cap + 0.002, `${name}-${step}`);
  }
  assert.ok(hexToOklch(loud.primary[300]).C > TINT_CEILING[200]);
  // A loud blue's dark tint is calm, while the brand Surface on step 800 keeps its colour.
  const blue = ramps({ primary: '#1d4ed8' }, 0);
  assert.ok(hexToOklch(blue.primary[850]).C <= TINT_CEILING[850] + 0.002);
  assert.ok(hexToOklch(blue.primary[800]).C > 0.15);
  // A muted seed's light steps lie under the ceiling and do not change.
  const calm = ramps({ primary: '#3a4f7a' }, 0);
  for (const step of [100, 200]) assert.ok(hexToOklch(calm.primary[step]).C < TINT_CEILING[step]);
});

test('the CSS carries every rank tint present, and only those', async () => {
  const css = await emitCss(await design({ 'brand-colors': { primary: '#168b83', secondary: '#c76532' } }));
  assert.ok(css.includes('[data-kn-surface="tint-secondary"]'));
  assert.ok(!css.includes('[data-kn-surface="tint-tertiary"]'));
});

test('a translucent layer\'s opacity is the least at which every role it draws holds over any page, and at least a hint', async () => {
  const { TRANSLUCENT_LEAST, TRANSLUCENT_ROLES, translucentOpacity, pictureContrast } = await import('../src/generator/index.js');
  const holds = (surface, opacity) => TRANSLUCENT_ROLES.every((role) => ['#000000', '#ffffff'].every((image) => pictureContrast(surface.roles[role], { color: surface.roles.background, opacity }, image) >= ROLE_TARGETS[role]));
  for (const colors of [{ primary: '#168b83' }, { primary: '#fff066' }, { primary: '#101016', secondary: '#c76532' }, { primary: '#0b2f6b' }]) {
    const { resolved } = await design({ 'brand-colors': colors });
    for (const [kind, modes] of Object.entries(resolved.surfaces)) for (const mode of MODES) {
      const surface = modes[mode];
      if (kind.startsWith('picture-')) { assert.equal(surface.translucent, undefined, `${kind}: a picture has its scrim`); continue; }
      assert.equal(surface.translucent, translucentOpacity(surface), `${kind}/${mode}: stored as computed`);
      assert.ok(surface.translucent >= TRANSLUCENT_LEAST && surface.translucent <= 1, `${kind}/${mode}`);
      assert.ok(holds(surface, surface.translucent), `${kind}/${mode}: every role holds at ${surface.translucent}`);
      if (surface.translucent > TRANSLUCENT_LEAST) assert.ok(!holds(surface, Math.round(surface.translucent * 100 - 1) / 100), `${kind}/${mode}: and no less`);
    }
  }
  // The page in light mode: grey 600's muted text sets it, the same for every design.
  const { resolved } = await design();
  assert.equal(resolved.surfaces.page.light.translucent, 0.88);
  // Each Surface's CSS gives it as a colour, and an edited opacity is refused.
  const file = await design();
  assert.match(await emitCss(file), /--kn-background-translucent: light-dark\(rgb\(255 255 255 \/ 0\.88\), rgb\(\d+ \d+ \d+ \/ 0\.85\)\);/);
  file.resolved.surfaces.page.light.translucent = 0.86;
  assert.throws(() => checkContrast(file.resolved), /translucent/);
  // A file resolved before the opacity was stored gets it from its roles.
  const older = await design();
  for (const modes of Object.values(older.resolved.surfaces)) for (const mode of MODES) delete modes[mode].translucent;
  validateDesignFile(older);
  assert.match(await emitCss(older), /--kn-background-translucent: light-dark\(rgb\(255 255 255 \/ 0\.88\)/);
});

// The warning apart from the brand's tints: a brand colour near amber gave the warning Surface almost its tint's values.
const statusBackgrounds = (r, kind) => MODES.map((mode) => r.surfaces[kind][mode].roles.background);
const apartFrom = (r, kind, others) => Math.min(...others.flatMap((other) => MODES.map((mode, i) => oklabDistance(statusBackgrounds(r, kind)[i], r.surfaces[other][mode].roles.background))));

test('a brand colour near amber turns the warning away from its tint, in light and dark mode, the contrast check holding', () => {
  for (const [colours, tint] of [[{ primary: '#0f5c4d', secondary: '#f2a93b' }, 'tint-secondary'], [{ primary: '#b77900' }, 'tint'], [{ primary: '#1d4ed8', secondary: '#168b83', tertiary: '#f59e0b' }, 'tint-tertiary']]) {
    const palette = ramps(colours, 0);
    const plain = statusRamp(STATUS_SEEDS.warning, palette);
    assert.ok(Math.min(...[100, 850].map((step) => oklabDistance(plain[step], palette[{ tint: 'primary', 'tint-secondary': 'secondary', 'tint-tertiary': 'tertiary' }[tint]][step]))) < WARNING_NEAR, `${tint} is near the warning`);
    const seed = warningSeed(palette);
    assert.notEqual(seed, STATUS_SEEDS.warning);
    const turn = hexToOklch(seed).H - hexToOklch(STATUS_SEEDS.warning).H;
    assert.ok(Math.abs(turn) <= WARNING_TURN, `${turn}°`);
    const r = derive({ 'brand-colors': colours });
    assert.equal(r['contrast-check'].status, 'passed');
    assert.ok(apartFrom(r, 'status-warning', [tint]) >= WARNING_APART, tint);
    assert.ok(apartFrom(r, 'status-warning', ['status-info', 'status-success', 'status-error']) >= WARNING_APART, 'and from the other statuses');
    // The warning is one colour: its role on every Surface comes from the same turned ramp.
    const turned = statusRamp(seed, palette);
    assert.deepEqual([r.surfaces.page.light.roles.warning, r.surfaces.page.dark.roles.warning], [turned[600], turned[300]]);
  }
});

test('the warning keeps its seed beside every brand colour not near it, and never stands near a brand tint', () => {
  const hues = [];
  for (const [L, C] of [[0.45, 0.12], [0.62, 0.16], [0.8, 0.14]]) for (let H = 0; H < 360; H += 6) hues.push(oklchToHex(L, fitChroma(L, C, H), H));
  for (const hex of hues) {
    const colours = { primary: '#168b83', secondary: hex };
    const palette = ramps(colours, 0);
    const plain = statusRamp(STATUS_SEEDS.warning, palette);
    const near = Math.min(...['primary', 'secondary'].flatMap((rank) => [100, 850].map((step) => oklabDistance(plain[step], palette[rank][step]))));
    const seed = warningSeed(palette);
    if (near >= WARNING_NEAR) assert.equal(seed, STATUS_SEEDS.warning, hex);
    const r = derive({ 'brand-colors': colours });
    assert.equal(r['contrast-check'].status, 'passed', hex);
    assert.ok(apartFrom(r, 'status-warning', ['tint', 'tint-secondary']) >= WARNING_NEAR, hex);
  }
});
