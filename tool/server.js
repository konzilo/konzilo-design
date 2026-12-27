// The tool's server: one design, the pages that show it, and its file, for the windows of one user on this computer.
import http from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve as pathResolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { userInfo } from 'node:os';
import { fileURLToPath } from 'node:url';
import { backUp } from '../src/cli/backup.js';
import { exportZip, fileOfDesign, savedDesign } from '../src/design-file/index.js';
import { IN_WINDOW, toldOf } from '../src/design-file/notes.js';
import { fontFacts } from '../src/fonts/font-file.js';
import { keep, typefaceFrom } from '../src/fonts/own.js';
import { PICTURE_SLOTS } from '../src/samples/pictures.js';
import { OWN_PICTURES_PATH, ownPictureUrls, readOwnPicture, removeOwnPicture, saveOwnPicture } from '../presentation/own-pictures.js';
import { copyFor } from '../presentation/copy-override.js';
import { openBrowser } from './browser.js';
import { exportName, newDocument, openFile, placeFor, revisionOf, revisionOnDisk, saveFile, suggestedName } from './design.js';
import { writeDesignMd } from './design-md.js';
import { createDrawing, DESIGN_FILES, LIGHTBOX, STYLES } from './drawing.js';
import { withStates } from '../src/samples/catalogue.js';
import { acceptLive, refuse } from './live.js';
import { documentIn, withKeptImages } from './logic.js';
import { createPresentation } from './presentation.js';
import { watchFiles } from './watch.js';

const repo = fileURLToPath(new URL('../', import.meta.url));
const UNSAVED = 'Save the design first.';
const stylesheet = withStates(STYLES);
const userName = () => {
  try {
    return userInfo().username;
  } catch {
    return String(process.getuid?.() ?? '');
  }
};
// Which of the files in the package a window may ask for, and which of the core's scripts a page runs.
const OWN_FILES = /^\/(?:tool\/(?:index\.html|frame\.html|style\.css|(?:app|logic|history|pages|preview|frame)\.js)|src\/generator\/[a-z-]+\.js|src\/fonts\/catalog\.js|src\/samples\/(?:words|groups|pictures|links)\.js|src\/samples\/catalogue\.css|presentation\/page-sketch\.(?:js|css)|schema\/choices\.schema\.json|tool\/tooltips\.js)$/;
// What a picture that a design brings may do where it is opened by itself: be seen, and run nothing.
const SEEN_ONLY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
const CORE_SCRIPTS = /^\/konzilo\/(footer-fit|scroll-timeline-polyfill|scroll-state-polyfill)\.js$/;
const SAMPLE_PICTURE = /^\/pictures\/([a-z0-9-]+\.webp)$/;
const MAX_DESIGN = 15 * 1024 * 1024;
const MAX_PICTURE = 15 * 1024 * 1024;
const MAX_FONT = 20 * 1024 * 1024;

async function bodyOf(req, most, words) {
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > most) throw new Error(words);
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

/**
 * Serves one design: a design's file, a zip that was exported, or, with neither, Konzilo's default design, which has no
 * file until its first save. A file that does not exist is made, from the default design. Called by itself it runs until
 * `close()`; `tool/serve.js`, which `design-tool` starts, also gives it `idle`, the milliseconds without a window before
 * `onIdle` is called, and `stopKey`, which lets `POST /api/stop` stop it from the command line. `backedUp` says that this
 * run's backup is already made, by the server this one replaces, `code` is what that command took the code's state to be,
 * and `folder` is where that command was given, which the first save offers.
 */
export async function startTool({ designFile, port = 4174, open = true, idle, onIdle, stopKey, onStop, onPlaced, backedUp: inherited = false, code = '', folder = process.cwd() }) {
  const given = designFile === undefined ? null : pathResolve(designFile);
  const there = given !== null && (await access(given).then(() => true, () => false));
  // Before the design is read, so that a change made while it is read is one that the tool does not know.
  const found = there ? await revisionOnDisk(given) : null;
  const opened = there ? await openFile(given) : newDocument();
  // A zip is only ever read, so what is made of it is a design without a file of its own yet.
  let path = given !== null && extname(given).toLowerCase() === '.zip' ? null : given;
  if (path === null && given !== null && !there) throw new Error(`No such file: ${given}`);
  const created = path !== null && !there;
  let model = documentIn(opened);
  let placed = opened.placed ?? {};
  // What whoever opened the design should know, told once: the images missing beside it, and a format it leaves.
  let news = { notes: toldOf(opened.notes ?? [], IN_WINDOW), brought: opened.brought };
  // What the windows hold is known by the design's file and the files it leads to, which are followed from the first save
  // on. A design with no file yet has its document in their place.
  let watching = null;
  const revisionNow = async () => {
    if (path === null) return revisionOf(JSON.stringify(model));
    const { revision, files } = await revisionOnDisk(path);
    watching?.look(path, files);
    return revision;
  };
  // The files that `model` holds. When one has changed outside the tool, the state is read anew from them.
  let known = path === null ? await revisionNow() : found?.revision ?? 'none';
  // One backup a run: what the file held when this run first changed it. A file this run made has nothing to keep.
  let backedUp = path === null || created || inherited;
  // A copy file to fix says so at once.
  const copy = await copyFor(path);
  const drawing = createDrawing({ copy });
  // Drawn once, in the default design's settings: they look as the design does by its stylesheet.
  const controls = await drawing.controls(newDocument());
  let pictures = path === null ? {} : await ownPictureUrls(path);
  const token = randomBytes(24).toString('hex');
  const started = new Date().toISOString();
  let lastPresentation;
  let busy = false;
  // Writes take their turn in the order they came, and the state waits for them: a window reloaded
  // just after a change has to find that change, and the save it sent going away must not lose to an earlier one.
  let writes = Promise.resolve();
  const inTurn = (write) => {
    const turn = writes.then(write);
    writes = turn.catch(() => {});
    return turn;
  };
  // The last file this server wrote, and which window it was for: that window may send its next save before
  // the answer to the last has reached it, and that one builds on its own change.
  let written = { revision: null, window: null };
  const take = async (document, beforeWrite) => {
    const saved = path === null ? null : await saveFile(path, document, { placed, beforeWrite });
    if (saved === null) savedDesign(document);
    model = documentIn(document);
    news = { notes: [] };
    ({ placed } = saved ?? { placed });
    const now = await revisionNow();
    known = saved?.revision ?? now;
    return known;
  };
  const keepBackup = async () => {
    if (!backedUp) await backUp(path);
    backedUp = true;
  };
  // The windows open now, by their live lines; with none for `idle`, the server is not needed.
  const windows = new Set();
  const broadcast = (message) => {
    for (const window of windows) window.send(message);
  };
  let stopping = false;
  let idleTimer = null;
  const waitForWindows = () => {
    clearTimeout(idleTimer);
    if (idle !== undefined && !windows.size && !stopping) idleTimer = setTimeout(() => onIdle?.(), idle);
  };
  // What a request that changes something is doing, so stopping can let it finish.
  const tasks = new Set();
  const drain = async () => {
    stopping = true;
    clearTimeout(idleTimer);
    while (tasks.size) await Promise.allSettled([...tasks]);
    await writes;
  };
  // A request to change what is on disk, from a window of this session's.
  const allowed = (req) => req.headers['x-konzilo-token'] === token;
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
  };
  const handle = async (req, res) => {
    const json = (status, value) => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(value));
    };
    try {
      const host = `127.0.0.1:${server.address().port}`;
      if (req.headers.host !== host) {
        json(403, { error: 'Use the loopback address printed by the tool.' });
        return;
      }
      if (req.headers.origin && req.headers.origin !== `http://${host}`) {
        json(403, { error: 'Cross-origin request refused.' });
        return;
      }
      const url = new URL(req.url, `http://${host}`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'GET' && url.pathname === '/api/hello') {
        // How `design-tool` finds the tool that has a file open. It holds nothing a window needs to save.
        json(200, { app: 'konzilo-design-tool', path, pid: process.pid, user: userName(), code, started, windows: windows.size });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/stop') {
        if (!stopKey || req.headers['x-konzilo-stop'] !== stopKey) {
          json(403, { error: 'Only the design-tool command stops the tool.' });
          return;
        }
        await drain();
        broadcast({ type: url.searchParams.get('restart') === '1' ? 'restarting' : 'stopped' });
        // The answer first, so the command learns about the backup before the server goes.
        res.once('finish', () => onStop?.());
        json(200, { backedUp });
        return;
      }
      if (req.method !== 'GET' && stopping) {
        json(503, { error: 'The tool is stopping.' });
        return;
      }
      const file = (status, type, bytes, headers = {}) => {
        res.writeHead(status, { 'Content-Type': type, ...headers });
        res.end(bytes);
      };
      if (req.method === 'GET' && url.pathname === '/api/state') {
        await writes;
        const revision = await revisionNow();
        if (revision !== known) {
          const read = await openFile(path);
          model = documentIn(read);
          placed = read.placed;
          news = { notes: toldOf(read.notes, IN_WINDOW), brought: read.brought };
          known = revision;
        }
        json(200, { ...model, ...news, token, copy, controls, path, revision, pictures, suggested: { folder, name: suggestedName(model.project) } });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/draw') {
        const asked = JSON.parse((await bodyOf(req, MAX_DESIGN, 'The design is larger than 15 MB.')).toString('utf8'));
        json(200, await drawing.draw({ ...asked, own: pictures }));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/konzilo.css') {
        file(200, mime['.css'], stylesheet);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/konzilo/lightbox.js') {
        // Run in a page of the frame's, which is another page each time the frame turns to one.
        file(200, mime['.js'], `export const lightboxIn = (document) => ${LIGHTBOX}`);
        return;
      }
      const script = req.method === 'GET' && CORE_SCRIPTS.exec(url.pathname)?.[1];
      if (script) {
        file(200, mime['.js'], await readFile(join(repo, 'core/src/design/frame', `${script}.js`)));
        return;
      }
      if (req.method === 'GET' && url.pathname.startsWith(DESIGN_FILES)) {
        const bytes = fileOfDesign(url.pathname.slice(DESIGN_FILES.length));
        if (bytes) file(200, mime[extname(url.pathname).toLowerCase()], bytes, { 'Cache-Control': 'max-age=3600', 'Content-Security-Policy': SEEN_ONLY });
        else json(404, { error: 'Not found.' });
        return;
      }
      const sample = req.method === 'GET' && SAMPLE_PICTURE.exec(url.pathname)?.[1];
      if (sample) {
        file(200, mime['.webp'], await readFile(join(repo, 'presentation/pictures', sample)), { 'Cache-Control': 'max-age=3600' });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/presentation-file') {
        if (!lastPresentation) {
          json(404, { error: 'Create a presentation first.' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Disposition': 'inline',
        });
        res.end(lastPresentation);
        return;
      }
      if (req.method === 'GET' && path !== null && url.pathname.startsWith(OWN_PICTURES_PATH)) {
        const picture = await readOwnPicture(path, url.pathname.slice(OWN_PICTURES_PATH.length));
        if (!picture) {
          json(404, { error: 'Not found.' });
          return;
        }
        // The address has a version, and a picture fetched again is a picture decoded again.
        res.writeHead(200, { 'Content-Type': picture.type, 'Cache-Control': 'max-age=3600' });
        res.end(picture.bytes);
        return;
      }
      if (url.pathname === '/api/picture' && ['POST', 'DELETE'].includes(req.method)) {
        const slot = url.searchParams.get('slot');
        if (!allowed(req)) {
          json(403, { error: 'Invalid local session.' });
          return;
        }
        if (path === null) {
          json(409, { error: UNSAVED });
          return;
        }
        if (!PICTURE_SLOTS.includes(slot)) {
          json(400, { error: 'Unknown picture place.' });
          return;
        }
        if (req.method === 'DELETE') await removeOwnPicture(path, slot);
        else await saveOwnPicture(path, slot, await bodyOf(req, MAX_PICTURE, 'A picture may be at most 15 MB.'));
        pictures = await ownPictureUrls(path);
        broadcast({ type: 'pictures', by: req.headers['x-konzilo-window'] });
        json(200, { pictures });
        return;
      }
      // A typeface of one's own: each file read as it is chosen, and then the typeface made of them. The design has it once
      // the window saves it.
      if (req.method === 'POST' && ['/api/typeface-font', '/api/typeface'].includes(url.pathname)) {
        if (!allowed(req)) {
          json(403, { error: 'Invalid local session.' });
          return;
        }
        if (url.pathname === '/api/typeface-font') {
          const name = basename(url.searchParams.get('name') || 'The file');
          const bytes = await bodyOf(req, MAX_FONT, `${name} is larger than 20 MB, which no website should ask its visitors to fetch.`);
          const facts = fontFacts(bytes, name);
          json(200, { id: keep(bytes), name, facts });
          return;
        }
        const { others, ...given } = JSON.parse((await bodyOf(req, MAX_DESIGN, 'The licence is larger than 15 MB.')).toString('utf8'));
        json(200, { typeface: typefaceFrom(given, { others }) });
        return;
      }
      if (req.method === 'POST' && ['/api/save', '/api/save-as', '/api/export', '/api/presentation', '/api/design-md'].includes(url.pathname)) {
        if (!allowed(req) || !req.headers['content-type']?.startsWith('application/json')) {
          json(403, { error: 'Invalid local session.' });
          return;
        }
        const document = JSON.parse((await bodyOf(req, MAX_DESIGN, 'The design is larger than 15 MB.')).toString('utf8'));
        const incoming = withKeptImages(documentIn(document), model.project);
        if (url.pathname === '/api/export') {
          const bytes = exportZip(incoming);
          file(200, 'application/zip', bytes, { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(exportName(incoming.project, path))}` });
          return;
        }
        if (busy) {
          json(409, { error: 'A presentation is already being created.' });
          return;
        }
        const window = req.headers['x-konzilo-window'] || null;
        if (url.pathname === '/api/save-as') {
          await inTurn(async () => {
            if (path !== null) {
              json(409, { error: `This design is already saved, as ${path}.` });
              return;
            }
            const target = await placeFor(document.saveAs ?? {}, folder);
            const taken = await access(target).then(() => true, () => false);
            if (taken && !document.replace) {
              json(409, { error: `There is already a file ${target}.`, taken: target });
              return;
            }
            if (taken) await backUp(target);
            const saved = await saveFile(target, incoming);
            path = target;
            placed = saved.placed;
            model = documentIn(incoming);
            known = saved.revision;
            written = { revision: known, window };
            await follow();
            onPlaced?.(path);
            broadcast({ type: 'placed', path, revision: known, by: window });
            json(200, { path, revision: known });
          });
          return;
        }
        if (path === null && url.pathname !== '/api/save') {
          json(409, { error: UNSAVED });
          return;
        }
        const base = req.headers['x-konzilo-base'];
        const saved = await inTurn(async () => {
          const now = await revisionNow();
          if (base !== now && !(window && written.revision === now && written.window === window)) return { conflict: now };
          const revision = await take(incoming, keepBackup);
          if (revision !== now) {
            written = { revision, window };
            broadcast({ type: 'saved', revision, by: window });
          }
          return { revision };
        });
        if (saved.conflict) {
          json(409, { error: 'The design, or a file beside it, has changed since this window last read it.', conflict: saved.conflict });
          return;
        }
        const { revision } = saved;
        if (url.pathname === '/api/save') {
          json(200, { path, revision });
          return;
        }
        if (url.pathname === '/api/design-md') {
          json(200, { path: (await writeDesignMd(path)).path, revision });
          return;
        }
        busy = true;
        try {
          const { html, notes, ...report } = await createPresentation(path, undefined, { includeHtml: true });
          lastPresentation = html;
          json(200, { ...report, revision });
        } finally {
          busy = false;
        }
        return;
      }
      if (req.method !== 'GET') {
        json(405, { error: 'Method not allowed.' });
        return;
      }
      const pathname = url.pathname === '/' ? '/tool/index.html' : url.pathname;
      if (!OWN_FILES.test(pathname)) {
        json(404, { error: 'Not found.' });
        return;
      }
      file(200, mime[extname(pathname)], await readFile(join(repo, pathname.slice(1))));
    } catch (error) {
      if (!res.headersSent) json(400, { error: error.message });
      else res.end();
    }
  };
  const server = http.createServer((req, res) => {
    const task = handle(req, res);
    // Stopping waits for what changes something, but not for the request that stops.
    if (req.method !== 'GET' && !req.url.startsWith('/api/stop')) {
      tasks.add(task);
      task.finally(() => tasks.delete(task));
    }
  });
  server.on('upgrade', (req, socket, head) => {
    // The request handler's checks do not reach an upgrade, so they are made again here.
    const host = `127.0.0.1:${server.address().port}`;
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== `http://${host}`)) return refuse(socket, 403);
    const url = new URL(req.url, `http://${host}`);
    if (url.pathname !== '/api/live') return refuse(socket, 404);
    // A window left open for another design, now that this one has its port, is not one of this server's.
    if (url.searchParams.get('path') !== (path ?? '')) return refuse(socket, 409);
    if (stopping) return refuse(socket, 503);
    const window = acceptLive(req, socket, head);
    if (!window) return undefined;
    windows.add(window);
    clearTimeout(idleTimer);
    window.onClose(() => {
      windows.delete(window);
      waitForWindows();
    });
    return undefined;
  });
  await new Promise((done, fail) => {
    server.once('error', (error) =>
      fail(
        error.code === 'EADDRINUSE'
          ? Object.assign(new Error(`Port ${port} is in use, by another program or by the tool with another design open. Choose another port with --port.`), { code: 'EADDRINUSE' })
          : error,
      ),
    );
    server.listen(port, '127.0.0.1', done);
  });
  if (created) {
    await take(model).catch((error) => {
      server.close();
      throw error;
    });
  }
  // A change from outside the tool, such as a restore, git or a picture drawn anew, reaches the windows as another
  // window's does. It is looked at in the writes' turn, so the tool's own write is known before its folder event is.
  let announced = null;
  let lookTimer = null;
  async function follow() {
    watching = watchFiles(() => {
      clearTimeout(lookTimer);
      lookTimer = setTimeout(() => inTurn(async () => {
        const now = await revisionNow();
        if (now !== known && now !== announced) broadcast({ type: 'changed', revision: now });
        announced = now;
      }).catch(() => {}), 150);
    });
    await revisionNow();
  }
  if (path !== null) await follow();
  const url = `http://127.0.0.1:${server.address().port}`;
  if (open) openBrowser(url);
  waitForWindows();
  return {
    server,
    url,
    get path() {
      return path;
    },
    created,
    get windows() {
      return windows.size;
    },
    // Lets what is under way finish, says goodbye to the windows, and frees the port.
    close: async () => {
      watching?.close();
      watching = null;
      clearTimeout(lookTimer);
      await drain();
      await Promise.all([...windows].map((window) => window.close()));
      const closed = new Promise((done, fail) =>
        server.close((error) => (error ? fail(error) : done())),
      );
      server.closeAllConnections();
      await closed;
    },
  };
}
