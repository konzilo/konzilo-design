// A page of the preview, in a frame of its own: the tool gives it the design's stylesheet and the page's HTML, which the
// core has drawn, at every step of a control, and only what differs is touched. A picture set again is decoded again and
// blinks, and a header built anew jumps.
import { lightboxIn } from '/konzilo/lightbox.js';

const root = document.documentElement;
const stylesheet = document.getElementById('design');
// The panel of the header this frame holds open, `menu` or `search`, where it is one of the Header page's.
const held = new URLSearchParams(location.search).get('panel');
const SECTIONS = '.kz-hero, .kz-band, .kz-footer';
// What the page's own scripts and the browser write on its elements, which the HTML drawn says nothing of.
const WRITTEN = new Set(['open', 'data-konzilo-header-step', 'data-konzilo-fit']);

// The same element, for all that a visitor can tell: another picture is another element, since one that is given a new
// address keeps showing the old.
const alike = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== Node.ELEMENT_NODE
  || (a.localName === b.localName && a.id === b.id && a.classList[0] === b.classList[0] && (a.localName !== 'img' || a.getAttribute('src') === b.getAttribute('src'))));
function follow(old, next) {
  if (old.isEqualNode(next)) return;
  if (old.nodeType !== Node.ELEMENT_NODE) {
    old.nodeValue = next.nodeValue;
    return;
  }
  for (const { name } of [...old.attributes]) if (!next.hasAttribute(name) && !WRITTEN.has(name)) old.removeAttribute(name);
  for (const { name, value } of next.attributes) if (!WRITTEN.has(name) && old.getAttribute(name) !== value) old.setAttribute(name, value);
  followChildren(old, next);
}
function followChildren(old, next) {
  let here = old.firstChild;
  for (const wanted of [...next.childNodes]) {
    let match = here;
    while (match && !alike(match, wanted)) match = match.nextSibling;
    if (!match) {
      old.insertBefore(wanted, here);
      continue;
    }
    while (here !== match) {
      const gone = here;
      here = here.nextSibling;
      gone.remove();
    }
    follow(match, wanted);
    here = match.nextSibling;
  }
  while (here) {
    const gone = here;
    here = here.nextSibling;
    gone.remove();
  }
}
// A script that comes with a page's HTML does not run, so each is made again, once: the frame's scripts follow the page
// by themselves from then on.
const ran = new Set();
function run() {
  for (const script of document.body.querySelectorAll('script')) {
    const what = script.src || script.textContent;
    if (ran.has(what)) continue;
    ran.add(what);
    const live = document.createElement('script');
    for (const { name, value } of script.attributes) live.setAttribute(name, value);
    live.textContent = script.textContent;
    script.replaceWith(live);
  }
  // It sees what comes and goes in a header, not an attribute that changes.
  window.konziloHeaderFit?.all();
}

// The script that opens a picture large reads a page once, as it is loaded. This frame turns from page to page, so it is
// run in each, and what it listened for in the page before is let go.
let turnedFrom;
function openPictures() {
  turnedFrom?.abort();
  turnedFrom = new AbortController();
  const { signal } = turnedFrom;
  lightboxIn({
    addEventListener: (type, listener) => document.addEventListener(type, listener, { signal }),
    getElementById: (id) => document.getElementById(id),
    querySelectorAll: (selector) => document.querySelectorAll(selector),
    get activeElement() { return document.activeElement; },
  });
}

const panel = () => document.getElementById(`konzilo-header-${held}`);
function hold() {
  const wanted = panel();
  if (!wanted) return;
  // Esc and a click beside it do not close it here, and what else would is undone at once.
  wanted.setAttribute('closedby', 'none');
  if (wanted.open) return;
  // Opening it would focus its first link or field, or else the dialog itself, which takes the focus from the tool, keys
  // being typed there included. Inert for that moment, neither it nor anything in it can take the focus.
  wanted.inert = true;
  wanted.showModal();
  wanted.inert = false;
  document.activeElement?.blur();
  parent.postMessage({ type: 'konzilo-panel-shown' }, location.origin);
}
if (held) {
  document.addEventListener('cancel', (event) => { if (event.target === panel()) event.preventDefault(); }, true);
  document.addEventListener('close', (event) => { if (event.target === panel()) hold(); }, true);
}
// A link leads nowhere but to a fragment, and a form is not sent: either would take the preview away from its page.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href]');
  if (link && !link.getAttribute('href').startsWith('#')) event.preventDefault();
});
document.addEventListener('submit', (event) => event.preventDefault());

let shown = {};
let tuning;
/**
 * Shows a page of the design as it is now.
 * @param {{ page: string, css: string, html: string, logos: Record<string, string>, mode: string, pictures: string }} wanted
 *   `logos`, by the address the HTML has in the place of each.
 */
window.showDesign = (wanted) => {
  const { page, css, html, logos, mode, pictures } = wanted;
  // Transitions would make every step of a drag lag behind the control.
  root.toggleAttribute('data-tuning', true);
  clearTimeout(tuning);
  tuning = setTimeout(() => root.removeAttribute('data-tuning'), 250);
  const turned = page !== shown.page;
  // The section in view stays where it is, whatever happens to the height above it, and the end of the page the end.
  const top = document.querySelector('.kz-header')?.getBoundingClientRect().bottom ?? 0;
  const atEnd = !turned && scrollY > 0 && scrollY + innerHeight >= root.scrollHeight - 2;
  const anchor = !turned && scrollY > 0 ? [...document.querySelectorAll(SECTIONS)].find((section) => section.getBoundingClientRect().bottom > top) : null;
  const before = anchor?.getBoundingClientRect().top;
  if (css !== shown.css) stylesheet.textContent = css;
  root.dataset.konziloMode = mode;
  root.dataset.pictures = pictures;
  const logosAre = JSON.stringify(logos);
  if (turned || html !== shown.html || logosAre !== shown.logos) {
    const drawn = document.createElement('template');
    drawn.innerHTML = html;
    for (const image of drawn.content.querySelectorAll('img')) {
      const logo = logos[image.getAttribute('src')];
      if (logo) image.setAttribute('src', logo);
    }
    // In this document, for an image moved between documents is loaded again.
    const next = document.importNode(drawn.content, true);
    if (turned) document.body.replaceChildren(next);
    else followChildren(document.body, next);
    run();
    if (turned) openPictures();
    if (held) hold();
  }
  if (turned) scrollTo({ top: 0, behavior: 'instant' });
  else if (atEnd) scrollTo({ top: root.scrollHeight, behavior: 'instant' });
  else if (anchor?.isConnected) scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' });
  shown = { page, css, html, logos: logosAre };
};
