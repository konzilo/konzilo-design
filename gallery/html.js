// The gallery: every component of Konzilo's on one page that holds all it shows, in Konzilo's default design.
import { readFile } from 'node:fs/promises';
import { newDocument } from '../tool/design.js';
import { ADDRESS, embedded, withoutComments, withoutScripts } from '../presentation/embed.js';
import { html, raw } from '../presentation/markup.js';
import { CATALOGUE, specimensOf } from '../src/samples/catalogue.js';
import { LIGHTBOX } from '../tool/drawing.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

/** @returns {Promise<string>} */
export async function galleryHtml() {
  const copy = JSON.parse(await read('../presentation/copy.json'));
  const t = (key) => copy[key];
  const { shown, css, pictureAt } = await embedded(newDocument());
  const pages = await Promise.all(Object.keys(CATALOGUE).map(async (page) => {
    const drawn = withoutScripts(await specimensOf(shown, page, t));
    const pictures = {};
    for (const [, address] of drawn.matchAll(ADDRESS)) pictures[address] ??= await pictureAt(address);
    return [page, drawn.replace(ADDRESS, (all, address) => all.replace(address, () => pictures[address]))];
  }));
  return `<!doctype html>\n${html`<html lang="${copy.lang}" data-konzilo-mode="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Konzilo’s components</title>
<style>${raw(css)}</style>
<style>${raw(withoutComments(`${await read('../src/samples/catalogue.css')}\n${await read('gallery.css')}`))}</style>
</head>
<body data-konzilo-surface="page">
<header class="gallery-bar" data-konzilo-surface="raised"><nav aria-label="Components">${pages.map(([page]) => html`<a href="#${page}">${t(`${page}.title`)}</a>`)}</nav><button type="button" data-mode aria-pressed="false">${t('mode.dark')}</button></header>
<main>${pages.map(([page, drawn]) => html`<section class="catalogue" id="${page}"><h1 class="catalogue-name" data-konzilo-type="heading-1">${t(`${page}.title`)}</h1>${raw(drawn)}</section>`)}</main>
<script>document.querySelector('[data-mode]').addEventListener('click', ({ currentTarget }) => {
  const dark = currentTarget.getAttribute('aria-pressed') !== 'true';
  currentTarget.setAttribute('aria-pressed', String(dark));
  document.documentElement.dataset.konziloMode = dark ? 'dark' : 'light';
});
// The samples lead nowhere.
document.querySelector('main').addEventListener('click', (event) => { if (event.target.closest('a')) event.preventDefault(); });
document.addEventListener('submit', (event) => event.preventDefault());
${raw(LIGHTBOX)}</script>
</body>
</html>`}\n`;
}
