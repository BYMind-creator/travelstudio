/* ===================================================================
   部署設定：上線前請換成正式值（見 README「上線前要填的設定」）
   SUPABASE_ANON_KEY 填 Supabase 的 Publishable key（sb_publishable_ 開頭；舊專案的 anon key 也可以），
   是公開金鑰，設計上就會出現在前端；真正的權限由資料庫的 RLS 與 RPC 控制。
   Secret key（sb_secret_）／service_role 金鑰絕對不能放這裡。
   =================================================================== */
window.TS_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT-REF.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR-SUPABASE-ANON-KEY',
  PRIVATE_PHOTOS: false, // Enable only after private storage and sharing compatibility are verified.
  EDITOR_PATH: 'editor.html',          // 行程編輯器頁面
  CONTACT_EMAIL: 'support@example.com',
  TURNSTILE_SITE_KEY: '',              // Cloudflare Turnstile 網站金鑰；Supabase 開啟 CAPTCHA 時必填
  // 登入方式（順序＝畫面上的順序）。還沒在 Supabase 設定好的先拿掉，免得使用者點了才出錯。
  // 可用：'google'、'apple'、'line'、'sms'（手機簡訊驗證碼，需在 Supabase 設好 Phone provider，例如 Twilio Verify）、'email'
  // 手機驗證碼先關閉：簡訊服務、CAPTCHA、每日送碼上限都設好後，改成 ['google', 'apple', 'line', 'sms', 'email']
  AUTH_PROVIDERS: ['google', 'apple', 'line', 'email'],
  LINE_PROVIDER_ID: 'custom:line',     // Supabase「自訂 OAuth／OIDC 登入」裡 LINE 的識別碼

  // 「AI 幫你排行程」實際使用的 AI 服務：決定「資料處理地區及供應商」頁列出哪一家，以及 AI 表單上的告知文字。
  // 可用：'anthropic'（Claude）、'openai'。要和 Vercel 的設定一致（AI_PROVIDER、ANTHROPIC_API_KEY、OPENAI_API_KEY）：
  //   用 Claude → ['anthropic']；用 OpenAI → ['openai']；開了備援（AI_FALLBACK=on）兩家都會收到內容 → ['anthropic', 'openai']。
  //   完全不開 AI 排行程 → []（頁面不列 AI 供應商）。
  AI_PROVIDERS: ['anthropic'],

  // 營運資訊：顯示在「營運資訊」「聯絡我們」「資料處理地區及供應商」三個頁面（條款要求公開）。
  // 留空的欄位，頁面上顯示「待公布」。客服信箱用上面的 CONTACT_EMAIL。
  OPERATOR: {
    LEGAL_NAME: '',          // 營運法人法定全名，例：○○股份有限公司
    LEGAL_NAME_EN: '',       // 英文名稱（英文頁用；留空就顯示中文名稱）
    TAX_ID: '',              // 統一編號
    ADDRESS: '',             // 登記地址
    ADDRESS_EN: '',          // 英文地址（留空就顯示中文地址）
    REPLY_DAYS: '',          // 個資權利請求的回覆時限（工作天數，例：'15'；請律師確認）
    DATA_REGION: '',         // Supabase 專案區域，例：'Northeast Asia (Tokyo) ap-northeast-1'
    EMAIL_PROVIDER: '',      // 寄送 Email 驗證碼的郵件服務，例：'Resend'、'Amazon SES'
    EMAIL_PROVIDER_REGION: '', // 郵件服務的處理地區，例：'美國'
    AI_REGION: '',           // AI 服務供應商（上面的 AI_PROVIDERS）處理資料的地區，例：'美國'；依供應商的資料處理條款填，請律師確認
    ANALYTICS: '',           // 流量分析工具，例：'Cloudflare Web Analytics'；留空＝未啟用（程式目前沒有任何分析工具）
    BACKUP_DAYS: '',         // 備份保存天數（依 Supabase 方案，例：'7'）
    LOG_DAYS: ''             // 日誌保存天數（依 Supabase／Cloudflare 方案）
  }
};
