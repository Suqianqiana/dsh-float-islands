import test from 'node:test';
import assert from 'node:assert/strict';
import { createHost, mount, sidebarHtml, PREF_KEY } from './host.mjs';

const ALL_ENTRIES = ['插件', '插件商店', '定时任务', '知识中心', '账号菜单', '设置', '新建会话'];

test('a schema-15 profile keeps its layout and never sees the first-run row', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 15 } });
  t.after(() => app.teardown());
  assert.deepEqual(app.hidden().sort(), [...ALL_ENTRIES].sort(),
    'hiding stays on and the collect-all default applies after the migration');
  assert.doesNotMatch(app.settingsText(), /首次使用/);
  // The upgrade is applied in memory; the stored copy is normalised on the
  // first write, so an older build can still read the file it left behind.
  assert.equal(app.prefs()._v, 15);
  app.settingsHost.querySelector('input[aria-label="显示入口名称"]').click();
  await app.settle(80);
  assert.equal(app.prefs()._v, 18, 'the first write stores the upgraded schema');
});

test('a schema-16 profile gains the shadow switch switched off (1.4.5)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16, size: 'lg', cols: 2, dockBorder: true } });
  t.after(() => app.teardown());
  const root = app.islandHost.querySelector('.fi-root');
  assert.ok(root.className.includes('fi-lg'), 'the layout survives the upgrade');
  assert.ok(root.className.includes('fi-dock-border'), 'the outline choice survives too');
  assert.ok(!root.className.includes('fi-shadow'), 'nobody had the shadow before, so it lands off');
});

test('a schema-15 profile that never stored hideMigrated defaults to hiding', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 15, hideMigrated: undefined } });
  t.after(() => app.teardown());
  assert.equal(app.hidden().length, ALL_ENTRIES.length);
});

test('an unknown schema falls back to defaults and warns once', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 7, enabled: false } });
  t.after(() => app.teardown());
  assert.equal(app.tiles().length, ALL_ENTRIES.length, 'defaults win, so the island renders again');
  assert.ok(app.warnings.some((w) => w.includes('unknown prefs schema')));
});

test('a schema-17 profile adopts the collect-all default (1.5.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, {
    prefs: {
      _v: 17, cols: 2, size: 'lg', dockBorder: true, shadow: true,
      migrated: ['插件', '知识中心'], hideMigrated: false, onboarded: false,
      order: ['知识中心', '插件'],
    },
  });
  t.after(() => app.teardown());
  assert.deepEqual(app.tiles(), ['知识中心', '插件', '插件商店', '定时任务', '账号菜单', '设置', '新建会话'],
    'the legacy selection is lifted to the new default rule, keeping the stored order');
  assert.deepEqual(app.hidden().sort(), [...ALL_ENTRIES].sort(), 'hiding is on by default');
  assert.ok(app.islandHost.querySelector('.fi-root').className.includes('fi-lg'), 'layout choices survive');
  assert.equal(app.prefs()._v, 17, 'the store is untouched until the next write');
  app.settingsHost.querySelector('input[aria-label="显示入口名称"]').click();
  await app.settle(80);
  const stored = app.prefs();
  assert.equal(stored._v, 18);
  assert.equal(stored.migrated, null, 'the new default rule is stored, not a stale id list');
  assert.equal(stored.hideMigrated, true);
  assert.equal(stored.onboarded, true);
  assert.equal(stored.cols, 2);
  assert.equal(stored.size, 'lg');
  assert.equal(stored.dockBorder, true);
  assert.equal(stored.shadow, true, 'an explicit 1.4.5 shadow choice is kept');
  assert.deepEqual(stored.order, ['知识中心', '插件']);
});

test('a downgraded profile keeps the fields it understands', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 99, enabled: true, size: 'lg', cols: 2 } });
  t.after(() => app.teardown());
  const root = app.islandHost.querySelector('.fi-root');
  assert.ok(root.className.includes('fi-lg'));
});

test('a settings switch persists through localStorage', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  const toggle = app.settingsHost.querySelector('input[aria-label="启用浮岛栏"]');
  assert.ok(toggle, 'the enable switch is rendered');
  toggle.click();
  await app.settle(80);
  assert.equal(app.prefs().enabled, false);
  assert.equal(host.w.localStorage.getItem(PREF_KEY) !== null, true);
});

test('the dictionary exposes both languages', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  const dict = app.dictionary();
  assert.ok(dict && dict.zh && dict.en);
  assert.equal(dict.zh.enable, '启用浮岛栏');
  assert.equal(dict.en.enable, 'Enable Float Islands');
});
