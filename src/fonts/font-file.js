// What a typeface's WOFF2 file says of itself: its family, its weights, its axes and what else it can do. A WOFF2 file is
// a table directory and one Brotli stream with the tables one after another (WOFF File Format 2.0, 5 and 6). Only the
// outlines and their widths are stored transformed, and nothing here needs those.
import { brotliDecompressSync } from 'node:zlib';

// The tags a directory entry names by their index, its flags' low six bits (WOFF2, 5.1, the known table tags).
const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ',
  'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC',
  'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat',
  'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat',
  'Sill'];
// Far above the largest typeface, and far below what would fill a computer's memory.
const MOST_UNPACKED = 200_000_000;

// What a file is that is no WOFF2, by how it begins.
const OTHERS = [
  [/^(?:\0\x01\0\0|true)/, 'a TrueType font'], [/^OTTO/, 'an OpenType font'], [/^wOFF/, 'an older WOFF font'], [/^ttcf/, 'a collection of fonts'],
];

function tablesOf(file) {
  let at = 48;
  const base128 = () => {
    let value = 0;
    for (let count = 0; count < 5; count += 1) {
      const byte = file.readUInt8(at++);
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new RangeError('a length of more than five bytes');
  };
  const entries = [];
  for (let count = file.readUInt16BE(12); count > 0; count -= 1) {
    const flags = file.readUInt8(at++);
    let tag = KNOWN[flags & 0x3f];
    if ((flags & 0x3f) === 0x3f) {
      tag = file.toString('latin1', at, at + 4);
      at += 4;
    }
    // glyf and loca are transformed at version 0 and not at 3; every other table at any version but 0.
    const transformed = ['glyf', 'loca'].includes(tag) ? flags >> 6 !== 3 : flags >> 6 !== 0;
    const length = base128();
    entries.push({ tag, transformed, length: transformed ? base128() : length });
  }
  const data = brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20)), { maxOutputLength: MOST_UNPACKED });
  const tables = new Map();
  let offset = 0;
  for (const { tag, transformed, length } of entries) {
    if (!transformed) tables.set(tag, data.subarray(offset, offset + length));
    offset += length;
  }
  if (offset !== data.length) throw new RangeError(`the tables take ${offset} bytes of the stream's ${data.length}`);
  return tables;
}

// The font's own names by their number, in English where it has them so.
function namesOf(table) {
  const strings = table.readUInt16BE(4);
  const found = new Map();
  for (let record = 0; record < table.readUInt16BE(2); record += 1) {
    const at = 6 + record * 12;
    const [platform, , language, id, length, offset] = [0, 2, 4, 6, 8, 10].map((field) => table.readUInt16BE(at + field));
    const bytes = table.subarray(strings + offset, strings + offset + length);
    const rank = platform === 3 && language === 0x409 ? 3 : platform === 1 && language === 0 ? 2 : platform === 3 || platform === 0 ? 1 : 0;
    if (rank <= (found.get(id)?.rank ?? 0)) continue;
    found.set(id, { rank, words: platform === 1 ? bytes.toString('latin1') : new TextDecoder('utf-16be').decode(bytes) });
  }
  return (id) => found.get(id)?.words.replaceAll('\0', '').trim() ?? '';
}

const fixed = (table, at) => Math.round(table.readInt32BE(at) / 65536 * 1000) / 1000;
function axesOf(table) {
  if (!table) return {};
  const [first, , count, size] = [4, 6, 8, 10].map((at) => table.readUInt16BE(at));
  return Object.fromEntries(Array.from({ length: count }, (_, index) => {
    const at = first + index * size;
    return [table.toString('latin1', at, at + 4), [fixed(table, at + 4), fixed(table, at + 8), fixed(table, at + 12)]];
  }));
}

// The features the font offers, and the sets of alternate letters among them, each with the name its maker gave it.
function featuresOf(table, name) {
  if (!table) return { features: [], sets: [] };
  const list = table.readUInt16BE(6);
  const [tags, sets] = [new Set(), new Map()];
  for (let record = 0; record < table.readUInt16BE(list); record += 1) {
    const at = list + 2 + record * 6;
    const tag = table.toString('latin1', at, at + 4);
    tags.add(tag);
    if (!/^ss\d\d$/.test(tag)) continue;
    const feature = list + table.readUInt16BE(at + 4);
    const params = table.readUInt16BE(feature);
    sets.set(tag, (params && name(table.readUInt16BE(feature + params + 2))) || sets.get(tag) || '');
  }
  return { features: [...tags].sort(), sets: [...sets].sort(([one], [other]) => (one < other ? -1 : 1)) };
}

/**
 * What a WOFF2 file says of the typeface in it. Throws, in words for whoever chose the file, where it is none.
 * @param {Buffer} bytes
 * @param {string} name The file's name, for the words.
 * @returns {{ family: string, italic: boolean, weight: number, axes: Record<string, [number, number, number]>, sets: [string, string][], features: string[], kind: 'sans-serif' | 'serif' | 'monospace' }}
 *   Its family's name; whether it is an italic; the one weight of a font that is not variable; each axis of one that is,
 *   as its least, usual and greatest value; the sets of alternate letters, each with its name; every feature; and what
 *   kind of typeface it seems to be, a guess for whoever adds it to put right, since many fonts do not say.
 */
export function fontFacts(bytes, name) {
  const begins = bytes.toString('latin1', 0, 4);
  if (begins !== 'wOF2') {
    const other = OTHERS.find(([pattern]) => pattern.test(begins))?.[1];
    throw new Error(other
      ? `${name} is ${other}. The tool takes WOFF2, the kind of file that websites use. Get the typeface’s web fonts from where you got it, and choose its .woff2 files.`
      : `${name} is no WOFF2 font. Choose the typeface’s .woff2 files.`);
  }
  if (bytes.toString('latin1', 4, 8) === 'ttcf') throw new Error(`${name} holds several fonts in one file, which no website can use. Choose a file for each.`);
  try {
    if (bytes.readUInt32BE(8) !== bytes.length) throw new RangeError('another length than it says');
    const tables = tablesOf(bytes);
    const [names, os2, head, post] = ['name', 'OS/2', 'head', 'post'].map((tag) => tables.get(tag));
    const called = namesOf(names);
    const axes = axesOf(tables.get('fvar'));
    // A variable font's file often says so in the family's name, which is no part of it.
    const family = (called(16) || called(1)).replace(/ (?:VF|Var|Variable)$/, '');
    const serif = os2[32] === 2 && os2[33] >= 2 && os2[33] <= 10;
    const kind = post?.readUInt32BE(12) || /\bmono\b/i.test(family) ? 'monospace' : serif || (/\b(?:serif|slab)\b/i.test(family) && !/\bsans\b/i.test(family)) ? 'serif' : 'sans-serif';
    return {
      family, kind, italic: Boolean(os2.readUInt16BE(62) & 1 || head.readUInt16BE(44) & 2), weight: os2.readUInt16BE(4),
      axes, ...featuresOf(tables.get('GSUB'), called),
    };
  } catch {
    throw new Error(`${name} is cut short or damaged, so it cannot be used. Get the file again from where you got it.`);
  }
}
