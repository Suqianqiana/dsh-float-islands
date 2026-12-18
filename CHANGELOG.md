# Changelog

All notable changes to Float Islands. The format follows Keep a Changelog and the project uses SemVer.

## [1.5.0] — 2026-12-19

### Changed

- **Entry collection is now the default** (`hideMigrated: true`). A fresh install moves every scanned sidebar entry into the island — panels, knowledge base, footer entries, the account menu, the new-session row and the settings entry whenever the host renders it as a button — and hides their native rows. The first-run opt-in row is removed.
- **The default selection covers everything** (previously new session, account and cost-meter's 今日 were excluded). `migrated: null` now means "all scanned entries". Explicit selections are still supported.
- **Schema 17 → 18**: the upgrade resets `migrated` to the new default rule, turns `hideMigrated` on and keeps every layout choice (position, columns, order, size, shadow, glass, dock switches). `onboarded` is set to true; the field is kept only for compatibility.
- **Cost-meter footer controls are recognised and never collected**: buttons belonging to `dsh-cost-meter` (its `.cm-*` classes / `data-cm-*` markers: icon chips, model-cost expanders, Today/History tabs, card buttons) are dropped by the scanner. They stay in the native footer, are never hidden, and no longer churn the entry list with their changing titles.

### Fixed

- **The docked island slid under the official desktop title bar.** The official Electron desktop sets `html[data-windows-titlebar]` and pads the frame itself (`padding-top: 40px`); the frame's `rect.top` stays 0, so the old measurement put the dock at top 0 and the caption covered its first buttons. The top now adds the frame's computed `padding-top` (still 0 for a browser/fullscreen shell) and re-measures when `data-windows-titlebar` / `data-fullscreen` changes. The third-party Tauri wrapper, which pushes the whole frame down 36px, is unchanged.

### Added

- Preview shell `?official=1` reproduces the official Electron layout (frame padding, no body push) to verify the dock starts below the caption.
- Regression tests: default collect-all selection, settings/new-session inclusion, cost-meter exclusion, 17 → 18 migration, official titlebar padding and pushed-frame titlebar. 58 tests pass.

### Compatibility

- Audited DSH 0.3.0-rc.2 (installed here) and 0.3.0-rc.4 (latest published): sidebar, layout, slots, entry-customization and settings-account UI sources are identical between the two; the 0.3.0 upgrade guides list no plugin-facing breaking change for this plugin. `engines.dsh: >=0.2.2-rc.5` passes DSH's prerelease-aware compatibility check for 0.3.0-rc.2/rc.3/rc.4. No kernel-side compatibility code change was needed beyond the titlebar fix above.

## [1.4.5] — 2026-12-11

### Fixed

- **Without a wallpaper engine the island was a different colour from the native sidebar — in both themes.** The island painted `--dsw-alias-bg-overlay` at 72% with `blur(18px) saturate(140%)` behind it. With nothing to show through, that mix only produced a *different* grey from the app's own column. Measured in the preview shell with the dock sitting next to the native column:
  - dark theme: dock `#24242b` (36,36,43) against the column's `#1b1b1f` (27,27,31) — visibly lighter, and cooler;
  - light theme: dock `#ffffff` against the column's `#f4f4f6` (244,244,246).
  The island now paints the colour that column actually resolves to, flat: the frame's `bg-base` composited with the largest surface wrapper inside the column (the real shell paints its fill on `[class*="_sidebarCol"]`, not on the `<aside>`, so an ancestor walk alone would have handed back the frame colour). Both themes now sample to `rgb(27, 27, 31)` / `rgb(244, 244, 246)` — byte-identical to the column, and the boundary between dock and sidebar is a single flat tone.
- **The drop shadow that made the island look like a card floating on top of the chrome.** It was unconditional (`0 10px 34px rgba(0,0,0,.28)` plus a 1px inset sheen). In the light theme it was very visible: the sampled pixels next to the dock went 211,211,212 → 241,241,243 over ~28px of spilled shadow.

### Added

- **Island shadow switch** (`shadow`, default **off**) in the settings page, right below the liquid-glass rows. Off is the flat, native look; turn it on for a card lifted off the content. Nobody had the switch before, so the 16 → 17 migration lands everyone on "off".
- `docs/preview-native-dark.jpg` and `docs/preview-native-light.jpg`: the no-wallpaper look in both themes, which the README never showed before.

### Changed

- **The frosted recipe is now wallpaper-only.** With no wallpaper engine active the island skips the frost entirely (no `backdrop-filter`, no translucent mix) and paints the native column surface. With a wallpaper engine, nothing changes: `fi-follow-we` still follows its recipe and `fi-solid` is still the opaque fallback.
- The 毛玻璃效果 / Frosted glass setting description now says it applies when a wallpaper engine is active.
- `schemas`: preferences `_v` 16 → 17 (16 → 17 migration keeps every existing field and adds `shadow: false`).

### Notes

- The colour is sampled at runtime (`--fi-surface` on `<html>`) rather than hardcoded, so light, dark and every skin follow automatically; `--dsw-specific-sidebar-fill` is repainted by skins, so consuming it directly is not reliable (see HANDOFF §16).
- A descendant is only accepted as the column surface when it measurably spans at least half the column — otherwise a hovered row or a button would win the vote, and jsdom (no layout) never guesses at all.
- Preview shell gained `?theme=light`, `?cols=N` and `?shadow=1`, and now mirrors the host by painting the column on an inner `.pI_x6G_sidebarCol` wrapper.
- 54 tests pass (7 new: flat native match, translucent compositing, inner-wrapper precedence, wallpaper keeps the frost, shadow off by default, shadow switch, settings row; plus the 16 → 17 migration case).

## [1.4.4] — 2026-12-03

### Fixed

- **A visible hitch every time a dragged tile passed over another entry.** Three separate costs stacked on each slot change:
  1. **React re-rendered the island to preview the new order**, and the browser then had to move DOM nodes inside the island's `backdrop-filter` surface. The drag no longer touches the DOM at all: the arrangement is previewed with transforms (the dragged tile follows the pointer, the neighbours slide into the slots they will occupy) and React is told once, on release.
  2. **The FLIP pass read `offsetLeft`/`offsetTop` right after React had mutated the DOM**, forcing a synchronous layout on every swap — then wrote a start transform, read `offsetWidth` to flush it, and wrote the end value, a second forced layout per moved tile. Slot geometry is now captured once at pointerdown and every displacement is index arithmetic (all tiles share one size in both dock and float mode); the easing runs as a Web Animation, which never touches layout.
  3. **The entry tooltip was re-triggered mid-drag.** Passing over another tile fires `pointerenter`, so the hint bubble popped up under the hand ~150ms later — wrong to look at, and one more `backdrop-filter` layer to paint exactly when the slot changed. Tooltips are now suppressed for the whole gesture.

### Notes

- Measured in Chromium with real mouse events: worst frame delay during a 7-swap drag went from 33–67 ms (2–4 dropped frames) to ~16 ms, i.e. no dropped frame; the tooltip stays hidden (7/7 samples).
- Cursor-to-tile drift stays at −1 px, the order still persists, and no inline transform or gesture class is left behind.
- 47 tests pass (1 new: the drag previews with transforms and never reorders the DOM mid-gesture).

## [1.4.3] — 2026-12-02

### Added

- **Reorder the island by long-press dragging a tile.** Press and hold an entry for ~380ms, then drag: the tile lifts, the neighbours part around it, and the arrangement is stored in `prefs.order`. Moving more than 8px before the hold completes counts as a click or scroll, and a long press that ends without dragging never activates the entry. Works in dock mode (a column) and float mode (a grid) — the drop slot comes from the live tile rectangles, so no axis is assumed. The settings page gained a hint line and a **reset order** button.

### Changed

- **Entry tooltips now use the dock grip's bubble.** The old `span.fi-tip` lived inside the island, which has `overflow:auto`; the dock is 62px wide, so the bubble sat entirely outside the box and was clipped — hovering an entry showed nothing at all. Grip and entries now share the single portaled bubble, so they get the same tint, border, blur, fade and slide. The entry bubble also carries a second line — 长按拖动可调整顺序 — and the slide direction follows whichever side the bubble lands on.

### Fixed

- **The dragged tile ran away from the cursor on every swap.** The FLIP compensation that keeps a reordering tile glued was *assigned* (`flipX = old − new`) instead of accumulated. Each swap moves the tile's layout box, so only the last shift was compensated and the tile jumped a slot when positions changed. Now `flipX += old − new`.

### Notes

- Measured in headless Chromium with real mouse events: `driftX/driftY` stay at −1px (sub-pixel rounding) across three consecutive swaps; the order persists and no gesture class is left behind.
- Neighbour easing softened from `cubic-bezier(.22,1,.36,1)` — 64% of the travel in the first 40ms, which read as a snap — to `.2s cubic-bezier(.2,.75,.3,1)` (30% at 44ms, settled around 200ms).
- 45 tests pass (6 reorder + 4 tooltip cases new).

## [1.4.2] — 2026-11-30

### Fixed

- **The bottom blank came back after cost-meter updated to 1.9.97.** The anonymous wrapper around footer entries switched from `display:contents` to `display:flex`. Our `entriesOf()` only descended through `contents` wrappers, so it stopped reaching the entry shells inside — the Remote shell (its button hidden, but the box itself 42px tall) kept taking space under the cost card. A deep, deepest-first sweep now collapses any shell that contains one of our hidden entries but has no visible content left. Restricted to shells holding a hidden entry, so the cost card's decorative nodes are never touched.

### Notes

- Live: `_footArea` 277px → 227px, `scrollRegion` 497px → 547px, Remote shell `h=42 → display:none`.
- 35 tests pass (one new: a `display:flex` wrapper still releases its empty Remote shell).

## [1.4.1] — 2026-11-29

### Fixed

- **A dead column strip on the right of the island after resizing the columns.** Regression, and the mechanism is worth writing down: the resize gesture writes `--fi-cols` straight into the DOM and only persists `cols` into prefs. On the following render React diffs its style props — and the clamped value often equals the value it already rendered (e.g. 9 before, 9 after clamping 10), so React skips the write and the DOM keeps the dragged, larger number. The island then stays one column wider than its tiles.
- The island now re-asserts the clamped column count after every render, so a stale value written by a gesture (or left over from when more entries were migrated) can never survive.
- Dragging stays unlimited during the gesture — that is what makes it smooth — and the settled value (never more than the tiles on screen) is written back on release.

### Notes

- 34 tests pass; the new one writes an oversized `--fi-cols` into the DOM, forces a re-render and asserts the settled value comes back.

## [1.4.0] — 2026-11-29

First public release of the 1.4 line. Consolidates 1.3.1-rc.1 … 1.4.0-rc.1; no code changes since rc.1.

Headline: the island now **follows the wallpaper engine's liquid glass**, the docked panel gets **square corners, an optional outline and no seam lines**, and the native sidebar **no longer keeps a dead band or flickering entries** at the bottom.

### Added

- Follow the wallpaper engine's left-sidebar liquid glass (full recipe, live), with its own switch.
- Square corners when docked (default), plus an opt-in 1px outline for the docked panel.
- The account dropdown now opens to the right of the island tile that was clicked.

### Fixed

- The dead band at the bottom of the native sidebar: an empty footer box and the wrappers of hidden entries kept ~120px that the workspace list needed.
- Entries flickering back into the sidebar: hiding is keyed on attributes now, so a host re-render cannot un-hide a migrated entry.
- The collapsed native column no longer undoes itself on the next layout pass (removed again in 1.3.1-rc.3; the fix that shipped is the footer collapse).

### Removed

- The `compactSidebar` experiment (shrink the native column to its content) — it was not the requested behaviour.
- The 2px accent strip on the docked island's right edge.
- Docked mode inventing a 36px title bar on shells that have none (the browser build, or the desktop window in fullscreen): the dock-top measurement treated a legitimate `0` as "missing" and fell back to 36px, leaving a strip of wallpaper above the rail.

## [1.4.0-rc.1] — 2026-11-29

### Added

- **Follows the wallpaper engine's left sidebar liquid glass.** When the engine's `左侧栏液态玻璃` is on, the island paints itself with the engine's own recipe instead of its own: the same tint `color-mix`, the same white sheen gradient, the same frost `blur/saturate/brightness/contrast` and the accent-tinted edge — all read straight from the custom properties the engine publishes, so dragging its sliders moves the island in the same frame.
- New switch **跟随左侧栏液态玻璃 / Follow the sidebar liquid glass** (`followWeGlass`, on by default). Off = today's behaviour.
- New switch **吸附时直角 / Square corners when docked** (`dockSquare`, on by default): the docked island's right-hand corners are square unless the user asks for the old 18px rounding.
- New switch **吸附时显示描边 / Outline when docked** (`dockBorder`, off by default): brings the 1px hairline back for users who want the panel edge to read.

### Changed

- The docked island no longer draws an outline or the 2px accent bar on its right edge. Both read as a seam between the island and the native sidebar `(1px rgba(255,255,255,.12) hairline at the top and right, plus the brand-coloured `::after` strip)`; the hairline is now opt-in via `dockBorder` and the accent strip is gone for good.

### Notes

- Contract verified on the live shell: `body[data-we-wallpaper][data-we-glass-page][data-we-left-sidebar=on]`; engine vars live on `body` and are inherited by the island. Island and sidebar then report byte-identical values — background `color(srgb 0.129412 0.101961 0.109804 / 0.64945)` and `backdrop-filter: blur(15px) saturate(1.3) brightness(1.04) contrast(1.01)` on both.
- Seam check by pixel scan: before the fix the column at image x=65 read (88–99, 86–95, 91–97) against a (32–44, 25–37, 26–31) panel; after, the same column reads (28, 21, 23) — identical to its neighbours. The top edge lost its (61,62,71) row the same way.
- 32 tests pass (7 new: follow class on/off/live, square corners default and off, outline default and on).

## [1.3.1-rc.6] — 2026-11-28

### Fixed

- **The footer flickered between "cost card only" and "cost card + 知识中心 + 会话与工作区".** The host re-renders its own footer rows (cost meter ticks, cardian label updates, session-manager state) and React writes `style.display` back onto the *same* node, which resets the priority of our inline `!important` declaration — the entries popped back in, and nothing took them out again until some unrelated mutation triggered a new pass.
- Hiding is now keyed on attributes (`data-fi-hidden` on entries and collapsed panel boxes, `data-fi-foot-hidden` on collapsed footer boxes) backed by a stylesheet rule `[data-fi-hidden], [data-fi-foot-hidden] { display: none !important }`. React never touches attributes it does not own, so a re-render can no longer un-hide a migrated entry. The footer content probe skips anything inside `[data-fi-hidden]`, so the collapse decision no longer depends on what the host did to the inline style a millisecond earlier.
- `restoreNativeButtons()` clears every attribute as well as the inline styles.

### Notes

- Live verification (60 samples, 400ms apart, 24s): `会话与工作区` and `知识中心` stayed ATTR / 0px, footer height stayed 149px, collapsed-box count stayed 3 — a single state for the whole window, no flip.
- 25 tests pass; one new test replays the exact failure: React writes `style.display = 'flex'` back onto a migrated button and the wrapper must stay collapsed.

## [1.3.1-rc.5] — 2026-11-28

### Fixed

- **The last piece of the bottom blank: hidden footer entries left their wrappers behind.** Hiding a migrated button is not enough when the entry is wrapped in a host/plugin-owned box — `div.dshRemoteSidebarEntry` (Remote), `_triggerRow`, plugin footer entries — because the wrapper is not a button and keeps its own padding: a ~40px invisible block sat between the cost card and the account row. Every footer entry box with no visible content left is now collapsed (and its margin zeroed), so the footer shrinks to what is actually shown and the workspace list gets the freed height.
- The collapse is reversible: hidden boxes are tagged `data-fi-foot-hidden`, the tag is cleared at the start of every pass (so content that comes back is measured, not invisible), and `restoreNativeButtons()` clears the styles when the island is disabled.

### Notes

- Live (`_footArea` children, 886px viewport): cost card 97px + 知识中心 34px + 会话与工作区 34px + account row 44px, with the hidden Remote wrapper no longer contributing 42px. Before this fix the same state carried an empty 42px block plus the footer's own 50px shell.
- 24 tests pass, one new: a hidden entry whose wrapper is not a button leaves no hole.

## [1.3.1-rc.4] — 2026-11-28

### Fixed

- **The dead band at the bottom of the native sidebar** (`_footArea`, ~77px: a 50px action box plus a 27px settings box) survived with every element inside hidden, while the workspace list — scrollable and 1348px tall — was starved of exactly that space. The box is now collapsed only when nothing visible is left inside it, so the list runs to the bottom edge and the column keeps its full height.
- **The footer stayed buried once collapsed.** A `display:none` subtree reports a zero box for every descendant, so measuring while hidden could never notice a cost-meter card or an un-migrated entry that came back. The pass now reveals the box before measuring, so content and collapse coexist: content in → footer shown, content gone → collapsed again. `prefs`, injected cards and settings saves all route through the same pass, so re-enabling the cost meter or un-migrating an entry restores the footer on the next frame.

### Removed

- The `compactSidebar` experiment (shrink the native column to its content) and its settings switch. It never matched the requested behaviour, and the real fix is the footer collapse above. No preference field, dictionary keys or dead CSS left behind.

### Notes

- Live: `_footArea` 77px hidden → scroll region grows from 562px to 639px, the workspace list renders to the window edge, column still spans 36 → 886px.
- 23 tests pass, including four footer cases: collapse when empty, keep when a cost card is present, come back when content returns, collapse again when it goes.

## [1.3.1-rc.3] — 2026-11-28

### Fixed

- **Compact sidebar did nothing on the live shell.** The "already fits" guard compared the new target height against the CURRENT height of the scroll region. Once the fit was applied the two are identical, so the very next layout pass (any sidebar mutation, any window resize) read it as "nothing to reclaim", removed the inline styles, and the panel jumped back — the switch looked completely dead. The guard now compares against the available height (`innerHeight - column top - chrome`), so the applied state is stable and the panel only reverts when the list really does fill the column.

### Notes

- Live re-measure after the fix (short list, 1494×886): scroll region 562px → 66px, column 850px → 354px, footer y 706 → 210. Then a resize, a sidebar mutation and another resize: height stayed 66px / column stayed 354px across all three passes.
- Regression assertion added to the short-list test (two extra resize passes must not undo the fit); 22 tests pass.

### Changed

- `compactSidebar` now ships **off**: shrinking the native column is not the outcome the user asked for (the column must keep reaching the bottom), so the switch stays only as a comparison aid. Default behaviour is the untouched host layout.
- The settings page tests wait for the settings tree to commit instead of a fixed 80ms, which made one schema-migration test flaky under a loaded runner.

## [1.3.1-rc.2] — 2026-11-28

### Changed

- The account dropdown now opens to the **right** of the island tile, top-aligned, and flips or clamps itself back into the viewport when there is no room. After a click the pointer and the eye are already on the right, and the menu no longer covers the island column. Verified on the live shell.

### Added

- **Compact sidebar** (`compactSidebar`, on by default): once the entries live in the island, the native column shrinks to its real content height, so the space vacated by migrated entries stops being a dead block between the workspace list and the cost cards.
- A "Compact sidebar" switch in settings, right below "Hide migrated native entries"; turning it off restores the untouched native layout.

### Fixed

- The bottom gap that survived three earlier rounds. Root cause: the scroll chain is `flex: 1 1 0%` all the way down, so the shell grid stretches the column to the full frame height while its only content is the (short) workspace list — and every auto-height override resolves the intrinsic height to 0, squashing the list. The fix hands the scroll region an explicit height equal to its measured content (plus the scroll area's leading offset), capped by the viewport, and lets the column size itself. A list that already fills or overflows the column is left completely untouched.

### Notes

- Live measurements on DSH 0.2.2-rc.5 (1494×886 viewport): short content → scroll region 562px → 66px, column 850px → 354px, footer moves y=706 → y=210, workspace rows keep `clientHeight 56` (nothing squashed); long content → no inline styles written at all.

## [1.3.1-rc.1] — 2026-11-28

### Fixed

- The account dropdown (host `<Menu portal>`, positioned with CSS `anchor()` against the native trigger) now re-anchors next to the island tile that was clicked when its native row is migrated/hidden, instead of popping up at the empty native spot. Implemented purely with short-lived inline styles on the portaled card; the host component and its CSS-anchor machinery are untouched.

### Investigated (no code change)

- "Today's cost" entry composition: `dsh-cost-meter` injects a `div.cm-footer-stack` through the `sidebar.footer.action` slot — it is not a `button`, so the island scanner never migrates it; what the settings list shows as excluded is a legacy label-regex fallback. The three visible cost components (today's total, peak/off-peak bar, model summary) render in place and are not entries.
- Bottom gap: live DOM measurement confirmed the gap is `scrollRegion { flex: 1 1 0%; height: 646px }` stretching while its only real content (`regionArea`, the workspace list) is 188px. Six experimental flex overrides were measured on the live host; every one collapsed the workspace list (`clientHeight: 0`), reproducing the previously rejected "squashed list" result. Conclusion: the gap cannot be fixed by flex/height overrides on these containers without harming the workspace list; left as-is pending a different approach. No CSS from this investigation was kept.

## [1.3.0] — 2026-11-27

First public release. Consolidates 1.3.0-rc.1 (robust entry sourcing, scanner
hardening) and 1.3.0-rc.2 (i18n, preference migrations, conservative defaults,
package metadata); no code changes since rc.2. Package renamed to
`dsh-float-islands` and verified on DSH 0.2.2-rc.5 after a full restart.

## [1.3.0-rc.2] — 2026-11-27

### Added

- Bilingual UI: runtime copy lives in one dictionary registered with `ctx.locale`, with Chinese as the built-in fallback when a host has no locale service.
- Versioned preference migrations (`_v` 15 → 16): a schema bump now upgrades the stored object instead of resetting it.
- One-time first-run row in settings ("hide native entries" / "later").
- Package metadata for publishing: `dsh.manifestVersion`, `engines.dsh`, MIT license, author, keywords, icon, repository/homepage/bugs.
- `README.en.md`, three preview screenshots rendered from the real client, and `docs/`.
- `scripts/rename.mjs`: rewrites the package name in every file that spells it out.
- Regression suite (`npm test`, 17 cases) plus GitHub Actions CI.

### Changed

- A fresh install no longer hides the host's native sidebar entries: hiding is opt-in, existing profiles keep their stored choice.
- Package renamed from `@local/dsh-float-islands` to `dsh-float-islands`; `private` is now false and `./package.json` is exported.

## [1.3.0-rc.1] — 2026-11-27

### Added

- Second entry channel: panels come from `ctx.slots.entriesOfSlot('sidebar.panellist')`, so a panel that is unpinned into the native More menu (or whose sidebar row is not rendered) still appears in the island with its icon.
- Cached SVG icons per entry id.
- `layout.selectPanel(id)` fallback for activating a panel whose native row is gone.

### Changed

- The scanner watches the sidebar subtree only, coalesces to one pass per frame and publishes only when the content signature changes.
- A scan that finds no native row keeps the previous entry list instead of blanking the island and the settings draft.
- Drag and stored positions are clamped into the viewport; the settings page gained "reset position"; the dock re-measures its top edge on window resize.
- Visibility pass builds a Map instead of calling `entries.find()` per button.

### Fixed

- `button[class*="_trigger"]` was turned into a descendant selector by the scan loop and never matched; zones are now explicit.
- Session-row buttons inside the sidebar are ignored.

## [1.2.3] — 2026-11

### Fixed

- Fast drags no longer lose the pointer (pointer capture), positions are written directly from the pointer event, and the transform rides on custom properties so React re-renders cannot reset it mid-drag.
- Grip tooltip no longer flickers while dragging.

## [1.2.0] — 2026-11

### Added

- Column count drag handle and a columns selector.
- Settings apply immediately except entry migration, which is staged behind Save.

### Fixed

- Popup-type entries opened from the island no longer close themselves on the conversation page.
