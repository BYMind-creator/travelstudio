// Cloudflare Pages（備用主機）：/sitemap.xml（內容見 lib/sitemap.js）
import { renderSitemap } from '../lib/sitemap.js';
export const onRequest = ctx => renderSitemap(ctx);
