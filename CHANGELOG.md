# Changelog

All notable changes to Float Islands. The format follows Keep a Changelog and the project uses SemVer.

## [1.3.1-rc.3] — 2026-11-28

### Fixed

- **Compact sidebar did nothing on the live shell.** The "already fits" guard compared the new target height against the CURRENT height of the scroll region. Once the fit was applied the two are identical, so the very next layout pass (any sidebar mutation, any window resize) read it as "nothing to reclaim", removed the inline styles, and the panel jumped back — the switch looked completely dead. The guard now compares against the available height (`innerHeight - column top - chrome`), so the applied state is stable and the panel only reverts when the list really does fill the column.

### Notes

- Live re-measure after the fix (short list, 1494×886): scroll region 562px → 66px, column 850px → 354px, footer y 706 → 210. Then a resize, a sidebar mutation and another resize: height stayed 66px / column stayed 354px across all three passes.
- Regression assertion added to the short-list test (two extra resize passes must not undo the fit); 22 tests pass.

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
