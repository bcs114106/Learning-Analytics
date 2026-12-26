# 學習分析後端架構

後端分為 FastAPI 查詢服務與離線分析流程。兩者共用服務層與資料存取層，讓 API 和前端靜態資料使用相同的查詢邏輯。

## 模組分工

| 路徑 | 職責 |
| --- | --- |
| `main.py` | 建立 FastAPI 應用程式、註冊路由，統一處理例外回應。 |
| `routers/` | 解析 HTTP 請求參數、呼叫服務並指定回應模型。 |
| `schemas/` | 使用 Pydantic 定義課程、學習分析與行為分析的回應格式。 |
| `dependencies.py` | 組裝服務與資料來源，供 FastAPI 依賴注入和離線匯出共用。 |
| `services/` | 處理課程與學生範圍、分析結果查詢、分頁及儀表板統計。 |
| `repositories/` | 執行 SQL 查詢、讀寫 JSON 快取及讀取壓縮分析表。 |
| `core/` | 管理環境設定、資料庫引擎與共用例外。 |
| `prepare_project.py` | 協調參考表建置、快取更新與靜態資料匯出。 |
| `jobs/` | 執行離線分析工作，建置快取、匯出並驗證靜態資料。 |
| `analysis/` | 計算課程、學習行為及進階分析指標。 |
| `tests/` | 驗證 API 契約、資料範圍及分析結果的一致性。 |

## 資料流

### API 查詢

路由透過 `dependencies.py` 取得服務，服務再依查詢類型存取資料。

- `CourseService` 透過 `CourseRepository` 查詢 PostgreSQL 中的課程與學生資料。
- `AnalyticsService` 透過 `CacheRepository` 和 `ReferenceRepository` 讀取分析快取與參考表，無需連線至資料庫。

### 離線分析與匯出

`prepare_project.py` 依相依順序協調各項工作，已有可用快取時可直接沿用。

1. `jobs/reference.py` 執行 01～07 分析模組，產生參考表。
2. `jobs/analytics.py` 和 `jobs/behavior.py` 分別建置課程與行為分析快取。
3. `jobs/advanced.py` 使用前兩種快取產生進階分析結果。
4. `jobs/export.py` 直接呼叫服務層，將結果匯出至 `frontend/public/data/`，再由 `jobs/verify_public.py` 驗證。
