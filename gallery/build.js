// Writes the gallery: node gallery/build.js [out.html]
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { galleryHtml } from './html.js';

const path = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('dist/index.html', import.meta.url));
await mkdir(dirname(path), { recursive: true });
await writeFile(path, await galleryHtml());
console.log(path);
