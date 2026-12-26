import {
  metricCardStyle,
  metricLabelStyle,
  metricValueStyle,
  metricDetailStyle,
} from '@/components/common/styles'
export function Metric({
  label,
  value,
  detail,
  tone = 'lavender',
}: {
  label: string
  value: string
  detail: string
  tone?: string
}) {
  return (
    <article className={`metric ${tone} ${metricCardStyle}`}>
      <div className={`metric-label ${metricLabelStyle}`}>
        {label}
        <span className="metric-mark h-2.5 w-2.5 rounded-[3px] bg-[#bca9dc] shrink-0 phone:w-2 phone:h-2 teacher:bg-[#b59bdc]" />
      </div>
      <strong className={metricValueStyle}>{value}</strong>
      <small className={metricDetailStyle}>{detail}</small>
    </article>
  )
}
