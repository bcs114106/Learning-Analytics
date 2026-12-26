import { courseName } from '@/components/common/courseName'
import { RateFill } from '@/components/charts/AnalyticsCharts'
import { usePageState } from '@/context/usePageState'
import { ListFilter } from 'lucide-react'
import {
  emptyMessageStyle,
  analysisPanelStyle,
  panelHeadingStyle,
  panelDescriptionStyle,
  outlineButtonStyle,
  noticeStyle,
  metricGridStyle,
  choicePanelStyle,
  tinyTrackStyle,
  choiceIconStyle,
  toolSelectStyle,
  tableFooterStyle,
  analysisNoteStyle,
  studentMetricGridStyle,
  panelSearchStyle,
} from '@/components/common/styles'
import { Metric } from '@/components/charts/Metric'
import { Quadrant } from '@/components/charts/Quadrant'
import type { ParticipationData, DifficultyData } from '@/types/analytics'
import type { Role } from '@/types/user'
import type { Remote as LoadState } from '@/types/common'
import { apiFetch, query } from '@/api/client'
import { useEffect, useState } from 'react'
function useAnalysis<T>(url: string | null) {
  const [state, setState] = useState<LoadState<T>>({ url: null, data: null, loading: false, error: '' })
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()

    const timeout = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        controller.abort()
        setState({
          url,
          data: null,
          loading: false,
          error: '分析請求超時。請確認已完成本機分析快取，並重新開啟此頁。',
        })
      }
    }, 25000)
    apiFetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(typeof payload?.detail === 'string' ? payload.detail : 'HTTP ' + response.status)
        }
        return response.json() as Promise<T>
      })
      .then((data) => {
        if (!controller.signal.aborted) setState({ url, data, loading: false, error: '' })
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted)
          setState({
            url,
            data: null,
            loading: false,
            error: '無法載入分析結果：' + error.message,
          })
      })
      .finally(() => window.clearTimeout(timeout))
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [url])
  return state.url === url ? state : { url, data: null, loading: !!url, error: '' }
}
const n = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('zh-TW'))
const rate = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(1) + '%')
const mean = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(2))

function RateBar({ value }: { value: number | null }) {
  return (
    <div className="rate-cell flex items-center gap-[8px] min-w-[108px] compact:min-w-[85px] whitespace-nowrap text-[12px] tabular-nums">
      <div className={`tiny-track ${tinyTrackStyle}`}>
        <RateFill value={Math.max(0, Math.min(100, value ?? 0))} />
      </div>
      <span>{rate(value)}</span>
    </div>
  )
}

export function ParticipationPage({
  role,
  courseId,
  studentId,
}: {
  role: Role
  courseId: string
  studentId: string
}) {
  const [filter, setFilter] = usePageState('filter', 'incomplete')
  const [search, setSearch] = usePageState('search', '')
  const [limit, setLimit] = usePageState('limit', 50)
  const permitted = role === 'teacher' || (!!courseId && !!studentId)
  const request = useAnalysis<ParticipationData>(
    permitted ? '/api/analytics/participation' + query({ role, courseId, studentId }) : null,
  )
  const data = request.data
  const summary = data?.summary
  const individual = role === 'student' ? data?.students[0] : undefined
  const rows = (data?.students ?? []).filter((row) => {
    if (filter === 'incomplete' && (!row.required || row.uncompleted === 0)) return false
    if (filter === 'not_submitted' && (!row.required || row.attempted > 0)) return false
    const needle = search.trim().toLowerCase()
    return (
      !needle || String(row.student_id).includes(needle) || courseName(row.course_name).toLowerCase().includes(needle)
    )
  })
  if (!permitted)
    return (
      <section className={`panel choose-panel ${choicePanelStyle}`}>
        <div className={`choose-icon ${choiceIconStyle}`}>
          <ListFilter size={22} />
        </div>
        <h2>請選擇課程及學生 ID</h2>
        <p className={emptyMessageStyle}>選擇後可查看個人完成進度。</p>
      </section>
    )
  if (request.error) return <div className={`notice error ${noticeStyle}`}>{request.error}</div>
  if (request.loading || !data)
    return (
      <section className={`panel choose-panel ${choicePanelStyle}`}>
        <h2>正在載入課程參與結果</h2>
        <p className={emptyMessageStyle}>讀取已計算的課程分析資料。</p>
      </section>
    )

  return (
    <>
      <section className={`metrics ${metricGridStyle}`}>
        {role === 'teacher' ? (
          <>
            <Metric
              label="修課關聯數"
              value={n(summary?.enrollments)}
              tone="lavender"
              detail="每個課程與學生 ID 組合"
            />
            <Metric
              label="有提交人次"
              value={n(summary?.participating)}
              tone="rose"
              detail="至少提交一題納入題目"
            />
            <Metric
              label="未提交人次"
              value={n(summary?.not_submitted)}
              tone="sand"
              detail="未提交任何納入題目"
            />
            <Metric
              label="參與率"
              value={rate(summary?.participation_rate)}
              tone="lavender"
              detail="有提交 ÷ 有納入題目的修課關聯"
            />
            <Metric
              label="整體參考進度"
              value={rate(summary?.completion_rate)}
              tone="rose"
              detail="通過的學生題目組合 ÷ 應作答組合"
            />
            <Metric
              label="未完成人次"
              value={n(summary?.incomplete)}
              tone="sand"
              detail="仍有納入題目未通過"
            />
          </>
        ) : (
          <>
            <Metric
              label="納入題目"
              value={n(individual?.required)}
              tone="lavender"
              detail="有效章節中的有效配置"
            />
            <Metric label="已作答題目" value={n(individual?.attempted)} tone="rose" detail="至少有一筆提交" />
            <Metric
              label="已通過題目"
              value={n(individual?.passed)}
              tone="sand"
              detail="曾出現明確全部通過"
            />
            <Metric
              label="尚未作答"
              value={n(individual ? individual.required - individual.attempted : null)}
              tone="sand"
              detail="未曾提交的納入題目"
            />
            <Metric
              label="尚未完成"
              value={n(individual?.uncompleted)}
              tone="rose"
              detail="仍未有明確全部通過"
            />
            <Metric
              label="個人參考進度"
              value={rate(individual?.completion_rate)}
              tone="lavender"
              detail="已通過 ÷ 納入題目數"
            />
          </>
        )}
      </section>
      <section className={`panel analysis-panel ${analysisPanelStyle}`}>
        <div className={`panel-heading ${panelHeadingStyle}`}>
          <div className="min-w-0">
            <h2 className="tablet:text-[16px] desktop:text-[15px]">章節參考進度</h2>
            <p className={panelDescriptionStyle}>
              {role === 'teacher' ? '依每章應作答的學生題目組合計算' : '依每章納入題目計算個人進度'}
            </p>
          </div>
        </div>
        <div className="table-scroll bounded-table">
          <table>
            <thead>
              <tr>
                <th>章節</th>
                {!courseId && <th>課程 ID</th>}
                <th>{role === 'teacher' ? '應作答組合' : '題數'}</th>
                <th>已作答</th>
                <th>確認通過</th>
                <th>功能通過</th>
                <th>參考進度</th>
              </tr>
            </thead>
            <tbody>
              {data.chapters.map((c) => (
                <tr key={c.unit_id + ':' + c.chapter_id}>
                  <td>{c.chapter_name}</td>
                  {!courseId && <td>{c.unit_id}</td>}
                  <td>{n(c.expected)}</td>
                  <td>{n(c.attempted)}</td>
                  <td>{n(c.passed)}</td>
                  <td>{n(c.functional_passed)}</td>
                  <td>
                    <RateBar value={c.completion_rate} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.chapters.length && <p className={`empty ${emptyMessageStyle}`}>此範圍沒有可分析的章節。</p>}
        </div>
      </section>
      {role === 'teacher' && (
        <section className={`panel analysis-panel ${analysisPanelStyle}`}>
          <div className={`panel-heading ${panelHeadingStyle}`}>
            <div className="min-w-0">
              <h2 className="tablet:text-[16px] desktop:text-[15px]">修課與完成情況</h2>
              <p className={panelDescriptionStyle}>依完成率由低至高排列</p>
            </div>
            <div className="tool-row flex gap-[9px] items-center flex-wrap min-w-0 compact:w-full tablet:w-full tablet:flex tablet:flex-wrap tablet:gap-[9px]">
              <select
                className={toolSelectStyle}
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value)
                  setLimit(50)
                }}
              >
                <option value="incomplete">未完成</option>
                <option value="not_submitted">未提交</option>
                <option value="all">全部修課關聯</option>
              </select>
              <input
                className={
                  'max-w-full min-w-0 tablet:w-full tablet:min-h-11 tablet:flex-[1_1_100%] tablet:min-w-0 ' +
                  'desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] desktop:text-[12px]'
                }
                aria-label="搜尋學生 ID 或課程"
                placeholder="搜尋學生 ID 或課程"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setLimit(50)
                }}
              />
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>學生 ID</th>
                  <th>課程</th>
                  <th>納入題目</th>
                  <th>已作答</th>
                  <th>已通過</th>
                  <th>未完成</th>
                  <th>完成率</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map((r) => (
                  <tr key={r.unit_id + ':' + r.student_id}>
                    <td>{r.student_id}</td>
                    <td>{courseName(r.course_name)}</td>
                    <td>{r.required}</td>
                    <td>{r.attempted}</td>
                    <td>{r.passed}</td>
                    <td>{r.uncompleted}</td>
                    <td>
                      <RateBar value={r.completion_rate} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className={`empty ${emptyMessageStyle}`}>沒有符合條件的修課紀錄。</p>}
          <div className={`table-footer ${tableFooterStyle}`}>
            <span>
              顯示 {Math.min(limit, rows.length)} / {rows.length} 筆
            </span>
            {limit < rows.length && (
              <button
                className={`outline-button ${outlineButtonStyle}`}
                onClick={() => setLimit((v) => v + 50)}
              >
                顯示更多
              </button>
            )}
          </div>
        </section>
      )}
      <div className={`analysis-note ${analysisNoteStyle}`}>
        參考進度依有效章節與有效題目配置計算，保留隱藏配置並排除章節 740。確認通過只計入
        All_Pass，功能通過另含 Functional:All_Pass 的複合結果。
      </div>
    </>
  )
}

export function DifficultyPage({ role, courseId }: { role: Role; courseId: string }) {
  const [search, setSearch] = usePageState('search', '')
  const [minSample, setMinSample] = usePageState('minSample', 10)
  const [limit, setLimit] = usePageState('limit', 30)
  const request = useAnalysis<DifficultyData>(
    role === 'teacher' || courseId
      ? '/api/analytics/difficulty' + (courseId ? '?unit_id=' + courseId : '')
      : null,
  )
  const data = request.data
  if (role === 'student' && !courseId)
    return (
      <section className={`panel choose-panel ${choicePanelStyle}`}>
        <div className={`choose-icon ${choiceIconStyle}`}>
          <ListFilter size={22} />
        </div>
        <h2>請選擇課程</h2>
        <p className={emptyMessageStyle}>查看課程整體的題目及章節難度。</p>
      </section>
    )
  if (request.error) return <div className={`notice error ${noticeStyle}`}>{request.error}</div>
  if (request.loading || !data)
    return (
      <section className={`panel choose-panel ${choicePanelStyle}`}>
        <h2>正在載入題目難度</h2>
        <p className={emptyMessageStyle}>讀取已計算的題目難度資料。</p>
      </section>
    )
  const summary = data.summary
  const rows = data.problems
    .filter(
      (p) =>
        p.comparison_eligible &&
        p.attempted_students >= minSample &&
        (p.problem_name ?? '').toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        (a.first_pass_rate ?? 101) - (b.first_pass_rate ?? 101) ||
        (b.median_repeat_submissions ?? 0) - (a.median_repeat_submissions ?? 0) ||
        (a.pid ?? 0) - (b.pid ?? 0),
    )
  return (
    <>
      <div
        className={
          'section-heading flex items-center justify-between gap-2.5 mb-3 ' +
          'compact:items-start compact:flex-col phone:items-start phone:flex-col phone:gap-1 ' +
          'desktop:mb-2'
        }
      >
        <h2>難度統計</h2>
        <span className="text-[12px] text-[#8b8399] phone:wrap-anywhere teacher:text-night-muted">
          課程整體表現
        </span>
      </div>
      <section className={`metrics student-metrics ${studentMetricGridStyle}`}>
        <Metric
          label="分析題目數"
          value={n(summary.problem_count)}
          tone="lavender"
          detail="有效章節內的有效題目配置"
        />
        <Metric
          label="首次通過率"
          value={rate(summary.first_pass_rate)}
          tone="rose"
          detail="首次確認通過 ÷ 已嘗試組合"
        />
        <Metric
          label="期間通過率"
          value={rate(summary.pass_rate)}
          tone="sand"
          detail="曾確認通過 ÷ 已嘗試組合"
        />
        <Metric
          label="平均提交次數"
          value={mean(summary.avg_submissions)}
          tone="lavender"
          detail="每個有提交紀錄的學生題目組合"
        />
      </section>
      <section className={`panel analysis-panel ${analysisPanelStyle}`}>
        <div className={`panel-heading ${panelHeadingStyle}`}>
          <div className="min-w-0">
            <h2 className="tablet:text-[16px] desktop:text-[15px]">難度四象限</h2>
            <p className={panelDescriptionStyle}>
              排除首次評測待確認或提交時間缺失的配置，依首次通過率及重試中位數劃分
            </p>
          </div>
          <label className="inline-label flex items-center gap-[9px] flex-wrap text-[12px] text-[#756b85] whitespace-nowrap tablet:whitespace-normal teacher:text-[#c7badb]">
            最低作答人數{' '}
            <select
              className={toolSelectStyle}
              value={minSample}
              onChange={(e) => {
                setMinSample(Number(e.target.value))
                setLimit(30)
              }}
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={30}>30</option>
            </select>
          </label>
        </div>
        <Quadrant problems={data.problems} minSample={minSample} />
      </section>
      <section className={`panel analysis-panel ${analysisPanelStyle}`}>
        <div className={`panel-heading ${panelHeadingStyle}`}>
          <div className="min-w-0">
            <h2 className="tablet:text-[16px] desktop:text-[15px]">題目難度排行</h2>
            <p className={panelDescriptionStyle}>首次確認通過率由低至高，同分時依重試次數中位數由高至低</p>
          </div>
          <input
            className={panelSearchStyle}
            aria-label="搜尋題目"
            placeholder="搜尋題目名稱"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setLimit(30)
            }}
          />
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>題目</th>
                {!courseId && <th>課程</th>}
                <th>作答人數</th>
                <th>首次通過率</th>
                <th>期間通過率</th>
                <th>平均提交</th>
                <th>重試中位數</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((p) => (
                <tr key={p.unit_id + ':' + p.pid}>
                  <td>{p.problem_name ?? '未命名題目'}</td>
                  {!courseId && <td>{courseName(p.course_name)}</td>}
                  <td>{p.attempted_students}</td>
                  <td>{rate(p.first_pass_rate)}</td>
                  <td>
                    <RateBar value={p.pass_rate} />
                  </td>
                  <td>{mean(p.avg_submissions)}</td>
                  <td>{mean(p.median_repeat_submissions)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className={`empty ${emptyMessageStyle}`}>沒有符合搜尋或樣本條件的題目。</p>}
        <div className={`table-footer ${tableFooterStyle}`}>
          <span>
            顯示 {Math.min(limit, rows.length)} / {rows.length} 題
          </span>
          {limit < rows.length && (
            <button
              className={`outline-button ${outlineButtonStyle}`}
              onClick={() => setLimit((v) => v + 30)}
            >
              顯示更多
            </button>
          )}
        </div>
      </section>
      <section className={`panel analysis-panel ${analysisPanelStyle}`}>
        <div className={`panel-heading ${panelHeadingStyle}`}>
          <div className="min-w-0">
            <h2 className="tablet:text-[16px] desktop:text-[15px]">章節難度比較</h2>
            <p className={panelDescriptionStyle}>以各章學生題目組合彙整，不直接平均題目通過率</p>
          </div>
        </div>
        <div className="table-scroll bounded-table">
          <table>
            <thead>
              <tr>
                <th>章節</th>
                {!courseId && <th>課程 ID</th>}
                <th>題數</th>
                <th>嘗試組合</th>
                <th>首次通過率</th>
                <th>期間通過率</th>
                <th>平均提交</th>
                <th>重試中位數</th>
              </tr>
            </thead>
            <tbody>
              {[...data.chapters]
                .sort((a, b) => (a.pass_rate ?? 101) - (b.pass_rate ?? 101))
                .map((c) => (
                  <tr key={c.unit_id + ':' + c.chapter_id}>
                    <td>{c.chapter_name}</td>
                    {!courseId && <td>{c.unit_id}</td>}
                    <td>{c.problem_count}</td>
                    <td>{c.attempted_students}</td>
                    <td>{rate(c.first_pass_rate)}</td>
                    <td>
                      <RateBar value={c.pass_rate} />
                    </td>
                    <td>{mean(c.avg_submissions)}</td>
                    <td>{mean(c.median_repeat_submissions)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className={`analysis-note ${analysisNoteStyle}`}>
        首次與期間通過率均以已嘗試組合為分母，待確認狀態不計入確認通過。平均提交次數使用實際提交資料列數；排名及四象限均遵循選定的樣本門檻。
      </div>
    </>
  )
}
