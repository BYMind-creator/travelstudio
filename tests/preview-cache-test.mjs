import assert from 'node:assert/strict';
import { renderPreview } from '../lib/preview.js';

const id = '11111111-1111-4111-8111-111111111111';
const env = { SUPABASE_URL: 'https://example.invalid', SUPABASE_ANON_KEY: 'test' };
const originalFetch = globalThis.fetch;
try {
  for (const [kind, visibility, expected] of [
    ['read', 'public', 'public, max-age=300'],
    ['read', 'link', 'private, no-store'],
    ['invite', 'public', 'private, no-store'],
    ['invite', 'private', 'private, no-store'],
    ['read', null, 'private, no-store']
  ]) {
    globalThis.fetch = async () => Response.json(visibility ? {
      title: 'Test trip', destination: 'Taipei', days: 2,
      start_date: '2027-01-01', end_date: '2027-01-02', visibility
    } : null);
    const response = await renderPreview({
      request: new Request('https://example.invalid/t/' + id), env, params: { id }
    }, kind);
    assert.equal(response.headers.get('cache-control'), expected);
    assert.equal(response.status, 200);
    if (kind === 'invite' || visibility !== 'public') {
      assert.equal(response.headers.get('x-robots-tag'), 'noindex');
    }
  }
  console.log('PASS: preview cache policy (5 cases)');
} finally {
  globalThis.fetch = originalFetch;
}
