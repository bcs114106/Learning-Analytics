# 01｜課程參與與進度分析

## 一、程式用途

`01_course_participation.py` 用於分析指定課程的學生參與及參考進度。

程式直接連線 Supabase PostgreSQL 資料庫，執行唯讀 SQL，
將結果整理為 Pandas DataFrame，提供學生端、教師端及 AI Agent 使用。

目前版本不包含網頁介面，也不會修改資料庫或自動匯出學生明細。

## 二、檔案位置

建議目錄：

```text
data_analysis/
├── .env
├── requirements.txt
└── analysis/
    ├── 01_course_participation.py
    └── 01_course_participation.md
```

程式預設從所在資料夾的上一層讀取 `.env`。

## 三、使用資料表

| 資料表 | 用途 |
|---|---|
| unit | 課程基本資料，供課程辨識參考 |
| course | 取得修課名單 |
| chapter | 選取課程章節 |
| chapter_problems | 取得章節題目配置 |
| result | 取得學生提交及評測結果 |
| problem | 補充題目名稱 |

實際查詢以課程 ID 篩選 `course`、`chapter`；
目前程式未直接查詢 `unit` 的課程名稱。

主要採用的關聯：

```text
course.st_id → result.st_id
chapter.unit_id → 指定課程 ID
chapter_problems.chap_id → chapter.id
result.pid → chapter_problems.id
chapter_problems.reference_id → problem.id
```

`result.pid` 與題目配置的關係為目前採用的候選對應，
仍需配合原平台定義確認。

## 四、分析範圍

目前預設條件：

| 項目 | 設定 |
|---|---|
| 課程 | 115 學年度物件導向程式設計 |
| unit_id | 64 |
| 學生 | course 中該課程的不重複學生 |
| 章節 | chapter.valid = 1 |
| 題目配置 | chapter_problems.valid = 1 |
| 暫排除章節 | 740，test_struc |
| 時間範圍 | 目前資料庫內所有符合條件的紀錄，未另設日期篩選 |

其他處理：

- 尚未依 `course.chk` 篩選，正式意義待確認。
- 保留章節 739。
- 保留隱藏題目配置的歷史提交。
- 不在本課修課名單內的使用者，不納入本程式的學生統計。
- 章節 740 是暫時依用途判斷排除，仍需教師確認。
- 修改課程或分析條件後，需重新驗證資料適用性。

## 五、執行環境與方式

需要的 Python 套件：

```text
pandas
sqlalchemy
psycopg2-binary
python-dotenv
```

在專案根目錄的 `.env` 設定：

```env
DATABASE_URL=填入有權限使用的資料庫連線字串
```

真正的 `.env` 不上傳 GitHub。

程式使用 SQLAlchemy，並明確指定 `psycopg2` 驅動。
建立連線後，以同一個唯讀交易快照執行四份查詢。

執行方式：

```bat
conda activate oop-learning
cd C:\Users\User\oop-learning
python analysis\01_course_participation.py
```

## 六、主要函式與輸入參數

主要入口：

```python
results = analyze_course_participation(
    unit_id=64,
    excluded_chapter_id=740
)
```

| 參數 | 預設值 | 說明 |
|---|---:|---|
| unit_id | 64 | 要分析的課程 ID |
| excluded_chapter_id | 740 | 暫排除的章節 ID；None 表示不排除 |

這個呼叫範例是在函式已載入的情況下使用。
程式檔名以數字開頭，網頁組員整合時可改名為
`course_participation.py`，方便使用一般 Python import。

目前尚未提供日期區間或單一學生的查詢參數。

## 七、回傳結果

函式回傳一個字典，包含四份 DataFrame 及分析條件。

| 名稱 | 內容 | 建議用途 |
|---|---|---|
| results["summary"] | 一列課程摘要 | 儀表板指標卡 |
| results["problems"] | 每個題目配置一列 | 題目進度表 |
| results["chapters"] | 每個章節一列 | 章節比較圖 |
| results["students"] | 每位修課學生一列 | 教師學生列表、個人進度 |
| results["metadata"] | 課程、排除條件及指標定義 | 畫面說明、AI 回答依據 |

### 7.1 課程摘要 summary

| 欄位 | 說明 |
|---|---|
| unit_id | 課程 ID |
| chapter_count | 納入章節數 |
| assignment_count | 納入題目配置數 |
| enrolled_students | 修課名單人數 |
| participating_students | 範圍內至少提交一次的學生數 |
| no_submission_students | 範圍內未提交的修課學生數 |
| participation_rate_pct | 參與率，已乘以 100 |
| submission_count | 修課學生提交總次數 |
| students_with_confirmed_pass | 至少一題確認通過的學生數 |
| attempted_pairs | 已嘗試人題組合數 |
| confirmed_passed_pairs | 確認通過人題組合數 |
| functional_passed_pairs | 功能通過人題組合數 |
| first_submission_time | 範圍內最早的非空提交時間 |
| last_submission_time | 範圍內最晚的非空提交時間 |

### 7.2 題目明細 problems

| 欄位 | 說明 |
|---|---|
| assignment_id | 題目配置 ID |
| original_problem_id | 原始題目 ID |
| chapter_id | 章節 ID |
| chapter_name | 章節名稱 |
| problem_title | 題目名稱 |
| reference_student_count | 參考修課人數 |
| attempted_pairs | 該配置已嘗試人數 |
| confirmed_passed_pairs | 該配置確認通過人數 |
| functional_passed_pairs | 該配置功能通過人數 |
| review_pairs | 尚無確認通過且有待確認狀態的人數 |
| no_observed_pass_pairs | 只有已識別未通過結果的人數 |
| confirmed_pass_rate_among_attempted_pct | 確認通過人數 ÷ 已嘗試人數 × 100 |
| reference_progress_pct | 確認通過人數 ÷ 參考修課人數 × 100 |

### 7.3 章節明細 chapters

| 欄位 | 說明 |
|---|---|
| chapter_id | 章節 ID |
| chapter_name | 章節名稱 |
| assignment_count | 章節題目配置數 |
| participating_students | 曾提交此章節的修課學生數 |
| attempted_pairs | 章節已嘗試人題組合數 |
| confirmed_passed_pairs | 確認通過組合數 |
| review_pairs | 尚無確認通過且有待確認狀態的組合數 |
| no_observed_pass_pairs | 只有已識別未通過結果的組合數 |
| confirmed_pass_rate_among_attempted_pct | 確認通過組合數 ÷ 已嘗試組合數 × 100 |

### 7.4 學生明細 students

| 欄位 | 說明 |
|---|---|
| st_id | 學生識別碼 |
| reference_assignment_count | 參考題目配置數 |
| submission_count | 個人提交次數 |
| attempted_assignments | 已嘗試配置數 |
| not_attempted_in_reference_scope | 參考範圍內未嘗試配置數 |
| confirmed_passed_assignments | 確認通過配置數 |
| functional_passed_assignments | 功能通過配置數 |
| attempted_without_confirmed_pass | 已嘗試但尚無確認通過的配置數 |
| reference_progress_pct | 確認通過配置數 ÷ 參考配置數 × 100 |

## 八、指標與評測判定

「人題組合」指同一學生與同一題目配置的組合，
多次提交不會重複增加人題組合數。

### 確認通過

暫定為：

```text
status 精確等於 All_Pass
```

只要同一人題曾出現一次，即列為確認通過；
不是取最後一次提交的結果。

### 功能通過

包含：

```text
All_Pass
```

或複合狀態中的：

```text
Functional:All_Pass
```

功能通過已包含確認通過，兩者不能相加。

功能通過不代表結構評測通過，
也不直接使用 `score = 100` 判定整體完成。

### 待確認

在人題尚無確認通過的情況下，
若存在複合狀態、Waiting、未知或缺失狀態，
列為待確認。

### 參考進度

```text
確認通過配置數 ÷ 參考配置數 × 100
```

目前尚未確認每位學生的正式必做清單，
因此不得將此指標標示為正式課程完成率。

## 九、執行結果與驗算

此程式已在使用者本機連線 Supabase 執行，
輸出與前面保存的 SQL 查詢結果一致，
程式內加總檢查通過。

相同資料與預設條件下，已核對結果：

| 指標 | 結果 |
|---|---:|
| 納入章節 | 18 |
| 納入配置 | 166 |
| 修課名單人數 | 55 |
| 曾提交學生 | 46 |
| 未提交學生 | 9 |
| 參與率 | 83.64% |
| 提交次數 | 10,087 |
| 至少一題確認通過的學生 | 45 |
| 已嘗試人題組合 | 4,637 |
| 確認通過組合 | 4,143 |
| 功能通過組合 | 4,247 |

資料列數：

```text
summary：1 列
problems：166 列
chapters：18 列
students：55 列
```

程式會檢查學生數、提交數、人題組合及分類加總是否一致。
以上數字是既有資料版本的驗算基準，資料更新後可能改變。

## 十、網頁串接注意事項

- 指標卡使用 summary。
- 題目與章節圖表使用 problems、chapters。
- 學生列表與個人頁使用 students。
- 回傳百分比已乘以 100，畫面不需再乘一次。
- NULL／NaN 的比例顯示為「無資料」，不要直接填成 0%。
- 各章節參與人數不可直接相加作為全班人數。
- 第七章確認通過為 0，不代表所有學生都沒有功能通過。
- 網頁後端仍須檢查權限：教師僅查授權課程，學生僅查本人。
- 目前函式會回傳全課程學生明細，不可直接提供給所有登入學生。
- 部署時需配合執行環境調整憑證讀取方式。

## 十一、尚待確認事項

1. course.chk 的正式定義。
2. 每位學生實際應完成的題目清單。
3. 章節 739 是否屬於必做範圍。
4. 章節 740 是否確定為測試用途。
5. 結構錯誤、功能通過時，平台如何認定完成。
6. 原始時間欄位的時區與期限優先規則。
7. 目前使用的題目配置關聯是否符合原平台定義。

目前交付定位：
「課程參與分析＋參考範圍進度」，非正式學期成績或完成率。
