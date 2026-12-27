// How a design serves its pictures, in its own numbers, for a client: in each place Konzilo shows one, how wide the design
// draws it on a phone and on a wide screen, as the drawing of the page has them, the steps of the one ladder a site makes
// of it, and whether it is cropped; then why the widths are what they are. The numbers are the core's own: what a site
// writes beside a picture, read for a window.
import { imageContexts } from '../core/src/design/images.js';
import { lengthOf } from '../core/src/design/lengths.js';
import { WIDEST } from '../core/src/astro/image-versions.js';
import { html } from './markup.js';
import { SKETCH_HEIGHTS, SKETCH_WINDOWS } from './page-sketch.js';

/** The parts of a `sizes`, one for each stretch of windows. */
export function sizesParts(sizes) {
  const parts = [''];
  let depth = 0;
  for (const character of sizes) {
    depth += { '(': 1, ')': -1 }[character] ?? 0;
    if (character === ',' && depth === 0) parts.push('');
    else parts[parts.length - 1] += character;
  }
  return parts.map((part) => part.trim());
}
/** How wide a picture with this `sizes` is drawn in a window, all in px at the default text size. */
export function drawnWidth(sizes, { width, height }) {
  const line = sizesParts(sizes).map((part) => /^(?:\(min-width: ([\d.]+)rem\) )?(.*)$/.exec(part)).find(([, from]) => from === undefined || width / 16 >= Number(from))[2];
  const css = line.replace(/([\d.]+)vh/g, (_, share) => `${Number(share) / 100 * height / 16}rem`);
  return lengthOf({ '--kz-drawn': css }, '--kz-drawn')(width / 16) * 16;
}

/**
 * @param {object} design The design, whole.
 * @param {{ t: (key: string, values?: object) => string, num: (value: number, digits?: number) => string }} words
 */
export function imageSizes(design, { t, num }) {
  const contexts = imageContexts(design);
  const windows = Object.fromEntries(SKETCH_WINDOWS);
  const whole = (value) => num(value, 0);
  // A figure and its unit never part at the end of a line.
  const px = (value) => t('value.px', { value: whole(value) }).replaceAll(' ', '\u00a0');
  const drawn = (name, kind) => drawnWidth(contexts[name].sizes, { width: windows[kind], height: SKETCH_HEIGHTS[kind] });
  // Every context's widths are steps of one ladder, which each row shows whole, its own steps marked.
  const ladder = [...new Set(Object.values(contexts).flatMap(({ widths }) => widths))].sort((a, b) => a - b);
  // A gallery's and a card's are the widest of a row of them, two side by side where two fit.
  const shown = (name, kind) => (['gallery', 'card'].includes(name) ? t('images.up-to', { width: px(drawn(name, kind)) }) : px(drawn(name, kind)));
  const hero = { behind: 'images.hero.behind', none: 'images.hero.none' }[design.settings.hero.picture] ?? 'images.hero.beside';
  const shapes = { body: t('images.body.shape'), gallery: t('images.gallery.shape', { ratio: contexts.gallery.ratio }), lightbox: t('images.lightbox.shape'), hero: t(hero), card: t('images.card.shape') };
  const heads = { phone: t('images.phone', { width: px(windows.phone) }), wide: t('images.wide', { width: px(windows.wide) }), widths: t('images.widths') };
  // The worked example: a picture in body text, and the version a browser loads for it, the narrowest at least as wide.
  const loads = (width) => contexts.body.widths.find((step) => step >= width) ?? contexts.body.widths.at(-1);
  const [phone, wide] = [drawn('body', 'phone'), drawn('body', 'wide')];
  return html`<section class="image-sizes reference" data-images>
<h2 data-konzilo-type="heading-3">${t('images.title')}</h2>
<p class="prose">${t('images.intro')}</p>
<table><thead><tr><th scope="col">${t('images.picture')}</th><th scope="col">${heads.phone}</th><th scope="col">${heads.wide}</th><th scope="col">${heads.widths}</th></tr></thead>
<tbody>${Object.keys(contexts).map((name) => html`<tr data-context="${name}"><th scope="row">${t(`images.${name}`)}<span class="image-sizes-shape" data-shape>${shapes[name]}</span></th>${
  ['phone', 'wide'].map((kind) => html`<td data-label="${heads[kind]}"><span data-drawn="${kind}">${shown(name, kind)}</span></td>`)}<td data-label="${heads.widths}"><ol class="image-sizes-ladder">${
  ladder.map((step) => (contexts[name].widths.includes(step) ? html`<li data-step data-made>${whole(step)}</li>` : html`<li data-step aria-hidden="true">${whole(step)}</li>`))}</ol></td></tr>`)}</tbody></table>
<p class="prose image-sizes-note">${t('images.series')}</p>
<p class="prose image-sizes-note" data-hero-numbers>${t('images.hero.numbers', { phone: px(SKETCH_HEIGHTS.phone), wide: px(SKETCH_HEIGHTS.wide) })}</p>
<h3 data-konzilo-type="heading-4">${t('images.why')}</h3>
<p class="prose">${t('images.ladder')}</p>
<p class="prose">${t('images.anchor', { wide: px(wide), double: px(2 * wide), phone: px(phone), single: px(loads(phone)), sharp: px(loads(2 * phone)) })}</p>
<p class="prose">${t('images.range', { cap: px(WIDEST) })}</p>
</section>`;
}
