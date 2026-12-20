// Vercel：閱讀網址 /t/<行程ID> 與邀請網址 /i/<行程ID> 由 vercel.json 的 rewrites 轉到這裡
//   /t/:id → /api/preview?kind=read&id=:id；/i/:id → /api/preview?kind=invite&id=:id（邀請碼在 # 後面，不會送到伺服器）
// 預覽卡片的內容與 Cloudflare 版相同，都由 lib/preview.js 產生。環境變數：SUPABASE_URL、SUPABASE_ANON_KEY
import { renderPreview } from '../lib/preview.js';
export const config = { runtime: 'edge' };
export default function handler(request) {
  const u = new URL(request.url);
  const kind = u.searchParams.get('kind') === 'invite' ? 'invite' : 'read';
  const id = u.searchParams.get('id') || '';
  const env = { SUPABASE_URL: process.env.SUPABASE_URL, SUPABASE_ANON_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY };
  return renderPreview({ request, env, params: { id }, path: `/${kind === 'invite' ? 'i' : 't'}/${encodeURIComponent(id)}` }, kind);
}
