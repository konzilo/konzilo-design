// The pictures of the sample pages: photos of the package's own, drawn people, and invented logos, each at its place. A
// design's own photo can take any of the photos' places (own-pictures.js).

// The places a sample page has a picture.
export const PICTURE_SLOTS = Object.freeze(['hero', 'panorama', 'landscape-1', 'landscape-2', 'landscape-3', 'landscape-4', 'person-1', 'person-2', 'person-3', 'person-4']);
// Where the package's own photos are served, and what finds an address of either kind in a drawn page.
export const PICTURES_PATH = '/pictures/';
export const PICTURE_URL = /\/(?:design-)?pictures\/[a-z0-9-]+\.[a-z0-9]+/g;

// People stay drawn until a design has its own photos of them, because a stock licence clears no one's face.
function person(index, ramp) {
  const height = (640 / 600) * 1000;
  const x = [500, 470, 530, 490][index];
  const y = [0.42, 0.4, 0.44, 0.41][index];
  const shoulders = height * (y + 0.22);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="640" viewBox="0 0 1000 ${height}"><rect width="1000" height="${height}" fill="${ramp[100]}"/><circle cx="${x}" cy="${height * y}" r="${height * 0.12}" fill="${ramp[200]}"/><path d="M${x - 300} ${height + 60}C${x - 300} ${shoulders + height * 0.14} ${x - 170} ${shoulders} ${x} ${shoulders}S${x + 300} ${shoulders + height * 0.14} ${x + 300} ${height + 60}Z" fill="${ramp[200]}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * The address of the picture at each place.
 * @param {Record<number, string>} ramp The primary colour's ramp, in which the people are drawn.
 * @param {Record<string, string>} [own] The addresses of the design's own photos, by their places.
 * @returns {Record<string, string>}
 */
export const samplePictures = (ramp, own = {}) => Object.fromEntries(PICTURE_SLOTS.map((slot) => {
  const drawn = /^person-(\d)$/.exec(slot);
  return [slot, own[slot] ?? (drawn ? person(Number(drawn[1]) - 1, ramp) : `${PICTURES_PATH}${slot}.webp`)];
}));

// Each photo's size, which the core needs for the sizes it writes.
export const PICTURE_SIZES = Object.freeze({ hero: [1920, 1281], panorama: [1600, 953], landscape: [1200, 800], person: [600, 640] });

// Invented logos of made-up names, each in colours of its own, as a list of logos holds them: a design draws them in one
// colour, the text's of the band they stand on, or as their files have them. Self-contained SVG files.
const mark = (width, height, body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`)}`;
const wordmark = (x, y, size, text, fill) => `<text x="${x}" y="${y}" font-family="system-ui, sans-serif" font-size="${size}" font-weight="700" fill="${fill}">${text}</text>`;
export const SAMPLE_LOGOS = Object.freeze({
  'logo-northwind': { name: 'Northwind', width: 300, height: 80, src: mark(300, 80, `<circle cx="40" cy="40" r="26" fill="#d9572b"/>${wordmark(80, 52, 32, 'Northwind', '#23313a')}`) },
  'logo-bluebell': { name: 'Bluebell', width: 120, height: 120, src: mark(120, 120, `<rect x="10" y="10" width="100" height="100" rx="18" fill="#2d5fa8"/>${wordmark(30, 76, 40, 'BB', '#ffffff')}`) },
  'logo-ridge': { name: 'Ridge', width: 90, height: 140, src: mark(90, 140, `<path d="M45 10 80 70H10Z" fill="#3c8a4e"/>${wordmark(8, 118, 22, 'Ridge', '#1f2a24')}`) },
  'logo-halden': { name: 'Halden Press', width: 300, height: 70, src: mark(300, 70, `<rect x="8" y="14" width="42" height="42" rx="4" fill="none" stroke="#7a3f98" stroke-width="6"/>${wordmark(64, 48, 30, 'Halden Press', '#2b2233')}`) },
});
