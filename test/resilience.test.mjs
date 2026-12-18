import test from 'node:test';
import assert from 'node:assert/strict';
import { createHost, mount, sidebarHtml } from './host.mjs';

const ALL_ENTRIES = ['插件', '插件商店', '定时任务', '知识中心', '账号菜单', '设置', '新建会话'];
const REORDERED = ['插件商店', '定时任务', '插件', '知识中心', '账号菜单', '设置', '新建会话'];
const STORED_ORDER = ['知识中心', '插件', '插件商店', '定时任务', '账号菜单', '设置', '新建会话'];

test('a panel row that disappears keeps its tile and falls back to selectPanel', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true } });
  t.after(() => app.teardown());
  const row = host.w.document.querySelector('[data-slot="sidebar"] button[aria-label="定时任务"]');
  row.closest('._panelEntry').remove();
  await app.settle(160);
  assert.ok(app.tiles().includes('定时任务'), 'registry keeps the entry alive');
  assert.equal(await app.click('定时任务'), true);
  assert.deepEqual(app.layoutCalls, ['panel-2'], 'a missing row activates through the layout service');
});

test('an empty scan never wipes the island', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  assert.equal(app.tiles().length, ALL_ENTRIES.length);
  host.w.document.querySelectorAll('[data-slot="sidebar"] button').forEach((el) => el.remove());
  await app.settle(160);
  assert.equal(app.tiles().length, ALL_ENTRIES.length, 'a transient unrender must keep the last known entries');
});

test('session-row buttons inside the sidebar are not entries', async (t) => {
  const html = sidebarHtml().replace('<div class="_panelList">',
    '<div class="_panelList"></div><div data-row-key="s1"><button aria-label="会话一">S</button></div><div class="_panelList">');
  const host = await createHost(html);
  const app = await mount(host);
  t.after(() => app.teardown());
  assert.ok(!app.tiles().includes('会话一'));
});

test('a tile keeps its icon after its row is unpinned at runtime', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true } });
  t.after(() => app.teardown());
  assert.ok(app.tile('插件商店').innerHTML.includes('<svg'));
  host.w.document.querySelector('[data-slot="sidebar"] button[aria-label="插件商店"]').closest('._panelEntry').remove();
  await app.settle(160);
  assert.ok(app.tiles().includes('插件商店'));
  assert.ok(app.tile('插件商店').innerHTML.includes('<svg'), 'the cached icon must survive the unpin');
});

test('the account menu is relocated next to the island tile (1.3.1)', async (t) => {
  const host = await createHost(sidebarHtml());
  // Account is excluded by default, so opt it in explicitly like a user would.
  const app = await mount(host, { prefs: { _v: 18, hideMigrated: true, migrated: ['账号菜单'] } });
  t.after(() => app.teardown());
  assert.ok(app.tiles().includes('账号菜单'), 'account entry is migrated into the island');

  // Simulate the host's portaled account menu appearing on click.
  const menu = host.w.document.createElement('div');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('data-anchor-side', 'top');
  host.w.document.body.appendChild(menu);

  await app.click('账号菜单');
  await app.settle(60);

  assert.equal(menu.style.position, 'fixed', 'inline position overrides CSS anchor');
  assert.equal(menu.style.positionAnchor, 'none', 'CSS anchor positioning is disabled');
  assert.equal(menu.style.zIndex, '2147483000', 'menu is raised above the island');
  assert.equal(menu.style.bottom, 'auto', 'the card is top-aligned, not bottom-anchored');
  assert.equal(menu.style.left, '8px', 'no room on the right in a zero-width layout, so it clamps');
});

test('the account menu sits to the right of the clicked tile (1.3.1-rc.2)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 18, hideMigrated: true, migrated: ['账号菜单'] } });
  t.after(() => app.teardown());

  const tile = app.tile('账号菜单');
  assert.ok(tile, 'account tile exists');
  tile.getBoundingClientRect = () => ({ x: 10, y: 300, top: 300, bottom: 344, left: 10, right: 55, width: 45, height: 44 });

  const menu = host.w.document.createElement('div');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('data-anchor-side', 'top');
  Object.defineProperty(menu, 'offsetWidth', { value: 200, configurable: true });
  Object.defineProperty(menu, 'offsetHeight', { value: 120, configurable: true });
  host.w.document.body.appendChild(menu);

  await app.click('账号菜单');
  await app.settle(60);

  assert.equal(menu.style.left, '63px', 'left edge = tile right edge + 8px gap');
  assert.equal(menu.style.top, '300px', 'top edge lines up with the tile');
});

test('a host without a layout service does not throw on click', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { noLayout: true, prefs: { _v: 16 } });
  t.after(() => app.teardown());
  host.w.document.querySelector('[data-slot="sidebar"] button[aria-label="插件"]').closest('._panelEntry').remove();
  await app.settle(160);
  await app.click('插件');
  assert.deepEqual(app.warnings.filter((w) => w.includes('selectPanel')), [], 'a missing service must not warn');
  assert.ok(app.tiles().includes('插件'), 'the tile stays reachable');
});

test('an empty native footer collapses so the list reaches the bottom (1.3.1-rc.4)', async (t) => {
  const html = sidebarHtml().replace('<div class="cm-footer-stack">今日 0</div>', '');
  const host = await createHost(html);
  const doc = host.w.document;
  const foot = doc.querySelector('[class*="_footArea"]');
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true } });
  t.after(() => app.teardown());
  await app.settle(240);
  assert.equal(foot.style.display, 'none', 'a footer with only hidden entries is collapsed away');
});

test('a footer that still holds a cost card stays visible (1.3.1-rc.4)', async (t) => {
  const host = await createHost(sidebarHtml());
  const doc = host.w.document;
  const foot = doc.querySelector('[class*="_footArea"]');
  const card = doc.querySelector('.cm-footer-stack');
  // jsdom has no layout: give the card a real box so the visibility probe sees it.
  Object.defineProperty(card, 'offsetWidth', { value: 240, configurable: true });
  Object.defineProperty(card, 'offsetHeight', { value: 48, configurable: true });
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true } });
  t.after(() => app.teardown());
  await app.settle(240);
  assert.notEqual(foot.style.display, 'none', 'the foot area must survive while it still shows something');
});

test('the collapsed footer comes back when the island is disabled (1.3.1-rc.4)', async (t) => {
  const html = sidebarHtml().replace('<div class="cm-footer-stack">今日 0</div>', '');
  const host = await createHost(html);
  const doc = host.w.document;
  const foot = doc.querySelector('[class*="_footArea"]');
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true, enabled: false } });
  t.after(() => app.teardown());
  await app.settle(240);
  assert.notEqual(foot.style.display, 'none', 'a disabled island must leave the native footer alone');
});

test('a footer that gets content again is shown again (1.3.1-rc.4)', async (t) => {
  const html = sidebarHtml().replace('<div class="cm-footer-stack">今日 0</div>', '');
  const host = await createHost(html);
  const doc = host.w.document;
  const foot = doc.querySelector('[class*="_footArea"]');
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true } });
  t.after(() => app.teardown());
  await app.settle(240);
  assert.equal(foot.style.display, 'none', 'empty footer starts collapsed');

  // The cost meter (or any footer plugin) injects its card again.
  const card = doc.createElement('div');
  card.className = 'cm-footer-stack';
  card.textContent = '今日 ¥0';
  Object.defineProperty(card, 'offsetWidth', { value: 240, configurable: true });
  Object.defineProperty(card, 'offsetHeight', { value: 40, configurable: true });
  foot.appendChild(card);
  await app.settle(260);
  assert.notEqual(foot.style.display, 'none', 'the footer must come back with its content');

  // And it collapses again once the content disappears.
  card.remove();
  await app.settle(260);
  assert.equal(foot.style.display, 'none', 'and collapse again when it is gone');
});

test('a hidden entry leaves no hole when its wrapper is not a button (1.3.1-rc.5)', async (t) => {
  // The host/plugin footer entries are wrapped in divs (dshRemoteSidebarEntry,
  // _triggerRow, ...). Hiding the inner button leaves the wrapper's own padding
  // behind as an invisible block, which was the remaining bottom blank.
  const html = sidebarHtml().replace(
    '<div class="cm-footer-stack">今日 0</div>',
    '<div class="remoteWrap"><button aria-label="Remote">R</button></div><div class="cm-footer-stack">今日 0</div>'
  );
  const host = await createHost(html);
  const doc = host.w.document;
  const wrap = doc.querySelector('.remoteWrap');
  const foot = doc.querySelector('[class*="_footArea"]');
  const card = doc.querySelector('.cm-footer-stack');
  Object.defineProperty(card, 'offsetWidth', { value: 240, configurable: true });
  Object.defineProperty(card, 'offsetHeight', { value: 48, configurable: true });
  const app = await mount(host, { prefs: { _v: 18, hideMigrated: true, migrated: ['Remote'] } });
  t.after(() => app.teardown());
  await app.settle(260);
  assert.equal(wrap.getAttribute('data-fi-foot-hidden'), '1', 'the wrapper itself is collapsed');
  assert.equal(wrap.style.display, 'none');
  assert.notEqual(foot.style.display, 'none', 'the cost card keeps the footer alive');
});

test('a host re-render cannot un-hide a migrated entry (1.3.1-rc.6)', async (t) => {
  const html = sidebarHtml().replace(
    '<div class="cm-footer-stack">今日 0</div>',
    '<div class="remoteWrap"><button aria-label="Remote">R</button></div><div class="cm-footer-stack">今日 0</div>'
  );
  const host = await createHost(html);
  const doc = host.w.document;
  const wrap = doc.querySelector('.remoteWrap');
  const btn = wrap.querySelector('button');
  const card = doc.querySelector('.cm-footer-stack');
  Object.defineProperty(card, 'offsetWidth', { value: 240, configurable: true });
  Object.defineProperty(card, 'offsetHeight', { value: 48, configurable: true });
  const app = await mount(host, { prefs: { _v: 18, hideMigrated: true, migrated: ['Remote'] } });
  t.after(() => app.teardown());
  await app.settle(260);
  assert.equal(btn.getAttribute('data-fi-hidden'), '1');
  assert.equal(wrap.getAttribute('data-fi-foot-hidden'), '1');

  // The host (cost meter, cardian, session manager) re-renders its own row and
  // React writes style.display back onto the same node, erasing our inline
  // !important. That is what made the footer pop in and out on the live shell.
  btn.style.display = 'flex';
  doc.querySelector('[data-slot="sidebar"]').appendChild(doc.createElement('span'));
  await app.settle(220);
  assert.equal(btn.getAttribute('data-fi-hidden'), '1', 'the attribute survives the re-render');
  assert.equal(wrap.getAttribute('data-fi-foot-hidden'), '1', 'the wrapper stays collapsed');
});

test('the island follows the wallpaper engine liquid glass recipe (1.4.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const doc = host.w.document;
  doc.body.setAttribute('data-we-wallpaper', '');
  doc.body.setAttribute('data-we-glass-page', '');
  doc.body.setAttribute('data-we-left-sidebar', 'on');
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  await app.settle(140);
  const root = doc.querySelector('[data-float-islands]');
  assert.ok(root.className.includes('fi-follow-we'), 'the follow class is applied');
  assert.ok(!root.className.includes('fi-solid'), 'frost survives an active wallpaper while following');
});

test('turning the follow switch off restores the opaque island (1.4.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const doc = host.w.document;
  doc.body.setAttribute('data-we-wallpaper', '');
  doc.body.setAttribute('data-we-glass-page', '');
  doc.body.setAttribute('data-we-left-sidebar', 'on');
  const app = await mount(host, { prefs: { _v: 16, followWeGlass: false } });
  t.after(() => app.teardown());
  await app.settle(140);
  const root = doc.querySelector('[data-float-islands]');
  assert.ok(!root.className.includes('fi-follow-we'));
  assert.ok(root.className.includes('fi-solid'), 'without following, a wallpaper keeps today\'s solid island');
});

test('the follow class disappears when the engine turns its sidebar glass off (1.4.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const doc = host.w.document;
  doc.body.setAttribute('data-we-glass-page', '');
  doc.body.setAttribute('data-we-left-sidebar', 'on');
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  await app.settle(140);
  const root = doc.querySelector('[data-float-islands]');
  assert.ok(root.className.includes('fi-follow-we'));
  doc.body.removeAttribute('data-we-left-sidebar');
  await app.settle(160);
  assert.ok(!root.className.includes('fi-follow-we'), 'the engine switch is followed live');
});

test('the docked island is square by default (1.4.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  await app.settle(120);
  const root = host.w.document.querySelector('[data-float-islands]');
  assert.ok(root.className.includes('fi-docked'), 'default mode is docked');
  assert.ok(root.className.includes('fi-square'), 'docked corners default to square');
});

test('turning dockSquare off brings the rounded dock back (1.4.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16, dockSquare: false } });
  t.after(() => app.teardown());
  await app.settle(120);
  const root = host.w.document.querySelector('[data-float-islands]');
  assert.ok(!root.className.includes('fi-square'));
});

test('the docked island has no outline by default (1.4.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  await app.settle(120);
  const root = host.w.document.querySelector('[data-float-islands]');
  assert.ok(!root.className.includes('fi-dock-border'), 'no seam hairline unless asked for');
});

test('the docked outline switch brings the hairline back (1.4.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16, dockBorder: true } });
  t.after(() => app.teardown());
  await app.settle(120);
  const root = host.w.document.querySelector('[data-float-islands]');
  assert.ok(root.className.includes('fi-dock-border'));
});

test('a shell without a title bar does not reserve one (1.4.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  await app.settle(200);
  const root = host.w.document.documentElement;
  // jsdom reports a frame at top 0, exactly like the browser build does.
  assert.equal(root.style.getPropertyValue('--fi-dock-top'), '0px', 'no invented title bar');
});

test('the official desktop caption padding is part of the dock top (1.5.0)', async (t) => {
  // Official Electron desktop: html[data-windows-titlebar] and the frame
  // itself carries padding-top: 40px, while its rect.top stays 0. Measuring
  // only rect.top put the dock at 0 and let the caption cover its first tile.
  const html = sidebarHtml().replace(
    '<div class="pI_x6G_frame">',
    '<div class="pI_x6G_frame" style="padding-top: 40px">'
  );
  const host = await createHost(html);
  const root = host.w.document.documentElement;
  root.setAttribute('data-windows-titlebar', '');
  root.style.setProperty('--dsh-windows-titlebar-height', '40px');
  const app = await mount(host, { prefs: { _v: 18 } });
  t.after(() => app.teardown());
  await app.settle(200);
  assert.equal(root.style.getPropertyValue('--fi-dock-top'), '40px',
    'the dock starts below the caption-drawn title bar');
});

test('a wrapper that pushes the frame down keeps its frame top (1.5.0)', async (t) => {
  // Tauri wrapper: the whole frame already sits 36px down; its own padding is 0.
  const host = await createHost(sidebarHtml());
  const frame = host.w.document.querySelector('[class*="_frame"]');
  frame.getBoundingClientRect = () => ({
    x: 0, y: 36, top: 36, bottom: 936, left: 0, right: 1400, width: 1400, height: 900,
    toJSON() { return this; },
  });
  const app = await mount(host, { prefs: { _v: 18 } });
  t.after(() => app.teardown());
  await app.settle(200);
  assert.equal(host.w.document.documentElement.style.getPropertyValue('--fi-dock-top'), '36px');
});

test('a stale column count can never leave a dead column (1.4.1)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16, cols: 99 } });
  t.after(() => app.teardown());
  await app.settle(160);
  const doc = host.w.document;
  const root = doc.querySelector('[data-float-islands]');
  const tiles = root.querySelectorAll('.fi-tile').length;
  assert.ok(tiles > 0);
  assert.equal(root.style.getPropertyValue('--fi-cols'), String(tiles), 'the grid matches the tiles that render');

  // The resize gesture writes the dragged value straight into the DOM. React
  // skips style props whose value did not change, so the re-render alone would
  // leave the island wider than its tiles — the re-assert must fix it.
  root.style.setProperty('--fi-cols', String(tiles + 5));
  app.settingsHost.querySelector('input[aria-label="显示入口名称"]').click();
  await app.settle(160);
  assert.equal(root.style.getPropertyValue('--fi-cols'), String(tiles), 'a re-render puts the settled value back');
});

test('a footer wrapper that is not display:contents still releases its empty shell (1.4.2)', async (t) => {
  // cost-meter 1.9.97 wraps footer entries in a display:flex div instead of
  // display:contents. The empty Remote shell inside must still be collapsed.
  const html = sidebarHtml().replace(
    '<div class="cm-footer-stack">今日 0</div>',
    '<div class="cmWrap"><div class="remoteShell"><button aria-label="Remote">R</button></div><div class="cm-footer-stack">今日 0</div></div>'
  );
  const host = await createHost(html);
  const doc = host.w.document;
  const shell = doc.querySelector('.remoteShell');
  const wrap = doc.querySelector('.cmWrap');
  const card = doc.querySelector('.cm-footer-stack');
  Object.defineProperty(card, 'offsetWidth', { value: 240, configurable: true });
  Object.defineProperty(card, 'offsetHeight', { value: 48, configurable: true });
  const app = await mount(host, { prefs: { _v: 18, hideMigrated: true, migrated: ['Remote'] } });
  t.after(() => app.teardown());
  await app.settle(260);
  assert.equal(shell.getAttribute('data-fi-foot-hidden'), '1', 'the hidden entry shell is collapsed');
  assert.notEqual(wrap.style.display, 'none', 'the wrapper holding the cost card survives');
});
// ---------- long-press reorder (1.4.3) ----------
// jsdom lays nothing out, so each tile gets a synthetic vertical stack: tile i
// occupies y = i*52 .. i*52+44. That is exactly the dock geometry the gesture
// reads at pointerdown.
function stackTiles(app, h = 44, gap = 8) {
  const tiles = [...app.islandHost.querySelectorAll('.fi-tile')];
  tiles.forEach((el, i) => {
    const top = i * (h + gap);
    el.getBoundingClientRect = () => ({
      x: 0, y: top, top, bottom: top + h, left: 0, right: h, width: h, height: h,
      toJSON() { return this; },
    });
  });
  return tiles;
}
function pointer(w, target, type, x, y) {
  target.dispatchEvent(new w.MouseEvent(type, {
    bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0,
  }));
}

test('long-press a tile and drag it into another slot (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  assert.deepEqual(app.tiles(), ALL_ENTRIES, 'natural order first');

  const tiles = stackTiles(app);
  pointer(host.w, tiles[0], 'pointerdown', 22, 22);
  await app.settle(120);
  assert.equal(app.prefs(), null, 'nothing is stored before the hold completes');

  await app.settle(400);                    // hold: the gesture arms
  pointer(host.w, host.w.document, 'pointermove', 22, 144);
  await app.settle(40);                     // one frame for the drop target
  pointer(host.w, host.w.document, 'pointerup', 22, 144);
  await app.settle(140);

  assert.deepEqual(app.tiles(), REORDERED,
    'the pressed tile lands after 定时任务');
  assert.deepEqual(app.prefs()?.order, REORDERED,
    'the arrangement is persisted');
});

test('the stored arrangement is applied on mount (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16, order: ['知识中心', '插件'] } });
  t.after(() => app.teardown());
  assert.deepEqual(app.tiles(), STORED_ORDER,
    'listed ids first in their order, unlisted ones keep their natural place after');
});

test('a long press without dragging never activates the entry (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  const tiles = stackTiles(app);

  let hits = 0;
  host.w.document.querySelector('[data-slot="sidebar"] button[aria-label="插件商店"]')
    .addEventListener('click', () => { hits += 1; });

  pointer(host.w, tiles[1], 'pointerdown', 22, 74);
  await app.settle(440);
  pointer(host.w, host.w.document, 'pointerup', 22, 74);
  // Browsers deliver the click after the release; it must be swallowed.
  pointer(host.w, tiles[1], 'click', 22, 74);
  await app.settle(60);

  assert.equal(hits, 0, 'a long press must not open a panel');
  assert.deepEqual(app.layoutCalls, [], 'and must not fall through to the layout service');
  assert.equal(app.prefs()?.order, undefined, 'and must not write an order');
  assert.deepEqual(app.tiles(), ALL_ENTRIES);
});

test('a short press still activates the entry (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  const tiles = stackTiles(app);
  // The native row is present, so activation goes through it (not the layout
  // service fallback) — count the clicks it really receives.
  let hits = 0;
  host.w.document.querySelector('[data-slot="sidebar"] button[aria-label="定时任务"]')
    .addEventListener('click', () => { hits += 1; });

  pointer(host.w, tiles[2], 'pointerdown', 22, 126);
  await app.settle(80);
  pointer(host.w, host.w.document, 'pointerup', 22, 126);
  pointer(host.w, tiles[2], 'click', 22, 126);
  await app.settle(80);

  assert.equal(hits, 1, 'a normal click reaches the native entry');
});

test('moving before the hold completes cancels the reorder (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  const tiles = stackTiles(app);

  pointer(host.w, tiles[0], 'pointerdown', 22, 22);
  await app.settle(60);
  pointer(host.w, host.w.document, 'pointermove', 22, 90);   // beyond the slop, still early
  await app.settle(460);
  pointer(host.w, host.w.document, 'pointerup', 22, 90);
  await app.settle(80);

  assert.equal(app.prefs()?.order, undefined, 'no arrangement is written');
  assert.deepEqual(app.tiles(), ALL_ENTRIES);
  assert.equal(host.w.document.querySelectorAll('.fi-reordering').length, 0, 'no gesture state is left behind');
});

test('the settings page documents the gesture and can reset the order (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16, order: ['知识中心', '插件'] } });
  t.after(() => app.teardown());
  assert.ok(app.settingsText().includes('长按'), 'the hint is rendered');
  const reset = [...app.settingsHost.querySelectorAll('.fi-mini')]
    .find((b) => b.textContent === '恢复默认顺序');
  assert.ok(reset, 'reset-order button exists');
  assert.equal(reset.disabled, false, 'enabled while an arrangement is stored');
  reset.dispatchEvent(new host.w.MouseEvent('click', { bubbles: true, cancelable: true }));
  await app.settle(120);
  assert.deepEqual(app.prefs()?.order, [], 'the order is cleared');
  assert.deepEqual(app.tiles(), ALL_ENTRIES, 'and the island returns to natural order');
});

// ---------- shared tooltip (1.4.3) ----------
// React synthesises enter/leave from pointerover/pointerout, so the harness
// fires those with an explicit relatedTarget outside the island.
function hover(w, el) {
  el.dispatchEvent(new w.MouseEvent('pointerover', {
    bubbles: true, relatedTarget: w.document.body,
  }));
}

test('hovering an entry shows the shared bubble with the reorder hint (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());

  const tip = host.w.document.querySelector('.fi-portal-tip');
  assert.ok(tip, 'exactly one portaled bubble is mounted on <body>');
  assert.equal(host.w.document.querySelectorAll('.fi-portal-tip').length, 1);

  const tile = app.tile('插件');
  assert.equal(tile.querySelector('.fi-tip'), null, 'no in-tree bubble is left (it was clipped by the island)');

  hover(host.w, tile);
  await app.settle(240);
  assert.ok(tip.classList.contains('fi-show'), 'the bubble is shown');
  assert.equal(tip.querySelector('b').textContent, '插件', 'the entry name is the title');
  assert.equal(tip.querySelector('small').textContent, '长按拖动可调整顺序', 'and the reorder hint is the subtitle');
  assert.equal(tip.style.left, '12px', 'placed to the right of a zero-width tile');
});

test('the grip keeps its own tooltip on the same bubble (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  const tip = host.w.document.querySelector('.fi-portal-tip');
  const grip = app.islandHost.querySelector('.fi-grip');
  hover(host.w, grip);
  await app.settle(80);
  assert.equal(tip.querySelector('b').textContent, '吸附中');
  assert.ok(/点击展开/.test(tip.querySelector('small').textContent));
});

test('moving the pointer away hides the bubble (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  const tip = host.w.document.querySelector('.fi-portal-tip');
  const tile = app.tile('插件');
  hover(host.w, tile);
  await app.settle(240);
  assert.ok(tip.classList.contains('fi-show'));
  tile.dispatchEvent(new host.w.MouseEvent('pointerout', {
    bubbles: true, relatedTarget: host.w.document.body,
  }));
  await app.settle(80);
  assert.equal(tip.classList.contains('fi-show'), false, 'the bubble is dismissed');
});

test('an entry label with markup is escaped in the bubble (1.4.3)', async (t) => {
  const html = sidebarHtml().replace('aria-label="插件"', 'aria-label="插件<b>x</b>"');
  const host = await createHost(html);
  const app = await mount(host);
  t.after(() => app.teardown());
  const tip = host.w.document.querySelector('.fi-portal-tip');
  const tile = [...app.islandHost.querySelectorAll('.fi-tile')]
    .find((el) => (el.getAttribute('aria-label') || '').includes('<b>'));
  assert.ok(tile, 'the odd label was scanned');
  hover(host.w, tile);
  await app.settle(240);
  assert.equal(tip.querySelectorAll('b').length, 1, 'the label did not inject its own markup');
  assert.ok(tip.querySelector('b').textContent.includes('<b>x</b>'));
});

test('an entry carries no native title, so only one hint can show (1.4.3)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  const tiles = [...app.islandHost.querySelectorAll('.fi-tile')];
  assert.ok(tiles.length > 0);
  for (const tile of tiles) {
    assert.equal(tile.hasAttribute('title'), false,
      'a title attribute makes the browser pop its own tooltip next to our bubble');
    assert.ok(tile.getAttribute('aria-label'), 'the accessible name is kept');
  }
});

test('a reorder drag previews with transforms and never reorders the DOM (1.4.4)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  const before = app.tiles();
  const tiles = stackTiles(app);

  pointer(host.w, tiles[0], 'pointerdown', 22, 22);
  await app.settle(440);
  pointer(host.w, host.w.document, 'pointermove', 22, 144);
  await app.settle(60);

  // Mid-gesture: React has not been told anything, so the DOM order is
  // untouched — the preview lives entirely in transforms. That is what keeps a
  // slot change from costing a render plus a repaint of the island.
  assert.deepEqual(app.tiles(), before, 'the DOM order is unchanged during the drag');
  const moved = tiles.filter((el) => el.style.transform);
  assert.ok(moved.length > 0, 'neighbours are displaced with transforms');
  assert.ok(moved.every((el) => /translate3d\(/.test(el.style.transform)), 'and only by translating');

  pointer(host.w, host.w.document, 'pointerup', 22, 144);
  await app.settle(160);

  assert.deepEqual(app.tiles(), REORDERED, 'the release commits the new order');
  await app.settle(340);   // the dragged tile is still flying into its slot
  const left = [...app.islandHost.querySelectorAll('.fi-tile')].filter((el) => el.style.transform);
  assert.equal(left.length, 0, 'no preview transform is left behind');
  assert.equal(app.islandHost.querySelectorAll('.fi-drag-tile').length, 0);
  assert.equal(app.islandHost.querySelectorAll('.fi-reordering').length, 0);
});
