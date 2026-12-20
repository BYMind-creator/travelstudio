/* Stable private object references; signed URLs are display-only and never persisted. */
(function () {
  'use strict';
  const pathPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i;
  const prefix = 'https://travelstudio.invalid/private-photo/';
  const cache = new Map();
  function pathOf(value) {
    if (typeof value !== 'string' || !value.startsWith(prefix)) return null;
    const path = value.slice(prefix.length);
    return pathPattern.test(path) ? path : null;
  }
  function reference(path) {
    if (!pathPattern.test(path)) throw new Error('invalid_photo_path');
    return prefix + path;
  }
  async function resolve(sb, value, userId) {
    const path = pathOf(value);
    if (!path) return typeof value === 'string' && value.startsWith(prefix) ? '' : value;
    if (!userId) return '';
    const key = userId + ':' + path;
    const saved = cache.get(key);
    if (saved && saved.until > Date.now()) return saved.url;
    const {data,error} = await sb.storage.from('trip-photos-private').createSignedUrl(path,300);
    if (error || !data?.signedUrl) return '';
    cache.set(key,{url:data.signedUrl,until:Date.now()+240000});
    return data.signedUrl;
  }
  function display(value,userId) {
    const path=pathOf(value);
    if (!path) return typeof value === 'string' && value.startsWith(prefix) ? '' : value;
    const saved=cache.get(userId+':'+path);
    return saved && saved.until>Date.now() ? saved.url : '';
  }
  async function prepare(sb,trip,userId) {
    const values=[trip.trip?.cover_url,...(trip.items||[]).map(i=>i.extra?.photo_url)];
    await Promise.all([...new Set(values.filter(pathOf))].map(v=>resolve(sb,v,userId).catch(()=>'')));
  }
  window.TS_PHOTOS={reference,pathOf,resolve,display,prepare,clear:()=>cache.clear()};
})();
