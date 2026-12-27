import { metricTone, barTrackBase } from '@/components/common/styles'
import { EmptyState as Empty } from '@/components/common/EmptyState'
import { RateFill, Donut, WeeklyTrend } from './AnalyticsCharts'

const chartSwatchStyle = 'size-[9px] rounded-full inline-block shrink-0'
const legendItemStyle = 'inline-flex gap-1.5 items-center'
const legendStyle =
  'flex flex-wrap gap-3 text-[12px] text-(color:--dash-axis) mb-2 desktop:text-[11px] desktop:mb-1 desktop:gap-[9px]'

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
        'border border-[#e8e2f0] rounded-[14px] px-[13px] min-h-[138px] ' +
        'shadow-[0_3px_12px_#3d305006] min-w-0 flex items-center gap-3 py-4 ' +
        'justify-between compact:min-h-[115px] ' +
        'tablet:min-h-[130px] phone:p-2 phone:min-h-27.5 phone:rounded-xl phone:flex-row ' +
        'phone:items-center phone:text-left phone:gap-[5px] ' +
        'teacher:shadow-[0_3px_12px_#100b211a] ' +
        'desktop:min-h-26 desktop:rounded-[11px] desktop:py-2.5 desktop:px-3 desktop:gap-[7px] ' +
        metricTone(tone).card
      }
    >
      <div className="flex-1 min-w-0 wrap-anywhere">
        <h3 className="text-[14px] leading-[1.5] mt-0 mb-[5px] mx-0 text-[#564669] teacher:text-[#e3d1ff] phone:text-[11px] desktop:text-[12px] desktop:m-0">
          {primaryLabel}
        </h3>
        <strong
          className={
            'block text-[28px] text-[#332c43] font-[750] mx-0 tracking-[-0.035em] ' +
            'tabular-nums wrap-anywhere leading-[1.15] my-1.5 ' +
            'tablet:text-[25px] phone:text-[20px] teacher:text-[#f2eafd]'
          }
        >
          {primary}
        </strong>
        <p className="text-[11px] leading-[1.55] m-0 text-[#80748d] teacher:text-[#c2b4d7] desktop:text-[11px] phone:text-[10px]">
          {detail}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1">
        <div
          className={
            'relative shrink-0 w-20.5 h-20.5 rounded-full grid place-items-center ' +
            'phone:w-[51px] phone:h-[51px] phone:basis-[51px] ' +
            'desktop:w-16.5 desktop:h-16.5'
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
          <div className="w-[65px] h-[65px] grid place-items-center rounded-full bg-(color:--dash-core) phone:w-[41px] phone:h-[41px] desktop:w-[53px] desktop:h-[53px]">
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
    <div>
      {!shown.length ? (
        <Empty text="尚無具有效日期的提交紀錄" />
      ) : (
        <>
          <div className={legendStyle}>
            <span className={legendItemStyle}>
              <i className={`bg-[#9875c5] ${chartSwatchStyle}`} />
              提交次數
            </span>
            <span className={legendItemStyle}>
              <i className={`bg-[#d595b1] ${chartSwatchStyle}`} />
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
      <div className={legendStyle}>
        <span className={legendItemStyle}>
          <i className={`bg-[#9875c5] ${chartSwatchStyle}`} />
          {student ? '個人完成率' : '章節完成率'}
        </span>
        {student && cohort.length > 0 && (
          <span className={legendItemStyle}>
            <i className={`bg-[#d595b1] ${chartSwatchStyle}`} />
            班級整體
          </span>
        )}
      </div>
      <div className="grid gap-[13px] max-h-[370px] overflow-auto pr-1 desktop:gap-[7px] desktop:max-h-[186px]">
        {ordered.map((r, i) => {
          const avg = averages.get(String(r.chapter_id) + ':' + String(r.unit_id))
          return (
            <div className="min-w-0" key={String(r.unit_id) + ':' + String(r.chapter_id) + ':' + i}>
              <div className="flex gap-[9px] items-start justify-between text-[12px] leading-[1.4] mb-1.5 desktop:text-[11px] desktop:mb-0.5 desktop:leading-[1.25]">
                <span className="wrap-anywhere min-w-0" title={r.chapter_name}>
                  {r.chapter_name || '章節 ' + r.chapter_id}
                </span>
                <strong className="whitespace-nowrap">{pct(r.completion_rate)}</strong>
              </div>
              <div className={`${barTrackBase} h-[9px] desktop:h-1.5`}>
                <RateFill value={bounds(r.completion_rate)} />
              </div>
              {student && avg != null && (
                <div className="flex gap-2 items-center mt-1 desktop:mt-0.5 desktop:gap-[5px]">
                  <div className={`${barTrackBase} flex-1 min-w-0 h-[7px] desktop:h-1`}>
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
    <div className="flex gap-[15px] items-center min-w-0 flex-wrap justify-center desktop:gap-[9px]">
      <div
        className="relative w-32 h-32 shrink-0 grid place-items-center rounded-full desktop:w-23 desktop:h-23"
        role="img"
        aria-label={'明確失敗紀錄 ' + total + ' 筆'}
      >
        <Donut
          inner={77}
          data={rows.map((r, i) => ({ value: Number(r.count), fill: palette[i % palette.length] }))}
        />
        <div className="w-[99px] h-[99px] rounded-full flex items-center justify-center flex-col bg-(color:--dash-core) gap-[3px] desktop:w-[71px] desktop:h-[71px]">
          <strong className="text-[21px] font-[750] tabular-nums desktop:text-[16px]">{fmt(total)}</strong>
          <span className="text-[11px] text-(color:--dash-axis) desktop:text-[10px]">明確失敗</span>
        </div>
      </div>
      <div className="grow basis-[145px] min-w-0 grid gap-[7px] phone:basis-full desktop:basis-[105px] desktop:gap-1">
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
