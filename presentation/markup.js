// HTML written in template strings, with every value escaped but HTML written so itself.
class Html {
  constructor(text) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}
const escape = (text) => text.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const written = (value) => {
  if (value === undefined || value === null || value === false) return '';
  if (Array.isArray(value)) return value.map(written).join('');
  return value instanceof Html ? value.text : escape(String(value));
};
/** Markup that is HTML already, such as what the core has drawn. */
export const raw = (text) => new Html(text);
/** Nothing, `false` included, writes nothing, and a list its items. */
export const html = (strings, ...values) => new Html(strings.reduce((text, string, index) => text + written(values[index - 1]) + string));
