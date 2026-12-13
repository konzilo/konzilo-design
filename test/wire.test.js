// `konzilo-design wire`: a site the core's `new-site` has just made, wired to a design file by one command (docs/spec/
// konzilo.md, How a site takes its design). What needs no core runs always: the refusals of a folder that is no such site
// and of a site already wired. What does is opt-in, as test/konzilo-build.test.js is: set KONZILO_CORE to a checkout of the
// core's release, its packages installed, and the core's own `new-site` makes the sites, the command wires them, and the
// core's Astro builds them, so the command is held to the template of that release. Where the checkout has the core's
// history, each release from the first wire knows to that one makes a site from its own template too, so that none it
// took is refused. A design release runs this file against the core's release (konzilo/konzilo's docs/agents/packages.md).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DESIGN_FORMAT, defaultInputs, resolve as resolveDesign } from '../src/generator/index.js';
import { MATH } from '../src/fonts/catalog.js';

const repo = fileURLToPath(new URL('..', import.meta.url));
const cli = join(repo, 'bin/konzilo-design.js');
const template = JSON.parse(readFileSync(join(repo, 'wire/template.json'), 'utf8'));
const core = process.env.KONZILO_CORE ? resolve(process.env.KONZILO_CORE.replace(/^~(?=\/)/, process.env.HOME ?? '~')) : null;
const why = !core ? 'set KONZILO_CORE to a checkout of the Konzilo core\'s release with its packages installed to wire and build a site with it'
  : !existsSync(join(core, 'node_modules/astro/bin/astro.mjs')) ? `${core} holds no installed core: run npm install there` : null;
// The core's package, by the name a site imports it by, put together so that this file is not taken for an import of it.
const CORE = ['@kntnt', 'konzilo'].join('/');

const wire = (site, ...args) => spawnSync(process.execPath, [cli, 'wire', site, ...args], { encoding: 'utf8' });
// Every file in a folder with its bytes' hash, so that a refusal is seen to change nothing. A `.claude` folder is left
// out as `.git` is: the core's checkout a site links to may hold agents' worktrees there, which change under the test.
const TOOLING = ['.git', '.claude'];
const snapshot = (folder) => Object.fromEntries(readdirSync(folder, { recursive: true }).filter((path) => !path.split('/').some((part) => TOOLING.includes(part)) && statSync(join(folder, path)).isFile())
  .map((path) => [path, createHash('sha256').update(readFileSync(join(folder, path))).digest('hex')]).sort());

const scratch = mkdtempSync(join(tmpdir(), 'kn-wire-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

test('wire names what it needs, and refuses a folder that is no site new-site made, naming every file and writing nothing', () => {
  assert.match(spawnSync(process.execPath, [cli, 'wire'], { encoding: 'utf8' }).stderr, /konzilo-design .*wire <site> \[--no-install\]/);
  const folder = join(scratch, 'not-a-site');
  mkdirSync(join(folder, 'src/layouts'), { recursive: true });
  writeFileSync(join(folder, 'astro.config.mjs'), 'export default {};\n');
  writeFileSync(join(folder, 'src/layouts/Site.astro'), '<slot />\n');
  const before = snapshot(folder);
  const run = wire(folder);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /astro\.config\.mjs/);
  assert.match(run.stderr, /src\/layouts\/Site\.astro/);
  assert.match(run.stderr, /src\/pages\/404\.astro/, 'a file the template has and the folder lacks is named too');
  assert.match(run.stderr, /Nothing was changed/);
  // It says which sites it takes, from the first release whose template it knows, and what to do: restore a file the
  // developer changed or wire by hand, or, for a site from a newer release, update Konzilo Design.
  assert.ok(run.stderr.includes(`from Konzilo ${template.releases[0]} or later`), run.stderr);
  assert.match(run.stderr, /If you changed or removed one of them, restore it/);
  assert.ok(run.stderr.includes(`wire the site by hand: ${join(repo, 'docs/spec/konzilo.md')}, How a site takes its design`), run.stderr);
  assert.match(run.stderr, /newer than this Konzilo Design knows, update Konzilo Design to its latest release and run wire again\./);
  assert.deepEqual(snapshot(folder), before);
  assert.match(wire(join(scratch, 'nowhere')).stderr, /No such folder/);
});

test('wire knows a site it already wired by its configuration, and stops, saying so', () => {
  const folder = join(scratch, 'wired');
  mkdirSync(folder);
  writeFileSync(join(folder, 'astro.config.mjs'), "import { fromDesign } from '@kntnt/konzilo-design/konzilo';\n");
  const before = snapshot(folder);
  const run = wire(folder);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /already wired/);
  assert.deepEqual(snapshot(folder), before);
});

test('what wire writes stands in the repository, for every file of the template it rewrites but those it edits', () => {
  const edited = ['site-description.json', 'package.json'];
  for (const path of Object.keys(template.rewritten)) {
    assert.equal(existsSync(join(repo, 'wire/site', path)), !edited.includes(path), path);
  }
  for (const path of Object.keys(template.removed)) assert.ok(!existsSync(join(repo, 'wire/site', path)), path);
  // Nothing it writes reads the design file's footer, which is for the preview and the Presentation alone.
  for (const path of readdirSync(join(repo, 'wire/site'), { recursive: true }).filter((one) => /\.(astro|mjs|js)$/.test(one))) {
    assert.doesNotMatch(readFileSync(join(repo, 'wire/site', path), 'utf8'), /project\.footer|project\[['"]footer/, path);
  }
  // The layout gives Header the page's languages whatever the design's switch for them, which is the tool preview's: the
  // core gives none on a page in one language, and a visitor on a page in several must reach the others. A site in
  // several languages is not built here, since the core's demo content is in one.
  const layout = readFileSync(join(repo, 'wire/site/src/layouts/Site.astro'), 'utf8');
  assert.match(layout, /headerProps\(\{ \.\.\.header, language: true \}, project, \{[\s\S]*?languages: languageProps\(switcher\)/);
  // The publisher's details and the consent controls stand in the cells footerSlot() finds, never in a fixed one.
  assert.doesNotMatch(layout, /slot="(?:upper|lower)-[ab][12]"/);
  // The publisher's postal address takes the page's language, which the core's postalAddress() names its country in and,
  // from Konzilo 0.36.0, refuses a call without.
  assert.match(layout, /postalAddressOf\(publisher, Astro\.url\)/);
});

test('the layout leads the header\'s search to the search page in the page\'s language, as the core gives it, whatever shape the site description gives its address in', () => {
  const layout = readFileSync(join(repo, 'wire/site/src/layouts/Site.astro'), 'utf8');
  // The core's searchPage(), from Konzilo 0.28.0, gives the address in the page's language, after its prefix, from the
  // site's root, whether the site gives one path or one for each language by locale; the base goes before it.
  assert.match(layout, new RegExp(`import \\{ searchPage \\} from '${CORE}/astro/search';`));
  assert.match(layout, /const searchAt = searchPage\(Astro\.url\);/);
  assert.match(layout, /action: `\$\{base\}\$\{searchAt\.address\.slice\(1\)\}`/);
  // Never the description's own address, which is an object once a site gives it by locale.
  assert.doesNotMatch(layout, /description\.search|site-description\.json/);
});

test('wire declares the package\'s directives and presentations as the package exports them, so a later one reaches a wired site', async () => {
  const { describedWithDesign } = await import('../wire/index.js');
  const { DESIGN_DIRECTIVE_ELEMENTS, DESIGN_PRESENTATION_DECLARATIONS } = await import('../src/konzilo/directives.js');
  const description = {
    language: { tag: 'en' },
    types: { page: { elements: ['paragraph', 'list'] }, article: { elements: ['paragraph'] }, canvas: { elements: [] }, report: { elements: ['aside'] }, note: { elements: ['paragraph'] } },
    presentations: { list: { label: 'List' }, cards: { label: 'Cards' }, own: { label: 'Own' } },
  };
  const described = describedWithDesign(description);
  assert.deepEqual(Object.keys(described).slice(0, 3), ['language', 'componentsFrom', 'componentChecks']);
  assert.deepEqual(described.presentations, { ...DESIGN_PRESENTATION_DECLARATIONS, own: { label: 'Own' } });
  assert.deepEqual(described.types.page.elements, ['paragraph', 'list', ...DESIGN_DIRECTIVE_ELEMENTS.bands]);
  assert.deepEqual(described.types.canvas.elements, [...DESIGN_DIRECTIVE_ELEMENTS.bands]);
  assert.deepEqual(described.types.article.elements, ['paragraph', ...DESIGN_DIRECTIVE_ELEMENTS.column]);
  assert.deepEqual(described.types.report.elements, ['aside', ...DESIGN_DIRECTIVE_ELEMENTS.column.filter((one) => one !== 'aside')]);
  assert.deepEqual(described.types.note.elements, ['paragraph'], 'a type of the site\'s own names none');
  // What it writes is plain data, the site's own, which no later change of the package's can reach into.
  described.presentations.rows.options.group.options.push('month');
  assert.deepEqual(DESIGN_PRESENTATION_DECLARATIONS.rows.options.group.options, ['year']);
});

// ---------- With the core's release ----------

// A site as the core's new-site makes it, in the scratch folder.
function newSite(name) {
  execFileSync('sh', [join(core, 'bin/new-site'), name], { cwd: scratch, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com' } });
  return join(scratch, name);
}

// The site's packages as `npm install` would leave them, without the network: the core's own, each linked, the core
// itself among them, and this package from the very tarball the site pins in its vendor/.
function install(site) {
  const manifest = JSON.parse(readFileSync(join(site, 'package.json'), 'utf8'));
  const pin = manifest.dependencies['@kntnt/konzilo-design'];
  assert.match(pin, /^file:vendor\/kntnt-konzilo-design-\d+\.\d+\.\d+\.tgz$/);
  mkdirSync(join(site, 'node_modules/@kntnt/konzilo-design'), { recursive: true });
  for (const entry of readdirSync(join(core, 'node_modules'))) {
    if (!entry.startsWith('.') && entry !== '@kntnt') symlinkSync(join(core, 'node_modules', entry), join(site, 'node_modules', entry));
  }
  symlinkSync(core, join(site, 'node_modules/@kntnt/konzilo'));
  execFileSync('tar', ['-xzf', join(site, pin.slice('file:'.length)), '-C', join(site, 'node_modules/@kntnt/konzilo-design'), '--strip-components=1']);
}

const environment = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', ASTRO_DISABLE_UPDATE_CHECK: 'true', KONZILO_ORIGIN: 'http://localhost:4321' };
// The site built as `npm run build` builds it: the demo content first, then Astro.
function build(site, prepare = () => {}) {
  execFileSync(process.execPath, [join(core, 'bin/konzilo-demo-content.js')], { cwd: site, env: environment, encoding: 'utf8' });
  prepare();
  const built = spawnSync(process.execPath, [join(core, 'node_modules/astro/bin/astro.mjs'), 'build'], { cwd: site, env: environment, encoding: 'utf8' });
  assert.equal(built.status, 0, `${built.stdout}\n${built.stderr}`);
  return (path) => readFileSync(join(site, 'dist', path, path.endsWith('.html') ? '' : 'index.html'), 'utf8');
}

// A release's version, compared part by part.
const compare = (one, other) => {
  const [a, b] = [one, other].map((tag) => tag.replace(/^v/, '').split('.').map(Number));
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
};
// The core's releases from the first whose template wire knows to the checkout's own, by their tags in its history.
function releasedTags() {
  const tags = spawnSync('git', ['-C', core, 'tag', '--list', 'v*'], { encoding: 'utf8' });
  if (tags.status !== 0) return { why: `${core} has no git history to take the core's earlier releases from` };
  const first = template.releases[0];
  const own = JSON.parse(readFileSync(join(core, 'package.json'), 'utf8')).version;
  const all = tags.stdout.split('\n').filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
  if (!all.includes(`v${first}`)) return { why: `${core}'s history has no tag v${first}` };
  return { tags: all.filter((tag) => compare(tag, first) >= 0 && compare(tag, own) <= 0).sort(compare) };
}
const released = why ? { why } : releasedTags();

// A site as a release's own new-site made it from that release's template, both taken from the core's history.
function newSiteOf(tag, name) {
  const checkout = join(scratch, `core-${tag}`);
  if (!existsSync(checkout)) {
    mkdirSync(checkout);
    const archive = spawnSync('git', ['-C', core, 'archive', '--format=tar', tag, 'bin/new-site', 'scripts/versions', 'versions.env', 'site-template/files']);
    assert.equal(archive.status, 0, archive.stderr?.toString());
    execFileSync('tar', ['-xf', '-', '-C', checkout], { input: archive.stdout });
  }
  execFileSync('sh', [join(checkout, 'bin/new-site'), name], { cwd: scratch, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com' } });
  return join(scratch, name);
}

test('a site new-site made from any release from the first wire knows to the core\'s own is taken, and one whose file differs is not', { skip: released.why ?? false }, async () => {
  const { changedFiles } = await import('../wire/index.js');
  for (const tag of released.tags) {
    assert.deepEqual(await changedFiles(newSiteOf(tag, `from-${tag.replace(/\./g, '-')}`)), [], `a site new-site made from Konzilo ${tag}`);
  }
  // Each release the list names is one whose template it takes.
  for (const release of template.releases) assert.ok(released.tags.includes(`v${release}`), release);
  // A site from the first, with a file of its own, is refused for that file alone.
  const site = newSiteOf(`v${template.releases[0]}`, 'first-changed');
  const report = join(site, 'src/pages/[...report].astro');
  writeFileSync(report, `${readFileSync(report, 'utf8')}<!-- the site's own -->\n`);
  assert.deepEqual(await changedFiles(site), ['src/pages/[...report].astro']);
});

test('the template wire knows is the core\'s release\'s', { skip: why ?? false }, () => {
  const files = join(core, 'site-template/files');
  for (const [path, hashes] of Object.entries({ ...template.rewritten, ...template.removed })) {
    assert.ok(hashes.includes(createHash('sha256').update(readFileSync(join(files, path))).digest('hex')), `${path} of the core's template is not one wire knows`);
  }
});

test('a site new-site has just made, with no design file, wired by one command, builds with the package\'s components and the design\'s CSS', { skip: why ?? false, timeout: 600000 }, () => {
  const site = newSite('fresh');
  const run = wire(site, '--no-install');
  assert.equal(run.status, 0, run.stderr);
  const designFile = join(site, 'design/site.design.json');
  // Its last lines say that it made a design, where, and the command that opens it in the design tool.
  const last = run.stdout.trim().split('\n').slice(-3).join('\n');
  assert.match(last, /new design/i);
  assert.ok(last.includes(designFile), last);
  assert.ok(last.includes(`bin/design-tool ${designFile}`), last);
  assert.match(run.stdout, /npm install/, 'it says the site is still to be installed');

  // The design: the tool's defaults, resolved, with its fonts and the formulas' font where fromDesign looks for them.
  const design = JSON.parse(readFileSync(designFile, 'utf8'));
  assert.equal(design.format, DESIGN_FORMAT);
  assert.equal(design.inputs.typefaces.main, 'Mona Sans');
  assert.ok(design.resolved['inputs-fingerprint']);
  const fonts = readdirSync(join(site, 'design/fonts'));
  assert.ok(fonts.includes('fonts.css'));
  assert.ok(fonts.some((name) => name.startsWith('MonaSans')), fonts.join(', '));
  assert.ok(fonts.includes(MATH.upright), fonts.join(', '));
  assert.match(readFileSync(join(site, 'design/fonts/fonts.css'), 'utf8'), new RegExp(MATH.family));
  // The tool's made-up company is no site's: the new design has no name and no logo, so the frame shows the site's title.
  for (const key of ['name', 'logo', 'logo-dark']) assert.equal(design.project[key], undefined, key);
  assert.ok(!existsSync(join(site, 'public/logos')) || readdirSync(join(site, 'public/logos')).length === 0, 'no logo is written');

  // The package, a file in vendor/, pinned there.
  const manifest = JSON.parse(readFileSync(join(site, 'package.json'), 'utf8'));
  const version = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).version;
  assert.equal(manifest.dependencies['@kntnt/konzilo-design'], `file:vendor/kntnt-konzilo-design-${version}.tgz`);
  assert.ok(existsSync(join(site, `vendor/kntnt-konzilo-design-${version}.tgz`)));
  assert.deepEqual(Object.keys(manifest.dependencies), [CORE, '@kntnt/konzilo-design', 'astro']);
  // The rest of the manifest is the template's, its overrides among it, since wire edits the file rather than writing it.
  assert.deepEqual(manifest.overrides, JSON.parse(readFileSync(join(core, 'site-template/files/package.json'), 'utf8')).overrides);

  // The configuration: fromDesign in place of the template's styles, tokens and body class, the package's directives
  // beside the site's form, and its presentations in place of the template's.
  const config = readFileSync(join(site, 'astro.config.mjs'), 'utf8');
  assert.match(config, /\.\.\.await fromDesign\('\.\/design\/site\.design\.json'\)/);
  assert.match(config, /directives: \{ \.\.\.DESIGN_DIRECTIVES, form: '\.\/src\/components\/Form\.astro' \}/);
  assert.match(config, /presentations: \{ \.\.\.DESIGN_PRESENTATIONS \}/);
  for (const gone of ['bodyStyles', 'bodyClass', 'tokens', 'List.astro', 'Cards.astro']) assert.ok(!config.includes(gone), gone);

  // The site description: the declarations and checks, the directives among each type's elements, and the package's
  // presentations in place of the template's `list` and `cards`; nothing else of it changes.
  const description = JSON.parse(readFileSync(join(site, 'site-description.json'), 'utf8'));
  const original = JSON.parse(readFileSync(join(core, 'site-template/files/site-description.json'), 'utf8'));
  assert.equal(description.componentsFrom, '@kntnt/konzilo-design/directives/components.json');
  assert.equal(description.componentChecks, '@kntnt/konzilo-design/directives/checks');
  assert.deepEqual(Object.keys(description.presentations).sort(), ['cards', 'featured', 'filtered', 'rows']);
  assert.equal(description.presentations.list, undefined);
  assert.ok(description.types.page.elements.includes('hero') && description.types.page.elements.includes('list-directive'));
  assert.ok(description.types.canvas.elements.includes('section'));
  assert.ok(description.types.article.elements.includes('aside') && !description.types.article.elements.includes('hero'));
  for (const [name, type] of Object.entries(original.types)) {
    assert.deepEqual(description.types[name].elements.slice(0, type.elements.length), type.elements, `${name} keeps its own elements first`);
  }
  for (const key of ['language', 'search', 'taxonomies', 'images', 'menus', 'settings', 'forms']) assert.deepEqual(description[key], original[key], key);

  // The template's styles and the components nothing imports any more are gone; the site's form stays.
  assert.ok(!existsSync(join(site, 'src/styles')));
  for (const gone of Object.keys(template.removed)) assert.ok(!existsSync(join(site, gone)), gone);
  assert.ok(existsSync(join(site, 'src/components/Form.astro')));
  const sources = readdirSync(join(site, 'src'), { recursive: true }).filter((path) => path.endsWith('.astro')).map((path) => readFileSync(join(site, 'src', path), 'utf8')).join('\n');
  assert.doesNotMatch(sources, /['"]\.\.?\/(?:\.\.\/)*(?:styles\/|components\/(?:List|Cards|MetaLine|MenuEntries|LanguageSwitcher)\.astro)/);
  assert.doesNotMatch(sources, /project\.footer/);

  // Built, with a report, the template's sample of a type of the site's own, and a topic's page, which the demo content
  // and the description leave out.
  install(site);
  const page = build(site, () => {
    mkdirSync(join(site, 'content/reports'), { recursive: true });
    writeFileSync(join(site, 'content/reports/annual.md'), '---\ntitle: "The annual report"\ndate: 2026-03-01T08:00:00Z\nexcerpt: "The year."\n---\n\nThe year in short.\n');
    const own = JSON.parse(readFileSync(join(site, 'site-description.json'), 'utf8'));
    own.taxonomies.topics.address = '/topic/{slug}/';
    writeFileSync(join(site, 'site-description.json'), JSON.stringify(own, null, 2));
  });
  const pages = {
    start: page(''),
    page: page('pages/privacy-policy'),
    article: page('every-element'),
    canvas: page('landing/spring-in-the-valley'),
    report: page('reports/annual'),
    search: page('search'),
    term: page('topic/rivers'),
    notFound: page('404.html'),
  };
  const own = ['body-text', 'site-name', 'site-logo', 'post-list', 'meta-line', 'footer-text', 'publisher', 'post-card', 'term-page', 'featured-image', 'recommended-reading', 'language-switcher'];
  for (const [kind, html] of Object.entries(pages)) {
    assert.match(html, /<main[ >]/, kind);
    assert.match(html, /class="kn-page/, `${kind} stands in the package's Page`);
    assert.match(html, /\/_astro\/[^"]+\.css/, `${kind} takes the design's CSS`);
    for (const name of own) assert.doesNotMatch(html, new RegExp(`class="(?:[^"]*\\s)?${name}(?:\\s[^"]*)?"`), `${kind} has no class of the template's own: ${name}`);
  }
  // The generated core CSS, from the design, reaches the pages.
  const css = readdirSync(join(site, 'dist/_astro')).filter((name) => name.endsWith('.css')).map((name) => readFileSync(join(site, 'dist/_astro', name), 'utf8')).join('\n');
  assert.match(css, /--kn-theme-primary/);
  assert.match(css, /Mona Sans/);
  assert.match(pages.page, /class="kn-band[^"]*kn-section/);
  assert.match(pages.article, /kn-article-opening/);
  assert.match(pages.report, /kn-article-opening/);
  assert.match(pages.report, /The annual report/);
  assert.match(pages.term, /<h1[^>]*>Rivers<\/h1>/);
  assert.match(pages.term, /kn-visitor-filters/, 'a term\'s posts in the filtered presentation');
  assert.match(pages.search, /konzilo-search/);

  // The frame: the header holds the logo or the title, the main menu and the search; the footer the footer text, the
  // publisher's details, the legal pages and the consent controls; a canvas has neither.
  const settings = JSON.parse(readFileSync(join(site, 'content/settings.json'), 'utf8'));
  const header = /<header[^>]*class="kn-header"[\s\S]*?<\/header>/.exec(pages.page)?.[0] ?? '';
  assert.match(header, /Northern islands and the meadow/, 'the main menu');
  assert.match(header, /action="\/search\/"/, 'the search box');
  assert.ok(header.includes(settings.title), 'the site\'s title, the design having no logo');
  assert.doesNotMatch(header, /<img[^>]+\/logos\//, 'no logo of the design\'s');
  for (const [kind, html] of Object.entries(pages)) assert.doesNotMatch(html, /Placeholdr/, `${kind} shows nothing of the tool's made-up company`);
  const footer = /<footer[^>]*class="kn-footer"[\s\S]*?<\/footer>/.exec(pages.page)?.[0] ?? '';
  assert.ok(footer.includes(settings.title), 'the brand in the footer is the site\'s title too');
  assert.ok(footer.includes(settings.footerText), 'the footer text');
  assert.ok(footer.includes(settings.search.publisher.name) && footer.includes(settings.search.publisher.organisationNumber), 'the publisher\'s details');
  // The trade register's label is a phrase that places the register's name, as the core's catalogue gives it.
  assert.ok(footer.includes(`Registered in ${settings.search.publisher.tradeRegister.replace(/'/g, '&#39;')}`), 'the trade register, in the core\'s phrase');
  assert.doesNotMatch(footer, /\{register\}/, 'nothing of the placeholder');
  assert.match(footer, /href="\/pages\/privacy-policy\/"/, 'the legal pages');
  assert.match(footer, /konzilo-consent/, 'the consent controls');
  assert.doesNotMatch(pages.canvas, /class="kn-header"|class="kn-footer"/);
  assert.match(pages.canvas, /<main/);
  assert.match(pages.start, /kn-card|kn-content-loop/, 'the start page lists the articles');

  // Never twice: run again, it says the site is wired and changes nothing.
  const wired = snapshot(site);
  const again = wire(site, '--no-install');
  assert.equal(again.status, 1);
  assert.match(again.stderr, /already wired/);
  assert.deepEqual(snapshot(site), wired);
});

test('a site with a design file of its own is wired to it, with the fonts that design uses', { skip: why ?? false, timeout: 600000 }, async () => {
  const site = newSite('own-design');
  const inputs = defaultInputs();
  inputs.typefaces.main = 'Inter';
  inputs.typefaces.heading = 'Lora';
  // The publisher's cell and the consent controls' cell off: each goes to the next cell on, since a visitor needs both.
  inputs.footer.lower.cells = { a1: false, b1: false, a2: true, b2: false };
  mkdirSync(join(site, 'design'));
  const designFile = join(site, 'design/site.design.json');
  const text = JSON.stringify({ format: DESIGN_FORMAT, inputs, project: { name: 'Example Gardens' }, resolved: await resolveDesign(inputs) }, null, 2);
  writeFileSync(designFile, text);
  const run = wire(site, '--no-install');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(readFileSync(designFile, 'utf8'), text, 'the design file stays as it was');
  assert.doesNotMatch(run.stdout, /new design/i);
  const fonts = readdirSync(join(site, 'design/fonts'));
  assert.ok(fonts.some((name) => /^Inter/.test(name)) && fonts.some((name) => /^Lora/.test(name)), fonts.join(', '));
  assert.ok(!existsSync(join(site, 'public/logos')) || readdirSync(join(site, 'public/logos')).length === 0, 'a design with no logo writes none');
  install(site);
  const page = build(site);
  assert.match(page('pages/privacy-policy'), /kn-page/);
  const settings = JSON.parse(readFileSync(join(site, 'content/settings.json'), 'utf8'));
  const lower = /<div class="kn-footer-band" data-kn-band="lower"[\s\S]*?<\/footer>/.exec(page('pages/privacy-policy'))?.[0] ?? '';
  const cell = (name) => new RegExp(`data-kn-cell="${name}"`).test(lower);
  assert.ok(!cell('a1') && !cell('b2') && cell('a2'), 'the design\'s cells');
  assert.ok(lower.includes(settings.search.publisher.name), 'the publisher\'s details, in the lower band\'s A2');
  assert.match(lower, /konzilo-consent/, 'the consent controls, there too');
  assert.match(lower, /href="\/pages\/privacy-policy\/"/, 'beside the legal pages');
  const css = readdirSync(join(site, 'dist/_astro')).filter((name) => name.endsWith('.css')).map((name) => readFileSync(join(site, 'dist/_astro', name), 'utf8')).join('\n');
  assert.match(css, /Inter/);
  assert.match(css, /Lora/);
});

test('a design whose logo cannot be written stops wire before it writes anything of the site\'s', { skip: why ?? false }, async () => {
  const site = newSite('bad-logo');
  const inputs = defaultInputs();
  mkdirSync(join(site, 'design'));
  const designFile = join(site, 'design/site.design.json');
  writeFileSync(designFile, JSON.stringify({ format: DESIGN_FORMAT, inputs, project: { name: 'Example Gardens', logo: 'missing/logo.svg' }, resolved: await resolveDesign(inputs) }, null, 2));
  const before = snapshot(site);
  const run = wire(site, '--no-install');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /logo: there is no file at missing\/logo\.svg/);
  assert.deepEqual(snapshot(site), before, 'nothing of the site\'s is written, its fonts neither');
  assert.ok(!existsSync(join(site, 'design/fonts')) && !existsSync(join(site, 'public/logos')) && !existsSync(join(site, 'vendor')));
});

test('a site whose file differs from the template is refused, naming the file, and nothing in it changes', { skip: why ?? false }, () => {
  const site = newSite('changed');
  writeFileSync(join(site, 'src/pages/404.astro'), `${readFileSync(join(site, 'src/pages/404.astro'), 'utf8')}<!-- the site's own -->\n`);
  const manifest = JSON.parse(readFileSync(join(site, 'package.json'), 'utf8'));
  const before = snapshot(site);
  const run = wire(site, '--no-install');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /src\/pages\/404\.astro/);
  assert.doesNotMatch(run.stderr, /package\.json|astro\.config\.mjs/, 'a file as new-site wrote it, its name and pins its own, is not named');
  assert.deepEqual(snapshot(site), before);
  assert.ok(!existsSync(join(site, 'design')) && !existsSync(join(site, 'vendor')));
  assert.equal(manifest.name, 'changed');
});
