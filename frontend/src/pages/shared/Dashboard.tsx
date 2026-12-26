import { courseName } from '@/components/common/courseName'
import { ArrowRight } from 'lucide-react'
import { RateFill } from '@/components/charts/AnalyticsCharts'
import {
  barTrackStyle,
  emptyMessageStyle,
  panelHeadingStyle,
  panelDescriptionStyle,
  noticeStyle,
  barRowStyle,
  barLabelStyle,
  barValueStyle,
} from '@/components/common/styles'
import type { Scope } from '@/types/user'
import { EmptyState as Empty } from '@/components/common/EmptyState'
import { getData } from '@/api/client'
import type { Course } from '@/types/user'
import type { Overview, StudentOverview as Personal } from '@/types/analytics'
import { Ring, WeekChart, ChapterChart, ErrorChart } from '@/components/charts/DashboardCharts'
import { useEffect, useState, type ReactNode } from 'react'

const dashboardNoteStyle =
  'text-[12px] text-[#85768e] leading-[1.6] my-3 mx-0 ' +
  'teacher:text-[#c2b4d7] desktop:my-1 desktop:mx-0 desktop:text-[11px]'

type Section = { name: string; path: string; cohort?: boolean }
const sections: Section[] = [
  { name: 'participation', path: 'analytics/participation' },
  { name: 'difficulty', path: 'analytics/difficulty' },
  { name: 'errors', path: 'behavior/errors' },
  { name: 'habits', path: 'behavior/habits' },
  { name: 'deadlines', path: 'behavior/deadlines' },
  { name: 'progress', path: 'behavior/progress' },
]
const fmt = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('zh-TW', { maximumFractionDigits: 1 })
const pct = (v: number | null | undefined) => (v == null ? '—' : fmt(v) + '%')
const ratio = (n: number | undefined, d: number | undefined) =>
  n != null && d != null && d > 0 ? (100 * n) / d : null
type State = { key: string; data: Record<string, any>; errors: string[]; loading: boolean }
function Panel({
  title,
  desc,
  children,
  extra = '',
  action,
}: {
  title: string
  desc?: string
  children: ReactNode
  extra?: string
  action?: () => void
}) {
  return (
    <section
      className={
        'bg-white [border:1px_solid_#ebe8f1] rounded-[15px] p-6 ' +
        '[box-shadow:0_3px_12px_#3d305006] min-w-0 h-full ' +
        'compact:p-[17px] tablet:p-[17px] tablet:max-w-full ' +
        'phone:p-3.5 phone:rounded-[13px] teacher:bg-night-panel teacher:border-night-border ' +
        'teacher:[box-shadow:0_3px_12px_#100b2114] desktop:py-[13px] desktop:px-[15px] desktop:rounded-[11px]' +
        ' ' +
        ('panel dashboard-panel ' + extra)
      }
    >
      <div className={`panel-heading ${panelHeadingStyle}`}>
        <div className="min-w-0">
          <h2 className="tablet:text-[16px] desktop:text-[15px]">{title}</h2>
          {desc && <p className={panelDescriptionStyle}>{desc}</p>}
        </div>
        {action && (
          <button
            className="dash-link bg-transparent [border:0] text-[#7958a8] text-[12px] font-[650] py-1.5 px-0 whitespace-nowrap shrink-0 hover:underline teacher:text-[#cbb4f2]"
            onClick={action}
          >
            查看明細 <ArrowRight size={14} />
          </button>
        )}
      </div>
      {children}
    </section>
  )
}
type DashboardPage =
  'courses' | 'progress' | 'participation' | 'errors' | 'habits' | 'replay' | 'recommendation' | 'diagnosis'
export function Dashboard({
  role,
  courseId,
  studentId,
  overview,
  personal,
  courses,
  onNavigate,
}: {
  role: Scope['role']
  courseId: string
  studentId: string
  overview: Overview | null
  personal: Personal | null
  courses: Course[]
  onNavigate: (page: DashboardPage) => void
}) {
  const student = role === 'student',
    ready = !student || !!(courseId && studentId)
  const key = role + ':' + courseId + ':' + studentId
  const [state, setState] = useState<State>({ key: '', data: {}, errors: [], loading: true })
  useEffect(() => {
    if (!ready) return
    const ctrl = new AbortController()

    const requests: Section[] = student
      ? [
          ...sections.filter((x) => x.name !== 'difficulty'),
          { name: 'cohort', path: 'analytics/participation', cohort: true },
        ]
      : sections
    Promise.allSettled(
      requests.map(async (spec) => {
        const scope: Scope = {
          role: spec.cohort ? 'teacher' : role,
          courseId,
          studentId: spec.cohort ? '' : studentId,
        }
        const raw = await getData(spec.path, scope, ctrl.signal)
        // Keep only aggregate course data for comparison; never render another student's records.
        return [spec.name, spec.cohort ? { summary: raw.summary, chapters: raw.chapters } : raw] as const
      }),
    ).then((results) => {
      if (ctrl.signal.aborted) return
      const data: Record<string, any> = {},
        errors: string[] = []
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') data[r.value[0]] = r.value[1]
        else errors.push(requests[i].name)
      })
      setState({ key, data, errors, loading: false })
    })
    return () => ctrl.abort()
  }, [key, ready, student, role, courseId, studentId])
  if (!ready)
    return (
      <Panel title="請先設定個人檢視">
        <Empty text="由教師端選擇課程及學生後，即可查看個人學習儀表板。" />
      </Panel>
    )
  const active: State = state.key === key ? state : { key, data: {}, errors: [], loading: true }
  const d = active.data,
    p = d.participation?.summary,
    person = d.participation?.students?.[0],
    e = d.errors?.summary,
    dl = d.deadlines?.summary
  const classSummary = d.cohort?.summary
  const cohortAllowed = student && Number(classSummary?.applicable_enrollments || 0) >= 5
  const personalAttempt = ratio(person?.attempted, person?.required)
  const judgedPass = e?.judged > 0 ? 100 - e.error_rate : null
  const classRate = cohortAllowed ? classSummary.completion_rate : null
  const cards = student
    ? [
        {
          primaryLabel: '提交紀錄',
          primary: fmt(personal?.submissions),
          label: '明確評測通過率',
          value: judgedPass,
          detail: '明確評測 ' + fmt(e?.judged) + ' 次',
          tone: 'lavender',
        },
        {
          primaryLabel: '已通過題目',
          primary: fmt(person?.passed),
          label: '題目參考進度',
          value: p?.completion_rate,
          detail:
            '納入 ' + fmt(person?.required) + ' 題' + (cohortAllowed ? ' · 班級 ' + pct(classRate) : ''),
          tone: 'rose',
        },
        {
          primaryLabel: '曾作答題目',
          primary: fmt(person?.attempted),
          label: '作答覆蓋率',
          value: personalAttempt,
          detail: '課程題目 ' + fmt(personal?.total_problems),
          tone: 'sand',
        },
        {
          primaryLabel: '活躍天數',
          primary: fmt(d.habits?.summary?.average_active_days),
          label: '準時提交率',
          value: dl?.on_time_rate,
          detail: '操作紀錄 ' + fmt(personal?.actions) + ' 筆',
          tone: 'lavender',
        },
      ]
    : [
        {
          primaryLabel: '學生 ID 數',
          primary: fmt(overview?.total_students),
          label: '課程參與率',
          value: p?.participation_rate,
          detail: '修課紀錄 ' + fmt(overview?.total_enrollments),
          tone: 'lavender',
        },
        {
          primaryLabel: '課程題目數',
          primary: fmt(overview?.total_problems),
          label: '題目參考進度',
          value: p?.completion_rate,
          detail: '正式 OOP 課程 ' + fmt(overview?.total_courses) + ' 門',
          tone: 'rose',
        },
        {
          primaryLabel: '提交紀錄',
          primary: fmt(overview?.total_submissions),
          label: '首次通過率',
          value: d.difficulty?.summary?.first_pass_rate,
          detail: '首次確認通過 ÷ 已嘗試組合',
          tone: 'sand',
        },
        {
          primaryLabel: '操作紀錄',
          primary: fmt(overview?.total_actions),
          label: '準時提交率',
          value: dl?.on_time_rate,
          detail: '準時首次提交 ÷ 有效首次提交',
          tone: 'lavender',
        },
      ]
  const ranked = [...courses]
    .sort((a, b) => b.student_count - a.student_count)
    .filter((c) => !courseId || String(c.unit_id) === courseId)
    .slice(0, 6)
  const recent = (d.errors?.timeline ?? []).slice(0, 4)
  return (
    <div
      className={
        'dashboard [--dash-track:#eee9f6] [--dash-core:#fff] ' +
        '[--dash-grid:#eae4f1] [--dash-axis:#80728c] min-w-0 ' +
        'teacher:[--dash-track:#483958] teacher:[--dash-core:#2b233b] teacher:[--dash-grid:#44364f] ' +
        'teacher:[--dash-axis:#c3b3d7]'
      }
    >
      {active.loading ? (
        <p className={`dashboard-status ${dashboardNoteStyle}`} role="status">
          正在讀取分析結果…
        </p>
      ) : active.errors.length > 0 ? (
        <p className={`notice error ${noticeStyle}`}>部分分析結果尚未載入，已保留可取得的指標。</p>
      ) : null}
      <div className="dashboard-rings grid grid-cols-4 gap-[14px] mb-[18px] desktop:gap-[10px] desktop:mb-[10px] narrow:grid-cols-2 phone:gap-[9px]">
        {cards.map((card) => (
          <Ring key={card.primaryLabel} {...card} />
        ))}
      </div>
      <div
        className={
          'dashboard-primary grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] items-start gap-[16px] mb-[16px] ' +
          'desktop:grid-cols-[minmax(0,1.38fr)_minmax(0,1fr)] desktop:gap-[10px] desktop:mb-[10px] ' +
          'desktop:items-stretch tablet:grid-cols-1 phone:gap-[12px] phone:mb-[12px]'
        }
      >
        <Panel title="學習活動趨勢" desc="最近 10 週（含無提交週）" action={() => onNavigate('progress')}>
          <WeekChart weeks={d.progress?.weeks ?? []} />
        </Panel>
        <Panel
          title={student ? '章節練習進度' : '各章節完成情況'}
          desc={
            student
              ? cohortAllowed
                ? '個人與含本人之班級整體統計'
                : '班級有效樣本不足 5 人次時不顯示比較'
              : '依章節學生與題目組合計算'
          }
          action={() => onNavigate('participation')}
        >
          <ChapterChart
            rows={d.participation?.chapters ?? []}
            cohort={cohortAllowed ? (d.cohort?.chapters ?? []) : []}
            student={student}
          />
        </Panel>
      </div>
      <div
        className={
          'grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 mb-4 ' +
          '[align-items:start] medium:grid-cols-1 phone:gap-3 phone:mb-3 phone:grid-cols-1 ' +
          'desktop:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.85fr)] desktop:gap-2.5 desktop:mb-2 ' +
          'desktop:items-stretch notebook:grid-cols-2' +
          ' ' +
          ('dashboard-secondary ' + (student ? 'dashboard-personal-bottom' : ''))
        }
      >
        {student ? (
          <Panel title="最近提交紀錄" action={() => onNavigate('replay')}>
            <div className="table-scroll dash-recent">
              <table>
                <thead>
                  <tr>
                    <th>提交時間</th>
                    <th>題目</th>
                    <th>評測狀態</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((r: any, i: number) => (
                    <tr key={i}>
                      <td>{String(r.time).replace('T', ' ').slice(0, 16)}</td>
                      <td title={r.problem}>{r.problem}</td>
                      <td>
                        <span
                          className={
                            'text-[11px] py-[3px] px-[5px] rounded-[5px] bg-[#f8ebdb] text-[#87632b] whitespace-nowrap ' +
                            '[&.passed]:bg-[#e3f1e9] [&.passed]:text-[#33735a] ' +
                            'teacher:bg-[#49372e] teacher:text-[#f2d6a6] teacher:[&.passed]:bg-[#25473d] ' +
                            'teacher:[&.passed]:text-[#b7ead3]' +
                            ' ' +
                            ('dash-status-tag ' + (r.category === '全部通過' ? 'passed' : ''))
                          }
                        >
                          {r.category}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!recent.length && <p className={`empty ${emptyMessageStyle}`}>尚無具有效時間的提交紀錄。</p>}
            </div>
          </Panel>
        ) : (
          <Panel title="課程參與概況" desc="各課程不重複修課學生 ID 數" action={() => onNavigate('courses')}>
            <div className="bars grid gap-4.5 desktop:gap-[9px]">
              {ranked.map((c) => (
                <div className={`bar-row ${barRowStyle}`} key={c.unit_id}>
                  <span className={barLabelStyle} title={courseName(c.course_name)}>
                    {courseName(c.course_name)}
                  </span>
                  <div className={`bar-track ${barTrackStyle}`}>
                    <RateFill
                      value={(100 * c.student_count) / Math.max(1, ...ranked.map((x) => x.student_count))}
                    />
                  </div>
                  <strong className={barValueStyle}>{fmt(c.student_count)}</strong>
                </div>
              ))}
            </div>
          </Panel>
        )}
        <Panel title="錯誤類型分布" desc="明確失敗評測" action={() => onNavigate('errors')}>
          <ErrorChart categories={d.errors?.categories ?? []} />
        </Panel>
        <Panel
          title={student ? '下一步練習' : '教學關注重點'}
          action={() => onNavigate(student ? 'recommendation' : 'diagnosis')}
        >
          <div className="dashboard-habit-stats grid grid-cols-2 gap-[12px] desktop:gap-[7px] phone:gap-[8px]">
            {[
              ['反覆失敗組合', e?.repeat_failure_pairs],
              ['逾期未提交', dl?.overdue],
              ['錯誤修正率', pct(e?.repair_rate)],
              ['平均活躍天數', d.habits?.summary?.average_active_days],
            ].map(([label, v]) => (
              <div
                className="flex flex-col gap-[7px] bg-[#f6f2fa] min-w-0 rounded-[12px] p-3.5 teacher:bg-[#352746] phone:p-[11px] desktop:gap-1 desktop:p-2 desktop:rounded-[7px]"
                key={String(label)}
              >
                <span className="text-[12px] text-[#6c5c7e] teacher:text-[#c6b5d8] desktop:text-[11px]">
                  {label}
                </span>
                <strong className="text-[24px] text-[#6e5593] wrap-anywhere teacher:text-[#e0cafd] desktop:text-[19px]">
                  {typeof v === 'string' ? v : fmt(v as number | null | undefined)}
                </strong>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <p className={`dashboard-footnote ${dashboardNoteStyle}`}>
        「—」代表尚無足夠資料；百分比依各指標的有效分母計算。首頁顯示前 6 個有效章節，完整結果請查看明細。
      </p>
    </div>
  )
}
