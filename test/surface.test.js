import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultInputs, contrast, KINDS, STATUS_KINDS, MODES, ROLES, ROLE_TARGETS, STEPS, kindsFor, TINT_CEILING, ramps, hexToOklch, solveRole, shadowsForSurface, pictureContrast, derive,
  STATUS_SEEDS, WARNING_APART, WARNING_NEAR, WARNING_TURN, oklabDistance, fitChroma, oklchToHex, statusRamp, warningSeed,
} from '../src/generator/index.js';

test('every kind and mode passes all required pairs for the example, yellow and near-black brands', async () => {
  for (const inputs of [defaultInputs(), { 'brand-colors': { primary: '#fff066' } }, { 'brand-colors': { primary: '#101016', secondary: '#c76532' } }]) {
    const resolved = derive(inputs);
    assert.equal(resolved['contrast-check'].status, 'passed');
    const kinds = kindsFor(inputs['brand-colors']);
    assert.deepEqual(Object.keys(resolved.surfaces), kinds);
    for (const kind of kinds) for (const mode of MODES) {
      const surface = resolved.surfaces[kind][mode];
      assert.deepEqual(Object.keys(surface.roles), ROLES);
      assert.equal(surface.polarity, ['page', 'raised'].includes(kind) || (kind.startsWith('tint') || kind.startsWith('status-')) ? mode : kind === 'picture-light' ? 'light' : 'dark');
      for (const [role, pair] of Object.entries(resolved['contrast-check'].matrix[kind][mode].pairs)) {
        assert.equal(pair.target, ROLE_TARGETS[role]);
        assert.ok(pair.passed && pair.ratio >= pair.target, `${kind}/${mode}/${role}`);
        if (!surface.scrim || role === 'button-text' || role === 'button-text-hover' || (role.endsWith('-alt') || ['text-hover', 'link-hover'].includes(role))) assert.equal(pair.ratio, contrast(pair.foreground, pair.background));
      }
    }
  }
});

test('recipes preserve rank use; each further brand colour adds its own plates and changes nothing else', async () => {
  const inputs = { 'brand-colors': { primary: '#168b83', secondary: '#c76532' } };
  const two = derive(inputs);
  const three = derive({ 'brand-colors': { ...inputs['brand-colors'], tertiary: '#8646b0' } });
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
  assert.deepEqual(Object.keys((derive(defaultInputs())).surfaces), [...KINDS, ...STATUS_KINDS]);
  for (const [kind, rank] of [['tint', 'primary'], ['tint-secondary', 'secondary'], ['tint-tertiary', 'tertiary']]) {
    assert.equal(three.surfaces[kind].light.recipes.background, `${rank}-100`);
    assert.equal(three.surfaces[kind].dark.recipes.background, `${rank}-850`);
    assert.equal(three.surfaces[kind].light.recipes.border, `${rank}-200`);
    assert.match(three.surfaces[kind].light.recipes.link, /^primary-/);
    assert.match(three.surfaces[kind].light.recipes.focus, /^secondary-/);
  }
  assert.match((derive(defaultInputs())).surfaces.page.light.recipes.focus, /^primary-/);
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
    if (!brand.secondary) assert.deepEqual({ ...primary, inputs: null }, { ...none, inputs: null });
    assert.equal(primary['contrast-check'].status, 'passed');
    for (const kind of Object.keys(none.surfaces)) for (const mode of MODES) for (const role of ROLES.filter((name) => !['accent', 'focus'].includes(name)))
      assert.equal(primary.surfaces[kind][mode].roles[role], none.surfaces[kind][mode].roles[role], `${kind}/${mode}/${role}`);
  }
});

test('solver selects the nearest passing ordered step, records adjustments and leaves impossible recipes failed', async () => {
  const palette = { primary: Object.fromEntries(STEPS.map((step) => [step, '#888888'])) };
  palette.primary[400] = '#000000';
  palette.primary[700] = '#ffffff';
  const ratio = (hex) => contrast(hex, '#ffffff');
  assert.deepEqual(solveRole('primary-500', palette, 4.5, ratio, 'light'), { recipe: 'primary-400', color: '#000000' });
  assert.equal(solveRole('primary-500', palette, 22, ratio, 'light').recipe, 'primary-500');
  assert.equal(solveRole('white', palette, 4.5, ratio, 'light').color, '#ffffff');
  const resolved = derive(defaultInputs());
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
  const resolved = derive(defaultInputs());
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

test('Surface shadows follow polarity and frames take ink before the dark exception', async () => {
  for (const shadowColor of ['default', 'secondary', '#abc']) {
    const inputs = defaultInputs();
    inputs['brand-colors'].secondary = '#c76532';
    inputs.shadow.strength = 50;
    inputs.shadow.hardness = 20;
    inputs.shadow.color = shadowColor;
    inputs.frame.width = 2;
    const resolved = derive(inputs);
    for (const kind of KINDS) for (const mode of MODES) {
      const surface = resolved.surfaces[kind][mode];
      const colors = { ...inputs['brand-colors'], gray: resolved.ramps.gray[500] };
      assert.deepEqual(surface.shadow, shadowsForSurface(inputs.shadow, { polarity: surface.polarity, text: surface.roles.text, colors }));
      assert.equal(surface['frame-color'], shadowColor === 'default' ? surface.roles.text : shadowColor === 'secondary' ? colors.secondary : shadowColor);
    }
  }
});

test('the quiet edge frames each plate in its own border role, in both modes, and a filled button in its hover fill', async () => {
  for (const brand of [{ primary: '#168b83' }, { primary: '#ffd400', secondary: '#7a3e9d', tertiary: '#168b83' }]) {
    const inputs = { ...defaultInputs(), 'brand-colors': brand, frame: { width: 1, color: 'border' }, shadow: { ...defaultInputs().shadow, color: 'secondary' in brand ? 'secondary' : 'black' } };
    const resolved = derive(inputs);
    for (const [kind, modes] of Object.entries(resolved.surfaces)) for (const mode of MODES) {
      // It follows neither the shadow's colour nor the text, but the Surface and the mode.
      assert.equal(modes[mode]['frame-color'], modes[mode].roles.border, `${kind}/${mode}`);
    }
    assert.equal(resolved.frame.color, resolved.surfaces.page.light.roles.border);
  }
  // The shadow has no border role to take.
  assert.throws(() => derive({ 'brand-colors': { primary: '#168b83' }, shadow: { color: 'border' } }), /inputs\.shadow\.color: invalid format/);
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

test('a translucent layer\'s opacity is the least at which every role it draws holds over any page, and at least a hint', async () => {
  const { TRANSLUCENT_LEAST, TRANSLUCENT_ROLES, translucentOpacity, pictureContrast } = await import('../src/generator/index.js');
  const holds = (surface, opacity) => TRANSLUCENT_ROLES.every((role) => ['#000000', '#ffffff'].every((image) => pictureContrast(surface.roles[role], { color: surface.roles.background, opacity }, image) >= ROLE_TARGETS[role]));
  for (const colors of [{ primary: '#168b83' }, { primary: '#fff066' }, { primary: '#101016', secondary: '#c76532' }, { primary: '#0b2f6b' }]) {
    const resolved = derive({ 'brand-colors': colors });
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
  const resolved = derive(defaultInputs());
  assert.equal(resolved.surfaces.page.light.translucent, 0.88);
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

test('fixed button recipes and all three contrast pairs pass every kind and mode across varied seeds and ranks', async () => {
  for (const primary of ['#0f766e', '#facc15', '#1d4ed8', '#dc2626', '#111111']) for (const ranked of [false, true]) {
    const inputs = { 'brand-colors': { primary, ...(ranked ? { secondary: '#c76532', tertiary: '#8646b0' } : {}) } };
    const resolved = derive(inputs);
    assert.equal(resolved['contrast-check'].status, 'passed');
    for (const [kind, modes] of Object.entries(resolved.surfaces)) for (const mode of MODES) {
      const surface = modes[mode];
      assert.deepEqual(Object.keys(surface.roles), ROLES);
      const dark = surface.polarity === 'dark';
      const recipes = { 'button-background': dark ? 'white' : 'primary-700', 'button-text': dark ? 'primary-700' : 'white', 'button-background-hover': dark ? 'primary-100' : 'primary-800' };
      for (const [role, recipe] of Object.entries(recipes)) {
        assert.equal(surface.recipes[role], recipe, `${primary}/${kind}/${mode}/${role}`);
        assert.equal(surface.roles[role], recipe === 'white' ? '#ffffff' : resolved.ramps.primary[recipe.split('-')[1]]);
        assert.equal(surface.adjustments[role], undefined);
      }
      const pairs = resolved['contrast-check'].matrix[kind][mode].pairs;
      for (const [name, background, target] of [['button-background', 'background', 3], ['button-text', 'button-background', 4.5], ['button-text-hover', 'button-background-hover', 4.5]]) {
        const pair = pairs[name];
        assert.equal(pair.foreground, surface.roles[name === 'button-text-hover' ? 'button-text' : name]);
        assert.equal(pair.background, surface.roles[background]);
        assert.equal(pair.target, target);
        assert.ok(pair.passed && pair.ratio >= target);
        if (surface.scrim && name === 'button-background') assert.equal(Object.keys(pair.samples).length, 2);
        else { assert.deepEqual(pair.samples, {}); assert.equal(pair.ratio, contrast(pair.foreground, pair.background)); }
      }
    }
  }
});

test('hover and information roles, status kinds and all their pairs pass varied seeds, temperatures and ranks', async () => {
  assert.equal(STATUS_SEEDS.info, '#1d6fd1');
  assert.deepEqual(STATUS_KINDS, ['status-info', 'status-success', 'status-warning', 'status-error']);
  for (const primary of ['#0f766e', '#facc15', '#1d4ed8', '#dc2626', '#111111', '#fff066', '#ffffff', '#ff00ff', '#00ff00', '#808080']) for (const temperature of [-100, 0, 100]) {
    const inputs = { 'brand-colors': { primary, ...(temperature ? { secondary: '#c76532', tertiary: '#8646b0' } : {}) }, 'gray-temperature': temperature };
    const resolved = derive(inputs);
    assert.deepEqual(Object.keys(resolved.surfaces), kindsFor(inputs['brand-colors']));
    for (const [kind, modes] of Object.entries(resolved.surfaces)) for (const [mode, surface] of Object.entries(modes)) {
      for (const role of ['text-hover', 'link-hover', 'info']) {
        const pair = resolved['contrast-check'].matrix[kind][mode].pairs[role];
        assert.equal(pair.target, 4.5); assert.ok(pair.passed, `${primary}/${temperature}/${kind}/${mode}/${role}`);
        assert.equal(pair.foreground, surface.roles[role === 'info' ? 'info' : role.slice(0, -6)]);
        if (role !== 'info') { assert.equal(pair.ratio, contrast(pair.foreground, surface.roles['background-hover'])); assert.deepEqual(pair.samples, {}); }
      }
      if (kind.startsWith('status-')) {
        const family = kind.slice(7), dark = mode === 'dark';
        assert.equal(surface.polarity, mode);
        // Dark mode's own step for the light bands (plates.md, 2026-11-11).
        assert.equal(surface.recipes.background, `${family}-${dark ? 850 : 100}`);
        assert.equal(surface.recipes.accent, `${family}-${dark ? 300 : 600}`);
      }
    }
  }
});

test('a hover fill shows: it differs visibly from the background and the alternate fill on every Surface', async () => {
  const { derive, contrast } = await import('../src/generator/index.js');
  for (const primary of ['#168b83', '#1d4ed8', '#0b2a6b', '#c026d3', '#dc2626', '#facc15', '#111111']) {
    const { surfaces } = derive({ 'brand-colors': { primary, secondary: '#b66c32' } });
    for (const [kind, modes] of Object.entries(surfaces)) for (const [mode, surface] of Object.entries(modes)) {
      const { background, 'background-alt': alternate, 'background-hover': hover } = surface.roles;
      if (kind.startsWith('picture-')) continue;
      assert.ok(contrast(background, hover) >= 1.12, `${primary} ${kind} ${mode}: hover ${hover} on ${background}`);
      assert.ok(contrast(alternate, hover) >= 1.12, `${primary} ${kind} ${mode}: hover ${hover} on alternate ${alternate}`);
    }
  }
});

test('background-alt has fixed recipes and all three checked text pairs across seeds, modes and ranks', async () => {
  for (const primary of ['#0f766e', '#facc15', '#1d4ed8', '#dc2626', '#111111']) for (const ranked of [false, true]) {
    const inputs = { 'brand-colors': { primary, ...(ranked ? { secondary: '#c76532', tertiary: '#8646b0' } : {}) } };
    const r = derive(inputs);
    assert.equal(r['contrast-check'].status, 'passed');
    for (const [kind, modes] of Object.entries(r.surfaces)) for (const [mode, surface] of Object.entries(modes)) {
      const dark = mode === 'dark';
      // Each mode on its own scale: dark mode's two darkest steps are 850 and 975 (plates.md, 2026-11-11).
      // A further colour's brand and accent bands are the primary's on their own ramp (plates.md, 2026-11-24).
      const [base, rank] = /^(brand|accent)-/.test(kind) ? kind.split('-') : [kind, 'primary'];
      const expected = kind.startsWith('picture-') ? surface.recipes.background : base === 'brand' ? (dark ? `${rank}-850` : `${rank}-900`) : base === 'accent' ? `${rank}-800` : kind === 'inverse' ? (dark ? 'gray-850' : 'gray-900') : (kind.startsWith('tint') || kind.startsWith('status-')) ? dark ? `${kind === 'tint' ? 'primary' : kind.startsWith('status-') ? kind.slice(7) : kind.slice(5)}-975` : 'white' : kind === 'raised' ? dark ? 'gray-975' : 'white' : dark ? 'gray-850' : 'gray-100';
      assert.equal(surface.recipes['background-alt'], expected, `${primary}/${kind}/${mode}`);
      const fill = kind.startsWith('status-') ? surface.roles['background-alt'] : expected === 'white' ? '#ffffff' : expected === 'black' ? '#000000' : r.ramps[expected.split('-')[0]][expected.split('-')[1]];
      assert.equal(surface.roles['background-alt'], fill);
      assert.equal(surface.adjustments['background-alt'], undefined);
      for (const role of ['text', 'text-muted', 'link']) {
        const pair = r['contrast-check'].matrix[kind][mode].pairs[`${role}-alt`];
        assert.equal(pair.foreground, surface.roles[role]);
        assert.equal(pair.background, fill);
        assert.equal(pair.target, 4.5);
        assert.equal(pair.ratio, contrast(pair.foreground, pair.background));
        assert.deepEqual(pair.samples, {});
        assert.ok(pair.passed && pair.ratio >= 4.5, `${primary}/${kind}/${mode}/${role}-alt`);
      }
    }
  }
});
