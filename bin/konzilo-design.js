#!/usr/bin/env node
// The tool's command. Without a command's name it opens the tool: on the design named, or on Konzilo's default design.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const usage = `Usage: konzilo-design [<design>] [--port N] [--no-open]
       konzilo-design tool --status
       konzilo-design tool --stop [<design>]
       konzilo-design export <design> [-o out.zip]
       konzilo-design presentation <design> [-o out.zip]
       konzilo-design design-md <design> [-o out.zip|out.md]
       konzilo-design check <design>
       konzilo-design resolve <design>
       konzilo-design --version`;
const misused = () => new Error(usage);
// What a command gives goes to the output, and what it tells of on the way beside it, so that the one can be used without
// the other. A design may hold a name or a value with what a terminal would act on, and none of that is written.
const plain = (text) => text.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, ' ');
const say = (text) => process.stdout.write(`${plain(text)}\n`);
const tell = (text) => process.stderr.write(`${plain(text)}\n`);

const isZipped = (path) => extname(path).toLowerCase() === '.zip';
// What a person does about a design whose file is to be written anew.
const anew = (path) => (isZipped(path) ? `Open it, save the design and export it again: konzilo-design ${path}` : `Run: konzilo-design resolve ${path}`);

// What a design has that its choices do not give, a line for each.
const linesOf = (kept, names, at) => names.map((name) => `- ${name}: ${String(at(kept, name)).replaceAll('\n', ' ')}`).join('\n');
const several = (names) => (names.length === 1 ? '1 value is' : `${names.length} values are`);

// Tells what a design's file holds and the command could not use, and what became of it: words for one thing and for
// several, of what stays in the file and, where that is another matter, of what does not.
async function tellNotes(notes, kept, lost = kept) {
  const { toldOf } = await import('../src/design-file/notes.js');
  if (notes.length) tell(toldOf(notes, { kept, lost }).join('\n'));
}
const notIn = (what) => [`It is not in ${what}.`, `They are not in ${what}.`];

// The design a command is given, and where its output goes, where it takes that.
function given(args, { output = false } = {}) {
  const [path, flag, target, ...more] = args;
  if (!path || path.startsWith('-') || more.length || (flag !== undefined && !(output && flag === '-o' && target))) throw misused();
  return { path, target };
}

async function tool(args) {
  const rest = [...args];
  let designFile, port, open = true, action = 'open';
  while (rest.length) {
    const value = rest.shift();
    if (value === '--no-open') open = false;
    else if (value === '--status' || value === '--stop') {
      if (action !== 'open') throw misused();
      action = value.slice(2);
    } else if (value === '--port') {
      const number = rest.shift();
      if (!/^\d+$/.test(number || '') || Number(number) < 1 || Number(number) > 65535) throw new Error('Port must be an integer from 1 to 65535.');
      port = Number(number);
    } else if (value.startsWith('-') || designFile !== undefined) throw misused();
    else designFile = value;
  }
  if (action !== 'open' && (port !== undefined || !open || (action === 'status' && designFile !== undefined))) throw misused();
  const launcher = await import('../tool/launch.js');
  const named = (path) => path ?? 'a design that is not saved yet';
  if (action === 'status') {
    const running = await launcher.tools();
    const windows = (count) => `${count} window${count === 1 ? '' : 's'}`;
    say(running.length ? running.map((one) => `${one.url}  ${windows(one.windows)}  ${named(one.path)}\n  since ${one.started}, log ${one.log}`).join('\n') : 'No design tool is running.');
  } else if (action === 'stop') {
    const stopped = await launcher.stop({ designFile });
    if (stopped.length) say(stopped.map((path) => `Stopped: ${named(path)}`).join('\n'));
    else {
      say(designFile === undefined ? 'No design tool is running.' : `No design tool has ${await launcher.canonical(designFile)} open.`);
      if (designFile !== undefined) process.exitCode = 1;
    }
  } else {
    const opened = await launcher.launch({ designFile, port, open });
    const what = opened.path === null ? 'Konzilo’s default design, which you save where you want it' : `${opened.created ? 'New design' : 'Design'}: ${opened.path}`;
    const how = opened.joined ? 'The tool already had it open.' : opened.replaced ? 'The tool was started again, since its code has changed.' : `It stops ${launcher.IDLE / 1000} seconds after its last window closes, or with: konzilo-design tool --stop`;
    say(`Konzilo design tool: ${opened.url}\n${what}\n${how}`);
    if (!opened.opened) tell(`No browser could be opened. Open ${opened.url} yourself.`);
  }
}

const COMMANDS = {
  tool,
  async export(args) {
    const { path, target } = given(args, { output: true });
    const [{ exportName, openFile }, { exportZip }] = await Promise.all([import('../tool/design.js'), import('../src/design-file/index.js')]);
    const { inputs, project, kept, notes } = await openFile(path);
    const zip = target ?? join(dirname(path), exportName(project, path));
    await writeFile(zip, exportZip({ inputs, project, kept }));
    await tellNotes(notes, notIn('the export'));
    say(`${zip}\nGive it to a site with: konzilo design import ${basename(zip)}`);
  },
  async presentation(args) {
    const { path, target } = given(args, { output: true });
    const { createPresentation } = await import('../tool/presentation.js');
    const made = await createPresentation(path, target);
    await tellNotes(made.notes, notIn('the presentation'));
    say(made.path);
  },
  async 'design-md'(args) {
    const { path, target } = given(args, { output: true });
    const { writeDesignMd } = await import('../tool/design-md.js');
    const made = await writeDesignMd(path, target);
    await tellNotes(made.notes, notIn('DESIGN.md'));
    say(made.path);
  },
  async check(args) {
    const { path } = given(args);
    const [{ openFile }, { judgeDesign, savedDesign, writtenIn }, { keptAt, keptNames }] = await Promise.all([import('../tool/design.js'), import('../src/design-file/index.js'), import('../src/generator/kept.js')]);
    const { inputs, project, kept, placed, notes, brought } = await openFile(path);
    if (brought) throw new Error(`An older version of the tool wrote this file, so Konzilo cannot take it in yet. ${anew(path)}`);
    const file = writtenIn(await readFile(path));
    judgeDesign(file);
    if (notes.length) throw new Error(notes.map(({ words }) => words).join('\n'));
    const { design } = savedDesign({ inputs, project, kept }, placed);
    const { values, settings } = file;
    if (!isDeepStrictEqual({ values: design.values, settings: design.settings }, { values, settings })) throw new Error(`The design’s values are not those that its choices give. ${anew(path)}`);
    const names = keptNames(kept);
    if (!names.length) return say(`${path} is a design for Konzilo ${design.konzilo}, with the values that its choices give.`);
    const how = isZipped(path) ? `open it, choose Reset beside it on the page Start, and export the design again: konzilo-design ${path}` : `take it out of the file and run: konzilo-design resolve ${path}`;
    say(`${path} is a design for Konzilo ${design.konzilo}. ${several(names)} its own, and not made from its choices:\n${linesOf(kept, names, keptAt)}\nTo have one made from the choices, ${how}`);
  },
  async resolve(args) {
    const { path } = given(args);
    if (isZipped(path)) throw new Error(`${path} is an exported zip, which is not changed in place. ${anew(path)}`);
    const [{ openFile, saveFile }, { fitRolesToFaces }, { keptAt, keptNames }, { backUp, backupPath }] = await Promise.all([import('../tool/design.js'), import('../src/generator/index.js'), import('../src/generator/kept.js'), import('../src/cli/backup.js')]);
    const { inputs, project, kept, placed, notes } = await openFile(path);
    const fitted = fitRolesToFaces(inputs, project.typefaces);
    await saveFile(path, { inputs, project, kept }, { placed, beforeWrite: () => backUp(path) });
    const was = `the file as it was is in ${basename(backupPath(path))}.`;
    await tellNotes(notes, ['The file still names it.', 'The file still names them.'], [`It is no longer in the file; ${was}`, `They are no longer in the file; ${was}`]);
    const names = keptNames(kept);
    if (names.length) say(`${several(names)} the design’s own, and not made from its choices:\n${linesOf(kept, names, keptAt)}\nTo have one made from the choices, take it out of the file and run this again.`);
    if (fitted.length) say(`The type roles keep only what their typefaces have:\n${fitted.map((line) => `- ${line}.`).join('\n')}`);
  },
};

async function version() {
  const [{ version: own }, { runningRelease }] = await Promise.all([readFile(new URL('../package.json', import.meta.url), 'utf8').then(JSON.parse), import('../core/src/design/steps.js')]);
  say(`${own} (for Konzilo ${runningRelease()})`);
}

try {
  const [first, ...rest] = process.argv.slice(2);
  if (first === '--version') await version();
  else if (first === '--help' || first === '-h') say(usage);
  else if (Object.hasOwn(COMMANDS, first ?? '')) await COMMANDS[first](rest);
  // A design may be named at once. A word that is neither a command nor a file is most likely a command misspelled.
  else if (first === undefined || first.startsWith('-') || /[./\\]/.test(first) || existsSync(first)) await tool(process.argv.slice(2));
  else throw misused();
} catch (error) {
  tell(error.code === 'ENOENT' ? `No such file: ${relative('', error.path) || error.path}` : error.message);
  process.exitCode = 1;
}
