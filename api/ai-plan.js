// Vercel（Node.js 執行環境）：AI 幫你排行程的產生端點 POST /api/ai-plan，body：{ "id": "<需求 ID>" }，標頭帶使用者的登入憑證
// 主要邏輯在 lib/ai-plan.js。這裡只負責接上 Vercel 的環境變數與 DNS 查詢（用來擋內部網路位址）。
// 環境變數：
//   SUPABASE_URL、SUPABASE_PUBLISHABLE_KEY（或 SUPABASE_ANON_KEY）
//   AI 服務（v29，Claude 與 OpenAI 二選一）：
//     ANTHROPIC_API_KEY、ANTHROPIC_MODEL（選填，預設 claude-haiku-5-5）、ANTHROPIC_EFFORT（選填）
//     OPENAI_API_KEY、OPENAI_MODEL（選填，預設 gpt-5.4-mini）
//     AI_PROVIDER（選填：anthropic 或 openai；沒填時有 ANTHROPIC_API_KEY 就用 Claude，否則用 OpenAI）
//     AI_FALLBACK（選填：on 時主要那一家失敗會改用另一家再試一次；預設關）
// 執行時間上限 60 秒：設在 vercel.json 的 functions。
import { lookup as dnsLookup } from 'node:dns/promises';
import { handleAiPlan } from '../lib/ai-plan.js';
import { safePageFetch } from '../lib/safe-page-fetch.js';

const lookup = async host => (await dnsLookup(host, { all: true, verbatim: true })).map(a => a.address);

export async function POST(request) {
  return handleAiPlan(request, {
    env: {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY,
      AI_PROVIDER: process.env.AI_PROVIDER,
      AI_FALLBACK: process.env.AI_FALLBACK,
      AI_PAGE_CHARS: process.env.AI_PAGE_CHARS,
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
      ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL,
      ANTHROPIC_EFFORT: process.env.ANTHROPIC_EFFORT,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      OPENAI_MODEL: process.env.OPENAI_MODEL
    },
    lookup,
    pageFetch: safePageFetch
  });
}
