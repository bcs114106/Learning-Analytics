import { courseName } from '@/components/common/courseName'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Rectangle } from 'recharts'
import { usePageState } from '@/context/usePageState'
import { ListFilter } from 'lucide-react'
import { RateFill, WeeklyTrend } from '@/components/charts/AnalyticsCharts'
import {
  barTrackStyle,
  emptyMessageStyle,
  outlineButtonStyle,
  noticeStyle,
  metricGridStyle,
  choicePanelStyle,
  choiceIconStyle,
  tableFooterStyle,
  analysisNoteStyle,
  studentMetricGridStyle,
  barRowStyle,
  barLabelStyle,
  barValueStyle,
} from '@/components/common/styles'
import { Metric } from '@/components/charts/Metric'
import { Panel } from '@/components/common/Panel'
import { apiFetch, query } from '@/api/client'
import type { Row, BehaviorData as Data } from '@/types/analytics'
import { useEffect, useState } from 'react'

const chartTitleStyle = 'text-[14px] mt-0 mb-3 mx-0 text-[#655575] teacher:text-[#e4d5fa]'
const feedbackTextStyle = 'text-[12px] text-[#7d748b] mt-2 mb-0 mx-0 teacher:text-[#c8b9db]'

export type BehaviorFeature = 'errors' | 'habits' | 'deadlines' | 'feedback' | 'progress'
type Column = {
  key: string
  title: string
  format?: 'number' | 'percent' | 'date' | 'status' | 'boolean' | 'group'
}
const fmt = (v: Row[string]) =>
  v == null
    ? '—'
    : typeof v === 'number'
      ? v.toLocaleString('zh-TW', { maximumFractionDigits: 2 })
      : String(v)
const pct = (v: Row[string]) => (v == null ? '—' : Number(v).toFixed(1) + '%')
const statuses: Record<string, string> = {
  before_start: '開放前提交',
  invalid_window: '參考區間無效',
  on_time: '區間內提交',
  late: '逾期提交',
  overdue: '觀察期已到期未提交',
  not_due_or_unknown: '未到期或觀察期不明',
  unknown_time: '提交時間缺失',
}
function cell(v: Row[string], f?: Column['format']) {
  if (v == null) return '—'
  if (f === 'percent') return pct(v)
  if (f === 'date') return String(v).replace('T', ' ').slice(0, 16)
  if (f === 'status') return statuses[String(v)] ?? String(v)
  if (f === 'boolean') return v ? '是' : '否'
  if (f === 'group') return v === 'viewed' ? '有查看評測紀錄' : '未觀察到查看'
  return fmt(v)
}
function Table({ rows, columns }: { rows: Row[]; columns: Column[] }) {
  const [limit, setLimit] = usePageState('limit:' + columns.map((c) => c.key).join(','), 50)
  return (
    <>
      <div className="table-scroll bounded-table">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key}>{c.title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((r, i) => (
              <tr key={i}>
                {columns.map((c) => (
                  <td key={c.key}>
                    {c.key === 'course_name' && typeof r.course_name === 'string'
                      ? courseName(r.course_name)
                      : cell(r[c.key], c.format)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className={`empty ${emptyMessageStyle}`}>目前沒有符合分析條件的紀錄。</p>}
      <div className={`table-footer ${tableFooterStyle}`}>
        <span>
          顯示 {Math.min(limit, rows.length)} / {rows.length} 筆
        </span>
        {limit < rows.length && (
          <button className={`outline-button ${outlineButtonStyle}`} onClick={() => setLimit((v) => v + 50)}>
            顯示更多
          </button>
        )}
      </div>
    </>
  )
}
function Bars({
  rows,
  labelKey = 'name',
  valueKey = 'count',
}: {
  rows: Row[]
  labelKey?: string
  valueKey?: string
}) {
  const max = Math.max(1, ...rows.map((r) => Number(r[valueKey] ?? 0)))
  return (
    <div className="bars grid gap-4.5 desktop:gap-[9px]">
      {rows.map((r, i) => (
        <div className={`bar-row ${barRowStyle}`} key={i}>
          <span className={barLabelStyle} title={fmt(r[labelKey])}>
            {fmt(r[labelKey])}
          </span>
          <div className={`bar-track ${barTrackStyle}`}>
            <RateFill value={(100 * Number(r[valueKey] ?? 0)) / max} />
          </div>
          <strong className={barValueStyle}>{fmt(r[valueKey])}</strong>
        </div>
      ))}
    </div>
  )
}
function Heatmap({ matrix }: { matrix: number[][] }) {
  const max = Math.max(1, ...matrix.flat())
  const days = ['週一', '週二', '週三', '週四', '週五', '週六', '週日']
  const data = days.map((day, i) => ({ day, counts: matrix[i] ?? [], slot: 1 }))
  return (
    <div className="heat-scroll">
      <div className="min-w-[600px]">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart
            layout="vertical"
            data={data}
            barCategoryGap={0}
            margin={{ left: 0, right: 8, top: 0, bottom: 0 }}
            aria-label="每週各時段提交熱度"
          >
            <XAxis
              type="number"
              domain={[0, 24]}
              orientation="top"
              ticks={[0.5, 3.5, 6.5, 9.5, 12.5, 15.5, 18.5, 21.5]}
              tickFormatter={(v) => String(Math.floor(v)).padStart(2, '0')}
              axisLine={false}
              tickLine={false}
              fontSize={11}
              stroke="var(--chart-axis)"
            />
            <YAxis
              type="category"
              dataKey="day"
              width={44}
              axisLine={false}
              tickLine={false}
              fontSize={11}
              stroke="var(--chart-axis)"
            />
            {Array.from({ length: 24 }, (_, hour) => (
              <Bar
                key={hour}
                dataKey="slot"
                stackId="hours"
                isAnimationActive={false}
                shape={({ x, y, width, height, payload }) => {
                  const count = payload.counts[hour] ?? 0
                  const fill = count
                    ? 'rgba(var(--heat-ink,121,98,167),' + (0.18 + (0.82 * count) / max) + ')'
                    : 'var(--heat-empty,#f1edf5)'
                  return (
                    <g>
                      <title>{payload.day + ' ' + hour + ':00：' + count + ' 次提交'}</title>
                      <Rectangle
                        x={x + 2}
                        y={y + 2}
                        width={width - 4}
                        height={height - 4}
                        radius={4}
                        fill={fill}
                      />
                    </g>
                  )
                }}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="heat-legend text-[12px] text-[#81788d] mt-3 teacher:text-night-muted">
        顏色越明顯表示該時段的提交紀錄越多。
      </p>
    </div>
  )
}
function Matrix({ categories, rows }: { categories: Row[]; rows: Row[] }) {
  const names = categories.map((r) => String(r.name))
  const values = new Map(rows.map((r) => [String(r.from) + '|' + String(r.to), Number(r.count)]))
  const max = Math.max(1, ...rows.map((r) => Number(r.count)))
  return (
    <div className="table-scroll">
      <table className="transition-table">
        <thead>
          <tr>
            <th>前次 → 下次</th>
            {names.map((a) => (
              <th key={a}>{a}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {names.map((a) => (
            <tr key={a}>
              <th>{a}</th>
              {names.map((b) => {
                const v = values.get(a + '|' + b) ?? 0
                return (
                  <td
                    key={b}
                    style={{
                      background: v
                        ? 'rgba(var(--matrix-ink, 169,143,206),' + (0.15 + (0.6 * v) / max) + ')'
                        : 'var(--matrix-empty, #faf9fd)',
                    }}
                  >
                    {v.toLocaleString()}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function Trend({
  rows,
  field,
  title,
  asPercent = false,
}: {
  rows: Row[]
  field: string
  title: string
  asPercent?: boolean
}) {
  const r = rows.slice(-16).filter((row) => row[field] != null)
  return (
    <div className="trend-chart [border:1px_solid_#ede8f4] p-4 rounded-[12px] min-w-0 phone:p-3 teacher:border-[#493a5d] teacher:bg-[#292137]">
      <h3 className={chartTitleStyle}>{title}</h3>
      {!r.length ? (
        <p className={`empty ${emptyMessageStyle}`}>沒有可繪製的週資料。</p>
      ) : (
        <WeeklyTrend data={r} field={field} title={title} percent={asPercent} />
      )}
    </div>
  )
}

export function BehaviorPage({
  feature,
  role,
  courseId,
  studentId,
}: {
  feature: BehaviorFeature
  role: 'student' | 'teacher'
  courseId: string
  studentId: string
}) {
  const [state, setState] = useState<{ url: string; data: Data | null; error: string }>({
    url: '',
    data: null,
    error: '',
  })
  const allowed = role === 'teacher' || (!!courseId && !!studentId)
  const url = allowed ? '/api/behavior/' + feature + query({ courseId, studentId, role }) : ''
  useEffect(() => {
    if (!url) return
    const ctrl = new AbortController()
    const timer = window.setTimeout(() => {
      ctrl.abort()
      setState({ url, data: null, error: '分析請求超時，請確認行為分析快取已完成。' })
    }, 25000)
    apiFetch(url, { signal: ctrl.signal })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null)
          throw new Error(typeof body?.detail === 'string' ? body.detail : 'HTTP ' + res.status)
        }
        return res.json() as Promise<Data>
      })
      .then((data) => {
        if (!ctrl.signal.aborted) setState({ url, data, error: '' })
      })
      .catch((error: Error) => {
        if (!ctrl.signal.aborted) setState({ url, data: null, error: error.message })
      })
      .finally(() => window.clearTimeout(timer))
    return () => {
      window.clearTimeout(timer)
      ctrl.abort()
    }
  }, [url])
  if (!allowed)
    return (
      <section className={`panel choose-panel ${choicePanelStyle}`}>
        <div className={`choose-icon ${choiceIconStyle}`}>
          <ListFilter size={22} />
        </div>
        <h2>請選擇課程及學生 ID</h2>
        <p className={emptyMessageStyle}>選擇後即可查閱個人分析結果。</p>
      </section>
    )
  if (state.url === url && state.error)
    return <div className={`notice error ${noticeStyle}`}>{state.error}</div>
  if (state.url !== url || !state.data)
    return (
      <section className={`panel choose-panel ${choicePanelStyle}`}>
        <h2>正在載入分析資料</h2>
        <p className={emptyMessageStyle}>讀取已計算的學習行為結果。</p>
      </section>
    )
  const d = state.data,
    s = d.summary,
    personal = role === 'student'
  if (feature === 'errors')
    return (
      <>
        <section className={`metrics ${metricGridStyle}`}>
          <Metric label="提交紀錄" value={fmt(s.submissions)} detail="納入題目的提交資料" />
          <Metric label="明確失敗" value={fmt(s.failed)} detail="有明確錯誤或未通過狀態" tone="rose" />
          <Metric label="錯誤率" value={pct(s.error_rate)} detail="失敗 ÷ 明確評測" tone="sand" />
          <Metric label="錯誤修正成功" value={fmt(s.repair_pairs)} detail="首次明確失敗後曾確認通過" />
          <Metric
            label="後續確認通過率"
            value={pct(s.repair_rate)}
            detail="後續確認通過 ÷ 首次明確失敗組合"
            tone="rose"
          />
          <Metric
            label="連續失敗組合"
            value={fmt(s.repeat_failure_pairs)}
            detail="曾有相鄰兩次失敗的學生題目組合"
            tone="sand"
          />
        </section>
        <Panel
          title="連續相同錯誤"
          desc={
            '連續至少兩次相同錯誤，共 ' +
            fmt(s.same_error_runs) +
            ' 段，涉及 ' +
            fmt(s.repeat_same_error_pairs) +
            ' 組人題'
          }
        >
          {d.repeated_errors && (
            <Table
              rows={d.repeated_errors}
              columns={[
                { key: 'error_status', title: '評測狀態' },
                { key: 'repeated_run_count', title: '重複段數' },
                { key: 'pairs_with_repeated_error', title: '人題組合' },
                { key: 'max_consecutive_submissions', title: '最長連續次數' },
              ]}
            />
          )}
        </Panel>
        <Panel title="評測狀態分布" desc="保留無法明確判定的狀態">
          <Bars rows={d.categories ?? []} />
        </Panel>
        <Panel title="錯誤轉移矩陣" desc="同一學生、同一題目，按提交時間及 ID 排序的相鄰紀錄">
          <Matrix categories={d.categories ?? []} rows={d.transitions ?? []} />
        </Panel>
        {personal && (
          <Panel title="近期提交歷程">
            <Table
              rows={d.timeline ?? []}
              columns={[
                { key: 'time', title: '提交時間', format: 'date' },
                { key: 'problem', title: '題目' },
                { key: 'attempt', title: '提交序號' },
                { key: 'category', title: '評測狀態' },
              ]}
            />
          </Panel>
        )}
        <p className={`analysis-note ${analysisNoteStyle}`}>
          錯誤分類採明確評測狀態；修正率包含首次失敗後未再提交的組合。
        </p>
      </>
    )
  if (feature === 'habits')
    return (
      <>
        <section className={`metrics ${metricGridStyle}`}>
          <Metric
            label={personal ? '活躍天數' : '平均活躍天數'}
            value={fmt(s.average_active_days)}
            detail="有有效提交時間的一天"
          />
          <Metric
            label="有效時間提交"
            value={fmt(s.dated_submissions)}
            detail="有有效提交時間的紀錄"
            tone="rose"
          />
          <Metric label="操作紀錄" value={fmt(s.action_records)} detail="可對應課程及修課學生" tone="sand" />
          <Metric label="單日提交集中率" value={pct(s.peak_day_share)} detail="最高提交日 ÷ 有時間提交數" />
          <Metric
            label="記錄編輯分鐘"
            value={Number(s.editing_records) > 0 ? fmt(s.editing_minutes) : '—'}
            detail="有效 endCodeEditing 紀錄加總"
            tone="rose"
          />
          <Metric
            label="編輯紀錄數"
            value={fmt(s.editing_records)}
            detail="0 至 24 小時內的有效時長"
            tone="sand"
          />
        </section>
        {d.weekly && (
          <Panel title="每週練習頻率">
            <Table
              rows={d.weekly}
              columns={[
                { key: 'week_start', title: '週起始', format: 'date' },
                { key: 'active_students', title: '活躍人數' },
                { key: 'weekly_participation_rate_pct', title: '參與率', format: 'percent' },
                { key: 'submission_count', title: '提交數' },
              ]}
            />
          </Panel>
        )}
        {personal && (
          <Panel title="練習持續性">
            <Table
              rows={d.students ?? []}
              columns={[
                { key: 'top_3_days_share_pct', title: '集中度最高三日占比', format: 'percent' },
                { key: 'longest_active_streak', title: '最長連續天數' },
                { key: 'median_gap_between_active_dates_days', title: '練習間隔中位數（天）' },
              ]}
            />
          </Panel>
        )}
        <Panel title="學習時段熱力圖" desc="沿用原始提交時間，依星期與小時統計">
          <Heatmap matrix={d.heatmap ?? []} />
        </Panel>
        <Panel title="近期提交頻率" desc="最近 14 個有提交紀錄的日期">
          <Bars rows={(d.daily ?? []).slice(-14)} labelKey="date" />
        </Panel>
        {!personal && (
          <Panel
            title="學習活躍度比較（IQR）"
            desc={'活躍天數分布的 1.5 倍 IQR 界線：' + fmt(d.iqr?.lower) + ' ～ ' + fmt(d.iqr?.upper)}
          >
            <Table
              rows={d.students ?? []}
              columns={[
                { key: 'student_id', title: '學生 ID' },
                { key: 'course_name', title: '課程' },
                { key: 'active_days', title: '活躍天數' },
                { key: 'submissions', title: '提交紀錄' },
                { key: 'peak_day_share', title: '單日集中率', format: 'percent' },
                { key: 'iqr_flag', title: '活躍分布' },
              ]}
            />
          </Panel>
        )}
        <p className={`analysis-note ${analysisNoteStyle}`}>
          編輯時間是操作紀錄的觀察值，不能視為完整學習時間；IQR 僅表示與本分析範圍分布的差異。
        </p>
      </>
    )
  if (feature === 'deadlines')
    return (
      <>
        <section className={`metrics ${metricGridStyle}`}>
          <Metric label="有效期限組合" value={fmt(s.eligible)} detail="有明確期限的學生題目組合" />
          <Metric label="準時首次提交" value={fmt(s.on_time)} detail="首次提交在參考作答區間內" tone="rose" />
          <Metric label="逾期首次提交" value={fmt(s.late)} detail="首次有效提交晚於期限" tone="sand" />
          <Metric label="準時提交率" value={pct(s.on_time_rate)} detail="區間內首次提交 ÷ 可比較組合" />
          <Metric label="到期未提交" value={fmt(s.overdue)} detail="期限前後均未觀察到提交" tone="rose" />
          <Metric
            label="期限內通過"
            value={fmt(s.timely_pass)}
            detail="期限內有明確全部通過紀錄"
            tone="sand"
          />
        </section>
        <Panel title="全部提交與參考期限分布" desc="包含開放前、截止後及不可判定的提交">
          <Bars rows={d.buckets ?? []} />
        </Panel>
        {personal ? (
          <Panel title="題目期限與提交狀態">
            <Table
              rows={d.rows ?? []}
              columns={[
                { key: 'problem', title: '題目' },
                { key: 'deadline', title: '期限', format: 'date' },
                { key: 'first_submission', title: '首次提交', format: 'date' },
                { key: 'status', title: '狀態', format: 'status' },
                { key: 'timely_pass', title: '期限內通過', format: 'boolean' },
              ]}
            />
          </Panel>
        ) : (
          <Panel title="到期未提交關注名單" desc="依逾期未提交題目數排序">
            <Table
              rows={d.overdue_students ?? []}
              columns={[
                { key: 'student_id', title: '學生 ID' },
                { key: 'course_name', title: '課程' },
                { key: 'overdue', title: '到期未提交題數' },
              ]}
            />
          </Panel>
        )}
        <Panel title="觀察期間截止日" desc="依各課程最後有效提交時間判斷是否已到期">
          <Table
            rows={d.cutoff_by_course ?? []}
            columns={[
              { key: 'unit_id', title: '課程 ID' },
              { key: 'cutoff', title: '最後觀察時間', format: 'date' },
            ]}
          />
        </Panel>
        <p className={`analysis-note ${analysisNoteStyle}`}>
          以配置起訖時間及臺北時區假設試算，正式規則仍待確認。尚未到期或觀察期間不足的組合共{' '}
          {fmt(s.not_due_or_unknown)} 筆；有提交但時間缺失 {fmt(s.unknown_time)} 筆。
        </p>
      </>
    )
  if (feature === 'feedback')
    return (
      <>
        <section className={`metrics student-metrics ${studentMetricGridStyle}`}>
          <Metric label="評測紀錄查看次數" value={fmt(s.view_events)} detail="viewGradingLog 操作" />
          <Metric
            label="可連結查看紀錄"
            value={fmt(s.linked_events)}
            detail="學生、配置、章節與提交皆相符"
            tone="rose"
          />
          <Metric
            label="可比較重試組合"
            value={fmt(s.eligible_pairs)}
            detail="首次或後續失敗後有效重試，排除僅邊界查看"
            tone="sand"
          />
          <Metric label="有操作紀錄修課關聯" value={fmt(s.covered_enrollments)} detail="具觀察到的操作紀錄" />
        </section>
        {!s.covered_enrollments && (
          <p className={`analysis-note ${analysisNoteStyle}`}>
            本範圍沒有操作紀錄，無法判定是否查看回饋。「未觀察到查看」包含缺少操作資料的重試。
          </p>
        )}
        <Panel title="查看評測回饋與下次通過率" desc="查看事件須嚴格落在本次提交與下次提交之間">
          <div className="feedback-compare grid grid-cols-[1fr_1fr] gap-4 max-tablet:grid-cols-[1fr] phone:grid-cols-1 phone:gap-3">
            {(d.groups ?? []).map((r) => (
              <div
                className="feedback-card [border:1px_solid_#eae4f1] bg-[#f9f7fc] rounded-[12px] p-5 min-w-0 phone:p-3 teacher:bg-[#2d243c] teacher:border-[#473953]"
                key={String(r.group)}
              >
                <h3 className={chartTitleStyle}>{cell(r.group, 'group')}</h3>
                <strong className="text-[30px] text-[#6b5696] teacher:text-[#d5bffb]">
                  {pct(r.next_pass_rate)}
                </strong>
                <div className="tiny-track feedback-track h-2.5 w-full rounded-[5px] bg-[#f1edf5] overflow-hidden shrink-0 mt-3.5 teacher:bg-[#392e4d]">
                  <RateFill value={Number(r.next_pass_rate ?? 0)} />
                </div>
                <p className={feedbackTextStyle}>
                  下次通過 {fmt(r.next_passed)} / {fmt(r.pairs)} 組
                </p>
                <p className={feedbackTextStyle}>重試間隔中位數：{fmt(r.median_minutes)} 分鐘</p>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="評測回饋比較明細">
          <Table
            rows={d.groups ?? []}
            columns={[
              { key: 'group', title: '查看紀錄', format: 'group' },
              { key: 'pairs', title: '可比較組數' },
              { key: 'next_passed', title: '下次通過' },
              { key: 'next_pass_rate', title: '下次通過率', format: 'percent' },
              { key: 'median_minutes', title: '重試間隔中位數（分鐘）' },
            ]}
          />
        </Panel>
        {d.comparison && (
          <Panel title="各類錯誤重試結果">
            <Table
              rows={d.comparison}
              columns={[
                { key: 'current_error_status', title: '本次錯誤' },
                { key: 'feedback_group', title: '回饋組別' },
                { key: 'retry_interval_count', title: '重試次數' },
                { key: 'next_confirmed_pass_rate_pct', title: '下次確認通過率', format: 'percent' },
                { key: 'next_functional_pass_rate_pct', title: '下次功能通過率', format: 'percent' },
              ]}
            />
          </Panel>
        )}
        {personal && (
          <Panel title="評測回饋與重試歷程">
            <Table
              rows={d.timeline ?? []}
              columns={[
                { key: 'problem', title: '題目' },
                { key: 'previous', title: '前次提交', format: 'date' },
                { key: 'viewed', title: '觀察到查看', format: 'boolean' },
                { key: 'next', title: '下次提交', format: 'date' },
                { key: 'next_category', title: '下次評測' },
                { key: 'minutes', title: '間隔（分鐘）' },
              ]}
            />
          </Panel>
        )}
        <p className={`analysis-note ${analysisNoteStyle}`}>
          未觀察到查看不代表學生一定沒有查看；兩組結果是觀察性比較，不能直接推論查看回饋造成通過率提升。
        </p>
      </>
    )
  return (
    <>
      <section className={`metrics student-metrics ${studentMetricGridStyle}`}>
        <Metric label="觀察週數" value={fmt(s.weeks)} detail="課程首末有效提交之間的所有週" />
        <Metric
          label="累計通過組合"
          value={fmt(s.dated_passed_pairs)}
          detail={personal ? '首次具時間的通過題目' : '首次具時間的通過學生題目組合'}
          tone="rose"
        />
        <Metric
          label="最近一週新增通過"
          value={fmt(s.latest_new_passed)}
          detail={fmt(s.latest_week)}
          tone="sand"
        />
        <Metric label="前一週新增通過" value={fmt(s.previous_new_passed)} detail="上一個日曆週" />
      </section>
      {d.periods && courseId !== '64' && (
        <p className={`analysis-note ${analysisNoteStyle}`}>
          前後期間沿用課程 64 的預設日期，未涵蓋本課程的提交。請參考下方完整週次。
        </p>
      )}
      {d.periods && courseId === '64' && (
        <Panel title="前後期間比較" desc="僅統計所列日期，其他週仍保留於趨勢圖">
          <Table
            rows={d.periods}
            columns={[
              { key: 'period_name', title: '期間' },
              { key: 'period_start', title: '起始', format: 'date' },
              { key: 'period_end', title: '結束', format: 'date' },
              { key: 'submission_count', title: '提交數' },
              { key: 'new_confirmed_pass_pairs', title: '新增確認通過' },
              { key: 'new_functional_pass_pairs', title: '新增功能通過' },
            ]}
          />
        </Panel>
      )}
      <Panel title="每週學習表現" desc="最近 16 週，以週一為起始">
        <div className="trend-grid grid grid-cols-[1fr_1fr] gap-[16px] tablet:grid-cols-[1fr] phone:grid-cols-1 phone:gap-[12px]">
          <Trend rows={d.weeks ?? []} field="new_passed" title="每週新增通過" />
          <Trend rows={d.weeks ?? []} field="cumulative_passed" title="累計通過" />
          <Trend rows={d.weeks ?? []} field="error_rate" title="每週錯誤率" asPercent />
        </div>
      </Panel>
      <Panel title="完整週次統計">
        <Table
          rows={[...(d.weeks ?? [])].reverse()}
          columns={[
            { key: 'week', title: '週起始日' },
            { key: 'submissions', title: '提交紀錄' },
            { key: 'new_passed', title: '新增通過' },
            { key: 'cumulative_passed', title: '累計通過' },
            { key: 'new_functional_passed', title: '新增功能通過' },
            { key: 'review_rate', title: '待確認率', format: 'percent' },
            { key: 'failed', title: '失敗紀錄' },
            { key: 'error_rate', title: '錯誤率', format: 'percent' },
          ]}
        />
      </Panel>
      <p className={`analysis-note ${analysisNoteStyle}`}>
        每個學生題目組合首次具有效時間的全部通過計為一次新增；時間缺失紀錄不納入時序分析。無提交週補零，錯誤率以該週全部有效時間提交為分母。
      </p>
    </>
  )
}
