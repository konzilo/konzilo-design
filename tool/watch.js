// Tells when one of some files is changed, put in its place or taken away, by the folders they lie in: most programs save
// a file by putting another in its place, which nobody who looks at the file itself hears of.
import { watch } from 'node:fs';
import { dirname, join } from 'node:path';

// A disk may take a small and a large letter for the same.
const plain = (path) => path.toLowerCase();

/** @param {() => void} changed Called at each change, which a program that writes in parts makes several of. */
export function watchFiles(changed) {
  let looked = new Set();
  const watchers = new Map();
  const leave = (folder) => {
    watchers.get(folder)?.close();
    watchers.delete(folder);
  };
  const follow = (folder) => {
    if (watchers.has(folder)) return;
    try {
      const watcher = watch(folder, (event, name) => {
        const at = name && join(folder, name);
        if (at && !looked.has(plain(at))) return;
        // A folder that comes in another's place is another, which is followed at the next look.
        if (at) leave(at);
        changed();
      });
      watcher.on('error', () => leave(folder));
      watchers.set(folder, watcher);
    } catch {
      // The folder is away, and the one it lay in tells when it comes.
    }
  };
  return {
    /** Looks at these files and no others: `top`, whose folder is there, and `files`, in that folder or below it. */
    look(top, files) {
      const folder = dirname(top);
      const all = new Set([top]);
      for (const file of files) for (let at = file; at !== folder && at !== dirname(at); at = dirname(at)) all.add(at);
      looked = new Set([...all].map(plain));
      const folders = new Set([...all].map(dirname));
      for (const one of watchers.keys()) if (!folders.has(one)) leave(one);
      for (const one of folders) follow(one);
    },
    close() {
      for (const folder of [...watchers.keys()]) leave(folder);
    },
  };
}
