import test from 'node:test';
import assert from 'node:assert/strict';
import { createHost, mount, sidebarHtml } from './host.mjs';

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
  assert.equal(app.tiles().length, 4);
  host.w.document.querySelectorAll('[data-slot="sidebar"] button').forEach((el) => el.remove());
  await app.settle(160);
  assert.equal(app.tiles().length, 4, 'a transient unrender must keep the last known entries');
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
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true, migrated: ['账号菜单'] } });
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
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true, migrated: ['账号菜单'] } });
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
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true, migrated: ['Remote'] } });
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
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true, migrated: ['Remote'] } });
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
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true, migrated: ['Remote'] } });
  t.after(() => app.teardown());
  await app.settle(260);
  assert.equal(shell.getAttribute('data-fi-foot-hidden'), '1', 'the hidden entry shell is collapsed');
  assert.notEqual(wrap.style.display, 'none', 'the wrapper holding the cost card survives');
});
