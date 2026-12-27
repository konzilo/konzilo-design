// A design in Konzilo's own format (core/src/design/schema.json), written from the choices the tool keeps in it: every
// value by the custom property it sets, a formula where a value follows the window, the settings by component, and the
// choices themselves with the sample content under `tool`, which Konzilo gives back unread.
import { DEFAULT_DESIGN } from '../../core/src/design/whole.js';
import { number, rem, typeScaleCurve } from './fluid.js';
import { derive } from './index.js';
import { validateInputs, validateProject } from './validate.js';

const STYLES = ['body', 'lead', 'small', 'heading-1', 'heading-2', 'heading-3', 'heading-4', 'heading-5', 'heading-6', 'display', 'label', 'mono'];
const MODES = ['light', 'dark'];
const own = (name) => `var(--kz-${name})`;

// Each role points at the one it follows, so that a design moves a whole chain with one value.
function typefaceValues({ main, monospace, heading, display, label, 'heading-1': first }) {
  return {
    'typeface-main': main,
    'typeface-monospace': monospace,
    'typeface-heading': heading === main ? own('typeface-main') : heading,
    'typeface-heading-1': first && first !== heading ? first : own('typeface-heading'),
    'typeface-display': display === heading ? own('typeface-heading') : display,
    'typeface-label': label === main ? own('typeface-main') : label === monospace ? own('typeface-monospace') : label,
  };
}

// Each size is the body size times the base to the power of its step, where both follow a straight line of the window
// between the two widths, and never under 0.75rem for a step below the body's.
function typeValues(type, scale) {
  const { ratio, 'body-size': body } = scale;
  const { from, to } = typeScaleCurve(scale);
  const size = (style, step) => {
    if (style === 'body') return `calc(${rem(body.min)} + ${rem(body.max - body.min)} * ${own('type-window')})`;
    const formula = step ? `calc(${own('type-body-size')} * pow(${own('type-base')}, ${step}))` : own('type-body-size');
    return step < 0 ? `max(0.75rem, ${formula})` : formula;
  };
  return {
    'type-window': `clamp(0, (tan(atan2(100vw, 1rem)) - ${number(from)}) / ${number(to - from)}, 1)`,
    'type-base': `calc(${ratio.min} + ${number(ratio.max - ratio.min)} * ${own('type-window')})`,
    ...Object.assign({}, ...STYLES.map((style) => {
      const { step, 'line-height': line, weight, 'letter-spacing': spacing, features, stretch, variation } = type[style];
      const parts = {
        size: size(style, step), 'line-height': String(line), weight: String(weight), 'letter-spacing': `${spacing}em`,
        features: features?.value ?? 'normal', stretch: stretch === undefined ? 'normal' : `${stretch}%`,
        variation: variation ? Object.entries(variation).map(([axis, value]) => `"${axis}" ${value}`).join(', ') : 'normal',
      };
      return Object.fromEntries(Object.entries(parts).map(([part, value]) => [`type-${style}-${part}`, value]));
    })),
  };
}

// The line round plates and buttons: the Surface's text or its border, or else a colour that is the same on every one.
function frameOf({ frame, shadow }) {
  if (frame.color === 'border') return 'border';
  return frame.color === 'default' && shadow.color === 'default' ? 'text' : 'own';
}

function valuesOf(made, frame) {
  const { surfaces, space, radius, layout } = made;
  const ground = (mode, name) => (frame === 'own' ? surfaces.page[mode]['frame-color'] : own(`page-text-${mode}`));
  const values = {
    ...typefaceValues(made.typefaces),
    ...typeValues(made.type, made['type-scale']),
    ...Object.fromEntries(Object.entries(space.roles).map(([role, { css }]) => [`space-${role}`, css])),
    'space-table-cell': space.steps[2].css,
    'radius-control': rem(radius.control),
    'radius-card': rem(radius.card),
    'frame-width': `${made.frame.width}px`,
    'frame-color-light': ground('light'),
    'frame-color-dark': ground('dark'),
    // One for each ground: the ink is the page's text on a light one, and black on a dark one.
    ...Object.assign({}, ...MODES.map((mode) => Object.fromEntries(Object.entries(surfaces.page[mode].shadow).map(([level, shadow]) => [`shadow-${level}-${mode}`, shadow])))),
    'layout-wide': rem(layout.wide),
    'layout-narrow': rem(layout.narrow),
    'layout-aside-min': rem(layout['aside-min']),
    'layout-side-margin': layout['side-margin'].css,
    'header-logo-height': rem(made.header['logo-height']),
    'page-fill-light': made.page['fill-light'] ?? own('page-background-light'),
    'page-fill-dark': made.page['fill-dark'] ?? own('page-background-dark'),
    ...Object.fromEntries(Object.entries(made.duration).map(([name, value]) => [`duration-${name}`, `${value}ms`])),
    'easing-standard': made.easing.standard,
    'theme-primary': made.theme.primary,
    'theme-base': made.theme.base,
    ...Object.assign({}, ...Object.entries(surfaces).flatMap(([kind, modes]) => MODES.map((mode) => ({
      ...Object.fromEntries(Object.entries(modes[mode].roles).map(([role, color]) => [`${kind}-${role}-${mode}`, color])),
      [`${kind}-opacity-${mode}`]: String(modes[mode].scrim?.opacity ?? modes[mode].translucent),
    })))),
  };
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [`--kz-${name}`, value]));
}

function settingsOf(made, frame) {
  // A site shows its languages wherever it has several, and the logo's height and what fills the page are values.
  const { language, 'logo-height': height, ...header } = made.header;
  const { 'fill-light': light, 'fill-dark': dark, ...page } = made.page;
  const { footer, breadcrumbs, hero, tabs, section, logos } = made;
  const from = ({ features }) => (features?.['from-window'] ? rem(features['from-window']) : '0');
  const type = Object.fromEntries(STYLES.map((style) => [style, { 'features-from': from(made.type[style]), ...(style === 'heading-1' && { color: made['heading-1-color'] ?? 'text' }) }]));
  return { type, frame: { color: frame }, page, header, footer, breadcrumbs, hero, tabs, section, logos };
}

/**
 * A design in Konzilo's format.
 * @param {{ inputs: object, project?: object }} choices The choices it is made from, and its sample content.
 * @param {{ konzilo?: string, assets?: object }} [options] The Konzilo release it is made for, and the files it names,
 *   as the format has them; without any, Konzilo's default design's typefaces are what it finds by name.
 * @returns {{ konzilo: string, values: object, settings: object, assets?: object, tool: { inputs: object, project: object } }}
 */
export function designOf({ inputs, project = {} }, { konzilo = DEFAULT_DESIGN.konzilo, assets } = {}) {
  const made = derive(inputs);
  const frame = frameOf(made.inputs);
  return { konzilo, values: valuesOf(made, frame), settings: settingsOf(made, frame), ...(assets && { assets }), tool: { inputs, project: validateProject(project) } };
}

/**
 * The choices a design was made from, and its sample content, checked. Throws, in words for whoever made it, where it has
 * none, or one that this tool does not know.
 */
export function choicesOf(design) {
  const { inputs, project = {} } = design?.tool ?? {};
  if (inputs === undefined) throw new Error('This design was made without this tool, or its choices are gone: it holds values, but not the choices they come from, and the tool cannot work them out. Konzilo can take it in as it is.');
  return structuredClone({ inputs: validateInputs(inputs), project: validateProject(project) });
}
