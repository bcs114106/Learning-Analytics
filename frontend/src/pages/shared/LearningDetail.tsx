import { usePageState } from '@/context/usePageState'
import { RateFill } from '@/components/charts/AnalyticsCharts'
import {
  scopeBadgeStyle,
  barTrackStyle,
  metricCardStyle,
  metricLabelStyle,
  metricValueStyle,
  metricDetailStyle,
  emptyMessageStyle,
  outlineButtonStyle,
  noticeStyle,
  tinyTrackStyle,
  toolSelectStyle,
  analysisNoteStyle,
  studentMetricGridStyle,
  barRowStyle,
  barLabelStyle,
  barValueStyle,
} from '@/components/common/styles'
import type { Scope } from '@/types/user'
import { Panel } from '@/components/common/Panel'
import { useEffect, useState } from 'react'
import { getData } from '@/api/client'

const replayButtonStyle = outlineButtonStyle + ' disabled:opacity-45 disabled:cursor-not-allowed'

export type DetailFeature = 'solve' | 'replay' | 'weakchapters' | 'stuck'
type Profile = { courseId: string; studentId: string }
const n = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('zh-TW', { maximumFractionDigits: 1 })
const pct = (v: number | null | undefined) => (v == null ? '—' : n(v) + '%')
const time = (v: unknown) => (v ? String(v).replace('T', ' ').slice(0, 16) : '—')
function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <article className={`metric lavender ${metricCardStyle}`}>
      <div className={`metric-label ${metricLabelStyle}`}>{label}</div>
      <strong className={metricValueStyle}>{value}</strong>
      <small className={metricDetailStyle}>{detail}</small>
    </article>
  )
}
function Replay({ rows, profile }: { rows: any[]; profile: Profile }) {
  const [index, setIndex] = usePageState('index', 0),
    [filter, setFilter] = usePageState('filter', '')
  const list = rows.filter((r) => String(r.problem).toLowerCase().includes(filter.trim().toLowerCase()))
  const current = list[Math.min(index, Math.max(0, list.length - 1))]
  const selected = Math.min(index, Math.max(0, list.length - 1))
  return (
    <Panel
      title="提交事件回放"
      desc={'課程 ' + profile.courseId + ' · 學生 ' + profile.studentId + ' · 最近最多 80 筆具有效時間的提交'}
    >
      <div className="replay-grid grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-[12px] items-start tablet:grid-cols-1">
        <div>
          <input
            type="search"
            className="replay-search desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] desktop:text-[12px] w-full mb-2"
            value={filter}
            placeholder="搜尋題目"
            aria-label="搜尋提交題目"
            onChange={(e) => {
              setFilter(e.target.value)
              setIndex(0)
            }}
          />
          <div className="table-scroll replay-table">
            <table>
              <thead>
                <tr>
                  <th>提交時間</th>
                  <th>題目</th>
                  <th>評測</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r, i) => (
                  <tr key={i} className={i === selected ? 'replay-selected' : ''}>
                    <td>{time(r.time)}</td>
                    <td>{r.problem}</td>
                    <td>{r.category}</td>
                    <td>
                      <button
                        className={`text-button ${outlineButtonStyle}`}
                        aria-pressed={i === selected}
                        onClick={() => setIndex(i)}
                      >
                        檢視
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!list.length && <p className={`empty ${emptyMessageStyle}`}>沒有符合的提交紀錄。</p>}
          </div>
        </div>
        <div className="replay-detail [border:1px_solid_#e8e2f0] p-3.5 rounded-[10px] min-w-0 bg-[#faf8fd] teacher:border-night-border teacher:bg-[#362a49]">
          {current ? (
            <>
              <span className={`scope-label ${scopeBadgeStyle}`}>
                事件 {selected + 1} / {list.length}
              </span>
              <h3 className="text-[16px] wrap-anywhere">{current.problem}</h3>
              <dl className="grid grid-cols-[92px_1fr] gap-[9px] my-3 mx-0 text-[13px]">
                <dt className="text-[#83758e] teacher:text-night-muted">提交時間</dt>
                <dd className="m-0 wrap-anywhere">{time(current.time)}</dd>
                <dt className="text-[#83758e] teacher:text-night-muted">提交序號</dt>
                <dd className="m-0 wrap-anywhere">{n(current.attempt)}</dd>
                <dt className="text-[#83758e] teacher:text-night-muted">評測狀態</dt>
                <dd className="m-0 wrap-anywhere">{current.category ?? '—'}</dd>
              </dl>
              <div className="replay-controls flex gap-2">
                <button
                  className={`outline-button ${replayButtonStyle}`}
                  disabled={selected === 0}
                  onClick={() => setIndex(selected - 1)}
                >
                  較新
                </button>
                <button
                  className={`outline-button ${replayButtonStyle}`}
                  disabled={selected >= list.length - 1}
                  onClick={() => setIndex(selected + 1)}
                >
                  較早
                </button>
              </div>
            </>
          ) : (
            <p className={`empty ${emptyMessageStyle}`}>尚無可檢視的事件</p>
          )}
          <p className={`analysis-note ${analysisNoteStyle}`}>
            回放呈現提交與評測事件。現有匯出資料未包含逐次程式碼版本。
          </p>
        </div>
      </div>
    </Panel>
  )
}
export function LearningDetail({ feature, scope }: { feature: DetailFeature; scope: Scope }) {
  const [result, setResult] = useState<any>(null),
    [error, setError] = useState(''),
    [threshold, setThreshold] = usePageState('threshold', 40)
  const { role, courseId, studentId } = scope
  useEffect(() => {
    if ((role === 'student' && (!courseId || !studentId)) || (feature === 'replay' && role === 'teacher'))
      return
    const ctrl = new AbortController()

    const q = { role, courseId, studentId }
    const paths =
      feature === 'solve'
        ? ['analytics/participation', 'advanced/overview', 'behavior/errors']
        : feature === 'replay'
          ? ['behavior/errors']
          : feature === 'weakchapters'
            ? ['analytics/participation']
            : ['advanced/overview']
    Promise.all(paths.map((path) => getData(path, q, ctrl.signal)))
      .then((r) => {
        if (!ctrl.signal.aborted) setResult(r)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError('分析資料載入失敗，請重新開啟此頁。')
      })
    return () => ctrl.abort()
  }, [feature, role, courseId, studentId])
  if (feature === 'replay' && role === 'teacher')
    return (
      <Panel title="請選擇要檢視的學生">
        <p className={`empty ${emptyMessageStyle}`}>
          請由上方選擇課程與學生，查看該生逐筆提交事件。教師端會保留目前的分析頁面。
        </p>
      </Panel>
    )
  if (error) return <div className={`notice error ${noticeStyle}`}>{error}</div>
  if (!result)
    return (
      <Panel title="正在讀取分析結果">
        <p className={`empty ${emptyMessageStyle}`}>請稍候。</p>
      </Panel>
    )
  if (feature === 'replay')
    return <Replay rows={result[0].timeline ?? []} profile={{ courseId, studentId }} />
  if (feature === 'solve') {
    const students = result[0].students ?? [],
      features = result[1].features ?? [],
      e = result[2].summary
    const sum = (rows: any[], field: string) =>
      rows.reduce((total: number, r: any) => total + Number(r[field] ?? 0), 0)
    const p =
      role === 'student'
        ? students[0]
        : {
            attempted: sum(students, 'attempted'),
            required: sum(students, 'required'),
            passed: sum(students, 'passed'),
          }
    const a =
      role === 'student'
        ? features[0]
        : {
            avg_attempts: p?.attempted ? e?.submissions / p.attempted : null,
            repeat_problems: sum(features, 'repeat_problems'),
          }
    return (
      <>
        <div className={`metrics student-metrics ${studentMetricGridStyle}`}>
          <Stat
            label="曾作答題目"
            value={n(p?.attempted)}
            detail={role === 'student' ? '不重複題目數' : '學生題目組合數'}
          />
          <Stat label="已通過題目" value={n(p?.passed)} detail="至少一次明確全部通過" />
          <Stat
            label="平均提交次數"
            value={p?.attempted ? n(a?.avg_attempts) : '—'}
            detail="每個曾作答題目"
          />
          <Stat
            label="明確評測通過率"
            value={e?.judged > 0 ? pct(100 - e.error_rate) : '—'}
            detail="通過 ÷ 明確評測"
          />
        </div>
        <div className="detail-two grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-[12px] items-start tablet:grid-cols-1">
          <Panel title="評測狀態分布">
            <div className="bars grid gap-4.5 desktop:gap-[9px]">
              {(result[2].categories ?? []).map((r: any) => (
                <div className={`bar-row ${barRowStyle}`} key={r.name}>
                  <span className={barLabelStyle}>{r.name}</span>
                  <div className={`bar-track ${barTrackStyle}`}>
                    <RateFill value={e?.submissions ? (100 * r.count) / e.submissions : 0} />
                  </div>
                  <strong className={barValueStyle}>{n(r.count)}</strong>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="解題完成概況">
            <div className="detail-list grid gap-[9px] text-[13px]">
              {[
                ['應完成題目', p?.required],
                ['尚未作答', p ? p.required - p.attempted : null],
                ['已作答但尚未通過', p ? p.attempted - p.passed : null],
                ['反覆失敗且未通過題目', a?.repeat_problems],
                ['錯誤修正率', pct(e?.repair_rate)],
              ].map(([label, value]) => (
                <div
                  className="flex justify-between items-center gap-2 [border-bottom:1px_solid_#ece7f0] py-[7px] px-0 teacher:border-night-border"
                  key={String(label)}
                >
                  <span>{label}</span>
                  <strong>{typeof value === 'string' ? value : n(value as number | null)}</strong>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </>
    )
  }
  if (feature === 'weakchapters') {
    const all = (result[0].chapters ?? [])
        .filter((r: any) => r.completion_rate != null)
        .sort((a: any, b: any) => a.completion_rate - b.completion_rate),
      rows = all.filter((r: any) => r.completion_rate < threshold)
    return (
      <>
        <Panel title="待加強章節" desc="依有效章節完成率，由低至高排列。">
          <div className="tool-row compact-threshold flex gap-2 items-center flex-wrap min-w-0 justify-between compact:w-full tablet:w-full tablet:flex tablet:flex-wrap">
            <label className="flex items-center gap-[7px] text-[13px]">
              完成率低於{' '}
              <select
                className={toolSelectStyle}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
              >
                {[25, 40, 50, 60, 80, 100].map((v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ))}
              </select>
            </label>
            <span className="text-[12px] text-[#83758e] teacher:text-night-muted">
              {rows.length} / {all.length} 個有效章節
            </span>
          </div>
          <div className="table-scroll bounded-table">
            <table>
              <thead>
                <tr>
                  <th>章節</th>
                  <th>應完成組合</th>
                  <th>已作答</th>
                  <th>已通過</th>
                  <th>完成率</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r: any) => (
                  <tr key={r.unit_id + ':' + r.chapter_id}>
                    <td>{r.chapter_name}</td>
                    <td>{n(r.expected)}</td>
                    <td>{n(r.attempted)}</td>
                    <td>{n(r.passed)}</td>
                    <td>
                      <div className="rate-cell flex items-center gap-[8px] min-w-[108px] compact:min-w-[85px] whitespace-nowrap text-[12px] tabular-nums">
                        <div className={`tiny-track ${tinyTrackStyle}`}>
                          <RateFill value={r.completion_rate} />
                        </div>
                        <span>{pct(r.completion_rate)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className={`empty ${emptyMessageStyle}`}>目前無符合門檻的有效章節。</p>}
          </div>
        </Panel>
      </>
    )
  }
  const a = result[0],
    rows = (a.recommendations ?? []).filter((r: any) => r.attempts > 0),
    repeat = a.features?.[0]?.repeat_problems
  return (
    <Panel
      title="卡關題目"
      desc={
        '反覆失敗（至少 3 次）且未通過共 ' + n(repeat) + ' 題；下表呈現已匯出推薦清單中曾作答且未通過的題目。'
      }
    >
      <div className="table-scroll bounded-table">
        <table>
          <thead>
            <tr>
              <th>題目</th>
              <th>章節</th>
              <th>提交次數</th>
              <th>失敗次數</th>
              <th>建議</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: any) => (
              <tr key={r.unit_id + ':' + r.pid}>
                <td>{r.problem_name || '題目 ' + r.pid}</td>
                <td>{r.chapter}</td>
                <td>{n(r.attempts)}</td>
                <td>{n(r.failures)}</td>
                <td>{r.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className={`empty ${emptyMessageStyle}`}>推薦清單中沒有曾作答且未通過的題目。</p>}
      </div>
    </Panel>
  )
}
