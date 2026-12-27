// The two ends of the preview: real pages at their real width, scaled only when they do not fit.
import { previewScale, sizeAt, followShare } from './logic.js';
import { CATALOGUE } from '/src/samples/groups.js';

// Which part of the sample page each page of the document decides.
const FOLLOW = {
  start: 0,
  // The Start page while the client's own menu or footer is being written.
  'start-menu': 0,
  'start-footer': 'end',
  // The bands in the further colours, or, in a design of one colour, the first in its tint.
  'colour-scale': '#surfaces, #services',
  'main-typeface': 0,
  'type-scale': 0,
  space: '#services',
  corners: '#services',
  shadow: '#services',
  header: 0,
  footer: 'end',
  // The first pair of bands on one background, which the Page page's line between bands parts.
  page: '#bands',
  breadcrumbs: 0,
};
// Each component page has a preview of its own, with its own components and nothing else; the others show the sample page.
const drawnPage = (page) => (Object.hasOwn(CATALOGUE, page) ? page : 'preview');
// The Header page shows the large menu and the search box open too, each in a frame of its own at each end, and the
// Start page, where the client's own menu is written, the large menu.
const PANELS = ['menu', 'search'];
const PANELS_SHOWN = { header: PANELS, start: ['menu'], 'start-menu': ['menu'], 'start-footer': ['menu'] };
const SECTIONS = '.kz-hero, .kz-band, .kz-footer, [data-specimen]';
const endOf = (name, frame) => {
  const view = document.getElementById(`view-${name}`);
  return {
    frame,
    view,
    end: document.querySelector(`[data-end="${name}"]`),
    panels: Object.fromEntries(PANELS.map((panel) => [panel, view.querySelector(`[data-panel-frame="${panel}"]`)])),
  };
};
const frames = {
  narrow: endOf('narrow', document.getElementById('preview-narrow')),
  wide: endOf('wide', document.getElementById('preview')),
};
const pane = document.getElementById('preview-pane');
const fitButton = document.getElementById('fit');
let design = null;
let measured = null;
let quietUntil = 0;
let ignore = null;
let ignoreUntil = 0;

const shown = (name) => {
  const view = pane.dataset.view;
  return view === 'both' || (name === 'narrow' ? view === 'phone' : view === 'desktop');
};
function marks(end) {
  const doc = end.frame.contentDocument;
  if (!doc) return [];
  const headerHeight = doc.querySelector('.kz-header')?.getBoundingClientRect().height || 0;
  const scroll = end.frame.contentWindow.scrollY;
  return [...doc.querySelectorAll(SECTIONS)]
    .filter((section) => !section.parentElement.closest(SECTIONS))
    .map((section) => {
      const box = section.getBoundingClientRect();
      // A footer at the edge of the screen sticks under the page, so where it shows is not where it scrolls to.
      return { top: box.top + scroll - headerHeight, height: box.height, footer: section.matches('.kz-footer'), fixed: section.matches('.kz-footer') && getComputedStyle(section).position === 'sticky' };
    });
}
function syncFrom(source, target) {
  const now = performance.now();
  if (now < quietUntil || !shown(target === frames.wide ? 'wide' : 'narrow')) return;
  if (ignore === source && now < ignoreUntil) return;
  // The end of one is the end of the other, so a footer that shows at one end shows at both.
  const here = source.frame.contentWindow;
  if (here.scrollY > 0 && here.scrollY + here.innerHeight >= source.frame.contentDocument.documentElement.scrollHeight - 1) {
    ignore = target;
    ignoreUntil = now + 80;
    target.frame.contentWindow.scrollTo({ top: target.frame.contentDocument.documentElement.scrollHeight, behavior: 'instant' });
    return;
  }
  let from = marks(source);
  let to = marks(target);
  // A footer revealed under the page has no place of its own to scroll to, so neither end counts its footer.
  if ([...from, ...to].some((mark) => mark.fixed)) {
    from = from.filter((mark) => !mark.footer);
    to = to.filter((mark) => !mark.footer);
  }
  if (!from.length || from.length !== to.length) return;
  const scroll = source.frame.contentWindow.scrollY;
  let index = 0;
  from.forEach((mark, i) => { if (mark.top <= scroll + 1) index = i; });
  const share = from[index].height ? Math.min(1, Math.max(0, (scroll - from[index].top) / from[index].height)) : 0;
  ignore = target;
  ignoreUntil = now + 80;
  target.frame.contentWindow.scrollTo({ top: Math.max(0, to[index].top + share * to[index].height), behavior: 'instant' });
}
function scrollEnd(end, selector, smooth) {
  const doc = end.frame.contentDocument;
  if (!doc?.body) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const behavior = smooth && !still ? 'smooth' : 'instant';
  if (selector === 'end') {
    end.frame.contentWindow.scrollTo({ top: doc.documentElement.scrollHeight, behavior });
    return;
  }
  const section = selector ? doc.querySelector(selector) : null;
  const headerHeight = doc.querySelector('.kz-header')?.getBoundingClientRect().height || 0;
  const top = section ? section.getBoundingClientRect().top + end.frame.contentWindow.scrollY - headerHeight : 0;
  end.frame.contentWindow.scrollTo({ top: Math.max(0, top), behavior });
}
// The panels' frames hold a page only where they are shown, so the other pages pay nothing for them.
function showPanels(shown) {
  for (const end of Object.values(frames)) {
    if (shown.length) end.view.dataset.panels = shown.join(' ');
    else delete end.view.dataset.panels;
    for (const [panel, frame] of Object.entries(end.panels)) {
      const on = shown.includes(panel);
      const source = on ? `/tool/frame.html?panel=${panel}` : '';
      if (frame.dataset.source === source || (!on && !frame.dataset.source)) continue;
      if (on) frame.dataset.source = source;
      else delete frame.dataset.source;
      frame.src = on ? source : 'about:blank';
    }
  }
  if (measured) measure(measured);
}
export function followPage(page, smooth) {
  quietUntil = performance.now() + 750;
  const selector = FOLLOW[page] ?? 0;
  const wanted = drawnPage(page);
  const turned = frames.wide.page !== wanted;
  for (const end of Object.values(frames)) {
    if (turned) {
      // The other page comes first, and the scroll follows when it shows.
      end.page = wanted;
      end.afterTurn = selector;
    } else scrollEnd(end, selector, smooth);
  }
  showPanels(PANELS_SHOWN[page] ?? []);
  if (!turned) return;
  showDrawn();
  draw();
}
export function measure(ui) {
  measured = ui;
  const { view } = frames.wide;
  const available = view.clientWidth;
  if (!available) return;
  const scale = previewScale(available, ui.width, ui.fit);
  for (const host of view.querySelectorAll('.frame-host')) {
    const frame = host.querySelector('iframe');
    frame.style.width = `${ui.width}px`;
    frame.style.height = `${host.clientHeight / scale}px`;
    frame.style.transform = scale === 1 ? '' : `scale(${scale})`;
    host.style.width = ui.fit ? '100%' : `${ui.width}px`;
  }
  view.toggleAttribute('data-real-size', !ui.fit);
  frames.wide.end.parentElement.style.setProperty('--desktop-width', `${ui.width}px`);
  fitButton.textContent = `${Math.round(scale * 100)} %`;
  const help = document.getElementById(fitButton.dataset.gTooltip);
  if (help) help.textContent = ui.fit ? 'Scaled so the whole page fits. Click for real size, then scroll sideways to see the rest.' : 'Real size. Click to scale the page so all of it fits.';
}
// What the server has drawn: the design's stylesheet and each page's HTML, with what tells it that they are here. It
// draws one design at a time, so a drag that steps faster than it draws leaves out the steps between.
const drawn = { css: '', window: '', html: {}, has: { html: {} }, logos: {} };
let drawing = false;
let stale = false;
async function draw() {
  if (!design) return;
  stale = true;
  if (drawing) return;
  drawing = true;
  try {
    while (stale) {
      stale = false;
      const { asked, logos } = design;
      const pages = [...new Set([frames.wide.page, ...(frames.wide.view.dataset.panels ? ['preview'] : [])])];
      const answer = await fetch('/api/draw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...asked, pages, has: drawn.has }),
      }).then((response) => response.json());
      // A design that Konzilo would not take in, or a tool that does not answer: the preview keeps the last good design.
      // Why is said by the save, which asks the same.
      if (!answer.has) continue;
      if (answer.css) [drawn.css, drawn.window] = [answer.css, answer.window ?? answer.css];
      Object.assign(drawn.html, answer.html);
      drawn.has = { css: answer.has.css, html: { ...drawn.has.html, ...answer.has.html } };
      drawn.logos = logos;
      showDrawn();
    }
  } catch {
    // The tool has stopped, which the window's line says. What is shown stays, and the next change asks again.
  } finally {
    drawing = false;
  }
}
function showIn(frame, page) {
  if (!design || !drawn.css || !Object.hasOwn(drawn.html, page)) return false;
  const show = frame.contentWindow?.showDesign;
  if (!show) return false;
  show({ page, css: drawn.css, html: drawn.html[page], logos: drawn.logos, mode: design.ui.mode, pictures: design.ui.pictures });
  return true;
}
const ownStylesheet = document.getElementById('design');
function showDrawn() {
  // The tool wears the design it edits, as its settings give it.
  if (ownStylesheet.textContent !== drawn.window) ownStylesheet.textContent = drawn.window;
  // The frames hold the section in view themselves, and that must not move the other end.
  quietUntil = Math.max(quietUntil, performance.now() + 200);
  for (const end of Object.values(frames)) {
    if (showIn(end.frame, end.page) && end.afterTurn !== undefined) {
      scrollEnd(end, end.afterTurn, false);
      delete end.afterTurn;
    }
    for (const frame of Object.values(end.panels)) if (frame.dataset.source) showIn(frame, 'preview');
  }
}
// What is reckoned here and needs no drawing: the bars above the two ends.
function writeEnds() {
  const { resolved, ui } = design;
  const widths = { narrow: 390, wide: ui.width };
  for (const [name, end] of Object.entries(frames)) {
    const read = (key) => Math.round(sizeAt(resolved['type-scale'], resolved.type[key].step, widths[name]));
    end.end.querySelector('[data-end-sizes]').value = `Display ${read('display')} · Body ${read('body')}`;
    const share = ui.touched ? followShare(ui.touched, widths[name], resolved['type-scale']) : null;
    end.end.querySelector('.end-follows').textContent = share === null ? '' : `Follows ${share} %`;
    end.end.querySelector('.end-dot').dataset.on = String(share !== null && share >= 50);
  }
}
/**
 * Shows a design.
 * @param {{ inputs: object, project: object, kept?: object, resolved: object }} document With `resolved`, all that its
 *   choices give.
 */
export function paint({ inputs, project, kept, resolved }, ui) {
  // As it is now, since the drawing may wait for the one before it. The logos stay here, and are put in what comes back.
  const { logo, 'logo-dark': dark, icon, ...rest } = project;
  design = {
    resolved, ui,
    asked: structuredClone({ inputs, project: rest, kept, logos: [...(logo ? ['logo'] : []), ...(dark ? ['logo-dark'] : [])] }),
    logos: { ...(logo && { 'design-logo:light': logo }), ...(dark && { 'design-logo:dark': dark }) },
  };
  writeEnds();
  // What only changes how the pages are looked at shows at once.
  showDrawn();
  draw();
}
// A frame that opens a panel takes the focus with it, though the panels' frames are inert: Chromium and WebKit move it
// into the frame all the same, and Firefox drops it, a moment later. What had it in the tool takes it back.
// WebKit focuses no button on a click, so the control last pressed counts as well as the one last focused.
let lastFocus = null;
document.addEventListener('focusin', (event) => {
  if (!event.target.matches('iframe')) lastFocus = event.target;
});
document.addEventListener('pointerdown', (event) => {
  const control = event.target.closest?.('button, input, select, textarea');
  if (control) lastFocus = control;
}, true);
const reclaim = () => {
  const here = document.activeElement;
  if (here && here !== document.body && !here.matches('iframe')) return;
  if (lastFocus?.isConnected) {
    lastFocus.focus({ preventScroll: true });
    // The focus given back is no visit, so the control's tooltip stays hidden.
    lastFocus.dispatchEvent(new Event('pointerout', { bubbles: true }));
  }
  if (document.activeElement?.matches('iframe')) document.activeElement.blur();
};
window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || event.data?.type !== 'konzilo-panel-shown') return;
  reclaim();
  for (const delay of [50, 250]) setTimeout(reclaim, delay);
});
/** `onReady(frame)` is called when a frame has loaded. */
export function setupPreview(onReady) {
  for (const [name, end] of Object.entries(frames)) {
    const other = name === 'narrow' ? frames.wide : frames.narrow;
    const load = () => {
      end.frame.contentWindow.addEventListener('scroll', () => syncFrom(end, other), { passive: true });
      showDrawn();
      onReady(end.frame);
    };
    end.frame.addEventListener('load', load, { once: true });
    // The frame may have finished loading before this module got here.
    if (end.frame.contentWindow.showDesign && end.frame.contentDocument.readyState === 'complete') end.frame.dispatchEvent(new Event('load'));
    for (const frame of Object.values(end.panels)) {
      frame.addEventListener('load', () => {
        if (!frame.dataset.source) return;
        showDrawn();
        draw();
        onReady(frame);
      });
    }
  }
}
