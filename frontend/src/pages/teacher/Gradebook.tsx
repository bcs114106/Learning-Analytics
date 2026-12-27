import { courseName } from '@/components/common/courseName'
import { RateFill } from '@/components/charts/AnalyticsCharts'
import { usePageState } from '@/context/usePageState'
import {
  fieldStyle,
  metricCardStyle,
  metricValueStyle,
  metricDetailStyle,
  emptyMessageStyle,
  stickyTableStyle,
  analysisPanelStyle,
  panelTitleStyle,
  panelHeadingStyle,
  panelDescriptionStyle,
  outlineButtonStyle,
  errorMessageStyle,
  metricGridStyle,
  choicePanelStyle,
  tinyTrackBase,
  tableFooterStyle,
  analysisNoteStyle,
} from '@/components/common/styles'
import { useEffect, useMemo, useState } from 'react'
import { getGradebook } from '@/api/teacherApi'
import type { StudentRow, GradebookData as Payload } from '@/types/analytics'

const gradeLabelStyle =
  'flex items-center gap-[5px] text-[12px] grow basis-[160px] min-w-0 max-w-[255px] ' +
  'small:grow small:basis-full small:max-w-none'
const gradeInputStyle = 'desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] desktop:text-[12px]'
const gradeSelectStyle = fieldStyle + ' flex-1 min-w-0'
const flagBase = 'rounded-sm py-[3px] px-[5px] text-[10px] whitespace-nowrap '
const gradeFlagStyle = flagBase + 'bg-[#f9e9de] text-[#8b613c] teacher:bg-[#4c392e] teacher:text-[#f3d4aa]'
const neutralFlagStyle = flagBase + 'bg-[#edf2ee] text-[#597963] teacher:bg-[#2c3a33] teacher:text-[#bde0c4]'

type Row = StudentRow & { reference: number | null; flags: string[] }
const format = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('zh-TW', { maximumFractionDigits: 1 })
const percent = (v: number | null | undefined) => (v == null ? '—' : format(v) + '%')
function referenceScore(row: StudentRow, completionWeight: number) {
  if (!(row.required > 0) || row.attempted == null || row.passed == null) return null
  const completion = Math.min(100, Math.max(0, (100 * row.passed) / row.required))
  const attempt = Math.min(100, Math.max(0, (100 * row.attempted) / row.required))
  return Math.round(((completion * completionWeight + attempt * (100 - completionWeight)) / 100) * 10) / 10
}
const csvCell = (value: unknown) => {
  const s = String(value ?? '')
  return '"' + (/^[=+@\-\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'
}
function savedSettings(courseId: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem('learning-grade-config:' + courseId) ?? 'null')
    return {
      weight: typeof saved?.weight === 'number' ? Math.max(0, Math.min(100, saved.weight)) : 80,
      threshold: typeof saved?.threshold === 'number' ? Math.max(0, Math.min(100, saved.threshold)) : 60,
    }
  } catch {
    return { weight: 80, threshold: 60 }
  }
}
type Order = 'low' | 'high' | 'completion' | 'errors' | 'overdue' | 'active' | 'id'
export function Gradebook({
  courseId,
  selectedStudent,
  onInspect,
}: {
  courseId: string
  selectedStudent: string
  onInspect: (id: string) => void
}) {
  const [data, setData] = useState<Payload | null>(null),
    [error, setError] = useState('')
  const [weight, setWeight] = useState(() => savedSettings(courseId).weight),
    [threshold, setThreshold] = useState(() => savedSettings(courseId).threshold),
    [search, setSearch] = usePageState('search', ''),
    [order, setOrder] = usePageState<Order>('gradeSort', 'high'),
    [filter, setFilter] = usePageState('filter', 'all'),
    [limit, setLimit] = usePageState('limit', 50)
  useEffect(() => {
    if (courseId)
      try {
        sessionStorage.setItem('learning-grade-config:' + courseId, JSON.stringify({ weight, threshold }))
      } catch {
        /* storage unavailable */
      }
  }, [courseId, weight, threshold])
  useEffect(() => {
    if (!courseId) return
    const ctrl = new AbortController()

    getGradebook(courseId, ctrl.signal)
      .then((payload: Payload) => {
        if (!ctrl.signal.aborted) setData(payload)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError('班級成績資料讀取失敗，請確認已匯出該門課程的分析資料。')
      })
    return () => ctrl.abort()
  }, [courseId])
  const all = useMemo(() => {
    const lookup = new Map((data?.diagnoses ?? []).map((r) => [r.unit_id + ':' + r.student_id, r.flags]))
    return (data?.features ?? [])
      .filter((r) => String(r.unit_id) === courseId)
      .map((r) => ({
        ...r,
        reference: referenceScore(r, weight),
        flags: lookup.get(r.unit_id + ':' + r.student_id) ?? [],
      }))
  }, [data, courseId, weight])
  const valid = all.filter((r) => r.reference != null)
  const low = valid.filter((r) => r.reference! < threshold).length
  const avg = valid.length ? valid.reduce((sum, r) => sum + r.reference!, 0) / valid.length : null
  const sortMetric = (r: Row) =>
    order === 'low' || order === 'high'
      ? r.reference
      : order === 'completion'
        ? r.completion_rate
        : order === 'errors'
          ? r.error_rate
          : order === 'overdue'
            ? r.overdue
            : order === 'active'
              ? r.active_days
              : r.student_id
  const desc = order === 'high' || order === 'errors' || order === 'overdue'
  const rows = all
    .filter(
      (r) =>
        (!search.trim() || String(r.student_id).includes(search.trim())) &&
        (filter === 'all' ||
          (filter === 'low' && r.reference != null && r.reference < threshold) ||
          (filter === 'attention' && r.flags.length > 0) ||
          (filter === 'none' && !r.attempted)),
    )
    .sort((a, b) => {
      const av = sortMetric(a),
        bv = sortMetric(b)
      if (av == null && bv == null) return a.student_id - b.student_id
      if (av == null) return 1
      if (bv == null) return -1
      return (desc ? bv - av : av - bv) || a.student_id - b.student_id
    })
  function download() {
    const headers = [
      '課程',
      '學生 ID',
      '納入題目',
      '已作答',
      '已通過',
      '完成率(%)',
      '作答率(%)',
      '明確評測錯誤率(%)',
      '活躍天數',
      '逾期未提交',
      '反覆失敗未通過題數',
      '評分參考(100分)',
      '完成率權重(%)',
      '作答率權重(%)',
      '關注提醒',
    ]
    const body = rows.map((r) => [
      courseName(r.course_name),
      r.student_id,
      r.required,
      r.attempted,
      r.passed,
      r.completion_rate,
      r.attempt_rate,
      r.error_rate,
      r.active_days,
      r.overdue,
      r.repeat_problems,
      r.reference,
      weight,
      100 - weight,
      r.flags.join('、'),
    ])
    const csv = '\uFEFF' + [headers, ...body].map((r) => r.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'course-' + courseId + '-grading-reference.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  if (!courseId)
    return (
      <section className={choicePanelStyle}>
        <h2>請先選擇一門課程</h2>
        <p className={emptyMessageStyle}>
          選擇上方課程後，即可比較該班所有學生並匯出評分參考。不同課程的題目及評分範圍可能不同。
        </p>
      </section>
    )
  if (error) return <div className={errorMessageStyle}>{error}</div>
  if (!data)
    return (
      <section className={choicePanelStyle}>
        <h2>正在讀取全班學習表現…</h2>
      </section>
    )
  return (
    <div>
      <div className={metricGridStyle}>
        {[
          ['全班修課人數', format(all.length), '同一課程學生 ID'],
          ['平均評分參考', format(avg), '僅納入有有效題目者'],
          ['低於參考門檻', format(low), '參考分數低於 ' + threshold + ' 分'],
          ['有關注提醒', format(all.filter((r) => r.flags.length).length), '既有學習弱點診斷規則'],
        ].map(([label, value, detail], i) => (
          <article key={label} className={metricCardStyle(['lavender', 'rose', 'sand', 'lavender'][i])}>
            <span className="teacher:text-[#cfc2df] teacher:text-[13px]">{label}</span>
            <strong className={metricValueStyle}>{value}</strong>
            <small className={metricDetailStyle}>{detail}</small>
          </article>
        ))}
      </div>
      <section className={`print:hidden! ${analysisPanelStyle}`}>
        <div className="flex flex-wrap items-center gap-[15px] small:gap-2.5">
          <div className="grow basis-[260px]">
            <h2 className="text-[15px]">評分參考設定</h2>
            <p className="text-[12px] my-[5px] mx-0 text-[#776689] teacher:text-night-muted">
              完成率 × {weight}% ＋ 作答率 × {100 - weight}% ＝ 百分制參考分數
            </p>
          </div>
          <div className="grow basis-[210px] grid grid-cols-[1fr_auto] gap-[4px_8px] items-center small:basis-full">
            <label className="text-[12px]" htmlFor="completion-weight">
              完成率權重 <b className="text-[#8967b6] teacher:text-[#e5ceff]">{weight}%</b>
            </label>
            <input
              className="col-span-full w-full p-0 min-h-5 accent-[#a486c9] desktop:text-[12px]"
              id="completion-weight"
              type="range"
              min={0}
              max={100}
              step={5}
              value={weight}
              onChange={(e) => setWeight(Number(e.target.value))}
            />
            <span className="col-span-full text-[11px] text-[#887b95] teacher:text-night-muted">
              作答率權重 {100 - weight}%
            </span>
          </div>
          <label className="flex flex-col gap-[5px] text-[12px] max-w-[140px]">
            關注門檻（分）
            <input
              className={gradeInputStyle + ' w-full'}
              type="number"
              min={0}
              max={100}
              value={threshold}
              onChange={(e) => setThreshold(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            />
          </label>
          <button
            className={outlineButtonStyle}
            onClick={() => {
              setWeight(80)
              setThreshold(60)
            }}
          >
            恢復預設
          </button>
        </div>
        <p className={`${analysisNoteStyle} mt-2.5! mb-0!`}>
          此為依既有題目完成及作答紀錄計算的評分參考，未包含考試、人工批改或教師另訂配分；資料不足時顯示「—」，沒有作答且有有效題目者為
          0 分。錯誤率、逾期與活躍天數僅供輔導判讀，不直接扣分。
        </p>
      </section>
      <section className={analysisPanelStyle}>
        <div className={panelHeadingStyle}>
          <div className="min-w-0">
            <h2 className={panelTitleStyle}>全班學生成績與學習表現</h2>
            <p className={panelDescriptionStyle}>
              預設從參考分數低至高排序；點擊「個人分析」留在教師端查看該生。
            </p>
          </div>
          <button className={outlineButtonStyle} disabled={!rows.length} onClick={download}>
            匯出目前清單 CSV
          </button>
        </div>
        <div className="print:hidden! flex flex-wrap items-center gap-2.5 mb-[11px]">
          <input
            className={
              gradeInputStyle + ' grow basis-[160px] max-w-[270px] small:basis-full small:max-w-none'
            }
            type="search"
            placeholder="搜尋學生 ID"
            aria-label="搜尋學生 ID"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setLimit(50)
            }}
          />
          <label className={gradeLabelStyle}>
            排序
            <select
              className={gradeSelectStyle}
              value={order}
              onChange={(e) => {
                setOrder(e.target.value as Order)
                setLimit(50)
              }}
            >
              <option value="low">參考分數低 → 高</option>
              <option value="high">參考分數高 → 低</option>
              <option value="completion">完成率低 → 高</option>
              <option value="errors">錯誤率高 → 低</option>
              <option value="overdue">逾期題數多 → 少</option>
              <option value="active">活躍天數少 → 多</option>
              <option value="id">學生 ID</option>
            </select>
          </label>
          <label className={gradeLabelStyle}>
            篩選
            <select
              className={gradeSelectStyle}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value)
                setLimit(50)
              }}
            >
              <option value="all">全班學生</option>
              <option value="low">低於參考門檻</option>
              <option value="attention">有關注提醒</option>
              <option value="none">尚無作答紀錄</option>
            </select>
          </label>
        </div>
        <div
          className={
            stickyTableStyle +
            ' max-h-[520px] [&_table]:min-w-[1020px]! workspace-xs:[&_table]:min-w-[490px]! [&_td]:whitespace-nowrap [&_td]:align-middle'
          }
        >
          <table>
            <thead>
              <tr>
                <th>學生 ID</th>
                <th>已通過 / 題數</th>
                <th>完成率</th>
                <th>作答率</th>
                <th>錯誤率</th>
                <th>活躍天數</th>
                <th>逾期未交</th>
                <th>評分參考</th>
                <th>學習關注</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((r) => (
                <tr
                  key={r.student_id}
                  className={
                    String(r.student_id) === selectedStudent ? 'bg-[#eee5f9] teacher:bg-[#403055]' : ''
                  }
                >
                  <td>
                    <b>{r.student_id}</b>
                  </td>
                  <td>
                    {format(r.passed)} / {format(r.required)}
                  </td>
                  <td>
                    <div className="flex gap-1.5 items-center">
                      <div className={`${tinyTrackBase} w-11`}>
                        <RateFill value={r.completion_rate ?? 0} />
                      </div>
                      <span>{percent(r.completion_rate)}</span>
                    </div>
                  </td>
                  <td>{percent(r.attempt_rate)}</td>
                  <td>{percent(r.error_rate)}</td>
                  <td>{format(r.active_days)}</td>
                  <td>{format(r.overdue)}</td>
                  <td>
                    <span
                      className={
                        'inline-block font-[750] text-[15px] py-1 px-2 rounded-md min-w-12 text-center tabular-nums ' +
                        (r.reference == null
                          ? 'bg-[#eeeaf3] text-[#81748e] teacher:bg-[#41334f] teacher:text-[#c9b9d9]'
                          : r.reference < threshold
                            ? 'bg-[#fce8ec] text-[#a7465a] teacher:bg-[#4e2d3b] teacher:text-[#ffc3d0]'
                            : 'bg-[#e5f2e9] text-[#306946] teacher:bg-[#254236] teacher:text-[#b8e8c9]')
                      }
                    >
                      {format(r.reference)}
                    </span>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1 max-w-[215px] whitespace-normal">
                      {r.flags.length ? (
                        r.flags.map((f) => (
                          <span className={gradeFlagStyle} key={f}>
                            {f}
                          </span>
                        ))
                      ) : (
                        <span className={neutralFlagStyle}>無觸發提醒</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <button
                      className={`whitespace-nowrap ${outlineButtonStyle}`}
                      onClick={() => onInspect(String(r.student_id))}
                    >
                      個人分析
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className={emptyMessageStyle}>目前沒有符合條件的學生。</p>}
        <div className={tableFooterStyle}>
          <span>
            顯示 {Math.min(limit, rows.length)} / {rows.length} 筆 · 全班 {all.length} 人
          </span>
          {rows.length > limit && (
            <button className={outlineButtonStyle} onClick={() => setLimit((v) => v + 50)}>
              顯示更多
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
