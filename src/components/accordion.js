// Astro renders slotted items first. Group their native details on the server,
// so callers can compose AccordionItem slots without passing an instance name.
export function groupAccordion(markup, name) {
  return markup.replace(/<details\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi, (tag) => {
    if (!/\bclass=(?:"[^"]*\bkn-accordion-item\b[^"]*"|'[^']*\bkn-accordion-item\b[^']*')/.test(tag)) return tag;
    const clean = tag.replace(/\sname=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    return name ? clean.replace(/>$/, ` name="${name}">`) : clean;
  });
}

// The questions an Accordion with `faq` draws, as the JSON-LD of an FAQPage: each item with a question a `Question`, its
// answer's text or HTML its `acceptedAnswer`'s `text`, every `<` written `\u003c` so that no answer ends the script; ''
// where no item has a question. The Accordion writes it as the Konzilo core's mark of a template's questions,
// `data-konzilo-questions`, which the core takes into the page's one FAQPage and which is a plain FAQPage on a page
// without the core (docs/spec/directives.md, accordion). The core's own Questions leaves out an item without a question
// the same way.
export function faqPageScript(items = []) {
  const asked = items.filter(({ question }) => String(question ?? '').trim() !== '');
  if (asked.length === 0) return '';
  const mainEntity = asked.map(({ question, answer }) => ({ '@type': 'Question', name: String(question).trim(), acceptedAnswer: { '@type': 'Answer', text: String(answer ?? '') } }));
  return JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity }).replace(/</g, '\\u003c');
}
