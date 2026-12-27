// What whoever opens a design is told of what its file holds and the tool cannot show. A note is `{ words, lost }`: what
// is wrong, in whole sentences, and `lost` where the tool cannot even keep it in the file. What becomes of it depends on
// what is done with the design, so each that tells of it gives the ends, for one thing and for several.

/** In a window, which shows the design and saves it at the next change. */
export const IN_WINDOW = Object.freeze({
  kept: ['The design is shown without it, and its file goes on naming it.', 'The design is shown without them, and its file goes on naming them.'],
  lost: ['The design is shown without it, and saved without it at the next change.', 'The design is shown without them, and saved without them at the next change.'],
});

/**
 * Notes as they are told, a line for each and one for what becomes of what they are about.
 * @param {{ words: string, lost?: boolean }[]} notes
 * @param {{ kept: [string, string], lost: [string, string] }} ends What becomes of what stays in the file, and of what
 *   does not: of one thing, and of several. The same for both is said once.
 */
export function toldOf(notes, { kept, lost }) {
  const told = (some, [one, several]) => (some.length ? [...some.map(({ words }) => words), some.length === 1 ? one : several] : []);
  if (kept === lost) return told(notes, kept);
  return [...told(notes.filter((note) => !note.lost), kept), ...told(notes.filter((note) => note.lost), lost)];
}
