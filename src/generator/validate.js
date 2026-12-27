import schema from '../../schema/choices.schema.json' with { type: 'json' };

// Validates the deliberately small JSON Schema vocabulary used by this schema.
// This is not a general-purpose JSON Schema implementation.
function validate(value, rule, path) {
  if (rule.$ref) return validate(value, schema.$defs[rule.$ref.split('/').at(-1)], path);
  const fail = (message) => { throw new TypeError(`${path}: ${message}`); };
  if (rule.const !== undefined && value !== rule.const) fail(`expected ${JSON.stringify(rule.const)}`);
  if (rule.enum && !rule.enum.includes(value)) fail('unsupported value');
  const type = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  if (rule.type && !(Array.isArray(rule.type) ? rule.type : [rule.type]).some((t) => t === type || (t === 'integer' && Number.isInteger(value)))) fail(`expected ${rule.type}`);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail('expected a finite number');
    if (value < (rule.minimum ?? -Infinity) || value > (rule.maximum ?? Infinity)) fail('out of range');
  }
  if (typeof value === 'string') {
    if (value.length < (rule.minLength ?? 0)) fail('empty value');
    if (rule.pattern && !new RegExp(rule.pattern).test(value)) fail('invalid format');
  }
  if (type === 'array' && rule.items) value.forEach((item, index) => validate(item, rule.items, `${path}[${index}]`));
  if (type === 'object') {
    for (const key of rule.required ?? []) if (!Object.hasOwn(value, key)) fail(`missing ${key}`);
    for (const [key, v] of Object.entries(value)) {
      if (Object.hasOwn(rule.properties ?? {}, key)) validate(v, rule.properties[key], `${path}.${key}`);
      else if (rule.additionalProperties === false) fail(`unknown property ${key}`);
      else if (typeof rule.additionalProperties === 'object') validate(v, rule.additionalProperties, `${path}.${key}`);
    }
    for (const [key, required] of Object.entries(rule.dependentRequired ?? {})) {
      if (Object.hasOwn(value, key)) for (const other of required) if (!Object.hasOwn(value, other)) fail(`${key} requires ${other}`);
    }
  }
}

// What a person writes in the tool in words of their own, and so can write wrong, each with what is told of it. Any
// other choice is made by a control, which gives what is one.
const ROLES = { main: 'the text', monospace: 'code', heading: 'the headings', 'heading-1': 'the first heading', display: 'display text', label: 'labels' };
export const typefaceWords = (role, value) => `The typeface of ${ROLES[role]} cannot be written “${value}”. Write the family’s name, such as Georgia, or several with a comma between them.`;
export const fillWords = (mode, value) => `The page’s own colour in ${mode} mode cannot be “${value}”. Write one colour or one gradient, as in CSS, such as #f8f8f6 or linear-gradient(#fff, #eee).`;
function checkTyped({ typefaces = {}, page = {} }) {
  const [faces, pages] = [schema.$defs.inputs.properties.typefaces, schema.$defs['page-settings']];
  const wrong = (rule, value) => typeof value === 'string' && !new RegExp(rule?.pattern ?? '').test(value);
  for (const role of Object.keys(ROLES)) if (wrong(faces.properties[role], typefaces[role])) throw new TypeError(typefaceWords(role, typefaces[role]));
  for (const mode of ['light', 'dark']) if (wrong(pages.properties[`fill-${mode}`], page[`fill-${mode}`])) throw new TypeError(fillWords(mode, page[`fill-${mode}`]));
}

/**
 * The choices a design is made from, checked by schema/choices.schema.json: throws, naming the first that is not one.
 * @param {object} inputs @returns {object} The same.
 */
export function validateInputs(inputs) {
  checkTyped(inputs ?? {});
  validate(inputs, schema.$defs.inputs, 'inputs');
  return inputs;
}

/** A design's sample content, checked by the same schema. */
export function validateProject(project) {
  validate(project, schema.properties.project, 'project');
  return project;
}
