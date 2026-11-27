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

/** Geometry of the real shell: 886px viewport, 850px column starting at y=36. */
function stubSidebarGeometry(host, options = {}) {
  const doc = host.w.document;
  const col = doc.querySelector('[class*="_sidebarCol"]');
  const sr = col.querySelector('[class*="_scrollRegion"]');
  const ra = col.querySelector('[class*="_regionArea"]');
  Object.defineProperty(host.w, 'innerHeight', { value: 886, configurable: true });
  col.getBoundingClientRect = () => ({ x: 62, y: 36, top: 36, bottom: 886, width: 280, height: 850, left: 62, right: 342 });
  sr.getBoundingClientRect = () => ({ x: 70, y: 144, top: 144, bottom: 706, width: 264, height: 562, left: 70, right: 334 });
  ra.getBoundingClientRect = () => ({ x: 70, y: 154, top: 154, width: 264, height: 56, left: 70, right: 334, bottom: 210 });
  Object.defineProperty(ra, 'scrollHeight', { value: options.content ?? 56, configurable: true });
  return { col, sr, ra };
}

test('the native column shrinks to its content once entries moved out (1.3.1-rc.2)', async (t) => {
  const host = await createHost(sidebarHtml());
  const { col, sr } = stubSidebarGeometry(host);
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true } });
  t.after(() => app.teardown());
  await app.settle(220);
  assert.equal(sr.style.height, '66px', 'scroll region is capped at content + the 10px leading offset');
  assert.equal(sr.style.flex, '0 0 auto', 'the region stops growing');
  assert.equal(col.style.height, 'fit-content', 'the column sizes itself');
  assert.equal(col.style.alignSelf, 'start', 'and stops stretching in the shell grid');

  // Regression (1.3.1-rc.3): the first version compared the target against the
  // CURRENT height, so every later pass read the applied fit as "nothing to
  // reclaim" and undid it — the switch looked dead on the live shell.
  host.w.dispatchEvent(new host.w.Event('resize'));
  await app.settle(60);
  assert.equal(sr.style.height, '66px', 'a second pass keeps the fit instead of undoing it');
  host.w.dispatchEvent(new host.w.Event('resize'));
  await app.settle(60);
  assert.equal(sr.style.height, '66px', 'and it stays put over repeated passes');
});

test('a list that already fills the column keeps the native layout (1.3.1-rc.2)', async (t) => {
  const host = await createHost(sidebarHtml());
  const { col, sr } = stubSidebarGeometry(host, { content: 900 });
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true } });
  t.after(() => app.teardown());
  await app.settle(220);
  assert.equal(sr.style.height, '', 'no inline height when the content overflows anyway');
  assert.equal(col.style.height, '', 'the column keeps its native stretch');
});

test('turning compactSidebar off restores the native column (1.3.1-rc.2)', async (t) => {
  const host = await createHost(sidebarHtml());
  const { col, sr } = stubSidebarGeometry(host);
  const app = await mount(host, { prefs: { _v: 16, hideMigrated: true, compactSidebar: false } });
  t.after(() => app.teardown());
  await app.settle(220);
  assert.equal(sr.style.height, '', 'off means untouched');
  assert.equal(col.style.height, '');
});
