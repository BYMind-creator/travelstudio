// Vercel：/sitemap.xml 由 vercel.json 的 rewrites 轉到這裡（內容見 lib/sitemap.js）。環境變數：SUPABASE_URL、SUPABASE_ANON_KEY
import { renderSitemap } from '../lib/sitemap.js';
export const config = { runtime: 'edge' };
export default function handler(request) {
  return renderSitemap({ request, env: { SUPABASE_URL: process.env.SUPABASE_URL, SUPABASE_ANON_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY } });
}
