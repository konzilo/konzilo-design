// The one piece of Markdown the client's footer words take: a link, written `[words](address)`. The core draws
// it (footerLines), and the tool's Start page writes a link pasted from a site in this form (tool/app.js).

// The words take no brackets, and the address no space, control character or round bracket.
export const LINK = /\[([^[\]\n]+)\]\(([^\s()\x00-\x1f\x7f]+)\)/g;
// The addresses a footer's link may have in Konzilo: the web's, mail, a phone, one from the site's own root and a
// fragment. Not one a browser takes to another host, since it reads a backslash as a slash (`/\host`). Any other, such as
// `javascript:`, makes no link.
export const linkable = (address) => /^(?:https?:\/\/|mailto:|tel:|\/(?![\\/])|#)/i.test(address);

// A space of any kind, a control character or a round bracket would end an address in LINK, so each is written as its
// UTF-8 bytes, percent-encoded.
const percent = (character) => [...new TextEncoder().encode(character)].map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join('');
const addressOf = (href) => href.trim().replace(/[\s()\x00-\x1f\x7f]/g, percent);

// A link as the footer's words write it: its words on one line without brackets, and its address encoded so that LINK
// reads it back whole. Null where it makes no link: no words, no address, or an address not accepted.
export function linkMarkdown(words, href) {
  const text = String(words ?? '').replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim();
  const address = addressOf(String(href ?? ''));
  return text && address && linkable(address) ? `[${text}](${address})` : null;
}
