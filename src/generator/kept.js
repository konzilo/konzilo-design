// What a design's file holds that its choices do not give, written by hand or by another program, which the tool keeps as
// it is. A document has it as `kept`:
// - `values`, by the custom property each sets, and `settings`, by the path of each, such as `header.search`;
// - `files`, the pictures those values lead to, by the paths they have there, each with the name its bytes are held by;
// - `away`, the names of the values with a picture that cannot be shown, which are in the file and nowhere else;
// - `assets`, the logos, the icon and the typefaces whose files cannot be shown, as the file names them;
// - `schema`, the address the file has as its `$schema`, and `tool`, what somebody has put under `tool` beside what the
//   tool has there, which is where Konzilo says to keep what it does not read.
// What a design's choices give is `made` here, `{ values, settings }`.

const isValue = (name) => name.startsWith('--');
/** A setting by its path, such as `header.search`. */
export const settingAt = (settings, path) => path.split('.').reduce((group, key) => (group !== null && typeof group === 'object' && Object.hasOwn(group, key) ? group[key] : undefined), settings);
const givenIn = ({ values, settings }, name) => (isValue(name) ? values[name] : settingAt(settings, name));

/** The names of all that is kept: each value's custom property, and then each setting's path. */
export const keptNames = (kept) => [...Object.keys(kept?.values ?? {}), ...Object.keys(kept?.settings ?? {})];
/** What is kept by a name. */
export const keptAt = (kept, name) => (isValue(name) ? kept.values[name] : kept.settings[name]);

// What is kept without the parts that hold nothing, or undefined where that is all of them. Pictures are kept for values.
function tidy(kept) {
  const empty = (part) => ['values', 'settings', 'away', 'assets'].includes(part) && !Object.keys(kept[part] ?? {}).length;
  const parts = Object.fromEntries(Object.entries(kept).filter(([part, held]) => held !== undefined && !empty(part)));
  return Object.keys(parts).some((part) => part !== 'files') ? parts : undefined;
}

/** What is kept but for the values and settings whose names `goes` holds for, or undefined where that is nothing. */
export function withoutKept(kept, goes) {
  const rest = (part) => Object.fromEntries(Object.entries(part ?? {}).filter(([name]) => !goes(name)));
  return tidy({ ...kept, values: rest(kept?.values), settings: rest(kept?.settings), away: kept?.away?.filter((name) => !goes(name)) });
}

/** What of it can be shown, and so is drawn and exported: all but the values with a picture away and the assets. */
export const shownOfKept = (kept) => tidy({ ...withoutKept(kept, (name) => kept?.away?.includes(name)), assets: undefined });

const plain = (family) => family.toLowerCase();
/**
 * What is kept but for the assets that a design has now, or undefined where that is nothing.
 * @param {object | undefined} kept
 * @param {{ logo?: unknown, 'logo-dark'?: unknown, icon?: unknown, typefaces?: { family: string }[] }} project The images
 *   it has, by their names, and the typefaces, by their families.
 */
export function withoutAssetsOf(kept, project) {
  if (!kept?.assets) return kept;
  const { typefaces = [], ...images } = kept.assets;
  const families = new Set((project.typefaces ?? []).map(({ family }) => plain(family)));
  const faces = typefaces.filter(({ family }) => !families.has(plain(family)));
  return tidy({ ...kept, assets: { ...Object.fromEntries(Object.entries(images).filter(([name]) => !project[name])), ...(faces.length && { typefaces: faces }) } });
}

/**
 * What is kept once the choices have changed: each value and setting whose own choices still give what they gave, since
 * what is kept stands in the place of that.
 * @param {object | undefined} kept What was kept before the change.
 * @param {{ values: object, settings: object }} before What the choices gave then.
 * @param {{ values: object, settings: object }} after What they give now.
 */
export const stillKept = (kept, before, after) => withoutKept(kept, (name) => givenIn(before, name) !== givenIn(after, name));

/** What the choices give, with what is kept in its place. */
export function withKept({ values, settings }, kept) {
  const own = Object.entries(kept?.settings ?? {});
  const all = own.length ? structuredClone(settings) : settings;
  for (const [path, value] of own) {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((group, key) => group[key] ??= {}, all)[last] = value;
  }
  return { values: { ...values, ...kept?.values }, settings: all };
}
