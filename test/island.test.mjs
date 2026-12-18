import test from 'node:test';
import assert from 'node:assert/strict';
import { createHost, mount, sidebarHtml } from './host.mjs';

// DOM scan order: panels (nav), footer, settings area, new-session row.
// 1.5.0 collects every one of them by default.
const DEFAULT_ENTRIES = ['插件', '插件商店', '定时任务', '知识中心', '账号菜单', '设置', '新建会话'];

test('renders one tile per migrated entry, in sidebar order', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  assert.deepEqual(app.tiles(), DEFAULT_ENTRIES);
});

test('a tile click is forwarded to the real button, not selectPanel', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  let hits = 0;
  host.w.document
    .querySelector('[data-slot="sidebar"] button[aria-label="插件"]')
    .addEventListener('click', () => { hits += 1; });
  assert.equal(await app.click('插件'), true);
  assert.equal(hits, 1, 'native click must fire exactly once');
  assert.deepEqual(app.layoutCalls, [], 'the native path must win while the row exists');
});

test('hideMigrated hides migrated rows and compacts the sidebar', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 18, hideMigrated: true } });
  t.after(() => app.teardown());
  assert.deepEqual(app.hidden().sort(), [...DEFAULT_ENTRIES].sort());
  assert.ok(app.bodyClasses().includes('fi-native-compact'));
  assert.ok(app.bodyClasses().includes('fi-panels-collapsed'));
});

test('a fresh install collects every entry and hides the native rows (1.5.0)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  assert.deepEqual(app.tiles(), DEFAULT_ENTRIES, 'settings, new session and account all join the island');
  assert.deepEqual(app.hidden().sort(), [...DEFAULT_ENTRIES].sort(), 'their native rows are hidden by default');
  assert.ok(app.bodyClasses().includes('fi-native-compact'));
  assert.doesNotMatch(app.settingsText(), /首次使用/, 'the first-run prompt is gone with the new default');
});

test('disabling the island restores every native row', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16, enabled: false, hideMigrated: true } });
  t.after(() => app.teardown());
  assert.deepEqual(app.tiles(), []);
  assert.deepEqual(app.hidden(), []);
});

test('the settings page lists every scanned entry', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host);
  t.after(() => app.teardown());
  assert.equal(app.entries(), DEFAULT_ENTRIES.length, 'new session + 3 panels + knowledge + account + settings');
});

test('cost-meter footer controls are recognised and never collected (1.5.0)', async (t) => {
  const cost = [
    '<div class="cm-footer-stack">',
    '<button class="cm-collapse-h" title="今日模型费用 ¥1.20 · 2 个模型">模型费用</button>',
    '<div class="cm-icons"><div class="cm-icons-row" role="group" aria-label="费用图标，点击展开">',
    '<button class="cm-icons-button" data-cm-icon-key="today" data-cm-display="today" aria-label="今日费用 ¥1.20 · 点击展开明细与操作">今日</button>',
    '<button class="cm-icons-button" data-cm-icon-key="plan:pro" data-cm-display="plan" aria-label="套餐额度 · 点击展开明细与操作">套餐</button>',
    '</div></div>',
    '<div class="cm-mstats-tabs"><button class="cm-mstats-tab">历史</button></div>',
    '<span class="remoteWrap"><button aria-label="费用卡片里的按钮">卡内按钮</button></span>',
    '</div>',
  ].join('');
  const html = sidebarHtml().replace('<div class="cm-footer-stack">今日 0</div>', cost);
  const host = await createHost(html);
  // jsdom has no layout: give the plugin controls a real box so the footer
  // visibility probe sees them as content (as they are in a browser).
  for (const b of host.w.document.querySelectorAll('.cm-footer-stack button')) {
    Object.defineProperty(b, 'offsetWidth', { value: 80, configurable: true });
    Object.defineProperty(b, 'offsetHeight', { value: 32, configurable: true });
  }
  const app = await mount(host);
  t.after(() => app.teardown());
  assert.deepEqual(app.tiles(), DEFAULT_ENTRIES, 'cost-meter widgets never enter the island');
  assert.equal(app.entries(), DEFAULT_ENTRIES.length, 'they are not offered as migration rows either');
  const buttons = [...host.w.document.querySelectorAll('.cm-footer-stack button')];
  assert.equal(buttons.length, 5, 'the fixture really rendered the plugin buttons');
  for (const b of buttons) {
    assert.equal(b.getAttribute('data-fi-hidden'), null, 'a cost-meter control is never hidden');
    assert.notEqual(b.style.display, 'none');
  }
  assert.deepEqual(app.hidden().sort(), [...DEFAULT_ENTRIES].sort());
});
