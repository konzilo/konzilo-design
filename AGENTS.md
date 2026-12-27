# Konzilo Design System — agent guide

## Ground rules (authoritative)

Precedence over any conflicting skill, README, or other doc unless the user overrides in the moment.

- Authoritative: this file, the files it references, and the actual code/state.
- No file here, tracked or ignored, names, describes or points to a customer or a customer
  project. Customer projects refer to this repository, never the reverse.
- Every file in English.
- Every length is in rem, with px only where truly necessary, such as hairlines: `docs/spec/tool.md`
  point 3, held by `test/lengths.test.js`.
- Commit, push or publish only when Thomas asks.

## Non-obvious

- Thomas dictates: `/[ck]on[csz]ilo/i` means Konzilo.
- Konzilo's core (`~/Projects/konzilo`) decides which components there are, draws them, and holds
  the format of a design. A change to a component or its CSS is made there, never here.
- `core/` is what the package carries of the core, byte for byte: written by `npm run core`, never by
  hand. `package.json` names the release, in `devDependencies` alone.

## References

- `docs/spec/principles.md` — read when defining library defaults or choosing the CSS framework.
- `docs/spec/page.md`, `docs/spec/footer.md`, `docs/spec/header.md`, `docs/spec/components.md`, `docs/spec/directives.md` — read when a control's meaning, or why a part is as it is, is in question; the parts themselves are the core's.
- `docs/spec/plates.md` — read when working on tokens, roles, Surfaces, colour generation or contrast checks.
- `docs/spec/tool.md` — read when working on the design tool, inputs, presentation or exports.
- `docs/spec/names.md` — read when naming a choice, a key under `inputs` or `project`.
- `docs/spec/konzilo.md` — read when working on the carried core, a design's format, what a save or an export holds, the release a design is made for, or a design from an earlier version.
- `docs/generator.md` — read when changing the generator or the schema of the choices.
- `gallery/README.md` — read when changing or republishing the gallery.
- `tool/README.md` — read when running or changing the local design tool, controls, saves or presentation command.
- `presentation/README.md` — read when changing the approval document, copy overrides, specimens, comments or offline browser checks.
