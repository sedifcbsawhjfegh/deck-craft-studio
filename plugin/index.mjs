/**
 * Cordis host plugin entry for DeckCraft Studio — a thin shell.
 *
 * Forked from dsh-ppt-maker 2.1.0 under the MIT license; upstream attribution is
 * retained in LICENSE, NOTICE.md and THIRD_PARTY_NOTICES.md. The shipped engine
 * and tools live in this package; there is no runtime dependency on the
 * upstream plugin.
 *
 * The plugin body lives in `src/` and ships as the built single-file ESM bundle
 * `lib/index.js`, which is committed (DSH installs packages without building
 * them). This file only re-exports that bundle, so the entry point stays stable
 * while `package.json#main` keeps pointing at a path that exists both in the
 * repo and in the published tarball.
 *
 * `name` and `inject` must stay statically exported here: the loader reads them
 * before `apply` runs, and a missing injected service means `apply` is never
 * called at all (silently).
 */
export { name, inject, apply } from '../lib/index.js'
