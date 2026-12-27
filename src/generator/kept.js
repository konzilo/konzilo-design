// The values and the settings that a design holds and no choice gives, written by hand or by another program, which the
// tool keeps as they are. A document has them as `kept`: `values`, by the custom property each sets; `settings`, by the
// path of each, such as `header.search`; and `files`, the pictures those values lead to, by the paths they have there,
// each with the name its bytes are held by. What a design's choices give is `made` here, `{ values, settings }`.

const isValue = (name) => name.startsWith('--');
/** A setting by its path, such as `header.search`. */
export const settingAt = (settings, path) => path.split('.').reduce((group, key) => group?.[key], settings);
const givenIn = ({ values, settings }, name) => (isValue(name) ? values[name] : settingAt(settings, name));

/** The names of all that is kept: each value's custom property, and then each setting's path. */
export const keptNames = (kept) => [...Object.keys(kept?.values ?? {}), ...Object.keys(kept?.settings ?? {})];
/** What is kept by a name. */
export const keptAt = (kept, name) => (isValue(name) ? kept.values[name] : kept.settings[name]);

/** What is kept but for the names that `goes` holds for, or undefined where that is nothing. */
export function withoutKept(kept, goes) {
  const rest = (part) => Object.fromEntries(Object.entries(part ?? {}).filter(([name]) => !goes(name)));
  const [values, settings] = [rest(kept?.values), rest(kept?.settings)];
  if (!Object.keys(values).length && !Object.keys(settings).length) return undefined;
  return { ...(Object.keys(values).length && { values }), ...(Object.keys(settings).length && { settings }), ...(kept.files && { files: kept.files }) };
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
