// Which of the tool's settings each value and each setting of a design follows, so that whoever holds one of the design's
// own (kept.js) is told, before they change a setting, that it goes with it. Each is the path of an input, or of a group of
// them; what follows none is the same whatever is chosen.
const [PRIMARY, SECONDARY, TERTIARY] = ['primary', 'secondary', 'tertiary'].map((rank) => `brand-colors.${rank}`);
const BRANDS = [PRIMARY, SECONDARY, TERTIARY];
const GRAY = 'gray-temperature';
const OF_RANK = { secondary: SECONDARY, tertiary: TERTIARY };

// ---------- Type ----------

const ROLE = { body: 'main', lead: 'main', small: 'main', 'heading-1': 'heading-1', display: 'display', label: 'label', mono: 'monospace' };
const roleOf = (style) => ROLE[style] ?? 'heading';
// The typefaces a role may be set in, by the roles it may follow.
const FACES = {
  main: ['typefaces.main'], monospace: ['typefaces.monospace'],
  heading: ['typefaces.heading', 'typefaces.main'],
  display: ['typefaces.display', 'typefaces.heading', 'typefaces.main'],
  'heading-1': ['typefaces.heading-1', 'type.heading-1-role', 'typefaces.heading', 'typefaces.display', 'typefaces.main'],
  label: ['typefaces.label', 'type.label', 'typefaces.main', 'typefaces.monospace'],
};
// The roles whose axes, sets and spacing a role takes.
const SETS = { 'heading-1': ['heading-1', 'heading', 'display'] };
const PART = { 'line-height': 'line-height-shift', weight: 'weight', 'letter-spacing': 'letter-spacing', features: 'features', stretch: 'axes', variation: 'axes' };
const SIZES = ['type.body-size', 'type.ratio', 'type.breakpoints'];

function behindType(style, part) {
  const role = roleOf(style);
  const step = ['body', 'mono'].includes(style) ? [] : [`type.steps.${style}`];
  if (part === 'size') return style === 'body' ? ['type.body-size'] : step;
  const own = (SETS[role] ?? [role]).map((one) => `type.roles.${one}.${PART[part === 'features-from' ? 'features' : part]}`);
  // A typeface chosen keeps of a role's settings only what it has.
  return [...own, ...FACES[role], ...(part.startsWith('features') ? [...SIZES, ...step] : [])];
}

// ---------- Colour ----------

const SURFACE = /^(page|raised|inverse|tint|brand|accent|picture-light|picture-dark|status-[a-z]+)(?:-(secondary|tertiary))?-([a-z-]+)-(light|dark)$/;
const isDark = (kind, mode) => ['brand', 'accent', 'inverse', 'picture-dark'].includes(kind) || (mode === 'dark' && kind !== 'picture-light');

// What a role of a Surface follows besides the colour of its rank, whose Surfaces are there only with it. Text and filled
// buttons are white on what is dark, and the colours of a status are its own.
function behindRole(kind, role, mode) {
  const status = kind.startsWith('status-'), picture = kind.startsWith('picture-'), dark = isDark(kind, mode);
  const ground = ['tint', 'brand', 'accent'].includes(kind) ? [PRIMARY] : kind === 'status-warning' ? BRANDS : status || picture ? [] : [GRAY];
  if (role === 'focus' || (role === 'accent' && !status)) return ['accent-color', ...BRANDS];
  // A warning keeps apart from a brand colour that is near it.
  if (role === 'warning') return BRANDS;
  if (['info', 'success', 'error'].includes(role)) return kind === 'picture-light' && role !== 'error' ? [PRIMARY] : [];
  if (role === (dark ? 'button-background' : 'button-text') || (role === 'text' && dark)) return [];
  if (role === 'link' || role.startsWith('button-')) return [PRIMARY];
  if (role === 'text') return [GRAY];
  if (role === 'text-muted') return kind === 'brand' ? [PRIMARY] : kind === 'picture-light' ? [GRAY, PRIMARY] : [GRAY];
  if (role.startsWith('border')) return status || ['tint', 'brand'].includes(kind) ? ground : kind === 'picture-light' && role === 'border-strong' ? [GRAY, PRIMARY] : [GRAY];
  if (role === 'opacity') {
    if (picture) return [PRIMARY];
    if (mode === (kind === 'inverse' ? 'light' : 'dark') && ['page', 'raised', 'inverse', 'status-info', 'status-success', 'status-error'].includes(kind)) return [];
    return [...ground, GRAY];
  }
  if (picture) return role === 'background-hover' ? [GRAY] : [];
  // White, where it is the lightest there is.
  return !dark && (role === 'background-alt' ? ['raised', 'tint', 'status-warning'].includes(kind) : role === 'background' && kind === 'page') ? [] : ground;
}
const behindSurface = (kind, rank, role, mode) => [...(rank ? [OF_RANK[rank]] : []), ...behindRole(kind, role, mode)];

// ---------- The rest ----------

const VALUES = [
  [/^typeface-(.+)$/, (role) => FACES[role]],
  [/^type-window$/, () => ['type.breakpoints']],
  [/^type-base$/, () => ['type.ratio']],
  [/^type-(body|lead|small|heading-[1-6]|display|label|mono)-(.+)$/, behindType],
  [/^space-/, () => ['density-profile']],
  [/^radius-/, () => ['corner-profile']],
  [/^frame-width$/, () => ['frame.width']],
  [/^frame-color-/, () => ['frame.color', 'shadow.color', GRAY, ...BRANDS]],
  [/^shadow-(header|panel|page|box)/, (target) => ['strength', 'hardness', 'angle', 'elevation', 'color', `targets.${target}`].map((one) => `shadow.${one}`).concat(GRAY, BRANDS)],
  [/^layout-(wide|narrow)$/, (width) => [`layout.${width}`]],
  [/^header-logo-height$/, () => ['header.logo-height']],
  [/^page-fill-(light|dark)$/, (mode) => [`page.fill-${mode}`]],
  [/^theme-primary$/, () => [PRIMARY]],
  [SURFACE, behindSurface],
];
// A colour taken out of the design takes the settings that name it back to what they are without it.
const SETTINGS = [
  [/^type\.([a-z0-9-]+)\.features-from$/, (style) => behindType(style, 'features-from')],
  [/^type\.heading-1\.color$/, () => ['type.heading-1-color']],
  [/^frame\.color$/, () => ['frame.color', 'shadow.color', SECONDARY, TERTIARY]],
  [/^(.+\.(?:search-)?surface)$/, (path) => [path, SECONDARY, TERTIARY]],
  [/^(.+)$/, (path) => [path]],
];

/**
 * The settings of the tool that a value or a setting of a design follows, none where it is the same whatever is chosen.
 * @param {string} name The custom property a value sets, or a setting's path.
 * @returns {string[]} Paths among the inputs.
 */
export function settingsBehind(name) {
  const [list, words] = name.startsWith('--') ? [VALUES, name.replace(/^--kz-/, '')] : [SETTINGS, name];
  for (const [pattern, of] of list) {
    const found = pattern.exec(words);
    if (found) return [...new Set(of(...found.slice(1)))];
  }
  return [];
}
