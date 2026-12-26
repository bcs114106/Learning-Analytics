import { barTrackStyle } from '@/components/common/styles'
import { EmptyState as Empty } from '@/components/common/EmptyState'
import { RateFill, Donut, WeeklyTrend } from './AnalyticsCharts'

const chartSwatchStyle =
  'w-[9px] h-[9px] rounded-[50%] inline-block shrink-0 ' + '[&.purple]:bg-[#9875c5] [&.pink]:bg-[#d595b1]'

const fmt = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('zh-TW', { maximumFractionDigits: 1 })
const pct = (v: number | null | undefined) => (v == null ? '—' : fmt(v) + '%')
const bounds = (v: number | null | undefined) => (v == null ? 0 : Math.min(100, Math.max(0, v)))
const palette = ['#9875c5', '#d595b1', '#d1ac6f', '#82ae9c', '#a699d8', '#c5a28d']
export function Ring({
  label,
  value,
  detail,
  tone,
  primary,
  primaryLabel,
}: {
  label: string
  value: number | null | undefined
  detail: string
  tone: string
  primary: string
  primaryLabel: string
}) {
  const amount = bounds(value)
  return (
    <article
      className={
        '[border:1px_solid_#e8e2f0] rounded-[14px] bg-white px-[13px] min-h-[138px] ' +
        '[box-shadow:0_3px_12px_#3d305006] min-w-0 flex items-center gap-3 py-4 ' +
        '[justify-content:space-between] compact:min-h-[115px] ' +
        'tablet:min-h-[130px] phone:p-2 phone:min-h-[110px] phone:rounded-[12px] phone:flex-row ' +
        'phone:items-center phone:text-left phone:gap-[5px] ' +
        'teacher:bg-night-raised teacher:border-[#51415f] teacher:[box-shadow:0_3px_12px_#100b211a] ' +
        'desktop:min-h-[104px] desktop:rounded-[11px] desktop:py-2.5 desktop:px-3 desktop:gap-[7px]' +
        ' ' +
        ('metric dashboard-ring-card ' + tone)
      }
    >
      <div className="ring-copy flex-1 min-w-0 wrap-anywhere">
        <h3 className="text-[14px] leading-[1.5] mt-0 mb-[5px] mx-0 text-[#564669] teacher:text-[#e3d1ff] phone:text-[11px] desktop:text-[12px] desktop:m-0">
          {primaryLabel}
        </h3>
        <strong
          className={
            'dashboard-main-number block text-[28px]! text-[#332c43] font-[750] mx-0! tracking-[-0.035em] ' +
            'tabular-nums wrap-anywhere leading-[1.15] my-1.5! ' +
            'tablet:text-[25px]! phone:text-[20px]! teacher:text-[#f2eafd]'
          }
        >
          {primary}
        </strong>
        <p className="text-[11px] leading-[1.55] m-0 text-[#80748d] teacher:text-[#c2b4d7] desktop:text-[11px] phone:text-[10px]">
          {detail}
        </p>
      </div>
      <div className="dashboard-ring-group flex shrink-0 flex-col items-center gap-[4px]">
        <div
          className={
            'dashboard-ring relative flex-[0_0_82px] w-[82px] h-[82px] rounded-[50%] grid place-items-center ' +
            'phone:flex-[0_0_78px] phone:w-[51px] phone:h-[51px] phone:basis-[51px] ' +
            'desktop:w-[66px] desktop:h-[66px] desktop:flex-[0_0_66px]'
          }
          role="img"
          aria-label={label + ' ' + pct(value)}
        >
          <Donut
            data={[
              { value: amount, fill: 'var(--ring-color)' },
              { value: 100 - amount, fill: 'var(--dash-track)' },
            ]}
          />
          <div className="w-[65px] h-[65px] grid place-items-center rounded-[50%] bg-(color:--dash-core) phone:w-[41px] phone:h-[41px] desktop:w-[53px] desktop:h-[53px]">
            <strong
              className={
                'block text-[17px] text-[#332c43] font-[750] tracking-[-0.035em] tabular-nums wrap-anywhere m-0 ' +
                'text-center whitespace-nowrap phone:text-[11px] ' +
                'teacher:text-[#f2eafd] desktop:text-[13px] desktop:m-0'
              }
            >
              {pct(value)}
            </strong>
          </div>
        </div>
        <span className="text-[10px] text-(color:--dash-axis) text-center tablet:text-[11px] phone:text-[9px] phone:max-w-[65px] phone:whitespace-normal">
          {label}
        </span>
      </div>
    </article>
  )
}
export function WeekChart({ weeks }: { weeks: any[] }) {
  const shown = weeks.slice(-10)
  return (
    <div className="dash-week">
      {!shown.length ? (
        <Empty text="尚無具有效日期的提交紀錄" />
      ) : (
        <>
          <div className="dash-chart-legend flex flex-wrap gap-[12px] text-[12px] text-(color:--dash-axis) mb-[8px] desktop:text-[11px] desktop:mb-[4px] desktop:gap-[9px]">
            <span className="inline-flex gap-1.5 items-center">
              <i className={`swatch purple ${chartSwatchStyle}`} />
              提交次數
            </span>
            <span className="inline-flex gap-1.5 items-center">
              <i className={`swatch pink ${chartSwatchStyle}`} />
              新增通過題目組合
            </span>
          </div>
          <WeeklyTrend data={shown} field="submissions" title="最近十週之提交及新增通過趨勢" compare />
        </>
      )}
    </div>
  )
}
export function ChapterChart({ rows, cohort, student }: { rows: any[]; cohort: any[]; student: boolean }) {
  const ordered = rows.filter((r) => r.completion_rate != null).slice(0, 6)
  const averages = new Map(
    cohort.map((r) => [String(r.chapter_id) + ':' + String(r.unit_id), r.completion_rate]),
  )
  if (!ordered.length) return <Empty text="沒有可比較的章節完成紀錄" />
  return (
    <>
      <div className="dash-chart-legend flex flex-wrap gap-[12px] text-[12px] text-(color:--dash-axis) mb-[8px] desktop:text-[11px] desktop:mb-[4px] desktop:gap-[9px]">
        <span className="inline-flex gap-1.5 items-center">
          <i className={`swatch purple ${chartSwatchStyle}`} />
          {student ? '個人完成率' : '章節完成率'}
        </span>
        {student && cohort.length > 0 && (
          <span className="inline-flex gap-1.5 items-center">
            <i className={`swatch pink ${chartSwatchStyle}`} />
            班級整體
          </span>
        )}
      </div>
      <div className="dash-chapters grid gap-[13px] max-h-[370px] overflow-auto pr-1 desktop:gap-[7px] desktop:max-h-[186px]">
        {ordered.map((r, i) => {
          const avg = averages.get(String(r.chapter_id) + ':' + String(r.unit_id))
          return (
            <div
              className="dash-chapter min-w-0"
              key={String(r.unit_id) + ':' + String(r.chapter_id) + ':' + i}
            >
              <div className="dash-chapter-label flex gap-[9px] items-start justify-between text-[12px] leading-[1.4] mb-1.5 desktop:text-[11px] desktop:mb-0.5 desktop:leading-[1.25]">
                <span className="wrap-anywhere min-w-0" title={r.chapter_name}>
                  {r.chapter_name || '章節 ' + r.chapter_id}
                </span>
                <strong className="whitespace-nowrap">{pct(r.completion_rate)}</strong>
              </div>
              <div className={`bar-track ${barTrackStyle}`}>
                <RateFill value={bounds(r.completion_rate)} />
              </div>
              {student && avg != null && (
                <div className="dash-compare-row flex gap-2 items-center mt-1 desktop:mt-0.5 desktop:gap-[5px]">
                  <div className={`bar-track ${barTrackStyle}`}>
                    <RateFill value={bounds(avg)} color="#d595b1" />
                  </div>
                  <span className="whitespace-nowrap text-[11px] text-(color:--dash-axis) desktop:text-[10px]">
                    {pct(avg)}
                  </span>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
export function ErrorChart({ categories }: { categories: any[] }) {
  const rows = categories.filter((r) => !['全部通過', '未判定'].includes(r.name) && Number(r.count) > 0)
  const total = rows.reduce((sum, r) => sum + Number(r.count), 0)
  if (!total) return <Empty text="目前沒有明確失敗紀錄" />
  return (
    <div className="dash-error-layout flex gap-[15px] items-center min-w-0 flex-wrap justify-center desktop:gap-[9px]">
      <div
        className="dash-error-donut relative w-[128px] h-[128px] shrink-0 grid place-items-center rounded-[50%] desktop:w-[92px] desktop:h-[92px]"
        role="img"
        aria-label={'明確失敗紀錄 ' + total + ' 筆'}
      >
        <Donut
          inner={77}
          data={rows.map((r, i) => ({ value: Number(r.count), fill: palette[i % palette.length] }))}
        />
        <div className="w-[99px] h-[99px] rounded-[50%] flex items-center justify-center flex-col bg-(color:--dash-core) gap-[3px] desktop:w-[71px] desktop:h-[71px]">
          <strong className="text-[21px] font-[750] tabular-nums desktop:text-[16px]">{fmt(total)}</strong>
          <span className="text-[11px] text-(color:--dash-axis) desktop:text-[10px]">明確失敗</span>
        </div>
      </div>
      <div className="dash-error-legend flex-[1_1_145px] min-w-0 grid gap-[7px] phone:basis-full desktop:basis-[105px] desktop:gap-1">
        {rows.map((r, i) => (
          <div
            className="flex justify-between gap-2 items-center text-[12px] desktop:text-[11px]"
            key={r.name}
          >
            <span className="flex gap-1.5 items-center min-w-0 wrap-anywhere">
              <i
                className="w-[9px] h-[9px] shrink-0 rounded-[3px]"
                style={{ background: palette[i % palette.length] }}
              />
              {r.name}
            </span>
            <b className="text-[12px] whitespace-nowrap desktop:text-[11px]">{fmt(r.count)}</b>
          </div>
        ))}
      </div>
    </div>
  )
}
