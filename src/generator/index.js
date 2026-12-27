import { defaultInputs, withDefaults } from './defaults.js';
import { validateInputs } from './validate.js';
import { ramps } from './ramps.js';
import { typeScale } from './type.js';
import { typefaceStacks, withTuning } from './typefaces.js';
import { spacing } from './space.js';
import { radii } from './shape.js';
import { endpoints } from './fluid.js';
import { surfaces, contrastCheck, checkSurfaceInputs } from './surface.js';

export { defaultInputs };
export * from './color.js';
export * from './ramps.js';
export * from './type.js';
export * from './typefaces.js';
export * from './space.js';
export * from './shape.js';
export * from './shadow.js';
export * from './fluid.js';
export * from './validate.js';
export * from './surface.js';
export * from './layout.js';

/** Everything a design's choices give, with how each colour came to be, which the tool, a presentation and DESIGN.md show. */
export function derive(inputs) {
  const settings = withDefaults(validateInputs(inputs));
  const { breakpoints, ratio, 'body-size': bodySize } = settings.type;
  if (breakpoints.min > breakpoints.max) throw new Error('inputs.type.breakpoints: min must not be above max');
  checkSurfaceInputs(settings);
  const palette = ramps(settings['brand-colors'], settings['gray-temperature']);
  const contexts = surfaces(settings, palette);
  const typefaces = typefaceStacks(settings.typefaces, settings.type.label, settings.type['heading-1-role']);
  return {
    // The choices with every one left out filled in, which the design's settings and its words are written from.
    inputs: settings,
    ramps: palette,
    surfaces: contexts,
    type: withTuning(typeScale(settings.type), typefaces, settings.type),
    'type-scale': { breakpoints, ratio, 'body-size': bodySize },
    typefaces,
    ...(settings.type['heading-1-color'] ? { 'heading-1-color': settings.type['heading-1-color'] } : {}),
    space: spacing(settings['density-profile']),
    radius: radii(settings['corner-profile']),
    shadow: { ...contexts.page.light.shadow },
    frame: { width: settings.frame.width, color: contexts.page.light['frame-color'] },
    theme: { primary: settings['brand-colors'].primary, base: contexts.page.light.roles.background },
    header: settings.header,
    footer: settings.footer,
    page: settings.page,
    breadcrumbs: settings.breadcrumbs,
    hero: settings.hero,
    tabs: settings.tabs,
    section: settings.section,
    logos: settings.logos,
    layout: {
      wide: settings.layout.wide,
      'side-margin': endpoints(16, 48),
      narrow: settings.layout.narrow,
      'aside-min': 224,
      'content-area': 'min(calc(100% - 2 * var(--kz-layout-side-margin)), var(--kz-layout-wide))',
    },
    duration: { feedback: 180, movement: 240 },
    easing: { standard: 'cubic-bezier(0.2, 0, 0, 1)' },
    'contrast-check': contrastCheck(contexts),
  };
}
