# v36 照片私有化分階段遷移與復原

## 安全邊界
現有 trip-photos 仍為公開 bucket，既有 URL 可讀。不得在未完成相容性驗收前關閉它。
新私有 bucket 先作為遷移準備，不切換現有上傳流程。不得把短效 signed URL 永久寫入行程資料。
正式遷移須由管理員於隔離測試環境演練，禁止在此 PR 自動執行正式資料搬移。

## 遷移步驟
1. 備份 PostgreSQL 與 Storage 物件；建立物件清單、大小及雜湊，保存舊 URL 對照。
2. 建立 trip-photos-private，先複製而非移動舊物件。驗證雜湊及檔案數。
3. 將資料欄位改為穩定物件識別碼；舊 URL 仍保留作回復用途。禁止永久保存 signed URL。
4. 實作基於行程成員或公開分享授權的讀取，短效 URL 僅存在記憶體；驗證模板及複製行程的跨行程照片歸屬。
5. 驗證私人、公開、連結、撤銷旅伴、已刪除行程、列印與分享預覽；確認不洩漏私人圖片。
6. 經管理員核准才切換上傳及讀取、停用舊公開存取，並清理快取。已被第三方下載的副本無法收回。

## 回復
切換前保留舊 bucket 與資料庫對照；失敗時停止新寫入，核對切換後新增照片，恢復舊讀取方式前先經隱私審查，避免重新公開私人照片。
不得直接刪除舊物件。完整私有化與前端 signed URL 整合尚未完成。

## 離線資料復原
待同步操作存於 ts-editor-outbox IndexedDB，依帳號與行程區隔。重開相同行程且仍有權限時恢復；清除瀏覽器資料會遺失未同步操作。
目前只有 add_memo、duplicate_item、toggle_stamp、add_day 具交易收據保障。其他操作、跨分頁競爭、失敗操作的匯出／修復介面仍需補齊。不得把本機佇列當成伺服器備份。

## 本機搬移工具（Phase 3）
先執行 `node scripts/plan-private-photo-migration.mjs inventory.json > plan.json`，再執行 `node scripts/stage-private-photo-migration.mjs plan.json exported-photos staging-directory`。工具驗證 SHA-256，拒絕覆蓋不同內容，不刪除來源，不連線 Supabase。管理員仍須在測試環境完成上傳、資料庫條件更新、分享相容性驗證與回復演練。

## 離線復原更新
26 種操作已有交易收據。Web Locks 可用時跨分頁序列化；不可用時採本頁序列化及 IndexedDB 原子更新，跨分頁送出順序仍未保證。TS_OUTBOX.exportPending() 可匯出、retry() 可重試、discard(id) 可明確捨棄指定待同步操作；目前為工程接口，尚無使用者復原 UI。匯出檔可能包含私人資料，勿公開。
