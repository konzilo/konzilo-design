// The presentation of a design: one HTML file, for a client to read and comment on, which asks for nothing outside itself.
// Its pages are this file's. The components on them are Konzilo's, drawn by the core in the design, each in a frame that
// is filled when its page is opened (reader.js).
import { readFile } from 'node:fs/promises';
import { brandParts } from '../core/src/design/frame/brand.js';
import { imageContexts } from '../core/src/design/images.js';
import { fileOfDesign } from '../src/design-file/index.js';
import { shownRole } from '../src/design-md/surfaces.js';
import { facesIn } from '../src/fonts/catalog.js';
import { fileHeld } from '../src/fonts/own.js';
import { contrast } from '../src/generator/color.js';
import { withDefaults } from '../src/generator/defaults.js';
import { derive } from '../src/generator/index.js';
import { rem } from '../src/generator/fluid.js';
import { keptAt, keptNames } from '../src/generator/kept.js';
import { CATALOGUE, specimenHtml } from '../src/samples/catalogue.js';
import { drawBreadcrumbs, drawControls, drawPreview, drawShortPage, drawSpace } from '../src/samples/draw.js';
import { ADDRESS, embedded, frameScripts, withoutComments, withoutScripts } from './embed.js';
import { imageSizes, sizesParts } from './image-sizes.js';
import { inlineScript, safeJson, safeScript } from './inline.js';
import { html, raw } from './markup.js';
import { pageSketch } from './page-sketch.js';

const HERE = new URL('./', import.meta.url);

/** The pages, by their chapters. */
export const CHAPTERS = Object.freeze([
  ['start', ['start']],
  ['colour', ['colour-scale', 'colour-together']],
  ['typography', ['main-typeface', 'type-scale', 'other-typefaces', 'typography-use']],
  ['space', ['space', 'corners', 'shadow']],
  ['frame', ['header', 'footer', 'page', 'breadcrumbs']],
  ['components', Object.keys(CATALOGUE)],
  ['details', ['details']],
  ['comments', ['comments']],
]);
const PAGES = CHAPTERS.flatMap(([chapter, ids]) => ids.map((id) => ({ id, chapter })));

// Which of the design's explanations stands on which page.
const EXPLAINED = { 'colour-scale': 'colour', 'main-typeface': 'typefaces', 'type-scale': 'type-scale', space: 'space-shape', shadow: 'shadow', header: 'frame', opening: 'components' };
// The pages whose samples have pictures that can be taken away.
const WITH_PICTURES = ['page', 'opening', 'sections', 'cards', 'media', 'finding'];
const TYPE_ORDER = ['display', 'heading-1', 'heading-2', 'heading-3', 'heading-4', 'heading-5', 'heading-6', 'lead', 'body', 'small', 'label'];
const SHADOWS = [['header', 'header'], ['panel', 'panel'], ['page', 'page'], ['box', 'box'], ['box-lifted', 'box']];
// The names of the typefaces that a system brings, for a reader who does not know them by their CSS.
const FACES_OF_THE_SYSTEM = { 'system-ui': 'font.system-sans', Georgia: 'font.system-serif', 'ui-monospace': 'font.system-monospace' };
// The words the reader's script writes.
const READER_KEYS = [
  'comment', 'comments', 'comment.save-edit', 'comment.close', 'comment.add', 'comment.edit', 'comment.remove', 'comment.empty', 'comment.placeholder', 'comment.storage', 'comment.saved', 'comment.draft', 'comment.clear-confirm',
  'comment.copied', 'comment.copy-failed', 'comment.attach', 'comment.mail-note', 'comment.subject', 'comment.reader', 'comment.component', 'comment.page', 'comment.document', 'comment.version', 'comment.date', 'comment.name-missing', 'comment.no-email', 'value.px',
];

const paragraphs = (text) => String(text ?? '').split(/\n\s*\n/).filter((part) => part.trim());
const ink = (hex) => (contrast(hex, '#ffffff') >= 4.5 ? '#ffffff' : '#111111');
const slug = (words) => String(words).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'example';

/**
 * @param {{ inputs: object, project: object, kept?: object }} document
 * @param {{ copy: Record<string, string>, date: string, designFile?: string }} options `copy`, the presentation's words;
 *   `date`, as YYYY-MM-DD; and `designFile`, beside which the design's own photos lie.
 * @returns {Promise<string>}
 */
export async function presentationHtml(document, { copy, date, designFile }) {
  const inputs = withDefaults(document.inputs);
  const project = { version: '1.0', ...document.project, name: document.project.name || 'Example' };
  const r = derive(inputs);
  const t = (key, values = {}) => {
    if (!Object.hasOwn(copy, key)) throw new Error(`Missing copy key: ${key}`);
    return copy[key].replace(/\{([\w-]+)\}/g, (_, name) => values[name] ?? `{${name}}`);
  };
  const num = (n, digits = 2) => new Intl.NumberFormat(copy.lang, { maximumFractionDigits: digits }).format(n);
  const px = (value) => t('value.px', { value: num(value) });
  const range = ({ min, max }) => t('value.range', { min: num(min), max: num(max) });
  const day = new Intl.DateTimeFormat(copy.lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));

  const { shown, css, pictureAt } = await embedded({ inputs, project, kept: document.kept }, designFile);
  const { design } = shown;

  /* ---- What the frames hold. ---- */
  const controls = await drawControls(shown, t);
  const page = await drawPreview(shown);
  const specimens = {
    'space-section': await drawSpace(shown), controls,
    header: await drawShortPage(shown), preview: page,
    footer: `<div class="catalogue-page">${/<footer class="kz-footer"[\s\S]*<\/footer>/.exec(page)?.[0] ?? ''}</div>`,
    ...(design.settings.breadcrumbs.show && { breadcrumbs: `<div class="catalogue catalogue-rail">${drawBreadcrumbs(shown)}</div>` }),
  };
  for (const id of Object.values(CATALOGUE).flat()) specimens[id] = `<main class="catalogue">${await specimenHtml(shown, id, t)}</main>`;
  for (const [id, body] of Object.entries(specimens)) specimens[id] = withoutScripts(body);
  const pictures = {};
  for (const [, address] of Object.values(specimens).join('').matchAll(ADDRESS)) pictures[address] ??= await pictureAt(address);

  /* ---- The parts of a page. ---- */
  // The document's own buttons are the design's, as the core drew one.
  const drawnButton = /<ul class="kz-actions"[\s\S]*?<\/ul>/.exec(controls)[0];
  const button = (words, href, id) => raw(drawnButton.replace(/<a ([^>]*?)href="[^"]*"/, (_, before) => html`<a ${raw(before)}${id && html`id="${id}" `}href="${href}"`.text).replace(t('shape.button'), () => html`${words}`.text));
  const specimen = (id, { name = t(`specimen.${id}`), caption, fixed = false } = {}) => html`<section class="specimen" data-specimen="${id}">
  <div class="specimen-heading"><span class="specimen-name">${name}</span><button class="specimen-comment" type="button" data-specimen-comment="${id}">${t('comment')}</button></div>
  <div class="specimen-stage"${fixed && raw(' data-fixed')}><div class="specimen-screen"><iframe title="${name}" data-specimen-frame="${id}"></iframe><noscript><p>${t('specimen.no-script')}</p></noscript></div></div>
  ${caption && html`<p class="specimen-note" data-konzilo-type="small">${caption}</p>`}
</section>`;
  // The reader's own switches belong to the document, not to the design it shows: they stand on the sidebar's Surface, each
  // named, and the chosen one is plain text colour, never the design's button, so no sample looks like one of them.
  const toolbar = ({ width = true, pictures: showing = false } = {}) => html`<div class="page-toolbar" data-konzilo-surface="raised">${[
    width && ['window.label', 'data-frame-width', [['wide', 'window.wide'], ['768', 'window.tablet'], ['390', 'window.phone']]],
    showing && ['pictures.label', 'data-frame-pictures', [['on', 'pictures.on'], ['off', 'pictures.off']]],
    ['mode.label', 'data-frame-mode', [['light', 'mode.light'], ['dark', 'mode.dark']]],
  ].filter(Boolean).map(([label, hook, options]) => html`<div class="toolbar-setting"><span class="toolbar-label" data-konzilo-type="label" aria-hidden="true">${t(label)}</span><div class="segmented" role="group" aria-label="${t(label)}" ${raw(hook)}>${
    options.map(([value, key], index) => html`<button type="button" data-value="${value}" aria-pressed="${String(index === 0)}">${t(key)}</button>`)}</div></div>`)}</div>`;
  const prose = (words) => html`<p class="prose">${words}</p>`;
  const table = (heads, rows, attributes = '') => html`<div class="table-scroll"><table${raw(attributes)}>${heads.length > 0 && html`<thead><tr>${heads.map((head) => html`<th>${head}</th>`)}</tr></thead>`}<tbody>${rows.map(([first, ...rest]) => html`<tr><th>${first}</th>${rest.map((cell) => html`<td>${cell}</td>`)}</tr>`)}</tbody></table></div>`;
  const disclosure = (key, body) => html`<details><summary>${t(key)}</summary>${body}</details>`;

  /* ---- Typefaces. ---- */
  const main = r.typefaces.main;
  const families = [...new Set(Object.values(r.typefaces))];
  const { shipped, own } = facesIn(r.typefaces, project.typefaces);
  const faceName = (family) => {
    const first = family.split(',')[0].replaceAll('"', '').trim();
    return Object.hasOwn(FACES_OF_THE_SYSTEM, first) ? t(FACES_OF_THE_SYSTEM[first]) : first;
  };
  const rolesFor = (family) => Object.entries(r.typefaces).filter(([, value]) => value === family).map(([role]) => t(`role.${role}`)).join(', ');
  const stackOf = (style) => ({ body: main, lead: main, small: main, eyebrow: main, label: r.typefaces.label, mono: r.typefaces.monospace, display: r.typefaces.display, 'heading-1': r.typefaces['heading-1'] || r.typefaces.heading })[style] ?? r.typefaces.heading;
  const recipes = Object.entries(r.type).filter(([style]) => stackOf(style) === main).map(([, recipe]) => recipe);
  const weights = [...new Set(recipes.map(({ weight }) => weight))];
  const tuning = recipes.find(({ features }) => features)?.features;
  const alphabet = () => html`<div class="alphabet">${t('type.characters').split(/\s+/).map((line) => html`<p>${line}</p>`)}</div>`;
  const labelSample = html`<p class="face-sample" data-konzilo-type="label">${t('labels.sample')}</p>`;
  const { breakpoints } = r['type-scale'];
  const scale = (ratio) => t(Object.hasOwn(copy, `scale.${ratio}`) ? `scale.${ratio}` : 'scale.custom', { ratio: num(ratio, 3) });

  /* ---- Colours. ---- */
  // The grey plates, then each brand colour's tint, brand band and accent band, a row for each colour the design has.
  const kinds = [['page', 'raised', 'inverse'], ...['', '-secondary', '-tertiary'].map((rank) => ['tint', 'brand', 'accent'].map((kind) => `${kind}${rank}`))].map((row) => row.filter((kind) => r.surfaces[kind])).filter((row) => row.length);
  const ratios = (kind, mode) => {
    const { pairs } = r['contrast-check'].matrix[kind][mode];
    return t('contrast.summary', { text: num(pairs.text.ratio), muted: num(pairs['text-muted'].ratio), link: num(pairs.link.ratio) });
  };
  // Accent and focus go to the secondary where there is one, unless the design keeps them in the primary.
  const kept = inputs['accent-color'] === 'primary' && inputs['brand-colors'].secondary;
  const jobOf = (rank) => t(kept && rank !== 'tertiary' ? `colour.${rank}.job-accent-primary` : `colour.${rank}.job`);

  /* ---- Shadows. ---- */
  const shadows = Object.values(r.shadow).some((value) => value !== 'none');
  const footerStart = /<div class="kz-footer-band"[^>]*? data-konzilo-surface="([^"]+)"/.exec(specimens.footer)?.[1];
  // Where a site with this design casts each shadow: the header only where content lies under it, so only a sticky one,
  // and the page on its footer where the design gives it the shadow, or at the edge of the screen where the footer's first
  // colour is the page's last.
  const casts = {
    header: inputs.header.attachment === 'sticky',
    page: Boolean(footerStart) && (inputs.page.shadow || (inputs.footer.attachment === 'reveal' && !inputs.page['edge-line'] && footerStart === 'page')),
  };
  const aboutShadow = (name) => [t(`shadow.${name}.job`), shadows && (r.shadow[name] === 'none' || casts[name] === false) && t('shadow.none')].filter(Boolean).join(' ');

  const { layout } = r;
  const whole = (value) => num(value, 0);
  const wholePx = (value) => t('value.px', { value: whole(value) });
  const contents = {
    start: () => html`<div class="prose start-content">${paragraphs(project.introduction).map((paragraph) => html`<p>${paragraph}</p>`)}<p>${t('start.how')}</p>${button(t('nav.start'), '#colour-scale')}</div>`,
    'colour-scale': () => html`<div class="brand-swatches">${Object.entries(inputs['brand-colors']).map(([rank, hex]) => html`<div class="brand-column" style="background: ${hex}; color: ${ink(hex)}"><h2 data-konzilo-type="heading-3">${t(`colour.${rank}`)}</h2><p>${hex}</p><p>${jobOf(rank)}</p></div>`)}</div>
${Object.entries(r.ramps).map(([name, ramp]) => html`<section class="ramp-row"><h2 data-konzilo-type="heading-4">${t(`colour.${name}`)}</h2><div class="ramp-cells">${Object.entries(ramp).map(([step, hex]) => html`<div style="background: ${hex}; color: ${ink(hex)}"><strong>${step}</strong><span>${hex}</span></div>`)}</div></section>`)}
${prose(t('colour.legend'))}`,
    'colour-together': () => html`${toolbar({ width: false })}<div data-colour-examples data-konzilo-mode="light">${kinds.map((row) => html`<div class="surface-grid">${row.map((kind) => html`<figure><div class="surface-example" data-konzilo-surface="${kind}"><p data-konzilo-type="label">${t(`surface.${kind}`)}</p><h2 data-konzilo-type="heading-3">${t('surface.sample')}</h2><p>${t('surface.text')}</p><p><a href="#colour-together">${t('surface.link')}</a></p>${button(t('shape.button'), '#colour-together')}</div><figcaption data-konzilo-type="small" data-ratios="${JSON.stringify({ light: ratios(kind, 'light'), dark: ratios(kind, 'dark') })}">${ratios(kind, 'light')}</figcaption></figure>`)}</div>`)}</div>
<section class="prose reference"><h2 data-konzilo-type="heading-4">${t('contrast.help')}</h2><p>${t('contrast.explain')}</p></section>`,
    'main-typeface': () => html`<div class="face" style="font-family: ${main}"><p class="face-name">${faceName(main)}</p>${alphabet()}<div class="weights">${weights.map((weight) => html`<div><p class="weight-word" style="font-weight: ${weight}">${t(`weight.${Math.min(900, Math.max(100, Math.round(weight / 100) * 100))}`)}</p><p data-konzilo-type="label">${num(weight)}</p></div>`)}</div>${
      tuning && html`<section class="tuning">${prose(t('type.tuning'))}<div class="tuning-pair">${['before', 'after'].map((state) => html`<div><p data-konzilo-type="label">${t(`type.${state}`)}</p><p class="tuning-sample" style="font-feature-settings: ${state === 'before' ? 'normal' : tuning.value}">${t('type.tuning-sample')}</p></div>`)}</div></section>`}</div>`,
    'type-scale': () => html`${prose(t(breakpoints.min === breakpoints.max ? 'type.scale-explain-step' : 'type.scale-explain', { narrow: scale(inputs.type.ratio.min), wide: scale(inputs.type.ratio.max), from: num(breakpoints.min), to: num(breakpoints.max) }))}
<div class="scale-control"><label for="type-window">${t('type.slider')}</label><output id="type-window-value">${px(breakpoints.max)}</output><input id="type-window" type="range" min="320" max="1920" value="${breakpoints.max}"><span data-konzilo-type="small">${t('type.slider-min', { value: num(320) })}</span><span class="scale-end" data-konzilo-type="small">${t('type.slider-max', { value: num(1920) })}</span></div>
<div class="scale-lines">${TYPE_ORDER.map((style) => html`<div class="scale-line"><p data-konzilo-type="small">${t(`type.${style}`)} · <output data-type-size="${style}">${px(r.type[style].size.max)}</output></p><p data-konzilo-type="${style}" data-scale-style="${style}" style="font-size: ${rem(r.type[style].size.max)}">${t('type.sample')}</p></div>`)}</div>`,
    'other-typefaces': () => html`${families.length === 1 && html`<p>${t('type.other-none')}</p>`}${families.filter((family) => family !== main).map((family) => html`<section class="face face-other" style="font-family: ${family}"><h2 class="face-name" style="font-family: ${family}">${faceName(family)}</h2><p class="face-where" style="font-family: ${main}">${t('type.where', { roles: rolesFor(family) })}</p>${alphabet()}${family === r.typefaces.label && labelSample}${family === r.typefaces.monospace && html`<pre class="code-sample"><code>${t('type.code')}</code></pre>`}</section>`)}${r.typefaces.label === main && labelSample}`,
    'typography-use': () => specimen('article'),
    space: () => html`${prose(t(inputs['density-profile'] < 35 ? 'space.compact' : inputs['density-profile'] > 70 ? 'space.loose' : 'space.balanced'))}${specimen('space-section')}<div class="spacing-steps">${Object.entries(r.space.steps).map(([step, value]) => html`<div><span>${step}</span><i style="width: ${rem(value.max)}"></i><span>${range(value)}</span></div>`)}</div>`,
    corners: () => html`<p>${t(inputs['corner-profile'] === 0 ? 'corners.square' : inputs['corner-profile'] < 60 ? 'corners.discreet' : 'corners.round')}</p><p>${t(r.frame.width ? 'frame.on' : 'frame.off', { width: num(r.frame.width) })}</p>${specimen('controls')}`,
    shadow: () => html`${prose(t(shadows ? 'shadow.on' : 'shadow.off'))}<div class="shadow-scenes">${SHADOWS.map(([name]) => html`<figure><div class="shadow-ground"><div class="shadow-object" style="box-shadow: var(--kz-shadow-${name})"></div></div><figcaption><strong>${t(`shadow.${name}`)}</strong> <span>${aboutShadow(name)}</span></figcaption></figure>`)}</div>`,
    // The search box veils the page as a translucent menu does, whether or not the header is translucent.
    header: () => html`${prose(t('header.try'))}${prose(t(inputs.header.translucent ? 'header.veil' : 'header.veil-search'))}${specimen('header', { fixed: true })}`,
    footer: () => specimen('footer'),
    page: () => html`<figure class="page-sketch" data-page-sketch>${raw(pageSketch(r, { t, num: whole }))}<figcaption data-konzilo-type="small">${t('page.sketch-note', { wide: wholePx(layout.wide), margin: range(layout['side-margin']), narrow: wholePx(layout.narrow), gap: range(r.space.roles['column-gap']), min: wholePx(layout['aside-min']) })} ${t(inputs.page['band-line'] ? 'page.bands-parted' : 'page.bands-shared', { band: range(r.space.roles.band) })}</figcaption></figure>${specimen('preview', { fixed: true })}`,
    breadcrumbs: () => (specimens.breadcrumbs ? html`${prose(t('breadcrumbs.place'))}${specimen('breadcrumbs')}` : prose(t('breadcrumbs.off'))),
    details: () => detailsPage(),
    comments: () => html`<div class="prose"><label class="reader-name">${t('comment.reader')}<input id="reader-name" autocomplete="name"></label><div id="all-comments"></div>
<div class="comment-actions">${button(t('comment.mail'), 'mailto:', 'mail-comments')}<button id="save-comments" type="button">${t('comment.save')}</button><button id="copy-comments" type="button">${t('comment.copy')}</button><button id="clear-comments" type="button">${t('comment.clear')}</button></div>
<p id="comment-feedback" role="status"></p><p data-konzilo-type="small">${t('comment.email-help')}</p></div>`,
  };
  // What is the design's own on a page of components, in words before them.
  const settled = {
    opening: () => t(`opening.height.${inputs.hero.height}`),
    sections: () => [t(`sections.picture-side.${inputs.section['picture-side']}`), t(`sections.logos.${inputs.logos.colors}`)],
    // Told in words alone: a formula drawn would need the math font, about 460 KB in every presentation.
    text: () => t('text.formulas'),
  };
  for (const [id, specimensOf] of Object.entries(CATALOGUE)) contents[id] = () => html`${[settled[id]?.() ?? []].flat().map(prose)}${specimensOf.map((one) => specimen(one))}${id === 'media' && imageSizes(design, { t, num })}`;

  function detailsPage() {
    const licences = [...own.map(({ family, license }) => [family, fileHeld(license)]), ...shipped.map(({ family, licence }) => [family, fileOfDesign(`typefaces/${licence}`)])].map(([family, bytes]) => [family, bytes.toString('utf8')]);
    return html`${disclosure('details.contrast', Object.entries(r['contrast-check'].matrix).map(([kind, modes]) => html`<section><h2 data-konzilo-type="heading-3">${t(`surface.${kind}`)}</h2>${Object.entries(modes).map(([mode, { pairs }]) => html`<div><h3 data-konzilo-type="heading-4">${t(`details.${mode}`)}</h3>${
      table(['pair', 'ratio', 'target'].map((key) => t(`details.${key}`)), Object.entries(pairs).filter(([pair]) => shownRole(kind, pair)).map(([pair, value]) => [pair, `${num(value.ratio)}:1`, value.target ? `${num(value.target)}:1` : t('details.decorative')]))}</div>`)}</section>`))}
${disclosure('details.type', table([], TYPE_ORDER.map((style) => [t(`type.${style}`), range(r.type[style].size)])))}
${disclosure('details.space', table([], Object.entries(r.space.steps).map(([step, value]) => [step, range(value)])))}
${['radius', 'shadow', 'layout'].map((kind) => disclosure(`details.${kind}`, html`<dl>${Object.entries(r[kind]).map(([name, value]) => html`<div><dt>${name}</dt><dd>${typeof value === 'object' ? range(value) : typeof value === 'number' ? px(value) : value}</dd></div>`)}</dl>`))}
${disclosure('details.images', html`${prose(t('details.images.note'))}${table(['context', 'widths', 'sizes', 'ratio'].map((key) => t(`details.images.${key}`)), Object.entries(imageContexts(design)).map(([name, { widths, sizes, ratio }]) => [html`<code>${name}</code>`, widths.join(', '), html`<code data-sizes>${sizesParts(sizes).map((part, index, all) => html`<span>${part}${index < all.length - 1 && ', '}</span>`)}</code>`, ratio ?? t('details.images.whole')]), ' data-image-sizes')}`)}
${disclosure('details.fonts', html`${families.map((family) => html`<p>${faceName(family)}</p>`)}<p>${t('details.system-font')}</p>${licences.map(([name, text]) => html`<section><h2 data-konzilo-type="heading-4">${t('details.licence', { name })}</h2><pre>${text}</pre></section>`)}`)}
${keptNames(document.kept).length > 0 && disclosure('details.kept', html`${prose(t('details.kept.note'))}${table([], keptNames(document.kept).map((name) => [html`<code>${name}</code>`, html`<code>${String(keptAt(document.kept, name))}</code>`]))}`)}
${disclosure('details.record', html`<dl><dt>${t('details.konzilo')}</dt><dd>${design.konzilo}</dd><dt>${t('details.date')}</dt><dd>${day}</dd></dl>`)}`;
  }

  const sheet = ({ id, chapter }, index) => {
    const explanation = project.explanations?.[EXPLAINED[id]];
    const mark = project['logo-dark'] || project.logo;
    const before = PAGES[index - 1], after = PAGES[index + 1];
    const framed = Object.hasOwn(CATALOGUE, id) || ['typography-use', 'space', 'corners', 'header', 'footer', 'page', 'breadcrumbs'].includes(id);
    return html`<section class="document-page${id === 'start' && ' start-page'}" id="${id}" data-page="${id}" data-title="${t(`${id}.title`)}" data-konzilo-surface="${id === 'start' ? 'brand' : 'page'}">
<header class="page-heading prose"><p data-konzilo-type="label">${t(`chapter.${chapter}`)}</p>${id === 'start' && (mark ? html`<img class="cover-logo" src="${mark}" alt="${project.name}">` : html`<p data-konzilo-type="heading-2">${project.name}</p>`)}<h1 tabindex="-1" data-konzilo-type="heading-1">${t(id === 'start' ? 'document.title' : `${id}.title`)}</h1><p data-konzilo-type="lead">${t(`${id}.lead`)}</p>${id === 'start' && html`<p>${day} · ${t('version', { version: project.version })}</p>`}</header>
${explanation && html`<aside class="motivation prose" aria-label="${t('motivation.label')}"><p data-konzilo-type="label">${t('motivation.label')}</p>${paragraphs(explanation).map((paragraph) => html`<p>${paragraph}</p>`)}${project.contact?.name && html`<p data-konzilo-type="small">${project.contact.name}</p>`}</aside>`}
${framed && toolbar({ pictures: WITH_PICTURES.includes(id) })}
<div class="page-content">${contents[id]()}</div>
<nav class="page-turn" aria-label="${t('nav.label')}">${before ? html`<a class="previous" href="#${before.id}"><small>${t('nav.previous')}</small><span>← ${t(`${before.id}.title`)}</span></a>` : html`<span></span>`}${after && html`<a class="next" href="#${after.id}"><small>${t('nav.next')}</small><span>${t(`${after.id}.title`)} →</span></a>`}</nav>
</section>`;
  };
  // The document shows the brand as the design's header does. With no logo of its own, a design has its name.
  const brand = project.logo ? brandParts(inputs.header.identity, { src: project.logo }) : { logo: false, name: true };
  const config = {
    slug: slug(project.name), pages: PAGES, project: { name: project.name, version: project.version, contact: project.contact }, date: day, lang: copy.lang, title: t('document.title'), filename: t('document.filename'),
    type: r.type, typeScale: r['type-scale'], copy: Object.fromEntries(READER_KEYS.map((key) => [key, t(key)])),
  };
  const [documentCss, sketchCss, imagesCss, sampleCss] = await Promise.all([new URL('document.css', HERE), new URL('page-sketch.css', HERE), new URL('image-sizes.css', HERE), new URL('../src/samples/catalogue.css', HERE)].map((url) => readFile(url, 'utf8')));
  return `<!doctype html>\n${html`<html lang="${copy.lang}" data-konzilo-mode="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; frame-src 'self' about: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>${t('document.title')} · ${project.name}</title>
<style id="design">${raw(css)}</style>
<style>${raw(withoutComments(`${documentCss}\n${sketchCss}\n${imagesCss}`))}</style>
</head>
<body data-konzilo-surface="page">
<header class="mobile-bar"><span>${t('document.title')}</span><button id="menu-toggle" type="button" aria-expanded="false" aria-controls="sidebar">${t('nav.menu')}</button></header>
<aside id="sidebar" data-konzilo-surface="raised"><div class="sidebar-identity">${brand.logo && html`<img src="${project.logo}" alt="${brand.name ? '' : project.name}">`}${brand.name && html`<p data-konzilo-type="heading-4">${project.name}</p>`}<p data-konzilo-type="small">${t('document.title')}</p></div>
<nav aria-label="${t('nav.label')}">${CHAPTERS.map(([chapter, ids]) => html`<div class="nav-chapter" data-nav-chapter="${chapter}"><a class="nav-chapter-link${chapter === 'comments' && ' nav-comments'}" href="#${ids[0]}"${ids.length === 1 && html` data-nav-page="${ids[0]}"`} data-konzilo-type="label">${t(`chapter.${chapter}`)}${chapter === 'comments' && html`<span data-total-count>0</span>`}</a>${ids.length > 1 && html`<div class="nav-pages">${ids.map((id) => html`<a href="#${id}" data-nav-page="${id}">${t(`${id}.title`)}</a>`)}</div>`}</div>`)}</nav></aside>
<main id="main">${PAGES.map(sheet)}</main>
<button id="comment-toggle" class="comment-toggle" type="button" data-konzilo-surface="raised" aria-expanded="false" aria-controls="comment-panel"><svg aria-hidden="true" viewBox="0 0 24 24" width="1.125rem" height="1.125rem" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span class="comment-toggle-label">${t('comment')}</span><span class="comment-toggle-count" data-page-count hidden>0</span></button>
<aside id="comment-panel" class="comment-panel" data-konzilo-surface="raised" aria-label="${t('comments')}" hidden><header><h2 data-konzilo-type="heading-3">${t('comments')}</h2><button id="comment-close" type="button">${t('comment.close')}</button></header><p id="comment-context" data-konzilo-type="small"></p><p id="storage-status" data-konzilo-type="small" role="status"></p><div id="page-comments"></div><label for="comment-text">${t('comment.placeholder')}</label><textarea id="comment-text" rows="5"></textarea><button id="comment-add" type="button">${t('comment.add')}</button><p data-konzilo-type="small">${t('comment.draft')}</p></aside>
<script id="document-data" type="application/json">${raw(safeJson(config))}</script>
<script id="specimen-data" type="application/json">${raw(safeJson({ specimens, pictures, css: withoutComments(sampleCss), scripts: await frameScripts() }))}</script>
<script>${raw(safeScript(await inlineScript(new URL('reader.js', HERE))))}</script>
</body>
</html>`}\n`;
}
