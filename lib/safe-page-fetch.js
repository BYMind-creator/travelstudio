// HTTPS transport for untrusted reference pages only. Resolve once per connection,
// validate every answer, and let TLS verify the original hostname.
import { request } from 'node:https';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import { isPublicIp } from './ai-plan.js';

export async function resolvePublic(host, resolve = dnsLookup) {
  const literal = isIP(host);
  const entries = literal ? [{ address: host, family: literal }] : await resolve(host, { all: true, verbatim: true });
  if (!entries.length || entries.some(e => !isIP(e.address) || isIP(e.address) !== e.family || !isPublicIp(e.address))) {
    throw new Error('private_address');
  }
  return entries[0];
}

export async function safePageFetch(input, options = {}) {
  const u = new URL(input);
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) throw new Error('invalid_url');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  options.signal?.throwIfAborted();
  const pinned = await resolvePublic(host);
  options.signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const req = request(u, {
      method: 'GET', headers: { ...options.headers, 'Accept-Encoding': 'identity' },
      agent: false, family: pinned.family, autoSelectFamily: false,
      lookup: (_host, opts, cb) => opts.all ? cb(null, [pinned]) : cb(null, pinned.address, pinned.family),
      signal: options.signal, rejectUnauthorized: true
    }, res => {
      try {
        const status = res.statusCode;
        const headers = new Headers();
        for (const [k, v] of Object.entries(res.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
        // The caller handles redirects, and checks every new destination.
        if ((status >= 300 && status < 400) || status >= 400 || status === 204 || status === 205) {
          res.destroy();
          resolve(new Response(null, { status, headers }));
        } else {
          if (headers.get('content-encoding') && headers.get('content-encoding') !== 'identity') throw new Error('unsupported_encoding');
          resolve(new Response(Readable.toWeb(res), { status, headers }));
        }
      } catch (e) { res.destroy(); reject(e); }
    });
    req.on('error', reject);
    req.end();
  });
}
