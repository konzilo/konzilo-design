import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_DESIGN } from '../node_modules/@konzilo/core/src/design/whole.js';
import { galleryHtml } from '../gallery/html.js';
import { CATALOGUE } from '../src/samples/catalogue.js';

test('the gallery is one page with every component Konzilo draws, in its default design, and asks for nothing', async () => {
  const html = await galleryHtml();
  const markup = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
  for (const [page, specimens] of Object.entries(CATALOGUE)) {
    assert.ok(markup.includes(`href="#${page}"`) && markup.includes(`id="${page}"`), page);
    for (const id of specimens) assert.ok(markup.includes(`data-specimen="${id}"`), id);
  }
  assert.deepEqual([...markup.matchAll(/ (?:src|poster)="([^"]{0,60})/g)].map(([, address]) => address).filter((address) => !address.startsWith('data:')), []);
  assert.ok(html.includes(`--kz-type-base: ${DEFAULT_DESIGN.values['--kz-type-base']};`));
  assert.equal([...markup.matchAll(/<main\b/g)].length, 1);
});
