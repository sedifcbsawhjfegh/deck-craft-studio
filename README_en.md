# DeckCraft Studio

**An independent design and presentation workbench for DeepSeek Harness.** The agent designs the narrative and continuous scenes; you inspect and edit the same PPTD project in the right sidebar, then export editable PPTX or PDF locally.

> DeckCraft Studio is **modified from dsh-ppt-maker 2.1.0**, at upstream commit `d2472187919bb3e3e51410cd9f6456be6390b5e6`. It is not an official OMSociety release. See [LICENSE](LICENSE), [NOTICE](NOTICE.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Related projects

- **[deck-craft](https://github.com/sedifcbsawhjfegh/deck-craft)** (the DeckCraft skill): the same design methodology in skill form, without an engine — skill entry, font-contract and continuity references, PowerPoint motion-check and playback-export scripts. This plugin (DeckCraft Studio) is its engineered form: the same methodology built into a standalone plugin with its own PPTD engine, 20 tools and the right-sidebar workbench. The two repositories install independently and do not depend on each other: use the skill for methodology and reusable prompts, use this plugin for the full create → edit → check → export pipeline.
- **[dsh-ppt-maker](https://github.com/OMSociety/dsh-ppt-maker)** (upstream): this repository is forked from 2.1.0 at commit `d2472187919bb3e3e51410cd9f6456be6390b5e6` and evolves independently; runtime does not depend on the upstream plugin.

## Workbench preview

The right-sidebar workbench edits the same PPTD project the agent works on: page through, select, edit text, run QA and motion audits, roll back history, export. Both shots below come from the **real client components** via `npm run build:preview` (light / dark); only the network layer is replaced by a local fixture, so the intent bar's send buttons are disabled in the preview (no host channel). The intent bar, the "record intent / draw path" badges on the selected element and the echoed path on the canvas are the deck-intent entries.

![DeckCraft workbench, light](docs/workbench-light.png)

![DeckCraft workbench, dark](docs/workbench-dark.png)

## Self-contained engine

The package owns its PPTD store, `@office-kit/pptx` engine, fifteen `ppt_*` tools plus four read-only `deck_*` tools and `deck_image_generate`, final-render preview, rule-based QA, font embedding, PPTX/PDF export and right-sidebar workbench. It does not import or require the installed `dsh-ppt-maker` plugin at runtime.

DeckCraft adds purpose-driven Chinese/Latin font contracts, anti-template layout rules, Morph continuity discipline, three-stage acceptance (static / OOXML / actual playback), and a real `deck_motion_audit` tool.

## Twenty tools

The inherited `ppt_*` tools cover project creation, themes, atomic edits, undo/redo, SVG sources, rendering, QA, export, reverse import, surgical patch and opening the workbench. DeckCraft adds three wheel recipes (`ppt_wheel_recipe`, `ppt_arc_window_recipe`, `ppt_compass_wheel_recipe`), four read-only `deck_*` tools (`deck_motion_audit`, `deck_font_contract`, `deck_visual_balance`, `deck_storyboard`) and the image tool `deck_image_generate`, for twenty in total.

**`deck_image_generate`** produces or fetches illustrations for a PPTD project and saves them under `<project>/media/`. Auto mode tries, in order, the local Doubao CLI, SiliconFlow (`Kwai-Kolors/Kolors`, API key), SenseTime `sensenova-u1.5-lite` (API key; policy may change), then falls back to `local-texture` — deterministic offline PNG textures generated in-process (`quality: "texture"`, `degraded: true`, explicitly not AI artwork). Iconify is not an implicit auto fallback: it is used only when explicitly selected or when `allowIconFallback: true` is set, and responses include `quality`, `degraded`, and license metadata. Files are published atomically and existing names are not overwritten unless `overwrite: true`. `action: "doctor"` performs a read-only health check; `action: "setup"` returns the minimal next steps for one recommended channel; `action: "run"` only executes whitelisted operations and requires `confirm: true` for installing the Doubao CLI or starting its service, while `doubao login` is always left to the user. Passing `configure: { provider, apiKey }` writes the local config at `$DSH_HOME/deck-craft-studio/config.json` and verifies the key when an official read-only endpoint is available (SenseTime currently reports `formatOnly: true`). Doubao CLI versions are checked against the known-compatible 2.x range (tested up to 2.38.4); versions outside it or unreadable versions only add a warning and do not block. The image config carries `schemaVersion: 1` and still reads older unversioned files. Opt-in diagnostics require `DECK_CRAFT_IMAGE_DEBUG=1` and write redacted stage/status/timing records. If every channel fails it returns a structured error plus manual instructions — it never throws at the model.

`deck_motion_audit` is the read-only continuity audit:

```text
deck_motion_audit { dir: "<PPTD project>" }
deck_motion_audit { pptx: "<exported deck.pptx>" }
```

It checks shared object names, `p159:morph option="byObject"`, entrance animation targets and `p:timing`. A passing structural audit does not prove actual playback; export MP4 with PowerPoint and inspect frames when available.

`deck_storyboard` is the read-only continuity planner for the storyboard stage: for each adjacent page pair it recommends which `elementId`s to reuse, break, keep shared, or rename, each with a reason, expected gain, risk and a patch hint. It never modifies the project; verify real Morph with `deck_motion_audit pptx=` after export.

**Workbench intents (deck-intent).** Select an element and an intent bar appears under the canvas: type what you want changed and hit "send to AI" — the element reference (a snapshot of bounds / font size / color / text excerpt) plus your sentence go straight into the current session's conversation as a `deck-intent/v1` fenced JSON block; or queue several intents and send them as one message. You can also **drag a selected element directly on the canvas** to record a `move` intent (the drag only shows a ghost and never writes to the project; coordinates are converted to points on release), or click **Draw path** on the selected element and sketch a line to record a `motion-path` intent (points are simplified and capped at 12, echoed on the canvas; the model approximates it with a page-by-page Morph chain). `motion-path` is **experimental**: the engine has no true motion-path animation (`animMotion`), so the chain inserts N pages for N points — page count grows accordingly; see the skill's recipe for the trade-offs. Intents are persisted per session and project in host state and restored when you switch back. Intents are recorded, never written to the project — the model executes them via `ppt_edit` and reports back per intent (the skill carries the parse-and-verify contract). A "host self-check" panel probes the three direct-send routes and falls back to clipboard with an explicit warning when no channel exists.

`deck_font_contract` is the read-only font contract preflight: per family × slot it reports the pages that use it, resolution source (project `assets/fonts/` / system / missing), fsType license, CFF and missing-weight gates, and substitution suggestions — so you can decide between embedding and swapping fonts before export.

`deck_visual_balance` is the read-only visual-balance check: type scale, HSL colour-family clustering, text footprint (grid union, not summed bounds), three-identical-cards detection, page rhythm, background contrast, gradient direction consistency, image distortion and chart-type fit.

Three wheel recipes generate ready-to-apply elements (and `ppt_edit` ops):

| Recipe | Tool | Use it when |
| --- | --- | --- |
| Chapter navigation ring | `ppt_wheel_recipe` | 3–6 clear chapters, each ≥2 pages; cover shows the full ring, chapter pages a left viewport |
| Chapter compass | `ppt_compass_wheel_recipe` | Sectors = chapters, three-state shading, fixed pointer always on the current chapter; styles `mechanical` / `compass` / `dial`, plus `themePack`, `intraStepDeg`, `hubMarkColor` |
| Refracting arc window | `ppt_arc_window_recipe` | One to three photos shared across the deck; four `useBgFill` blades sweep a bright window over the photo |

## 0.3.0 capabilities

- **`deck_storyboard` (19th tool)**: read-only continuity storyboard assistant. For each pair of adjacent pages it suggests reusing / detaching / renaming `elementId`s, each with rationale, payoff, risk and an actionable patch hint — used before motion lands, complementing the finished-deck `deck_motion_audit`.
- **Media elements (`elementType: media`)**: video / audio playback written into PPTX (`p:media` + rels + `p:timing`), with click/auto trigger, `trimStart`/`trimEnd`, loop, on-end behaviour, cross-slide BGM, volume and mute; recipe `media-playback.md`.
- **CFF/OTF font embedding**: CFF → TrueType `glyf` conversion feeding the existing EOT chain; subset/full both verified in real PowerPoint. Variable CFF is still rejected; conversion is lossy, prefer subset. Recipe `cff-embedding.md`.

## 0.2.1 capabilities

- **Wheel maturity**: three compass styles, theme packs, in-chapter micro-rotation, hub label colour; `dial` rotates as one rigid arc.
- **Motion-design rules** in `deck_motion_audit`: pointer aim, rotation expressing progress, body text colliding with the wheel, hub centring — with geometric exemptions for refracting windows and text inside the hub hole.
- **Slide background bleed**: `background.fillRect` writes `a:stretch/a:fillRect`, the prerequisite for `useBgFill` refraction; a missing background asset now aborts the build instead of silently producing an image-less deck.

## 0.2 capabilities

- **Native equations**: `\(...\)` LaTeX in text becomes an editable PowerPoint equation (`a14:m` + OMML, linear text as the legacy fallback); standalone formulas are display equations, inline ones stay inline.
- **Vector icons**: the `icon` element ships 151 Font Awesome Free glyphs, written as `a:custGeom` and fitted with `contain` centering.
- **Curves and crops**: `line.curve` supports polylines, quadratic/cubic Béziers and smooth splines as one shape (preserving the `elementId`); `cropShape custom` writes a picture's custom outline; radial gradients work on shapes, borders and slide backgrounds.
- **Workbench motion panel**: a read-only continuity audit button next to QA, with results that stay until dismissed.

## Install

Published on npm as **[deck-craft-studio](https://www.npmjs.com/package/deck-craft-studio)**. The easiest path is to tell DSH: "install the npm package deck-craft-studio and enable it." CLI-manageable profiles can also run `dsh plugin add deck-craft-studio` (install-only; the package ships prebuilt `lib/`).

The DSH Desktop `desktop` profile is owned by the Electron app: choose this directory in **Plugins → Add plugin** (or let DSH run its own host install entry with the sentence above). The CLI helper refuses that profile rather than pretending to install. Other CLI-manageable profiles are covered in [INSTALL.md](INSTALL.md).

During migration, do not trigger both the old PPT Maker and this plugin's tool suites: their inherited `ppt_*` global names intentionally remain compatible and cannot be registered twice. DeckCraft works without the old plugin.

## Development

Requires Node ≥22.19.0 and npm:

```powershell
npm ci
npm run typecheck
npm run build
npm run check:mounts
npm run check:pack
$env:NODE_OPTIONS='--max-old-space-size=12288'
npx vitest run --no-file-parallelism
```

After changing `src/` or `client/`, rebuild and commit both `lib/index.js` and `lib/client.js`. Never upload font binaries, original user decks or personal data; do not overwrite existing decks or non-empty project directories.

See [docs/STATUS.md](docs/STATUS.md) for measured build/test/install status and [ROADMAP.md](ROADMAP.md) for future modules.
