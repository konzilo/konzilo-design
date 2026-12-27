import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { derive, defaultInputs, sizeAt, windowShare, validateInputs, fluid } from '../src/generator/index.js';
import { designOf } from '../src/generator/design.js';
import { designCss, wholeDesign } from '../node_modules/@konzilo/core/src/design/index.js';

const inputs = (type = {}) => ({ 'brand-colors': { primary: '#168b83' }, type });
const near = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} against ${expected}`);

test('a size is the body size times the base to the power of its step, at every width', () => {
  const scale = { breakpoints: { min: 390, max: 1440 }, ratio: { min: 1.067, max: 1.125 }, 'body-size': { min: 17, max: 19 } };
  near(sizeAt(scale, 10, 390), 17 * 1.067 ** 10, 1e-9, 'at the left breakpoint');
  near(sizeAt(scale, 10, 915), 18 * 1.096 ** 10, 1e-9, 'halfway');
  near(sizeAt(scale, 10, 1440), 19 * 1.125 ** 10, 1e-9, 'at the right breakpoint');
  assert.equal(sizeAt(scale, 10, 320), sizeAt(scale, 10, 390), 'fixed below the left breakpoint');
  assert.equal(sizeAt(scale, 10, 1920), sizeAt(scale, 10, 1440), 'fixed above the right breakpoint');
  assert.equal(sizeAt(scale, 0, 915), 18, 'the body size is step 0');
  assert.equal(sizeAt({ ...scale, ratio: { min: 1.5, max: 1.5 } }, -20, 915), 12, 'no text below 12 px');
});

test('two breakpoints on one width change the scale at once, there', () => {
  const scale = { breakpoints: { min: 768, max: 768 }, ratio: { min: 1.067, max: 1.25 }, 'body-size': { min: 17, max: 19 } };
  assert.equal(windowShare(scale, 767), 0);
  assert.equal(windowShare(scale, 768), 1);
  near(sizeAt(scale, 3, 767), 17 * 1.067 ** 3, 1e-9, 'below');
  near(sizeAt(scale, 3, 768), 19 * 1.25 ** 3, 1e-9, 'there');
  assert.equal(fluid(10, 20, 768, 768), 'clamp(0.625rem, -478.75rem + 1000vw, 1.25rem)');
});

test('a new design has its breakpoints at 390 and 1440 px, and they stay on the line in order', () => {
  assert.deepEqual(defaultInputs().type.breakpoints, { min: 390, max: 1440 });
  assert.deepEqual(derive(inputs())['type-scale'].breakpoints, { min: 390, max: 1440 });
  assert.throws(() => derive(inputs({ breakpoints: { min: 1000, max: 900 } })), /min must not be above max/);
  assert.equal(derive(inputs({ breakpoints: { min: 900, max: 900 } }))['type-scale'].breakpoints.min, 900);
  assert.throws(() => validateInputs(inputs({ breakpoints: { min: 319 } })));
  assert.throws(() => validateInputs(inputs({ breakpoints: { max: 1921 } })));
});

test('a browser renders the size that the tool says, in the design it writes', { timeout: 60000 }, async () => {
  const browser = await chromium.launch();
  try {
    const styles = ['display', 'heading-1', 'heading-3', 'body', 'label'];
    const body = styles.map((style) => `<p data-style="${style}" style="font-size: var(--kz-type-${style}-size)">x</p>`).join('');
    const read = () => Object.fromEntries([...document.querySelectorAll('[data-style]')].map((node) => [node.dataset.style, parseFloat(getComputedStyle(node).fontSize)]));
    for (const type of [{}, { ratio: { min: 1.125, max: 1.25 }, breakpoints: { min: 690, max: 1440 } }, { ratio: { min: 1.067, max: 1.25 }, breakpoints: { min: 768, max: 768 } }]) {
      const resolved = derive(inputs(type));
      const css = designCss(wholeDesign(designOf({ inputs: inputs(type), project: {} })));
      for (const width of [320, 390, 767, 768, 1024, 1440, 1920]) {
        const page = await browser.newPage({ viewport: { width, height: 600 } });
        await page.setContent(`<!doctype html><style>${css}</style>${body}`);
        const curve = await page.evaluate(read);
        await page.close();
        for (const style of styles) {
          near(curve[style], sizeAt(resolved['type-scale'], resolved.type[style].step, width), 0.05, `${style} at ${width} in ${JSON.stringify(type)}`);
        }
      }
    }
  } finally {
    await browser.close();
  }
});
