// A typeface of one's own in a design: made of the WOFF2 files and the licence that whoever makes the design has, and
// used as one of the library's. The document names each file by what is in it, and the files are held here while the tool
// runs, so that a step back in the tool brings a typeface back without its bytes going to and fro. Nothing of one leaves
// the machine but in what is written for whoever makes the design.
import { createHash } from 'node:crypto';
import { SYSTEM_MONOSPACE, SYSTEM_SERIF } from '../generator/defaults.js';
import { faceOf } from './catalog.js';
import { fontFacts } from './font-file.js';

const held = new Map();

/** Holds a file, and gives the name to ask for it by. */
export function keep(bytes) {
  const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
  held.set(id, bytes);
  return id;
}
/** The file held by a name, or null. */
export const fileHeld = (id) => held.get(id) ?? null;

// What stands in for the typeface until it has come. A stack without one gets the system's sans-serif by itself.
const STANDS_IN = { serif: `, ${SYSTEM_SERIF}`, monospace: `, ${SYSTEM_MONOSPACE}`, 'sans-serif': '' };
export const KINDS = Object.freeze(Object.keys(STANDS_IN));
// The words CSS has for a kind of typeface, which are nobody's name.
const GENERIC = /^(?:serif|sans-serif|monospace|cursive|fantasy|math|emoji|fangsong|system-ui|ui-[a-z-]+|inherit|initial|unset|revert(?:-layer)?|default)$/i;

function nameOf(given) {
  const family = String(given ?? '').trim().replace(/\s+/g, ' ');
  if (!family) throw new Error('Give the typeface a name, which is how the design names it.');
  if (/["\\<,;{}\u0000-\u001f\u007f]/.test(family) || family.length > 80) throw new Error(`The typeface’s name cannot hold a quotation mark, a comma, a semicolon, a bracket or a backslash, or be longer than 80 characters: ${family}`);
  if (GENERIC.test(family)) throw new Error(`${family} is what CSS calls a whole kind of typefaces. Give this one another name.`);
  return family;
}

const span = (values, unit = '') => [...new Set(values)].map((value) => `${value}${unit}`).join(' ');

// The rules a browser needs for each pair of an upright and its italic, the lightest first.
function pairs(fonts) {
  const read = fonts.map(({ id, name }) => {
    const bytes = fileHeld(id);
    if (!bytes) throw new Error(`The tool no longer has the file ${name}. Choose it again.`);
    const { axes, weight, italic } = fontFacts(bytes, name);
    const range = (tag) => axes[tag] && [axes[tag][0], axes[tag][2]];
    return { file: { id, name }, italic, weight: span(range('wght') ?? [weight]), stretch: range('wdth') && span(range('wdth'), '%'), slant: range('slnt') && span(range('slnt').map((value) => -value || 0).sort((one, other) => one - other), 'deg') };
  });
  const same = (one, other) => one.weight === other.weight && one.stretch === other.stretch;
  const [uprights, italics] = [read.filter(({ italic }) => !italic), read.filter(({ italic }) => italic)];
  for (const [list, words] of [[uprights, 'upright'], [italics, 'italic']]) {
    for (const [index, one] of list.entries()) {
      const twin = list.slice(0, index).find((other) => same(one, other));
      if (twin) throw new Error(`${twin.file.name} and ${one.file.name} are both the ${words} of weight ${one.weight}. Choose one of them.`);
    }
  }
  // A variable upright and its one italic go together whatever each says of its weights.
  const alone = uprights.length === 1 && italics.length === 1 && [...uprights, ...italics].some(({ weight }) => weight.includes(' '));
  const lone = italics.find((one) => !alone && !uprights.some((other) => same(one, other)));
  if (lone) throw new Error(`${lone.file.name} is an italic of weight ${lone.weight}, and there is no upright of that weight. Add it, or leave this one out.`);
  return uprights.sort((one, other) => parseInt(one.weight, 10) - parseInt(other.weight, 10)).map(({ file, weight, stretch, slant }) => {
    const italic = alone ? italics[0] : italics.find((other) => same({ weight, stretch }, other));
    return { weight, ...(stretch && { stretch }), ...(slant && !italic && { slant }), upright: file, ...(italic && { italic: italic.file }) };
  });
}

/**
 * A typeface of one's own, as a document has it. Throws, in words for whoever adds it, where something is missing or does
 * not go together.
 * @param {{ family: string, kind?: string, licence: string, fonts: { id: string, name: string }[] }} given The name the
 *   design has for it; what kind of typeface stands in for it; the words of its licence; and its files, held already.
 * @param {{ others?: object[], opened?: boolean }} [options] `others`, those the design has already; `opened`, that a
 *   design names it, which may have a typeface of its own by a name in the library.
 * @returns {object} `family`, `value`, `axes` and `sets`, as a typeface of the library has them; `weights`, where it has
 *   a file for each; `fonts`, for the rules a browser needs; and `license`, the file with its licence.
 */
export function typefaceFrom({ family: called, kind = 'sans-serif', licence, fonts }, { others = [], opened = false } = {}) {
  if (!fonts?.length) throw new Error('Choose the typeface’s .woff2 files.');
  const family = nameOf(called);
  const [taken, shipped] = [faceOf(`"${family}"`, others), faceOf(`"${family}"`)];
  if (taken && taken !== shipped) throw new Error(`The design has a typeface called ${taken.family} already. Remove that one first, or give this one another name.`);
  if (shipped && !opened) throw new Error(`${shipped.family} is in the tool already, so choose it in the list. Give a typeface of your own another name.`);
  if (!String(licence ?? '').trim()) throw new Error('A typeface needs its licence, which goes with it to every site that uses the design. Choose its file, or paste its words.');
  const made = pairs(fonts);
  const { axes: { ital, ...axes }, sets } = fontFacts(fileHeld(made[0].upright.id), made[0].upright.name);
  const single = made.length > 1 ? made.map(({ weight }) => parseInt(weight, 10)) : undefined;
  return {
    family, value: `"${family}"${STANDS_IN[kind] ?? ''}`,
    axes: single ? { ...axes, wght: [single[0], single.reduce((best, one) => (Math.abs(one - 400) < Math.abs(best - 400) ? one : best)), single.at(-1)] } : axes,
    sets, ...(single && { weights: [...new Set(single)] }), fonts: made, license: keep(Buffer.from(licence)),
  };
}

const lowerCase = (family) => family.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'typeface';
/** Every file of a typeface of one's own, `{ id, name }`, by names that a design may have. */
export const filesOfOwn = ({ family, fonts, license }) => [
  ...fonts.flatMap(({ upright, italic }) => [upright, ...(italic ? [italic] : [])]).map(({ id, name }) => ({ id, name: `${name.replace(/\.woff2$/i, '').normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[.-]+/, '').slice(0, 80) || 'typeface'}.woff2` })),
  { id: license, name: `LICENSE-${lowerCase(family)}.txt` },
];
