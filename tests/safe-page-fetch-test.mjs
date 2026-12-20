import assert from 'node:assert/strict';
import { isPublicIp } from '../lib/ai-plan.js';
import { resolvePublic, safePageFetch } from '../lib/safe-page-fetch.js';

for (const address of ['127.0.0.1','10.0.0.1','169.254.169.254','::1','fc00::1','::ffff:127.0.0.1','192.0.2.1','198.51.100.1','203.0.113.1','2001:db8::1','2002::1','not-an-ip']) {
  assert.equal(isPublicIp(address), false, address);
}
for (const address of ['93.184.216.34','2606:4700::1']) assert.equal(isPublicIp(address), true);
const good = { address: '93.184.216.34', family: 4 };
assert.deepEqual(await resolvePublic('example.invalid', async () => [good]), good);
await assert.rejects(resolvePublic('example.invalid', async () => [good, { address: '127.0.0.1', family: 4 }]), /private_address/);
await assert.rejects(resolvePublic('example.invalid', async () => []), /private_address/);
await assert.rejects(resolvePublic('127.0.0.1'), /private_address/);
await assert.rejects(safePageFetch('http://example.invalid'), /invalid_url/);
await assert.rejects(safePageFetch('https://127.0.0.1'), /private_address/);
console.log('PASS: reference transport address validation');
