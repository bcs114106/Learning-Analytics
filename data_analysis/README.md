# Data Analysis 資料分析模組

本模組負責 OOP 學習行為資料前處理、資料探勘、
學習行為分析與演算法實作。

## 一、移除的欄位

共移除 16 個原始欄位。

| 資料表 | 移除欄位 |
| --- | --- |
| chapter | password |
| judge_jobs | error、dest |
| problem | password、attachment、saveTarget、fill_code |
| result | ip、a0、a1、a2 |
| unit | tch_id、unit_order |
| user_actions | context、ip_address、updated_at |

移除原因包含敏感資訊、全空值、固定值、
重複資訊及目前分析不需要的欄位。

## 二、移除的資料列

共移除 62 筆重複關聯資料。

- chapter_class_map：移除 53 筆重複關聯。
- course：移除 9 筆重複修課關聯。
- 其餘 10 張資料表皆未刪除資料列。

## 三、修改的資料格式

- 依 CP950、UTF-8 編碼正確讀取原始資料。
- judge_jobs：轉換 4 個日期時間欄位。
- report_export_setting：轉換 created_at。
- result：轉換 upload_time、judge_time。
- result：將 727 筆無效提交日期轉為缺失值。
- user_actions：轉換 created_at。

## 四、新增的欄位

在 user_actions 新增 4 個欄位。

| 欄位名稱 | 用途 |
| --- | --- |
| result_id | 從 JSON 擷取評測紀錄 ID |
| duration_ms | 從 JSON 擷取程式編輯時間 |
| unit_id | 透過章節 ID 對應所屬課程 |
| result_link_status | 標記評測資料關聯狀態 |

## 五、其他資料處理

- 成功解析 448,597 筆 JSON 操作紀錄。
- 檢查資料表之間的 ID 關聯。
- 保留無法對應其他資料表的歷史紀錄。
- 保留缺失值，不任意填補。
- 保留無效及隱藏課程，供後續分析篩選。
- 識別 12 門正式 OOP 課程。
- 保留特殊整數時間值，待確認定義後處理。

## 六、資料清理成果

| 項目 | 清理前 | 清理後 |
| --- | ---: | ---: |
| 資料表數量 | 12 | 12 |
| 資料總筆數 | 965,042 | 964,980 |
| 欄位總數 | 114 | 102 |

## 七、後續分析方向

- 學生學習行為分析
- 學生學習表現分析
- 錯誤類型分析
- 題目難度分析
- K-means 分群
- Decision Tree 預測
- IQR 異常偵測
- AI Agent 整合

## 八、開發工具

- Python
- Pandas
- SQLAlchemy
- Supabase

## 九、實作進度

- [x] 原始資料檢查
- [x] 資料清理與前處理
- [x] 資料庫匯入
- [x] 資料集說明文件
- [ ] 資料整合
- [ ] 探索性資料分析（EDA）
- [ ] 特徵工程
- [ ] 分群演算法與評估
- [ ] 資料視覺化
- [ ] AI Agent 整合
