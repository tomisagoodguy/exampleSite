// 有新版提示的版本比對：npx -y tsx scripts/check-update.ts
import assert from 'node:assert/strict';
import { isNewerBuild } from '../src/apps/adventure-map/update-check';

assert.equal(isNewerBuild('100-aa', '200-bb'), true, '內容不同又比較新');
assert.equal(isNewerBuild('100-aa', '200-aa'), false, '只重新部署、內容沒變');
assert.equal(isNewerBuild('200-bb', '100-aa'), false, 'CDN 給了更舊的頁面');
assert.equal(isNewerBuild('100-aa', '100-aa'), false, '同一版');
for (const bad of [null, '', 'abc', '100-']) {
  assert.equal(isNewerBuild('100-aa', bad), false, `線上版本讀不出來：${bad}`);
  assert.equal(isNewerBuild(bad, '200-bb'), false, `目前版本讀不出來：${bad}`);
}
console.log('check-update OK');
