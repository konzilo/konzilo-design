// What the presentation carries in its one file, which asks for nothing: scripts with all they import, and files as data
// URIs.
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const TYPES = { '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.avif': 'image/avif', '.svg': 'image/svg+xml' };
/** A file's bytes as a data URI, by the ending of its name. */
export const dataUri = (name, bytes) => `data:${TYPES[extname(name).toLowerCase()]};base64,${Buffer.from(bytes).toString('base64')}`;

const IMPORT = /^import \{([^}]*)\} from '(\.[^']+)';$/gm;
const EXPORT = /^export (?=(?:const|let|function|async function|class) ([\w$]+))/gm;
/**
 * A module and all it imports as one classic script: each module a function's own scope, which gives what it exports. It
 * reads the plain forms this package's modules have: named imports by a path, and names exported where they are declared.
 * @param {URL} entry
 */
export async function inlineScript(entry) {
  const modules = new Map();
  const visit = async (url) => {
    if (modules.has(url.href)) return modules.get(url.href).name;
    const module = { name: `module${modules.size}` };
    modules.set(url.href, module);
    let code = await readFile(url, 'utf8');
    for (const [all, names, path] of [...code.matchAll(IMPORT)]) {
      const from = await visit(new URL(path, url));
      code = code.replace(all, () => `const {${names.replace(/([\w$]+) as ([\w$]+)/g, '$1: $2')}} = ${from}();`);
    }
    const exported = [...code.matchAll(EXPORT)].map(([, name]) => name);
    code = code.replace(EXPORT, '');
    if (/^\s*(?:import|export)\b/m.test(code)) throw new Error(`${url.pathname} imports or exports in a form that the presentation's scripts cannot have.`);
    module.code = `const ${module.name} = once(() => {\n${code}\nreturn { ${exported.join(', ')} };\n});`;
    return module.name;
  };
  const first = await visit(entry);
  return `(() => {\nconst once = (make) => { let made; return () => (made ??= make()); };\n${[...modules.values()].map(({ code }) => code).join('\n')}\n${first}();\n})();`;
}
/** A script as it can stand in HTML. */
export const safeScript = (code) => code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
/** A value as JSON that can stand in a script element. */
export const safeJson = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
