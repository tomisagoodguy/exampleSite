// 手機分頁群組與舊連結檢查：npx -y tsx scripts/check-tabs.ts
import assert from 'node:assert/strict';
import { TAB_GROUP, groupDefaultTab, groupOf, mobileOpeningTab, resolveTabParam } from '../src/apps/adventure-map/tabs';

// spectra-scenario: adventure-map-mobile-nav / Every legacy value maps
// spectra-scenario: adventure-map-mobile-nav / Every legacy value maps / tab mapping
const mapping: [string, string, string, boolean][] = [
  ['idea', 'explore', 'idea', false],
  ['guides', 'explore', 'guides', false],
  ['events', 'explore', 'events', false],
  ['proposed', 'plan', 'proposed', false],
  ['itinerary', 'plan', 'itinerary', false],
  ['achievements', 'memories', 'achievements', false],
  ['explore', 'memories', 'achievements', true],
  ['trips', 'memories', 'trips', false],
  ['ledger', 'ledger', 'ledger', false],
];
for (const [param, group, tab, exploreFocus] of mapping) {
  const got = resolveTabParam(param);
  assert.deepEqual(got, { tab, exploreFocus }, `?tab=${param}`);
  assert.equal(got && TAB_GROUP[got.tab], group, `?tab=${param} 的群組`);
}
// 認不得的值、空的、today 都交給開場規則
for (const param of ['bogus', '', null, 'today']) assert.equal(resolveTabParam(param), null, `?tab=${param}`);

// spectra-scenario: adventure-map-mobile-nav / LINE ledger link
assert.deepEqual(resolveTabParam('ledger'), { tab: 'ledger', exploreFocus: false });
assert.equal(groupOf('ledger'), 'ledger');

// spectra-scenario: adventure-map-mobile-nav / LINE radar link
assert.deepEqual(resolveTabParam('explore'), { tab: 'achievements', exploreFocus: true });
assert.equal(groupOf('achievements'), 'memories');

// spectra-scenario: adventure-map-mobile-nav / Something is proposed
assert.equal(mobileOpeningTab(true), 'proposed');
assert.equal(groupOf(mobileOpeningTab(true)), 'plan');

// spectra-scenario: adventure-map-mobile-nav / Nothing proposed
assert.equal(mobileOpeningTab(false), 'today');
assert.equal(groupOf(mobileOpeningTab(false)), 'explore');

// 群組第一次打開的子畫面
assert.equal(groupDefaultTab('explore', false), 'today');
assert.equal(groupDefaultTab('plan', true), 'proposed');
assert.equal(groupDefaultTab('plan', false), 'itinerary');
assert.equal(groupDefaultTab('memories', false), 'achievements');
assert.equal(groupDefaultTab('ledger', false), 'ledger');
assert.equal(groupOf('bogus'), 'explore');

console.log('check-tabs: all passed');
