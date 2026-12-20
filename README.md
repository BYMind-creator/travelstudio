# Travel Studio · 正式版

靜態網站（正式環境：**Vercel**，從 GitHub 連線部署；分享預覽卡片用 Vercel Edge Function）＋ Supabase（PostgreSQL、Auth、Realtime、Storage）。不需要建置工具。Cloudflare Pages 的設定也保留，可當備用主機。

> **v35（2026-12-16）**：**預估車程改寫在各站的卡片上，AI 不再產生交通卡**（取代 v34 的做法；決定：不要交通卡，在原本的卡片上加欄位）。
> ① AI 的輸出格式拿掉交通這個種類；每一站多 `leg_mode`、`leg_minutes`，寫「從當天的上一站過來」的方式與分鐘數，每天第一站與筆記不填。伺服器收到交通卡就丟掉。
> ② 景點、餐飲、活動、住宿卡多「從上一站過來」兩個欄位（存在卡片的 `extra.leg_min`、`leg_mode`），**手動也能填**。AI 估的標「AI 預估」（`extra.leg_est`），打開卡片取消勾選或改分鐘數後拿掉。
> ③ 卡片標題列下方、側欄時間軸、列印版、分享連結頁的每日清單都顯示車程；分享頁有 AI 預估的車程時多一行說明。橫式 4:3 手帳頁不顯示。
> ④ **時間衝突把卡片上的車程算進去**（兩站之間有交通卡時仍以交通卡為準），編輯器與分享頁同一套算法。
> ⑤ 要先買票的移動（飛機、對號列車、船）改由 AI 寫進重要小紙條，不再有自己的卡片、待訂狀態與票價預估。
> **新遷移 `20261216010000_ai_leg_fields.sql`**（共二十三份）：只改寫 `ai_plan_complete`，沒有新增資料表或函式。從 v33 或 v34 升級：依檔名順序執行還沒跑過的遷移、重新部署；`config.js` 與 Vercel 沒有新設定。v34 部署期間產生的行程（有交通卡）照舊顯示。
> 改了 `lib/ai-plan.js`、`editor.js`、`editor.css`、`i18n-editor.js`、`trip.js`、`trip.css`、`i18n.js`。測試：`ai-plan-test.mjs` 127 項（改寫 12 項）、`ai-test.js` 增為 71 項、`db_ai_test.sql` 加第 36 段；端對端合計 601 項全過。**還沒決定**：從住宿出發與回住宿的車程要不要估、要不要加「開車」這個交通方式。車程沒有接地圖服務，準不準要用真的 API 看。
> 看車程品質（有車程的卡片數、沒填的站數、時間接不上的站數）：`select count(*), sum((props->>'travel')::int), sum((props->>'travel_missing')::int), sum((props->>'travel_tight')::int) from public.domain_events where name='ai_plan_generated' and props ? 'travel';`
>
> **v34（2026-12-16，做法已由 v35 取代）**：AI 排行程加上**預估車程**。① 指示改成**每兩個不同地點之間都放一張交通卡**（方式＋出門到門的分鐘數，含走到車站、等車、轉乘），時間要扣掉車程接得上；每天 3–8 站不含交通卡。② 交通卡的分鐘數**一律標「AI 預估」**（`extra.dur_est`），編輯器在分鐘數旁標示，打開卡片可取消勾選，改分鐘數或改種類也會拿掉；0 分不收。③ 伺服器計算**漏掉幾段、時間接不上幾段**，寫進事件 `ai_plan_generated`（`travel`、`travel_missing`、`travel_tight`），**不自動補卡或挪時間**；接不上的編輯器會照常跳時間衝突提醒。④ 成功畫面多一行「排了 N 段車程，分鐘數是 AI 預估的，出發前請用地圖確認」。
> **新遷移 `20261216000000_ai_travel_est.sql`**（共二十二份）：只改寫 `ai_plan_complete`，沒有新增資料表或函式。從 v33 升級：執行這一份遷移、重新部署；`config.js` 與 Vercel 沒有新設定。改了 `lib/ai-plan.js`、`editor.js`、`i18n-editor.js`、`home.js`、`i18n.js`。測試：`ai-plan-test.mjs` 增為 127 項、`ai-test.js` 增為 63 項、`db_ai_test.sql` 加第 35 段；端對端合計 593 項全過。**車程沒有接地圖服務**，準不準要用真的 API 看；每兩站多一張卡，輸出會變長，天數多的行程要量耗時。
>
> **v33（2026-11-23）**：依預審意見先做兩件與 AI 排行程有關的事，並換上新的網站圖示。**帳本、付費牆、刪除帳號後的資料保留都沒有動。**
> ① **AI 帶入的照片改成預設關閉**。功能開關 `ai_planner` 的 `photos` 以前「沒設＝開」，現在「沒設＝關」，要明確設成 `true` 才會帶參考網頁的主圖；資料庫多一道檢查，開關關著時就算送進來的行程帶了照片也不收。已經產生的行程不受影響。要開：`update public.feature_flags set value = value || '{"photos": true}' where key = 'ai_planner';`（請先讓執業律師確認著作權與外連的問題。照片的條文已經寫在律師審閱稿裡，定稿時依上線當時開或關決定留或刪）。
> ② **讀參考網頁前先看對方的 robots.txt**（照 RFC 9309）：對方不允許 `TravelStudioBot`（或用 `*` 全擋）的頁面不讀；robots.txt 回 4xx 視為沒有限制，回 5xx、連不上或 3 秒內沒回應視為不允許；轉址的每一跳都重新檢查；同一次請求裡同一個網站只讀一次 robots.txt。被擋下的網址不送給 AI，結果畫面另外說明「有 N 個網址的網站不開放程式讀取（robots.txt），已略過」，API 回應多一個 `blocked` 欄位。
> ③ **交給 AI 的每頁文字上限從 15,000 字降到 6,000 字**（其中結構化資料最多 2,500 字），而且在上限內**優先留有事實的行**（時間、價格、地址、電話、訂位、交通）與它上面的標題，一般段落每行只留開頭 160 字。目的是少送別人文章的原文。上限可用 Vercel 環境變數 `AI_PAGE_CHARS` 調整（1,000–15,000）。
> ④ **網站圖示換成新 logo**：分頁圖示、手機主畫面圖示、manifest 圖示；首頁、加入頁的頁首與編輯器左上角的「TS」方塊也換成 logo 圖。`favicon.svg` 已移除，15 個頁面改用 PNG 圖示。
> **新遷移 `20261125000000_ai_photos_off.sql`**（共二十一份）：新增 `ai_photos_on()`，`ai_plan_claim`、`ai_plan_complete` 跟著改；沒有新增資料表。從 v32 升級：執行這一份遷移、重新部署。改了 `lib/ai-plan.js`、`lib/preview.js`、`home.js`、`i18n.js`、`editor.js`、`site.css`、`editor.css`、15 個 HTML 的圖示設定與 5 個圖示檔。測試：`ai-plan-test.mjs` 增為 117 項、`ai-test.js` 增為 58 項、`db_ai_test.sql` 加第 33–34 段（應拒絕 33 次）；端對端合計 578 項全過。
> **還沒做（條文草稿已經寫了、程式還沒跟上）**：移除兩處「開放時通知我」按鈕與登記紀錄、刪除帳號後保留的 AI 需求紀錄滿二年自動清除、後台稽核紀錄滿五年自動清除。條文草稿見「Travel Studio 服務條款與隱私權政策（律師審閱稿）」。
>
> **v32（2026-11-23）**：**帳本與分帳**（第一段，**不含金流**）。系統只記錄與計算，不經手任何款項。
> ① 編輯器標題旁多一組「行程｜帳本」（只有成員看得到）。建立者按「開啟這趟的分帳」之後，帳本有「支出」與「結算」兩頁；行程要先有主要幣別。
> ② **記一筆**：名稱、金額、幣別、誰付的、日期、分給誰；平均分攤（餘數加在付款人身上）或自訂每人金額；可以連到卡片，也可以是臨時支出。卡片上多一列帳本狀態與「記一筆」。
> ③ **外幣**：每個外幣由旅伴自己填一個約定匯率；刷卡的那一筆可以另填「實際入帳金額」蓋過匯率。沒有匯率的幣別分開結算，不硬換算。
> ④ **結算**：每人餘額與建議轉帳在資料庫算好，所有成員看到同一份；「標記已轉」只是記錄，可以取消。可以複製結算文字、下載 CSV。
> ⑤ **誰能做什麼**：建立者與可編輯可以記、改、刪所有支出；**僅檢視的成員可以記自己付的**。沒加入行程的人由建立者用**代稱**代記（使用者自己取的稱呼）。非成員、分享頁、公開頁、複製出去的行程都看不到帳本。
> ⑥ **有帳的卡片**：已付金額與實際花費改由帳本合計（同幣別的支出），編輯視窗裡的已付金額變成唯讀。沒開啟分帳的行程與 v31 完全相同。
> ⑦ **試用與付費說明**：每位建立者有 1 趟完整開放的試用（`split` 的 `free_trips`）；用完之後是基本分帳（主要幣別、平均分攤、結算），其他幣別、自訂金額、代記、CSV 會出現「付費方案準備中」與「開放時通知我」。把 `basic_free` 設成 false 就是分帳整包付費。手動開通：`select public.split_grant('email')`。
> **新遷移 `20261124000000_split.sql`**（共二十份）：新增 5 張表（`trip_split`、`trip_participants`、`expenses`、`trip_fx_rates`、`settlements`），原本預留、沒有用過的 `expense_shares` 改了結構（會先刪掉再建，正式環境如果已經部署過舊版，請先確認這張表是空的），`usage_counters` 開始使用。從 v31 升級：執行這一份遷移、重新部署。新增 `web/assets/ledger.js`、`ledger.css`、`i18n-ledger.js`，改了 `editor.html`、`editor.js`。
> **條款還沒有寫到分帳**：服務條款與隱私權政策的草稿在「Travel Studio 分帳功能規格（草案）」第 10 到 12 節，律師定稿後才放進條款頁；分帳對外開放前要完成。
>
> **v31（2026-11-23）**：**AI 排行程改為付費功能，先給免費試用**（第一段：試用額度與付費牆，**不含金流**）。
> ① 每個帳號可以免費試用 **1 份「成功產生」的行程**；失敗、逾時、拒答不算。次數是功能開關 `ai_planner` 的 `free_trials`，改一行 SQL 就生效，不必重新部署。
> ② AI 表單上方顯示「付費功能，還可以免費試用 N 次」；沒登入的人看到「登入後可以免費試用 N 次」。試用用完後，表單換成**付費牆**：「付費方案還在準備中」＋「**開放時通知我**」（可取消）。產生成功的畫面會說明這一份用掉了試用。
> ③ 真正擋下來的是資料庫（`ai_plan_claim`）：額度用完回 `ai_trial_used`，不會呼叫 AI；同一個帳號同時送兩份也只會成功一份。
> ④ **手動開通**：金流做好之前，營運人員在 SQL Editor 用 `select public.ai_grant('email')` 開通個別帳號（可設到期日），`ai_revoke` 取消，兩者都寫稽核紀錄。已開通的人不受試用次數限制，產生的行程不佔免費額度。
> ⑤ 記錄三件事：用掉試用（`ai_plan_requests.free_trial`）、看到付費牆（事件 `ai_paywall_viewed`）、按通知（事件 `ai_paid_interest`，名單在 `notification_prefs`）。漏斗與名單的 SQL 在「營運常用 SQL」。
> **新遷移 `20261123010000_ai_trial.sql`**（共十九份）；沿用原本預留的 `entitlements` 與 `notification_prefs` 兩張表，沒有新增資料表。從 v30 升級：執行這一份遷移、重新部署。改了 `lib/ai-plan.js`（一行）、`index.html`、`home.js`、`i18n.js`、`site.css`；測試 `ai-plan-test.mjs` 增為 106 項、`ai-test.js` 增為 57 項、`db_ai_test.sql` 加第 29–32 段。**沒有付款、定價、發票、退款**，那是第二段；程式不會自動寄通知信。服務條款目前寫「AI Pro、付款尚未提供，未來推出時另行公告」，與這一版一致，但畫面上「付費功能」「開放時通知我」的說法請律師看過。
>
> **v30（2026-11-23）**：**AI 產生的行程把編輯器的欄位填齊，網頁補上 AI 服務的揭露**。
> ① **AI 多填的欄位**：卡片的固定時間、訂位狀態（待訂／不需預約，不會填已訂）、提醒日（出發前幾天要訂）、郵戳（必去、雨天備案）、照片與照片說明；行程的人數（AI 表單新增人數欄位，帶入主表單選的）、重要小紙條。原本就有的種類、名稱、時間、簡介、費用、營業時間、官網、訂位連結、地圖、交通方式與分鐘、住宿晚數、當日小標不變。
> ② **費用改為可以預估**（2026-11-23 決定）：參考網頁上找得到的價格照舊；找不到的保留 AI 的預估，編輯器在金額旁標「AI 預估」，使用者確認（取消勾選）或改過金額後標示拿掉。**營業時間、官網、訂位連結維持只留參考網頁上真的有的**。
> ③ **照片用參考網頁的主圖**（2026-11-23 決定）：伺服器讀參考網址時記下該頁宣告的主圖（`og:image`），AI 指定哪一頁是專門介紹哪個項目，那一頁的主圖就當這張卡片的照片，照片說明寫「圖片來源：網站」。圖片直接連對方網站、不存到自己的主機；一張圖只給一張卡片；讀不到時編輯器與分享頁改顯示圖示色塊。**著作權與外連的風險請律師確認**。
> ④ **AI 服務揭露**：「資料處理地區及供應商」頁（中英文）新增 Anthropic（Claude）與 OpenAI 兩列，只顯示實際使用的那一家；首頁 AI 表單在 `generate` 模式送出前多一行告知「內容會交給哪一家 AI 服務」。兩處讀 `config.js` 新增的 **`AI_PROVIDERS`**（預設 `['anthropic']`，要和 Vercel 的 AI 設定一致）與 **`OPERATOR.AI_REGION`**。隱私權政策與服務條款的條文沒有動（律師定稿），草稿見規格書 12.3。
> ⑤ 仍然不填的：已付金額、訂位代碼、實際花費、去了沒（使用者自己的事實）；預算上限、封面、分享頁副標（使用者自己決定）。
> **新遷移 `20261123000000_ai_plan_fields.sql`**（共十八份）：`ai_plan_requests` 加 `party_size`，`submit_ai_plan`、`ai_plan_claim`、`ai_plan_complete` 跟著改。從 v29 升級：執行這一份遷移、重新部署、`config.js` 補上 `AI_PROVIDERS` 與 `OPERATOR.AI_REGION`。改了 `lib/ai-plan.js` 與前端的 `index.html`、`home.js`、`i18n.js`、`site.css`、`editor.js`（「AI 預估」標示；卡片照片讀不到時改顯示圖示色塊）、`i18n-editor.js`、`editor.css`、`legal-info.js`、`config.js`、兩個資料處理頁；測試 `ai-plan-test.mjs` 增為 92 項、`ai-test.js` 增為 46 項、`legal-test.js` 增為 45 項、`db_ai_test.sql` 加第 27–28 段。**Claude 與 OpenAI 的介接仍是對本機模擬伺服器測的**，新欄位實際填得好不好要用真的 API 看。
>
> **v29（2026-11-23）**：「AI 幫你排行程」**改接 Claude（Anthropic）API，OpenAI 保留**，用 Vercel 環境變數切換。設了 `ANTHROPIC_API_KEY` 就用 Claude（預設模型 `claude-haiku-5-5`，可用 `ANTHROPIC_MODEL` 改）；沒設、只有 `OPENAI_API_KEY` 時照舊用 OpenAI，所以 v28 的部署不改設定就不受影響。`AI_PROVIDER`（`anthropic` 或 `openai`）可以明確指定用哪一家；`AI_FALLBACK=on` 時，主要那一家失敗會在同一次請求改用另一家再試一次（預設關）。兩家共用同一份指示與同一套伺服器驗證（價格、營業時間、官網、訂位連結只留參考網頁上真的有的），寫進資料庫的行程格式相同。每次產生在 Vercel 日誌留一行（哪一家、模型、耗時、token 數或錯誤原因），不含使用者的內容。改了 `lib/ai-plan.js`、`api/ai-plan.js` 與兩支測試（`ai-plan-test.mjs` 增為 75 項、`ai-test.js` 增為 31 項）；**沒有新的遷移，前端與資料庫沒有變動**，從 v28 升級只要重新部署並設定環境變數。**還沒有用真的 Claude API 實測**（測試用本機模擬伺服器），切到 `generate` 前要先用一個帳號實測；隱私權政策與「資料處理地區及供應商」頁要請律師把 Anthropic 一併列入。設定方式見「部署 → 3. Vercel」的「AI 排行程用哪一家」。
>
> **v28（2026-11-18）**：關西模板「大阪·京都·淡路島·吉卜力」依決定**放回三項原規劃的資料**：大阪旅館名稱（Popway Residence Tennoji）、卡丁車業者與時段（Akiba Kart Osaka，12:00–13:30）、新幹線車次與時刻（去程 NOZOMI 74、07:30 左右；回程 NOZOMI 109、20:49 左右）。這些寫在卡片名稱裡並註明是原規劃、出發前要核對，沒有填進卡片的時間欄位。實際旅行日期、航班與票價仍然不放。只改了種子檔裡 4 張卡片的名稱；已經用 v27 種子檔建過模板的資料庫，重跑不會改卡片名稱，要用平台帳號在編輯器改。程式沒有其他變動。
>
> **v27（2026-11-18）**：起步模板增為 **10 份**：新增關西自由行「大阪·京都·淡路島·吉卜力」（6 天、34 張卡片、封面＋3 張照片）。內容依原本的關西自由行整理，保留每天的景點與活動順序；**不放那趟實際旅行的日期、航班、新幹線車次、票價、旅館名稱與預約時段**。另外把重複的佔位出發日錯開（土耳其改 2027-01-25、埃及改 2027-02-15），10 份模板的佔位日期都不相同。照片共 48 張。沒有新的遷移，**重新執行種子檔**即可。程式沒有其他變動。
>
> **v26（2026-11-18）**：起步模板改為 **9 份**。① 9 天的「富士山·東京·橫濱·鎌倉」拆成「富士山·河口湖·山中湖」（3 天）與「東京·橫濱·鎌倉」（6 天），9 天版下架（重跑種子檔時自動下架，行程本身保留）。② 新增「曼谷＋夜市」（5 天）與「台南·安平·奇美」（3 天）。③ 土耳其、埃及、曼谷、台南補上封面與每天的照片，東京補封面與橫濱照片，共新增 24 張 Unsplash 圖片（全部 44 張）；`TEMPLATE_PHOTOS.md` 與 `模板照片一覽.html` 已更新。**新照片同樣只確認過頁面上的文字，沒有看到圖片本身**，上線前請打開照片一覽頁看過。沒有新的遷移，**重新執行種子檔**即可。程式沒有其他變動。
>
> **v25（2026-11-18）**：起步模板增為 **6 份**：新增「土耳其經典環線」（9 天、43 張卡片）與「埃及古文明」（11 天、42 張卡片），每日行程依常見跟團路線補齊，**還沒有照片**（分享頁不顯示封面，每天顯示圖示色塊）；兩個目的地不在內建城市清單，種子檔用 `dest` 直接寫目的地文字。沒有新的遷移，**重新執行種子檔**就會多出這兩份。「起步模板」一節的平台帳號說明改為「登入後到『隱私與資料設定』關閉統計」（v20 起沒有統計勾選框）；部署步驟的遷移份數更正為十七份。程式沒有其他變動。
>
> **v24（2026-11-16）**：「AI 幫你排行程」可以**真的產生行程**。表單多了**參考網址**（最多 5 個）；`POST /api/ai-plan`（`api/ai-plan.js`＋`lib/ai-plan.js`，Vercel Node.js 函式）讀網頁、呼叫 OpenAI、驗證後寫成私人行程。價格、營業時間、官網、訂位連結**只留參考網頁上真的有的**，找不到留空；地圖連結用名稱＋目的地組搜尋網址。伺服器只用使用者自己的憑證呼叫資料庫（`ai_plan_claim`／`ai_plan_complete`／`ai_plan_fail`），不需要 service_role。新遷移 `20261116010000_ai_plan_generate.sql`；新環境變數 `OPENAI_API_KEY`、`OPENAI_MODEL`（選填）；`vercel.json` 加 `functions` 設 60 秒上限。**預設仍是 `waitlist`**，設好金鑰後把 `ai_planner` 的 `value.mode` 改成 `generate` 才會開。新測試 `tests/ai-plan-test.mjs`（46 項），`ai-test.js` 增為 28 項，`db_ai_test.sql` 加第 14–26 段。
>
> **v23（2026-11-16）**：「AI 幫你排行程」的需求資料改為**刪除帳號時保留**：需求與帳號脫鉤（`user_id` 清空、記 `detached_at`），自由輸入的「其他想法」一併清空，其餘欄位保留；熱門必去／必吃改為**計入所有需求**，不再以統計設定篩選。新遷移 `20261116000000_ai_plan_retain.sql`；`db_ai_test.sql` 第 11、12 段改寫。⚠️ 隱私權政策需由律師配合修改（刪除帳號的效果、統計範圍）。
>
> **v22（2026-11-15）**：換上律師定稿的**隱私權政策與服務條款 2026-11-16 版**（中文逐行比對 0 差異；英文版同步翻譯）。統計條文改為「告知後預設加入、可隨時關閉、已關閉者條款更新後維持原選擇」，與 v20 的程式行為一致；「AI 幫你排行程」的必去、必吃寫進蒐集類別與統計範圍。新遷移 `20261115090000_terms_20261116.sql` 把 `terms_version` 改成 2026-11-16。

> **v21（2026-11-15）**：依律師意見，去識別化統計**比照一般網站併入隱私權政策（概括同意）**：同意畫面與加入頁不再有統計勾選框，也不另外標示；隱私權政策第六條第二項等 5 處改寫（中英文），寫明用途與停止方式。使用者仍可在「隱私與資料設定」或編輯器「我的資料」停止。條款版本沿用 2026-11-15（尚未上線），改寫後的文字請律師確認定稿。

> **v20（2026-11-15）**：去識別化統計**不再讓使用者勾選**，改成同意畫面與加入頁的一行告知、預設加入；正式帳號可在「隱私與資料設定」關閉，匿名旅伴可在編輯器「我的資料」關閉。條款改版重新同意時沿用上次選擇，不會把已關閉的人打開。新遷移 `20261115080000_stats_default.sql`（`record_consent` 的 `p_stats` 傳 null 時依上次選擇或 `stats_default` 開關；新增 `set_stats_consent`）。**⚠️ 和律師定稿的隱私權政策第六條第二項（個別同意）不一致，條款改好前不能上線**；律師不同意時執行 `update public.feature_flags set enabled = false where key = 'stats_default';` 即退回預設不加入。

> **v19（2026-11-15）**：預留「**AI 幫你排行程**」。首頁表單下方多一個入口，使用者寫目的地、天數、出發日、必去、必吃、其他想法；這一版**只記錄需求**（新表 `ai_plan_requests`，新遷移 `20261115070000_ai_planner.sql`），還沒有真的產生行程。要先登入並同意條款；必去／必吃的熱門統計只算送出當下有勾「去識別化統計」的人，用 `ai_plan_top()` 在 SQL Editor 查（前端不能呼叫，少於 3 人提到的不列出）。匯出資料會包含這些需求，刪除帳號會一起刪除。功能開關 `feature_flags.ai_planner`（預設開啟、模式 `waitlist`）。

> **v18（2026-11-15）**：① 預設分享卡（`og-default.jpg`）的 WeChat 改成 Instagram。② 閱讀網址的分享面板加入 **Threads、Facebook、X、Instagram**（編輯／檢視邀請連結刻意不放，避免私人邀請被公開貼出）；IG 沒有網頁分享網址，按下會複製連結並提示貼到限時動態的連結貼紙，手機上同時開系統分享選單。③ **新遷移 `20261115060000_explicit_grants.sql`**：Supabase 2026-05-30 起新建的專案不再自動把表格權限給前端（changelog #45329），沒有這份前端讀取與即時同步會全部 permission denied；只授權有讀取政策的 12 張表，並在 RLS 沒開時中止。④ 支援新版 **Publishable key**（`sb_publishable_`）：伺服器端預覽與 sitemap 只在舊版 JWT 金鑰時才送 `Authorization`，環境變數可用 `SUPABASE_PUBLISHABLE_KEY`。測試環境改成新版預設權限。

> **v17（2026-11-15）**：分享連結頁每天分**上午／下午／晚上**；分享頁 **5 套配色**由建立者在分享設定選（新遷移 `20261115050000_share_theme.sql`、`set_share_page` 多一個可省略的 `p_theme`）；新增**橫式 4:3 手帳頁**（`trip.html?trip=<ID>&layout=43`，可截圖或列印 A4 橫式，只放可公開內容）。另修 4 個版面問題：必要標籤換行、郵戳超出圓框、手機語言鈕換行、桌機日期欄截字。
>
> **v16（2026-11-15）**：網站圖示（分頁、iPhone 主畫面、Android）；`/sitemap.xml` 依網域自動產生（Vercel `api/sitemap.js`，Cloudflare 備用 `functions/sitemap.xml.js`）；`supabase/email-templates/` 三封中英雙語驗證碼信件；移除 `.github/workflows/pages.yml`（程式放 GitHub、由 Vercel 連線部署）。
>
> **v15（2026-11-15）**：**隱私權政策與服務條款換成律師定稿（版本 2026-11-15）**，英文版依中文定稿翻譯（以中文版為準）；條款中的營運法人名稱、統編、地址、信箱、Supabase 區域、郵件服務商由 `config.js` 的 `OPERATOR` 帶入，未填顯示「待公布」。新遷移 `20261115040000_terms_20261115.sql` 把條款版本改為 2026-11-15（所有人會重新看到同意畫面）。**正式主機改為 Vercel**：新增 `vercel.json`（輸出目錄、`/t/`、`/i/` 轉址、安全標頭）與 `api/preview.js`（預覽卡片，與 Cloudflare 版共用 `lib/preview.js`）；資料處理頁的供應商改列 Vercel。
>
> **v14（2026-11-15）**：依規格書 12.1 的決定處理：同意畫面與設定頁**拿掉「接收新功能與活動通知」**（目前沒有寄送功能，一律記為不同意）；預約連結欄位與設為公開前的說明加上「預約連結會公開，不要貼個人訂單網址」。補上**匿名帳號 12 個月無活動清理**（新遷移 `20261115030000_anon_cleanup.sql`，用 pg_cron 每天執行，見部署第 7 步）；匿名旅伴在編輯器有「**我的資料**」，可下載資料、刪除匿名身分。訪客檢舉與「允許複製」開關決定改條款、不改程式，見「條款與程式的落差」。新增條款要求公開的三個頁面：**營運資訊**（`operator.html`）、**聯絡我們**（`contact.html`）、**資料處理地區及供應商**（`data-processing.html`），各有英文版；內容從 `config.js` 的 `OPERATOR` 讀取，沒填的欄位顯示「待公布」。
>
> **v13（2026-11-15）**：起步模板改為 **4 份**：兩份香港合併為「香港市區＋迪士尼」（5 天，第 4 天迪士尼並住官方飯店）；模板名稱拿掉天數（例如「釜山·大邱·慶州」），不再與分享頁的自動副標重複；日本模板改為「富士山·東京·橫濱·鎌倉」，補上住宿與城市間交通，新增橫濱一日、兜神社、富士山小賽車、SHIBUYA SKY（9 天、36 張卡片）。已建立過舊模板的資料庫，重新執行種子檔會把舊名稱的模板下架。程式沒有其他變動。
>
> **v12（2026-11-15）**：補上英文隱私權政策 `privacy-en.html`，四份條款頁到齊，條款整合測試全過。程式沒有其他變動。
>
> **v11（2026-11-15）**：併入正式的**隱私權政策與服務條款**（版本 2026-11-09：中文隱私權政策、中英文服務條款），以及隨條款改的首頁、登入視窗、加入頁（連結跟著語言走、「統計」同意不預設勾選、手機國碼台灣優先）；分享頁頁尾的條款連結也跟著語言走；資料庫的條款版本對齊到 2026-11-09（**多一份遷移** `20261115020000_terms_version.sql`）。條款寫了但程式還沒做的項目，見下方「條款與程式的落差」。
>
> **v10（2026-11-15）**：模板照片改用**線上圖片**（Unsplash，共 21 張：5 份模板都有封面，4 份有每天的照片），原本從海報裁下來的 6 張（含三位女生的封面）已移除；種子檔不必再填網址；分享頁頁尾加上隱私權政策與服務條款連結。沒有新的遷移，**重新執行種子檔**就會換上新圖。照片來源與授權見 `supabase/seed/TEMPLATE_PHOTOS.md`。
>
> **v9（2026-11-15）**：5 份起步模板都有**重要小紙條**（整趟的注意事項從當天的筆記卡片移過來），釜山模板放入封面與每天的照片，分享頁對得上公板；套用模板時小紙條會帶到使用者的行程，編輯器的小紙條區塊也看得到；分享頁的照片讀不到時不留破圖。**部署前要多執行一份遷移**（`20261115010000_template_share.sql`），種子檔要多填一個網址（`v_site`）。見下方「起步模板」。
>
> **v8（2026-11-14）**：閱讀網址 `/t/<行程ID>` 改為打開**手帳版型的分享連結頁**（`trip.html`）：主標＝行程名稱、副標可自訂、每天行程、重要小紙條、QR code；旅伴打開時多看到小錢包、時間衝突與去了沒。分享設定裡新增「分享頁」區塊。**部署前要多執行一份遷移**（`20261115000000_share_page.sql`）。見下方「分享連結頁」。
>
> **v7（2026-11-14）**：新增首頁「起步模板」區與第一批 5 份模板；靜態主機（GitHub Pages）上的閱讀與邀請連結可以打開；附 GitHub Pages 預覽部署檔。見下方「起步模板」與「預覽用的靜態主機」。
>
> 程式功能已完整（首頁、加入頁、行程編輯器、分享連結頁、多平台分享、預覽卡片、檢舉、四種登入、起步模板）。**對外上線前仍要完成「上線前必須完成」的法務與帳號項目**，以及在真的 Supabase／Cloudflare 上做一次部署後檢查。

## 目錄

```
travel-studio/
├── supabase/migrations/
│   ├── 20261108000000_init.sql            資料庫結構、權限（RLS）、帳號／邀請／公開等 RPC、城市種子資料
│   ├── 20261108010000_editor.sql          編輯器 RPC（讀取、卡片、衝突偵測、天數、郵戳、備忘）＋ Realtime
│   ├── 20261108020000_storage.sql         照片上傳 bucket 與權限
│   ├── 20261108030000_reports_share.sql   檢舉（3 人檢舉自動暫停公開）、分享預覽卡片資料
│   ├── 20261114000000_templates.sql       起步模板：登錄表、清單、套用（複製並改出發日期）、探索區排除模板
│   ├── 20261115000000_share_page.sql      分享連結頁：副標、重要小紙條兩個欄位與 set_share_page
│   ├── 20261115010000_template_share.sql  模板的小紙條、封面與照片（seed_template 可重跑更新）、套用時帶走小紙條
│   └── 20261115020000_terms_version.sql   條款版本對齊到 2026-11-09
├── supabase/seed/templates.sql            10 份起步模板的內容（部署後手動執行一次，見「起步模板」）
├── supabase/seed/TEMPLATE_PHOTOS.md       模板照片的來源清單與授權說明（線上圖片，Unsplash）
├── supabase/seed/模板照片一覽.html         用瀏覽器打開，一次看完 48 張模板照片（檢查用，不需要部署）
├── supabase/email-templates/              Supabase 驗證碼信件範本（Confirm signup、Magic Link、Change Email，中英雙語）
├── vercel.json                            Vercel 設定：輸出目錄 web、/t/ 與 /i/ 轉到 api/preview、安全標頭（與 web/_headers 一致）
├── api/preview.js                         Vercel Edge Function：分享預覽卡片（閱讀 /t/、邀請 /i/）
├── api/sitemap.js                         Vercel Edge Function：/sitemap.xml（依網域自動產生）
├── functions/                             Cloudflare Pages Functions（備用主機用，內容與 api/preview.js 相同）
│   ├── t/[id].js                          閱讀網址 /t/<行程ID>（給聊天 App 預覽卡片，真人打開時轉到分享頁 trip.html）
│   └── i/[id].js                          邀請網址 /i/<行程ID>#t=<邀請碼>
├── lib/preview.js                         預覽卡片共用程式
├── lib/sitemap.js                         sitemap 共用程式（首頁、條款與營運資訊頁、起步模板）
├── tests/                                 本機測試（見文末「測試」）
└── web/                                   網站本體（Build output directory）
    ├── index.html  editor.html  join.html  404.html
    ├── privacy.html  terms.html             隱私權政策、服務條款（中文，版本 2026-11-09）
    ├── privacy-en.html  terms-en.html       隱私權政策、服務條款英文版（僅供參考，以中文版為準）
    ├── trip.html         分享連結頁（手帳版型；閱讀網址打開的頁面）
    ├── _headers          安全標頭（CSP、HSTS 等）
    ├── robots.txt
    ├── assets/
    │   ├── config.js     ← 部署前要填的設定（Supabase、登入方式、客服 Email、Turnstile、AI 供應商）
    │   ├── home.js  join.js  editor.js          三個頁面的程式
    │   ├── trip.js  trip.css                    分享連結頁的程式與樣式（自己的 5 套配色、時段分段、橫式 4:3）
    │   ├── auth.js       登入／綁定帳號對話框（Google、Apple、LINE、Email 驗證碼）
    │   ├── share.js      多平台分享（系統分享面板、LINE、WhatsApp、Telegram、Messenger、QR code）與 App 內建瀏覽器偵測
    │   ├── go.js         預覽頁轉址
    │   ├── i18n.js  i18n-editor.js              繁中／英文介面文字
    │   ├── ledger.js  ledger.css  i18n-ledger.js  帳本與分帳（v32）：支出、結算、記一筆、付費說明；透過 editor.js 的 window.TS_ED 取用編輯器的資料
    │   ├── site.css  editor.css  common.css     樣式（5 套配色）
    │   ├── og-default.jpg                       預設分享圖（1200×630）
    │   └── vendor/       supabase-js 2.45.4、qrcode-generator 1.4.4（MIT，自帶，不依賴 CDN）
    └── tools/icons.py    圖示工具：把 Tabler 圖示寫進頁面，斷網也會顯示
```

## 完成了什麼

| 項目 | 狀態 |
|---|---|
| 資料庫：31 張表、RLS、56 個資料庫函式、事件紀錄、同意紀錄、預留空表 | ✅ PostgreSQL 16 上跑過權限與流程測試 |
| 登入：Google、Apple、LINE、Email 驗證碼；手機簡訊驗證碼已做好但**預設關閉**；App 內建瀏覽器（LINE、FB、IG、Messenger、Threads、WeChat）自動隱藏會被擋的 Google；匿名旅伴可綁定任一方式並保留編輯紀錄 | ✅ 手機與 Email 驗證碼流程端對端測過；Google／Apple／LINE／簡訊服務需在真的環境驗證 |
| 分享：手機系統分享面板（WhatsApp、LINE、Messenger、IG、WeChat…）、LINE／WhatsApp／Telegram／Messenger 按鈕、複製連結、QR code | ✅ |
| 預覽卡片：WhatsApp、LINE、Messenger、Telegram、Threads、iMessage 貼連結會顯示行程名稱、目的地、天數與照片 | ✅ 真的 Function 程式在本機測過；WeChat 不支援一般網站預覽 |
| 首頁：登入、內建瀏覽器引導、首次同意、目的地清單、旅伴人數、建立行程、我的行程、邀請旅伴、複製與刪除行程、探索區（功能開關）、按心心、隱私設定、匯出資料、刪除帳號、中英切換、5 套配色 | ✅ |
| 加入頁：預覽邀請、暱稱、同意、匿名加入、已有帳號登入後加入、無效連結、已加入、CAPTCHA | ✅ |
| 行程編輯器：6 種卡片、時間衝突提醒、營業時間提醒、費用預估（每人／整團、多幣別）、預算上限、已付款、實際花費、預約與提醒、訂位代碼、照片上傳、連結、郵戳、備忘、去了沒、排序與移動、住宿跨日 | ✅ |
| 協作：同欄位衝突偵測、離線排隊自動補送、Realtime 即時更新（連不上改輪詢）、誰在線 | ✅ 衝突與離線已測；Realtime 需在真的 Supabase 驗證 |
| 分享設定：私人／知道連結可看／公開（需同意公開授權、敏感欄位由資料庫遮蔽）、編輯與僅檢視邀請、移除成員、撤銷全部邀請 | ✅ |
| 分享連結頁：閱讀網址打開手帳版型（手機單欄、寬螢幕兩欄、A4 列印）；主標＝行程名稱、副標自動產生或自訂、每天行程、重要小紙條（建立者自己寫）、QR code；旅伴多看到小錢包（已付／未付、還沒訂、已訂代碼）、時間衝突、去了沒；起步模板的分享頁有「用這份開始」；中英文 | ✅ |
| 檢舉：非成員可檢舉公開或連結分享的行程；3 位不同的人檢舉 → 自動暫停公開等審核；成員照常編輯 | ✅ |
| 起步模板：首頁「不知道從哪開始？」模板區（還沒有行程的人才看得到）、看行程、用這份開始（登入 → 同意 → 選出發日期 → 整份行程平移到該日期）、模板不進探索區、可用 SQL 上下架 | ✅ 資料庫與端對端都測過；內容需用平台帳號執行一次種子檔 |
| 模板的分享頁：10 份都有重要小紙條、封面與每天的照片（線上圖片，共 48 張）；套用時小紙條與卡片照片帶到使用者的行程，編輯器「出發前重要手寫小紙條」會列出來並可修改；種子檔可重跑（換圖、從舊版升級） | ✅ 圖片還沒有人實際看過，見「起步模板」 |
| 404 頁（另外負責在靜態主機上把 `/t/`、`/i/` 轉到正式頁面） | ✅ |
| 隱私權政策、服務條款：正式條文（版本 2026-11-09）；首頁頁尾、同意畫面、登入視窗、加入頁、分享頁頁尾的連結跟著介面語言走；「統計」同意預設不勾、首發不提供「通知」同意；資料庫條款版本一致 | ⚠️ 四份條款頁到齊；條款提到的三個頁面與數項功能尚未提供，見「條款與程式的落差」 |
| 端對端測試 | ✅ 編輯器 102 項＋首頁與登入 18 項＋起步模板 35 項＋分享連結頁 102 項全過＋Vercel 檢查 23 項全過＋條款整合 37 項全過 |

## 部署步驟

### 1. Supabase

1. 建立專案。**資料區域會影響隱私權政策的跨境傳輸說明**，請先和律師確認。
2. 執行資料庫遷移：Supabase CLI `supabase db push`，或依檔名順序把 `supabase/migrations/` 裡的二十三份檔案分別貼到 SQL Editor 執行（**`explicit_grants` 不能漏**，新專案沒有它前端什麼都讀不到）。
3. Project Settings → API Keys：複製 Project URL 與 **Publishable key**（`sb_publishable_` 開頭；舊專案的 `anon` key 也可以），填進 `web/assets/config.js` 的 `SUPABASE_ANON_KEY`。**Secret key（`sb_secret_`）與 `service_role` 金鑰絕對不能放進前端或 GitHub。**
4. Authentication 設定（選單名稱可能隨 Supabase 版本調整）：
   - **Anonymous sign-ins**：啟用（受邀者匿名加入）。
   - **Manual linking**：啟用（匿名旅伴之後綁定帳號，保留同一個帳號）。
   - **CAPTCHA protection**：啟用並選 Cloudflare Turnstile，填 Secret key；網站金鑰填到 `config.js` 的 `TURNSTILE_SITE_KEY`。
   - **URL Configuration**：Site URL 填正式網址；Redirect URLs 加入 `https://你的網域/**`。
   - 四種登入方式見下一節。
5. **Realtime**：到 Database → Publications 確認 `trip_items`、`trip_days`、`trips`、`collaborators`、`item_memos`、`item_stamps`、`stamp_types` 都在 `supabase_realtime`。
6. **Storage**：確認 `trip-photos` bucket 存在；若遷移時 storage schema 尚未建立，再跑一次 `20261108020000_storage.sql`。
7. **匿名帳號清理排程**：Database → Extensions 啟用 `pg_cron`，在 SQL Editor 執行一次：
   `select cron.schedule('purge-inactive-anonymous', '17 3 * * *', $$select public.purge_inactive_anonymous(365)$$);`
   每天 03:17（UTC）刪除超過 365 天沒有活動的匿名帳號，筆數記在 `audit_events`（`action = 'anonymous_purged'`）。和刪除帳號一樣，要在真的 Supabase 確認函式能刪 `auth.users`（見上線前必須完成第 8 項）。

### 2. 登入方式

`config.js` 的 `AUTH_PROVIDERS` 決定畫面上出現哪些方式。**還沒設定好的先從清單拿掉**，免得使用者點了才出錯。

| 方式 | 設定 | 注意 |
|---|---|---|
| **Google** | Google Cloud 建 OAuth 用戶端（網頁應用程式），重新導向 URI `https://<專案代碼>.supabase.co/auth/v1/callback`；同意畫面只申請 `openid`、`email`、`profile`，填隱私權政策與服務條款網址後送審。Supabase 啟用 Google provider。 | App 內建瀏覽器會被 Google 擋，頁面已自動隱藏 |
| **Apple** | Apple Developer：建 Services ID（Sign in with Apple，網域填正式網域，Return URL 填上面的 Supabase callback）、建 Sign in with Apple 金鑰。Supabase 啟用 Apple provider，填 Services ID、Team ID、Key ID、金鑰。 | 使用者可選「隱藏我的 Email」，收到的是 Apple 轉寄地址；Apple 金鑰產生的 secret 每 6 個月要更新一次 |
| **LINE** | LINE Developers：建 LINE Login channel，Callback URL 填上面的 Supabase callback；在 OpenID Connect 申請 **Email 權限**（要附隱私權政策截圖）。Supabase → Authentication → Sign In / Providers → 最下方 **Custom Providers** → New Provider，選 Auto-discovery (OIDC)，識別碼填 `custom:line`。 | **需實測**。OIDC 模式填 issuer `https://access.line.me`；若驗證 ID token 失敗，改用 OAuth2 模式：authorize `https://access.line.me/oauth2/v2.1/authorize`、token `https://api.line.me/oauth2/v2.1/token`、userinfo `https://api.line.me/oauth2/v2.1/userinfo`，scope `openid profile email`。沒申請到 Email 時只拿得到 LINE 名稱 |
| **Email 驗證碼** | Supabase 啟用 Email provider；**一定要接自己的寄信服務**（Settings → Auth → SMTP，例如 Resend、SendGrid；內建寄信每小時只能寄幾封）。Email Templates 的「Confirm signup」「Magic Link」「Change Email Address」三個範本，把 `supabase/email-templates/` 裡同名檔案的內容整份貼上（中英雙語、只放 6 位數驗證碼 `{{ .Token }}`、不放連結），主旨寫在各檔案第一行的註解裡；驗證碼有效時間設 600 秒。 | 寄件網域要設定 SPF、DKIM，避免進垃圾郵件 |
| **手機驗證碼（預設關閉）** | 簡訊服務、CAPTCHA、每日送碼上限都設好後，`AUTH_PROVIDERS` 改成 `['google', 'apple', 'line', 'sms', 'email']`。Supabase 啟用 Phone provider，選簡訊服務（建議 Twilio Verify，台灣、香港、澳門都能送）。用 Twilio Verify 時簡訊內容與有效時間由 Twilio 管理；用一般 Twilio 簡訊時，Supabase 的簡訊範本要放 `{{ .Code }}`。到 Twilio 的地區設定開啟台灣、香港、澳門，並設定每日送碼上限防盜刷。 | 每則簡訊有費用，但只有建立行程的人和選擇綁定的朋友會用到，朋友加入不用登入。手機號碼只用來登入，畫面只顯示末四碼；隱私權政策要寫明。一定要開 CAPTCHA，避免被大量灌簡訊 |

同一個人用不同方式登入，**Email 相同才會自動合併成同一個帳號**；LINE 沒給 Email、Apple 隱藏 Email、用手機號碼登入時，會是另一個帳號。

**朋友共編不需要登入**：受邀的人點連結、輸入暱稱就能編輯；登入只用在建立行程、想綁定帳號的朋友、對公開行程按心心或複製。

### 3. Vercel（正式）

1. 把 `travel-studio/` 推到 GitHub（這個資料夾就是 repo 根目錄；若放在 repo 的子資料夾，Vercel 的 Root Directory 填 `travel-studio`）。
2. Vercel → Add New → Project → Import 這個 GitHub repo。Framework Preset 選 **Other**；Build Command、Install Command 留空；Output Directory 會自動讀 `vercel.json` 的 `web`。
3. Settings → Environment Variables（Production 與 Preview）：`SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY`（和 `config.js` 相同；舊名 `SUPABASE_ANON_KEY` 也讀得到），存完重新部署一次。
4. Settings → Domains 綁定正式網域，並把這個網址填進 Supabase 的 Site URL 與 Redirect URLs、Google／Apple／LINE 登入的回呼網址。
5. 部署後檢查：
   - 任一頁的回應標頭有 `Content-Security-Policy`、`Strict-Transport-Security`（`vercel.json` 的 headers）。
   - `https://你的網域/t/<公開行程ID>` 用 `curl` 看得到 `og:title` 是行程名稱；`/i/<行程ID>` 有 `noindex`。
   - 在 LINE 貼一個閱讀網址，看得到預覽卡片。
6. 之後推送到 GitHub 的 `main` 就會自動部署；開 Pull Request 會產生預覽網址。

要點：
- `vercel.json` 的安全標頭與 `web/_headers` 必須一致（`tests/vercel-test.js` 會檢查）；改 CSP 時兩個檔一起改。
- **sitemap**：`/sitemap.xml` 依網域自動產生（首頁、條款與營運資訊頁中英文、起步模板的公開行程）。正式網域綁好後，到 Google Search Console 新增網站並提交 `https://你的網域/sitemap.xml`。
- **網站圖示**（v33 換成新 logo）：`web/assets/favicon-32.png`、`icon-192.png`、`icon-512.png`（透明底）、`apple-touch-icon.png`（180×180，紙色底）、頁首用的 `logo-96.png`，以及 `site.webmanifest`；要換圖示，換掉這幾個檔即可（尺寸要一樣）。
- Cloudflare Pages 備用：Git 連線，Build output directory 設為 `web`，設定同樣兩個環境變數；`functions/` 與 `_headers` 會自動生效。

#### AI 排行程用哪一家（v29，要開 AI 才設）

`POST /api/ai-plan` 可以接 **Claude（Anthropic）** 或 **OpenAI**，一次用一家。金鑰只放 Vercel 的環境變數（Production 與 Preview），不得進前端或程式庫；改完要重新部署才生效。

| 環境變數 | 什麼時候要設 | 說明 |
|---|---|---|
| `ANTHROPIC_API_KEY` | 用 Claude 時 | 在 Claude Console 建立的 API 金鑰，並在 Console 設每月用量上限 |
| `ANTHROPIC_MODEL` | 選填 | 預設 `claude-haiku-5-5`（最快、最便宜）。要更好的規劃品質可改 `claude-sonnet-5-5`，但比較慢、比較貴，要留意 45 秒的時間上限 |
| `ANTHROPIC_EFFORT` | 選填 | `low`、`medium`、`high`、`xhigh`、`max`；沒填用模型自己的預設。`ai_timeout` 多的時候先試 `low` |
| `OPENAI_API_KEY`、`OPENAI_MODEL` | 用 OpenAI 時 | 與 v24 相同，模型預設 `gpt-5.4-mini` |
| `AI_PROVIDER` | 選填 | `anthropic`（也收 `claude`）或 `openai`。**沒填時：有 `ANTHROPIC_API_KEY` 就用 Claude，否則用 OpenAI**。指定的那一家沒有金鑰時回報 `ai_no_key`，不會默默換成另一家 |
| `AI_FALLBACK` | 選填 | `on` 時，主要那一家失敗（出錯、拒答、輸出不完整）而且還剩 15 秒以上，就在同一次請求改用另一家再試一次；另一家的金鑰也要設。預設關。開了之後，同一位使用者的內容可能送到兩家，條款要兩家都列 |
| `AI_PAGE_CHARS` | 選填 | v33：每個參考網頁最多交給 AI 幾個字，預設 6,000，可設 1,000–15,000。數字越小，送出去的別人文章原文越少，但 AI 找得到的營業時間與價格也可能變少 |

常見的三種設定（**Vercel 與 `config.js` 要一起改**）：

| 想要的結果 | Vercel 環境變數 | `config.js` 的 `AI_PROVIDERS` |
|---|---|---|
| 改用 Claude，OpenAI 留著備用但平常不用 | 加 `ANTHROPIC_API_KEY`；`OPENAI_API_KEY` 留著不動 | `['anthropic']`（預設） |
| 切回 OpenAI | 加 `AI_PROVIDER=openai`，重新部署（不必刪 Claude 的金鑰） | `['openai']` |
| Claude 為主、失敗時自動換 OpenAI | 兩把金鑰都設，加 `AI_FALLBACK=on` | `['anthropic', 'openai']` |
| 完全不開 AI 排行程 | 都不設 | `[]` |

**網頁上的揭露（v30）**：`config.js` 的 `AI_PROVIDERS` 決定兩個地方顯示哪一家，伺服器實際用哪一家則由上面的 Vercel 環境變數決定，**兩邊不會自動同步**，換供應商時要一起改：

- 「資料處理地區及供應商」頁（`data-processing.html`、`data-processing-en.html`）的供應商表：列出 `AI_PROVIDERS` 裡的供應商（Anthropic、OpenAI），寫明用途與處理的資料；處理地區讀 `OPERATOR.AI_REGION`，沒填顯示「待公布」。
- 首頁 AI 表單：`generate` 模式下，送出前顯示「你填的內容和參考網頁的文字，會交給 AI 服務（…）來排行程；系統不會另外附上你的姓名、Email 或帳號」，並連到資料處理頁。`AI_PROVIDERS` 留空時改說「外部的 AI 服務」。
- 部署後檢查：排一份行程，`/api/ai-plan` 的回應（瀏覽器開發者工具的 Network）有 `provider` 欄位，要和頁面上列的一致。

- 兩家拿到的指示與內容相同（目的地、天數、出發日、人數、必去、必吃、其他想法、參考網頁的文字與連結），回來後走同一套驗證，所以換哪一家，營業時間與連結都只留參考網頁上真的有的，費用找不到來源時標成「AI 預估」。
- Claude 的輸出格式（Structured Outputs）限制「可為 null 的欄位」每個請求最多 16 個，原本給 OpenAI 的格式有 17 個（v30 加了照片來源一欄），超過上限；給 Claude 的版本把文字欄位改成「沒有值填空字串」，只剩 4 個，回來後再轉回 null。這段在 `lib/ai-plan.js` 的 `toClaudeSchema` 與 `normalizeClaudePlan`。
- 每次產生在 Vercel 的函式日誌留一行，開頭是 `[ai-plan]`：成功記哪一家、模型、耗時（毫秒）、輸入與輸出 token 數；失敗記錯誤代碼、對方回的 HTTP 狀態碼與錯誤類型。不記使用者寫的內容、網址或金鑰。要比較兩家的速度與用量、或查 `ai_error` 的原因，看這裡。
- **AI 會填哪些編輯器欄位（v30；車程是 v35）**：

  | 編輯器的欄位 | AI 怎麼填 |
  |---|---|
  | 種類、名稱、開始與結束時間、簡介、當日小標、行程名稱 | AI 規劃。種類只有景點、餐飲、活動、住宿、筆記；v35 起 AI 不產生交通卡 |
  | 固定時間 | 有場次或要準時的項目（要有開始時間）才勾 |
  | 預估費用（幣別、下限、上限、每人或全團） | 參考網頁上有的照抄；找不到的由 AI 預估，卡片標「AI 預估」 |
  | 營業時間、公休日、官網、訂位連結 | 只留參考網頁上真的有的，找不到留空 |
  | 訂位狀態、提醒日 | 要先訂的標「待預約」，提醒日＝出發日往前推 AI 建議的天數（不早於今天）；其他標「不需預約」。不會填「已訂」 |
  | 地圖連結 | 伺服器用「名稱＋目的地」組 Google 地圖搜尋網址 |
  | 照片、照片說明 | 專門介紹這個項目的參考網頁的主圖（`og:image`），說明寫圖片來源；沒有就不放 |
  | 郵戳 | 使用者列的必去／必吃蓋「必去」；室內、雨天也能去的蓋「雨天備案」 |
  | 從上一站過來的車程（怎麼過來、分鐘） | 每一站自己帶（v35）；每天第一站與筆記不填。分鐘數是出門到門的預估，標「AI 預估」 |
  | 住到哪一晚 | AI 規劃 |
  | 人數 | 使用者在 AI 表單選的（帶入主表單的值） |
  | 主要幣別 | 卡片裡最常出現的幣別 |
  | 重要小紙條 | AI 寫 3–6 則出發前的提醒（最多留 8 則，每則 60 字內） |
  | 已付金額、訂位代碼、實際花費、去了沒、備忘 | 不填（使用者自己的事實） |
  | 預算上限、封面、分享頁副標、配色、公開範圍 | 不填（使用者自己決定；副標留空時會自動產生） |

- **AI 排行程是付費功能，先給免費試用（v31）**：

  | 項目 | 規則 |
  |---|---|
  | 免費額度 | 每個帳號 1 份成功產生的行程（`ai_planner` 的 `free_trials`，預設 1；設 0 就是不給試用） |
  | 什麼算 1 次 | 行程成功建立才算。AI 出錯、逾時、拒答、輸出不完整都不算，同一筆需求可以重試 |
  | 用完之後 | 表單換成付費牆：「付費方案還在準備中」＋「開放時通知我」。伺服器不會再呼叫 AI |
  | 已開通的帳號 | 不受試用次數限制；每人每天 3 筆需求、全站每天 200 次的上限照舊 |
  | 怎麼開通 | 目前只能由營運人員手動：`select public.ai_grant('someone@example.com');`（第二個參數可給到期時間） |
  | 通知名單 | 記在 `notification_prefs`；程式不會自動寄信，開放時由營運人員匯出名單寄送 |

  金流、定價、發票、退款是第二段，這一版都沒有。

- **第一次接 Claude 要實測**：先維持 `waitlist`，設好金鑰後暫時切 `generate`，用一個帳號各排一份「有參考網址」與「沒有參考網址」的行程，確認成功、耗時在 45 秒內，再正式開放。測試（`tests/ai-plan-test.mjs`、`tests/ai-test.js`）用的是本機模擬的 Claude 與 OpenAI，沒有連到真的服務。

### 4. 起步模板

模板是一份普通的公開行程，在 `trip_templates` 登錄後才會出現在首頁。內容用 SQL 建立，前端沒有權限。

1. 準備一個**平台帳號**（建議專用 Email）。用它在網站登入一次並同意條款，再到「隱私與資料設定」**關閉去識別化統計**（v20 起統計預設加入，同意畫面沒有勾選框），免得平台自己的操作被算進統計。
2. 打開 `supabase/seed/templates.sql`，把最上面的 `v_email` 換成平台帳號的 Email，整份貼到 SQL Editor 執行。會建立 10 份模板；重複執行不會重複建立。
   - 種子檔用**名稱**判斷模板是否已經存在。v13 改了名稱，所以在已經執行過舊種子檔的資料庫重新執行時，會建立新名稱的模板（v27 起共 10 份），並把舊名稱的 6 份從模板區下架（行程本身保留，使用者已套用的副本不受影響）。
   - 重複執行時，已經建立的模板**行程內容不會被改**，只會更新封面與照片網址、補上還沒有的重要小紙條（在編輯器寫過小紙條的不會被蓋掉）。種子檔裡換了圖，就再執行一次。
   - 之前執行過 v7 的種子檔也沒關係：再執行一次會補上小紙條，並把已經移到小紙條的那幾張筆記卡片收掉。
3. 之後要改內容：用平台帳號在編輯器裡直接改那份行程。要加新的模板：在編輯器排好後執行「營運常用 SQL」裡的 `register_template`。

規則：

- 模板只在**還沒有任何行程**的人首頁出現；未登入也看得到、也能唯讀打開。
- 「用這份開始」會先要求登入與同意，再問出發日期，整份行程平移到那一天。模板本身的日期只是佔位。
- 模板不進探索區排名。模板行程是 `origin = 'platform'`；使用者套用後的行程是 `origin = 'copy'`、`copied_from` 指向模板。
- 模板裡標成「待訂」的項目，套用後會自動出現在使用者的「出發前重要手寫小紙條」。
- **重要小紙條**：整趟都適用的注意事項（入境、交通卡、天氣、要先訂的項目）寫在模板的小紙條，分享頁會顯示；只跟某一天有關的留在當天的「筆記」卡片。套用時小紙條會帶到使用者的行程，使用者可以自己改。
- **照片是線上圖片**：種子檔裡的 `cover`（封面）與卡片的 `photo` 直接寫 Unsplash 的圖片網址，網站不存圖檔。來源、攝影師與授權說明在 `supabase/seed/TEMPLATE_PHOTOS.md`。套用時卡片照片會跟著帶過去，封面不帶。
- 授權是 Unsplash License：可商用、不強制標示作者；不涵蓋照片裡的人物肖像、商標與藝術作品，所以只挑風景與街景，迪士尼樂園的畫面沒有採用。**是否適用於本服務，請併入律師的審閱範圍。**
- **這批圖是依頁面上的文字說明挑的，選圖時看不到圖片本身。**上線前請用瀏覽器打開 `supabase/seed/模板照片一覽.html` 實際看過一輪；其中釜山第 2 天那張頁面只標「Busan」，沒有寫明是廣安大橋。
- 要換圖：換掉種子檔裡的網址後重新執行（網址怎麼取見 `TEMPLATE_PHOTOS.md`）。要改成自己主機上的圖：把檔案放進 `web/assets/templates/`，`photo` 寫相對路徑（例如 `assets/templates/xxx.jpg`），並在種子檔填 `v_site`（網站正式網址）。
- 首爾第 1 天（明洞）與第 3 天（滑雪）、香港第 4–5 天（迪士尼、回程）沒有照片，分享頁顯示圖示色塊。其他模板沒放照片的天數與原因列在 `TEMPLATE_PHOTOS.md`。
- 土耳其經典環線、埃及古文明與富士山·河口湖·山中湖這三份的目的地不在內建城市清單，種子檔用 `dest` 寫目的地文字（沒有 `place_slug`），所以沒有時區、分享頁標題旁沒有城市郵戳，英文介面的目的地也顯示中文。土耳其、埃及的每日行程依常見跟團路線排，不是特定旅行社的行程；曼谷、台南依每日骨架補齊卡片。上線前請逐日校對。
- 內容不放金額、訂位代碼與個人條件；注意事項寫成「出發前確認…」，不寫會過期的事實（價格、營業時間、入境豁免期限）。

### 5. 分享連結頁

閱讀網址 `/t/<行程ID>` 現在打開的是 `trip.html`（手帳版型）。原本的唯讀行程頁還在，分享頁上的「看完整行程」會連過去。

| 誰打開 | 看得到 |
|---|---|
| 未登入、或已登入但不是成員（行程要是「知道連結可看」或「公開」） | 行程名稱、副標、封面、行程總覽、每天行程、重要小紙條（建立者寫的）、QR code |
| 旅伴（建立者、可編輯、僅檢視） | 上面全部，加上**小錢包**（已付款、尚未支付的預估、還沒訂與提醒日、已訂好與訂位代碼）、**時間衝突提醒**、**去了／沒去** |
| 行程是「私人」而且不是成員 | 只有一句「這份行程沒有公開，或連結已經失效」 |

誰看得到什麼是資料庫決定的（`get_trip` 對非成員遮蔽訂位代碼、付款、實際花費、提醒日、備忘），分享頁沒有自己的判斷邏輯。

設定在編輯器的「分享設定」→「分享頁」，只有建立者能改：

- **副標**：留空時自動產生「N天N夜N人旅行手帳」。人數 7-9 與 10 人以上顯示「多人」，沒填人數就省略，一天的行程是「一日N人旅行手帳」。最多 40 個字。
- **重要小紙條**：一行一則，最多 12 則、每則 60 個字。寫成「類別：內容」時類別會加粗。**這是公開內容**，會跟著連結給所有看得到行程的人，介面上有提醒不要寫訂位代碼與付款資訊。
- 對話框底部的「儲存設定」會連同分享頁一起存；「儲存分享頁」是只存這一塊、不關對話框。

版面規則：

- 封面用行程的封面圖；沒有就用第一張卡片照片；都沒有就不顯示封面。每天的照片用當天第一張卡片照片，沒有就顯示圖示色塊。
- 郵戳顯示目的地城市的英文名與出發年份；目的地沒有對到城市清單時不顯示。
- 寬螢幕每天最多列 5 項，其餘是「還有 N 項」連到完整行程；手機與列印全部列出。
- 列印（A4）不印按鈕。**旅伴印出來的版本含小錢包與訂位代碼**，要給外人的話請用無痕視窗或登出後再印。
- 分享頁不給搜尋引擎收錄（`noindex`）；公開行程的 `/t/` 預覽頁仍可被收錄。
- 複製別人的公開行程不會帶走副標與小紙條；**套用起步模板會帶走小紙條**（那是平台寫的一般注意事項），副標與封面不帶。
- 照片讀不到（網址失效、圖床停了）時不留破圖：每天的照片改顯示圖示色塊，封面整塊不顯示。
- 編輯器的「出發前重要手寫小紙條」會列出分享頁的重要小紙條（標示「分享頁也會顯示」），建立者可以從那裡點進去修改。

### 6. 主機差異

| 項目 | Vercel（正式） | Cloudflare Pages（備用） | 只放靜態檔的主機（例如 GitHub Pages） |
|---|---|---|---|
| 首頁、編輯器、加入頁、條款頁 | 可以用 | 可以用 | 可以用 |
| 閱讀網址 `/t/`、邀請網址 `/i/` | `vercel.json` 轉到 `api/preview` | 由 `functions/` 處理 | 由 404 頁轉到分享頁與加入頁 |
| 聊天 App 的分享預覽卡片、`/sitemap.xml` | 有 | 有 | **沒有** |
| 安全標頭（CSP、HSTS） | `vercel.json` | `web/_headers` | **不會套用** |

v16 起拿掉 GitHub Pages 的自動部署檔；程式放在 GitHub、由 Vercel 連線部署即可。

### 7. 部署後檢查

- [ ] Chrome、Safari 開首頁 → 四種登入方式各登入一次 → 同意 → 建立行程 → 新增卡片、上傳一張照片
- [ ] 在 LINE、Instagram、Facebook、WeChat 裡打開首頁：看不到 Google、出現「用瀏覽器開啟」提示；用 LINE 或 Email 驗證碼能登入
- [ ] 「邀請旅伴」→ 分別傳到 WhatsApp、LINE、Messenger、Telegram：**對話裡出現預覽卡片（行程名稱＋圖）**；點開輸入暱稱加入
- [ ] 用 [Facebook 分享偵錯工具](https://developers.facebook.com/tools/debug/) 貼一個 `/t/` 網址，確認預覽卡片正確
- [ ] 兩支手機同時開著同一份行程：一邊改，另一邊幾秒內更新，右側顯示「N 人在線」
- [ ] 兩支手機同時改同一張卡片的名稱 → 後存的人看到衝突提示
- [ ] 手機開飛航模式寫一則備忘 → 關掉飛航模式後自動送出
- [ ] 分享設定改「知道連結可看」→ 無痕視窗打開閱讀網址：出現手帳版分享頁，看不到小錢包、訂位代碼與備忘；按「檢舉這份行程」能送出
- [ ] （有開 AI 排行程）AI 表單下方的告知寫的是實際使用的那一家；「資料處理地區及供應商」頁列出同一家，處理地區不是「待公布」；排一份行程，回應的 `provider` 與頁面一致
- [ ] 分享設定 →「分享頁」：改副標、寫兩則小紙條 → 儲存 → 無痕視窗重新整理後看得到
- [ ] 旅伴的手機打開同一個閱讀網址：多了小錢包、時間衝突、去了沒；金額與編輯器的旅費預算對得上
- [ ] 分享頁的 QR code 用另一支手機掃：打開同一份行程
- [ ] 分享頁按「列印／PDF」：Chrome 與 Safari 各印一次，A4 兩欄、沒有按鈕
- [ ] 手機上分享頁的標題是楷體（LXGW WenKai TC）；在 LINE、WeChat 內建瀏覽器各開一次確認版面沒跑掉
- [ ] 撤銷全部邀請 → 受邀者重新整理後不能再編輯
- [ ] 打一個不存在的網址 → 出現 404 頁
- [ ] 列印／PDF：Chrome 與 Safari 各印一次
- [ ] 隱私設定 → 匯出資料、刪除帳號
- [ ] 用無痕視窗開首頁：看得到「不知道從哪開始？」與 10 份模板 → 看行程（唯讀）→ 用這份開始 → 登入、選出發日期 → 進編輯器，日期正確
- [ ] 建立過行程的帳號回首頁：不再顯示模板區
- [ ] 瀏覽器分頁看得到 TS 圖示；iPhone「加入主畫面」的圖示正確
- [ ] `https://你的網域/sitemap.xml` 打得開，列出首頁、條款頁與 10 份模板；已提交到 Google Search Console
- [ ] 用新的 Email 登入一次、用已註冊的 Email 再登入一次：收到的都是中英雙語、只有 6 位數驗證碼的信
- [ ] 無痕視窗打開釜山模板的閱讀網址：有封面、第 1–4 天有照片、4 則重要小紙條；其他三份模板有小紙條、封面與每天的照片
- [ ] 用釜山模板開始一份行程：編輯器右側的小紙條區塊有 4 則「分享頁也會顯示」，卡片照片有帶過來

## 上線前必須完成（擋住上線）

| # | 項目 | 誰 |
|---|---|---|
| 1 | 隱私權政策、服務條款：正式條文已放入（2026-11-09）。還要做：① 提供條款裡提到的「營運資訊」「聯絡我們」「資料處理地區及供應商」三個頁面的內容；② 逐項處理「條款與程式的落差」（補功能，或請律師改條文）；③ 之後條款改版，四份條款頁上的日期與資料庫 `terms_version` 要一起改 | 律師、客戶、開發 |
| 2 | 合約寫明資料所有權：誰是資料控管者、開發方能否使用去識別化統計、結束後資料處理 | 律師、AJ |
| 3 | 「統計」同意：律師 2026-11-16 定稿為「告知後預設加入、可隨時關閉」，程式已一致 | 已完成 |
| 4 | Google OAuth 同意畫面審核、LINE Email 權限申請、Apple Sign in 設定 | 客戶帳號 |
| 5 | 寄信服務（SMTP）與寄件網域 SPF／DKIM；簡訊服務（Twilio Verify）帳號與預算上限 | 客戶帳號 |
| 6 | 營運資訊：填 `config.js` 的 `CONTACT_EMAIL`（檢舉對話框也會顯示）與 `OPERATOR`（法定名稱、統編、地址、回覆時限、Supabase 區域、郵件服務商、備份與日誌天數；要開 AI 排行程再加 `AI_REGION`，並確認 `AI_PROVIDERS` 與 Vercel 實際用的那一家一致）。三個公開頁面自動帶入；最少要填名稱、地址、信箱、Supabase 區域、郵件服務商 | 客戶 |
| 7 | 檢舉處理流程：誰看、多久內回覆、用下面的 SQL 處理 | 客戶營運 |
| 8 | 在 Supabase 實測 `delete_my_account`。若不允許函式刪除 `auth.users`，改用 Edge Function 搭配 `auth.admin.deleteUser` | 開發 |
| 9 | 在真的 Supabase 驗證 Realtime 與照片上傳；Realtime 連不上時會自動改成每 20 秒更新，不會壞但體驗較差 | 開發 |
| 10 | LINE 登入實測（見上方設定表的注意事項） | 開發 |
| 11 | 起步模板：建立平台帳號、執行種子檔、逐份校對內容（店家與設施是否還在營業、名稱是否正確；小紙條的說法是否妥當）；實際看過模板的 48 張線上圖片（`supabase/seed/模板照片一覽.html`），不合適的換掉；請律師確認 Unsplash License 適用；PRD「不製作官方範本」改寫為「提供起步模板；探索區只放使用者公開的行程」；PRD 補上分享連結頁的規則（重要小紙條是公開欄位、小錢包只有成員看得到） | 客戶營運、AJ |

## 條款與程式的落差

v15 起，隱私權政策與服務條款是律師定稿（v22 起為 2026-11-16 版），原本 2026-11-09 版的 12 項落差都已處理：訪客檢舉、允許複製開關、封存、版本管理、正式帳號連結登入方式、出發日起標記，改由條文配合程式；匿名帳號清理、活動通知同意、匿名旅伴的資料權利由程式補上；Google Fonts、Unsplash、Turnstile、Vercel、分享頁與起步模板已寫進條文。

仍待處理（不是條文問題）：

| # | 事項 | 誰 |
|---|---|---|
| 1 | `config.js` 的 `OPERATOR` 與 `CONTACT_EMAIL` 填正式值；沒填之前，條款頁與三個公開頁面會顯示「待公布」，不能上線 | 客戶 |
| 2 | 確認 Supabase 與 Vercel 方案的實際備份、日誌保存天數，填進 `OPERATOR.BACKUP_DAYS`、`LOG_DAYS`（條款上限：備份 90 日、日誌 180 日） | 客戶、開發 |
| 3 | 英文版條款是依中文定稿翻譯，請律師過目；兩者不一致時以中文版為準 | 律師 |
| 4 | 手機簡訊登入維持關閉；要開放前，條款得先補上手機號碼的蒐集 | — |
| 5 | AI 服務供應商（v30）：「資料處理地區及供應商」頁與 AI 表單已揭露；隱私權政策第三條（沒有寫到參考網址）與第五條（沒有 AI 服務一項）是否補寫、Anthropic／OpenAI 的資料處理地區與保存期限，請律師確認。草稿見規格書 12.3 | 律師 |
| 6 | AI 帶入的照片（v30；**v33 起預設關閉**）：用的是使用者所給參考網頁的主圖，圖片直接連對方網站，照片說明標示來源。預審意見認為「標示來源不等於取得授權」，建議第一版關閉。要開之前請執業律師確認著作權與外連。條文草稿保留了照片的段落供審閱，上線時若維持關閉就刪掉；開關指令見「營運常用 SQL」 | 律師 |
| 7 | AI 排行程的收費說法（v31）：畫面上寫「付費功能」「免費試用 N 次」「付費方案還在準備中」「開放時通知我」。服務條款目前寫 AI Pro 與付款尚未提供、推出時另行公告，兩者不衝突；但這些說法是否構成要約或需要補充說明、按「開放時通知我」能不能當成同意收到那一封通知，請律師確認。金流上線前要另訂付費條款 | 律師 |

**v32 帳本與分帳**：現行條款（2026-11-16 版）還沒有寫到分帳。服務條款要新增「帳本與分帳」一條（不經手款項、結算結果僅供參考、標記已轉只是成員的記錄、代稱僅供成員自行辨識），並改三處現有條文；隱私權政策改七處。草稿與要請律師判斷的 8 個問題在「Travel Studio 分帳功能規格（草案）」第 10 到 12 節。分帳對外開放前要定稿、改四份條款頁與 `terms_version`。在那之前可以把 `split` 開關關掉。

## 已知限制與取捨

| 項目 | 說明 |
|---|---|
| WeChat 預覽卡片 | WeChat 不讀一般網站的預覽標籤，貼連結只會顯示網址。分享時可用 QR code。要卡片需公眾號＋微信 JS-SDK，不在範圍內 |
| 邀請預覽會顯示私人行程名稱 | `/i/` 預覽卡片會顯示建立者暱稱、行程名稱、目的地與日期（不含照片與內容），讓收到邀請的人知道要加入什麼。代價是：知道行程 ID 的人（例如被移除的成員）看得到這些。行程 ID 是 122 位元隨機值，只出現在連結裡 |
| 「知道連結可看」 | 被移除的成員若記得閱讀網址，仍可唯讀瀏覽（遮蔽後的內容）；要完全擋掉請改回「私人」 |
| 照片網址 | `trip-photos` 是公開 bucket，檔名隨機無法列舉；拿到網址的人可以直接看照片 |
| 模板的日期 | 模板是一份真的行程，唯讀打開或打開分享頁時會看到佔位日期（例如 2027/1/11）；套用時會換成使用者選的日期 |
| 分享頁的字型 | 標題用 Google Fonts 的 LXGW WenKai TC（霞鶩文楷）。連不到 Google Fonts 的環境（例如中國大陸的網路）會改用裝置內建的楷體或黑體，版面不變、字型不同 |
| 分享頁的小錢包金額 | 只加總與行程主要幣別相同的卡片；已付款是整團金額。多幣別換算要看編輯器的旅費預算 |
| 分享頁的照片 | 只顯示 `https://` 的照片網址；讀不到時改顯示圖示色塊 |
| 模板照片在別人的主機上 | 模板的照片直接引用 Unsplash 的圖片網址。攝影師刪圖或 Unsplash 改網址規則時，那張照片會讀不到，分享頁改顯示圖示色塊（不會破圖），編輯器的卡片會顯示破圖。已經套用模板的使用者行程也是引用同一個網址。想完全自己掌握，就把圖下載後放在自己的網站（見「起步模板」） |
| 分享預覽卡片的圖 | 模板連結貼到聊天 App 時，預覽圖就是模板的封面（線上圖片）；預覽卡片上沒有地方標示攝影師 |
| 分享預覽快取 | 預覽頁快取 5 分鐘；各聊天 App 也會自己快取預覽，改名或改公開範圍後可能要過一陣子才更新 |

## 目前沒有做的（已預留，之後加不必大改）

| 項目 | 現況 | 預留 |
|---|---|---|
| 分享頁轉成圖檔下載 | 依決議用連結頁，不轉圖檔；要圖檔可用列印存 PDF 或截圖 | — |
| 照片的攝影師標示 | 分享頁與編輯器不顯示攝影師姓名（Unsplash 不強制，但建議）；來源清單在 `TEMPLATE_PHOTOS.md` | 卡片的 `extra` 可以多存一個欄位，分享頁頁尾列出即可 |
| 首頁模板卡片上的照片 | 首頁的模板卡片仍是色塊封面，沒有用模板的封面圖 | `trips.cover_url` 已有值，`template_trips()` 要多回傳一欄 |
| 編輯器裡的小錢包 | 小錢包只在分享頁（旅伴視角）；編輯器仍是「旅費預算」與「出發前重要手寫小紙條」兩塊 | 全部是現有欄位 |
| 地點搜尋（FR-08） | 卡片手動輸入名稱、地圖連結、營業時間 | `place_id`、`places`、`place_external_refs` |
| 版本紀錄與還原（FR-17） | 每次修改都寫進 `trip_revisions`，還沒有還原介面 | 資料已在累積 |
| 拖曳排序 | 用「往上／往下／移到其他天」按鈕 | `move_item` 已支援任意位置 |
| 外部連結轉址統計 `/go/` | 直接開連結，同時記一筆 `outbound_clicked` 事件 | `outbound_links` 表 |
| 分帳的進階項目 | v32 已有帳本、分攤、約定匯率、結算與代記。還沒有：品項分攤、按比例或份數、家庭合併結算、收據拍照、自動抓匯率、鎖帳、通知、金流 | `expenses`、`expense_shares`、全站用的 `fx_rates` |
| 後台（檢舉審核、功能開關、統計儀表板） | 用 SQL 操作 | `reports`、`report_actions`、`admin_users`、`audit_events` |

## 營運常用 SQL

```sql
-- 開啟探索區（公開行程 ≥20 份且涵蓋 ≥3 個目的地時）
update public.feature_flags set enabled = true, updated_at = now() where key = 'explore';

-- 條款改版：更新版本號後，使用者下次建立行程會重新看到同意畫面
update public.feature_flags set value = '"2027-01-01"', updated_at = now() where key = 'terms_version';

-- 待處理檢舉（含是否已自動暫停公開）
select r.created_at, r.category, r.note, t.title, t.visibility, t.held_at is not null as held, t.id as trip_id
from public.reports r join public.trips t on t.id = r.trip_id
where r.status in ('open', 'in_review') order by r.created_at;

-- 審核後：檢舉不成立 → 解除暫停
update public.trips set held_at = null where id = '<trip_id>';
update public.reports set status = 'rejected' where trip_id = '<trip_id>' and status in ('open', 'in_review');

-- 審核後：檢舉成立 → 改為私人（建立者與旅伴仍可編輯）
update public.trips set visibility = 'private', held_at = null where id = '<trip_id>';
update public.reports set status = 'removed' where trip_id = '<trip_id>' and status in ('open', 'in_review');

-- 起步模板：把在編輯器裡排好的行程登錄成模板（說明文字會顯示在卡片上；數字是排序）
select public.register_template('<trip_id>', '一句中文說明', 'One-line English blurb', 6);
-- 起步模板：下架／重新上架
update public.trip_templates set enabled = false where trip_id = '<trip_id>';
-- 起步模板：各模板被套用幾次
select t.title, count(c.id) as used from public.trip_templates m join public.trips t on t.id = m.trip_id
left join public.trips c on c.copied_from = t.id and c.deleted_at is null group by 1 order by 2 desc;

-- 資料層 KPI（只取同意統計的事件）
select date_trunc('week', created_at) as week, name, count(*)
from public.domain_events where stats_ok group by 1, 2 order by 1 desc, 3 desc;

-- 邀請從哪個 App 送出（WhatsApp、LINE、系統分享面板、複製、QR…）
select props ->> 'channel' as channel, props ->> 'kind' as kind, count(*)
from public.domain_events where name in ('share_opened', 'invite_copied') and stats_ok group by 1, 2 order by 3 desc;

-- 登入方式分布
select coalesce(raw_app_meta_data ->> 'provider', 'anonymous') as provider, count(*) from auth.users group by 1 order by 2 desc;

-- 目的地匹配率、團型分布
select round(100.0 * count(*) filter (where destination_place_id is not null) / nullif(count(*), 0), 1) as matched_pct
from public.trips where deleted_at is null and not is_test and origin <> 'platform';
select coalesce(party_size, '未填') as party, count(*) from public.trips where deleted_at is null and not is_test and origin <> 'platform' group by 1 order by 2 desc;
-- 統計行程數時一律加上 origin <> 'platform'，排除模板本身；要看「從模板開始的行程」用 copied_from 對模板。
```

### AI 排行程需求（預留功能）

```sql
-- 京都的熱門必去／必吃（只算有勾統計的人；少於 3 人提到的不列）
select * from public.ai_plan_top('visit', '京都');
select * from public.ai_plan_top('eat', '京都');
-- 用城市主檔查（比文字精準）：
select * from public.ai_plan_top('eat', null, (select id from public.places where slug = 'kyoto'));
-- 各目的地的需求數
select destination, count(*) from public.ai_plan_requests group by 1 order by 2 desc;
-- 關掉入口／之後改成真的產生行程
update public.feature_flags set enabled = false where key = 'ai_planner';
update public.feature_flags set value = value || '{"mode": "generate"}' where key = 'ai_planner';
-- v31：免費試用的次數（每個帳號可以免費產生幾份；改了馬上生效）
update public.feature_flags set value = value || '{"free_trials": 2}' where key = 'ai_planner';
-- v31：手動開通／取消開通個別帳號（對方要先用這個 Email 登入過網站）。第二個參數是到期時間，不給就是不限期
select public.ai_grant('someone@example.com');
select public.ai_grant('someone@example.com', now() + interval '30 days');
select public.ai_revoke('someone@example.com');
select u.email, e.valid_until from public.entitlements e join auth.users u on u.id = e.user_id where e.feature = 'ai_planner';
-- v31：試用漏斗（人數）：用掉免費試用 → 看到付費牆 → 目前登記「開放時通知我」
select (select count(distinct user_id) from public.ai_plan_requests where status = 'generated' and free_trial is not false) as used_trial,
       (select count(distinct user_id) from public.domain_events where name = 'ai_paywall_viewed') as saw_paywall,
       (select count(*) from public.notification_prefs where channels ? 'ai_paid') as want_notice;
-- v31：付費方案開放時要通知的名單（用 LINE 登入而且沒給 Email 的帳號，email 會是空的）
select u.email, n.channels -> 'ai_paid' ->> 'lang' as lang, n.channels -> 'ai_paid' ->> 'at' as asked_at
  from public.notification_prefs n join auth.users u on u.id = n.user_id where n.channels ? 'ai_paid' order by 3;
-- v32：分帳。試用趟數與收費線（改了馬上生效）
update public.feature_flags set value = value || '{"free_trips": 2}' where key = 'split';        -- 每位建立者幾趟完整試用
update public.feature_flags set value = value || '{"basic_free": false}' where key = 'split';    -- 試用用完後基本分帳也要付費
update public.feature_flags set enabled = false where key = 'split';                             -- 暫停開啟新的分帳（已開啟的照常使用）
-- v32：分帳的手動開通／取消（寫稽核紀錄）
select public.split_grant('someone@example.com');
select public.split_grant('someone@example.com', now() + interval '30 days');
select public.split_revoke('someone@example.com');
-- v32：分帳用了多少、哪個進階功能最常被擋（what：currency、custom、guest、csv、rate、save）
select tier, trial, count(*) from public.trip_split group by 1, 2;
select props ->> 'what' as what, count(*) from public.domain_events where name = 'split_paywall_viewed' group by 1 order by 2 desc;
select u.email, n.channels -> 'split_paid' ->> 'at' as asked_at
  from public.notification_prefs n join auth.users u on u.id = n.user_id where n.channels ? 'split_paid' order by 2;
-- AI 帶入的照片（參考網頁的主圖）。v33 起預設關閉：沒設或設成 false 都是關，設成 true 才開。只影響之後產生的行程，已經帶入的照片不會消失
update public.feature_flags set value = value || '{"photos": true}' where key = 'ai_planner';    -- 開（先經律師確認）
update public.feature_flags set value = value || '{"photos": false}' where key = 'ai_planner';   -- 關
-- v30：AI 產生的行程填了多少（各欄位的數量，不含內容）
select created_at::date as day, props ->> 'items' as items, props ->> 'sourced' as sourced, props ->> 'estimated' as ai_est,
       props ->> 'photos' as photos, props ->> 'todo' as todo, props ->> 'stamps' as stamps, props ->> 'notes' as notes
  from public.domain_events where name = 'ai_plan_generated' order by created_at desc limit 20;
```

**接上真的 AI 產生之前要做**：① 選 AI 供應商，隱私權政策與「資料處理地區及供應商」頁要寫明（使用者寫的必去、必吃、其他想法會送到供應商）；② 產生器放在伺服器端（Supabase Edge Function），API 金鑰不能進前端；③ 產生結果用既有的 `create_trip`、`add_item` 建成一般行程，再把 `ai_plan_requests.status` 改成 `generated`、填 `trip_id`；④ 景點與營業資訊要提示使用者自行確認。

## 新增圖示

```bash
npm pack @tabler/icons@3.19.0 && tar xzf tabler-icons-3.19.0.tgz
python3 web/tools/icons.py package/icons
```

在 HTML 寫 `<i class="ti ti-名稱"></i>`、在 JS 用 `ic('ti-名稱')`，再執行一次工具即可。

## 測試

`tests/` 是開發時用的測試，**不需要部署**。

| 檔案 | 內容 |
|---|---|
| `supabase_stub.sql` | 在一般 PostgreSQL 模擬 Supabase 的角色、`auth.users`、`auth.uid()` |
| `db_rpc_test.sql`、`db_editor_test.sql`、`db_templates_test.sql`、`db_share_test.sql`、`db_anon_test.sql` | 資料庫權限與流程測試（直接用 psql 跑，看輸出；標示「應拒絕」的地方出現 ERROR 才是對的） |
| `shim.py` | 模擬 Supabase API（RPC、資料表讀取、Storage、Email 驗證碼，測試碼固定 123456），讓真的 supabase-js 連到本機資料庫 |
| `fn-server.mjs` | 在本機跑真的 `functions/` 預覽卡片程式 |
| `vercel-test.js` | Vercel 部署檢查：`vercel.json` 安全標頭與 `_headers` 一致、`/t/`、`/i/` 轉址、`api/preview.js` 的預覽卡片與 sitemap 與 Cloudflare 版完全相同、sitemap 內容、網站圖示、驗證碼信件範本，23 項。要排在 `templates-test.js` 之後跑 |
| `editor-test.js` | 編輯器、分享、預覽卡片、檢舉、登入、資料遮蔽、匿名旅伴的我的資料，102 項 |
| `home-test.js` | 首頁與加入頁回歸：Email 驗證碼登入後接續建立、邀請分享、內建瀏覽器偵測、手機驗證碼（香港、台灣號碼），18 項 |
| `templates-test.js` | 起步模板（10 份）：首頁模板區（桌機、手機、英文）、看行程、登入後接續選日期、日期平移、待訂項目進小紙條、探索區排除、上下架、靜態主機上的 `/t/`、`/i/`，35 項。要排在前兩支之後跑，因為它會把模板寫進測試資料庫 |
| `share-test.js` | 分享連結頁：非成員與旅伴看到的內容（含遮蔽）、副標規則、小紙條、QR code、每天 5 項上限、手機與寬螢幕版面、列印、英文、私人行程、在編輯器設定、模板的「用這份開始」、檢舉入口、模板的封面、照片與小紙條、套用後帶過去、編輯器的小紙條區塊、照片失效時的替代顯示、靜態主機轉址與 CSP 雜湊，頁尾的隱私權政策與服務條款連結、上午下午晚上分段、5 套配色、橫式 4:3，102 項。要排在 `templates-test.js` 之後跑 |
| `db_ai_test.sql`、`ai-test.js`、`ai-plan-test.mjs` | AI 幫你排行程：資料庫 36 段（應拒絕 33 次）；端對端 71 項；產生端的單元與整合測試 127 項（v33：照片預設關閉、robots.txt、字數上限與事實優先；v35：預估車程寫在各站的卡片上） |
| `db_split_test.sql`、`split-test.js` | 帳本與分帳（v32）：資料庫 33 段（應拒絕 42 次）；端對端 70 項：開啟與試用、記一筆、卡片同步、約定匯率、自訂金額、結算與標記已轉、代記、各角色的權限、付費說明、非成員看不到、英文與手機寬度 |
| `legal-test.js` | 條款整合：四份條款頁是否齊全、每個條款連結是否有對應檔案、條款頁版本與資料庫 `terms_version` 是否一致、首頁／同意畫面／登入視窗／加入頁／分享頁的連結是否跟著語言走、同意畫面與加入頁沒有統計勾選框、設定可關閉統計、統計條文為 2026-11-16 定稿、手機國碼預設值、營運資訊三頁（中英文、待公布與填值後），40 項。少了任何一份條款頁，前兩項會是 FAIL |

```bash
# PostgreSQL 16 在 port 55432（超級使用者 postgres、socket 在 /tmp）；建 tse2e 資料庫並依序執行 supabase_stub.sql 與二十三份遷移（stub 比照 2026-05-30 後的新專案，不給預設權限）
pip install psycopg2-binary
python3 tests/shim.py web 8770 tse2e &
node tests/fn-server.mjs . 8771 http://127.0.0.1:8770 &
node tests/editor-test.js ./shots && node tests/home-test.js ./shots && node tests/templates-test.js ./shots && node tests/share-test.js ./shots && node tests/vercel-test.js && node tests/legal-test.js ./shots && node tests/split-test.js ./shots && node tests/ai-test.js ./shots && node tests/ai-plan-test.mjs
```

## 設計原則

1. **統一身分**：匿名受邀者也是正式帳號，權限一律看 `auth.uid()`；登入規則是 `feature_flags` 的設定值。
2. **寫入只走 RPC**：資料表的 INSERT／UPDATE／DELETE 權限全部收回。
3. **讀取分兩層**：成員可直接讀資料表；非成員一律走 `get_trip`／`public_trips`／`share_preview`，由資料庫遮蔽訂位代碼、付款、實際花費、提醒日、備忘、成員名單。分享連結頁也只用 `get_trip`，所以成員與非成員看到的差異不靠前端判斷。
4. **事件不含個資**：`domain_events` 只存結構化屬性（檢舉只記類別、分享只記管道）；統計只取 `stats_ok = true`。
5. **金額與時間**：整數最小單位＋幣別；預估與實際分欄；行程帶時區。
6. **地點主檔自建**：Google place_id 只當外部對照。
7. **不靜默覆蓋**：每個欄位有版本號；兩人同時改同一欄位時，後存的人看到衝突並自己決定。
8. **不綁單一平台**：登入、分享、預覽卡片都不限 Google 或 LINE；台灣與香港常用的 App 都能用。
9. **權限一律明寫**：不依賴 Supabase 的預設授權。日後新增表格，要在同一份遷移檔裡寫 `enable row level security`、讀取政策、`grant select … to anon, authenticated`；新增函式要先 `revoke execute … from public, anon, authenticated` 再只開給需要的角色。
