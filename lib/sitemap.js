/* sitemap.xml（Vercel 的 api/sitemap.js 與 Cloudflare 的 functions/sitemap.xml.js 共用）
   網址用請求的網域自動組成，不用另外設定正式網址。列出：首頁、條款與營運資訊頁（中英文互為 hreflang）、
   起步模板的公開行程（/t/<行程ID>，向資料庫 template_trips 取；取不到時略過，sitemap 照樣回應）。
   不列：編輯器、加入頁、分享連結頁（不收錄）、私人或連結分享的行程。 */
import { apiHeaders } from './preview.js';
const PAGES = [
  ['', null, 'weekly', '1.0'],
  ['privacy.html', 'privacy-en.html', 'yearly', '0.3'],
  ['terms.html', 'terms-en.html', 'yearly', '0.3'],
  ['operator.html', 'operator-en.html', 'yearly', '0.2'],
  ['contact.html', 'contact-en.html', 'yearly', '0.2'],
  ['data-processing.html', 'data-processing-en.html', 'yearly', '0.2']
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const x = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

async function templateIds(env) {
  if (!env || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return [];
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/template_trips`, {
      method: 'POST', signal: ctl.signal,
      headers: apiHeaders(env.SUPABASE_ANON_KEY), body: '{}'
    });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j) ? j.map(t => t && t.id).filter(id => UUID.test(id || '')) : [];
  } catch (e) { return []; } finally { clearTimeout(timer); }
}

export async function renderSitemap(ctx) {
  const { request, env } = ctx;
  const origin = new URL(request.url).origin;
  const u = p => `${origin}/${p}`;
  const urls = PAGES.flatMap(([zh, en, freq, pri]) => {
    const alt = en ? `\n    <xhtml:link rel="alternate" hreflang="zh-Hant" href="${x(u(zh))}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${x(u(en))}"/>` : '';
    return [zh, en].filter(p => p !== null).map(p => `  <url>\n    <loc>${x(u(p))}</loc>${alt}\n    <changefreq>${freq}</changefreq>\n    <priority>${pri}</priority>\n  </url>`);
  });
  for (const id of await templateIds(env)) urls.push(`  <url>\n    <loc>${x(u('t/' + id))}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(request.method === 'HEAD' ? null : xml, {
    status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' }
  });
}
