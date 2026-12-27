// What the tool's server gives a window, asked for as a window asks, with no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { checkDesign } from '../node_modules/@konzilo/core/src/design/index.js';
import { unzip } from '../node_modules/@konzilo/core/src/design/zip.js';
import standard from '../node_modules/@konzilo/core/src/design/default/design.json' with { type: 'json' };
import { backupPath } from '../src/cli/backup.js';
import { keep, typefaceFrom } from '../src/fonts/own.js';
import { newDocument, saveFile } from '../tool/design.js';
import { startTool } from '../tool/server.js';
import { fontFile } from './helpers/font.js';

const SVG = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>').toString('base64')}`;
const withTool = (name, options, work) => test(name, async () => {
  const folder = await mkdtemp(join(tmpdir(), 'kn-server-'));
  let tool;
  try {
    tool = await startTool({ port: 0, open: false, folder, ...(await options(folder)) });
    const get = async (path) => (await fetch(`${tool.url}${path}`)).json();
    const post = async (path, body, { token, window = 'a', base } = {}) => {
      const answer = await fetch(`${tool.url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { 'X-Konzilo-Token': token }), 'X-Konzilo-Window': window, ...(base && { 'X-Konzilo-Base': base }) }, body: JSON.stringify(body) });
      return { status: answer.status, type: answer.headers.get('content-type'), named: answer.headers.get('content-disposition'), body: answer.headers.get('content-type').includes('json') ? await answer.json() : Buffer.from(await answer.arrayBuffer()) };
    };
    await work({ folder, tool, get, post, state: await get('/api/state') });
  } finally {
    await tool?.close();
    await rm(folder, { recursive: true, force: true });
  }
});

withTool('started with no design the tool shows Konzilo\'s default design, which has no file until its first save', () => ({}), async ({ folder, tool, get, post, state }) => {
  assert.equal(state.path, null);
  assert.deepEqual(state.inputs, newDocument().inputs);
  assert.equal(state.project.name, standard.tool.project.name);
  assert.deepEqual(state.suggested, { folder, name: 'ampfield-energy.design.json' });

  // What is made before that is kept by the tool, for a window reloaded or another one.
  const project = { ...state.project, name: 'Example' };
  const kept = await post('/api/save', { inputs: state.inputs, project }, { token: state.token, base: state.revision });
  assert.deepEqual([kept.status, kept.body.path], [200, null]);
  assert.equal((await get('/api/state')).project.name, 'Example');
  assert.deepEqual(await readdir(folder), []);
  for (const asked of ['/api/presentation', '/api/design-md']) {
    const refused = await post(asked, { inputs: state.inputs, project }, { token: state.token, base: kept.body.revision });
    assert.deepEqual([refused.status, refused.body.error], [409, 'Save the design first.']);
  }

  // The first save says where. From then on every change is saved there.
  const placed = await post('/api/save-as', { inputs: state.inputs, project, saveAs: { folder, name: 'mine' } }, { token: state.token });
  const path = join(folder, 'mine.design.json');
  assert.deepEqual([placed.status, placed.body.path, tool.path], [200, path, path]);
  assert.deepEqual(checkDesign(JSON.parse(await readFile(path, 'utf8')), []), []);
  const next = await post('/api/save', { inputs: state.inputs, project: { ...project, name: 'Other' } }, { token: state.token, base: placed.body.revision });
  assert.equal(next.status, 200);
  assert.equal(JSON.parse(await readFile(path, 'utf8')).tool.project.name, 'Other');
  const again = await post('/api/save-as', { inputs: state.inputs, project, saveAs: { folder, name: 'other' } }, { token: state.token });
  assert.equal(again.status, 409);
});

withTool('a file already there is replaced only when told to, and backed up first', () => ({}), async ({ folder, post, state }) => {
  const path = join(folder, 'mine.design.json');
  await writeFile(path, 'what was there');
  const ask = (more) => post('/api/save-as', { inputs: state.inputs, project: state.project, saveAs: { folder, name: 'mine' }, ...more }, { token: state.token });
  const first = await ask({});
  assert.deepEqual([first.status, first.body.taken], [409, path]);
  assert.equal(await readFile(path, 'utf8'), 'what was there');
  assert.equal((await ask({ replace: true })).status, 200);
  assert.equal(await readFile(backupPath(path), 'utf8'), 'what was there');
  assert.equal(JSON.parse(await readFile(path, 'utf8')).tool.project.name, state.project.name);
});

const GRAIN = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="1"/></svg>';
withTool('values that no choice gives are given to a window, drawn, and held through its saves', async (folder) => {
  const path = join(folder, 'mine.design.json');
  await saveFile(path, newDocument());
  const design = JSON.parse(await readFile(path, 'utf8'));
  design.values['--kz-page-fill-light'] = 'url("grain.svg") #fff';
  await writeFile(join(folder, 'grain.svg'), GRAIN);
  await writeFile(path, JSON.stringify(design));
  return { designFile: path };
}, async ({ folder, tool, get, post, state }) => {
  const path = join(folder, 'mine.design.json');
  assert.deepEqual([state.kept.values, state.notes], [{ '--kz-page-fill-light': 'url("grain.svg") #fff' }, []]);

  // Drawn as it is saved, its picture from an address of the tool's, which runs nothing that a picture may hold.
  const { inputs, kept } = state;
  const drawn = await post('/api/draw', { inputs, project: {}, kept, pages: ['preview'] });
  const [, address] = /--kz-page-fill-light: ?url\("([^"]+)"\) #fff/.exec(drawn.body.css);
  const picture = await fetch(`${tool.url}${address}`);
  assert.deepEqual([picture.status, picture.headers.get('content-type'), await picture.text()], [200, 'image/svg+xml', GRAIN]);
  assert.match(picture.headers.get('content-security-policy'), /sandbox/);

  const project = { ...state.project, name: 'Other' };
  const saved = await post('/api/save', { inputs, project, kept }, { token: state.token, base: state.revision });
  assert.equal(saved.status, 200);
  const file = JSON.parse(await readFile(path, 'utf8'));
  assert.deepEqual([file.tool.project.name, file.values['--kz-page-fill-light']], ['Other', 'url("grain.svg") #fff']);
  assert.deepEqual((await get('/api/state')).kept, kept);

  const exported = await post('/api/export', { inputs, project, kept }, { token: state.token });
  assert.equal(unzip(exported.body).get('grain.svg').toString(), GRAIN);

  // Changed outside the tool, it is read anew, and what is gone from the file is kept no more.
  file.values['--kz-page-fill-light'] = '#fff';
  await writeFile(path, JSON.stringify(file));
  assert.deepEqual((await get('/api/state')).kept, { values: { '--kz-page-fill-light': '#fff' } });
});

const DOTS = GRAIN.replace('<circle', '<circle fill="#c00"');
// A design with a logo, a typeface of its own and a picture in a value that no choice gives.
const withFiles = async (folder) => {
  const path = join(folder, 'mine.design.json');
  const document = newDocument();
  const typeface = typefaceFrom({ family: 'Own', licence: 'Free to use.', fonts: [{ id: keep(fontFile({})), name: 'Own.woff2' }] });
  document.inputs.typefaces.heading = typeface.value;
  document.project = { ...document.project, logo: SVG, typefaces: [typeface] };
  await saveFile(path, document);
  const design = JSON.parse(await readFile(path, 'utf8'));
  design.values['--kz-page-fill-light'] = 'url("pictures/grain.svg") #fff';
  await mkdir(join(folder, 'pictures'));
  await writeFile(join(folder, 'pictures/grain.svg'), GRAIN);
  await writeFile(path, JSON.stringify(design));
  return { designFile: path };
};
const filesIn = async (folder) => (await readdir(folder, { recursive: true, withFileTypes: true })).filter((one) => one.isFile() && !one.name.includes('.bak.')).map((one) => join(one.parentPath, one.name).slice(folder.length + 1)).sort();
withTool('a file beside the design, changed while the tool has it open, is a change of the design: the windows hear of it, and no save puts the old one back', withFiles, async ({ folder, tool, get, post, state }) => {
  const path = join(folder, 'mine.design.json');
  const there = await filesIn(folder);
  const news = [];
  const line = new WebSocket(`${tool.url.replace('http', 'ws')}/api/live?window=b&path=${encodeURIComponent(path)}`);
  line.addEventListener('message', ({ data }) => news.push(JSON.parse(data)));
  await once(line, 'open');
  const documentOf = ({ inputs, project, kept }, name) => ({ inputs, kept, project: { ...project, name } });
  let seen = state;
  for (const [name, bytes] of [['pictures/grain.svg', Buffer.from(DOTS)], ['logo.svg', Buffer.from(GRAIN)], ['typefaces/Own.woff2', fontFile({ weight: 700 })], ['typefaces/LICENSE-own.txt', Buffer.from('Ask first.')]]) {
    const before = news.length;
    await writeFile(join(folder, name), bytes);
    for (let tries = 0; news.length === before && tries < 100; tries += 1) await setTimeout(50);
    assert.equal(news[before]?.type, 'changed', name);
    const late = await post('/api/save', documentOf(seen, 'Late'), { token: state.token, base: seen.revision });
    assert.deepEqual([late.status, late.body.conflict], [409, news[before].revision], name);
    seen = await get('/api/state');
    assert.equal(seen.revision, news[before].revision, name);
    const saved = await post('/api/save', documentOf(seen, name), { token: state.token, base: seen.revision });
    assert.equal(saved.status, 200, name);
    seen = { ...await get('/api/state') };
    assert.ok((await readFile(join(folder, name))).equals(bytes), name);
  }
  line.close();
  // Each lies where it lay, under its own name, and the design leads to it there.
  assert.deepEqual(await filesIn(folder), there);
  const { values, assets, tool: { project } } = JSON.parse(await readFile(path, 'utf8'));
  assert.deepEqual([values['--kz-page-fill-light'], assets.logo, project.name], ['url("pictures/grain.svg") #fff', 'logo.svg', 'typefaces/LICENSE-own.txt']);
  assert.deepEqual(assets.typefaces.map(({ family, weight, upright }) => [family, weight, upright]).filter(([family]) => family === 'Own'), [['Own', '700', 'typefaces/Own.woff2']]);
});

withTool('a place that cannot be is told in plain words', () => ({}), async ({ folder, post, state }) => {
  const { status, body } = await post('/api/save-as', { inputs: state.inputs, project: state.project, saveAs: { folder: join(folder, 'none'), name: 'mine' } }, { token: state.token });
  assert.equal(status, 400);
  assert.match(body.error, /^There is no folder /);
});

withTool('the export is a zip that Konzilo takes in, of the design as the window has it', () => ({}), async ({ post, state }) => {
  const inputs = { ...state.inputs, typefaces: { ...state.inputs.typefaces, heading: 'Inter' } };
  const { status, type, named, body } = await post('/api/export', { inputs, project: { ...state.project, logo: SVG } }, { token: state.token });
  assert.deepEqual([status, type, named], [200, 'application/zip', "attachment; filename*=UTF-8''ampfield-energy.zip"]);
  const files = unzip(body);
  assert.deepEqual(checkDesign(JSON.parse(files.get('design.json').toString('utf8')), [...files.keys()]), []);
  assert.deepEqual([...files.keys()].filter((name) => !name.startsWith('typefaces/')).sort(), ['design.json', 'logo.svg']);
  assert.ok(files.has('typefaces/Inter-VF.woff2'));
});

withTool('a design is only changed or exported by a window of its own session', () => ({}), async ({ folder, post, state }) => {
  for (const path of ['/api/save', '/api/save-as', '/api/export', '/api/design-md', '/api/presentation']) assert.equal((await post(path, { inputs: state.inputs, project: state.project, saveAs: { folder, name: 'mine' } }, { token: 'another' })).status, 403, path);
  assert.deepEqual(await readdir(folder), []);
});

const saved = async (folder, change = () => {}) => {
  const designFile = join(folder, 'site.design.json');
  const document = newDocument();
  change(document);
  await saveFile(designFile, document);
  return { designFile };
};
withTool('a window draws what it changes, with the design\'s own stylesheet, scripts, typefaces and pictures', (folder) => saved(folder), async ({ tool, post, state }) => {
  const drawn = (await post('/api/draw', { inputs: { ...state.inputs, typefaces: { ...state.inputs.typefaces, heading: 'Inter' } }, project: state.project, pages: ['preview'] })).body;
  assert.match(drawn.html.preview, /class="kz-page"/);
  const sheet = await fetch(`${tool.url}/konzilo.css`);
  assert.equal(sheet.headers.get('content-type'), 'text/css; charset=utf-8');
  const addresses = new Set([
    ...[...drawn.css.matchAll(/url\("([^"]+)"\)/g)].map(([, address]) => address),
    ...[...drawn.html.preview.matchAll(/ src="(\/[^"?]+)/g)].map(([, address]) => address),
    ...[...drawn.html.preview.matchAll(/const src = "([^"]+)"/g)].map(([, address]) => address),
  ]);
  assert.ok([...addresses].some((address) => address.endsWith('/Inter-VF.woff2')));
  assert.ok([...addresses].some((address) => address.startsWith('/konzilo/')) && [...addresses].some((address) => address.startsWith('/pictures/')));
  for (const address of addresses) assert.equal((await fetch(`${tool.url}${address}`)).status, 200, address);
  for (const address of ['/design-files/../package.json', '/design-files/konzilo-default/design.json', '/konzilo/draw.js', '/src/design-file/index.js', '/tool/server.js']) assert.equal((await fetch(`${tool.url}${address}`)).status, 404, address);
});

withTool('a logo goes to a file beside the design, and one the window did not send again is kept', (folder) => saved(folder), async ({ folder, get, post, state }) => {
  const project = { ...state.project, logo: SVG };
  const first = await post('/api/save', { inputs: state.inputs, project }, { token: state.token, base: state.revision });
  assert.equal(first.status, 200);
  await access(join(folder, 'logo.svg'));
  const second = await post('/api/save', { inputs: state.inputs, project: { ...project, name: 'Other', logo: 'kept' } }, { token: state.token, base: first.body.revision });
  assert.equal(second.status, 200);
  const now = await get('/api/state');
  assert.deepEqual([now.project.name, now.project.logo], ['Other', SVG]);
});

withTool('an exported zip is opened as a design that has no file yet', async (folder) => {
  const { exportZip } = await import('../src/design-file/index.js');
  const designFile = join(folder, 'given.zip');
  const document = newDocument();
  document.project.name = 'From a zip';
  await writeFile(designFile, exportZip(document));
  return { designFile };
}, async ({ folder, state }) => {
  assert.deepEqual([state.path, state.project.name], [null, 'From a zip']);
  assert.deepEqual(await readdir(folder), ['given.zip']);
});

test('a zip that is not there is said, rather than made', async () => {
  await assert.rejects(startTool({ port: 0, open: false, designFile: '/no/such/folder/given.zip' }), /No such file: \/no\/such\/folder\/given\.zip/);
});

withTool('a typeface of one’s own is read, made and served to the window that adds it, and to no one else', () => ({}), async ({ folder, tool, post, state }) => {
  const bytes = await readFile(new URL('../src/fonts/HubotSans-VF.woff2', import.meta.url));
  const send = async (name, body, token = state.token) => {
    const answer = await fetch(`${tool.url}/api/typeface-font?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'Content-Type': 'font/woff2', 'X-Konzilo-Token': token }, body });
    return { status: answer.status, body: await answer.json() };
  };
  assert.equal((await send('Own.woff2', bytes, 'another')).status, 403);
  const refused = await send('Own.ttf', Buffer.from('000100000000000000000000', 'hex'));
  assert.deepEqual([refused.status, /Own\.ttf is a TrueType font/.test(refused.body.error)], [400, true]);
  const read = await send('../Own Font.woff2', bytes);
  assert.deepEqual([read.status, read.body.name, read.body.facts.family, read.body.facts.axes.wght], [200, 'Own Font.woff2', 'Hubot Sans', [200, 200, 900]]);

  const given = { family: 'Own Grotesk', kind: 'sans-serif', licence: 'Free to use.', fonts: [{ id: read.body.id, name: read.body.name }], others: [] };
  assert.match((await post('/api/typeface', { ...given, licence: '' }, { token: state.token })).body.error, /needs its licence/);
  const { typeface } = (await post('/api/typeface', given, { token: state.token })).body;
  assert.match((await post('/api/typeface', { ...given, others: [typeface] }, { token: state.token })).body.error, /has a typeface called Own Grotesk already/);

  // A page drawn in it names its file, which this server serves.
  const project = { ...state.project, typefaces: [typeface] };
  const inputs = { ...state.inputs, typefaces: { ...state.inputs.typefaces, main: typeface.value } };
  const { css } = (await post('/api/draw', { inputs, project, pages: [] })).body;
  const [, address] = /font-family: "Own Grotesk"; src: url\("([^"]+)"\)/.exec(css);
  const served = await fetch(`${tool.url}${address}`);
  assert.equal(served.headers.get('content-type'), 'font/woff2');
  assert.ok(Buffer.from(await served.arrayBuffer()).equals(bytes));

  // It is kept with a design that has no file yet, is in its export, and is written beside it at the first save.
  const kept = await post('/api/save', { inputs, project }, { token: state.token, base: state.revision });
  assert.equal(kept.status, 200);
  const zip = unzip((await post('/api/export', { inputs, project }, { token: state.token })).body);
  assert.ok(zip.get('typefaces/Own-Font.woff2').equals(bytes));
  assert.equal(zip.get('typefaces/LICENSE-own-grotesk.txt').toString(), 'Free to use.');
  await post('/api/save-as', { inputs, project, saveAs: { folder, name: 'own' } }, { token: state.token });
  assert.deepEqual((await readdir(join(folder, 'typefaces'))).sort(), ['LICENSE-own-grotesk.txt', 'Own-Font.woff2']);
});
