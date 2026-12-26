import { Distribution } from './AnalyticsCharts'
import { emptyMessageStyle } from '@/components/common/styles'
import type { DifficultyRow } from '@/types/analytics'
const rate = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(1) + '%')
const mean = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(2))
function median(values: number[]) {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  const middle = Math.floor(s.length / 2)
  return s.length % 2 ? s[middle] : (s[middle - 1] + s[middle]) / 2
}
export function Quadrant({ problems, minSample }: { problems: DifficultyRow[]; minSample: number }) {
  const rows = problems.filter(
    (p) =>
      p.comparison_eligible &&
      p.attempted_students >= minSample &&
      p.first_pass_rate !== null &&
      p.median_repeat_submissions !== null,
  )
  const medX = median(rows.map((p) => p.first_pass_rate!))
  const medY = median(rows.map((p) => p.median_repeat_submissions!))
  if (!rows.length) return <p className={`empty ${emptyMessageStyle}`}>符合樣本門檻的題目不足。</p>
  return (
    <div className="quadrant pt-1 pb-0 px-2">
      <div className="quadrant-axis-y text-[12px] text-[#776a86] mb-2.5 teacher:text-[#c7b9db]">
        重試次數中位數
      </div>
      <Distribution
        title="首次通過率與重試次數中位數四象限散布圖"
        median={[medX, medY]}
        points={rows.map((p) => ({
          x: p.first_pass_rate!,
          y: p.median_repeat_submissions!,
          fill: p.first_pass_rate! < medX && p.median_repeat_submissions! > medY ? '#da88a0' : '#a98fce',
          label:
            (p.problem_name ?? '未命名題目') +
            '｜首次通過率 ' +
            rate(p.first_pass_rate) +
            '｜重試中位數 ' +
            mean(p.median_repeat_submissions),
        }))}
      />
      <div className="text-center text-[12px]">首次通過率</div>
      <div className="quadrant-legend flex items-center gap-[15px] flex-wrap text-[12px] text-[#81788d] mt-5 tablet:flex-wrap tablet:text-[11px] teacher:text-[#c7b9db]">
        <span>
          <i
            className={
              'legend-dot focus w-[9px] h-[9px] inline-block rounded-[50%] mr-[5px] bg-[#a98fce] ' +
              '[&.focus]:bg-[#da88a0] teacher:[&.focus]:bg-[#eea4c4] teacher:[&.focus]:opacity-90 teacher:bg-[#bda5f1]'
            }
          />
          低首次通過率、高重試次數
        </span>
        <span>
          中位數分界：{rate(medX)}、{mean(medY)} 次
        </span>
        <span>{rows.length} 題</span>
      </div>
    </div>
  )
}
