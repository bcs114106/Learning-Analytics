# 學習分析後端

在專案根目錄的 .env 設定 DATABASE_URL。請勿提交 .env 或 .private。

- 用 python -m backend.prepare_project --refresh 從 Supabase 唯讀重建快取和公開資料。
- 用 python -m uvicorn backend.main:app 啟動後端。另開終端機進入 frontend，執行 npm run dev，開啟終端機顯示的本機網址即可查看完整資料，無需手動登入。
- FastAPI 不需登入。能連到後端或本機開發站的人都能讀取學生資料和分析明細，建議僅在本機啟動。
- Pages 直接載入真實課程分析，可免登入查看班級與個人結果。自架前端搭配同源 API 時可設定 VITE_STATIC_DATA=false。
- 用 python -m unittest backend.tests.test_p0 驗證 API 與資料。課程 64 的基準取自 01 文件，資料更新後應與分析組重新核對。
- python backend/jobs/verify_public.py 會檢查公開目錄的檔案清單及敏感欄位。禁止將完整快取或舊版備份放進 public。

分析以 chapter_problems.id 對應 result.pid。原始題目 ID 僅用於查詢名稱與內文。有效章節與有效配置保留隱藏紀錄，排除章節 740。passed 只計精確 All_Pass，functional_passed 包含確認通過及功能通過的複合狀態。完成率欄位代表參考進度。

## GitHub Pages 公開版

首頁預選課程 64，訪客可直接切換課程、師生視角、評分、分群、推薦及個人提交歷程。資料來自最近一次匯出的分析快取，不會即時查詢 Supabase。外部 AI 服務未設定或無回應時，助理會顯示規則建議。

公開資料位於 frontend/public/data，包含 all.json、course/ 和 profiles/。各課程的個人資料以原始 student_id 為索引，保留提交時間。

部署至公開網站後，任何人都能下載原始學生 ID、個人表現、提交歷程和診斷。部署前請確認資料公開範圍。部署新版不會移除 Git 歷史中的舊檔。

在 frontend 執行 npm run build 和 npm run preview 可預覽正式版。推送到 main 後，Pages 工作流程會先檢查公開檔案、識別欄位與統計一致性，再建置部署。

## 01～07 分析結果

python -m backend.prepare_project --refresh 會直接執行 data_analysis/analysis 的七個分析入口，保留原程式內建驗證並將各表壓縮到 .private/reference。首次建置需要 pandas 及 PostgreSQL 驅動。平常直接讀取快取即可，更新資料或分析規則後須重新整理。

教師可透過 GET /api/analytics/results/64/3/metadata 取得課程 64 第 03 項分析的條件及可用表名。將 metadata 換成 first_failure_details 等表名即可取得明細，支援 offset 和 limit，每次最多回傳 1000 列。公開網站只匯出彙總統計。

- 02 預設至少 10 人，排除首筆待確認或時間缺失的配置，依首次確認通過率、重試中位數及配置 ID 排序。
- 03 修正率以首次明確失敗組合為分母，包含未重試者。相同錯誤連續至少兩次才列入重複錯誤。
- 04 活躍日期依提交計算，操作與編輯紀錄另列。
- 05 沿用 Asia/Taipei 的參考區間假設，正式時區與期限仍待確認。
- 06 未觀察到查看包含沒有操作紀錄的區間，不能解讀為沒有查看。
- 07 每位學生沿用課程首末提交週補零。前後期比較依原始模組固定日期，介面僅對課程 64 顯示。跨課程總覽依日曆週彙總，未做學期對齊。

## FastAPI 分層架構

請從專案根目錄執行指令。啟動與完整重建仍使用 `backend.main:app` 和 `backend.prepare_project`。單獨執行離線工作時，請使用以下新入口。

| 工作 | 指令 |
| --- | --- |
| 重建 01～07 參考表 | `python -m backend.jobs.reference` |
| 重建課程分析快取 | `python -m backend.jobs.analytics` |
| 重建行為快取 | `python -m backend.jobs.behavior` |
| 重建進階分析快取 | `python -m backend.jobs.advanced` |

進階分析使用前兩種快取。資料更新時請優先執行 `python -m backend.prepare_project --refresh`，一次重建所有相依資料並匯出公開版。資料庫連線可透過`GET /api/health` 檢查。

| 位置 | 責任 |
| --- | --- |
| main.py | 建立應用程式，註冊路由與錯誤回應 |
| core/ | 環境設定、資料庫引擎與共用例外 |
| routers/ | 解析 HTTP 參數、呼叫服務、指定回傳模型 |
| schemas/ | 定義 Pydantic 回傳格式。各分析表保留原始模組的延伸欄位 |
| dependencies.py | 組裝服務和資料來源，供 FastAPI Depends 及離線匯出共用 |
| services/ | 處理課程與學生範圍、分析選取、分頁和儀表板統計 |
| repositories/ | 執行 SQL、讀寫 JSON 快取與讀取壓縮分析表 |
| analysis/ | 計算指標及整理 01～07 結果 |
| jobs/ | 執行分析、建置快取、匯出與檢查公開資料 |
| tests/ | P0～P2 自動化測試 |

新增 API 時先定義 schemas 與 services，需要 SQL 或檔案時將讀取邏輯放在 repositories。路由從 dependencies 取得服務。離線工作直接使用相同服務，無需啟動 FastAPI。僅使用快取的查詢不會建立資料庫連線。

### 測試

```powershell
python -m unittest discover -s backend/tests -p "test_*.py" -v
```

P0 驗證資料範圍及免登入存取，P1 對照 01～07 分析結果，P2 檢查 OpenAPI、回傳模型、依賴替換、錯誤狀態與分頁。P1 和 P2 的完整資料比對需要本機私有快取，未建立參考表時會標示跳過。
