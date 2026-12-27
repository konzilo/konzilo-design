read when changing or republishing the gallery of the components

# Component gallery

Every component Konzilo has, in Konzilo's default design, on one page: the tool's component pages after each other, drawn by the core, with a switch for dark mode. `npm run gallery`, from the repository's root, writes one self-contained file, `gallery/dist/index.html`. `test/gallery.test.js` builds it too.

The owner sees it as a private artifact, slug `34c58458-05cd-49cd-bcd9-e98cce0d7cea`. Republish with `publish_files`, giving that file as `index.html` and the live version as `base_version`.
