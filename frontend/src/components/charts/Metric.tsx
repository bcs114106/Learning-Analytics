import {
  metricCardStyle,
  metricTone,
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
    <article className={metricCardStyle(tone)}>
      <div className={metricLabelStyle}>
        {label}
        <span className={'size-2.5 rounded-[3px] shrink-0 phone:size-2 ' + metricTone(tone).mark} />
      </div>
      <strong className={metricValueStyle}>{value}</strong>
      <small className={metricDetailStyle}>{detail}</small>
    </article>
  )
}
