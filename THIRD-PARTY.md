# Packages the design system installs

Konzilo Design needs two packages installed beside it, `satteri`, which reads Markdown, and `temml`, which writes formulas, as Konzilo does. Those two and what they bring are marked *with the tool* below. Every other package is a development dependency, or one of theirs, among them what `@konzilo/core` itself needs, and is not published with the package.

The list holds every package that `package-lock.json` names, on every platform, with the version and the licence the lock records. Each comes under its own licence, whose text is in its own folder once it is installed. `scripts/third-party.js` writes this file, and a test fails when it has fallen behind the lock.

[`ACKNOWLEDGEMENTS.md`](ACKNOWLEDGEMENTS.md) names what Konzilo Design is built on, with thanks.

| Package | Version | Licence | Installed |
|---|---|---|---|
| [`@astrojs/compiler-binding`](https://www.npmjs.com/package/@astrojs/compiler-binding) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-android-arm64`](https://www.npmjs.com/package/@astrojs/compiler-binding-android-arm64) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-darwin-arm64`](https://www.npmjs.com/package/@astrojs/compiler-binding-darwin-arm64) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-darwin-x64`](https://www.npmjs.com/package/@astrojs/compiler-binding-darwin-x64) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-linux-arm64-gnu`](https://www.npmjs.com/package/@astrojs/compiler-binding-linux-arm64-gnu) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-linux-arm64-musl`](https://www.npmjs.com/package/@astrojs/compiler-binding-linux-arm64-musl) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-linux-x64-gnu`](https://www.npmjs.com/package/@astrojs/compiler-binding-linux-x64-gnu) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-linux-x64-musl`](https://www.npmjs.com/package/@astrojs/compiler-binding-linux-x64-musl) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-wasm32-wasi`](https://www.npmjs.com/package/@astrojs/compiler-binding-wasm32-wasi) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-win32-arm64-msvc`](https://www.npmjs.com/package/@astrojs/compiler-binding-win32-arm64-msvc) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-binding-win32-x64-msvc`](https://www.npmjs.com/package/@astrojs/compiler-binding-win32-x64-msvc) | 0.5.3 | MIT | for development |
| [`@astrojs/compiler-rs`](https://www.npmjs.com/package/@astrojs/compiler-rs) | 0.5.3 | MIT | for development |
| [`@astrojs/internal-helpers`](https://www.npmjs.com/package/@astrojs/internal-helpers) | 0.13.2 | MIT | for development |
| [`@astrojs/markdown-satteri`](https://www.npmjs.com/package/@astrojs/markdown-satteri) | 0.4.10 | MIT | for development |
| [`@astrojs/prism`](https://www.npmjs.com/package/@astrojs/prism) | 4.1.2 | MIT | for development |
| [`@astrojs/runtime`](https://www.npmjs.com/package/@astrojs/runtime) | 0.1.2 | MIT | for development |
| [`@astrojs/telemetry`](https://www.npmjs.com/package/@astrojs/telemetry) | 3.4.2 | MIT | for development |
| [`@astrojs/vite-plugin-astro`](https://www.npmjs.com/package/@astrojs/vite-plugin-astro) | 0.1.3 | MIT | for development |
| [`@babel/helper-string-parser`](https://www.npmjs.com/package/@babel/helper-string-parser) | 7.29.11 | MIT | for development |
| [`@babel/helper-validator-identifier`](https://www.npmjs.com/package/@babel/helper-validator-identifier) | 7.29.7 | MIT | for development |
| [`@babel/parser`](https://www.npmjs.com/package/@babel/parser) | 7.29.12 | MIT | for development |
| [`@babel/types`](https://www.npmjs.com/package/@babel/types) | 7.29.11 | MIT | for development |
| [`@bruits/satteri-android-arm64`](https://www.npmjs.com/package/@bruits/satteri-android-arm64) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-darwin-arm64`](https://www.npmjs.com/package/@bruits/satteri-darwin-arm64) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-darwin-x64`](https://www.npmjs.com/package/@bruits/satteri-darwin-x64) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-freebsd-x64`](https://www.npmjs.com/package/@bruits/satteri-freebsd-x64) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-linux-arm64-gnu`](https://www.npmjs.com/package/@bruits/satteri-linux-arm64-gnu) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-linux-arm64-musl`](https://www.npmjs.com/package/@bruits/satteri-linux-arm64-musl) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-linux-x64-gnu`](https://www.npmjs.com/package/@bruits/satteri-linux-x64-gnu) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-linux-x64-musl`](https://www.npmjs.com/package/@bruits/satteri-linux-x64-musl) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-wasm32-wasi`](https://www.npmjs.com/package/@bruits/satteri-wasm32-wasi) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-win32-arm64-msvc`](https://www.npmjs.com/package/@bruits/satteri-win32-arm64-msvc) | 0.11.7 | MIT | with the tool |
| [`@bruits/satteri-win32-x64-msvc`](https://www.npmjs.com/package/@bruits/satteri-win32-x64-msvc) | 0.11.7 | MIT | with the tool |
| [`@capsizecss/unpack`](https://www.npmjs.com/package/@capsizecss/unpack) | 4.0.1 | MIT | for development |
| [`@clack/core`](https://www.npmjs.com/package/@clack/core) | 1.6.0 | MIT | for development |
| [`@clack/prompts`](https://www.npmjs.com/package/@clack/prompts) | 1.9.0 | MIT | for development |
| [`@emnapi/core`](https://www.npmjs.com/package/@emnapi/core) | 1.11.1 | MIT | with the tool |
| [`@emnapi/core`](https://www.npmjs.com/package/@emnapi/core) | 1.11.3 | MIT | with the tool |
| [`@emnapi/core`](https://www.npmjs.com/package/@emnapi/core) | 2.0.0-beta.2 | MIT | for development |
| [`@emnapi/runtime`](https://www.npmjs.com/package/@emnapi/runtime) | 1.11.1 | MIT | with the tool |
| [`@emnapi/runtime`](https://www.npmjs.com/package/@emnapi/runtime) | 1.11.3 | MIT | with the tool |
| [`@emnapi/runtime`](https://www.npmjs.com/package/@emnapi/runtime) | 2.0.0-beta.2 | MIT | for development |
| [`@emnapi/wasi-threads`](https://www.npmjs.com/package/@emnapi/wasi-threads) | 1.2.2 | MIT | with the tool |
| [`@emnapi/wasi-threads`](https://www.npmjs.com/package/@emnapi/wasi-threads) | 1.2.3 | MIT | with the tool |
| [`@emnapi/wasi-threads`](https://www.npmjs.com/package/@emnapi/wasi-threads) | 2.2.0 | MIT | for development |
| [`@img/colour`](https://www.npmjs.com/package/@img/colour) | 1.1.0 | MIT | for development |
| [`@img/sharp-darwin-arm64`](https://www.npmjs.com/package/@img/sharp-darwin-arm64) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-darwin-x64`](https://www.npmjs.com/package/@img/sharp-darwin-x64) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-freebsd-wasm32`](https://www.npmjs.com/package/@img/sharp-freebsd-wasm32) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-libvips-darwin-arm64`](https://www.npmjs.com/package/@img/sharp-libvips-darwin-arm64) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-libvips-darwin-x64`](https://www.npmjs.com/package/@img/sharp-libvips-darwin-x64) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-libvips-linux-arm`](https://www.npmjs.com/package/@img/sharp-libvips-linux-arm) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-libvips-linux-arm64`](https://www.npmjs.com/package/@img/sharp-libvips-linux-arm64) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-libvips-linux-ppc64`](https://www.npmjs.com/package/@img/sharp-libvips-linux-ppc64) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-libvips-linux-riscv64`](https://www.npmjs.com/package/@img/sharp-libvips-linux-riscv64) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-libvips-linux-s390x`](https://www.npmjs.com/package/@img/sharp-libvips-linux-s390x) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-libvips-linux-x64`](https://www.npmjs.com/package/@img/sharp-libvips-linux-x64) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-libvips-linuxmusl-arm64`](https://www.npmjs.com/package/@img/sharp-libvips-linuxmusl-arm64) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-libvips-linuxmusl-x64`](https://www.npmjs.com/package/@img/sharp-libvips-linuxmusl-x64) | 1.3.4 | LGPL-3.0-or-later | for development |
| [`@img/sharp-linux-arm`](https://www.npmjs.com/package/@img/sharp-linux-arm) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-linux-arm64`](https://www.npmjs.com/package/@img/sharp-linux-arm64) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-linux-ppc64`](https://www.npmjs.com/package/@img/sharp-linux-ppc64) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-linux-riscv64`](https://www.npmjs.com/package/@img/sharp-linux-riscv64) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-linux-s390x`](https://www.npmjs.com/package/@img/sharp-linux-s390x) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-linux-x64`](https://www.npmjs.com/package/@img/sharp-linux-x64) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-linuxmusl-arm64`](https://www.npmjs.com/package/@img/sharp-linuxmusl-arm64) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-linuxmusl-x64`](https://www.npmjs.com/package/@img/sharp-linuxmusl-x64) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-wasm32`](https://www.npmjs.com/package/@img/sharp-wasm32) | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later AND MIT | for development |
| [`@img/sharp-webcontainers-wasm32`](https://www.npmjs.com/package/@img/sharp-webcontainers-wasm32) | 0.35.5 | Apache-2.0 | for development |
| [`@img/sharp-win32-arm64`](https://www.npmjs.com/package/@img/sharp-win32-arm64) | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later | for development |
| [`@img/sharp-win32-ia32`](https://www.npmjs.com/package/@img/sharp-win32-ia32) | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later | for development |
| [`@img/sharp-win32-x64`](https://www.npmjs.com/package/@img/sharp-win32-x64) | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later | for development |
| [`@jridgewell/sourcemap-codec`](https://www.npmjs.com/package/@jridgewell/sourcemap-codec) | 1.6.0 | MIT | for development |
| [`@napi-rs/wasm-runtime`](https://www.npmjs.com/package/@napi-rs/wasm-runtime) | 1.2.6 | MIT | for development |
| [`@napi-rs/wasm-runtime`](https://www.npmjs.com/package/@napi-rs/wasm-runtime) | 1.2.7 | MIT | with the tool |
| [`@noble/ciphers`](https://www.npmjs.com/package/@noble/ciphers) | 2.5.0 | MIT | for development |
| [`@noble/curves`](https://www.npmjs.com/package/@noble/curves) | 2.0.1 | MIT | for development |
| [`@noble/curves`](https://www.npmjs.com/package/@noble/curves) | 2.5.2 | MIT | for development |
| [`@noble/hashes`](https://www.npmjs.com/package/@noble/hashes) | 2.0.1 | MIT | for development |
| [`@noble/hashes`](https://www.npmjs.com/package/@noble/hashes) | 2.5.1 | MIT | for development |
| [`@noble/post-quantum`](https://www.npmjs.com/package/@noble/post-quantum) | 0.5.4 | MIT | for development |
| [`@oslojs/encoding`](https://www.npmjs.com/package/@oslojs/encoding) | 1.1.0 | MIT | for development |
| [`@oxc-project/types`](https://www.npmjs.com/package/@oxc-project/types) | 0.156.0 | MIT | for development |
| [`@oxc-project/types`](https://www.npmjs.com/package/@oxc-project/types) | 0.159.0 | MIT | for development |
| [`@rolldown/binding-android-arm-eabi`](https://www.npmjs.com/package/@rolldown/binding-android-arm-eabi) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-android-arm-eabi`](https://www.npmjs.com/package/@rolldown/binding-android-arm-eabi) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-android-arm64`](https://www.npmjs.com/package/@rolldown/binding-android-arm64) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-android-arm64`](https://www.npmjs.com/package/@rolldown/binding-android-arm64) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-darwin-arm64`](https://www.npmjs.com/package/@rolldown/binding-darwin-arm64) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-darwin-arm64`](https://www.npmjs.com/package/@rolldown/binding-darwin-arm64) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-darwin-x64`](https://www.npmjs.com/package/@rolldown/binding-darwin-x64) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-darwin-x64`](https://www.npmjs.com/package/@rolldown/binding-darwin-x64) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-freebsd-x64`](https://www.npmjs.com/package/@rolldown/binding-freebsd-x64) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-freebsd-x64`](https://www.npmjs.com/package/@rolldown/binding-freebsd-x64) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-linux-arm-gnueabihf`](https://www.npmjs.com/package/@rolldown/binding-linux-arm-gnueabihf) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-linux-arm-gnueabihf`](https://www.npmjs.com/package/@rolldown/binding-linux-arm-gnueabihf) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-linux-arm64-gnu`](https://www.npmjs.com/package/@rolldown/binding-linux-arm64-gnu) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-linux-arm64-gnu`](https://www.npmjs.com/package/@rolldown/binding-linux-arm64-gnu) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-linux-arm64-musl`](https://www.npmjs.com/package/@rolldown/binding-linux-arm64-musl) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-linux-arm64-musl`](https://www.npmjs.com/package/@rolldown/binding-linux-arm64-musl) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-linux-ppc64-gnu`](https://www.npmjs.com/package/@rolldown/binding-linux-ppc64-gnu) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-linux-ppc64-gnu`](https://www.npmjs.com/package/@rolldown/binding-linux-ppc64-gnu) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-linux-s390x-gnu`](https://www.npmjs.com/package/@rolldown/binding-linux-s390x-gnu) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-linux-s390x-gnu`](https://www.npmjs.com/package/@rolldown/binding-linux-s390x-gnu) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-linux-x64-gnu`](https://www.npmjs.com/package/@rolldown/binding-linux-x64-gnu) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-linux-x64-gnu`](https://www.npmjs.com/package/@rolldown/binding-linux-x64-gnu) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-linux-x64-musl`](https://www.npmjs.com/package/@rolldown/binding-linux-x64-musl) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-linux-x64-musl`](https://www.npmjs.com/package/@rolldown/binding-linux-x64-musl) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-openharmony-arm64`](https://www.npmjs.com/package/@rolldown/binding-openharmony-arm64) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-openharmony-arm64`](https://www.npmjs.com/package/@rolldown/binding-openharmony-arm64) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-wasm32-wasi`](https://www.npmjs.com/package/@rolldown/binding-wasm32-wasi) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-wasm32-wasi`](https://www.npmjs.com/package/@rolldown/binding-wasm32-wasi) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-win32-arm64-msvc`](https://www.npmjs.com/package/@rolldown/binding-win32-arm64-msvc) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-win32-arm64-msvc`](https://www.npmjs.com/package/@rolldown/binding-win32-arm64-msvc) | 1.3.3 | MIT | for development |
| [`@rolldown/binding-win32-x64-msvc`](https://www.npmjs.com/package/@rolldown/binding-win32-x64-msvc) | 1.2.19 | MIT | for development |
| [`@rolldown/binding-win32-x64-msvc`](https://www.npmjs.com/package/@rolldown/binding-win32-x64-msvc) | 1.3.3 | MIT | for development |
| [`@rolldown/pluginutils`](https://www.npmjs.com/package/@rolldown/pluginutils) | 1.0.1 | MIT | for development |
| [`@scure/base`](https://www.npmjs.com/package/@scure/base) | 2.5.1 | MIT | for development |
| [`@shikijs/core`](https://www.npmjs.com/package/@shikijs/core) | 4.6.0 | MIT | for development |
| [`@shikijs/engine-javascript`](https://www.npmjs.com/package/@shikijs/engine-javascript) | 4.6.0 | MIT | for development |
| [`@shikijs/engine-oniguruma`](https://www.npmjs.com/package/@shikijs/engine-oniguruma) | 4.6.0 | MIT | for development |
| [`@shikijs/langs`](https://www.npmjs.com/package/@shikijs/langs) | 4.6.0 | MIT | for development |
| [`@shikijs/primitive`](https://www.npmjs.com/package/@shikijs/primitive) | 4.6.0 | MIT | for development |
| [`@shikijs/themes`](https://www.npmjs.com/package/@shikijs/themes) | 4.6.0 | MIT | for development |
| [`@shikijs/types`](https://www.npmjs.com/package/@shikijs/types) | 4.6.0 | MIT | for development |
| [`@shikijs/vscode-textmate`](https://www.npmjs.com/package/@shikijs/vscode-textmate) | 10.1.0 | MIT | for development |
| [`@tybys/wasm-util`](https://www.npmjs.com/package/@tybys/wasm-util) | 0.10.4 | MIT | with the tool |
| [`@types/estree`](https://www.npmjs.com/package/@types/estree) | 1.0.10 | MIT | with the tool |
| [`@types/estree-jsx`](https://www.npmjs.com/package/@types/estree-jsx) | 1.0.5 | MIT | with the tool |
| [`@types/hast`](https://www.npmjs.com/package/@types/hast) | 3.0.5 | MIT | with the tool |
| [`@types/mdast`](https://www.npmjs.com/package/@types/mdast) | 4.0.4 | MIT | with the tool |
| [`@types/nlcst`](https://www.npmjs.com/package/@types/nlcst) | 2.0.3 | MIT | for development |
| [`@types/unist`](https://www.npmjs.com/package/@types/unist) | 3.0.3 | MIT | with the tool |
| [`@ungap/structured-clone`](https://www.npmjs.com/package/@ungap/structured-clone) | 1.4.0 | ISC | for development |
| [`age-encryption`](https://www.npmjs.com/package/age-encryption) | 0.3.1 | BSD-3-Clause | for development |
| [`am-i-vibing`](https://www.npmjs.com/package/am-i-vibing) | 0.5.0 | MIT | for development |
| [`anymatch`](https://www.npmjs.com/package/anymatch) | 3.1.3 | ISC | for development |
| [`aria-query`](https://www.npmjs.com/package/aria-query) | 5.3.2 | Apache-2.0 | for development |
| [`astro`](https://www.npmjs.com/package/astro) | 7.4.13 | MIT | for development |
| [`axobject-query`](https://www.npmjs.com/package/axobject-query) | 4.1.0 | Apache-2.0 | for development |
| [`bail`](https://www.npmjs.com/package/bail) | 2.0.2 | MIT | for development |
| [`boolbase`](https://www.npmjs.com/package/boolbase) | 1.0.0 | ISC | for development |
| [`ccount`](https://www.npmjs.com/package/ccount) | 2.0.1 | MIT | for development |
| [`character-entities-html4`](https://www.npmjs.com/package/character-entities-html4) | 2.1.0 | MIT | for development |
| [`character-entities-legacy`](https://www.npmjs.com/package/character-entities-legacy) | 3.0.0 | MIT | for development |
| [`chokidar`](https://www.npmjs.com/package/chokidar) | 5.0.0 | MIT | for development |
| [`ci-info`](https://www.npmjs.com/package/ci-info) | 4.5.0 | MIT | for development |
| [`clsx`](https://www.npmjs.com/package/clsx) | 2.1.1 | MIT | for development |
| [`comma-separated-tokens`](https://www.npmjs.com/package/comma-separated-tokens) | 2.0.3 | MIT | for development |
| [`commander`](https://www.npmjs.com/package/commander) | 11.1.0 | MIT | for development |
| [`common-ancestor-path`](https://www.npmjs.com/package/common-ancestor-path) | 2.0.0 | BlueOak-1.0.0 | for development |
| [`cookie`](https://www.npmjs.com/package/cookie) | 2.0.2 | MIT | for development |
| [`cookie-es`](https://www.npmjs.com/package/cookie-es) | 1.2.3 | MIT | for development |
| [`crossws`](https://www.npmjs.com/package/crossws) | 0.3.5 | MIT | for development |
| [`css-select`](https://www.npmjs.com/package/css-select) | 6.0.0 | BSD-2-Clause | for development |
| [`css-tree`](https://www.npmjs.com/package/css-tree) | 2.2.1 | MIT | for development |
| [`css-tree`](https://www.npmjs.com/package/css-tree) | 3.2.1 | MIT | for development |
| [`css-what`](https://www.npmjs.com/package/css-what) | 7.0.0 | BSD-2-Clause | for development |
| [`csso`](https://www.npmjs.com/package/csso) | 5.0.5 | MIT | for development |
| [`defu`](https://www.npmjs.com/package/defu) | 6.1.7 | MIT | for development |
| [`dequal`](https://www.npmjs.com/package/dequal) | 2.0.3 | MIT | for development |
| [`destr`](https://www.npmjs.com/package/destr) | 2.0.5 | MIT | for development |
| [`detect-libc`](https://www.npmjs.com/package/detect-libc) | 2.1.2 | Apache-2.0 | for development |
| [`devalue`](https://www.npmjs.com/package/devalue) | 6.0.3 | MIT | for development |
| [`devlop`](https://www.npmjs.com/package/devlop) | 1.1.0 | MIT | for development |
| [`diff`](https://www.npmjs.com/package/diff) | 9.0.0 | BSD-3-Clause | for development |
| [`dom-serializer`](https://www.npmjs.com/package/dom-serializer) | 2.0.0 | MIT | for development |
| [`domelementtype`](https://www.npmjs.com/package/domelementtype) | 2.3.0 | BSD-2-Clause | for development |
| [`domhandler`](https://www.npmjs.com/package/domhandler) | 5.0.3 | BSD-2-Clause | for development |
| [`domutils`](https://www.npmjs.com/package/domutils) | 3.2.2 | BSD-2-Clause | for development |
| [`dset`](https://www.npmjs.com/package/dset) | 3.1.4 | MIT | for development |
| [`entities`](https://www.npmjs.com/package/entities) | 4.5.0 | BSD-2-Clause | for development |
| [`entities`](https://www.npmjs.com/package/entities) | 9.0.0 | BSD-2-Clause | for development |
| [`es-module-lexer`](https://www.npmjs.com/package/es-module-lexer) | 3.0.4 | MIT | for development |
| [`extend`](https://www.npmjs.com/package/extend) | 3.0.2 | MIT | for development |
| [`fast-string-truncated-width`](https://www.npmjs.com/package/fast-string-truncated-width) | 3.0.3 | MIT | for development |
| [`fast-string-width`](https://www.npmjs.com/package/fast-string-width) | 3.0.2 | MIT | for development |
| [`fast-wrap-ansi`](https://www.npmjs.com/package/fast-wrap-ansi) | 0.2.2 | MIT | for development |
| [`fdir`](https://www.npmjs.com/package/fdir) | 6.5.0 | MIT | for development |
| [`flattie`](https://www.npmjs.com/package/flattie) | 1.1.1 | MIT | for development |
| [`fnv1a-64`](https://www.npmjs.com/package/fnv1a-64) | 0.1.2 | MIT | for development |
| [`fontace`](https://www.npmjs.com/package/fontace) | 0.4.1 | MIT | for development |
| [`fontkitten`](https://www.npmjs.com/package/fontkitten) | 1.0.3 | MIT | for development |
| [`fsevents`](https://www.npmjs.com/package/fsevents) | 2.3.3 | MIT | for development |
| [`get-tsconfig`](https://www.npmjs.com/package/get-tsconfig) | 5.0.0-beta.6 | MIT | for development |
| [`github-slugger`](https://www.npmjs.com/package/github-slugger) | 2.0.0 | ISC | for development |
| [`h3`](https://www.npmjs.com/package/h3) | 1.15.11 | MIT | for development |
| [`hast-util-to-html`](https://www.npmjs.com/package/hast-util-to-html) | 9.0.7 | MIT | for development |
| [`hast-util-whitespace`](https://www.npmjs.com/package/hast-util-whitespace) | 3.0.0 | MIT | for development |
| [`html-escaper`](https://www.npmjs.com/package/html-escaper) | 3.0.3 | MIT | for development |
| [`html-void-elements`](https://www.npmjs.com/package/html-void-elements) | 3.0.0 | MIT | for development |
| [`http-cache-semantics`](https://www.npmjs.com/package/http-cache-semantics) | 4.3.0 | BSD-2-Clause | for development |
| [`iron-webcrypto`](https://www.npmjs.com/package/iron-webcrypto) | 1.2.1 | MIT | for development |
| [`is-docker`](https://www.npmjs.com/package/is-docker) | 4.0.0 | MIT | for development |
| [`is-plain-obj`](https://www.npmjs.com/package/is-plain-obj) | 4.1.0 | MIT | for development |
| [`jsonc-parser`](https://www.npmjs.com/package/jsonc-parser) | 3.3.1 | MIT | for development |
| [`lightningcss`](https://www.npmjs.com/package/lightningcss) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-android-arm64`](https://www.npmjs.com/package/lightningcss-android-arm64) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-darwin-arm64`](https://www.npmjs.com/package/lightningcss-darwin-arm64) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-darwin-x64`](https://www.npmjs.com/package/lightningcss-darwin-x64) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-freebsd-x64`](https://www.npmjs.com/package/lightningcss-freebsd-x64) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-linux-arm-gnueabihf`](https://www.npmjs.com/package/lightningcss-linux-arm-gnueabihf) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-linux-arm64-gnu`](https://www.npmjs.com/package/lightningcss-linux-arm64-gnu) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-linux-arm64-musl`](https://www.npmjs.com/package/lightningcss-linux-arm64-musl) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-linux-x64-gnu`](https://www.npmjs.com/package/lightningcss-linux-x64-gnu) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-linux-x64-musl`](https://www.npmjs.com/package/lightningcss-linux-x64-musl) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-win32-arm64-msvc`](https://www.npmjs.com/package/lightningcss-win32-arm64-msvc) | 1.33.0 | MPL-2.0 | for development |
| [`lightningcss-win32-x64-msvc`](https://www.npmjs.com/package/lightningcss-win32-x64-msvc) | 1.33.0 | MPL-2.0 | for development |
| [`lru-cache`](https://www.npmjs.com/package/lru-cache) | 11.5.3 | BlueOak-1.0.0 | for development |
| [`magic-string`](https://www.npmjs.com/package/magic-string) | 1.4.5 | MIT | for development |
| [`magicast`](https://www.npmjs.com/package/magicast) | 0.5.5 | MIT | for development |
| [`mdast-util-to-hast`](https://www.npmjs.com/package/mdast-util-to-hast) | 13.2.2 | MIT | for development |
| [`mdn-data`](https://www.npmjs.com/package/mdn-data) | 2.0.28 | CC0-1.0 | for development |
| [`mdn-data`](https://www.npmjs.com/package/mdn-data) | 2.27.1 | CC0-1.0 | for development |
| [`micromark-util-character`](https://www.npmjs.com/package/micromark-util-character) | 2.1.1 | MIT | for development |
| [`micromark-util-encode`](https://www.npmjs.com/package/micromark-util-encode) | 2.0.1 | MIT | for development |
| [`micromark-util-sanitize-uri`](https://www.npmjs.com/package/micromark-util-sanitize-uri) | 2.0.1 | MIT | for development |
| [`micromark-util-symbol`](https://www.npmjs.com/package/micromark-util-symbol) | 2.0.1 | MIT | for development |
| [`micromark-util-types`](https://www.npmjs.com/package/micromark-util-types) | 2.0.3 | MIT | for development |
| [`mri`](https://www.npmjs.com/package/mri) | 1.2.0 | MIT | for development |
| [`mrmime`](https://www.npmjs.com/package/mrmime) | 2.0.1 | MIT | for development |
| [`nanoid`](https://www.npmjs.com/package/nanoid) | 3.3.20 | MIT | for development |
| [`neotraverse`](https://www.npmjs.com/package/neotraverse) | 1.0.2 | MIT | for development |
| [`nlcst-to-string`](https://www.npmjs.com/package/nlcst-to-string) | 4.0.0 | MIT | for development |
| [`node-fetch-native`](https://www.npmjs.com/package/node-fetch-native) | 1.6.7 | MIT | for development |
| [`node-mock-http`](https://www.npmjs.com/package/node-mock-http) | 1.0.5 | MIT | for development |
| [`normalize-path`](https://www.npmjs.com/package/normalize-path) | 3.0.0 | MIT | for development |
| [`nth-check`](https://www.npmjs.com/package/nth-check) | 2.1.1 | BSD-2-Clause | for development |
| [`obug`](https://www.npmjs.com/package/obug) | 3.0.0 | MIT | for development |
| [`ofetch`](https://www.npmjs.com/package/ofetch) | 1.5.1 | MIT | for development |
| [`oniguruma-parser`](https://www.npmjs.com/package/oniguruma-parser) | 0.12.2 | MIT | for development |
| [`oniguruma-to-es`](https://www.npmjs.com/package/oniguruma-to-es) | 4.3.6 | MIT | for development |
| [`p-limit`](https://www.npmjs.com/package/p-limit) | 7.3.3 | MIT | for development |
| [`p-queue`](https://www.npmjs.com/package/p-queue) | 10.0.0 | MIT | for development |
| [`package-manager-detector`](https://www.npmjs.com/package/package-manager-detector) | 1.9.0 | MIT | for development |
| [`parse5`](https://www.npmjs.com/package/parse5) | 8.1.1 | MIT | for development |
| [`piccolore`](https://www.npmjs.com/package/piccolore) | 0.1.3 | ISC | for development |
| [`picocolors`](https://www.npmjs.com/package/picocolors) | 1.1.1 | ISC | for development |
| [`picomatch`](https://www.npmjs.com/package/picomatch) | 2.3.2 | MIT | for development |
| [`picomatch`](https://www.npmjs.com/package/picomatch) | 4.0.7 | MIT | for development |
| [`playwright-core`](https://www.npmjs.com/package/playwright-core) | 1.64.1 | Apache-2.0 | for development |
| [`postcss`](https://www.npmjs.com/package/postcss) | 8.5.32 | MIT | for development |
| [`prismjs`](https://www.npmjs.com/package/prismjs) | 1.30.0 | MIT | for development |
| [`process-ancestry`](https://www.npmjs.com/package/process-ancestry) | 0.1.0 | MIT | for development |
| [`property-information`](https://www.npmjs.com/package/property-information) | 7.2.0 | MIT | for development |
| [`radix3`](https://www.npmjs.com/package/radix3) | 1.1.2 | MIT | for development |
| [`readdirp`](https://www.npmjs.com/package/readdirp) | 5.1.1 | MIT | for development |
| [`regex`](https://www.npmjs.com/package/regex) | 6.1.0 | MIT | for development |
| [`regex-recursion`](https://www.npmjs.com/package/regex-recursion) | 6.0.2 | MIT | for development |
| [`regex-utilities`](https://www.npmjs.com/package/regex-utilities) | 2.3.0 | MIT | for development |
| [`resolve-pkg-maps`](https://www.npmjs.com/package/resolve-pkg-maps) | 1.0.0 | MIT | for development |
| [`retext-smartypants`](https://www.npmjs.com/package/retext-smartypants) | 6.2.0 | MIT | for development |
| [`rolldown`](https://www.npmjs.com/package/rolldown) | 1.2.19 | MIT | for development |
| [`rolldown`](https://www.npmjs.com/package/rolldown) | 1.3.3 | MIT | for development |
| [`satteri`](https://www.npmjs.com/package/satteri) | 0.11.7 | MIT | with the tool |
| [`sax`](https://www.npmjs.com/package/sax) | 1.6.1 | BlueOak-1.0.0 | for development |
| [`semver`](https://www.npmjs.com/package/semver) | 7.8.5 | ISC | for development |
| [`sharp`](https://www.npmjs.com/package/sharp) | 0.35.5 | Apache-2.0 | for development |
| [`shiki`](https://www.npmjs.com/package/shiki) | 4.6.0 | MIT | for development |
| [`sisteransi`](https://www.npmjs.com/package/sisteransi) | 2.0.0 | MIT | for development |
| [`smol-toml`](https://www.npmjs.com/package/smol-toml) | 1.9.1 | BSD-3-Clause | for development |
| [`source-map-js`](https://www.npmjs.com/package/source-map-js) | 1.2.2 | BSD-3-Clause | for development |
| [`space-separated-tokens`](https://www.npmjs.com/package/space-separated-tokens) | 2.0.2 | MIT | for development |
| [`std-env`](https://www.npmjs.com/package/std-env) | 4.3.0 | MIT | for development |
| [`stringify-entities`](https://www.npmjs.com/package/stringify-entities) | 4.0.5 | MIT | for development |
| [`svgo`](https://www.npmjs.com/package/svgo) | 4.1.0 | MIT | for development |
| [`temml`](https://www.npmjs.com/package/temml) | 0.14.0 | MIT | with the tool |
| [`tiny-inflate`](https://www.npmjs.com/package/tiny-inflate) | 1.0.3 | MIT | for development |
| [`tinyclip`](https://www.npmjs.com/package/tinyclip) | 1.0.3 | MIT | for development |
| [`tinyexec`](https://www.npmjs.com/package/tinyexec) | 1.3.1 | MIT | for development |
| [`tinyglobby`](https://www.npmjs.com/package/tinyglobby) | 0.2.17 | MIT | for development |
| [`tinyps`](https://www.npmjs.com/package/tinyps) | 0.5.2 | MIT | for development |
| [`trim-lines`](https://www.npmjs.com/package/trim-lines) | 3.0.1 | MIT | for development |
| [`trough`](https://www.npmjs.com/package/trough) | 2.2.0 | MIT | for development |
| [`tslib`](https://www.npmjs.com/package/tslib) | 2.9.1 | 0BSD | with the tool |
| [`ufo`](https://www.npmjs.com/package/ufo) | 1.6.4 | MIT | for development |
| [`ultrahtml`](https://www.npmjs.com/package/ultrahtml) | 1.7.0 | MIT | for development |
| [`uncrypto`](https://www.npmjs.com/package/uncrypto) | 0.1.3 | MIT | for development |
| [`undici`](https://www.npmjs.com/package/undici) | 8.12.3 | MIT | for development |
| [`unified`](https://www.npmjs.com/package/unified) | 11.0.5 | MIT | for development |
| [`unifont`](https://www.npmjs.com/package/unifont) | 1.0.3 | MIT | for development |
| [`unist-util-is`](https://www.npmjs.com/package/unist-util-is) | 6.0.1 | MIT | for development |
| [`unist-util-position`](https://www.npmjs.com/package/unist-util-position) | 5.0.0 | MIT | for development |
| [`unist-util-stringify-position`](https://www.npmjs.com/package/unist-util-stringify-position) | 4.0.0 | MIT | for development |
| [`unist-util-visit`](https://www.npmjs.com/package/unist-util-visit) | 5.2.0 | MIT | for development |
| [`unist-util-visit-parents`](https://www.npmjs.com/package/unist-util-visit-parents) | 6.1.0 | MIT | for development |
| [`unstorage`](https://www.npmjs.com/package/unstorage) | 1.17.6 | MIT | for development |
| [`verkit`](https://www.npmjs.com/package/verkit) | 0.5.0 | MIT | for development |
| [`vfile`](https://www.npmjs.com/package/vfile) | 6.0.3 | MIT | for development |
| [`vfile-message`](https://www.npmjs.com/package/vfile-message) | 4.0.4 | MIT | for development |
| [`vite`](https://www.npmjs.com/package/vite) | 8.3.8 | MIT | for development |
| [`vitefu`](https://www.npmjs.com/package/vitefu) | 1.1.3 | MIT | for development |
| [`xxhash-wasm`](https://www.npmjs.com/package/xxhash-wasm) | 1.1.0 | MIT | for development |
| [`yaml`](https://www.npmjs.com/package/yaml) | 2.9.1 | ISC | for development |
| [`yocto-queue`](https://www.npmjs.com/package/yocto-queue) | 1.2.2 | MIT | for development |
| [`zod`](https://www.npmjs.com/package/zod) | 4.6.7 | MIT | for development |
| [`zwitch`](https://www.npmjs.com/package/zwitch) | 2.0.4 | MIT | for development |
