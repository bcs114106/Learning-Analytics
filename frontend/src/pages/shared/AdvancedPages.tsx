import { courseName } from '@/components/common/courseName'
import { usePageState } from '@/context/usePageState'
import { RateFill, Distribution } from '@/components/charts/AnalyticsCharts'
import { ArrowUpRight } from 'lucide-react'
import {
  scopeBadgeStyle,
  barTrackStyle,
  metricCardStyle,
  metricValueStyle,
  metricDetailStyle,
  emptyMessageStyle,
  outlineButtonStyle,
  mutedTextStyle,
  metricGridStyle,
  choicePanelStyle,
} from '@/components/common/styles'
import type { Scope } from '@/types/user'
import { Panel } from '@/components/common/Panel'
import { useEffect, useState } from 'react'
import { getData } from '@/api/client'
import { getContext, askAssistant } from '@/api/aiAgentApi'
import { localAnswer } from '@/features/ai-assistant/localAnswer'
import { ProblemReader, type RecommendedProblem } from '@/components/common/ProblemReader'

const candidateRowStyle =
  'grid grid-cols-[58px_minmax(50px,1fr)_70px] gap-2.5 items-center my-[9px] mx-0 text-[12px]'
const scatterAxisStyle = 'text-[12px] text-[#777] teacher:text-[#c7b9db]'
const recommendationTextStyle =
  'text-[13px] text-[#67616e] my-2.5 mx-0 wrap-anywhere ' +
  'teacher:text-[#c7b9d8] desktop:my-[5px] desktop:mx-0'
const factCardStyle =
  'flex-[1_1_82px] flex flex-col gap-[5px] bg-[#f0eaf8] rounded-[7px] p-2 min-w-0 ' + 'teacher:bg-[#382b4b]'
const factLabelStyle = 'text-[11px] text-[#77698a] leading-[1.35] teacher:text-[#c5b6d7]'
const factValueStyle = 'text-[17px] text-[#594675] tabular-nums teacher:text-[#eadcff]'
const reportButtonStyle = outlineButtonStyle + ' tablet:flex-[1_1_130px]'

export type AdvancedFeature = 'clustering' | 'diagnosis' | 'recommendation' | 'report'
const n = (v: any) => (v == null ? '—' : Number(v).toLocaleString('zh-TW', { maximumFractionDigits: 2 }))
const pc = (v: any) => (v == null ? '—' : n(v) + '%')
const keys = [
  ['attempt_rate', '作答率'],
  ['completion_rate', '完成率'],
  ['avg_attempts', '平均提交'],
  ['error_rate', '錯誤率'],
  ['active_days', '活躍天數'],
]
const colors = ['#8e74b7', '#db9ab1', '#d7b56d', '#82b5a4', '#91a3ce', '#c2a48b']
function fmt(k: string, v: any) {
  return k.endsWith('_rate') ? pc(v) : n(v)
}
function Table({ headers, rows }: { headers: string[]; rows: any[][] }) {
  return (
    <div className="table-scroll bounded-table">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className={`empty ${emptyMessageStyle}`}>目前沒有符合條件的紀錄。</p>}
    </div>
  )
}
function Cluster({ d, role }: { d: any; role: Scope['role'] }) {
  const c = d.clustering,
    map = new Map<string, string>(c.assignments.map((r: any) => [r.unit_id + ':' + r.student_id, r.group]))
  const [group, setGroup] = usePageState('group', '')
  const groups = c.groups as any[]
  return (
    <>
      <div className={`metrics ${metricGridStyle}`}>
        <article className={`metric lavender ${metricCardStyle}`}>
          <span className="teacher:text-[#cfc2df] teacher:text-[13px]">納入分群樣本</span>
          <strong className={metricValueStyle}>{n(c.sample_count)}</strong>
          <small className={metricDetailStyle}>有作答及明確評測的修課紀錄</small>
        </article>
        <article className={`metric rose ${metricCardStyle}`}>
          <span className="teacher:text-[#cfc2df] teacher:text-[13px]">最佳 K</span>
          <strong className={metricValueStyle}>{n(c.selected_k)}</strong>
          <small className={metricDetailStyle}>依候選 K 的 Silhouette 最大值選擇</small>
        </article>
        <article className={`metric sand ${metricCardStyle}`}>
          <span className="teacher:text-[#cfc2df] teacher:text-[13px]">
            {role === 'student' ? '個人所屬群組' : '未納入有效分群'}
          </span>
          <strong className={metricValueStyle}>
            {role === 'student' ? c.personal_group : n(d.features.length - c.sample_count)}
          </strong>
          <small className={metricDetailStyle}>
            {role === 'student' ? '以所選課程群組比較' : '無作答或評測資料不足'}
          </small>
        </article>
      </div>
      <Panel
        title="分群特徵"
        desc="StandardScaler 標準化 · K-means · random_state=42 · Elbow 與 Silhouette 評估"
      >
        <div
          className={
            'cluster-groups grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3 ' +
            'tablet:grid-cols-[repeat(auto-fit,minmax(min(190px,100%),1fr))] ' +
            'phone:grid-cols-1 phone:gap-3'
          }
        >
          {groups.map((g, i) => (
            <div
              className="cluster-card bg-[#f8f7fb] [border:1px_solid_#e9e4f2] rounded-[14px] p-4 min-w-0 teacher:bg-[#2d243c] teacher:border-[#473953]"
              key={g.group}
            >
              <h3 className="text-[14px] mt-0 mb-3 mx-0 teacher:text-[#e4d5fa]">
                <i
                  className="inline-block w-2.5 h-2.5 rounded-[50%] mr-2"
                  style={{ background: colors[i] }}
                />
                {g.group} · {g.count} 人次
              </h3>
              {keys.map(([k, label]) => (
                <div
                  className="split-row flex justify-between text-[#625c6c] py-1.5 px-0 text-[12px] teacher:text-[#c8b9db]"
                  key={k}
                >
                  <span>{label}</span>
                  <b>{fmt(k, g[k])}</b>
                </div>
              ))}
            </div>
          ))}
        </div>
        {!groups.length && <p className={`empty ${emptyMessageStyle}`}>有效樣本或差異不足，暫無分群結果。</p>}
      </Panel>
      <Panel title="K 值評估" desc="SSE 越低代表群內距離越小；Silhouette 越接近 1，群組區隔越清楚。">
        <div className="k-charts grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5 mb-5 phone:grid-cols-1 phone:gap-3">
          {[
            ['inertia', 'Elbow · SSE'],
            ['silhouette', 'Silhouette'],
          ].map(([key, label]) => (
            <div key={key}>
              <h3 className="text-[14px] mt-0 mb-[13px] mx-0">{label}</h3>
              {c.candidates
                .filter((r: any) => r[key] != null)
                .map((r: any) => (
                  <div className={`k-row ${candidateRowStyle}`} key={r.k}>
                    <span>K={r.k}</span>
                    <div className={`bar-track ${barTrackStyle}`}>
                      <RateFill
                        value={Math.max(
                          0,
                          (100 * r[key]) / Math.max(0.001, ...c.candidates.map((x: any) => x[key] ?? 0)),
                        )}
                      />
                    </div>
                    <b className="text-right tabular-nums">{n(r[key])}</b>
                  </div>
                ))}
            </div>
          ))}
        </div>
        <Table
          headers={['K', 'SSE（Inertia）', 'Silhouette', '結果']}
          rows={c.candidates.map((r: any) => [
            r.k,
            n(r.inertia),
            r.silhouette ?? '不適用',
            r.k === c.selected_k ? '採用' : '',
          ])}
        />
      </Panel>
      {role === 'teacher' && (
        <>
          <Panel title="學習行為分布" desc="橫軸作答率、縱軸完成率，每個點代表一筆修課紀錄。">
            <div className="scatter max-w-[800px] my-0 mx-auto text-center">
              <span className={`scatter-y ${scatterAxisStyle}`}>完成率</span>
              <Distribution
                title="學生作答率與完成率散布圖"
                points={d.features
                  .filter((r: any) => r.attempted && r.judged)
                  .map((r: any) => {
                    const group = map.get(r.unit_id + ':' + r.student_id)
                    return {
                      x: r.attempt_rate || 0,
                      y: r.completion_rate || 0,
                      fill: colors[groups.findIndex((g) => g.group === group)] || '#aaa',
                      label:
                        r.student_id +
                        ' · ' +
                        (group ?? '未分群') +
                        ' · 作答率 ' +
                        n(r.attempt_rate) +
                        '% · 完成率 ' +
                        n(r.completion_rate) +
                        '%',
                    }
                  })}
              />
              <span className={`scatter-x ${scatterAxisStyle}`}>作答率</span>
            </div>
          </Panel>
          <Panel title="群組學生名單">
            <select
              className={
                '[border:1px_solid_#ded9e5] rounded-[9px] py-2.5 px-3 bg-white text-[#2b2635] ' +
                '[font-family:inherit] max-w-full tablet:text-[16px] tablet:max-w-full ' +
                'teacher:bg-night-field teacher:text-night-text teacher:border-[#534363] teacher:[color-scheme:dark] ' +
                'desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] desktop:text-[12px]'
              }
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              <option value="">全部群組</option>
              {[...new Set(c.assignments.map((r: any) => String(r.group)))].map((g) => (
                <option key={String(g)} value={String(g)}>
                  {String(g)}
                </option>
              ))}
            </select>
            <Table
              headers={['課程', '學生 ID', '群組', ...keys.map((k) => k[1])]}
              rows={d.features
                .filter((r: any) => !group || map.get(r.unit_id + ':' + r.student_id) === group)
                .map((r: any) => [
                  courseName(r.course_name),
                  r.student_id,
                  map.get(r.unit_id + ':' + r.student_id),
                  ...keys.map(([k]) => fmt(k, r[k])),
                ])}
            />
          </Panel>
        </>
      )}
    </>
  )
}
function Diagnose({ d, role }: { d: any; role: Scope['role'] }) {
  const [limits, setLimits] = usePageState('limits', { completion: 40, error: 50, active: 3, repeat: 3 })
  function flags(r: any) {
    const f: string[] = []
    if (!r.required) return f
    if (!r.attempted) f.push('尚無作答紀錄')
    else {
      if (r.completion_rate < limits.completion) f.push('完成率偏低')
      if (r.judged >= 5 && r.error_rate >= limits.error) f.push('錯誤率偏高')
      if (r.active_days <= limits.active) f.push('活躍天數偏少')
      if (r.repeat_problems >= limits.repeat) f.push('多題反覆失敗')
    }
    if (r.overdue) f.push('存在逾期未提交題目')
    return f
  }
  const rows = d.features
    .map((r: any) => ({ ...r, flags: flags(r) }))
    .filter((r: any) => r.flags.length)
    .sort((a: any, b: any) => b.flags.length - a.flags.length)
  const advice: Record<string, string> = {
    尚無作答紀錄: '先完成入門章節的一道題目，建立學習起點。',
    完成率偏低: '優先完成較弱章節並逐步增加通過題數。',
    錯誤率偏高: '查看評測回饋，分類錯誤後再重試。',
    活躍天數偏少: '安排固定練習日，避免集中在單次長時間練習。',
    多題反覆失敗: '依錯誤類型檢查程式邏輯，必要時尋求提示。',
    存在逾期未提交題目: '先檢視有期限的未完成題目並安排補練。',
  }
  return (
    <>
      <Panel title="診斷條件" desc="可即時調整門檻；結果為課程學習提醒，須依資料涵蓋期間判讀。">
        <div className="thresholds grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3.5 mb-4 tablet:grid-cols-2 tablet:gap-3">
          {(
            [
              ['completion', '完成率低於（%）', 100],
              ['error', '錯誤率至少（%）', 100],
              ['active', '活躍天數至多', 365],
              ['repeat', '反覆失敗未通過題數至少', 100],
            ] as const
          ).map(([k, label, max]) => (
            <label
              className="flex flex-col gap-2 text-[13px] text-[#696473] tablet:min-w-0 tablet:leading-[1.5] teacher:text-[#c7badb]"
              key={k}
            >
              {label}
              <input
                className={
                  'desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] desktop:text-[12px] ' +
                  '[border:1px_solid_#ded9e5] rounded-[9px] py-2.5 px-3 bg-white text-[#2b2635] ' +
                  '[font-family:inherit] max-w-full tablet:text-[16px] tablet:max-w-full tablet:w-full tablet:min-w-0 ' +
                  'teacher:bg-night-field teacher:text-night-text teacher:border-[#534363] teacher:[color-scheme:dark]'
                }
                type="number"
                min={k === 'repeat' ? 1 : 0}
                max={max}
                value={limits[k]}
                onChange={(e) =>
                  setLimits({
                    ...limits,
                    [k]: Math.min(max, Math.max(k === 'repeat' ? 1 : 0, Number(e.target.value))),
                  })
                }
              />
            </label>
          ))}
        </div>
        <button
          className={`outline-button ${outlineButtonStyle}`}
          onClick={() => setLimits({ completion: 40, error: 50, active: 3, repeat: 3 })}
        >
          恢復預設
        </button>
        <p className={`muted ${mutedTextStyle}`}>
          錯誤率須至少 5 筆明確評測；反覆失敗指同題明確失敗至少 3 次且尚未通過。
        </p>
      </Panel>
      <div className={`metrics ${metricGridStyle}`}>
        <article className={`metric lavender ${metricCardStyle}`}>
          <span className="teacher:text-[#cfc2df] teacher:text-[13px]">分析修課紀錄</span>
          <strong className={metricValueStyle}>{d.features.length}</strong>
        </article>
        <article className={`metric rose ${metricCardStyle}`}>
          <span className="teacher:text-[#cfc2df] teacher:text-[13px]">
            {role === 'teacher' ? '需關注人次' : '需改善項目'}
          </span>
          <strong className={metricValueStyle}>
            {role === 'teacher' ? rows.length : rows[0]?.flags.length || 0}
          </strong>
        </article>
      </div>
      <Panel title={role === 'student' ? '個人學習診斷' : '教師關注名單'}>
        {role === 'student' ? (
          rows.length ? (
            rows[0].flags.map((f: string) => (
              <div
                className="advice py-3.5 px-4 rounded-[12px] bg-[#f6f3fb] my-2.5 mx-0 teacher:bg-[#352846]"
                key={f}
              >
                <b className="text-[14px]">{f}</b>
                <p className="my-1.5 mx-0 text-[#686273] text-[13px] teacher:text-[#c7b9d8]">{advice[f]}</p>
              </div>
            ))
          ) : (
            <p>目前未觸發診斷條件。</p>
          )
        ) : (
          <Table
            headers={['課程', '學生 ID', '完成率', '錯誤率', '活躍天數', '診斷原因']}
            rows={rows.map((r: any) => [
              courseName(r.course_name),
              r.student_id,
              pc(r.completion_rate),
              pc(r.error_rate),
              r.active_days,
              r.flags.join('、'),
            ])}
          />
        )}
      </Panel>
    </>
  )
}
function Recs({ d, role }: { d: any; role: Scope['role'] }) {
  const [selectedId, setSelectedId] = usePageState('problem', '')
  const recommendations = (d.recommendations ?? []) as RecommendedProblem[]
  const selected = recommendations.find((r) => r.unit_id + ':' + r.pid === selectedId)
  return (
    <Panel
      title={role === 'student' ? '推薦練習題目' : '建議優先檢視題目'}
      desc={
        role === 'student'
          ? '由尚未通過題目中排序，優先處理反覆失敗及較弱章節。'
          : '依至少五名學生有明確評測的題目，按期間通過率排序。'
      }
    >
      <div className="recommendation-grid grid grid-cols-[repeat(auto-fit,minmax(min(100%,350px),1fr))] gap-[12px] small:grid-cols-[1fr]">
        {recommendations.map((r, i) => (
          <article
            className={
              'rec-card compact-rec-card [border:1px_solid_#e8e4ee] rounded-[12px] p-3.5 flex flex-col min-w-0 m-0 ' +
              'gap-[9px] bg-[#fbf9fe] teacher:border-[#514363] teacher:bg-[#2b233b] ' +
              'small:gap-2'
            }
            key={r.unit_id + ':' + r.pid}
          >
            <div className="rec-header flex items-center gap-2.5 justify-between tablet:flex-wrap tablet:items-start">
              <div className="flex items-center gap-2.5 justify-between tablet:min-w-0 tablet:justify-start">
                <span className="rec-index inline-grid place-items-center w-[27px] h-[27px] bg-[#eee8f7] text-[#7560a0] rounded-[9px] shrink-0 teacher:bg-[#493660] teacher:text-[#e1cbff]">
                  {i + 1}
                </span>
                <b className="wrap-anywhere">{r.problem_name || '題目 ' + r.pid}</b>
              </div>
              <span className={`scope-label ${scopeBadgeStyle}`}>題目 {r.pid}</span>
            </div>
            <p className={`rec-chapter ${recommendationTextStyle}`}>{r.chapter || '章節資料'}</p>
            <div className="rec-facts flex gap-1.5 flex-wrap">
              <div className={factCardStyle}>
                <span className={factLabelStyle}>期間通過率</span>
                <strong className={factValueStyle}>{pc(r.pass_rate)}</strong>
              </div>
              <div className={factCardStyle}>
                <span className={factLabelStyle}>明確評測學生</span>
                <strong className={factValueStyle}>{n(r.assessed)}</strong>
              </div>
              {role === 'student' && (
                <div className={factCardStyle}>
                  <span className={factLabelStyle}>本人失敗 / 提交</span>
                  <strong className={factValueStyle}>
                    {n(r.failures)} / {n(r.attempts)}
                  </strong>
                </div>
              )}
            </div>
            <p className={`rec-reason ${recommendationTextStyle}`}>{r.reason}</p>
            <button
              className={
                'outline-button rec-open text-[13px] [border:1px_solid_#e5ddee] bg-white text-[#765e9f] rounded-[8px] ' +
                'py-2 px-[13px] font-[650] flex items-center justify-between text-left gap-1.5 w-full mt-auto ' +
                'hover:bg-[#f1ebf8] tablet:min-h-11 teacher:bg-[#2c243c] teacher:border-[#58466e] teacher:text-[#d7c3fb] ' +
                'teacher:hover:bg-[#44345c] teacher:hover:text-white'
              }
              type="button"
              onClick={() => setSelectedId(r.unit_id + ':' + r.pid)}
            >
              查看題目內容 <ArrowUpRight size={16} />
            </button>
          </article>
        ))}
      </div>
      {!recommendations.length && <p className={`empty ${emptyMessageStyle}`}>沒有符合推薦條件的題目。</p>}
      {selected && <ProblemReader problem={selected} onClose={() => setSelectedId('')} />}
    </Panel>
  )
}
const escapeHtml = (v: any) =>
  String(v ?? '—').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )
function Report({ scope, d }: { scope: Scope; d: any }) {
  const [ctx, setCtx] = useState<any>(null),
    [error, setError] = useState(''),
    [ai, setAi] = usePageState('reportSummary', ''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    const ctrl = new AbortController()
    getContext({ role: scope.role, studentId: scope.studentId, courseId: scope.courseId }, ctrl.signal)
      .then(setCtx)
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(String(e.message))
      })
    return () => ctrl.abort()
  }, [scope.role, scope.courseId, scope.studentId])
  if (!ctx) return <Panel title={error || '載入報告資料中…'} />
  const title = scope.role === 'teacher' ? '班級學習分析報告' : '個人學習分析報告'
  const vals = [
    ['完成率', pc(ctx.participation.completion_rate)],
    ['首次通過率（課程）', pc(ctx.difficulty.first_pass_rate)],
    ['錯誤率', pc(ctx.errors.error_rate)],
    ['平均活躍天數', n(ctx.habits.average_active_days)],
    ['逾期未提交', n(ctx.deadlines.overdue)],
    ['關注修課紀錄', n(ctx.diagnosis.count)],
    ['分群 K', n(ctx.clustering.selected_k)],
  ]
  const advice = ai || localAnswer('提供改善建議', ctx, scope.role)
  function download() {
    const body =
      '<h1>' +
      escapeHtml(title) +
      '</h1><p>' +
      escapeHtml(scope.courseId ? '課程 ' + scope.courseId : '全部 OOP 課程') +
      ' ' +
      escapeHtml(scope.studentId ? '學生 ' + scope.studentId : '') +
      '</p><table>' +
      vals.map(([k, v]) => '<tr><th>' + escapeHtml(k) + '</th><td>' + escapeHtml(v) + '</td></tr>').join('') +
      '</table><h2>章節完成情況</h2><table>' +
      ctx.participation.chapters
        .map(
          (r: any) =>
            '<tr><td>' +
            escapeHtml(r.chapter_name) +
            '</td><td>' +
            escapeHtml(pc(r.completion_rate)) +
            '</td></tr>',
        )
        .join('') +
      '</table><h2>診斷及改善建議</h2><pre>' +
      escapeHtml(advice) +
      '</pre><h2>推薦題目</h2><ul>' +
      d.recommendations
        .map((r: any) => '<li>' + escapeHtml(r.problem_name) + '：' + escapeHtml(r.reason) + '</li>')
        .join('') +
      '</ul>'
    const url = URL.createObjectURL(
      new Blob(
        [
          '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>' +
            title +
            '</title><style>body{font:16px system-ui;max-width:900px;margin:40px auto;padding:20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:10px;text-align:left}pre{white-space:pre-wrap;font:inherit}h1,h2{color:#66528b}</style>' +
            body +
            '</html>',
        ],
        { type: 'text/html;charset=utf-8' },
      ),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = title + '.html'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <>
      <div className="report-actions flex gap-[9px] flex-wrap mt-0 mb-4.5 mx-0 tablet:gap-2">
        <button className={`outline-button ${reportButtonStyle}`} onClick={download}>
          下載 HTML 報告
        </button>
        <button className={`outline-button ${reportButtonStyle}`} onClick={() => window.print()}>
          列印／另存 PDF
        </button>
        <button
          className={
            'primary-button bg-lavender text-white [border:0] rounded-[10px] py-[11px] px-3.5 ' +
            '[font-family:inherit] text-[13px] cursor-pointer ' +
            'hover:bg-[#66518f] disabled:opacity-50 disabled:[cursor:default] ' +
            'tablet:min-h-11 tablet:flex-[1_1_130px] teacher:bg-[#765aa9] teacher:text-white ' +
            'teacher:hover:bg-[#a48ad7] teacher:hover:text-[#20182e]'
          }
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              const r = await askAssistant('依據分析資料產生報告摘要與具體改善建議', ctx, scope.role)
              setAi((r.ai ? 'AI 摘要：' : '規則摘要：') + '\n' + r.answer)
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? '產生中…' : '產生 AI 摘要'}
        </button>
      </div>
      <div className="report-print">
        <Panel
          title={title}
          desc={
            scope.courseId
              ? '課程 ' + scope.courseId + (scope.studentId ? ' · 學生 ' + scope.studentId : '')
              : '全部 OOP 課程'
          }
        >
          <div className="report-grid grid grid-cols-[repeat(auto-fit,minmax(145px,1fr))] gap-3 compact:grid-cols-[repeat(2,1fr)] tablet:grid-cols-2 desktop:gap-2">
            {vals.map(([k, v]) => (
              <div
                className="bg-[#f5f1fa] rounded-[12px] p-[15px] flex flex-col gap-2 min-w-0 phone:p-3 teacher:bg-[#372b49]"
                key={k}
              >
                <span className="text-[12px] text-[#716781] teacher:text-[#c7b9d8]">{k}</span>
                <strong className="text-[24px] phone:text-[20px] teacher:text-[#e1cdfd]">{v}</strong>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="章節完成情況">
          <div className="report-chart mb-4.5">
            {ctx.participation.chapters.slice(0, 10).map((r: any, i: number) => (
              <div className={`k-row ${candidateRowStyle}`} key={i}>
                <span>{r.chapter_name}</span>
                <div className={`bar-track ${barTrackStyle}`}>
                  <RateFill value={r.completion_rate || 0} />
                </div>
                <b className="text-right tabular-nums">{pc(r.completion_rate)}</b>
              </div>
            ))}
          </div>
          <Table
            headers={['章節', '應完成', '已通過', '完成率']}
            rows={ctx.participation.chapters.map((r: any) => [
              r.chapter_name,
              r.expected,
              r.passed,
              pc(r.completion_rate),
            ])}
          />
        </Panel>
        <Panel title="診斷及改善建議">
          <p className="assistant-text whitespace-pre-wrap leading-[1.8]">{advice}</p>
        </Panel>
        <Recs d={d} role={scope.role} />
      </div>
    </>
  )
}
export function AdvancedPage({ feature, ...scope }: { feature: AdvancedFeature } & Scope) {
  const [d, setD] = useState<any>(null),
    [error, setError] = useState('')
  const allowed = scope.role === 'teacher' || !!(scope.courseId && scope.studentId)
  useEffect(() => {
    if (!allowed) return
    const ctrl = new AbortController()
    getData(
      'advanced/overview',
      { role: scope.role, studentId: scope.studentId, courseId: scope.courseId },
      ctrl.signal,
    )
      .then((x) => {
        if (!ctrl.signal.aborted) setD(x)
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(e.message)
      })
    return () => ctrl.abort()
  }, [scope.role, scope.courseId, scope.studentId, allowed])
  if (!allowed) return <Panel title="請先選擇課程與學生" />
  if (error) return <Panel title={error} desc="請確認已產生完整分析資料。" />
  if (!d)
    return (
      <section className={`panel choose-panel ${choicePanelStyle}`}>
        <h2>載入分析結果中…</h2>
      </section>
    )
  return feature === 'clustering' ? (
    <Cluster d={d} role={scope.role} />
  ) : feature === 'diagnosis' ? (
    <Diagnose d={d} role={scope.role} />
  ) : feature === 'recommendation' ? (
    <Recs d={d} role={scope.role} />
  ) : (
    <Report key={scope.courseId + ':' + scope.studentId} d={d} scope={scope} />
  )
}
