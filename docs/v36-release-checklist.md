# v36 正式上線驗收

本分支不變更 UI、資料庫遷移或正式環境設定。GitHub Pages 仍為靜態預覽；正式 Vercel 部署需獨立驗收。

## 合併前
- [ ] GitHub Actions regression 全綠，確認 main 分支保護要求此檢查通過（須由管理員設定）。
- [ ] 確認 Vercel production deployment 只追蹤 main；預覽部署不使用正式資料庫或正式 AI 金鑰。
- [ ] 確認前端 config.js 的 Supabase URL、publishable key、客服及 OPERATOR 資訊為正式值。不得提交 service_role、AI secret 或資料庫密碼。
- [ ] 真實 Supabase 測試 OAuth、Email、匿名加入、Realtime、照片、資料匯出及帳號刪除。
- [ ] AI 使用真實供應商驗證模型、成本、長行程逾時、備援及錯誤處理；未驗收前保留 waitlist。
- [ ] 分帳及 AI 條款由律師確認；未完成前維持相關功能關閉或受限。
- [ ] 驗證備份及還原、錯誤監控、檢舉處理、營運聯絡資訊。

## 本次修正
- AI_PAGE_CHARS 由 Vercel 傳給核心程式。
- 非公開閱讀及所有邀請預覽改為 private, no-store；公開閱讀保留 300 秒快取。
- 保留 GitHub Pages 預覽，修正與現況矛盾的測試。
- CI 建立隔離 PostgreSQL，套用遷移並執行既有瀏覽器及 AI 回歸測試。

## 尚待處理
- 邀請 RPC 仍可能回傳私人行程摘要；快取修正不等於修復授權。改為通用預覽需要同步更新既有規格與測試。
- 公開照片 bucket 的權限遷移、離線佇列持久化、SSRF 連線層防護及 AI 全流程時間預算需要獨立設計與回歸驗證。
- 現有 SQL 手動測試含預期錯誤，不能直接當作 CI 成敗判定；需逐步改寫成明確斷言。
- CI 不使用真正 Supabase 或 AI API，不能替代正式環境驗收。
