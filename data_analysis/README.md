一、移除的欄位
共移除 16 個原始欄位。
- chapter：移除 password。
- judge_jobs：移除 error、dest。
- problem：移除 password、attachment、saveTarget、fill_code。
- result：移除 ip、a0、a1、a2。
- unit：移除 tch_id、unit_order。
- user_actions：移除 context、ip_address、updated_at。
移除原因包含敏感資訊、全空值、固定值、重複資訊及目前分析不需要的欄位。原始 context 是擷取必要資訊後才移除。
二、移除的資料列
共移除 62 筆重複關聯資料。
- chapter_class_map：移除 53 筆重複班級與章節關聯。
- course：移除 9 筆重複學生與課程關聯。
- 其餘 10 張資料表皆未刪除資料列。
三、修改的資料格式
- 依 CP950、UTF-8 編碼正確讀取原始資料。
- judge_jobs：將 4 個日期時間欄位轉換為 datetime。
- report_export_setting：將 created_at 轉換為 datetime。
- result：將 upload_time、judge_time 轉換為 datetime。
- result：將 727 筆無效提交日期轉換為缺失值（匯入資料庫為 NULL）。
- user_actions：將 created_at 轉換為 datetime。
四、新增的欄位
在 user_actions 新增 4 個欄位。
- result_id：從 JSON 擷取評測紀錄 ID。
- duration_ms：從 JSON 擷取程式編輯時間。
- unit_id：透過章節 ID 對應所屬課程。
- result_link_status：標記評測結果關聯是否一致。
五、其他資料處理
- 成功解析 448,597 筆 JSON 操作紀錄。
- 檢查資料表之間的 ID 關聯。
- 保留無法對應其他資料表的歷史紀錄。
- 保留缺失值，不任意填補。
- 保留無效及隱藏課程，後續分析時再篩選。
- 識別 12 門正式 OOP 課程。
- 保留特殊整數時間值，待確認其定義後再處理。
