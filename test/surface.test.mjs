import test from 'node:test';
import assert from 'node:assert/strict';
import { createHost, mount, sidebarHtml } from './host.mjs';

/**
 * 1.4.5 — the island must read as part of the app's own chrome when no
 * wallpaper engine is painting the page: same fill as the native left column,
 * flat (no frost), and no drop shadow unless the switch is on.
 */

const root = (doc) => doc.querySelector('[data-float-islands]');

test('with no wallpaper the island takes the sidebar fill, flat (1.4.5)', async (t) => {
  const host = await createHost(sidebarHtml());
  const doc = host.w.document;
  doc.querySelector('[data-slot="sidebar"]').style.backgroundColor = 'rgb(33, 33, 36)';
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  await app.settle(180);
  assert.ok(root(doc).className.includes('fi-native'), 'the native match class is applied');
  assert.equal(doc.documentElement.style.getPropertyValue('--fi-surface'), 'rgb(33, 33, 36)',
    'the sampled column colour is published for the stylesheet');
});

test('a translucent column is composited down to what the eye sees (1.4.5)', async (t) => {
  const host = await createHost(sidebarHtml());
  const doc = host.w.document;
  // Same shape as a skinned shell: a white veil over the frame's black base.
  doc.querySelector('[data-slot="root"] > div').style.backgroundColor = 'rgb(0, 0, 0)';
  doc.querySelector('[data-slot="sidebar"]').style.backgroundColor = 'rgba(255, 255, 255, 0.5)';
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  await app.settle(180);
  assert.equal(doc.documentElement.style.getPropertyValue('--fi-surface'), 'rgb(128, 128, 128)',
    'half white over black composites to mid grey, not to a translucent value');
});

test('the inner column wrapper wins over the frame behind it (1.4.5)', async (t) => {
  // The real shell paints --dsw-specific-sidebar-fill on .pI_x6G_sidebarCol and
  // leaves the <aside> transparent; the frame behind it is bg-base. Sampling
  // only the <aside> chain would therefore hand the island the frame colour.
  const host = await createHost(sidebarHtml());
  const doc = host.w.document;
  doc.querySelector('[data-slot="root"] > div').style.backgroundColor = 'rgb(32, 32, 36)';
  const col = doc.querySelector('[data-slot="sidebar"] > div');
  col.style.backgroundColor = 'rgb(27, 27, 31)';
  // jsdom does not lay anything out, and the sampler never guesses at a
  // descendant without geometry (a button paints too). Give the column a real
  // box so the "spans the column" test can decide.
  const box = (width, height) => () => ({ x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, width, height });
  doc.querySelector('[data-slot="sidebar"]').getBoundingClientRect = box(248, 700);
  col.getBoundingClientRect = box(248, 700);
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  await app.settle(180);
  assert.equal(doc.documentElement.style.getPropertyValue('--fi-surface'), 'rgb(27, 27, 31)',
    'the column surface, not the frame behind it');
});

test('a wallpaper keeps the frost, so the native match stays off (1.4.5)', async (t) => {
  const host = await createHost(sidebarHtml());
  const doc = host.w.document;
  doc.querySelector('[data-slot="sidebar"]').style.backgroundColor = 'rgb(33, 33, 36)';
  doc.body.setAttribute('data-we-wallpaper', '');
  doc.body.setAttribute('data-we-glass-page', '');
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  await app.settle(180);
  assert.ok(!root(doc).className.includes('fi-native'), 'there is a wallpaper to show through');
});

test('the shadow is off unless the switch turns it on (1.4.5)', async (t) => {
  const host = await createHost(sidebarHtml());
  const on = await mount(host, { prefs: { _v: 16 } });
  t.after(() => on.teardown());
  await on.settle(140);
  assert.ok(!root(host.w.document).className.includes('fi-shadow'), 'flat by default');

  const host2 = await createHost(sidebarHtml());
  const off = await mount(host2, { prefs: { _v: 16, shadow: true } });
  t.after(() => off.teardown());
  await off.settle(140);
  assert.ok(root(host2.w.document).className.includes('fi-shadow'), 'the switch brings the shadow back');
});

test('the settings page offers the shadow switch (1.4.5)', async (t) => {
  const host = await createHost(sidebarHtml());
  const app = await mount(host, { prefs: { _v: 16 } });
  t.after(() => app.teardown());
  const sw = app.settingsHost.querySelector('input[aria-label="浮岛阴影"]');
  assert.ok(sw, 'the row is rendered');
  assert.equal(sw.checked, false, 'off by default');
  sw.click();
  await app.settle(80);
  assert.equal(app.prefs().shadow, true);
  assert.ok(root(host.w.document).className.includes('fi-shadow'));
});
