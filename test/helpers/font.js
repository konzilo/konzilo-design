// A WOFF2 file that says what a test needs and draws nothing: a name, a weight, a slope and the axes it is given.
import { brotliCompressSync } from 'node:zlib';

const u16 = (...values) => Buffer.concat(values.map((value) => { const bytes = Buffer.alloc(2); bytes.writeUInt16BE(value); return bytes; }));
const base128 = (value) => Buffer.from(value < 128 ? [value] : value < 16384 ? [0x80 | (value >> 7), value & 0x7f] : [0x80 | (value >> 14), 0x80 | ((value >> 7) & 0x7f), value & 0x7f]);

function nameTable(family) {
  const words = Buffer.from(family, 'utf16le').swap16();
  return Buffer.concat([u16(0, 1, 18, 3, 1, 0x409, 1, words.length, 0), words]);
}
function fvarTable(axes) {
  const records = Object.entries(axes).map(([tag, values]) => {
    const record = Buffer.alloc(20);
    record.write(tag, 'latin1');
    values.forEach((value, index) => record.writeInt32BE(Math.round(value * 65536), 4 + index * 4));
    return record;
  });
  return Buffer.concat([u16(1, 0, 16, 2, records.length, 20, 0, 0), ...records]);
}

export function fontFile({ family = 'Own', weight = 400, italic = false, axes }) {
  const os2 = Buffer.alloc(96);
  os2.writeUInt16BE(weight, 4);
  os2.writeUInt16BE(5, 6);
  os2.writeUInt16BE(italic ? 1 : 64, 62);
  const tables = [[6, os2], [1, Buffer.alloc(54)], [5, nameTable(family)], [7, Buffer.alloc(32)], ...(axes ? [[47, fvarTable(axes)]] : [])];
  const directory = Buffer.concat(tables.flatMap(([flag, table]) => [Buffer.from([flag]), base128(table.length)]));
  const stream = brotliCompressSync(Buffer.concat(tables.map(([, table]) => table)));
  const header = Buffer.alloc(48);
  header.write('wOF2\0\x01\0\0', 'latin1');
  header.writeUInt32BE(48 + directory.length + stream.length, 8);
  header.writeUInt16BE(tables.length, 12);
  header.writeUInt32BE(stream.length, 20);
  return Buffer.concat([header, directory, stream]);
}
